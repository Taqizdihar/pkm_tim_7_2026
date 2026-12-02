import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectDeviceTimeZone, getDeviceEnvironment, nextEnvironmentRefresh, resolveSkyPhase, validateTimeZone } from '../features/environment/deviceEnvironment.ts';
import { getJakartaDateTime } from './dateTime.ts';

test('all five artistic phase boundaries resolve at the exact local minute', () => {
  const cases = [
    [0, 0, 'night'], [4, 59, 'night'], [5, 0, 'morning'], [8, 59, 'morning'],
    [9, 0, 'daytime'], [14, 59, 'daytime'], [15, 0, 'afternoon'], [17, 29, 'afternoon'],
    [17, 30, 'sunset'], [18, 29, 'sunset'], [18, 30, 'night'], [23, 59, 'night'],
  ] as const;
  for (const [hour, minute, expected] of cases) assert.equal(resolveSkyPhase(hour, minute), expected, `${hour}:${minute}`);
});

test('device timezone detection validates values and safely handles unsupported browser behavior', () => {
  for (const timezone of ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'America/New_York', 'UTC']) {
    assert.ok(validateTimeZone(timezone));
    assert.equal(detectDeviceTimeZone(() => timezone), validateTimeZone(timezone));
  }
  for (const invalid of ['', 'Mars/Garden', '+08:00', '-0500', undefined, null, 8]) assert.equal(validateTimeZone(invalid), null);
  assert.equal(detectDeviceTimeZone(() => 'Mars/Garden'), 'Asia/Jakarta');
  assert.equal(detectDeviceTimeZone(() => { throw new Error('unsupported'); }), 'Asia/Jakarta');
});

test('device presentation follows timezone and midnight without altering cultivation date helpers', () => {
  const date = new Date('2026-12-01T17:30:00Z');
  const cultivation = getJakartaDateTime(date);
  const jakarta = getDeviceEnvironment(date, 'Asia/Jakarta');
  const newYork = getDeviceEnvironment(date, 'America/New_York');
  assert.equal(jakarta.dateLabel, 'Rabu, 2 Desember');
  assert.equal(jakarta.greeting, 'Selamat malam');
  assert.equal(newYork.dateLabel, 'Selasa, 1 Desember');
  assert.equal(newYork.greeting, 'Selamat siang');
  assert.deepEqual(getJakartaDateTime(date), cultivation);
  assert.deepEqual(getDeviceEnvironment(date, 'invalid'), jakarta);
});

test('Indonesian zones and daylight-saving zones resolve from the same device instant', () => {
  const date = new Date('2026-12-01T22:15:00Z');
  assert.equal(getDeviceEnvironment(date, 'Asia/Jakarta').phase, 'morning');
  assert.equal(getDeviceEnvironment(date, 'Asia/Makassar').phase, 'morning');
  assert.equal(getDeviceEnvironment(date, 'Asia/Jayapura').phase, 'morning');
  assert.equal(getDeviceEnvironment(new Date('2026-06-01T09:00:00Z'), 'America/New_York').greeting, 'Selamat pagi');
  assert.equal(getDeviceEnvironment(new Date('2026-12-01T09:00:00Z'), 'America/New_York').greeting, 'Selamat malam');
});

test('one timer delay reaches phase boundaries and midnight while checking device changes within a minute', () => {
  assert.equal(nextEnvironmentRefresh(new Date('2026-12-01T01:59:59.500Z'), 'Asia/Jakarta'), 500);
  assert.equal(nextEnvironmentRefresh(new Date('2026-12-01T10:29:45Z'), 'Asia/Jakarta'), 15_000);
  assert.equal(nextEnvironmentRefresh(new Date('2026-12-01T11:29:30Z'), 'Asia/Jakarta'), 30_000);
  assert.equal(nextEnvironmentRefresh(new Date('2026-12-01T16:59:59Z'), 'Asia/Jakarta'), 1000);
  assert.equal(nextEnvironmentRefresh(new Date('2026-12-01T18:00:00Z'), 'Asia/Jakarta'), 60_000);
});
