import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import mysql, { type ResultSetHeader } from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/modules/auth/service.js';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';
import { rows, careNotes } from '../src/modules/member/shared.js';
import { defaultWeatherConfig } from '../src/modules/weather/config.js';
import { normalizeForecast } from '../src/modules/weather/normalization.js';
import { WeatherProviderError, type ProviderLocation, type WeatherProvider } from '../src/modules/weather/provider.js';
import { createWeatherService } from '../src/modules/weather/service.js';

const schema = process.env.PHASE9E_TEST_SCHEMA;
const origin = 'http://localhost:3000';
const prefix = '/api/v1/member';
const weatherPath = `${prefix}/weather`;
const locationPath = `${weatherPath}/location`;

test('MySQL weather locations are confirmed, rounded, account-scoped and merged into preferences', { skip: !schema }, async () => {
  assert.match(schema!, /^dewi_sri_phase9e_[a-z0-9_]+$/);
  const pool = mysql.createPool({ host: '127.0.0.1', user: process.env.PHASE9C_TEST_USER ?? 'root', database: schema,
    password: process.env.PHASE9C_TEST_PASSWORD ?? '', port: Number(process.env.PHASE9C_TEST_PORT ?? 3306), supportBigNumbers: true, bigNumberStrings: true });
  const testUserIds: string[] = [];
  try {
    assert.equal((await rows(pool, 'SELECT DATABASE() AS schema_name'))[0].schema_name, schema);
    const password = randomUUID(), hash = await hashPassword(password);
    const user = async () => {
      const username = `uji-cuaca-${randomUUID().slice(0, 10)}`;
      const [record] = await pool.execute<ResultSetHeader>('INSERT INTO users (name,username,password_hash,status) VALUES (?,?,?,?)',
        ['Anggota Uji Cuaca', username, hash, 'active']);
      const id = String(record.insertId);
      testUserIds.push(id);
      await pool.execute("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='member'", [id]);
      return { id, username };
    };
    const owner = await user(), other = await user();
    const initial = { cultivationTimezoneConfirmed: true, cultivationTimezoneSource: 'manual', activePetType: 'tunas',
      selectedCultivations: { tunas: '1' }, privateExample: { keep: ['x', 1, false] } };
    await pool.execute('INSERT INTO user_preferences (user_id,region,timezone,preferences_json,sound_enabled,reminder_enabled,text_size) VALUES (?,?,?,CAST(? AS JSON),?,?,?)',
      [owner.id, 'Lokasi lama teks bebas', 'Asia/Jayapura', JSON.stringify(initial), 0, 1, 'large']);
    await pool.execute('INSERT INTO user_preferences (user_id,preferences_json) VALUES (?,JSON_ARRAY())', [other.id]);

    const [species] = await rows(pool, "SELECT s.id,s.category_id FROM species s WHERE s.slug='petelur'");
    const [pet] = await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations
      (user_id,species_id,nickname,status,location_label,ownership_confirmed_at,started_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
      [owner.id, species.id, 'Pet Uji', 'active', 'Kandang dalam catatan']);
    const [action] = await rows(pool, 'SELECT id FROM species_care_actions WHERE species_id=? LIMIT 1', [species.id]);
    const [schedule] = await pool.execute<ResultSetHeader>(`INSERT INTO care_schedules
      (user_cultivation_id,species_care_action_id,care_time,recurrence,timezone) VALUES (?,?,'09:30','daily','Asia/Jayapura')`, [pet.insertId, action.id]);
    const beforeSchedule = await rows(pool, 'SELECT * FROM care_schedules WHERE id=?', [schedule.insertId]);

    const recorded = JSON.parse(readFileSync(new URL('./fixtures/open-meteo-bandung-forecast.json', import.meta.url), 'utf8'));
    const forecast = normalizeForecast(recorded, 7);
    const locale: ProviderLocation = { locationId: '1001', name: 'Bandung', administrativeArea: 'Jawa Barat, Indonesia',
      label: 'Bandung, Jawa Barat, Indonesia', latitude: -6.920543, longitude: 107.620123, timezone: 'Asia/Jakarta', countryCode: 'ID' };
    const calls: unknown[] = [];
    let providerUp = true;
    let providerClock = Date.parse('2026-12-02T13:30:00Z');
    let notifyStarted = () => {};
    let releaseProvider = () => {};
    const providerStarted = new Promise<void>(resolve => { notifyStarted = resolve; });
    const providerReleased = new Promise<void>(resolve => { releaseProvider = resolve; });
    const provider: WeatherProvider = {
      id: 'open-meteo',
      forecast: async (coordinates, days) => {
        calls.push({ coordinates, days });
        if (!providerUp) throw new WeatherProviderError(500);
        if (coordinates.latitude === -9.23) {
          notifyStarted();
          await providerReleased;
        }
        return forecast;
      },
      search: async (query, country, count) => {
        calls.push({ query, country, count });
        if (query === 'Tidak ada') return [];
        return [locale, { ...locale, locationId: '1002', label: 'Bandung, Tulungagung, Jawa Timur', administrativeArea: 'Tulungagung, Jawa Timur' }];
      },
      findLocation: async () => null,
    };
    const weather = createWeatherService({ ...defaultWeatherConfig, provider: 'open-meteo' }, provider, () => new Date(providerClock));
    const app = createApp({ frontendOrigin: origin, pool, checkDatabase: async () => {}, catalog: createCatalogRepository(pool), weather });
    await request(app).get(locationPath).expect(401);
    await request(app).get('/api/v1/health/weather').expect(200, { success: true, data: { provider: 'open-meteo', status: 'configured' } });
    const login = async (username: string) => {
      const agent = request.agent(app);
      const { body } = await agent.post('/api/v1/auth/login').set('Origin', origin).send({ identifier: username, password }).expect(200);
      const auth = (entry: request.Test) => entry.set('Origin', origin).set('X-CSRF-Token', body.data.csrfToken);
      return { agent, auth };
    };
    const a = await login(owner.username), b = await login(other.username);
    const settings = async (agent: typeof a.agent) => (await agent.get(locationPath).expect(200).expect('Cache-Control', 'private, no-store')).body.data;
    assert.deepEqual(await settings(a.agent), { enabled: true, location: null, onboardingDismissed: false, skyMode: 'garden' });
    assert.equal((await a.agent.get(weatherPath).expect(200)).body.data.status, 'location-required');
    assert.deepEqual(calls, []);

    const put = (value: object, status = 200) => a.auth(a.agent.put(locationPath)).send(value).expect(status);
    const search = (query: string, status = 200) => a.auth(a.agent.post(`${locationPath}/search`)).send({ query }).expect(status);
    await a.agent.put(locationPath).set('Origin', origin).send({ source: 'manual', locationId: locale.locationId }).expect(403);
    await search('A', 422);
    await search('A'.repeat(101), 422);
    await put({ source: 'device', latitude: 100, longitude: 112, confirmed: true }, 422);
    await put({ source: 'device', latitude: -8.123456, longitude: 112.123456, confirmed: false }, 422);
    await put({ source: 'device', latitude: -8.123456, longitude: 112.123456, confirmed: true, timezone: 'Asia/Makassar' }, 422);
    await a.agent.get(`${locationPath}?latitude=-8.123456`).expect(422);
    assert.deepEqual(calls, []);

    const localities = (await search('Bandung')).body.data.results;
    assert.equal(localities.length, 2);
    assert.notEqual(localities[0].administrativeArea, localities[1].administrativeArea);
    assert.ok(localities.every((place: object) => !Object.hasOwn(place, 'latitude') && !Object.hasOwn(place, 'longitude')));
    assert.deepEqual((await search('Tidak ada')).body.data.results, []);
    await put({ source: 'manual', locationId: '9876' }, 409);
    const manual = (await put({ source: 'manual', locationId: locale.locationId })).body.data;
    assert.equal(manual.location.timezone, 'Asia/Jakarta');
    assert.equal(manual.location.label, locale.label);
    assert.equal(manual.location.longitude, undefined);
    assert.equal((await settings(b.agent)).location, null);
    await b.auth(b.agent.delete(locationPath)).send({ userId: owner.id }).expect(422);
    assert.deepEqual((await settings(a.agent)).location, manual.location);

    const device = (await put({ source: 'device', latitude: -8.123456, longitude: 112.987654, label: 'Kolam uji', confirmed: true })).body.data;
    assert.equal(device.location.source, 'device');
    assert.equal(device.location.label, 'Kolam uji');
    assert.equal(device.location.countryCode, null);
    assert.deepEqual(calls.at(-1), { coordinates: { latitude: -8.12, longitude: 112.99 }, days: 7 });
    const stored = async () => (await rows(pool, 'SELECT * FROM user_preferences WHERE user_id=?', [owner.id]))[0];
    const privateDetails = careNotes((await stored()).preferences_json).weatherLocation;
    assert.equal(privateDetails.latitude, -8.12);
    assert.equal(privateDetails.longitude, 112.99);
    const ready = (await a.agent.get(weatherPath).expect(200)).body.data;
    assert.equal(ready.status, 'ready');
    assert.equal(ready.weather.location.label, 'Kolam uji');
    assert.ok(ready.advisories.every((item: { category: string }) => ['poultry', 'general'].includes(item.category)));
    assert.equal(ready.advisories.some((item: { category: string }) => item.category === 'poultry'), true);

    providerUp = false;
    const duringOutage = (await put({ source: 'device', latitude: -8.789123, longitude: 113.24561, confirmed: true })).body.data.location;
    assert.equal(duringOutage.source, 'device');
    assert.equal(duringOutage.timezone, 'UTC');
    assert.deepEqual((await settings(a.agent)).location, duringOutage);
    assert.equal((await a.agent.get(weatherPath)).body.data.status, 'unavailable');
    await Promise.all([
      a.auth(a.agent.patch(locationPath)).send({ skyMode: 'device' }).expect(200),
      a.auth(a.agent.patch(`${prefix}/preferences`)).send({ activePetType: 'kuning' }).expect(200),
    ]);
    await b.auth(b.agent.patch(locationPath)).send({ onboardingDismissed: true }).expect(200);
    providerUp = true;
    providerClock += 31000;
    const replacing = put({ source: 'device', latitude: -9.234567, longitude: 120.234567, confirmed: true }, 409).then(response => response.body.error.code);
    const removed = async () => {
      await Promise.race([providerStarted, replacing]);
      try {
        return (await a.auth(a.agent.delete(locationPath)).expect(200)).body.data;
      } finally {
        releaseProvider();
      }
    };
    const deleted = await removed();
    assert.equal(await replacing, 'WEATHER_LOCATION_CHANGED');
    assert.deepEqual(deleted, { enabled: true, location: null, onboardingDismissed: true, skyMode: 'device' });
    assert.equal((await a.agent.get(weatherPath).expect(200)).body.data.status, 'location-required');
    assert.deepEqual(await b.agent.get(weatherPath).expect(200).then(response => response.body.data), { status: 'location-required' });
    const preserved = await stored();
    assert.equal(preserved.region, 'Lokasi lama teks bebas');
    assert.equal(preserved.timezone, 'Asia/Jayapura');
    assert.equal(preserved.text_size, 'large');
    assert.equal(Number(preserved.sound_enabled), 0);
    assert.equal(Number(preserved.reminder_enabled), 1);
    assert.deepEqual(careNotes(preserved.preferences_json), { ...initial, activePetType: 'kuning', weatherSkyMode: 'device', weatherOnboardingDismissed: true });
    assert.deepEqual(await rows(pool, 'SELECT * FROM care_schedules WHERE id=?', [schedule.insertId]), beforeSchedule);
    assert.equal((await rows(pool, 'SELECT location_label FROM user_cultivations WHERE id=?', [pet.insertId]))[0].location_label, 'Kandang dalam catatan');
    assert.ok(!JSON.stringify(calls).includes('Kolam uji') && !JSON.stringify(calls).includes('Anggota Uji Cuaca'));
  } finally {
    for (const id of testUserIds) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    await pool.end();
  }
});
