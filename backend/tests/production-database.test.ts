import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { checkDatabase } from '../src/config/database.js';
import { cultivationProgressPath, cultivationTutorials } from '../src/content/cultivation.js';
import { provisioning } from '../src/modules/admin/provision.js';
import { planningReady } from '../src/modules/care-planning/schema.js';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';
import { TUTORIAL_CHAPTER_STEPS, TUTORIAL_CONTENT_VERSION } from '../src/modules/member/tutorial-catalog.js';

const schema = process.env.PHASE11C_TEST_SCHEMA;
const sql = (name: string) => readFile(new URL(`../../docs/database/production/${name}.sql`, import.meta.url), 'utf8');

test('fresh production database installs, rejects repeat installs and supports member records', {skip: !schema}, async () => {
  assert.match(schema!, /^dewi_sri_phase11c_[a-z0-9_]+$/);
  const connection = {
    host: '127.0.0.1', database: schema, user: process.env.PHASE9C_TEST_USER ?? 'root',
    password: process.env.PHASE9C_TEST_PASSWORD ?? '', port: Number(process.env.PHASE9C_TEST_PORT ?? 3306),
    supportBigNumbers: true, bigNumberStrings: true,
  };
  const installer = await mysql.createConnection({...connection, multipleStatements: true});
  const pool = mysql.createPool(connection);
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
    const app = createApp({pool, catalog: createCatalogRepository(pool), frontendOrigin: origin,
      checkDatabase: () => checkDatabase(pool, schema!)});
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
  }
});
