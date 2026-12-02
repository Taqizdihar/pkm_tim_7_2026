import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import mysql,{type PoolConnection,type ResultSetHeader} from 'mysql2/promise';
import {transaction} from '../src/modules/admin/provision.js';
import {rows} from '../src/modules/member/shared.js';
import {materializeCare} from '../src/modules/care-condition/materialization.js';
import {conditionSchemaStatus} from '../src/modules/care-condition/schema.js';
import {invalidateCatalogRevisions} from '../src/modules/care-condition/catalog-sync.js';
import {generationWindows,definitionFingerprint,definitionSnapshot,occurrenceCandidates} from '../src/modules/care-condition/occurrence-generator.js';
import {DAY_MS} from '../src/modules/care-condition/policy.js';
import type {OperationalDefinition} from '../src/modules/care-planning/plans.js';

const definition: OperationalDefinition={
  key:'custom:9007199254740995',cultivationId:'9007199254740993',speciesCareActionId:'44',source:'custom',
  actionCode:'siram',slot:'action1',scheduleId:'9007199254740995',label:'Siram',taskKind:'direct',
  recurrence:'daily',time:'07:00',timezone:'Asia/Jakarta',graceMinutes:30,priority:'important',isConfirmed:true,
};
const instant=(s:string)=>new Date(s).getTime();
const window=(first:string,last:string)=>({start:instant(first),end:instant(last)});
const candidates=(changes:Partial<OperationalDefinition>,effective:ReturnType<typeof window>,requested=effective)=>
  [...occurrenceCandidates(definitionSnapshot({...definition,...changes}),effective,requested)];

test('revision fingerprints ignore response and confirmation data and normalize optional values',()=>{
  const signature=(d:OperationalDefinition)=>definitionFingerprint(definitionSnapshot(d));
  assert.equal(signature(definition),signature({...definition,instructions:'',reasonCode:null,confirmedAtUtc:'2026-12-02 08:00:00.000'}));
  assert.notEqual(signature(definition),signature({...definition,time:'08:00'}));
  assert.notEqual(signature(definition),signature({...definition,timezone:'Asia/Jayapura'}));
  assert.notEqual(signature(definition),signature({...definition,slot:'action2'}));
});

test('occurrence windows honor local weekdays, anchors and half-open revision bounds',()=>{
  const effective=window('2026-12-02T08:00:00Z','2026-12-08T00:00:00Z');
  const daily=candidates({},effective);
  assert.deepEqual(daily.map(d=>d.date),['2026-12-03','2026-12-04','2026-12-05','2026-12-06','2026-12-07']);
  assert.equal(daily[0].due.toISOString(),'2026-12-03T00:00:00.000Z');
  assert.equal(daily[0].graceDeadline.toISOString(),'2026-12-03T00:30:00.000Z');
  assert.deepEqual(candidates({recurrence:'weekly',weekdaysMask:2|32},effective).map(d=>d.date),['2026-12-05']);
  assert.deepEqual(candidates({recurrence:'interval',intervalDays:3,effectiveFrom:'2026-12-03'},effective).map(d=>d.date),['2026-12-03','2026-12-06']);
  assert.deepEqual(candidates({},window('2026-12-03T00:00:00Z','2026-12-04T00:00:00Z')).map(d=>d.date),['2026-12-03']);
});

test('generation skips DST gaps, uses the earlier fold instant, and never creates a second fold occurrence',()=>{
  const spring=candidates({timezone:'America/New_York',time:'02:30'},window('2026-03-07T00:00:00Z','2026-03-10T00:00:00Z'));
  assert.deepEqual(spring.map(d=>d.date),['2026-03-07','2026-03-09']);
  const autumn=candidates({timezone:'America/New_York',time:'01:30'},window('2026-11-01T00:00:00Z','2026-11-02T00:00:00Z'));
  assert.deepEqual(autumn.map(d=>d.due.toISOString()),['2026-11-01T05:30:00.000Z']);
});

test('catch-up advances one bounded contiguous interval and separately prioritizes recent work',()=>{
  const start=instant('2026-01-01T00:00:00Z'),now=start+200*DAY_MS;
  const backlog=generationWindows(start,start,now);
  assert.equal(backlog.generatedThrough,start+31*DAY_MS);
  assert.equal(backlog.historyIncomplete,true);
  assert.deepEqual(backlog.windows.map(w=>[(w.start-start)/DAY_MS,(w.end-start)/DAY_MS]),[[170,207],[0,31]]);
  const rejoined=generationWindows(start,start+145*DAY_MS,now);
  assert.equal(rejoined.generatedThrough,now);
  assert.equal(rejoined.historyIncomplete,false);
});

const fixtureSchema=process.env.PHASE9C_GENERATION_TEST_SCHEMA;
test('isolated MySQL materializes idempotently and preserves historical snapshots during edits and action removal', {skip:!fixtureSchema}, async t=>{
  assert.match(fixtureSchema!,/^dewi_sri_phase9c_[a-z0-9_]+$/);
  const pool=mysql.createPool({host:'127.0.0.1',user:process.env.PHASE9C_TEST_USER??'root',
    password:process.env.PHASE9C_TEST_PASSWORD??'',port:Number(process.env.PHASE9C_TEST_PORT??3306),
    database:fixtureSchema,bigNumberStrings:true,supportBigNumbers:true});
  t.after(()=>pool.end());
  const [schema]=await rows(pool,'SELECT DATABASE() AS name');
  assert.equal(schema.name,fixtureSchema);
  assert.equal(await conditionSchemaStatus(pool),'ready');
  const unique=randomUUID().slice(0,8);
  const [member]=await pool.execute<ResultSetHeader>("INSERT INTO users (name,email,status) VALUES ('Scheduler Fixture',?,'active')",[`scheduler-${unique}@example.test`]);
  const user=String(member.insertId);
  const [species]=await pool.execute<ResultSetHeader>(`INSERT INTO species (category_id,name,slug,status)
    SELECT category_id,'Scheduler Fixture',?,'published' FROM species WHERE slug='sorgum'`,[`fixture-${unique}`]);
  const [care]=await pool.execute<ResultSetHeader>("INSERT INTO care_actions (name,code,icon_key) VALUES ('Siram uji',?,'water')",[`fixture_${unique}`]);
  const [link]=await pool.execute<ResultSetHeader>("INSERT INTO species_care_actions (species_id,care_action_id,slot_key) VALUES (?,?,'action1')",
    [species.insertId,care.insertId]);
  const pets:string[]=[];
  for(let i=0;i<20;i++){
    const [record]=await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
      (user_id,species_id,nickname,status,ownership_confirmed_at) VALUES (?,?,?,'active','2026-11-01 00:00:00')`,
    [user,species.insertId,`Pet uji ${i+1}`]);
    pets.push(String(record.insertId));
  }
  await pool.query(`INSERT INTO care_schedules (user_cultivation_id,species_care_action_id,care_time,timezone) VALUES ?`,
    [pets.map(pet=>[pet,link.insertId,'16:00','Asia/Jakarta'])]);
  const locked = <T>(call:(db:PoolConnection)=>Promise<T>)=>transaction(pool,async db=>{
    await rows(db,'SELECT id FROM users WHERE id=? FOR UPDATE',[user]);
    return call(db);
  });
  const materialize=(now:string,scope?:{cultivationIds?:string[]})=>locked(db=>materializeCare(db,user,new Date(now),scope));
  const start='2026-12-02T08:00:00.000Z';
  let statements=0;
  const measuredAt=performance.now();
  await locked(db=>{
    const measured=new Proxy(db,{get(target,key,receiver){
      const operation=Reflect.get(target,key,receiver);
      if(key==='query'||key==='execute')return (...args:unknown[])=>{
        statements++;
        return operation.apply(target,args);
      };
      return operation;
    }});
    return materializeCare(measured,user,new Date(start));
  });
  t.diagnostic(`state generation for 20 active Pets: ${statements} SQL statements, ${(performance.now()-measuredAt).toFixed(1)} ms including transaction`);
  assert.ok(statements<20);
  const count=async()=>(await rows(pool,`SELECT COUNT(*) AS total FROM care_schedule_occurrences o
    JOIN user_cultivations c ON c.id=o.user_cultivation_id WHERE c.user_id=?`,[user]))[0].total;
  assert.equal(Number(await count()),140);
  await Promise.all([materialize(start),materialize(start)]);
  assert.equal(Number(await count()),140);
  await locked(async db=>{
    const boundary=new Date('2026-12-02T09:30:00.000Z');
    await materializeCare(db,user,boundary,{cultivationIds:[pets[0]]});
    await db.execute("UPDATE care_schedules SET care_time='17:00' WHERE user_cultivation_id=?",[pets[0]]);
    await materializeCare(db,user,boundary,{cultivationIds:[pets[0]]});
  });
  const currentDay=await rows(pool,`SELECT state,local_time FROM care_schedule_occurrences
    WHERE user_cultivation_id=? AND local_date='2026-12-02'`,[pets[0]]);
  assert.deepEqual(currentDay.map(o=>[o.state,o.local_time]),[['open','16:00:00']]);
  const nextDay=await rows(pool,`SELECT state,local_time FROM care_schedule_occurrences
    WHERE user_cultivation_id=? AND local_date='2026-12-03' ORDER BY local_time`,[pets[0]]);
  assert.deepEqual(nextDay.map(o=>[o.state,o.local_time]),[['cancelled','16:00:00'],['open','17:00:00']]);
  await transaction(pool,async db=>{
    await db.execute('UPDATE care_actions SET is_active=0 WHERE id=?',[care.insertId]);
    await invalidateCatalogRevisions(db,[String(link.insertId)],new Date('2026-12-03T08:00:00.000Z'));
  });
  await materialize('2026-12-04T08:00:00.000Z');
  const open=await rows(pool,'SELECT id FROM care_schedule_revisions WHERE species_care_action_id=? AND effective_until_utc IS NULL',[link.insertId]);
  assert.equal(open.length,0);
  await pool.execute('UPDATE care_actions SET is_active=1 WHERE id=?',[care.insertId]);
  await materialize('2026-12-05T08:00:00.000Z',{cultivationIds:[pets[0]]});
  const revisions=await rows(pool,`SELECT revision_number,DATE_FORMAT(effective_from_utc,'%Y-%m-%d %H:%i') AS started,
    DATE_FORMAT(effective_until_utc,'%Y-%m-%d %H:%i') AS ended FROM care_schedule_revisions WHERE user_cultivation_id=? ORDER BY revision_number`,[pets[0]]);
  assert.deepEqual(revisions.map(r=>[r.revision_number,r.started,r.ended]),[
    [1,'2026-12-02 08:00','2026-12-02 09:30'],[2,'2026-12-02 09:30','2026-12-03 08:00'],[3,'2026-12-05 08:00',null],
  ]);

  const [defaultPet]=await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
    (user_id,species_id,status,ownership_confirmed_at) VALUES (?,?,'active','2026-11-01 00:00:00')`,[user,species.insertId]);
  const defaultId=String(defaultPet.insertId);
  const profile=async(version:number,status:'published'|'draft',morning:string,afternoon:string)=>{
    const [saved]=await pool.execute<ResultSetHeader>(`INSERT INTO species_care_profiles
      (species_id,version,title,status,applicability_note,source_json) VALUES (?,?,'Standar uji',?,'Uji terisolasi',JSON_ARRAY())`,
    [species.insertId,version,status]);
    await pool.query(`INSERT INTO species_default_schedules (care_profile_id,species_care_action_id,
      rule_key,label,task_kind,recurrence,care_time,grace_minutes) VALUES ?`,[
      [['morning','Pemeriksaan pagi',morning],['afternoon','Pemeriksaan sore',afternoon]].map(([key,label,time])=>
        [saved.insertId,link.insertId,key,label,'check','daily',time,45]),
    ]);
    return saved.insertId;
  };
  const firstProfile=await profile(1,'published','07:00','17:00');
  const firstAccept=new Date('2026-12-05T08:00:00.000Z');
  await materialize(firstAccept.toISOString(),{cultivationIds:[defaultId]});
  assert.equal((await rows(pool,'SELECT id FROM care_schedule_revisions WHERE user_cultivation_id=?',[defaultId])).length,0);
  await locked(async db=>{
    await db.execute(`INSERT INTO cultivation_care_plans (user_cultivation_id,care_profile_id,timezone,effective_from,confirmed_at)
      VALUES (?,?,'Asia/Jakarta','2026-12-05','2026-12-05 08:00:00')`,[defaultId,firstProfile]);
    await materializeCare(db,user,firstAccept,{cultivationIds:[defaultId]});
  });
  const dayOfAcceptance=await rows(pool,`SELECT local_time FROM care_schedule_occurrences
    WHERE user_cultivation_id=? AND local_date='2026-12-05' ORDER BY local_time`,[defaultId]);
  assert.deepEqual(dayOfAcceptance.map(r=>r.local_time),['17:00:00']);
  const nextProfile=await profile(2,'draft','08:00','18:00');
  await locked(async db=>{
    const boundary=new Date('2026-12-05T10:30:00.000Z');
    await materializeCare(db,user,boundary,{cultivationIds:[defaultId]});
    await db.execute("UPDATE species_care_profiles SET status='retired' WHERE id=?",[firstProfile]);
    await db.execute("UPDATE species_care_profiles SET status='published' WHERE id=?",[nextProfile]);
    await db.execute("UPDATE cultivation_care_plans SET care_profile_id=?,confirmed_at='2026-12-05 10:30:00' WHERE user_cultivation_id=?",[nextProfile,defaultId]);
    await materializeCare(db,user,boundary,{cultivationIds:[defaultId]});
  });
  const afterProfileUpdate=await rows(pool,`SELECT label,local_time FROM care_schedule_occurrences
    WHERE user_cultivation_id=? AND local_date='2026-12-05' AND state='open'`,[defaultId]);
  assert.deepEqual(afterProfileUpdate.map(r=>[r.label,r.local_time]),[['Pemeriksaan sore','17:00:00']]);
});
