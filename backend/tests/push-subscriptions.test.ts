import assert from 'node:assert/strict';
import {createECDH,randomBytes,randomUUID} from 'node:crypto';
import test from 'node:test';
import mysql,{type ResultSetHeader} from 'mysql2/promise';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {digest,hashPassword} from '../src/modules/auth/service.js';
import {createCatalogRepository} from '../src/modules/catalog/repository.js';
import {rows} from '../src/modules/member/shared.js';
import {loadPushConfig} from '../src/modules/push/config.js';
import {credentialVersion,hashPushEndpoint,protectCredentials,unprotectCredentials,validatePushCredentials} from '../src/modules/push/credentials.js';
import {canonicalPushEndpoint,createPinnedPushAgent,isPublicPushAddress,PushEndpointError} from '../src/modules/push/endpoint-policy.js';
import {inspectPushSchema,inspectPushStorage} from '../src/modules/push/schema.js';

const origin='http://localhost:3000';
const memberPush='/api/v1/member/push';

function pair() {
  const keys=createECDH('prime256v1');
  const publicKey=keys.generateKeys().toString('base64url');
  const privateKey=keys.getPrivateKey();
  return {publicKey,privateKey:Buffer.concat([Buffer.alloc(32-privateKey.length),privateKey]).toString('base64url')};
}

function configured() {
  const vapid=pair();
  return {
    WEB_PUSH_ENABLED:'true', VAPID_SUBJECT:'mailto:pengelola@example.test',
    VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey,
    PUSH_SUBSCRIPTION_ENCRYPTION_KEY:randomBytes(32).toString('base64url'),
    PUSH_TEST_NOTIFICATIONS_ENABLED:'true',
  };
}

function subscription(suffix=randomUUID()) {
  return {
    installationId:randomUUID(),endpoint:`https://fcm.googleapis.com/fcm/send/verification-${suffix}`,
    expirationTime:null,keys:{p256dh:pair().publicKey,auth:randomBytes(16).toString('base64url')},
    label:'Ponsel uji',platform:'Android',browser:'Chrome',
  };
}

test('push configuration fails closed and keeps activation separate from worker and tests',()=>{
  assert.equal(loadPushConfig({}).status,'disabled');
  assert.equal(loadPushConfig({WEB_PUSH_ENABLED:'false',PUSH_WORKER_ENABLED:'true'}).workerEnabled,false);
  assert.equal(loadPushConfig({WEB_PUSH_ENABLED:'on'}).status,'invalid-config');
  assert.equal(loadPushConfig({WEB_PUSH_ENABLED:'true'}).status,'invalid-config');
  const env=configured();
  const config=loadPushConfig(env);
  assert.equal(config.status,'configured');
  assert.equal(config.workerEnabled,false);
  assert.equal(config.testEnabled,true);
  assert.equal(config.vapid?.keyId,loadPushConfig(env).vapid?.keyId);
  assert.match(config.vapid!.keyId,/^[a-f0-9]{64}$/);
  for (const patch of [
    {VAPID_SUBJECT:'https://127.0.0.1/operator'},
    {VAPID_PRIVATE_KEY:pair().privateKey},
    {PUSH_SUBSCRIPTION_ENCRYPTION_KEY:'too-short'},
    {PUSH_REQUEST_TIMEOUT_MS:'30000',PUSH_LEASE_SECONDS:'10'},
    {PUSH_DELIVERY_TTL_SECONDS:'900',PUSH_EVENT_MAX_AGE_SECONDS:'600'},
    {PUSH_MAX_ATTEMPTS:'100'},
  ]) assert.equal(loadPushConfig({...env,...patch}).status,'invalid-config');
});

test('endpoint policy accepts only supported vendor hostnames and pins validated addresses',async()=>{
  assert.equal(canonicalPushEndpoint('https://FCM.googleapis.com:443/a'),'https://fcm.googleapis.com/a');
  for(const endpoint of ['https://updates.push.services.mozilla.com/a','https://web.push.apple.com/a','https://wns2-test.notify.windows.com/a']) {
    assert.equal(canonicalPushEndpoint(endpoint),endpoint);
  }
  for(const endpoint of [
    'https://fcm.googleapis.com.evil.invalid/a','https://evilpush.apple.com/a','https://evilnotify.windows.com/a',
    'https://@fcm.googleapis.com/a','https://name:password@fcm.googleapis.com/a','https://fcm.googleapis.com:444/a',
    'http://fcm.googleapis.com/a','https://127.0.0.1/a','https://[::1]/a','https://fcm.googleapis.com/a#private',
    'https://fcm.googleapis.com','https://fcm.googleapis.com\\a',
  ]) assert.throws(()=>canonicalPushEndpoint(endpoint),PushEndpointError);
  for(const [address,family] of [
    ['169.254.169.254',4],['10.0.0.1',4],['100.64.0.1',4],['127.0.0.1',4],['224.0.0.1',4],
    ['::ffff:192.168.0.1',6],['fc00::1',6],['fe80::1',6],['2001:db8::1',6],['2002::1',6],
  ] as const) assert.equal(isPublicPushAddress(address,family),false);
  const endpoint='https://fcm.googleapis.com/a';
  await assert.rejects(createPinnedPushAgent(endpoint,100,async()=>[
    {address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4},
  ]),{code:'PUSH_ENDPOINT_UNSAFE'});
  await assert.rejects(createPinnedPushAgent(endpoint,5,()=>new Promise(()=>{})),{code:'PUSH_DNS_TIMEOUT'});
  let resolutions=0;
  const agent=await createPinnedPushAgent(endpoint,100,async hostname=>{
    assert.equal(hostname,'fcm.googleapis.com');
    resolutions++;
    return [{address:'8.8.8.8',family:4},{address:'2001:4860:4860::8888',family:6}];
  });
  const lookup=agent.options.lookup!;
  lookup('fcm.googleapis.com',{family:4},(error,address)=>{assert.equal(error,null);assert.equal(address,'8.8.8.8');});
  lookup('wrong.invalid',{family:4},error=>assert.ok(error));
  assert.equal(resolutions,1);
  agent.destroy();
});

test('protected subscription credentials use fresh nonces and an authenticated endpoint identity',()=>{
  const credentials=validatePushCredentials(subscription());
  const key=randomBytes(32),hash=hashPushEndpoint(credentials.endpoint);
  const encrypted=protectCredentials(credentials,key,hash);
  assert.notDeepEqual(encrypted,protectCredentials(credentials,key,hash));
  assert.equal(encrypted.includes(Buffer.from(credentials.endpoint)),false);
  assert.deepEqual(unprotectCredentials(encrypted,key,hash,credentialVersion),credentials);
  assert.throws(()=>unprotectCredentials(encrypted,key,randomBytes(32),credentialVersion));
  assert.throws(()=>unprotectCredentials(encrypted,key,hash,2));
  const tampered=Buffer.from(encrypted);
  tampered[tampered.length-1]^=1;
  assert.throws(()=>unprotectCredentials(tampered,key,hash,credentialVersion));
  assert.throws(()=>validatePushCredentials({...credentials,keys:{...credentials.keys,p256dh:Buffer.alloc(65).toString('base64url')}}));
});

test('push storage reports absence before migration',async()=>{
  const database={query:async()=>[[]]} as unknown as Parameters<typeof inspectPushStorage>[0];
  const {status,issues}=await inspectPushStorage(database);
  assert.equal(status,'absent');
  assert.deepEqual(issues,['member_push_subscriptions missing','member_push_deliveries missing']);
});

const schema=process.env.PHASE9G_SUBSCRIPTION_TEST_SCHEMA;
test('isolated MySQL validates subscription HTTP security, device lifecycle and migration', {skip:!schema},async t=>{
  assert.match(schema!,/^dewi_sri_phase9g_[a-z0-9_]+$/);
  const pool=mysql.createPool({
    host:'127.0.0.1',port:Number(process.env.PHASE9G_TEST_PORT??3306),
    user:process.env.PHASE9G_TEST_USER??'root',password:process.env.PHASE9G_TEST_PASSWORD??'',
    database:schema,supportBigNumbers:true,bigNumberStrings:true,
  });
  const ownedIds:string[]=[];
  t.after(async()=>{
    try {
      if (ownedIds.length) await pool.query('DELETE FROM users WHERE id IN (?)',[ownedIds]);
    } finally { await pool.end(); }
  });
  const [database]=await rows(pool,'SELECT DATABASE() AS name');
  assert.equal(database.name,schema);
  assert.deepEqual(await inspectPushSchema(pool),{
    status:'ready',ready:true,issues:[],planningReady:true,conditionStatus:'ready',notificationStatus:'ready',
  });

  const suffix=randomUUID().slice(0,8),password='phase-9g-synthetic-browser-password',hash=await hashPassword(password);
  const identities=new Map<string,{id:string;email:string}>();
  for(const [name,role] of [['first','member'],['second','member'],['admin','admin']] as const) {
    const email=`phase9g-${name}-${suffix}@example.test`;
    const [record]=await pool.execute<ResultSetHeader>(
      "INSERT INTO users (name,email,password_hash,status) VALUES (?,?,?,'active')",[name,email,hash]);
    const id=String(record.insertId);
    ownedIds.push(id);
    identities.set(name,{id,email});
    await pool.execute('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code=?',[id,role]);
    await pool.execute('INSERT INTO user_preferences (user_id,reminder_enabled) VALUES (?,1)',[id]);
  }
  const config=loadPushConfig({...configured(),PUSH_MAX_SUBSCRIPTIONS_PER_MEMBER:'2'});
  const sent:string[]=[];
  let providerStatus=201;
  const app=createApp({frontendOrigin:origin,pool,push:config,checkDatabase:async()=>{},
    catalog:createCatalogRepository(pool),pushTransport:async(_credentials,payload)=>{
      sent.push(JSON.stringify(payload)); return {statusCode:providerStatus};
    }});
  const first=identities.get('first')!,second=identities.get('second')!,admin=identities.get('admin')!;
  const login=async (identity:{email:string})=>{
    const agent=request.agent(app);
    const response=await agent.post('/api/v1/auth/login').set('Origin',origin)
      .send({identifier:identity.email,password}).expect(200);
    const cookies=response.headers['set-cookie'] as unknown as string[];
    const token=/dewi_member=([a-f0-9]+)/.exec(cookies[0])?.[1];
    assert.ok(token);
    return {agent,csrf:response.body.data.csrfToken as string,sessionHash:digest(token)};
  };
  const A=await login(first), A2=await login(first), B=await login(second);
  const health=await request(app).get('/api/v1/health/web-push').expect(200);
  assert.equal(health.body.data.status,'worker-stopped');
  const configResponse=await A.agent.get(memberPush+'/config').expect(200);
  assert.equal(configResponse.body.data.vapidPublicKey,config.vapid?.publicKey);
  assert.equal(configResponse.body.data.remindersEnabled,true);
  assert.equal(JSON.stringify(configResponse.body).includes(config.vapid!.privateKey),false);
  assert.match(configResponse.headers['cache-control'],/no-store/);
  await request(app).get(memberPush+'/subscriptions').expect(401);
  const post=(client:typeof A,body:unknown,status=200)=>client.agent.post(memberPush+'/subscriptions')
    .set('Origin',origin).set('x-csrf-token',client.csrf).send(body as object).expect(status);
  const remove=(client:typeof A,id:string,status=200)=>client.agent.delete(memberPush+'/subscriptions/'+id)
    .set('Origin',origin).set('x-csrf-token',client.csrf).expect(status);
  const sendTest=(client:typeof A,id:string,installationId:string,status=200)=>client.agent.post(memberPush+'/subscriptions/'+id+'/test')
    .set('Origin',origin).set('x-csrf-token',client.csrf).send({installationId}).expect(status);
  const firstBrowser=subscription();
  await A.agent.post(memberPush+'/subscriptions').set('Origin',origin).send(firstBrowser).expect(403);
  await A.agent.post(memberPush+'/subscriptions').set('Origin','https://wrong.example.test')
    .set('x-csrf-token',A.csrf).send(firstBrowser).expect(403);
  await post(A,{...firstBrowser,endpoint:'https://outside.example.test/token'},422);
  await post(A,{...firstBrowser,userId:second.id},422);
  const enrolled=(await post(A,firstBrowser)).body.data;
  assert.deepEqual(Object.keys(enrolled).sort(),['activatedAt','active','browser','current','id','label','lastConfirmedAt','platform']);
  assert.equal((await post(A,{...firstBrowser,label:'Ponsel kebun'})).body.data.id,enrolled.id);
  const conflict=await post(B,firstBrowser,409);
  assert.equal(conflict.body.error.code,'PUSH_ENDPOINT_CONFLICT');
  const secondDevice=subscription();
  const secondId=(await post(A2,secondDevice)).body.data.id;
  const tooMany=await post(A,subscription(),409);
  assert.equal(tooMany.body.error.code,'PUSH_DEVICE_LIMIT');
  await remove(B,enrolled.id,404);
  const own=await A.agent.get(memberPush+'/subscriptions').query({installationId:firstBrowser.installationId}).expect(200);
  assert.equal(own.body.data.currentSubscriptionId,enrolled.id);
  assert.equal(own.body.data.currentEndpointHash,hashPushEndpoint(firstBrowser.endpoint).toString('hex'));
  assert.equal(JSON.stringify(own.body).includes(firstBrowser.endpoint),false);
  assert.equal(JSON.stringify(own.body).includes(firstBrowser.keys.auth),false);
  assert.deepEqual((await B.agent.get(memberPush+'/subscriptions').query({installationId:firstBrowser.installationId})).body.data,{items:[]});

  await sendTest(A,enrolled.id,secondDevice.installationId,404);
  await sendTest(B,enrolled.id,firstBrowser.installationId,404);
  assert.deepEqual((await sendTest(A,enrolled.id,firstBrowser.installationId)).body.data,{accepted:true});
  await sendTest(A,enrolled.id,firstBrowser.installationId,429);
  assert.deepEqual(sent,['{"version":1,"type":"test"}']);
  const [protectedRow]=await rows(pool,'SELECT endpoint_hash,credentials,session_hash,credential_version FROM member_push_subscriptions WHERE id=?',[enrolled.id]);
  assert.equal(protectedRow.session_hash,A.sessionHash);
  assert.equal(protectedRow.credentials.includes(Buffer.from(firstBrowser.endpoint)),false);
  assert.equal(unprotectCredentials(protectedRow.credentials,config.encryptionKey!,protectedRow.endpoint_hash,protectedRow.credential_version).endpoint,firstBrowser.endpoint);

  await pool.execute('UPDATE member_sessions SET expires_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 SECOND) WHERE token_hash=?',[A.sessionHash]);
  await A.agent.get(memberPush+'/subscriptions').expect(401);
  const relogin=await login(first);
  const preserved=await relogin.agent.get(memberPush+'/subscriptions').query({installationId:firstBrowser.installationId}).expect(200);
  assert.equal(preserved.body.data.items.find((item:{id:string})=>item.id===enrolled.id).active,true);
  await relogin.agent.post('/api/v1/auth/logout').set('Origin',origin).set('x-csrf-token',relogin.csrf)
    .send({installationId:firstBrowser.installationId}).expect(200);
  const [loggedOut]=await rows(pool,'SELECT revocation_reason,credentials,session_hash FROM member_push_subscriptions WHERE id=?',[enrolled.id]);
  assert.equal(loggedOut.revocation_reason,'logout');
  assert.equal(loggedOut.credentials,null);
  assert.equal(loggedOut.session_hash,null);
  assert.equal((await A2.agent.get(memberPush+'/subscriptions').expect(200)).body.data.items[0].id,secondId);

  const reEnrolled=(await post(B,firstBrowser)).body.data;
  assert.notEqual(reEnrolled.id,enrolled.id);
  providerStatus=410;
  await sendTest(B,reEnrolled.id,firstBrowser.installationId,409);
  assert.deepEqual((await B.agent.get(memberPush+'/subscriptions').expect(200)).body.data.items,[]);
  const deviceBeforeSchemaFault=(await post(B,subscription())).body.data;
  await pool.query('ALTER TABLE member_push_deliveries RENAME INDEX uq_mpd_delivery TO uq_mpd_fixture');
  try {
    const bad=await request(app).get('/api/v1/health/push-schema').expect(200);
    assert.equal(bad.body.data.status,'incompatible');
    assert.ok(bad.body.data.issues.some((issue:string)=>issue.includes('uq_mpd_delivery')));
    await remove(B,deviceBeforeSchemaFault.id);
    const [revoked]=await rows(pool,'SELECT revocation_reason,credentials FROM member_push_subscriptions WHERE id=?',
      [deviceBeforeSchemaFault.id]);
    assert.equal(revoked.revocation_reason,'member_revoked');
    assert.equal(revoked.credentials,null);
  } finally {
    await pool.query('ALTER TABLE member_push_deliveries RENAME INDEX uq_mpd_fixture TO uq_mpd_delivery');
  }
  const adminClient=request.agent(app);
  const adminLogin=await adminClient.post('/api/v1/admin/auth/login').set('Origin',origin).send({email:admin.email,password}).expect(200);
  const deviceAfterReplacement=(await post(B,subscription())).body.data;
  await adminClient.patch('/api/v1/admin/members/'+second.id+'/status').set('Origin',origin)
    .set('x-csrf-token',adminLogin.body.data.csrfToken).send({status:'disabled'}).expect(200);
  const [disabled]=await rows(pool,'SELECT revocation_reason,credentials FROM member_push_subscriptions WHERE id=?',[deviceAfterReplacement.id]);
  assert.equal(disabled.revocation_reason,'account_disabled');
  assert.equal(disabled.credentials,null);
  await B.agent.get(memberPush+'/config').expect(401);
  await adminClient.post('/api/v1/admin/members/'+first.id+'/reset-password').set('Origin',origin)
    .set('x-csrf-token',adminLogin.body.data.csrfToken).send({password,confirm_password:password,must_change_password:true}).expect(200);
  const [reset]=await rows(pool,'SELECT revocation_reason,credentials FROM member_push_subscriptions WHERE id=?',[secondId]);
  assert.equal(reset.revocation_reason,'password_reset');
  assert.equal(reset.credentials,null);
  await A2.agent.get(memberPush+'/subscriptions').expect(401);
  const restricted=await login(first);
  await restricted.agent.get(memberPush+'/config').expect(403);
});
