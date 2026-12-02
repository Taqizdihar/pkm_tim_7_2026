import assert from 'node:assert/strict';
import {createECDH,randomBytes,randomUUID} from 'node:crypto';
import test from 'node:test';
import mysql,{type Pool,type PoolConnection,type ResultSetHeader} from 'mysql2/promise';
import {generateVAPIDKeys} from 'web-push';
import {transaction} from '../src/modules/admin/provision.js';
import {completeOccurrence,occurrenceCompletionInput,resolveConcern,concernResolutionInput} from '../src/modules/care-condition/completion.js';
import {sqlUtc} from '../src/modules/care-condition/policy.js';
import {lockMember} from '../src/modules/member-auth/service.js';
import {rows} from '../src/modules/member/shared.js';
import {changeReadState} from '../src/modules/notifications/repository.js';
import {loadPushConfig} from '../src/modules/push/config.js';
import {hashPushEndpoint,protectCredentials} from '../src/modules/push/credentials.js';
import {claimDeliveries,finalizeDelivery} from '../src/modules/push/delivery-repository.js';
import {eligibleMemberBatch} from '../src/modules/push/eligibility.js';
import {carePushPayload,pushTopic,type PushPayload} from '../src/modules/push/payload.js';
import {deliveryOutcome} from '../src/modules/push/retry-policy.js';
import {inspectPushSchema} from '../src/modules/push/schema.js';
import {PushTransportError,sendWebPush,type PushTransport} from '../src/modules/push/transport.js';
import {createPushWorker} from '../src/modules/push/worker.js';
import {readPushWorkerHealth} from '../src/modules/push/worker-health.js';

const instant=(date:string)=>new Date(date);

test('push classification bounds Retry-After, TTL, transient retries and terminal outcomes',()=>{
  const now=instant('2026-08-01T00:00:00Z'),expires=instant('2026-08-01T00:10:00Z');
  const result=(statusCode:number,retryAfter?:string,attempt=1,deadline=expires)=>
    deliveryOutcome({statusCode,retryAfter},attempt,5,now,deadline,()=>0);
  assert.deepEqual(result(202),{state:'accepted',httpStatus:202});
  for(const status of [404,410])
    assert.deepEqual(result(status),{state:'failed',code:'providerGone',httpStatus:status,revoke:true});
  for(const status of [401,403]) assert.equal(result(status).code,'providerUnauthorized');
  for(const status of [302,400,413]) assert.equal(result(status).state,'failed');
  assert.equal(result(429,'75').retryAt?.toISOString(),'2026-08-01T00:01:15.000Z');
  assert.equal(result(429,'Sat, 01 Aug 2026 00:01:15 GMT').retryAt?.toISOString(),'2026-08-01T00:01:15.000Z');
  assert.equal(result(429,'xyz').retryAt?.toISOString(),'2026-08-01T00:00:30.000Z');
  assert.equal(result(429,'34768000').state,'skipped');
  assert.equal(result(503,undefined,4).retryAt?.toISOString(),'2026-08-01T00:04:00.000Z');
  assert.equal(result(503,undefined,5).code,'attemptLimit');
  assert.equal(result(503,undefined,1,instant('2026-08-01T00:00:30Z')).code,'retryDeadline');
  assert.equal(deliveryOutcome(new PushTransportError('requestTimeout',true),1,5,now,expires).state,'retry');
  assert.equal(deliveryOutcome(new PushTransportError('endpointRejected',false),1,5,now,expires).state,'failed');
});

test('payload contains only routing metadata and the stable topic meets provider limits',()=>{
  assert.deepEqual(carePushPayload('9007199254740993','care_concern'),{
    version:1,type:'care-reminder',notificationId:'9007199254740993',kind:'care_concern',
  });
  assert.match(pushTopic('81975'),/^[A-Za-z0-9_-]{32}$/);
  assert.equal(pushTopic('81975'),pushTopic('81975'));
  assert.notEqual(pushTopic('81975'),pushTopic('81976'));
});

test('disabled worker does not request a database connection; unsafe endpoints fail before transport',async()=>{
  assert.deepEqual(await createPushWorker({} as Pool,loadPushConfig({})).cycle(),{status:'disabled'});
  await assert.rejects(sendWebPush({endpoint:'https://example.test/capability',keys:{auth:'',p256dh:''}},
    {version:1,type:'test'},{vapid:{...generateVAPIDKeys(),subject:'mailto:fixture@example.test',keyId:'fixture'},
      timeoutMs:1000,ttlSeconds:60}),{reason:'endpointRejected',retryable:false});
});

test('worker with no push schema stops before any write or network attempt',async()=>{
  let reads=0;
  const absent={query:async()=>{reads++;return [[]];}} as unknown as Pool;
  const keys=generateVAPIDKeys();
  const config=loadPushConfig({WEB_PUSH_ENABLED:'true',PUSH_WORKER_ENABLED:'true',VAPID_SUBJECT:'mailto:fixture@example.test',
    VAPID_PUBLIC_KEY:keys.publicKey,VAPID_PRIVATE_KEY:keys.privateKey,
    PUSH_SUBSCRIPTION_ENCRYPTION_KEY:randomBytes(32).toString('base64url')});
  const worker=createPushWorker(absent,config,{transport:async()=>{throw Error('Transport must remain unused');}});
  assert.deepEqual(await worker.cycle(),{status:'schema-not-ready',schema:'absent'});
  assert.ok(reads>0);
});

const schema=process.env.PHASE9G_WORKER_TEST_SCHEMA;
test('isolated MySQL evaluates and delivers reminders without an open app, with fair scans and pre-send validation',{skip:!schema},async t=>{
  assert.match(schema!,/^dewi_sri_phase9g_[a-z0-9_]+$/);
  const pool=mysql.createPool({host:'127.0.0.1',port:Number(process.env.PHASE9G_TEST_PORT??3306),
    user:process.env.PHASE9G_TEST_USER??'root',password:process.env.PHASE9G_TEST_PASSWORD??'',
    database:schema,bigNumberStrings:true,supportBigNumbers:true});
  const fixtureUsers:string[]=[];
  let syntheticProfile:string|undefined;
  t.after(async()=>{
    try {
      if(fixtureUsers.length)await pool.query('DELETE FROM users WHERE id IN (?)',[fixtureUsers]);
      if(syntheticProfile){
        await pool.execute('DELETE FROM species_default_schedules WHERE care_profile_id=?',[syntheticProfile]);
        await pool.execute('DELETE FROM species_care_profiles WHERE id=?',[syntheticProfile]);
      }
      await pool.execute("DELETE FROM app_settings WHERE setting_key='push_worker_status_v1'");
    } finally {await pool.end();}
  });
  assert.equal((await rows(pool,'SELECT DATABASE() AS name'))[0].name,schema);
  const ready=await inspectPushSchema(pool);
  assert.equal(ready.status,'ready',ready.issues.join('\n'));
  const key=generateVAPIDKeys(),encryption=randomBytes(32);
  const config=loadPushConfig({WEB_PUSH_ENABLED:'true',PUSH_WORKER_ENABLED:'true',VAPID_SUBJECT:'mailto:fixture@example.test',
    VAPID_PUBLIC_KEY:key.publicKey,VAPID_PRIVATE_KEY:key.privateKey,PUSH_SUBSCRIPTION_ENCRYPTION_KEY:encryption.toString('base64url'),
    PUSH_MEMBER_BATCH_SIZE:'1',PUSH_DELIVERY_CONCURRENCY:'2',PUSH_DELIVERY_BATCH_SIZE:'10',PUSH_MAX_ATTEMPTS:'3',
    PUSH_EVENT_MAX_AGE_SECONDS:'1800'});
  assert.equal(config.status,'configured');
  const keyId=config.vapid!.keyId;
  let now=instant('2026-08-31T21:50:00Z');
  const short=randomUUID().slice(0,10);
  const appLock=<T>(user:string,run:(db:PoolConnection)=>Promise<T>)=>
    transaction(pool,async db=>{await lockMember(db,user);return run(db);});
  const makeMember=async(name:string,status='active',reminders=true,required=false)=>{
    const [result]=await pool.execute<ResultSetHeader>(`INSERT INTO users (name,email,status,must_change_password)
      VALUES (?,?,?,?)`,['Synthetic phase 9G '+name,`worker-${short}-${name}@example.test`,status,required]);
    const id=String(result.insertId);
    fixtureUsers.push(id);
    await pool.execute("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='member'",[id]);
    await pool.execute('INSERT INTO user_preferences (user_id,reminder_enabled) VALUES (?,?)',[id,reminders]);
    const session=randomBytes(32).toString('hex');
    await pool.execute('INSERT INTO member_sessions (user_id,token_hash,created_at,expires_at) VALUES (?,?,?,?)',
      [id,session,'2026-08-31 20:00:00','2026-08-31 21:00:00']);
    return {id,session};
  };
  const addDevice=async(member:Awaited<ReturnType<typeof makeMember>>,activated='2026-08-31 21:45:00')=>{
    const endpoint='https://fcm.googleapis.com/fcm/send/fixture-'+randomUUID();
    const browser=createECDH('prime256v1');
    const credentials={endpoint,keys:{p256dh:browser.generateKeys().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
    const hash=hashPushEndpoint(endpoint),protectedValue=protectCredentials(credentials,encryption,hash);
    const [row]=await pool.execute<ResultSetHeader>(`INSERT INTO member_push_subscriptions
      (user_id,endpoint_hash,credentials,vapid_key_id,session_hash,installation_id,device_label,activated_at,last_confirmed_at)
      VALUES (?,?,?,?,?,?,'Perangkat Uji',?,?)`,[member.id,hash,protectedValue,keyId,member.session,randomUUID(),activated,activated]);
    return {id:String(row.insertId),endpoint};
  };
  const owner=await makeMember('owner'),other=await makeMember('other');
  const device=await addDevice(owner),second=await addDevice(owner),foreign=await addDevice(other);
  await makeMember('no-device');
  await addDevice(await makeMember('off','active',false));
  await addDevice(await makeMember('disabled','disabled'));
  await addDevice(await makeMember('required','active',true,true));

  const [catalog]=await rows(pool,`SELECT s.id AS species_id,sca.id AS action_id FROM species s
    JOIN species_care_actions sca ON sca.species_id=s.id WHERE s.slug='petelur' AND sca.slot_key='action2'`);
  const makePet=async(nickname:string)=>{
    const [result]=await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
      (user_id,species_id,nickname,status,ownership_confirmed_at,started_at)
      VALUES (?,?,?,'active','2026-08-30','2026-08-30')`,[owner.id,catalog.species_id,nickname]);
    return String(result.insertId);
  };
  const addRule=async(pet:string,timezone:string,recurrence:'daily'|'weekly'|'interval',priority:string,grace:number)=>{
    const [schedule]=await pool.execute<ResultSetHeader>(`INSERT INTO care_schedules (user_cultivation_id,species_care_action_id,
      care_time,recurrence,timezone) VALUES (?,?,'07:00',?,?)`,[pet,catalog.action_id,recurrence,timezone]);
    await pool.execute(`INSERT INTO care_schedule_rules
      (schedule_id,label,task_kind,effective_from,grace_minutes,priority,weekdays_mask,interval_days)
      VALUES (?,'Cek air uji','check','2026-09-01',?,?,?,?)`,[schedule.insertId,grace,priority,
      recurrence==='weekly'?2:null,recurrence==='interval'?2:null]);
  };
  const sensible=await makePet('Uji WIB'),weekly=await makePet('Uji WIT'),defaultPet=await makePet('Uji WITA');
  await addRule(sensible,'Asia/Jakarta','daily','important',30);
  await addRule(weekly,'Asia/Jayapura','weekly','important',30);
  const rarer=await makePet('Uji dua hari');
  await addRule(rarer,'Asia/Jayapura','interval','routine',10);

  const [version]=await rows(pool,'SELECT MAX(version) AS latest FROM species_care_profiles WHERE species_id=?',[catalog.species_id]);
  const [profile]=await pool.execute<ResultSetHeader>(`INSERT INTO species_care_profiles
    (species_id,version,title,status,applicability_note,source_json)
    VALUES (?,?,'Default worker fixture','published','Synthetic',JSON_ARRAY())`,[catalog.species_id,Number(version.latest)+1]);
  syntheticProfile=String(profile.insertId);
  await pool.execute(`INSERT INTO species_default_schedules (care_profile_id,species_care_action_id,rule_key,label,
    task_kind,recurrence,care_time,grace_minutes,priority) VALUES (?,?,'water-worker-fixture','Cek air bawaan uji',
    'check','daily','07:00',30,'essential')`,[syntheticProfile,catalog.action_id]);
  await pool.execute(`INSERT INTO cultivation_care_plans (user_cultivation_id,care_profile_id,timezone,effective_from,confirmed_at)
    VALUES (?,?,'Asia/Makassar','2026-09-01','2026-08-31 21:00:00')`,[defaultPet,syntheticProfile]);

  await pool.execute("DELETE FROM app_settings WHERE setting_key='push_worker_status_v1'");
  const first=await eligibleMemberBatch(pool,'0',keyId,now,1);
  assert.deepEqual(first,{members:[owner.id],nextCursor:owner.id});
  assert.deepEqual(await eligibleMemberBatch(pool,first.nextCursor,keyId,now,1),{members:[other.id],nextCursor:'0'});
  assert.equal((await readPushWorkerHealth(pool,config,now)).workerStatus,'stopped');

  const transmissions:{payload:PushPayload;device:string;topic?:string;ttl:number}[]=[];
  let mode:'ok'|'single-rate'|'transient'|'gone'='ok';
  let rateUsed=false;
  const transport:PushTransport=async(credentials,payload,options)=>{
    const target=credentials.endpoint===device.endpoint?'primary':credentials.endpoint===second.endpoint?'secondary':'foreign';
    transmissions.push({payload,device:target,topic:options.topic,ttl:options.ttlSeconds});
    if(mode==='single-rate'&&target==='secondary'&&!rateUsed) {
      rateUsed=true;
      return {statusCode:429,retryAfter:'35'};
    }
    if(mode==='gone'&&target==='secondary')return {statusCode:410};
    if(mode==='transient')return {statusCode:500};
    return {statusCode:202};
  };
  let worker=createPushWorker(pool,config,{clock:()=>now,transport,jitter:()=>0});
  const at=async(when:string)=>{
    now=instant(when);
    for(let i=0;i<2;i++){
      const result=await worker.cycle();
      assert.equal(result.status,'ready');
      assert.equal(result.evaluationErrors,0);
      assert.equal(result.deliveryErrors,0);
    }
  };
  const notices=(pet:string)=>rows(pool,`SELECT n.id,n.occurrence_id,n.notification_kind,n.resolution_reason,
    DATE_FORMAT(n.triggered_at_utc,'%Y-%m-%dT%H:%i:%s.000Z') AS triggered
    FROM member_notifications n JOIN care_schedule_occurrences o ON o.id=n.occurrence_id
    WHERE n.user_id=? AND o.user_cultivation_id=? ORDER BY n.id`,[owner.id,pet]);
  const deliveryRows=(notice:string)=>rows(pool,`SELECT id,subscription_id,state,attempt_count,last_http_status,last_failure_code,
    DATE_FORMAT(next_attempt_at,'%Y-%m-%dT%H:%i:%s.000Z') AS due
    FROM member_push_deliveries WHERE notification_id=? ORDER BY subscription_id`,[notice]);
  const payloads=()=>transmissions.map(x=>x.payload);

  await at(now.toISOString());
  assert.equal(transmissions.length,0);
  assert.equal((await readPushWorkerHealth(pool,config,now)).workerStatus,'running');
  assert.equal((await readPushWorkerHealth(pool,config,instant('2026-09-01T00:00:00Z'))).workerStatus,'stopped');
  mode='single-rate';
  now=instant('2026-08-31T22:05:00Z');
  const peer=createPushWorker(pool,config,{clock:()=>now,transport,jitter:()=>0});
  const simultaneous=await Promise.all([worker.cycle(),worker.cycle(),peer.cycle()]);
  assert.equal(simultaneous.filter(run=>run.status==='busy').length,1);
  for(const run of simultaneous)if(run.status==='ready'){
    assert.equal(run.evaluationErrors,0);
    assert.equal(run.deliveryErrors,0);
  }
  await at('2026-08-31T22:05:00Z');
  const [witNotice]=await notices(weekly),[routineNotice]=await notices(rarer);
  assert.equal(witNotice.triggered,'2026-08-31T22:00:00.000Z');
  assert.equal(routineNotice.triggered,witNotice.triggered);
  const witLedger=await deliveryRows(String(witNotice.id)),routineLedger=await deliveryRows(String(routineNotice.id));
  const [retry]=[...witLedger,...routineLedger].filter(item=>item.state==='retry');
  assert.equal(retry.due,'2026-08-31T22:05:35.000Z');
  assert.equal(witLedger.length,2);
  assert.equal(transmissions.length,4);
  assert.ok(transmissions.every(item=>item.ttl>0&&item.ttl<=900));
  assert.ok(transmissions.every(item=>!JSON.stringify(item.payload).includes('Uji')));

  const topicBefore=transmissions.find(item=>item.topic===pushTopic(String(retry.id)))?.topic;
  const sentBefore=transmissions.length;
  worker=createPushWorker(pool,config,{clock:()=>now,transport,jitter:()=>0});
  await at('2026-08-31T22:05:34Z');
  assert.equal(transmissions.length,sentBefore);
  await at('2026-08-31T22:05:36Z');
  assert.equal(transmissions.length,sentBefore+1);
  assert.equal(topicBefore,transmissions.at(-1)?.topic);
  assert.equal((await deliveryRows(String(witNotice.id))).filter(x=>x.state==='accepted').length,2);

  const olderClaimAt=instant('2026-08-31T22:06:00Z');
  const foreignInsert=async(notice:string)=>{
    const utc=sqlUtc(olderClaimAt);
    const [insert]=await pool.execute<ResultSetHeader>(`INSERT INTO member_push_deliveries
      (notification_id,subscription_id,state,queued_at,next_attempt_at,expires_at)
      VALUES (?,?,'queued',?,?, '2026-08-31 22:19:00')`,[notice,foreign.id,utc,utc]);
    return String(insert.insertId);
  };
  const wrongDelivery=await foreignInsert(String(witNotice.id));
  const claims=(await Promise.all([claimDeliveries(pool,olderClaimAt,5,5),claimDeliveries(pool,olderClaimAt,5,5)])).flat();
  assert.equal(claims.filter(item=>item.id===wrongDelivery).length,1);
  const expiredAt=instant('2026-08-31T22:06:06Z');
  const [newClaim]=await claimDeliveries(pool,expiredAt,5,5);
  assert.equal(newClaim.id,wrongDelivery);
  assert.notEqual(newClaim.lease,claims[0].lease);
  assert.equal(await finalizeDelivery(pool,claims[0],{state:'accepted',httpStatus:202},expiredAt),false);
  assert.equal(await finalizeDelivery(pool,newClaim,{state:'retry',retryAt:expiredAt,code:'fixtureReclaimed'},expiredAt),true);
  const beforeWrong=transmissions.length;
  await at('2026-08-31T22:06:07Z');
  assert.equal(transmissions.length,beforeWrong);
  assert.equal((await deliveryRows(String(witNotice.id))).find(x=>x.id===wrongDelivery)?.state,'skipped');

  mode='transient';
  await at('2026-08-31T23:05:00Z');
  const [wita]=await notices(defaultPet);
  assert.equal(wita.triggered,'2026-08-31T23:00:00.000Z');
  assert.ok((await deliveryRows(String(wita.id))).every(item=>item.state==='retry'));
  await appLock(owner.id,db=>changeReadState(db,owner.id,'read',now,String(wita.id)));
  const countRead=transmissions.length;
  await at('2026-08-31T23:05:31Z');
  assert.equal(transmissions.length,countRead);
  assert.ok((await deliveryRows(String(wita.id))).every(item=>item.state==='skipped'));

  mode='gone';
  await at('2026-09-01T00:05:00Z');
  const [wib]=await notices(sensible);
  assert.equal(wib.triggered,'2026-09-01T00:00:00.000Z');
  const gone=(await deliveryRows(String(wib.id))).find(item=>String(item.subscription_id)===second.id)!;
  assert.deepEqual([gone.state,gone.last_http_status,gone.last_failure_code],['failed',410,'providerGone']);
  const [revoked]=await rows(pool,'SELECT credentials,session_hash,revocation_reason FROM member_push_subscriptions WHERE id=?',[second.id]);
  assert.deepEqual([revoked.credentials,revoked.session_hash,revoked.revocation_reason],[null,null,'providerGone']);

  mode='ok';
  const beforeDowntime=transmissions.length;
  await at('2026-09-01T03:00:00Z');
  assert.equal(transmissions.length,beforeDowntime);
  assert.equal((await notices(sensible))[0].resolution_reason,'superseded');
  assert.equal((await deliveryRows(String((await notices(sensible)).find(item=>item.notification_kind==='care_overdue')!.id))).length,0);
  assert.equal((await deliveryRows(String((await notices(rarer)).find(item=>item.notification_kind==='care_overdue')!.id))).length,0);

  mode='transient';
  await at('2026-09-02T00:05:00Z');
  const newNotice=(await notices(sensible)).find(item=>item.triggered==='2026-09-02T00:00:00.000Z')!;
  assert.equal((await deliveryRows(String(newNotice.id)))[0].state,'retry');
  const privateNote='Synthetic note excluded from provider payload';
  await appLock(owner.id,async db=>{
    await completeOccurrence(db,owner.id,String(newNotice.occurrence_id),
      occurrenceCompletionInput.parse({confirmed:true,outcome:'checked-concern',client_event_id:randomUUID(),note:privateNote}),now);
    // The inspection repository timestamps receipt with MySQL's wall clock. Align the isolated fixture with the injected clock.
    await db.execute('UPDATE care_schedule_occurrences SET recorded_at_utc=? WHERE id=?',[sqlUtc(now),String(newNotice.occurrence_id)]);
  });
  mode='ok';
  const beforeConcern=transmissions.length;
  await at('2026-09-02T00:05:31Z');
  const newPushes=payloads().slice(beforeConcern);
  assert.equal(newPushes.length,1);
  assert.equal(newPushes[0].type==='care-reminder'&&newPushes[0].kind,'care_concern');
  assert.equal((await deliveryRows(String(newNotice.id)))[0].state,'skipped');
  assert.ok(!JSON.stringify(newPushes).includes(privateNote));
  await appLock(owner.id,db=>resolveConcern(db,owner.id,String(newNotice.occurrence_id),
    concernResolutionInput.parse({confirmed:true,client_event_id:randomUUID()})));
  await at('2026-09-02T00:06:00Z');
  assert.equal((await notices(sensible)).find(item=>item.notification_kind==='care_concern')?.resolution_reason,'concern_resolved');

  mode='transient';
  await at('2026-09-03T00:05:00Z');
  const nextDue=(await notices(sensible)).find(item=>item.triggered==='2026-09-03T00:00:00.000Z')!;
  assert.equal((await deliveryRows(String(nextDue.id)))[0].state,'retry');
  await appLock(owner.id,db=>changeReadState(db,owner.id,'dismiss',now,String(nextDue.id)));
  let beforeChange=transmissions.length;
  await at('2026-09-03T00:05:31Z');
  assert.equal(transmissions.length,beforeChange);
  assert.equal((await deliveryRows(String(nextDue.id)))[0].state,'skipped');

  await at('2026-09-04T00:05:00Z');
  const disabledDue=(await notices(sensible)).find(item=>item.triggered==='2026-09-04T00:00:00.000Z')!;
  assert.equal((await deliveryRows(String(disabledDue.id)))[0].state,'retry');
  await appLock(owner.id,db=>db.execute("UPDATE users SET status='disabled' WHERE id=?",[owner.id]));
  beforeChange=transmissions.length;
  await at('2026-09-04T00:05:31Z');
  assert.equal(transmissions.length,beforeChange);
  assert.equal((await deliveryRows(String(disabledDue.id)))[0].state,'skipped');

  assert.equal(Number((await rows(pool,`SELECT COUNT(*) AS total FROM care_logs l JOIN user_cultivations p
    ON p.id=l.user_cultivation_id WHERE p.user_id=?`,[owner.id]))[0].total),0);
  t.diagnostic('Three cultivation time zones, complete reconciliation and deterministic transport verified without an open app or provider calls.');
});
