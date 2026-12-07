import { timezoneInput } from '../care-planning/validation.js';
import { providerObject } from './normalization.js';
import { isAdm4, WeatherProviderError, type BmkgProvider } from './provider.js';
import { weatherJson } from './provider-http.js';
import type { CurrentWeather, DailyWeather, HourlyWeather, WeatherCondition, WeatherForecast } from './types.js';

const endpoint = 'https://api.bmkg.go.id/publik/prakiraan-cuaca';
const attribution = { label: 'BMKG', url: 'https://data.bmkg.go.id/prakiraan-cuaca/' };
export const bmkgIntervalMs = 3 * 3_600_000;

function conditionFor(description: string | undefined): WeatherCondition {
  switch (description?.toLowerCase()) {
    case 'cerah': return 'clear';
    case 'cerah berawan': return 'partly-cloudy';
    case 'berawan':
    case 'berawan tebal': return 'overcast';
    case 'kabut':
    case 'udara kabur': return 'fog';
    case 'gerimis': return 'drizzle';
    case 'hujan ringan':
    case 'hujan sedang':
    case 'hujan lebat':
    case 'hujan sangat lebat': return 'rain';
    case 'hujan petir':
    case 'hujan disertai petir': return 'thunderstorm';
    default: return 'unknown';
  }
}

function timestamp(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}Z?$/.test(value)) return null;
  const iso = value.slice(0, 19).replace(' ', 'T') + '.000Z';
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString() === iso ? iso : null;
}

function metric(value: unknown, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function forecastRow(value: unknown, localClock: Intl.DateTimeFormat): HourlyWeather | null {
  const row = providerObject(value);
  if (!row || typeof row.local_datetime !== 'string' || row.local_datetime.endsWith('Z')) return null;
  const validAt = timestamp(row.utc_datetime);
  const local = timestamp(row.local_datetime);
  if (!validAt || !local || localClock.format(new Date(validAt)).replace(' ', 'T') !== local.slice(0, 19)) return null;
  const label = typeof row.weather_desc === 'string' ? row.weather_desc.trim().replace(/\s+/g, ' ') : '';
  const description = label && label.length <= 80 && !/\p{Cc}/u.test(label) ? label : undefined;
  const temperatureC = metric(row.t, -90, 65);
  const humidityPercent = metric(row.hu, 0, 100);
  const cloudCoverPercent = metric(row.tcc, 0, 100);
  const windSpeedKmh = metric(row.ws, 0, 450);
  if (!description && [temperatureC, humidityPercent, cloudCoverPercent, windSpeedKmh].every(item => item === null)) return null;
  return { validAt, temperatureC, humidityPercent, cloudCoverPercent, windSpeedKmh, description,
    precipitationProbabilityPercent: null, precipitationMm: null, weatherCode: null, condition: conditionFor(description) };
}

const severity: readonly WeatherCondition[] = ['unknown', 'clear', 'partly-cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'thunderstorm'];

function summarize(localDate: string, rows: HourlyWeather[]): DailyWeather {
  const conditions = rows.reduce((worst, row) =>
    severity.indexOf(row.condition) > severity.indexOf(worst.condition) ? row : worst);
  const temperatures = rows.flatMap(row => row.temperatureC === null ? [] : [row.temperatureC]);
  const wind = rows.flatMap(row => row.windSpeedKmh === null ? [] : [row.windSpeedKmh]);
  return {
    localDate, condition: conditions.condition, description: conditions.description, weatherCode: null,
    temperatureMinC: temperatures.length ? Math.min(...temperatures) : null,
    temperatureMaxC: temperatures.length ? Math.max(...temperatures) : null,
    maxWindSpeedKmh: wind.length ? Math.max(...wind) : null,
    precipitationProbabilityPercent: null, precipitationSumMm: null, sunriseAt: null, sunsetAt: null,
  };
}

export function bmkgCurrent(hourly: HourlyWeather[], time: number): CurrentWeather | null {
  const record = hourly.filter(row => Date.parse(row.validAt) <= time).at(-1);
  if (!record || time >= Date.parse(record.validAt) + bmkgIntervalMs) return null;
  const { precipitationProbabilityPercent: _probability, ...conditions } = record;
  return { ...conditions, apparentTemperatureC: null, precipitationIntervalMinutes: null, isDay: null };
}

export function normalizeBmkg(raw: unknown, adm4: string, time: number): WeatherForecast {
  const response = providerObject(raw);
  const location = providerObject(response?.lokasi);
  const tz = timezoneInput.safeParse(location?.timezone);
  if (location?.adm4 !== adm4 || !tz.success || !Array.isArray(response?.data)) throw new WeatherProviderError();
  const timezone = tz.data;
  const localClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const rows = new Map<string, HourlyWeather>();
  for (const block of response.data.slice(0, 4)) {
    const data = providerObject(block);
    if (!Array.isArray(data?.cuaca)) continue;
    const blockCode = providerObject(data.lokasi)?.adm4;
    if (blockCode !== undefined && blockCode !== adm4) continue;
    for (const group of data.cuaca.slice(0, 8)) {
      if (!Array.isArray(group)) continue;
      for (const item of group.slice(0, 32)) {
        const row = forecastRow(item, localClock);
        if (row && !rows.has(row.validAt)) rows.set(row.validAt, row);
      }
    }
  }
  const dates = new Map<string, HourlyWeather[]>();
  const ordered = [...rows.values()].sort((a, b) => a.validAt.localeCompare(b.validAt));
  for (const row of ordered) {
    const date = localClock.format(new Date(row.validAt)).slice(0, 10);
    const group = dates.get(date);
    if (group) group.push(row);
    else if (dates.size < 3) dates.set(date, [row]);
  }
  const hourly = [...dates.values()].flat();
  if (!hourly.some(row => Date.parse(row.validAt) + bmkgIntervalMs > time)) throw new WeatherProviderError();
  return {
    provider: 'bmkg', attribution, timezone, hourly, current: bmkgCurrent(hourly, time),
    daily: [...dates].map(([date, group]) => summarize(date, group)),
  };
}

export function createBmkg(timeoutMs: number, fetcher: typeof fetch = fetch): BmkgProvider {
  const get = weatherJson(timeoutMs, fetcher);
  return { async forecast(adm4, time) {
    if (!isAdm4(adm4)) throw new WeatherProviderError(400);
    return normalizeBmkg(await get(endpoint, { adm4 }), adm4, time);
  } };
}
