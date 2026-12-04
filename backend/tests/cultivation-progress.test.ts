import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mysql, { type ResultSetHeader } from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { cultivationProgressPath, cultivationTutorials, type CultivationProgressUpdate } from '../src/content/cultivation.js';
import { hashPassword } from '../src/modules/auth/service.js';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';
import { advanceCultivationProgress, parseCultivationUpdate, readCultivationProgress } from '../src/modules/member/cultivation-progress.js';
import { careNotes, rows } from '../src/modules/member/shared.js';

const tutorial = cultivationTutorials[0];
const now = new Date('2026-12-02T02:00:00.000Z');
const empty = () => readCultivationProgress(null);
const visit: CultivationProgressUpdate = {
  tutorialId: tutorial.id, contentVersion: tutorial.contentVersion, stepId: tutorial.steps[0].id,
  expectedUpdatedAt: null, operation: 'visit',
};

test('cultivation progress rejects bad IDs, stale writes and early completion, and recovers stable IDs on version changes', () => {
  assert.equal(parseCultivationUpdate(visit).tutorial.id, tutorial.id);
  assert.throws(() => parseCultivationUpdate({...visit, userId: 'other'}));
  assert.throws(() => parseCultivationUpdate({...visit, stepId: 'kangkung.benih'}));
  assert.throws(() => parseCultivationUpdate({...visit, contentVersion: '2.1.0'}));
  const initial = advanceCultivationProgress(empty(), tutorial, visit, now);
  const value = {schemaVersion: 1 as const, tutorials: {[tutorial.id]: initial}};
  assert.throws(() => advanceCultivationProgress(value, tutorial, visit, now), /sesi lain/);
  assert.throws(() => advanceCultivationProgress(value, tutorial, {
    ...visit, operation: 'complete', stepId: tutorial.steps.at(-1)!.id, expectedUpdatedAt: initial.updatedAt,
  }, now), /semua langkah/);
  const old = readCultivationProgress({schemaVersion: 1, tutorials: {[tutorial.id]: {
    ...initial, currentStepId: 'old.step', contentVersion: '0.8.0', completed: true, visitedStepIds: [visit.stepId, 'old.step'],
  }}});
  assert.deepEqual(old.tutorials[tutorial.id], initial);
  const restarted = advanceCultivationProgress(value, tutorial, {...visit, operation: 'restart', expectedUpdatedAt: initial.updatedAt}, now);
  assert.deepEqual(restarted.visitedStepIds, [visit.stepId]);
  assert(restarted.updatedAt > initial.updatedAt);
});

const schema = process.env.PHASE11A_TEST_SCHEMA;
test('MySQL isolates cultivation progress and preserves preferences and farm records', {skip: !schema}, async () => {
  assert.match(schema!, /^dewi_sri_phase(?:9f|11a)_[a-z0-9_]+$/);
  const pool = mysql.createPool({
    host: '127.0.0.1', user: process.env.PHASE9C_TEST_USER ?? 'root', database: schema,
    password: process.env.PHASE9C_TEST_PASSWORD ?? '', port: Number(process.env.PHASE9C_TEST_PORT ?? 3306),
    supportBigNumbers: true, bigNumberStrings: true,
  });
  const origin = 'http://localhost:3000';
  const endpoint = `/api/v1${cultivationProgressPath}`;
  const actors: string[] = [];
  try {
    assert.equal((await rows(pool, 'SELECT DATABASE() AS name'))[0].name, schema);
    const password = randomUUID();
    const hash = await hashPassword(password);
    const ownerPreferences = {
      guidedTutorial: {schemaVersion: 1, contentVersion: '9f-v1', invitationDismissed: true, chapters: {}},
      weatherSkyMode: 'garden', weatherOnboardingDismissed: true, unrelated: {values: [1, 2]},
    };
    async function member(preferences: object) {
      const username = `budidaya-${randomUUID().slice(0, 10)}`;
      const [result] = await pool.execute<ResultSetHeader>("INSERT INTO users (name,username,password_hash,status) VALUES (?,?,?,'active')",
        ['Anggota Uji Budidaya', username, hash]);
      const id = String(result.insertId);
      actors.push(id);
      await pool.execute("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='member'", [id]);
      await pool.execute('INSERT INTO user_preferences (user_id,preferences_json) VALUES (?,CAST(? AS JSON))', [id, JSON.stringify(preferences)]);
      return {id, username};
    }
    const owner = await member(ownerPreferences);
    const other = await member({});
    const [action] = await rows(pool, "SELECT a.id, a.species_id FROM species_care_actions a JOIN species s ON s.id=a.species_id WHERE s.slug='sorgum' AND a.slot_key='action1'");
    const [pet] = await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
      (user_id,species_id,nickname,status,started_at,ownership_confirmed_at) VALUES (?,?,?,'active',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
    [owner.id, action.species_id, 'Sorgum Uji']);
    await pool.execute('INSERT INTO care_schedules (user_cultivation_id,species_care_action_id,care_time) VALUES (?,?,?)',
      [pet.insertId, action.id, '07:30']);
    const snapshot = () => Promise.all([
      ...['user_cultivations', 'member_notifications', 'point_transactions', 'chat_conversations'].map(table =>
        rows(pool, `SELECT * FROM ${table} WHERE user_id=? ORDER BY id`, [owner.id])),
      ...['care_logs', 'care_schedules', 'care_schedule_occurrences'].map(table =>
        rows(pool, `SELECT * FROM ${table} WHERE user_cultivation_id=? ORDER BY id`, [pet.insertId])),
    ]);
    const before = await snapshot();
    const app = createApp({pool, catalog: createCatalogRepository(pool), frontendOrigin: origin, checkDatabase: async () => {}, clock: () => now});
    async function login(username: string) {
      const agent = request.agent(app);
      const {body} = await agent.post('/api/v1/auth/login').set('Origin', origin).send({identifier: username, password}).expect(200);
      const auth = (operation: request.Test) => operation.set('Origin', origin).set('X-CSRF-Token', body.data.csrfToken);
      return {agent, auth, patch: (data: object) => auth(agent.patch(endpoint)).send(data)};
    }
    const first = await login(owner.username);
    const second = await login(owner.username);
    const visitor = await login(other.username);
    await request(app).get(endpoint).expect(401);
    await first.agent.patch(endpoint).set('Origin', origin).send(visit).expect(403);
    await visitor.agent.get(`${endpoint}?userId=${owner.id}`).expect(422);
    await visitor.patch({...visit, userId: owner.id}).expect(422);
    await first.patch({...visit, stepId: 'kangkung.media'}).expect(422);
    const [result] = await Promise.all([
      first.patch(visit).expect(200).expect('Cache-Control', 'private, no-store'),
      second.auth(second.agent.patch('/api/v1/member/preferences')).send({activePetType: 'tunas', textSize: 'large'}).expect(200),
    ]);
    await second.patch(visit).expect(409);
    let entry = result.body.data.tutorials[tutorial.id];
    for (const step of tutorial.steps.slice(1)) {
      const response = await first.patch({...visit, stepId: step.id, expectedUpdatedAt: entry.updatedAt}).expect(200);
      entry = response.body.data.tutorials[tutorial.id];
    }
    const completion = await first.patch({...visit, operation: 'complete', stepId: entry.currentStepId, expectedUpdatedAt: entry.updatedAt}).expect(200);
    assert.equal(completion.body.data.tutorials[tutorial.id].completed, true);
    await first.auth(first.agent.post('/api/v1/auth/logout')).send({}).expect(200);
    await first.agent.get(endpoint).expect(401);
    const rejoined = await login(owner.username);
    await rejoined.agent.get(endpoint).expect(200, completion.body);
    await visitor.agent.get(endpoint).expect(200, {success: true, data: empty()});
    const [stored] = await rows(pool, 'SELECT preferences_json,text_size FROM user_preferences WHERE user_id=?', [owner.id]);
    const {cultivationTutorialProgress, ...ordinary} = careNotes(stored.preferences_json);
    assert.deepEqual(cultivationTutorialProgress, completion.body.data);
    assert.deepEqual(ordinary, {...ownerPreferences, activePetType: 'tunas'});
    assert.equal(stored.text_size, 'large');
    assert.deepEqual(await snapshot(), before);
  } finally {
    for (const user of actors) await pool.execute('DELETE FROM users WHERE id=?', [user]);
    await pool.end();
  }
});
