import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Pool } from 'mysql2/promise';
import { createAdministrativeResolver } from '../src/modules/weather/administrative-location.js';
import { createBmkg, normalizeBmkg, bmkgIntervalMs } from '../src/modules/weather/bmkg.js';
import { defaultWeatherConfig } from '../src/modules/weather/config.js';
import { normalizeForecast } from '../src/modules/weather/normalization.js';
import { WeatherProviderError, type ProviderLocation, type WeatherProvider } from '../src/modules/weather/provider.js';
import { createWeatherService } from '../src/modules/weather/service.js';
import type { WeatherLocation } from '../src/modules/weather/types.js';

const code = '31.71.03.1001';
const start = Date.parse('2026-12-02T02:00:00Z');
const hour = 3_600_000;
const bmkgConfig = { ...defaultWeatherConfig, provider: 'bmkg' as const, advisoriesEnabled: false };
const descriptions = ['Cerah', 'Cerah Berawan', 'Berawan', 'Berawan Tebal', 'Kabut', 'Hujan Ringan',
  'Hujan Sedang', 'Hujan Lebat', 'Hujan Petir', 'Lainnya'];
const dateTime = (epoch: number) => new Date(epoch).toISOString().slice(0, 19).replace('T', ' ');

function fixture(adm4 = code) {
  const records = Array.from({length: 24}, (_, index) => {
    const epoch = start - 2 * hour + index * bmkgIntervalMs;
    return {
      utc_datetime: dateTime(epoch), local_datetime: dateTime(epoch + 7 * hour),
      t: 22 + index % 8, hu: 70, ws: 9.5, tcc: 55,
      weather_desc: descriptions[index % descriptions.length], weather: 61, tp: 'not a reading', image: 'unused',
    };
  });
  return { lokasi: { adm4, timezone: 'Asia/Jakarta' }, data: [{ lokasi: { adm4 }, cuaca: [
    records.slice(0, 8), records.slice(8, 16), records.slice(16),
  ] }] };
}

const fallback = normalizeForecast(JSON.parse(readFileSync(new URL('./fixtures/open-meteo-bandung-forecast.json', import.meta.url), 'utf8')), 7);
const openMeteo = (forecast = async () => fallback): WeatherProvider => ({
  id: 'open-meteo', forecast, search: async () => [], findLocation: async () => null,
});
const village = { KDEPUM: code, WADMKD: 'Kemayoran', WADMKC: 'Kemayoran',
  WADMKK: 'Kota Administrasi Jakarta Pusat', WADMPR: 'Daerah Khusus Ibukota Jakarta' };
const geocoded: ProviderLocation = {
  locationId: '1640444', latitude: -6.16533, longitude: 106.84744, name: 'Kemayoran',
  label: 'Kemayoran, Kotamadya Jakarta Pusat, Jakarta, Indonesia', administrativeArea: 'Kotamadya Jakarta Pusat, Jakarta, Indonesia',
  timezone: 'Asia/Jakarta', countryCode: 'ID',
};
const location = (overrides?: Partial<WeatherLocation>): WeatherLocation => ({
  source: 'manual', version: 1, label: geocoded.label, countryCode: 'ID', timezone: 'Asia/Jakarta',
  latitude: -6.17, longitude: 106.85, adm4: code, confirmedAt: new Date(start).toISOString(), ...overrides,
});
const members = (locations: Record<string, WeatherLocation>) => ({
  async query(_sql: string, [user]: [string]) { return [[{ preferences_json: { weatherLocation: locations[user] } }]]; },
}) as unknown as Pool;

test('BMKG validates local and UTC times, preserves cadence and conditions, and summarizes only available days', async () => {
  const bmkg = createBmkg(1000, async input => {
    const url = new URL(String(input));
    assert.equal(url.href, 'https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.71.03.1001');
    const body = fixture();
    const group = body.data[0].cuaca[0];
    group.unshift({ ...group[0], utc_datetime: '2026-02-30 00:00:00' });
    group.unshift({ ...group[1], local_datetime: '2026-12-02 08:00:00' });
    return Response.json(body);
  });
  const weather = await bmkg.forecast(code, start);
  assert.equal(weather.provider, 'bmkg');
  assert.deepEqual(weather.attribution, { label: 'BMKG', url: 'https://data.bmkg.go.id/prakiraan-cuaca/' });
  assert.equal(weather.current?.validAt, '2026-12-02T00:00:00.000Z');
  assert.equal(weather.current?.isDay, null);
  assert.deepEqual(weather.daily.map(day => day.localDate), ['2026-12-02', '2026-12-03', '2026-12-04']);
  assert.equal(weather.hourly.length, 22);
  assert.ok(weather.hourly.slice(1).every((row, i) => Date.parse(row.validAt) - Date.parse(weather.hourly[i].validAt) === bmkgIntervalMs));
  assert.deepEqual(weather.hourly.slice(0, 10).map(row => row.condition),
    ['clear', 'partly-cloudy', 'overcast', 'overcast', 'fog', 'rain', 'rain', 'rain', 'thunderstorm', 'unknown']);
  assert.equal(weather.hourly[6].description, 'Hujan Sedang');
  assert.ok(weather.hourly.every(row => row.precipitationProbabilityPercent === null && row.precipitationMm === null && row.weatherCode === null));
  assert.ok(weather.daily.every(day => day.sunriseAt === null && day.sunsetAt === null && day.precipitationProbabilityPercent === null));
});

test('BMKG accepts absent optional metrics and rejects invalid or mismatched payloads and codes', async () => {
  const body = fixture();
  delete (body.data[0].cuaca[0][0] as Partial<ReturnType<typeof fixture>['data'][number]['cuaca'][number][number]>).ws;
  const forecast = normalizeBmkg(body, code, start);
  assert.equal(forecast.current?.windSpeedKmh, null);
  assert.equal(forecast.current?.humidityPercent, 70);
  assert.throws(() => normalizeBmkg(fixture('31.71.03.9999'), code, start), WeatherProviderError);
  const empty = fixture();
  empty.data[0].cuaca = [];
  assert.throws(() => normalizeBmkg(empty, code, start), WeatherProviderError);
  const malformed = createBmkg(1000, async () => new Response('not JSON'));
  for (const adm4 of ['', '31.71', '31.71.03.1001&x=1']) await assert.rejects(malformed.forecast(adm4, start), { status: 400 });
  await assert.rejects(malformed.forecast(code, start), WeatherProviderError);
});

test('BMKG errors fall back to Open-Meteo with its own attribution and retry budget', async t => {
  const scenarios: Record<string, typeof fetch> = {
    timeout: async (_input, options) => new Promise<Response>((_resolve, reject) => {
      const guard = setTimeout(() => reject(new Error('Deadline not applied')), 300);
      options?.signal?.addEventListener('abort', () => { clearTimeout(guard); reject(options.signal?.reason); });
    }),
    '503': async () => new Response(null, { status: 503 }),
    '429': async () => new Response(null, { status: 429, headers: { 'Retry-After': '100' } }),
    invalid: async () => Response.json({ data: [] }),
  };
  for (const [name, fetcher] of Object.entries(scenarios)) await t.test(name, async () => {
    let calls = 0;
    const service = createWeatherService(bmkgConfig, openMeteo(), () => new Date(start), createBmkg(12, async (...args) => {
      calls++;
      return fetcher(...args);
    }));
    const pool = members({ a: location(), b: location({ adm4: '31.71.03.1005' }) });
    for (const member of ['a', 'b']) {
      const result = await service.get(pool, member);
      assert.equal(result.status, 'ready');
      if (result.status !== 'ready') return;
      assert.deepEqual(result.weather.attribution, fallback.attribution);
      assert.equal(result.weather.provider, 'open-meteo');
      assert.equal(result.weather.current?.temperatureC, fallback.current?.temperatureC);
    }
    assert.equal(calls, 1);
  });
});

test('BMKG coalesces requests by adm4, selects the current slot from cache, and serves bounded stale weather if both fail', async () => {
  let now = start;
  let calls = 0;
  let unavailable = false;
  const provider = openMeteo(async () => { throw new WeatherProviderError(503); });
  const bmkg = createBmkg(1000, async () => {
    calls++;
    if (unavailable) return new Response(null, { status: 503 });
    return Response.json(fixture());
  });
  const service = createWeatherService(bmkgConfig, provider, () => new Date(now), bmkg);
  const pool = members({ a: location({ label: 'Kebun A' }), b: location({ label: 'Kebun B', latitude: -6.16 }) });
  const [a, b] = await Promise.all([service.get(pool, 'a'), service.get(pool, 'b')]);
  assert.equal(calls, 1);
  assert.equal(a.status === 'ready' && a.weather.location.label, 'Kebun A');
  assert.equal(b.status === 'ready' && b.weather.location.label, 'Kebun B');
  assert.equal(a.status === 'ready' && a.weather.provider, 'bmkg');
  now += hour + 1000;
  const cacheHit = await service.get(pool, 'a');
  assert.equal(cacheHit.status === 'ready' && cacheHit.weather.current?.validAt, '2026-12-02T03:00:00.000Z');
  assert.equal(calls, 1);
  assert.deepEqual(await service.consultation(pool, 'a'), {
    source: 'bmkg', dataKind: 'forecast', validAt: '2026-12-02T03:00:00.000Z',
    temperatureC: 23, humidityPercent: 70, rainProbabilityNextHours: null, condition: 'partly-cloudy',
  });
  now = start + bmkgConfig.bmkgCacheTtlMs + 1000;
  unavailable = true;
  const stale = await service.get(pool, 'b');
  assert.equal(stale.status === 'stale' && stale.weather.provider, 'bmkg');
  assert.deepEqual(stale.status === 'stale' && stale.advisories, []);
  assert.equal(await service.consultation(pool, 'b'), null);
  now = start + bmkgConfig.staleMaxAgeMs + 1000;
  assert.equal((await service.get(pool, 'a')).status, 'unavailable');
});

test('BMKG upstream budget stops at 45 calls even when the member limit is higher', async () => {
  let calls = 0;
  const service = createWeatherService({ ...bmkgConfig, maxRequestsPerMinute: 120 }, openMeteo(), () => new Date(start),
    createBmkg(1000, async input => {
      calls++;
      return Response.json(fixture(new URL(String(input)).searchParams.get('adm4')!));
    }));
  const locations = Object.fromEntries(Array.from({length: 46}, (_, i) => [i, location({ adm4: '31.71.03.' + (1000 + i) })]));
  const pool = members(locations);
  const results = await Promise.all(Object.keys(locations).map(user => service.get(pool, user)));
  assert.equal(calls, 45);
  assert.equal(results.filter(result => result.status === 'ready' && result.weather.provider === 'open-meteo').length, 1);
});

test('BMKG cache expires at the end of the last usable slot when coverage is partial', async () => {
  let now = start;
  const body = fixture();
  body.data[0].cuaca = [body.data[0].cuaca[0].slice(0, 1)];
  const service = createWeatherService(bmkgConfig, openMeteo(), () => new Date(now), createBmkg(1000, async () => Response.json(body)));
  const pool = members({ a: location() });
  const primary = await service.get(pool, 'a');
  assert.equal(primary.status === 'ready' && primary.weather.expiresAt, '2026-12-02T03:00:00.000Z');
  now += hour;
  const fallback = await service.get(pool, 'a');
  assert.equal(fallback.status === 'ready' && fallback.weather.provider, 'open-meteo');
});

test('BIG validates the geocoded village hierarchy and only queries the rounded GPS cell', async () => {
  const lookups: URL[] = [];
  let features: unknown[] = [{ attributes: village }];
  const resolver = createAdministrativeResolver(1000, async input => {
    lookups.push(new URL(String(input)));
    return Response.json({ features });
  });
  const geocoder = { ...openMeteo(), search: async () => [geocoded] };
  const service = createWeatherService(bmkgConfig, geocoder, () => new Date(start),
    createBmkg(1000, async () => Response.json(fixture())), resolver, {
      search: async () => [], confirmVillage: async () => undefined,
    });
  const [candidate] = await service.search('Kemayoran');
  assert.equal(candidate.locationId, geocoded.locationId);
  assert.ok(!Object.hasOwn(candidate, 'latitude'));
  const manual = await service.manualLocation(candidate.locationId);
  assert.equal(manual.adm4, code);
  assert.equal(manual.latitude, -6.17);
  assert.equal(lookups[0].searchParams.get('geometryType'), 'esriGeometryPoint');
  assert.equal((await service.manualLocation(candidate.locationId)).adm4, code);
  assert.equal(lookups.length, 1);
  assert.equal(await resolver({ ...manual, label: 'Kemayoran, Kota Surabaya, Jawa Timur, Indonesia' }), undefined);
  const device = await service.deviceLocation({ latitude: -6.161239, longitude: 106.849322 }, 'Nama pribadi');
  assert.equal(device.adm4, code);
  assert.equal(device.timezone, 'Asia/Jakarta');
  const gpsQuery = lookups.at(-1)!;
  assert.equal(gpsQuery.hostname, 'geoservices.big.go.id');
  assert.equal(gpsQuery.searchParams.get('geometry'), '106.845,-6.165,106.855,-6.155');
  assert.equal(gpsQuery.searchParams.get('spatialRel'), 'esriSpatialRelWithin');
  assert.ok(!gpsQuery.href.includes('pribadi'));
  features = [{ attributes: village }, { attributes: { ...village, KDEPUM: '31.71.03.1005' } }];
  const ambiguous = await service.deviceLocation({ latitude: -6.191239, longitude: 106.849322 });
  assert.equal(ambiguous.adm4, undefined);
  assert.equal(ambiguous.latitude, -6.19);
  const old = location({ adm4: undefined, source: 'device', latitude: -6.16 });
  const ready = await service.get(members({ old }), 'old');
  assert.equal(ready.status === 'ready' && ready.weather.provider, 'bmkg');
});
