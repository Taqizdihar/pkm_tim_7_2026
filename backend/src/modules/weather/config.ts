import { z } from 'zod';

const flag = z.enum(['true', 'false']).transform(value => value === 'true');
const integer = (min: number, max: number, fallback: number) => z.coerce.number().int().min(min).max(max).default(fallback);

export const weatherEnvFields = {
  WEATHER_ENABLED: flag.default(true),
  WEATHER_PROVIDER: z.enum(['bmkg', 'open-meteo']).default('bmkg'),
  WEATHER_REQUEST_TIMEOUT_MS: integer(1000, 20000, 8000),
  WEATHER_CACHE_TTL_SECONDS: integer(60, 3600, 900),
  WEATHER_BMKG_CACHE_TTL_SECONDS: integer(10800, 21600, 14400),
  WEATHER_STALE_MAX_AGE_SECONDS: integer(60, 86400, 21600),
  WEATHER_CACHE_MAX_ENTRIES: integer(1, 2000, 500),
  WEATHER_MAX_REQUESTS_PER_MINUTE: integer(1, 120, 30),
  WEATHER_FORECAST_DAYS: integer(1, 14, 7),
  WEATHER_LOCATION_SEARCH_COUNTRY: z.string().regex(/^[A-Z]{2}$/).default('ID'),
  WEATHER_LOCATION_SEARCH_LIMIT: integer(1, 20, 8),
  WEATHER_ADVISORIES_ENABLED: flag.default(true),
  WEATHER_ADVISORY_RAIN_PERCENT: integer(1, 100, 60),
  WEATHER_ADVISORY_HEAT_C: integer(20, 50, 32),
  WEATHER_ADVISORY_WIND_KMH: integer(10, 100, 35),
};

const weatherEnv = z.object(weatherEnvFields);

export function weatherConfig(env: z.infer<typeof weatherEnv>) {
  return {
    enabled: env.WEATHER_ENABLED,
    provider: env.WEATHER_PROVIDER,
    requestTimeoutMs: env.WEATHER_REQUEST_TIMEOUT_MS,
    cacheTtlMs: env.WEATHER_CACHE_TTL_SECONDS * 1000,
    bmkgCacheTtlMs: env.WEATHER_BMKG_CACHE_TTL_SECONDS * 1000,
    staleMaxAgeMs: env.WEATHER_STALE_MAX_AGE_SECONDS * 1000,
    cacheMaxEntries: env.WEATHER_CACHE_MAX_ENTRIES,
    maxRequestsPerMinute: env.WEATHER_MAX_REQUESTS_PER_MINUTE,
    forecastDays: env.WEATHER_FORECAST_DAYS,
    country: env.WEATHER_LOCATION_SEARCH_COUNTRY,
    searchLimit: env.WEATHER_LOCATION_SEARCH_LIMIT,
    advisoriesEnabled: env.WEATHER_ADVISORIES_ENABLED,
    advisoryThresholds: {
      rainProbabilityPercent: env.WEATHER_ADVISORY_RAIN_PERCENT,
      heatTemperatureC: env.WEATHER_ADVISORY_HEAT_C,
      highWindKmh: env.WEATHER_ADVISORY_WIND_KMH,
    },
  };
}

export type WeatherConfig = ReturnType<typeof weatherConfig>;
export const defaultWeatherConfig = weatherConfig(weatherEnv.parse({}));
