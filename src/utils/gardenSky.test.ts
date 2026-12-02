import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDeviceEnvironment } from '../features/environment/deviceEnvironment.ts';
import { resolveGardenSky } from '../features/environment/gardenSky.ts';
import type { WeatherSnapshot } from '../features/weather/types.ts';
import { weatherLocalDate } from '../features/weather/weatherPresentation.ts';

function forecast(now: Date, timezone = 'Asia/Jakarta'): WeatherSnapshot {
  return {
    provider: 'open-meteo', attribution: { label: 'Open-Meteo', url: 'https://open-meteo.com/' },
    freshness: 'fresh', fetchedAt: now.toISOString(), validAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 900_000).toISOString(), staleUntil: new Date(now.getTime() + 21_600_000).toISOString(),
    location: { label: 'Kebun', timezone },
    hourly: [],
    current: { validAt: now.toISOString(), temperatureC: null, apparentTemperatureC: null, humidityPercent: null,
      precipitationMm: null, precipitationIntervalMinutes: null, cloudCoverPercent: null, windSpeedKmh: null,
      weatherCode: 61, condition: 'rain', isDay: null },
    daily: [{ localDate: weatherLocalDate(now, timezone), sunriseAt: '2026-12-01T22:45:00Z', sunsetAt: '2026-12-02T10:55:00Z',
      weatherCode: null, condition: 'unknown', temperatureMinC: null, temperatureMaxC: null, maxWindSpeedKmh: null,
      precipitationProbabilityPercent: null, precipitationSumMm: null }],
  };
}

test('garden sky changes by solar boundaries and keeps weather independent of daylight', () => {
  const cases = [
    ['2026-12-01T22:44:59Z', 'night'], ['2026-12-01T22:45:00Z', 'morning'],
    ['2026-12-02T01:44:59Z', 'morning'], ['2026-12-02T01:45:00Z', 'daytime'],
    ['2026-12-02T07:54:59Z', 'daytime'], ['2026-12-02T07:55:00Z', 'afternoon'],
    ['2026-12-02T10:24:59Z', 'afternoon'], ['2026-12-02T10:25:00Z', 'sunset'],
    ['2026-12-02T11:24:59Z', 'sunset'], ['2026-12-02T11:25:00Z', 'night'],
  ] as const;
  for (const [iso, expected] of cases) {
    const now = new Date(iso);
    const sky = resolveGardenSky(now, 'daytime', forecast(now));
    assert.equal(sky.phase, expected, iso);
    assert.equal(sky.weather, 'rain', iso);
    if (iso.endsWith('59Z')) assert.equal(sky.refreshIn, 1000);
  }
});

test('garden solar dates follow the forecast location independently of device and schedule time', () => {
  const now = new Date('2026-12-31T16:30:00Z');
  const scheduleDate = weatherLocalDate(now, 'Asia/Jakarta');
  const device = getDeviceEnvironment(now, 'America/New_York');
  assert.equal(scheduleDate, '2026-12-31');
  assert.equal(device.phase, 'daytime');
  for (const zone of ['Asia/Makassar', 'Asia/Jayapura']) {
    const snapshot = forecast(now, zone);
    snapshot.daily.unshift(snapshot.daily[0]);
    snapshot.daily[0] = { ...snapshot.daily[0], localDate: '2026-12-31' };
    snapshot.daily[1].sunriseAt = '2026-12-31T21:00:00Z';
    snapshot.daily[1].sunsetAt = '2027-01-01T09:00:00Z';
    assert.equal(snapshot.daily[1].localDate, '2027-01-01');
    assert.equal(resolveGardenSky(now, device.phase, snapshot).phase, 'night');
    assert.equal(device.greeting, 'Selamat siang');
  }
});

test('missing, malformed or expired data fall back safely and short daylight stays ordered', () => {
  const now = new Date('2026-12-02T10:15:00Z');
  const snapshot = forecast(now);
  const fallback = resolveGardenSky(now, 'daytime');
  for (const patch of [{ sunriseAt: null }, { sunsetAt: null }, { sunriseAt: 'invalid' },
    { sunsetAt: '2026-12-01T13:00:00Z' }]) {
    assert.equal(resolveGardenSky(now, 'daytime', { ...snapshot, daily: [{ ...snapshot.daily[0], ...patch }] }).phase, 'daytime');
  }
  assert.deepEqual(resolveGardenSky(now, 'daytime', { ...snapshot, freshness: 'stale' }), fallback);
  assert.deepEqual(resolveGardenSky(now, 'daytime', { ...snapshot, expiresAt: now.toISOString() }), fallback);
  assert.deepEqual(resolveGardenSky(now, 'daytime', { ...snapshot, location: { label: 'Kebun', timezone: 'Invalid/Zone' } }), fallback);
  const short = { ...snapshot, daily: [{ ...snapshot.daily[0], sunriseAt: '2026-12-02T07:00:00Z', sunsetAt: '2026-12-02T10:30:00Z' }] };
  assert.equal(resolveGardenSky(now, 'night', short).phase, 'sunset');
  assert.equal(resolveGardenSky(new Date('2026-12-02T09:30:00Z'), 'night', short).phase, 'afternoon');
  assert.equal(resolveGardenSky(now, 'night', { ...short, current: { ...short.current!, validAt: '2026-12-02T08:00:00Z' } }).weather, 'unknown');
  assert.equal(resolveGardenSky(now, 'night', { ...short, current: { ...short.current!, condition: 'snow' } }).weather, 'unknown');
});
