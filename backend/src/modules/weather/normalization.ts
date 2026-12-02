import { validTimezone } from '../care-planning/recurrence.js';
import { WeatherProviderError } from './provider.js';
import type { CurrentWeather, DailyWeather, HourlyWeather, WeatherCondition, WeatherForecast } from './types.js';

const weatherConditions: Partial<Record<number, WeatherCondition>> = {
  0: 'clear', 1: 'partly-cloudy', 2: 'partly-cloudy', 3: 'overcast', 45: 'fog', 48: 'fog',
  51: 'drizzle', 53: 'drizzle', 55: 'drizzle', 56: 'freezing-drizzle', 57: 'freezing-drizzle',
  61: 'rain', 63: 'rain', 65: 'rain', 66: 'freezing-rain', 67: 'freezing-rain',
  71: 'snow', 73: 'snow', 75: 'snow', 77: 'snow', 80: 'rain-showers', 81: 'rain-showers', 82: 'rain-showers',
  85: 'snow-showers', 86: 'snow-showers', 95: 'thunderstorm', 96: 'thunderstorm', 97: 'thunderstorm', 99: 'thunderstorm',
};

export function providerObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function numberInRange(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function unixSeconds(value: unknown): number | null {
  return Number.isInteger(value) ? numberInRange(value, 946684800, 4102444800) : null;
}

function isoTime(value: unknown): string | null {
  const seconds = unixSeconds(value);
  return seconds === null ? null : new Date(seconds * 1000).toISOString();
}

function conditionFields(value: number | null) {
  const weatherCode = Number.isInteger(value) ? value : null;
  return { weatherCode, condition: weatherCode === null ? 'unknown' as const : weatherConditions[weatherCode] ?? 'unknown' };
}

function fields(record: Record<string, unknown>, units: Record<string, unknown>, index?: number) {
  const get = (key: string, unit: string) => {
    if (units[key] !== unit) return undefined;
    const value = record[key];
    return index === undefined ? value : Array.isArray(value) ? value[index] : undefined;
  };
  return {
    time: (key: string) => isoTime(get(key, 'unixtime')),
    temperature: (key: string) => numberInRange(get(key, '°C'), -100, 80),
    percent: (key: string) => numberInRange(get(key, '%'), 0, 100),
    precipitation: (key: string) => numberInRange(get(key, 'mm'), 0, 5000),
    wind: (key: string) => numberInRange(get(key, 'km/h'), 0, 500),
    condition: () => conditionFields(numberInRange(get('weather_code', 'wmo code'), 0, 999)),
    intervalMinutes: () => {
      const seconds = numberInRange(get('interval', 'seconds'), 1, 3600);
      return seconds === null ? null : seconds / 60;
    },
    isDay: () => {
      const value = get('is_day', '');
      return value === 0 ? false : value === 1 ? true : null;
    },
  };
}

function currentWeather(source: Record<string, unknown>): CurrentWeather | null {
  const record = providerObject(source.current);
  const units = providerObject(source.current_units);
  if (!record || !units) return null;
  const field = fields(record, units);
  const validAt = field.time('time');
  if (!validAt) return null;
  return {
    validAt,
    temperatureC: field.temperature('temperature_2m'),
    apparentTemperatureC: field.temperature('apparent_temperature'),
    humidityPercent: field.percent('relative_humidity_2m'),
    cloudCoverPercent: field.percent('cloud_cover'),
    precipitationMm: field.precipitation('precipitation'),
    precipitationIntervalMinutes: field.intervalMinutes(),
    windSpeedKmh: field.wind('wind_speed_10m'),
    isDay: field.isDay(),
    ...field.condition(),
  };
}

function normalizedRows<T>(source: Record<string, unknown>, key: 'hourly' | 'daily', limit: number,
  normalize: (time: number, field: ReturnType<typeof fields>) => T | null): T[] {
  const record = providerObject(source[key]);
  const units = providerObject(source[`${key}_units`]);
  if (!record || units?.time !== 'unixtime' || !Array.isArray(record.time)) return [];
  const seen = new Set<number>();
  const values: { time: number; value: T }[] = [];
  for (let index = 0; index < Math.min(record.time.length, limit); index++) {
    const time = unixSeconds(record.time[index]);
    if (time === null || seen.has(time)) continue;
    seen.add(time);
    const value = normalize(time, fields(record, units, index));
    if (value) values.push({ time, value });
  }
  return values.sort((a, b) => a.time - b.time).map(item => item.value);
}

export function normalizeForecast(raw: unknown, forecastDays: number): WeatherForecast {
  const source = providerObject(raw);
  if (!source || source.error || !validTimezone(source.timezone)) throw new WeatherProviderError();
  const offset = numberInRange(source.utc_offset_seconds, -64800, 64800);
  if (offset === null || !Number.isInteger(offset)) throw new WeatherProviderError();

  const current = currentWeather(source);
  const hourly = normalizedRows<HourlyWeather>(source, 'hourly', forecastDays * 25, (time, field) => ({
    validAt: new Date(time * 1000).toISOString(),
    temperatureC: field.temperature('temperature_2m'),
    humidityPercent: field.percent('relative_humidity_2m'),
    precipitationProbabilityPercent: field.percent('precipitation_probability'),
    precipitationMm: field.precipitation('precipitation'),
    cloudCoverPercent: field.percent('cloud_cover'),
    windSpeedKmh: field.wind('wind_speed_10m'),
    ...field.condition(),
  }));
  const daily = normalizedRows<DailyWeather>(source, 'daily', forecastDays, (time, field) => {
    // Daily timestamps encode midnight with the provider's fixed offset, even across DST boundaries.
    const dayStart = time + offset;
    if (dayStart % 86400 !== 0) return null;
    const solarTime = (name: 'sunrise' | 'sunset') => {
      const instant = field.time(name);
      const seconds = instant ? Date.parse(instant) / 1000 : NaN;
      return seconds >= time && seconds < time + 86400 ? instant : null;
    };
    const sunriseAt = solarTime('sunrise');
    const sunsetAt = solarTime('sunset');
    return {
      localDate: new Date(dayStart * 1000).toISOString().slice(0, 10),
      temperatureMinC: field.temperature('temperature_2m_min'),
      temperatureMaxC: field.temperature('temperature_2m_max'),
      precipitationProbabilityPercent: field.percent('precipitation_probability_max'),
      precipitationSumMm: field.precipitation('precipitation_sum'),
      maxWindSpeedKmh: field.wind('wind_speed_10m_max'),
      sunriseAt,
      sunsetAt: sunriseAt && sunsetAt && sunsetAt <= sunriseAt ? null : sunsetAt,
      ...field.condition(),
    };
  });
  const hasMetric = (record: CurrentWeather | HourlyWeather | DailyWeather | null) => record && Object.entries(record)
    .some(([key, value]) => (key !== 'precipitationIntervalMinutes' && key !== 'weatherCode' && typeof value === 'number')
      || (key === 'condition' && value !== 'unknown'));
  if (!hasMetric(current) && !hourly.some(hasMetric) && !daily.some(hasMetric)) throw new WeatherProviderError();

  return {
    provider: 'open-meteo',
    attribution: { label: 'Open-Meteo', url: 'https://open-meteo.com/' },
    timezone: source.timezone,
    current,
    hourly,
    daily,
  };
}
