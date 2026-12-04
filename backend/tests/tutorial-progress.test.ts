import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mysql, { type ResultSetHeader } from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/modules/auth/service.js';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';
import { careNotes, rows } from '../src/modules/member/shared.js';
import { TUTORIAL_CHAPTER_STEPS, TUTORIAL_CONTENT_VERSION as contentVersion } from '../src/modules/member/tutorial-catalog.js';
import { advanceTutorialProgress, parseTutorialUpdate, readTutorialProgress } from '../src/modules/member/tutorial-progress.js';
import { emptyTutorialProgress, type TutorialProgressUpdate } from '../src/modules/member/tutorial-progress-types.js';

const startStep = TUTORIAL_CHAPTER_STEPS.intro[0];
const nextStep = TUTORIAL_CHAPTER_STEPS.intro[1];
const finalStep = TUTORIAL_CHAPTER_STEPS.intro.at(-1)!;
const timestamp = '2026-12-02T12:00:00.000Z';
const intro = { contentVersion, chapterId: 'intro' as const };

test('tutorial patch restricts versions, chapter step IDs, transition data and payload size', () => {
  const start = { ...intro, operation: 'start', stepId: startStep, runId: randomUUID(), expected: null };
  assert.deepEqual(parseTutorialUpdate(start), start);
  for (const invalid of [
    { ...start, contentVersion: 'future' },
    { ...start, stepId: 'missing' },
    { ...start, stepId: 'plan.accept' },
    { ...start, chapterId: 'future-feature' },
    { ...start, userId: '123' },
    { ...start, completedAt: timestamp },
    { ...start, preferences_json: { selectedCultivations: {} } },
    { ...start, operation: 'checkpoint' },
    { ...start, expected: { runId: randomUUID(), sequence: -1 } },
  ]) assert.throws(() => parseTutorialUpdate(invalid));
  assert.throws(() => parseTutorialUpdate({ ...start, stepId: 'x'.repeat(1200) }), { status: 413 });
});

test('tutorial progress handles out-of-order checkpoints, replay, resume and removed steps', () => {
  const runId = randomUUID();
  const start = { ...intro, operation: 'start', stepId: startStep, runId, expected: null } as const;
  const started = advanceTutorialProgress(emptyTutorialProgress(), start, timestamp);
  assert.equal(started.invitationDismissed, true);
  assert.equal(started.intro?.status, 'in-progress');

  const newer = advanceTutorialProgress(started, { ...intro, operation: 'checkpoint', stepId: nextStep, runId, sequence: 3 }, timestamp);
  assert.equal(advanceTutorialProgress(newer, { ...intro, operation: 'checkpoint', stepId: startStep, runId, sequence: 1 }, timestamp), newer);
  assert.equal(advanceTutorialProgress(newer, start, timestamp), newer);
  const complete = advanceTutorialProgress(newer, { ...intro, operation: 'complete', stepId: finalStep, runId, sequence: 4 }, timestamp);
  assert.equal(complete.intro?.completedAt, timestamp);
  assert.equal(advanceTutorialProgress(complete, { ...intro, operation: 'checkpoint', stepId: startStep, runId, sequence: 5 }, timestamp), complete);

  const expected = { runId, sequence: 4 };
  const replayId = randomUUID();
  assert.throws(() => advanceTutorialProgress(complete, { ...start, operation: 'resume', runId: replayId, expected }, timestamp), { status: 409 });
  const replay = advanceTutorialProgress(complete, { ...start, runId: replayId, expected }, timestamp);
  assert.equal(replay.intro?.status, 'in-progress');
  assert.equal(replay.intro?.completedAt, timestamp);
  assert.equal(advanceTutorialProgress(replay, { ...intro, operation: 'complete', stepId: finalStep, runId, sequence: 5 }, timestamp), replay);

  const stored = { ...replay, contentVersion: '9e-v9', intro: { ...replay.intro, contentVersion: '9e-v9', lastStepId: 'removed.step' } };
  assert.equal(readTutorialProgress(stored).intro?.lastStepId, 'removed.step');
  const resumed = advanceTutorialProgress(readTutorialProgress(stored), {
    ...start, operation: 'resume', runId: randomUUID(), expected: { runId: replayId, sequence: 0 },
  }, timestamp);
  assert.equal(resumed.intro?.contentVersion, contentVersion);
  assert.equal(resumed.intro?.lastStepId, startStep);
  assert.equal(resumed.intro?.completedAt, timestamp);
});

test('11C chapters preserve existing completions and Phase 9F and 9G writes', () => {
  const old=emptyTutorialProgress();
  const legacyRun=randomUUID();
  const legacyStart=parseTutorialUpdate({...intro,contentVersion:'9f-v1',operation:'start',stepId:startStep,runId:legacyRun,expected:null});
  const started=advanceTutorialProgress(old,legacyStart,timestamp);
  const finished=advanceTutorialProgress(started,{...intro,contentVersion:'9f-v1',operation:'complete',stepId:finalStep,
    runId:legacyRun,sequence:1},timestamp);
  const install={contentVersion,chapterId:'app-installation',stepId:'install.entry',runId:randomUUID(),
    operation:'start',expected:null} as const;
  assert.throws(()=>parseTutorialUpdate({...install,contentVersion:'9f-v1'}));
  const installing=advanceTutorialProgress(readTutorialProgress(finished),
    parseTutorialUpdate({...install,contentVersion:'9g-v1'}),timestamp);
  const installed=advanceTutorialProgress(installing,parseTutorialUpdate({chapterId:install.chapterId,runId:install.runId,
    contentVersion:'9g-v1',operation:'complete',sequence:1,stepId:'install.offline'}),timestamp);
  const cultivation={contentVersion,chapterId:'cultivation-tutorial',stepId:'cultivation.open',runId:randomUUID(),
    operation:'start',expected:null} as const;
  assert.throws(()=>parseTutorialUpdate({...cultivation,contentVersion:'9g-v1'}));
  assert.throws(()=>parseTutorialUpdate({...intro,contentVersion:'9g-v1',operation:'start',stepId:'cultivation.discovery',
    runId:randomUUID(),expected:null}));
  const expanded=advanceTutorialProgress(readTutorialProgress({...installed,contentVersion:'9g-v1'}),
    parseTutorialUpdate(cultivation),timestamp);
  assert.equal(expanded.intro?.status,'completed');
  assert.equal(expanded.intro?.completedContentVersion,'9f-v1');
  assert.equal(expanded.chapters['app-installation']?.status,'completed');
  assert.equal(expanded.chapters['app-installation']?.completedContentVersion,'9g-v1');
  assert.equal(expanded.chapters['cultivation-tutorial']?.status,'in-progress');
  assert.equal(expanded.contentVersion,contentVersion);
});

const schema = process.env.PHASE9F_TEST_SCHEMA;
const origin = 'http://localhost:3000';
const endpoint = '/api/v1/member/tutorial/progress';

test('MySQL progress is account-scoped, concurrency-safe, and preserves member data', { skip: !schema }, async () => {
  assert.match(schema!, /^dewi_sri_phase9f_[a-z0-9_]+$/);
  const pool = mysql.createPool({
    host: '127.0.0.1', user: process.env.PHASE9C_TEST_USER ?? 'root', database: schema,
    password: process.env.PHASE9C_TEST_PASSWORD ?? '', port: Number(process.env.PHASE9C_TEST_PORT ?? 3306),
    supportBigNumbers: true, bigNumberStrings: true,
  });
  const actors: string[] = [];
  try {
    assert.equal((await rows(pool, 'SELECT DATABASE() AS schema_name'))[0].schema_name, schema);
    const password = randomUUID(), hash = await hashPassword(password);
    async function createUser() {
      const username = `uji-panduan-${randomUUID().slice(0, 10)}`;
      const [member] = await pool.execute<ResultSetHeader>('INSERT INTO users (name,username,password_hash,status) VALUES (?,?,?,?)',
        ['Anggota Uji Panduan', username, hash, 'active']);
      const id = String(member.insertId);
      actors.push(id);
      await pool.execute("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='member'", [id]);
      return { id, username };
    }
    const owner = await createUser();
    const other = await createUser();
    const [catalog] = await rows(pool, "SELECT id,species_id FROM species_care_actions WHERE slot_key='action1' ORDER BY id LIMIT 1");
    const [pet] = await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
      (user_id,species_id,nickname,status,started_at,ownership_confirmed_at) VALUES (?,?,?,'active',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
      [owner.id, catalog.species_id, 'Pet Panduan']);
    const [schedule] = await pool.execute<ResultSetHeader>(`INSERT INTO care_schedules
      (user_cultivation_id,species_care_action_id,care_time) VALUES (?,?,'07:30')`, [pet.insertId, catalog.id]);
    await pool.execute(`INSERT INTO care_logs (user_cultivation_id,species_care_action_id,schedule_id,local_date,notes)
      VALUES (?,?,?,'2026-12-02','Sebelum panduan')`, [pet.insertId, catalog.id, schedule.insertId]);
    await pool.execute("INSERT INTO point_transactions (user_id,source_type,source_reference,points) VALUES (?,'daily_reward','2026-12-02',5)", [owner.id]);
    const [conversation] = await pool.execute<ResultSetHeader>("INSERT INTO chat_conversations (user_id,title) VALUES (?,'Sebelum panduan')", [owner.id]);
    await pool.execute("INSERT INTO chat_messages (conversation_id,role,content) VALUES (?,'user','Pesan yang sudah ada')", [conversation.insertId]);
    const initial = {
      weatherLocation: { version: 1, source: 'device', label: 'Kebun sintetis', latitude: -6, longitude: 107,
        timezone: 'Asia/Jakarta', countryCode: null, confirmedAt: timestamp },
      weatherSkyMode: 'garden',
      cultivationTimezoneConfirmed: true, cultivationTimezoneSource: 'manual',
      activePetType: 'tunas', selectedCultivations: { tunas: String(pet.insertId) },
      unrelated: { numbers: [1, 2] },
    };
    await pool.execute("INSERT INTO user_preferences (user_id,text_size,reminder_enabled,preferences_json) VALUES (?,'large',1,CAST(? AS JSON))",
      [owner.id, JSON.stringify(initial)]);

    const app = createApp({ frontendOrigin: origin, pool, catalog: createCatalogRepository(pool),
      checkDatabase: async () => {}, clock: () => new Date(timestamp) });
    const login = async (username: string) => {
      const agent = request.agent(app);
      const { body } = await agent.post('/api/v1/auth/login').set('Origin', origin).send({ identifier: username, password }).expect(200);
      const auth = (operation: request.Test) => operation.set('Origin', origin).set('X-CSRF-Token', body.data.csrfToken);
      return { agent, auth, patch: (data: unknown) => auth(agent.patch(endpoint)).send(data as object) };
    };
    const a = await login(owner.username), secondDevice = await login(owner.username), b = await login(other.username);
    const snapshot = () => Promise.all([
      rows(pool, 'SELECT * FROM user_cultivations WHERE user_id=? ORDER BY id', [owner.id]),
      rows(pool, 'SELECT * FROM care_logs WHERE user_cultivation_id=? ORDER BY id', [pet.insertId]),
      rows(pool, 'SELECT * FROM care_schedules WHERE user_cultivation_id=? ORDER BY id', [pet.insertId]),
      rows(pool, 'SELECT * FROM care_schedule_occurrences WHERE user_cultivation_id=? ORDER BY id', [pet.insertId]),
      rows(pool, 'SELECT * FROM member_notifications WHERE user_id=? ORDER BY id', [owner.id]),
      rows(pool, 'SELECT * FROM point_transactions WHERE user_id=? ORDER BY id', [owner.id]),
      rows(pool, 'SELECT * FROM chat_conversations WHERE user_id=? ORDER BY id', [owner.id]),
      rows(pool, 'SELECT * FROM chat_messages WHERE conversation_id=? ORDER BY id', [conversation.insertId]),
    ]);
    const before = await snapshot();

    const runId = randomUUID();
    const start = { ...intro, operation: 'start', stepId: startStep, runId, expected: null } as const;
    await request(app).get(endpoint).expect(401);
    await a.agent.patch(endpoint).set('Origin', origin).send(start).expect(403);
    await a.patch({ ...start, userId: other.id }).expect(422);
    await a.patch({ ...start, stepId: 'x'.repeat(1100) }).expect(413);
    await a.agent.get(`${endpoint}?userId=${other.id}`).expect(422);
    await b.agent.get(endpoint).expect(200, { success: true, data: emptyTutorialProgress() });
    await b.patch({ ...intro, operation: 'complete', stepId: finalStep, runId, sequence: 9 }).expect(200,
      { success: true, data: emptyTutorialProgress() });

    await Promise.all([
      a.patch(start).expect(200).expect('Cache-Control', 'private, no-store'),
      a.auth(a.agent.patch('/api/v1/member/weather/location')).send({ skyMode: 'device' }).expect(200),
    ]);
    const stateA = (await a.agent.get(endpoint).expect(200).expect('Cache-Control', 'private, no-store')).body.data;
    assert.equal(stateA.intro.lastStepId, startStep);
    assert.equal(stateA.intro.updatedAt, timestamp);
    assert.equal(stateA.invitationDismissed, true);
    await secondDevice.patch({ ...start, runId: randomUUID() }).expect(409);
    const resumeId = randomUUID();
    const resume: TutorialProgressUpdate = { ...intro, operation: 'resume', stepId: startStep, runId: resumeId,
      expected: { runId, sequence: 0 } };
    await secondDevice.patch(resume).expect(200);
    await a.patch({ ...intro, operation: 'complete', stepId: finalStep, runId, sequence: 1 }).expect(200);
    await secondDevice.patch({ ...intro, operation: 'checkpoint', stepId: nextStep, runId: resumeId, sequence: 2 }).expect(200);
    await secondDevice.patch({ ...intro, operation: 'complete', stepId: finalStep, runId: resumeId, sequence: 3 }).expect(200);
    await a.patch({ ...intro, operation: 'checkpoint', stepId: startStep, runId: resumeId, sequence: 4 }).expect(200);
    const result = (await a.agent.get(endpoint).expect(200)).body.data;
    assert.equal(result.intro.status, 'completed');
    assert.equal(result.intro.lastStepId, finalStep);
    assert.equal(result.intro.completedAt, timestamp);
    await b.agent.get(endpoint).expect(200, { success: true, data: emptyTutorialProgress() });
    await secondDevice.auth(secondDevice.agent.post('/api/v1/auth/logout')).send({}).expect(200);
    await secondDevice.agent.get(endpoint).expect(401);
    const rejoined = await login(owner.username);
    await rejoined.agent.get(endpoint).expect(200, { success: true, data: result });

    const [preferences] = await rows(pool, 'SELECT preferences_json,text_size,reminder_enabled FROM user_preferences WHERE user_id=?', [owner.id]);
    const { guidedTutorial, ...ordinary } = careNotes(preferences.preferences_json);
    assert.deepEqual(guidedTutorial, result);
    assert.deepEqual(ordinary, { ...initial, weatherSkyMode: 'device' });
    assert.equal(preferences.text_size, 'large');
    assert.equal(preferences.reminder_enabled, 1);
    assert.deepEqual(await snapshot(), before);
  } finally {
    for (const actor of actors) await pool.execute('DELETE FROM users WHERE id=?', [actor]);
    await pool.end();
  }
});
