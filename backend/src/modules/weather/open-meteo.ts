import { z } from 'zod';
import { timezoneInput } from '../care-planning/validation.js';
import { normalizeForecast, providerObject } from './normalization.js';
import { WeatherProviderError, type ProviderLocation, type WeatherProvider } from './provider.js';
import { weatherJson } from './provider-http.js';

const forecastEndpoint = 'https://api.open-meteo.com/v1/forecast';
const geocodingEndpoint = 'https://geocoding-api.open-meteo.com/v1';

const localityName = z.string().trim().min(1).max(160).regex(/^[^\p{Cc}]+$/u);
const providerLocation = z.object({
  id: z.number().int().positive(),
  name: localityName,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: timezoneInput,
  country_code: z.string().regex(/^[A-Z]{2}$/),
});

function normalizeLocality(value: unknown, country: string): ProviderLocation | null {
  const raw = providerObject(value);
  const parsed = providerLocation.safeParse(raw);
  if (!parsed.success || parsed.data.country_code !== country) return null;
  const { id, name, latitude, longitude, timezone } = parsed.data;
  const place = (key: string) => {
    const candidate = localityName.safeParse(raw?.[key]);
    return candidate.success ? candidate.data : '';
  };
  const parts = [...new Set([place('admin4'), place('admin3'), place('admin2'), place('admin1'), place('country')])];
  const administrativeArea = parts.filter(part => part && part !== name).join(', ');
  const label = [name, ...parts.filter(part => part && part !== name)].join(', ');
  if (label.length > 320) return null;
  return { locationId: String(id), name, administrativeArea, label, latitude, longitude, timezone, countryCode: country };
}

export function createOpenMeteo(requestTimeoutMs: number, fetcher: typeof fetch = fetch): WeatherProvider {
  const get = weatherJson(requestTimeoutMs, fetcher);

  return {
    id: 'open-meteo',
    async forecast({ latitude, longitude }, days) {
      const payload = await get(forecastEndpoint, {
        latitude: String(latitude),
        longitude: String(longitude),
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m',
        hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
        timezone: 'auto',
        forecast_days: String(days),
        temperature_unit: 'celsius',
        wind_speed_unit: 'kmh',
        precipitation_unit: 'mm',
        timeformat: 'unixtime',
      });
      return normalizeForecast(payload, days);
    },
    async search(query, country, limit) {
      const payload = providerObject(await get(`${geocodingEndpoint}/search`, {
        name: query, countryCode: country, count: String(limit), language: 'id', format: 'json',
      }));
      if (!payload || payload.error || (payload.results !== undefined && !Array.isArray(payload.results))) throw new WeatherProviderError();
      const candidates = new Map<string, ProviderLocation>();
      for (const result of payload.results?.slice(0, limit) ?? []) {
        const candidate = normalizeLocality(result, country);
        if (candidate) candidates.set(candidate.locationId, candidate);
      }
      return [...candidates.values()];
    },
    async findLocation(locationId, country) {
      try {
        const payload = await get(`${geocodingEndpoint}/get`, { id: locationId, language: 'id' });
        const candidate = normalizeLocality(payload, country);
        return candidate?.locationId === locationId ? candidate : null;
      } catch (error) {
        if (error instanceof WeatherProviderError && [400, 404].includes(error.status ?? 0)) return null;
        throw error;
      }
    },
  };
}
