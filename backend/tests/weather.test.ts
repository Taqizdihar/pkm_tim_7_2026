import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import type { Pool } from 'mysql2/promise';
import { loadEnv } from '../src/config/env.js';
import { defaultWeatherConfig } from '../src/modules/weather/config.js';
import { normalizeForecast } from '../src/modules/weather/normalization.js';
import { createOpenMeteo } from '../src/modules/weather/open-meteo.js';
import { WeatherProviderError, type WeatherProvider } from '../src/modules/weather/provider.js';
import { createWeatherService } from '../src/modules/weather/service.js';
import type { WeatherLocation } from '../src/modules/weather/types.js';

const openMeteoConfig = { ...defaultWeatherConfig, provider: 'open-meteo' as const };

// The fixture excludes public test coordinates and retains eight of the recorded hourly rows.
const recorded = JSON.parse(readFileSync(new URL('./fixtures/open-meteo-bandung-forecast.json', import.meta.url), 'utf8'));
const forecastFixture = normalizeForecast(recorded, 7);
const start = Date.parse('2026-12-02T13:30:00.000Z');
const coordinates = { latitude: -6.92, longitude: 107.62 };

test('Open-Meteo requests explicit fields, units and timestamps and normalizes the recorded forecast', async () => {
  const adapter = createOpenMeteo(1000, async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
    assert.equal(init?.redirect, 'error');
    assert.equal(url.searchParams.get('timezone'), 'auto');
    assert.equal(url.searchParams.get('wind_speed_unit'), 'kmh');
    assert.equal(url.searchParams.get('precipitation_unit'), 'mm');
    assert.equal(url.searchParams.get('temperature_unit'), 'celsius');
    assert.equal(url.searchParams.get('timeformat'), 'unixtime');
    assert.equal(url.searchParams.get('forecast_days'), '7');
    assert.equal(url.searchParams.get('hourly')?.split(',').includes('precipitation_probability'), true);
    assert.equal(url.searchParams.get('daily')?.split(',').includes('sunrise'), true);
    return Response.json(recorded);
  });
  const forecast = await adapter.forecast(coordinates, 7);
  assert.equal(forecast.timezone, 'Asia/Jakarta');
  assert.equal(forecast.daily.length, 7);
  assert.equal(forecast.hourly.length, 8);
  assert.deepEqual(forecast.current, {
    validAt: new Date(recorded.current.time * 1000).toISOString(), temperatureC: 23.5,
    apparentTemperatureC: 27.5, humidityPercent: 88, cloudCoverPercent: 98,
    precipitationMm: 0, precipitationIntervalMinutes: 15, windSpeedKmh: 3.8,
    isDay: false, weatherCode: 3, condition: 'overcast',
  });
  assert.equal(forecast.hourly[0].precipitationMm, 0);
  assert.equal(forecast.daily[0].condition, 'thunderstorm');
  assert.equal(forecast.daily[0].sunriseAt, new Date(recorded.daily.sunrise[0] * 1000).toISOString());
  assert.equal(forecast.daily[0].sunsetAt, new Date(recorded.daily.sunset[0] * 1000).toISOString());
});

test('missing fields, unit mismatches and misaligned arrays remain unavailable', () => {
  const fixture = structuredClone(recorded);
  fixture.current_units.temperature_2m = '°F';
  delete fixture.current.relative_humidity_2m;
  fixture.current.weather_code = 105;
  fixture.hourly.precipitation_probability = [null, 0];
  fixture.hourly.weather_code[0] = 97;
  fixture.hourly.time[3] = 'invalid';
  fixture.hourly.time[4] = fixture.hourly.time[5];
  fixture.daily.sunrise[0] = '05:00';
  fixture.daily.sunset[0] = null;
  const result = normalizeForecast(fixture, 7);
  assert.equal(result.current?.temperatureC, null);
  assert.equal(result.current?.humidityPercent, null);
  assert.equal(result.current?.condition, 'unknown');
  assert.equal(result.current?.weatherCode, 105);
  assert.equal(result.hourly[0].precipitationProbabilityPercent, null);
  assert.equal(result.hourly[0].condition, 'thunderstorm');
  assert.equal(result.hourly[1].precipitationProbabilityPercent, 0);
  assert.equal(result.hourly[2].precipitationProbabilityPercent, null);
  assert.equal(result.hourly.length, 6);
  assert.equal(result.daily[0].sunriseAt, null);
  assert.equal(result.daily[0].sunsetAt, null);
  assert.throws(() => normalizeForecast({ timezone: 'not/a/timezone', utc_offset_seconds: 25200 }, 7), WeatherProviderError);
  assert.throws(() => normalizeForecast({ timezone: 'Asia/Jakarta', utc_offset_seconds: 25200 }, 7), WeatherProviderError);
});

test('daily dates use provider midnight offset in WIB, WITA and WIT across a month boundary', () => {
  for (const [timezone, offset] of [['Asia/Jakarta', 25200], ['Asia/Makassar', 28800], ['Asia/Jayapura', 32400]] as const) {
    const fixture = structuredClone(recorded);
    fixture.timezone = timezone;
    fixture.utc_offset_seconds = offset;
    fixture.daily.time = [Date.parse('2026-11-30T00:00:00Z') / 1000 - offset, Date.parse('2026-12-01T00:00:00Z') / 1000 - offset];
    const result = normalizeForecast(fixture, 7);
    assert.equal(result.timezone, timezone);
    assert.deepEqual(result.daily.map(day => day.localDate), ['2026-11-30', '2026-12-01']);
  }
});

test('Open-Meteo filters and disambiguates verified localities, including an empty result', async () => {
  const locality = { id: 12345, name: 'Bandung', ...coordinates, timezone: 'Asia/Jakarta', country_code: 'ID', country: 'Indonesia', admin1: 'Jawa Barat' };
  const adapter = createOpenMeteo(1000, async input => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://geocoding-api.open-meteo.com');
    assert.equal(url.searchParams.get('language'), 'id');
    if (url.pathname === '/v1/get') return Response.json(locality);
    assert.equal(url.searchParams.get('countryCode'), 'ID');
    if (url.searchParams.get('name') === 'Tidak ada') return Response.json({});
    return Response.json({ results: [locality, { ...locality, id: 23456, admin1: 'Jawa Timur', admin2: 'Tulungagung' },
      { ...locality, id: 33333, country_code: 'MY' }, { ...locality, id: 44444, latitude: 100 },
      { ...locality, id: 55555, timezone: 'Not/Valid' }, { ...locality, id: 66666, name: 'a'.repeat(200) }] });
  });
  const results = await adapter.search('Bandung', 'ID', 8);
  assert.deepEqual(results.map(result => result.label), ['Bandung, Jawa Barat, Indonesia', 'Bandung, Tulungagung, Jawa Timur, Indonesia']);
  assert.deepEqual(await adapter.search('Tidak ada', 'ID', 8), []);
  assert.equal((await adapter.findLocation('12345', 'ID'))?.label, results[0].label);
  assert.equal(await adapter.findLocation('12345', 'SG'), null);
  assert.equal(await adapter.findLocation('23456', 'ID'), null);
});

test('adapter handles malformed, oversized, HTTP errors and request timeout', async () => {
  const cases = [
    { response: () => new Response('not json'), status: undefined },
    { response: () => new Response('X'.repeat(256 * 1024 + 1)), status: undefined },
    { response: () => Response.json({}, { status: 400 }), status: 400 },
    { response: () => Response.json({}, { status: 429, headers: { 'Retry-After': '83' } }), status: 429, retry: 83 },
    { response: () => Response.json({}, { status: 500 }), status: 500 },
  ];
  for (const { response, status, retry } of cases) {
    const adapter = createOpenMeteo(1000, async () => response());
    await assert.rejects(adapter.forecast(coordinates, 7), error => error instanceof WeatherProviderError
      && error.status === status && error.retryAfterSeconds === retry);
  }
  const adapter = createOpenMeteo(5, async (_input, init) => {
    await delay(100, undefined, { signal: init?.signal ?? undefined });
    return Response.json(recorded);
  });
  await assert.rejects(adapter.forecast(coordinates, 7), WeatherProviderError);
});

function memberPool(locations: Record<string, WeatherLocation | null>) {
  return {
    async query(_sql: string, [user]: [string]) { return [[{ preferences_json: { weatherLocation: locations[user] } }]]; },
  } as unknown as Pool;
}

function sampleLocation(label: string, [latitude, longitude] = [-6.92, 107.62]): WeatherLocation {
  return { version: 1, source: 'manual', countryCode: 'ID', timezone: 'Asia/Jakarta',
    confirmedAt: new Date(start).toISOString(), latitude, longitude, label };
}

function forecastingWith(forecast: WeatherProvider['forecast']): WeatherProvider {
  return { id: 'open-meteo', forecast, search: async () => [], findLocation: async () => null };
}

test('service deduplicates shared forecasts, uses fresh cache, serves bounded stale fallback, and retries after cooldown', async () => {
  let now = start;
  let calls = 0;
  let failing = false;
  const provider = forecastingWith(async coords => {
    calls++;
    assert.deepEqual(coords, coordinates);
    if (failing) throw new WeatherProviderError(429, 90);
    return forecastFixture;
  });
  const weather = createWeatherService({ ...openMeteoConfig, advisoriesEnabled: false }, provider, () => new Date(now));
  const pool = memberPool({ alice: sampleLocation('Kebun A'), bob: sampleLocation('Kebun B') });
  assert.deepEqual(weather.health(), { provider: 'open-meteo', status: 'configured' });
  assert.deepEqual(await weather.get(pool, 'other'), { status: 'location-required' });
  const [one, two] = await Promise.all([weather.get(pool, 'alice'), weather.get(pool, 'bob')]);
  assert.equal(calls, 1);
  assert.equal(one.status === 'ready' && one.weather.location.label, 'Kebun A');
  assert.equal(two.status === 'ready' && two.weather.location.label, 'Kebun B');
  assert.equal((await weather.get(pool, 'alice', true)).status, 'ready');
  assert.equal(calls, 1);
  assert.equal(weather.health().status, 'available');
  now += defaultWeatherConfig.cacheTtlMs + 100;
  failing = true;
  const stale = await weather.get(pool, 'bob');
  assert.equal(stale.status, 'stale');
  assert.equal(stale.status === 'stale' && stale.weather.freshness, 'stale');
  assert.deepEqual(stale.status === 'stale' && stale.advisories, []);
  assert.equal(stale.status === 'stale' && stale.retryAfterSeconds, 90);
  assert.equal(weather.health().status, 'degraded');
  await assert.rejects(weather.search('Bandung'), { status: 429, retryAfterSeconds: 90 });
  assert.equal((await weather.get(pool, 'alice')).status, 'stale');
  assert.equal(calls, 2);
  now = start + defaultWeatherConfig.staleMaxAgeMs + 100;
  assert.deepEqual(await weather.get(pool, 'alice'), { status: 'unavailable', retryAfterSeconds: 90 });
  now += 90001;
  failing = false;
  assert.equal((await weather.get(pool, 'alice')).status, 'ready');
  assert.equal(calls, 4);
});

test('forecast and geocoding outages have independent cooldowns', async () => {
  let now = start;
  let forecastDown = true;
  let geocodingDown = false;
  const provider: WeatherProvider = {
    ...forecastingWith(async () => {
      if (forecastDown) throw new WeatherProviderError(503);
      return forecastFixture;
    }),
    async search() {
      if (geocodingDown) throw new WeatherProviderError(503);
      return [{ ...coordinates, locationId: '1648084', name: 'Bandung', label: 'Bandung, Jawa Barat',
        administrativeArea: 'Jawa Barat', timezone: 'Asia/Jakarta', countryCode: 'ID' }];
    },
  };
  const weather = createWeatherService(openMeteoConfig, provider, () => new Date(now));

  const confirmed = await weather.deviceLocation(coordinates);
  assert.equal(confirmed.source, 'device');
  assert.equal(confirmed.timezone, 'UTC');
  assert.deepEqual({latitude: confirmed.latitude, longitude: confirmed.longitude}, coordinates);
  const [candidate] = await weather.search('Bandung');
  assert.equal((await weather.manualLocation(candidate.locationId)).label, candidate.label);
  assert.equal(weather.health().status, 'degraded');

  now += 30_000;
  forecastDown = false;
  geocodingDown = true;
  await assert.rejects(weather.search('Bandung'), { status: 503 });
  assert.equal((await weather.deviceLocation(coordinates)).source, 'device');
  assert.equal(weather.health().status, 'degraded');

  now += 30_000;
  geocodingDown = false;
  assert.deepEqual(await weather.search('Bandung'), [candidate]);
  assert.equal(weather.health().status, 'available');
});

test('cache eviction and per-process budget prevent repeated unbounded provider requests', async () => {
  let now = start;
  let calls = 0;
  const service = createWeatherService({ ...openMeteoConfig, advisoriesEnabled: false, cacheMaxEntries: 1, maxRequestsPerMinute: 2 },
    forecastingWith(async () => { calls++; return forecastFixture; }), () => new Date(now));
  const pool = memberPool({ alice: sampleLocation('Lahan A'), bob: sampleLocation('Lahan B', [-8, 115]) });
  assert.equal((await service.get(pool, 'alice')).status, 'ready');
  assert.equal((await service.get(pool, 'bob')).status, 'ready');
  assert.deepEqual(await service.get(pool, 'alice'), { status: 'unavailable', retryAfterSeconds: 60 });
  assert.equal(calls, 2);
  now += 60000;
  assert.equal((await service.get(pool, 'alice')).status, 'ready');
  assert.equal(calls, 3);
  const disabled = createWeatherService({ ...defaultWeatherConfig, enabled: false });
  assert.deepEqual(await disabled.get(pool, 'alice'), { status: 'disabled' });
  assert.deepEqual(disabled.health(), { status: 'disabled' });
});

test('consultation only reads a fresh cache entry, bounds rain to the next six hours and omits location', async () => {
  let now = start;
  let calls = 0;
  const provider = forecastingWith(async () => {
    calls++;
    return { ...forecastFixture, hourly: [
      { ...forecastFixture.hourly[0], validAt: new Date(start - 60000).toISOString(), precipitationProbabilityPercent: 100 },
      { ...forecastFixture.hourly[0], validAt: new Date(start + 60000).toISOString(), precipitationProbabilityPercent: 60 },
      { ...forecastFixture.hourly[0], validAt: new Date(start + 6 * 3600000).toISOString(), precipitationProbabilityPercent: 85 },
      { ...forecastFixture.hourly[0], validAt: new Date(start + 7 * 3600000).toISOString(), precipitationProbabilityPercent: 95 },
    ] };
  });
  const service = createWeatherService({ ...openMeteoConfig, advisoriesEnabled: false }, provider, () => new Date(now));
  const pool = memberPool({ alice: sampleLocation('Lokasi anggota') });
  assert.equal(await service.consultation(pool, 'alice'), null);
  assert.equal(calls, 0);
  assert.equal((await service.get(pool, 'alice')).status, 'ready');
  assert.deepEqual(await service.consultation(pool, 'alice'), {
    source: 'open-meteo', dataKind: 'model-estimate-and-forecast', validAt: '2026-12-02T13:30:00.000Z',
    temperatureC: 23.5, humidityPercent: 88, rainProbabilityNextHours: 85, condition: 'overcast',
  });
  now += defaultWeatherConfig.cacheTtlMs;
  assert.equal(await service.consultation(pool, 'alice'), null);
  assert.equal(calls, 1);
});

test('only verified all-hydroponic plants get method-specific guidance and optional schema errors preserve forecasts', async () => {
  let behavior: 'hydroponic' | 'mixed' | 'legacy' | 'failure' = 'hydroponic';
  const service = createWeatherService(openMeteoConfig, forecastingWith(async () => forecastFixture), () => new Date(start));
  const pool = {
    async query(sql: string) {
      if (sql.includes('user_preferences')) return [[{ preferences_json: { weatherLocation: sampleLocation('Lahan') } }]];
      if (sql.includes('cultivation_categories')) return [[{ id: 1, habitat_key: 'kebun' }]];
      if (sql.includes('cultivation_care_plans')) {
        if (behavior === 'legacy') throw Object.assign(new Error(), { code: 'ER_NO_SUCH_TABLE' });
        if (behavior === 'failure') throw new Error('Advisory query temporarily unavailable.');
        return [[{ plant_count: 2, hydroponic_count: behavior === 'hydroponic' ? 2 : 1 }]];
      }
      return [[{ category_id: 1 }]];
    },
  } as unknown as Pool;
  const check = async (expected: string | null) => {
    const result = await service.get(pool, 'member');
    assert.equal(result.status, 'ready');
    if (result.status !== 'ready') return;
    if (expected === null) assert.deepEqual(result.advisories, []);
    else assert.ok(result.advisories.some(item => item.category === 'plant' && item.message.includes(expected)));
  };
  await check('instalasi hidroponik');
  behavior = 'mixed';
  await check('kelembapan media');
  behavior = 'legacy';
  await check('kelembapan media');
  behavior = 'failure';
  await check(null);
});

test('backend environment validates weather bounds and rejects arbitrary providers', () => {
  const env = { DB_HOST: 'localhost', DB_PORT: '3306', DB_USER: 'test', DB_PASSWORD: '', DB_NAME: 'test', FRONTEND_ORIGIN: 'http://localhost:3000' };
  assert.equal(loadEnv(env).WEATHER_FORECAST_DAYS, 7);
  assert.throws(() => loadEnv({ ...env, WEATHER_PROVIDER: 'https://example.com' }), /WEATHER_PROVIDER/);
  assert.throws(() => loadEnv({ ...env, WEATHER_FORECAST_DAYS: '99' }), /WEATHER_FORECAST_DAYS/);
  assert.throws(() => loadEnv({ ...env, WEATHER_STALE_MAX_AGE_SECONDS: '60' }), /WEATHER_STALE_MAX_AGE_SECONDS/);
});
