import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import mysql from 'mysql2/promise';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {createCatalogRepository} from '../src/modules/catalog/repository.js';
import {hashPassword} from '../src/modules/auth/service.js';
import {rows} from '../src/modules/member/shared.js';
import {transaction} from '../src/modules/admin/provision.js';
import {performCare} from '../src/modules/member/care.js';
import {actionMode,resolveEffectiveSchedules,type EffectiveDefinition} from '../src/modules/care-planning/effective.js';
import {eligibleOn,localScheduledTime,localToUtc,nextLocalDate,utcToLocal,validDate,validRecurrence,validTimezone,weekdayBit} from '../src/modules/care-planning/recurrence.js';

test('recurrence uses local dates and Monday-first masks across months, years and leap days',()=>{
  assert.equal(weekdayBit('2026-11-30'),1);
  assert.equal(weekdayBit('2026-12-06'),64);
  assert.equal(validDate('2026-02-29'),false);
  assert.equal(validDate('2028-02-29'),true);
  assert.equal(validDate('2028-01-00'),false);
  assert.equal(validRecurrence({recurrence:'daily',weekdaysMask:1}),false);
  assert.equal(eligibleOn({recurrence:'daily'},'2026-12-02'),true);
  for(const weekdaysMask of [0,128,1.5]) assert.equal(validRecurrence({recurrence:'weekly',weekdaysMask}),false);
  const weekly={recurrence:'weekly' as const,weekdaysMask:21,effectiveFrom:'2026-12-01'};
  assert.equal(eligibleOn(weekly,'2026-11-30'),false);
  assert.equal(eligibleOn(weekly,'2026-12-02'),true);
  assert.equal(nextLocalDate(weekly,'2026-12-31'),'2027-01-01');
  const interval={recurrence:'interval' as const,intervalDays:3,effectiveFrom:'2028-02-26'};
  assert.equal(eligibleOn(interval,'2028-02-29'),true);
  assert.equal(eligibleOn(interval,'2028-02-23'),false);
  assert.equal(nextLocalDate(interval,'2028-03-01'),'2028-03-03');
  assert.equal(validRecurrence({...interval,effectiveFrom:null}),false);
  assert.equal(validRecurrence({...interval,intervalDays:366}),false);
  assert.equal(localScheduledTime('2026-12-02','07:00'),'2026-12-02T07:00:00');
  assert.equal(localScheduledTime('2026-12-02','24:00'),null);
});

test('timezones cross midnight independently; DST gaps are rejected and folds use the earlier instant',()=>{
  const instant=new Date('2026-12-01T16:30:00Z');
  for(const [zone,day,time] of [
    ['Asia/Jakarta','2026-12-01','23:30'],['Asia/Makassar','2026-12-02','00:30'],['Asia/Jayapura','2026-12-02','01:30'],
  ]){
    assert.deepEqual(utcToLocal(instant,zone),{date:day,time,second:0});
    assert.equal(localToUtc(day,time,zone)?.toISOString(),instant.toISOString());
  }
  assert.equal(validTimezone('Asia/Unknown'),false);
  assert.equal(validTimezone('+07:00'),false);
  assert.equal(localToUtc('2026-03-08','02:30','America/New_York'),null);
  assert.equal(localToUtc('2026-11-01','01:30','America/New_York')?.toISOString(),'2026-11-01T05:30:00.000Z');
});

test('resolver honors explicit modes, disabled legacy rows, stable IDs and deduplication',()=>{
  assert.equal(actionMode(undefined,[]),'inherit');
  assert.equal(actionMode(undefined,[{enabled:false}]),'paused');
  assert.equal(actionMode(undefined,[{enabled:false},{enabled:true}]),'custom');
  assert.equal(actionMode('inherit',[{enabled:true}]),'inherit');
  const definition:EffectiveDefinition={key:'default:pet:1',source:'default',cultivationId:'pet',speciesCareActionId:'1',
    label:'Periksa kelembapan',taskKind:'check',recurrence:'daily',time:'07:00',timezone:'Asia/Jakarta',
    graceMinutes:120,priority:'routine',isConfirmed:true};
  const custom:EffectiveDefinition={...definition,key:'custom:1',source:'custom',time:'06:00',taskKind:'direct'};
  const onlyDefaults=resolveEffectiveSchedules([{id:'1',mode:'inherit'}],[definition],[custom]);
  assert.deepEqual(onlyDefaults,[definition]);
  const hybrid=resolveEffectiveSchedules([{id:'1',mode:'custom'},{id:'2',mode:'inherit'}],
    [definition,{...definition,key:'default:pet:2',speciesCareActionId:'2'}],[custom,{...custom,key:'custom:2'}]);
  assert.deepEqual(hybrid.map(d=>d.key),['custom:1','default:pet:2']);
});

const schema=process.env.PHASE9B_TEST_SCHEMA;
test('isolated MySQL API lifecycle and hybrid care planning', {skip:!schema}, async()=>{
  assert.match(schema!,/^dewi_sri_phase9b_[a-z0-9_]+$/);
  const pool=mysql.createPool({host:'127.0.0.1',port:Number(process.env.PHASE9B_TEST_PORT??3306),
    user:process.env.PHASE9B_TEST_USER??'root',password:process.env.PHASE9B_TEST_PASSWORD??'',database:schema,
    supportBigNumbers:true,bigNumberStrings:true});
  try {
    const [database]=await rows(pool,'SELECT DATABASE() AS name');
    assert.equal(database.name,schema);
    const catalog=await rows(pool,"SELECT id,category_id FROM species WHERE slug='sorgum'");
    assert.ok(catalog.length);
    const slug='phase9b-'+randomUUID().slice(0,8);
    await pool.execute("INSERT INTO species (category_id,name,slug,status) VALUES (?,'Tanaman Uji Phase 9B',?,'published')",[catalog[0].category_id,slug]);
    const [{id:speciesId}]=await rows(pool,'SELECT id FROM species WHERE slug=?',[slug]);
    await pool.execute(`INSERT INTO species_care_actions (species_id,care_action_id,slot_key,description,effect_config_json,sort_order)
      SELECT ?,care_action_id,slot_key,description,effect_config_json,sort_order FROM species_care_actions WHERE species_id=?`,[speciesId,catalog[0].id]);
    const actions=await rows(pool,'SELECT id,slot_key FROM species_care_actions WHERE species_id=? ORDER BY sort_order',[speciesId]);
    const [moisture,nutrition]=actions;
    const [foreignAction]=await rows(pool,'SELECT id FROM species_care_actions WHERE species_id=? LIMIT 1',[catalog[0].id]);

    const password='synthetic phase-9b passphrase',hash=await hashPassword(password);
    const identities=['admin','member','member'].map((role,i)=>({role,email:`${slug}-${i}@example.test`}));
    for(const person of identities){
      await pool.execute("INSERT INTO users (name,email,password_hash,status) VALUES ('Phase 9B Fixture',?,?,'active')",[person.email,hash]);
      await pool.execute('INSERT INTO user_roles (user_id,role_id) SELECT u.id,r.id FROM users u CROSS JOIN roles r WHERE u.email=? AND r.code=?',[person.email,person.role]);
    }
    const users=await rows(pool,'SELECT id,email FROM users WHERE email IN (?,?,?)',identities.map(x=>x.email));
    const memberId=String(users.find(x=>x.email===identities[1].email)!.id);
    for(const person of users) await pool.execute('INSERT INTO user_preferences (user_id,preferences_json) VALUES (?,JSON_OBJECT(\'fixture\',true))',[person.id]);

    const origin='http://localhost:3000',api='/api/v1';
    const app=createApp({frontendOrigin:origin,catalog:createCatalogRepository(pool),checkDatabase:async()=>{},pool});
    const admin=request.agent(app),member=request.agent(app),other=request.agent(app);
    const login=async(agent:typeof admin,index:number)=>{
      const {email,role}=identities[index];
      const res=await agent.post(api+(role==='admin'?'/admin/auth/login':'/auth/login')).set('Origin',origin).send(role==='admin'?{email,password}:{identifier:email,password});
      assert.equal(res.status,200,JSON.stringify(res.body));
      return res.body.data.csrfToken as string;
    };
    const adminToken=await login(admin,0),memberToken=await login(member,1);
    await login(other,2);
    const path=api+'/admin/care-profiles';
    const write=(agent:typeof admin,token:string,method:'post'|'patch'|'put',url:string,body:unknown)=>
      agent[method](url).set('Origin',origin).set('X-CSRF-Token',token).send(body).then(r=>r);
    const adminWrite=(method:'post'|'patch',url:string,body:unknown)=>write(admin,adminToken,method,url,body);
    const memberWrite=(method:'post'|'patch'|'put',url:string,body:unknown)=>write(member,memberToken,method,api+'/member'+url,body);
    const success=(response:request.Response,status=200)=>{
      assert.equal(response.status,status,JSON.stringify(response.body));
      return response.body.data;
    };

    assert.equal((await member.get(path)).status,401);
    assert.equal((await admin.get(path)).status,200);
    const input={
      title:'Perawatan uji',applicability:'Khusus pot dengan media tanah.',
      sources:{cultivationMethod:'Tanah',growthStage:'Bibit',references:[
        {title:'Watering the vegetable garden',url:'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/watering-the-vegetable-garden'},
      ]},templates:[
        {ruleKey:'moisture',speciesCareActionId:String(moisture.id),label:'Periksa kelembapan',taskKind:'check',time:'07:00',instructions:'Periksa media.'},
        {ruleKey:'nutrition',speciesCareActionId:String(nutrition.id),label:'Tinjau nutrisi',taskKind:'check',time:'08:00',recurrence:'weekly',weekdaysMask:21,instructions:'Amati pertumbuhan.'},
      ],
    };
    const {createdCultivationId:pet}=success(await memberWrite('post','/cultivations',{species_slug:slug,nickname:'Pot Uji',
      pet_mode:'individual',quantity:1,location_label:'',ownership_confirmed:true,client_request_id:randomUUID()}));
    const planPath=`/cultivations/${pet}/care-plan`;
    const getPlan=async()=>success(await member.get(api+'/member'+planPath));
    assert.equal((await other.get(api+'/member'+planPath)).status,404);
    assert.equal((await getPlan()).recommendation,null);

    const wrong={...input,speciesId,templates:[{...input.templates[0],speciesCareActionId:String(foreignAction.id)}]};
    assert.equal((await adminWrite('post',path,wrong)).status,422);
    assert.equal((await adminWrite('post',path,{...input,speciesId,templates:[{...input.templates[0],recurrence:'weekly',weekdaysMask:128}]})).status,422);
    const {id:draft}=success(await adminWrite('post',path,{...input,speciesId,sources:{}}),201);
    assert.equal((await getPlan()).recommendation,null);
    const publish=(id:string)=>adminWrite('post',path+'/'+id+'/publish',{confirmed:true});
    assert.equal((await publish(draft)).status,422);
    success(await adminWrite('patch',path+'/'+draft,input));
    const concurrent=await Promise.all([publish(draft),publish(draft)]);
    assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
    assert.equal((await adminWrite('patch',path+'/'+draft,input)).status,409);
    const suggestion=(await getPlan()).recommendation;
    assert.equal(suggestion.id,draft);
    assert.equal(suggestion.sources,undefined);
    assert.ok(suggestion.definitions.every((d:EffectiveDefinition)=>!d.isConfirmed));
    assert.deepEqual((await getPlan()).effective,[]);
    assert.equal((await memberWrite('post',planPath+'/accept',{profileId:draft,confirmed:false})).status,422);
    success(await memberWrite('patch','/preferences',{cultivationTimezone:'Asia/Makassar',cultivationTimezoneSource:'device'}));
    const accepted=success(await memberWrite('post',planPath+'/accept',{profileId:draft,confirmed:true,context:{growiNgMedium:'soil'}}),422);
    assert.equal(accepted,undefined);
    const planBootstrap=success(await memberWrite('post',planPath+'/accept',{profileId:draft,confirmed:true,context:{growingMedium:'soil'}}));
    assert.equal(planBootstrap.defaultSchedules.length,2);
    assert.equal(planBootstrap.careRecords.length,0);
    let plan=await getPlan();
    assert.equal(plan.accepted.timezone,'Asia/Makassar');
    const metricsBefore=JSON.stringify(planBootstrap.cultivations.find((p:{id:string})=>p.id===pet).metrics);
    success(await memberWrite('patch','/preferences',{cultivationTimezone:'Asia/Jayapura',cultivationTimezoneSource:'manual'}));
    assert.equal((await getPlan()).accepted.timezone,'Asia/Makassar');
    const [prefs]=await rows(pool,'SELECT preferences_json FROM user_preferences WHERE user_id=?',[memberId]);
    assert.equal(prefs.preferences_json.fixture,true);

    const save=(patch:Record<string,unknown>)=>memberWrite('post','/schedules',{
      cultivation_id:pet,slot:'action1',time:'06:00',enabled:true,...patch,
    });
    const custom=success(await save({rule:{taskKind:'check',recurrence:'weekly',weekdaysMask:21,label:'Periksa media'}}));
    assert.equal(custom.schedules[0].timezone,'Asia/Makassar');
    const check=custom.schedules[0].id;
    plan=await getPlan();
    assert.deepEqual(plan.effective.map((d:EffectiveDefinition)=>d.source),['custom','default']);
    assert.equal((await memberWrite('post',`/schedules/${check}/complete`,{client_event_id:randomUUID()})).status,422);
    assert.equal((await memberWrite('post',`/schedules/default:${pet}:1/complete`,{client_event_id:randomUUID()})).status,422);
    const two=success(await save({time:'17:00',rule:{taskKind:'direct',recurrence:'interval',intervalDays:3,effectiveFrom:'2026-12-02'}}));
    const interval=two.schedules.find((s:{time:string})=>s.time==='17:00').id;
    assert.equal((await getPlan()).effective.length,3);
    assert.equal(two.careRecords.length,0);
    assert.equal(JSON.stringify(two.cultivations.find((p:{id:string})=>p.id===pet).metrics),metricsBefore);
    const mode=(mode:string)=>memberWrite('put',planPath+'/actions/'+moisture.id,{mode});
    success(await mode('paused'));
    assert.deepEqual((await getPlan()).effective.map((d:EffectiveDefinition)=>d.source),['default']);
    const clock=new Date('2026-12-01T16:30:00Z');
    await assert.rejects(transaction(pool,db=>performCare(db,memberId,pet,'action1',randomUUID(),interval,clock)),{status:409});
    success(await mode('custom'));
    await assert.rejects(transaction(pool,db=>performCare(db,memberId,pet,'action1',randomUUID(),interval,new Date('2026-12-02T16:30:00Z'))),
      {code:'SCHEDULE_DATE_INELIGIBLE'});
    const event=randomUUID();
    const performed=await transaction(pool,db=>performCare(db,memberId,pet,'action1',event,interval,clock));
    assert.equal(performed.affectedPetCount,1);
    await transaction(pool,db=>performCare(db,memberId,pet,'action1',event,interval,clock));
    const completed=await rows(pool,"SELECT schedule_id,DATE_FORMAT(local_date,'%Y-%m-%d') AS day FROM care_logs WHERE user_cultivation_id=?",[pet]);
    assert.deepEqual(completed.map(r=>[String(r.schedule_id),r.day]),[[interval,'2026-12-02']]);
    const restored=success(await mode('inherit'));
    assert.equal(restored.schedules.filter((s:{enabled:boolean})=>s.enabled).length,0);
    assert.equal((await getPlan()).effective.filter((d:EffectiveDefinition)=>d.source==='default').length,2);

    // Legacy rows retain the original ID and completion behavior, including local-date idempotency.
    const legacy=success(await save({time:'09:00'})).schedules.find((s:{time:string})=>s.time==='09:00');
    assert.equal(legacy.rule.taskKind,'direct');
    const manualEvent=randomUUID();
    const legacyResult=success(await memberWrite('post',`/schedules/${legacy.id}/complete`,{client_event_id:manualEvent}));
    assert.equal(legacyResult.careResult.affectedPetCount,1);
    await memberWrite('post',`/schedules/${legacy.id}/complete`,{client_event_id:manualEvent});
    await assert.rejects(pool.execute('DELETE FROM species_care_profiles WHERE id=?',[draft]),{code:'ER_ROW_IS_REFERENCED_2'});

    const {id:next}=success(await adminWrite('post',path+'/'+draft+'/clone',{}));
    success(await publish(next));
    plan=await getPlan();
    assert.equal(plan.accepted.id,draft);
    assert.equal(plan.accepted.status,'retired');
    assert.equal(plan.recommendation.id,next);
    assert.equal((await memberWrite('post',planPath+'/accept',{profileId:draft,confirmed:true})).status,409);
    success(await memberWrite('post',planPath+'/accept',{profileId:next,confirmed:true}));
    assert.equal((await getPlan()).accepted.id,next);
    const published=await rows(pool,"SELECT id FROM species_care_profiles WHERE species_id=? AND status='published'",[speciesId]);
    assert.deepEqual(published.map(p=>String(p.id)),[next]);
    success(await adminWrite('post',path+'/'+next+'/retire',{confirmed:true}));
    assert.equal((await getPlan()).recommendation,null);
    success(await memberWrite('post',`/cultivations/${pet}/archive`,{reason:'sold'}));
    assert.equal((await getPlan()).accepted.id,next);
    assert.deepEqual((await getPlan()).effective,[]);
    assert.equal((await save({})).status,409);
    const logs=await rows(pool,'SELECT id FROM care_logs WHERE user_cultivation_id=?',[pet]);
    assert.equal(logs.length,2);
    const audits=await rows(pool,"SELECT action FROM admin_audit_logs WHERE entity_type='species_care_profiles' AND entity_id IN (?,?)",[draft,next]);
    assert.ok(audits.some(a=>a.action==='publish')&&audits.some(a=>a.action==='retire-replaced'));
  } finally {await pool.end();}
});
