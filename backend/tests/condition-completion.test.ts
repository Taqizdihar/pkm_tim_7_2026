import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import mysql, {type PoolConnection} from 'mysql2/promise';
import {transaction} from '../src/modules/admin/provision.js';
import {rows, careNotes} from '../src/modules/member/shared.js';
import {careFingerprint, individualCareInput, occurrenceCompletionInput} from '../src/modules/care-condition/care-request.js';
import {actualPerformance, explicitOpportunity, latestDirectOpportunities, type MatchableOccurrence} from '../src/modules/care-condition/matching.js';
import {conditionSchemaStatus} from '../src/modules/care-condition/schema.js';

const ms=(value:string)=>Date.parse(value);
const example=(id:string,time:string, fields:Partial<MatchableOccurrence>={}):MatchableOccurrence=>({
  id,taskKind:'direct',state:'open',due:ms(time),revisionStart:ms('2026-10-01T00:00:00Z'),...fields,
});

test('ordinary care takes at most the newest direct opportunity, including completed and ambiguous ones',()=>{
  const earlier=example('1','2026-10-10T05:00:00Z');
  const recent=example('2','2026-10-10T11:00:00Z',{state:'completed'});
  const simultaneous=example('3','2026-10-10T11:00:00Z');
  const check=example('4','2026-10-10T11:15:00Z',{taskKind:'check'});
  const cancelled=example('5','2026-10-10T11:15:00Z',{state:'cancelled'});
  const old=example('6','2026-10-10T11:10:00Z',{revisionEnd:ms('2026-10-10T11:15:00Z')});
  const future=example('7','2026-10-10T12:00:00Z');
  assert.deepEqual(latestDirectOpportunities([earlier,check],ms('2026-10-10T10:29:00Z')),[earlier]);
  assert.deepEqual(latestDirectOpportunities([earlier,recent],ms('2026-10-10T10:30:00Z')),[recent]);
  assert.deepEqual(latestDirectOpportunities([future,earlier,recent,simultaneous,check,cancelled,old],ms('2026-10-10T11:20:00Z')),
    [recent,simultaneous]);
});

test('explicit completion respects task kind, revision interval, recency and the inclusive early boundary',()=>{
  const old=example('1','2026-10-10T08:00:00Z');
  const later=example('2','2026-10-10T10:00:00Z');
  const now=ms('2026-10-12T10:00:00Z');
  assert.equal(explicitOpportunity(old,[],ms('2026-10-10T07:30:00Z'),now,'care-performed',false),true);
  assert.equal(explicitOpportunity(old,[],ms('2026-10-10T07:29:59Z'),now,'care-performed',true),false);
  assert.throws(()=>explicitOpportunity(old,[],ms('2026-10-10T07:29:59Z'),now,'care-performed',false),{code:'OCCURRENCE_TOO_EARLY'});
  assert.throws(()=>explicitOpportunity(old,[],ms('2026-10-10T08:00:00Z'),now,'checked-ok',false),{code:'OUTCOME_NOT_ALLOWED'});
  assert.throws(()=>explicitOpportunity({...old,state:'cancelled'},[],now,now,'care-performed',false),{code:'OCCURRENCE_CANCELLED'});
  assert.throws(()=>explicitOpportunity(old,[later],ms('2026-10-10T10:00:00Z'),now,'care-performed',false),{code:'OCCURRENCE_SUPERSEDED'});
  assert.throws(()=>explicitOpportunity(old,[],ms('2026-10-10T08:00:00Z'),ms('2026-11-11T00:00:00Z'),'care-performed',false),{code:'OCCURRENCE_TOO_OLD'});
  const closed={...old,revisionEnd:ms('2026-10-10T09:00:00Z')};
  assert.throws(()=>explicitOpportunity(closed,[],ms('2026-10-10T09:00:00Z'),now,'care-performed',false),{code:'OCCURRENCE_NOT_EFFECTIVE'});
  assert.equal(explicitOpportunity(closed,[],ms('2026-10-10T08:59:59Z'),now,'care-performed',false),true);
});

test('retrospective time uses the stated timezone and rejects future, pre-ownership, age and DST-gap timestamps',()=>{
  const now=new Date('2026-12-02T12:00:00Z');
  const earliest=ms('2026-11-20T00:00:00Z');
  assert.equal(actualPerformance({date:'2026-12-02',time:'00:10'},'Asia/Makassar',now,earliest).toISOString(),'2026-12-01T16:10:00.000Z');
  assert.throws(()=>actualPerformance({date:'2026-12-02',time:'20:01'},'Asia/Makassar',now,earliest),{code:'PERFORMED_TIME_FUTURE'});
  assert.throws(()=>actualPerformance({date:'2026-11-20',time:'07:59'},'Asia/Makassar',now,earliest),{code:'PERFORMED_TIME_BEFORE_OWNERSHIP'});
  assert.throws(()=>actualPerformance({date:'2026-11-02',time:'19:59'},'Asia/Makassar',now,0),{code:'PERFORMED_TIME_TOO_OLD'});
  assert.throws(()=>actualPerformance({date:'2026-03-08',time:'02:30'},'America/New_York',new Date('2026-03-08T10:00:00Z'),0),
    {code:'INVALID_PERFORMED_TIME'});
});

test('request hashes canonicalize bulk targets and notes and separate outcomes and timestamps',()=>{
  const event=randomUUID(),base={ids:['9007199254740994','9007199254740993'],event,operation:'bulk' as const,actionId:'2',
    occurrenceIds:{'9007199254740993':'9','9007199254740994':'10'},note:'  Tetes\u0301  '};
  const hash=careFingerprint(base);
  assert.equal(hash,careFingerprint({...base,ids:[...base.ids].reverse(),occurrenceIds:{'9007199254740994':'10','9007199254740993':'9'},
    note:base.note.trim().normalize('NFC')}));
  assert.notEqual(hash,careFingerprint({...base,performedLocal:{date:'2026-12-02',time:'14:00'}}));
  assert.notEqual(hash,careFingerprint({...base,outcome:'checked-ok'}));
  assert.notEqual(hash,careFingerprint({...base,operation:'resolve-concern'}));
  assert.equal(individualCareInput.safeParse({slot:'action1',client_event_id:event,performed_local:{date:'2026-12-02',time:'14:00'}}).success,false);
  assert.equal(occurrenceCompletionInput.safeParse({outcome:'checked-ok',client_event_id:event,confirmed:true,allow_unscheduled:true}).success,false);
});

const schema=process.env.PHASE9C_TEST_SCHEMA;
test('isolated MySQL records physical care, inspections and concerns transactionally, including bulk retry', {skip:!schema}, async()=>{
  assert.match(schema!,/^dewi_sri_phase9c_[a-z0-9_]+$/);
  const [{recordCare},{completeOccurrence,resolveConcern},{materializeCare}]=await Promise.all([
    import('../src/modules/member/care.js'),import('../src/modules/care-condition/completion.js'),
    import('../src/modules/care-condition/materialization.js'),
  ]);
  const pool=mysql.createPool({host:'127.0.0.1',port:Number(process.env.PHASE9C_TEST_PORT??3306),
    user:process.env.PHASE9C_TEST_USER??'root',password:process.env.PHASE9C_TEST_PASSWORD??'',database:schema,
    supportBigNumbers:true,bigNumberStrings:true});
  const createId=async(db:PoolConnection)=>String((await rows(db,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id);
  const prefix='9c-completion-'+randomUUID().slice(0,8);
  try {
    const [matrix]=await rows(pool,'SELECT DATABASE() AS name');
    assert.equal(matrix.name,schema);
    assert.equal(await conditionSchemaStatus(pool),'ready');
    const [{id:species}]=await rows(pool,"SELECT id FROM species WHERE slug='petelur'");
    const actions=await rows(pool,'SELECT id,care_action_id,slot_key FROM species_care_actions WHERE species_id=? ORDER BY slot_key',[species]);
    const [feed,water,clean]=actions;
    const {user,foreign,pets,foreignPet,schedule}=await transaction(pool,async db=>{
      const createUser=async(suffix:string)=>{
        await db.execute("INSERT INTO users (name,email,password_hash,status) VALUES ('Fixture Perawatan',?,'fixture-without-login','active')",
          [`${prefix}-${suffix}@example.test`]);
        const id=await createId(db);
        await db.execute("INSERT INTO user_preferences (user_id,timezone,preferences_json) VALUES (?,'Asia/Jakarta',JSON_OBJECT())",[id]);
        return id;
      };
      const user=await createUser('owner'),foreign=await createUser('other');
      const addPet=async(owner:string,name:string,n:number)=>{
        await db.execute(`INSERT INTO user_cultivations
          (user_id,species_id,nickname,pet_mode,quantity,ownership_confirmed_at,started_at,metrics_json,status,visual_state)
          VALUES (?,?,?,?,?,'2026-10-01 00:00:00.000','2026-10-01 00:00:00.000',JSON_OBJECT('stat1',11,'stat2',22,'stat3',33),'active','normal')`,
        [owner,species,name,n===1?'individual':'group',n]);
        return createId(db);
      };
      const a=await addPet(user,'Pekok',1),b=await addPet(user,'Kelompok',8),c=await addPet(user,'Kukuruyuk',1);
      const foreignPet=await addPet(foreign,'Pet lain',1);
      const addSchedule=async(pet:string,action:string,kind:string,time:string,zone:string)=>{
        await db.execute(`INSERT INTO care_schedules (user_cultivation_id,species_care_action_id,care_time,recurrence,timezone,is_enabled)
          VALUES (?,?,?,'daily',?,1)`,[pet,action,time,zone]);
        const scheduleId=await createId(db);
        await db.execute(`INSERT INTO care_schedule_rules (schedule_id,effective_from,task_kind,priority,grace_minutes)
          VALUES (?,'2026-10-11',?,'important',30)`,[scheduleId,kind]);
        return scheduleId;
      };
      const schedule={
        morning:await addSchedule(a,feed.id,'direct','07:00','Asia/Jakarta'),
        afternoon:await addSchedule(a,feed.id,'direct','17:00','Asia/Jakarta'),
        water:await addSchedule(a,water.id,'check','08:00','Asia/Jakarta'),
        clean:await addSchedule(a,clean.id,'check','08:15','Asia/Jakarta'),
        group:await addSchedule(b,feed.id,'direct','18:05','Asia/Makassar'),
        midnight:await addSchedule(b,feed.id,'direct','23:50','Asia/Makassar'),
      };
      return {user,foreign,pets:[a,b,c],foreignPet,schedule};
    });
    const withLock=<T>(owner:string,fn:(db:PoolConnection)=>Promise<T>)=>transaction(pool,async db=>{
      await rows(db,'SELECT id FROM users WHERE id=? FOR UPDATE',[owner]);
      return fn(db);
    });
    const utc=(time:string)=>new Date(`2026-10-11T${time}:00Z`);
    await withLock(user,db=>materializeCare(db,user,new Date('2026-10-10T23:20:00Z')));
    const findOccurrence=async(id:string,localDate='2026-10-11')=>{
      const [entry]=await rows(pool,`SELECT o.id FROM care_schedule_occurrences o JOIN care_schedule_revisions r ON r.id=o.revision_id
        WHERE r.care_schedule_id=? AND o.local_date=?`,[id,localDate]);
      assert.ok(entry,'materialized occurrence');
      return String(entry.id);
    };
    const morning=await findOccurrence(schedule.morning),afternoon=await findOccurrence(schedule.afternoon);
    const waterCheck=await findOccurrence(schedule.water),cleanCheck=await findOccurrence(schedule.clean);
    const group=await findOccurrence(schedule.group),midnight=await findOccurrence(schedule.midnight);
    const request=(outcome:'care-performed'|'checked-ok'|'checked-concern',extra:Record<string,unknown>={})=>
      occurrenceCompletionInput.parse({client_event_id:randomUUID(),confirmed:true,outcome,...extra});
    const complete=(key:string,input:ReturnType<typeof request>,now:Date)=>withLock(user,db=>completeOccurrence(db,user,key,input,now));
    const failCompletion=(db:PoolConnection,occurrenceId:string)=>new Proxy(db,{get(target,key){
      if(key==='execute') return (sql:string,args:unknown[])=>{
        if(sql.includes('SET state=\'completed\'') && args.at(-1)===occurrenceId) throw Error('fixture completion failure');
        return target.execute(sql,args);
      };
      const value=Reflect.get(target,key);
      return typeof value==='function'?value.bind(target):value;
    }});
    await assert.rejects(withLock(foreign,db=>completeOccurrence(db,foreign,morning,request('care-performed'),utc('00:00'))),{status:404});
    await assert.rejects(complete(morning,request('checked-ok'),utc('00:00')),{code:'OUTCOME_NOT_ALLOWED'});
    const direct=request('care-performed');
    const [first,retry]=await Promise.all([complete(morning,direct,new Date('2026-10-10T23:40:00Z')),complete(morning,direct,utc('00:00'))]);
    assert.deepEqual(first,retry);
    assert.equal(first.completedOccurrenceCount,1);
    assert.equal(first.unscheduledCareCount,0);
    await assert.rejects(complete(morning,request('care-performed'),utc('00:00')),{code:'OCCURRENCE_COMPLETED'});
    const physicalExtra=request('care-performed');
    await assert.rejects(complete(afternoon,physicalExtra,utc('00:10')),{code:'OCCURRENCE_TOO_EARLY'});
    const extra=await complete(afternoon,{...physicalExtra,allow_unscheduled:true},utc('00:10'));
    assert.equal(extra.unscheduledCareCount,1);
    assert.equal(extra.results?.[0].occurrenceId,undefined);
    const check=request('checked-concern',{note:'  Wadah perlu diperiksa.  '});
    const detected=await complete(waterCheck,check,utc('01:40'));
    assert.equal(detected.actionCode,undefined);
    assert.equal(detected.results?.[0].careLogId,undefined);
    assert.deepEqual(await complete(waterCheck,check,utc('01:45')),detected);
    await assert.rejects(withLock(user,db=>recordCare(db,user,{ids:[pets[0]],event:check.client_event_id,
      operation:'individual',slot:'action2'},utc('01:50'))),{code:'REQUEST_CONFLICT'});
    const resolution={client_event_id:randomUUID(),confirmed:true as const};
    const resolve=()=>withLock(user,db=>resolveConcern(db,user,waterCheck,resolution));
    assert.deepEqual(await resolve(),await resolve());
    const [concern]=await rows(pool,'SELECT outcome,completion_note,care_log_id,concern_resolved_at_utc FROM care_schedule_occurrences WHERE id=?',[waterCheck]);
    assert.equal(concern.outcome,'checked-concern');
    assert.equal(concern.completion_note,'Wadah perlu diperiksa.');
    assert.equal(concern.care_log_id,null);
    assert.ok(concern.concern_resolved_at_utc);

    // Inject a failure after the physical INSERT and verify that neither record survives.
    const rollback=request('care-performed');
    await assert.rejects(withLock(user,db=>completeOccurrence(failCompletion(db,cleanCheck),user,cleanCheck,rollback,utc('02:05'))),
      /fixture completion failure/);
    assert.equal((await rows(pool,'SELECT id FROM care_logs WHERE client_event_id=?',[rollback.client_event_id])).length,0);
    const intervention=await complete(cleanCheck,rollback,utc('02:05'));
    assert.equal(intervention.actionCode,'bersihkan_kandang');
    assert.ok(intervention.results?.[0].careLogId);

    const batch={ids:pets,event:randomUUID(),operation:'bulk' as const,actionId:String(feed.care_action_id)};
    await assert.rejects(withLock(user,db=>recordCare(db,user,{...batch,ids:[...pets,foreignPet]},utc('09:50'))),{status:404});
    await assert.rejects(withLock(user,db=>recordCare(failCompletion(db,group),user,batch,utc('09:50'))),/fixture completion failure/);
    assert.equal((await rows(pool,'SELECT id FROM care_logs WHERE client_event_id=?',[batch.event])).length,0);
    assert.ok((await rows(pool,'SELECT state FROM care_schedule_occurrences WHERE id IN (?,?)',[afternoon,group])).every(r=>r.state==='open'));
    const [bulk,repeat]=await Promise.all([
      withLock(user,db=>recordCare(db,user,batch,utc('09:50'))),
      withLock(user,db=>recordCare(db,user,{...batch,ids:[...pets].reverse()},utc('09:55'))),
    ]);
    assert.deepEqual(bulk,repeat);
    assert.equal(bulk.affectedPetCount,3);
    assert.equal(bulk.representedQuantity,10);
    assert.equal(bulk.completedOccurrenceCount,2);
    assert.equal(bulk.unscheduledCareCount,1);
    assert.deepEqual(bulk.results?.map(row=>row.occurrenceId),[afternoon,group,undefined]);
    await assert.rejects(withLock(user,db=>recordCare(db,user,{...batch,ids:[pets[0]],event:randomUUID(),
      occurrenceId:cleanCheck},utc('10:00'))),{code:'OCCURRENCE_ACTION_MISMATCH'});
    const additional=await withLock(user,db=>recordCare(db,user,{
      ids:[pets[0]],operation:'individual',slot:'action1',event:randomUUID(),
    },utc('10:00')));
    assert.equal(additional.completedOccurrenceCount,0);

    const past=request('care-performed',{performed_local:{date:'2026-10-12',time:'00:10'},note:'  Pakan tambahan.  '});
    await assert.rejects(complete(midnight,past,utc('16:09')),{code:'PERFORMED_TIME_FUTURE'});
    const late=await complete(midnight,past,utc('16:30'));
    const [linked]=await rows(pool,`SELECT cl.notes,DATE_FORMAT(cl.local_date,'%Y-%m-%d') AS performed_day,
      DATE_FORMAT(cl.performed_at,'%Y-%m-%dT%H:%i:%sZ') AS performed_utc,
      DATE_FORMAT(o.local_date,'%Y-%m-%d') AS scheduled_day,cl.schedule_id
      FROM care_logs cl JOIN care_schedule_occurrences o ON o.care_log_id=cl.id WHERE o.id=?`,[midnight]);
    assert.equal(linked.performed_day,'2026-10-12');
    assert.equal(linked.scheduled_day,'2026-10-11');
    assert.equal(linked.performed_utc,'2026-10-11T16:10:00Z');
    assert.equal(String(linked.schedule_id),schedule.midnight);
    assert.equal(careNotes(linked.notes).memberNote,'Pakan tambahan.');
    assert.equal(late.completedOccurrenceCount,1);
    const metrics=await rows(pool,'SELECT metrics_json,visual_state FROM user_cultivations WHERE user_id=?',[user]);
    assert.ok(metrics.every(row=>row.metrics_json.stat1===11 && row.visual_state==='normal'));
    const rewards=await rows(pool,'SELECT id FROM point_transactions WHERE user_id=?',[user]);
    assert.equal(rewards.length,0);

    const nextDayWater=await findOccurrence(schedule.water,'2026-10-12');
    const nextDayClean=await findOccurrence(schedule.clean,'2026-10-12');
    const ok=request('checked-ok');
    const inspected=await complete(nextDayWater,ok,new Date('2026-10-12T01:00:00Z'));
    assert.equal(inspected.results?.[0].outcome,'checked-ok');
    assert.equal((await rows(pool,'SELECT id FROM care_logs WHERE client_event_id=?',[ok.client_event_id])).length,0);
    await withLock(user,db=>db.execute("UPDATE user_cultivations SET status='archived' WHERE id=?",[pets[0]]));
    await assert.rejects(complete(nextDayClean,request('checked-ok'),new Date('2026-10-12T01:15:00Z')),{code:'PET_ARCHIVED'});
    assert.deepEqual(await complete(waterCheck,check,new Date('2026-10-12T01:15:00Z')),detected);
  } finally {await pool.end();}
});
