import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import type { Content } from '@google/genai';
import argon2 from 'argon2';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { checkDatabase } from '../src/config/database.js';
import { cultivationProgressPath, cultivationTutorials } from '../src/content/cultivation.js';
import { provisioning } from '../src/modules/admin/provision.js';
import { digest } from '../src/modules/auth/service.js';
import { planningReady } from '../src/modules/care-planning/schema.js';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';
import { TUTORIAL_CHAPTER_STEPS, TUTORIAL_CONTENT_VERSION } from '../src/modules/member/tutorial-catalog.js';
import { copyLegacyPrivatePhotos } from '../src/modules/member/cdn-backfill.js';
import { createAI } from '../src/integrations/ai/router.js';
import { GeminiProvider } from '../src/integrations/ai/gemini.js';
import { loadEnv } from '../src/config/env.js';
import { photoCdnFixture } from './photo-cdn-fixture.js';

const schema = process.env.PHASE11C_TEST_SCHEMA;
const sql = (name: string) => readFile(new URL(`../../docs/database/production/${name}.sql`, import.meta.url), 'utf8');

test('fresh production database installs, supports public registration and preserves member workflows', {skip: !schema}, async () => {
  assert.match(schema!, /^dewi_sri_phase11c_[a-z0-9_]+$/);
  const connection = {
    host: '127.0.0.1', database: schema, user: process.env.PHASE9C_TEST_USER ?? 'root',
    password: process.env.PHASE9C_TEST_PASSWORD ?? '', port: Number(process.env.PHASE9C_TEST_PORT ?? 3306),
    supportBigNumbers: true, bigNumberStrings: true,
  };
  const installer = await mysql.createConnection({...connection, multipleStatements: true});
  const pool = mysql.createPool(connection);
  const uploadRoot = await mkdtemp(path.join(tmpdir(),'virtual-farm-test-'));
  try {
    const [preflight] = await installer.query<RowDataPacket[][]>(await sql('00_preflight'));
    assert.equal(preflight[0][0].schema_name, schema);
    assert.equal(preflight[0][0].result, 'READY_FOR_FRESH_INSTALL');
    const ddl = await sql('01_production_schema');
    const seed = await sql('02_production_seed');
    await installer.query(ddl);
    await installer.query(seed);
    await assert.rejects(installer.query(ddl), /DEWI_SRI_INSTALL_REQUIRES_AN_EMPTY/);
    await assert.rejects(installer.query(seed), /DEWI_SRI_SEED_REQUIRES_AN_UNSEEDED/);

    const [verified] = await installer.query<RowDataPacket[][]>(await sql('03_verify_production'));
    assert.deepEqual(verified.slice(0, 4), [[], [], [], []]);
    assert.ok(verified[4].every(row => Number(row.actual) === Number(row.minimum_expected)));
    assert.equal(verified[5].length, 11);
    assert.ok(verified[5].every(row => row.catalog_state === 'PUBLISHED' && row.care_profile_state === 'REVIEW_AND_PUBLISH_IN_CMS'));
    assert.ok(verified[6].every(row => Number(row.total) === 0));

    await checkDatabase(pool, schema!);
    assert.equal(await planningReady(pool), true);
    const origin = 'http://localhost:3000';
    const appDeps = {pool, uploadRoot, catalog: createCatalogRepository(pool), frontendOrigin: origin, trustedProxies:['127.0.0.1'],
      checkDatabase: () => checkDatabase(pool, schema!)};
    const app = createApp(appDeps);
    for (const endpoint of ['member-schema', 'multi-pet-schema', 'care-condition-schema', 'notification-schema', 'push-schema']) {
      const response = await request(app).get(`/api/v1/health/${endpoint}`).expect(200);
      assert.equal(response.body.data.ready, true, endpoint);
    }

    const suffix = randomUUID();
    const email = `${suffix}@example.test`;
    const password = randomUUID();
    await provisioning(pool).create('Administrator uji', email, password);
    const admin = request.agent(app);
    const adminLogin = await admin.post('/api/v1/admin/auth/login').set('Origin', origin).send({email, password}).expect(200);
    const authorize = (operation: request.Test, token: string) => operation.set('Origin', origin).set('X-CSRF-Token', token);
    const adminCsrf = adminLogin.body.data.csrfToken;
    const memberPassword = '  frasa anggota baru  ';
    const registerInput = {name:'Anggota Daftar Mandiri',phone_number:'081244400001',password:memberPassword,confirm_password:memberPassword};
    const applicant = request.agent(app);
    const register = (agent: typeof applicant, address = '198.51.100.1') => agent.post('/api/v1/auth/register')
      .set('Origin',origin).set('X-Forwarded-For',address);
    const registration = await register(applicant).send(registerInput).expect(201).expect('Cache-Control','no-store');
    const { id: applicantId, csrfToken } = registration.body.data;
    const cookie = (registration.headers['set-cookie'][0] as string).split(';')[0];
    const rawToken = cookie.split('=')[1];
    assert.ok(!registration.text.includes(rawToken));
    assert.ok(!registration.text.includes(memberPassword));
    assert.deepEqual(Object.keys(registration.body.data).sort(),['avatar_url','created_at','csrfToken','email','id','last_login_at','must_change_password','name','phone_number','status','username']);
    assert.equal(registration.body.data.status,'active');
    assert.equal(registration.body.data.username,null);
    assert.equal(registration.body.data.email,null);
    assert.equal(registration.body.data.must_change_password,0);
    await applicant.get('/api/v1/auth/me').expect(200,registration.body);
    const [registered] = await pool.execute<RowDataPacket[]>(`SELECT u.*,p.care_focus_json,p.timezone,p.text_size,r.code AS role,
      (SELECT COUNT(*) FROM admin_audit_logs WHERE entity_type='users' AND entity_id=u.id) AS audits
      FROM users u JOIN user_preferences p ON p.user_id=u.id JOIN user_roles ur ON ur.user_id=u.id
      JOIN roles r ON r.id=ur.role_id WHERE u.id=?`,[applicantId]);
    assert.equal(registered.length,1);
    const [record]=registered;
    assert.equal(record.role,'member');
    assert.equal(record.auth_provider,'local');
    assert.equal(record.phone_number,registerInput.phone_number);
    assert.deepEqual(record.care_focus_json,['tanaman']);
    assert.equal(record.timezone,'Asia/Jakarta');
    assert.equal(record.text_size,'medium');
    assert.equal(Number(record.audits),0);
    for(const field of ['created_by','email_verified_at','temporary_password_expires_at','avatar_url']) assert.equal(record[field],null);
    for(const field of ['created_at','updated_at','password_changed_at','last_login_at']) assert.ok(record[field] instanceof Date);
    assert.match(record.password_hash,/^\$argon2id\$/);
    assert.equal(await argon2.verify(record.password_hash,memberPassword),true);
    const [sessions] = await pool.execute<RowDataPacket[]>('SELECT token_hash FROM member_sessions WHERE user_id=?',[applicantId]);
    assert.equal(sessions.length,1);
    assert.equal(sessions[0].token_hash,digest(rawToken));
    const empty = (await applicant.get('/api/v1/member/bootstrap').expect(200)).body.data;
    assert.deepEqual([empty.cultivations,empty.schedules,empty.careRecords],[[],[],[]]);
    assert.equal(empty.totalCareCount,0);
    for (const filter of ['all', 'active', 'unread']) {
      const {body} = await applicant.get('/api/v1/member/notifications').query({filter}).expect(200);
      assert.equal(body.data.status, 'ready');
      assert.equal(body.data.unreadCount, 0);
      assert.deepEqual(body.data.items, []);
    }
    await applicant.get('/api/v1/admin/members').expect(401);
    await authorize(applicant.post('/api/v1/auth/logout'),csrfToken).send({}).expect(200);
    await request(app).get('/api/v1/auth/me').set('Cookie',cookie).expect(401);
    const applicantLogin = await applicant.post('/api/v1/auth/login').set('Origin',origin)
      .send({identifier:'+62 812 4440 0001',password:memberPassword}).expect(200);
    const editProfile = () => authorize(applicant.patch('/api/v1/member/profile'),applicantLogin.body.data.csrfToken);
    await applicant.patch('/api/v1/member/profile').set('Origin',origin).send({username:'taniku'}).expect(403);
    await editProfile().send({phone_number:null,username:null}).expect(422);
    const edited = await editProfile().send({phone_number:'+62 812 4440 0010',username:'TaniKu',region:'Bandung',careFocus:['ikan']}).expect(200);
    assert.deepEqual([edited.body.data.phoneNumber,edited.body.data.username,edited.body.data.region,edited.body.data.careFocus],
      ['081244400010','taniku','Bandung',['ikan']]);
    const signIn = (identifier: string) => request(app).post('/api/v1/auth/login').set('Origin',origin).set('X-Forwarded-For','198.51.100.3')
      .send({identifier,password:memberPassword});
    await signIn('taniku').expect(200);
    await signIn('081244400010').expect(200);
    await signIn(registerInput.phone_number).expect(401);
    const cleared = await editProfile().send({phone_number:registerInput.phone_number,username:null}).expect(200);
    assert.equal(cleared.body.data.username,'');
    const [[afterClear]] = await pool.execute<RowDataPacket[]>('SELECT username FROM users WHERE id=?',[applicantId]);
    assert.equal(afterClear.username,null);
    await signIn('taniku').expect(401);

    const duplicatePhone = await register(applicant).send({...registerInput,phone_number:'6281244400001'}).expect(409);
    const [first,second] = await Promise.all([
      register(request.agent(app)).send({...registerInput,phone_number:'+62 812-4440-0002',email:' MEMBER@Example.Test '}),
      register(request.agent(app)).send({...registerInput,phone_number:'081244400002',email:'member@example.test'}),
    ]);
    const [winner,loser] = first.status === 201 ? [first,second] : [second,first];
    assert.equal(winner.status,201);
    assert.equal(winner.body.data.email,'member@example.test');
    assert.equal(loser.status,409);
    assert.deepEqual(loser.body,duplicatePhone.body);
    assert.equal(loser.headers['set-cookie'],undefined);
    const conflict = await editProfile().send({phone_number:'081244400002',region:'Tidak disimpan'}).expect(409);
    assert.equal(conflict.body.error.code,'IDENTIFIER_CONFLICT');
    const unchanged = await applicant.get('/api/v1/member/profile').expect(200);
    assert.equal(unchanged.body.data.region,'Bandung');
    const editAvatar = () => authorize(applicant.post('/api/v1/member/profile/avatar'),applicantLogin.body.data.csrfToken);
    await editAvatar().field('profile',JSON.stringify({region:'Tidak disimpan'}))
      .attach('image',Buffer.from('invalid image'),'bad.png').expect(400);
    await applicant.get('/api/v1/member/profile').expect(200,unchanged.body);
    const image = await readFile(new URL('../../public/assets/generated/logo-kwt-dewi-sri.png',import.meta.url));
    const avatar = await editAvatar().field('profile',JSON.stringify({region:'Cipagalo'}))
      .attach('image',image,'photo.png').expect(200);
    const withAvatar = await applicant.get('/api/v1/member/profile').expect(200);
    assert.equal(withAvatar.body.data.region,'Cipagalo');
    assert.equal(withAvatar.body.data.avatarUrl,avatar.body.data.storagePath);
    await applicant.get(avatar.body.data.storagePath).expect(200).expect('Content-Type',/image\/webp/);
    const duplicateEmail=await register(applicant).send({...registerInput,phone_number:'081244400003',email:'MEMBER@example.test'}).expect(409);
    assert.deepEqual(duplicateEmail.body,duplicatePhone.body);
    await register(request.agent(app),'198.51.100.2').send({...registerInput,phone_number:'081244400003',email:' '}).expect(201);
    const emailUser=request.agent(app);
    await emailUser.post('/api/v1/auth/login').set('Origin',origin).send({identifier:' MEMBER@EXAMPLE.TEST ',password:memberPassword}).expect(200);
    await emailUser.post('/api/v1/admin/auth/login').set('Origin',origin).send({email:'member@example.test',password:memberPassword}).expect(401);
    const found=(await admin.get('/api/v1/admin/members').query({search:registerInput.phone_number,status:'active'}).expect(200)).body.data;
    assert.equal(found.total,1);
    assert.equal(found.items[0].id,applicantId);
    assert.equal(Number(found.items[0].created_by_admin),0);
    await authorize(admin.patch(`/api/v1/admin/members/${applicantId}/status`),adminCsrf).send({status:'disabled'}).expect(200);
    await applicant.get('/api/v1/auth/me').expect(401);
    await authorize(admin.patch(`/api/v1/admin/members/${applicantId}/status`),adminCsrf).send({status:'active'}).expect(200);
    await applicant.get('/api/v1/auth/me').expect(401);
    await applicant.post('/api/v1/auth/login').set('Origin',origin).send({identifier:registerInput.phone_number,password:memberPassword}).expect(200);
    await authorize(admin.post(`/api/v1/admin/members/${applicantId}/reset-password`),adminCsrf)
      .send({password:'baru12',confirm_password:'baru12'}).expect(200);
    await applicant.get('/api/v1/auth/me').expect(401);
    await applicant.post('/api/v1/auth/login').set('Origin',origin).send({identifier:registerInput.phone_number,password:memberPassword}).expect(401);
    const reset=await applicant.post('/api/v1/auth/login').set('Origin',origin).send({identifier:registerInput.phone_number,password:'baru12'}).expect(200);
    assert.equal(reset.body.data.must_change_password,1);
    await applicant.get('/api/v1/member/bootstrap').expect(403);

    const username = `uji-${suffix}`;
    await authorize(admin.post('/api/v1/admin/members'), adminLogin.body.data.csrfToken).send({
      name: 'Anggota uji', username, password, confirm_password: password, must_change_password: false,
    }).expect(201);

    const member = request.agent(app);
    const login = await member.post('/api/v1/auth/login').set('Origin', origin).send({identifier: username, password}).expect(200);
    const send = (operation: request.Test) => authorize(operation, login.body.data.csrfToken);
    const base = '/api/v1/member';
    const addPet = (nickname: string) => send(member.post(`${base}/cultivations`)).send({
      species_slug: 'sorgum', nickname, pet_mode: 'individual', quantity: 1,
      ownership_confirmed: true, client_request_id: randomUUID(),
    }).expect(200);
    const firstPet = await addPet('Sorgum pertama');
    const secondPet = await addPet('Sorgum kedua');
    const pet = firstPet.body.data.createdCultivationId;
    assert.notEqual(pet, secondPet.body.data.createdCultivationId);
    await member.get(`${base}/cultivations/${pet}/condition`).expect(200);
    const due = new Date(Date.now() + 15 * 60 * 1000);
    const timeZone = 'Asia/Jakarta';
    const time = new Intl.DateTimeFormat('en-GB', {timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(due);
    const date = new Intl.DateTimeFormat('en-CA', {timeZone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(due);
    await send(member.post(`${base}/schedules`)).send({
      cultivation_id: pet, slot: 'action1', time, enabled: true,
    }).expect(200);
    const agenda = await member.get(`${base}/care-occurrences?cultivationId=${pet}&from=${date}&to=${date}`).expect(200);
    assert.equal(agenda.body.data.items.length, 1);
    const occurrence = agenda.body.data.items[0];
    assert.equal(occurrence.status, 'upcoming');
    const completed = await send(member.post(`${base}/care-occurrences/${occurrence.id}/complete`)).send({
      client_event_id: randomUUID(), confirmed: true, outcome: 'care-performed',
    }).expect(200);
    assert.equal(completed.body.data.careResult.completedOccurrenceCount, 1);

    const chat = `${base}/chat/conversations`;
    const created = await send(member.post(chat)).send({client_request_id: randomUUID()}).expect(201);
    const conversation = `${chat}/${created.body.data.id}`;
    const turn = {content: 'Bagaimana cara menanam sorgum dari benih?', client_request_id: randomUUID()};
    await send(member.post(`${conversation}/messages`)).send(turn).expect(200);
    await send(member.post(`${conversation}/messages`)).send(turn).expect(200);
    const reopened = await member.get(conversation).expect(200);
    assert.deepEqual(reopened.body.data.messages.map((message: {sender: string}) => message.sender), ['user', 'assistant']);

    const legacy = await send(member.post(`${base}/chat/media`)).attach('image',image,'photo.png').expect(201);
    const legacyTurn = await send(member.post(`${conversation}/messages`)).send({
      media_id:legacy.body.data.id, client_request_id:randomUUID(),
    }).expect(200);
    const legacyUrl = legacyTurn.body.data.messages.at(-2).photoUrl;
    const oldPhoto = await member.get(legacyUrl).expect(200);
    const fixture = photoCdnFixture();
    const aiEnv = loadEnv({DB_HOST:'fixture',DB_PORT:'3306',DB_USER:'fixture',DB_PASSWORD:'',DB_NAME:'fixture',
      FRONTEND_ORIGIN:origin,GEMINI_API_KEY:'fixture',LOCAL_KB_ENABLED:'false'});
    let analyzed: Buffer | undefined;
    const ai = createAI(aiEnv,new GeminiProvider(aiEnv,() => ({models:{generateContent:async request => {
      const image = (request.contents as Content[]).at(-1)?.parts?.find(part => part.inlineData)?.inlineData?.data;
      if (image) analyzed = Buffer.from(image,'base64');
      return {text:'Periksa warna daun.',modelVersion:'fixture-model'} as never;
    }}})));
    const cdnApp = request(createApp({...appDeps, ai, photoCdn:fixture.cdn}));
    const sessionCookie = (login.headers['set-cookie'][0] as string).split(';')[0];
    const cdnMember = (operation: request.Test) => send(operation.set('Cookie', sessionCookie));
    const diskFiles = await readdir(path.join(uploadRoot,'private'));
    await cdnMember(cdnApp.get(legacyUrl)).expect(200);
    assert.deepEqual(await copyLegacyPrivatePhotos(pool,uploadRoot,fixture.cdn),{copied:2,missing:0});
    assert.deepEqual(await copyLegacyPrivatePhotos(pool,uploadRoot,fixture.cdn),{copied:0,missing:0});
    const copiedPhoto = await cdnMember(cdnApp.get(legacyUrl)).expect(200);
    assert.deepEqual(copiedPhoto.body,oldPhoto.body);

    const remoteAvatar = await cdnMember(cdnApp.post(`${base}/profile/avatar`)).field('profile',JSON.stringify({region:'Bandung'}))
      .attach('image',image,'photo.png').expect(200);
    const avatarUrl = remoteAvatar.body.data.storagePath;
    await cdnMember(cdnApp.get(avatarUrl)).expect(200).expect('Cache-Control','private, no-store');
    await cdnApp.get(avatarUrl).expect(401);
    const otherCookie = (winner.headers['set-cookie'][0] as string).split(';')[0];
    await cdnApp.get(avatarUrl).set('Cookie',otherCookie).expect(404);
    await cdnMember(cdnApp.post(`${base}/profile/avatar`)).field('profile',JSON.stringify({phone_number:'081244400002'}))
      .attach('image',image,'photo.png').expect(409);
    assert.equal(fixture.deletes.length,1);
    assert.equal(fixture.objects.size,3);

    const uploaded = await cdnMember(cdnApp.post(`${base}/chat/media`)).attach('image',image,'photo.png').expect(201);
    const photoTurn = await cdnMember(cdnApp.post(`${conversation}/messages`)).send({
      media_id:uploaded.body.data.id, client_request_id:randomUUID(),
    }).expect(200);
    const sentPhoto = photoTurn.body.data.messages.at(-2).photoUrl;
    assert.match(sentPhoto,/^\/api\/v1\/member\/media\//);
    assert.equal(photoTurn.body.data.messages.at(-1).providerMetadata.imageAnalyzed,true);
    assert.doesNotMatch(photoTurn.text,/cdn:v1:|fixture-key|drive\.usercontent/);
    const downloaded = await cdnMember(cdnApp.get(sentPhoto)).expect(200).expect('Content-Type',/image\/webp/);
    assert.deepEqual(downloaded.body,analyzed);
    await cdnApp.get(sentPhoto).set('Cookie',otherCookie).expect(404);
    assert.deepEqual(await readdir(path.join(uploadRoot,'private')),diskFiles);
    assert.equal(fixture.objects.size,4);

    const guided = `${base}/tutorial/progress`;
    const runId = randomUUID();
    const progress = await send(member.patch(guided)).send({contentVersion: TUTORIAL_CONTENT_VERSION, chapterId: 'intro',
      operation: 'start', stepId: TUTORIAL_CHAPTER_STEPS.intro[0], runId, expected: null,
    }).expect(200);
    const learning = `/api/v1${cultivationProgressPath}`;
    const tutorial = cultivationTutorials[0];
    const visit = await send(member.patch(learning)).send({tutorialId: tutorial.id, contentVersion: tutorial.contentVersion,
      operation: 'visit', stepId: tutorial.steps[0].id, expectedUpdatedAt: null,
    }).expect(200);
    await member.get(guided).expect(200, progress.body);
    await member.get(learning).expect(200, visit.body);
  } finally {
    await installer.end();
    await pool.end();
    await rm(uploadRoot,{recursive:true,force:true});
  }
});
