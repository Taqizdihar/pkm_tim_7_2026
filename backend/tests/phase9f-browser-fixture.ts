import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from 'express';
import mysql, { type ResultSetHeader } from 'mysql2/promise';
import { createApp } from '../src/app.js';
import { transaction } from '../src/modules/admin/provision.js';
import { hashPassword } from '../src/modules/auth/service.js';
import { synchronizeConditionMutation } from '../src/modules/care-condition/mutation.js';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';
import { saveSchedule, scheduleInput } from '../src/modules/member/scheduling.js';
import { careNotes, rows } from '../src/modules/member/shared.js';
import { defaultWeatherConfig } from '../src/modules/weather/config.js';
import { normalizeForecast } from '../src/modules/weather/normalization.js';
import { createWeatherService } from '../src/modules/weather/service.js';

const schema = process.env.PHASE9F_BROWSER_SCHEMA;
if (!schema || !/^dewi_sri_phase9f_[a-z0-9_]+$/.test(schema)) throw new Error('Use an isolated Phase 9F test schema.');
const pool = mysql.createPool({
  host: '127.0.0.1', user: process.env.PHASE9C_TEST_USER ?? 'root', database: schema,
  password: process.env.PHASE9C_TEST_PASSWORD ?? '', port: Number(process.env.PHASE9C_TEST_PORT ?? 3306),
  supportBigNumbers: true, bigNumberStrings: true,
});
const [database] = await rows(pool, 'SELECT DATABASE() AS schema_name');
if (database.schema_name !== schema) throw new Error('Unexpected schema.');
const suffix = randomUUID().slice(0, 8);
const password = await hashPassword('synthetic Phase 9F browser fixture');
const utc = '2026-12-02T02:00:00.000Z';
const clock = () => new Date(utc);

async function createMember(label: string, preferences: object) {
  const [user] = await pool.execute<ResultSetHeader>('INSERT INTO users (name,username,password_hash,status) VALUES (?,?,?,?)',
    ['Penguji Panduan', `panduan-${label}-${suffix}`, password, 'active']);
  const id = String(user.insertId);
  await pool.execute("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='member'", [id]);
  await pool.execute('INSERT INTO user_preferences (user_id,reminder_enabled,preferences_json) VALUES (?,1,CAST(? AS JSON))',
    [id, JSON.stringify(preferences)]);
  return id;
}

const member = await createMember('member', {
  weatherOnboardingDismissed: true,
  weatherSkyMode: 'garden',
  cultivationTimezoneConfirmed: true,
  cultivationTimezoneSource: 'manual',
  untouched: { label: 'fixture' },
});
const empty = await createMember('empty', { weatherOnboardingDismissed: true });
const [species] = await rows(pool, "SELECT id FROM species WHERE slug='petelur'");
const [newPet] = await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
  (user_id,species_id,nickname,status,started_at,ownership_confirmed_at)
  VALUES (?,?,'Ayam Contoh','active','2026-12-01 00:00:00','2026-12-01 00:00:00')`, [member, species.id]);
const petId = String(newPet.insertId);
await transaction(pool, db => synchronizeConditionMutation(db, member, [petId],
  () => saveSchedule(db, member, scheduleInput.parse({
    cultivation_id: petId, slot: 'action1', time: '08:00', enabled: true,
    rule: { recurrence: 'daily', taskKind: 'direct', priority: 'important', graceMinutes: 60 },
  }), undefined, clock()), clock()));
await pool.execute("INSERT INTO point_transactions (user_id,source_type,source_reference,points) VALUES (?,'daily_reward','2026-12-01',5)", [member]);
await pool.execute("INSERT INTO chat_conversations (user_id,title) VALUES (?,'Riwayat Contoh')", [member]);

const providerCalls: string[] = [];
const recordedForecast = normalizeForecast(JSON.parse(
  readFileSync(new URL('./fixtures/open-meteo-bandung-forecast.json', import.meta.url), 'utf8'),
), 7);
const weather = createWeatherService({ ...defaultWeatherConfig, provider: 'open-meteo' }, {
  id: 'open-meteo',
  forecast: async () => { providerCalls.push('forecast'); return recordedForecast; },
  search: async () => { providerCalls.push('search'); return []; },
  findLocation: async () => { providerCalls.push('findLocation'); return null; },
}, clock);

const harness = express();
harness.get('/fixture-state', async (req, res) => {
  if (req.get('x-fixture-id') !== suffix) { res.sendStatus(403); return; }
  const petRows = (table: string, filter = '') => rows(pool, `SELECT t.* FROM ${table} t
    JOIN user_cultivations p ON p.id=t.user_cultivation_id WHERE p.user_id IN (?,?) ${filter} ORDER BY t.user_cultivation_id`, [member, empty]);
  const userRows = (table: string) => rows(pool, `SELECT * FROM ${table} WHERE user_id IN (?,?) ORDER BY user_id,id`, [member, empty]);
  const [preferences, pets, care, schedules, rules, plans, overrides, outcomes, notices, points, chats, messages, media] = await Promise.all([
    rows(pool, 'SELECT user_id,preferences_json,timezone,text_size,sound_enabled,reminder_enabled FROM user_preferences WHERE user_id IN (?,?) ORDER BY user_id', [member, empty]),
    userRows('user_cultivations'), petRows('care_logs'), petRows('care_schedules'),
    rows(pool, `SELECT r.* FROM care_schedule_rules r JOIN care_schedules s ON s.id=r.schedule_id
      JOIN user_cultivations p ON p.id=s.user_cultivation_id WHERE p.user_id IN (?,?) ORDER BY r.schedule_id`, [member, empty]),
    petRows('cultivation_care_plans'), petRows('cultivation_care_action_preferences'),
    petRows('care_schedule_occurrences', "AND (t.state='completed' OR t.concern_resolved_at_utc IS NOT NULL)"),
    rows(pool, `SELECT id,user_id,read_at_utc,dismissed_at_utc FROM member_notifications WHERE user_id IN (?,?)
      AND (read_at_utc IS NOT NULL OR dismissed_at_utc IS NOT NULL) ORDER BY user_id,id`, [member, empty]),
    userRows('point_transactions'), userRows('chat_conversations'),
    rows(pool, 'SELECT m.* FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id WHERE c.user_id IN (?,?) ORDER BY m.id', [member, empty]),
    rows(pool, 'SELECT * FROM media_assets WHERE uploaded_by IN (?,?) ORDER BY id', [member, empty]),
  ]);
  const ordinary = preferences.map(({ preferences_json, ...fields }) => {
    const { guidedTutorial: _guidedTutorial, ...settings } = careNotes(preferences_json);
    return { ...fields, settings };
  });
  res.json({ ordinary, pets, care, schedules, rules, plans, overrides, outcomes, notices, points, chats, messages, media, providerCalls });
});
harness.use(createApp({
  frontendOrigin: 'http://localhost:3000', catalog: createCatalogRepository(pool), checkDatabase: async () => {}, pool, clock, weather,
}));
const server = harness.listen(3113, '127.0.0.1', () => process.stdout.write(`PHASE9F_BROWSER_SUFFIX=${suffix}\n`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(async () => {
    await pool.execute('DELETE FROM users WHERE id IN (?,?)', [member, empty]);
    await pool.end();
  }));
}
