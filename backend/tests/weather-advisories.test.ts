import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWeatherAdvisories } from '../src/modules/weather/advisories.ts';
import type { HourlyWeather, WeatherSnapshot } from '../src/modules/weather/types.ts';

const thresholds = { rainProbabilityPercent: 60, heatTemperatureC: 32, highWindKmh: 35 };
const now = new Date('2026-12-02T02:20:00Z');

function snapshot(inputs: Partial<HourlyWeather>[] = []): WeatherSnapshot {
  return {
    provider: 'open-meteo', attribution: { label: 'Open-Meteo', url: 'https://open-meteo.com/' },
    freshness: 'fresh', fetchedAt: now.toISOString(), validAt: null, expiresAt: '2026-12-02T02:35:00Z',
    staleUntil: '2026-12-02T08:20:00Z', location: { label: 'Bandung', timezone: 'Asia/Jakarta' }, current: null,
    hourly: inputs.map(input => ({ validAt: '2026-12-02T03:00:00Z', condition: 'unknown', weatherCode: null,
      precipitationProbabilityPercent: null, precipitationMm: null, temperatureC: null,
      humidityPercent: null, windSpeedKmh: null, cloudCoverPercent: null, ...input })),
    daily: [{ localDate: '2026-12-02', weatherCode: null, condition: 'unknown', temperatureMinC: null, temperatureMaxC: null,
      precipitationProbabilityPercent: null, precipitationSumMm: null, maxWindSpeedKmh: null, sunriseAt: null, sunsetAt: null }],
  };
}

test('no trigger comes from missing values, unknown conditions or chances below the configured threshold', () => {
  for (const input of [[], [{}], [{ precipitationProbabilityPercent: 59 }], [{ temperatureC: 31.9 }], [{ windSpeedKmh: 34.9 }]]) {
    assert.deepEqual(buildWeatherAdvisories(snapshot(input), [], now, thresholds), []);
  }
});

test('separates likely rain from a rain condition and uses only owned categories or general advice', () => {
  const rainLikely = snapshot([{ precipitationProbabilityPercent: 60 }]);
  const plant = buildWeatherAdvisories(rainLikely, ['plant'], now, thresholds);
  assert.deepEqual(plant.map(({ title, topic, category }) => [title, topic, category]), [['Ada kemungkinan hujan', 'rain', 'plant']]);
  assert.match(plant[0].message, /Jika tanaman berada di luar ruangan/);
  assert.equal(plant[0].requiresObservation, true);
  assert.equal(plant[0].source, 'weather-rule');
  const rain = snapshot([{ condition: 'rain' }]);
  const [fish] = buildWeatherAdvisories(rain, ['fish'], now, thresholds);
  assert.equal(fish.title, 'Hujan diprakirakan turun');
  assert.equal(fish.category, 'fish');
  assert.match(fish.message, /Jika kolam berada di luar ruangan/);
  const [poultry] = buildWeatherAdvisories(rain, ['poultry'], now, thresholds);
  assert.equal(poultry.category, 'poultry');
  assert.match(poultry.message, /kandang/);
  assert.equal(buildWeatherAdvisories(rain, [], now, thresholds)[0].category, 'general');
});

test('orders storm, wind, rain and heat without duplicating identical category advice', () => {
  const data = snapshot([
    { condition: 'drizzle', windSpeedKmh: 35 },
    { condition: 'thunderstorm', precipitationProbabilityPercent: 99, temperatureC: 32, validAt: '2026-12-02T05:00:00Z' },
  ]);
  const inputBefore = structuredClone(data);
  const result = buildWeatherAdvisories(data, ['plant', 'fish', 'poultry', 'plant'], now, thresholds);
  assert.deepEqual(result.map(item => item.topic), ['thunderstorm', 'wind', 'wind', 'wind', 'rain', 'rain', 'rain', 'heat', 'heat', 'heat']);
  assert.equal(new Set(result.map(item => item.key)).size, result.length);
  assert.deepEqual([result[0].category, result[0].relevantFrom, result[0].relevantUntil], ['general', '2026-12-02T05:00:00.000Z', '2026-12-02T06:00:00.000Z']);
  assert.match(result[0].message, /BMKG/);
  assert.deepEqual(data, inputBefore);
});

test('a verified sheltered context suppresses outdoor checks and known hydroponics use method-specific wording', () => {
  const data = snapshot([{ condition: 'rain', windSpeedKmh: 36, temperatureC: 32 }]);
  const sheltered = buildWeatherAdvisories(data, ['plant'], now, thresholds, { plant: { exposure: 'sheltered' } });
  assert.deepEqual(sheltered.map(item => item.category), ['general', 'general', 'plant']);
  const hydroponic = buildWeatherAdvisories(data, ['plant'], now, thresholds, { plant: { cultivationMethod: 'hydroponic' } });
  assert.match(hydroponic.find(item => item.topic === 'rain')!.message, /larutan nutrisi/);
  assert.match(hydroponic.find(item => item.topic === 'heat')!.message, /hidroponik/);
});

test('expired, stale and elapsed hourly forecasts produce no advice for today', () => {
  const data = snapshot([{ condition: 'rain', validAt: '2026-12-02T01:00:00Z' }]);
  data.daily[0].condition = 'rain';
  assert.deepEqual(buildWeatherAdvisories(data, ['plant'], now, thresholds), []);
  const next = snapshot([{ condition: 'rain' }]);
  assert.deepEqual(buildWeatherAdvisories({ ...next, freshness: 'stale' }, ['plant'], now, thresholds), []);
  assert.deepEqual(buildWeatherAdvisories({ ...next, expiresAt: now.toISOString() }, ['plant'], now, thresholds), []);
});

test('daily fallback is scoped to a future local date and resolves boundaries in WIT', () => {
  const data = snapshot([]);
  data.location.timezone = 'Asia/Jayapura';
  data.daily.push({ ...data.daily[0], localDate: '2026-12-03', precipitationProbabilityPercent: 61 });
  const result = buildWeatherAdvisories(data, ['plant'], now, thresholds);
  assert.equal(result.length, 1);
  assert.equal(result[0].localDate, '2026-12-03');
  assert.equal(result[0].relevantFrom, '2026-12-02T15:00:00.000Z');
  assert.equal(result[0].relevantUntil, '2026-12-03T15:00:00.000Z');
});
