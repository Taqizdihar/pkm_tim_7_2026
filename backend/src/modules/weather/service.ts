import type { Pool } from 'mysql2/promise';
import { HttpError } from '../../utils/http.js';
import { rows, typeMap } from '../member/shared.js';
import { buildWeatherAdvisories } from './advisories.js';
import { BoundedCache } from './cache.js';
import { defaultWeatherConfig, type WeatherConfig } from './config.js';
import { readWeatherPreferences, roundWeatherCoordinates } from './location-repository.js';
import { createOpenMeteo } from './open-meteo.js';
import { WeatherProviderError, type ProviderLocation, type WeatherProvider } from './provider.js';
import type { ConsultationWeatherContext, Coordinates, MemberWeatherResult, OwnedWeatherCategory, WeatherForecast,
  WeatherLocation, WeatherLocationCandidate, WeatherSnapshot } from './types.js';

const minute = 60000;
const hour = 60 * minute;
const day = 86400000;
const forecastUnits = 3;
const hourlyUnitLimit = 4500;
const dailyUnitLimit = 9000;
const searchResultAge = 10 * minute;

function rollingBudget(limit: number, duration: number) {
  let requests: { expiresAt: number; units: number }[] = [];
  let start = 0;
  let used = 0;
  return {
    retryAfter(time: number, units: number) {
      while (start < requests.length && requests[start].expiresAt <= time) {
        used -= requests[start].units;
        start++;
      }
      if (start > 128 && start * 2 >= requests.length) {
        requests = requests.slice(start);
        start = 0;
      }
      let needed = used + units - limit;
      if (needed <= 0) return 0;
      for (let i = start; i < requests.length; i++) {
        needed -= requests[i].units;
        if (needed <= 0) return Math.ceil((requests[i].expiresAt - time) / 1000);
      }
      return Math.ceil(duration / 1000);
    },
    consume(time: number, units: number) {
      used += units;
      requests.push({ expiresAt: time + duration, units });
    },
  };
}

interface ForecastEntry {
  forecast: WeatherForecast;
  fetchedAt: number;
  refreshFailed: boolean;
}

interface ProviderEndpointState {
  status: 'configured' | 'available' | 'degraded';
  blockedUntil: number;
  blockStatus?: number;
}

const categoryTypes: Readonly<Partial<Record<string, OwnedWeatherCategory>>> = { tunas: 'plant', koki: 'fish', kuning: 'poultry' };
async function ownedContext(pool: Pool, user: string) {
  const active = await rows(pool, `SELECT DISTINCT s.category_id FROM user_cultivations c JOIN species s ON s.id=c.species_id
    WHERE c.user_id=? AND c.status='active'`, [user]);
  if (!active.length) return { categories: [], hydroponic: false };
  const types = await typeMap(pool);
  const categories = new Set<OwnedWeatherCategory>();
  const plantCategoryIds: string[] = [];
  for (const row of active) {
    const id = String(row.category_id);
    const category = categoryTypes[types[id]];
    if (category) categories.add(category);
    if (category === 'plant') plantCategoryIds.push(id);
  }
  let hydroponic = false;
  if (plantCategoryIds.length) {
    try {
      const [context] = await rows(pool, `SELECT COUNT(*) AS plant_count,
        SUM(JSON_UNQUOTE(JSON_EXTRACT(p.context_json,'$.cultivationMethod'))='hydroponic') AS hydroponic_count
        FROM user_cultivations c JOIN species s ON s.id=c.species_id
        LEFT JOIN cultivation_care_plans p ON p.user_cultivation_id=c.id
        WHERE c.user_id=? AND c.status='active' AND s.category_id IN (?)`, [user, plantCategoryIds]);
      hydroponic = Number(context?.plant_count) > 0 && Number(context.plant_count) === Number(context.hydroponic_count);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code !== 'ER_NO_SUCH_TABLE' && code !== 'ER_BAD_FIELD_ERROR') throw error;
    }
  }
  return { categories: [...categories], hydroponic };
}

export class WeatherRequestError extends HttpError {
  constructor(error: unknown) {
    const limited = error instanceof WeatherProviderError && error.status === 429;
    super(limited ? 429 : 503, limited ? 'Terlalu banyak permintaan cuaca. Coba lagi beberapa saat.'
      : 'Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.', limited ? 'WEATHER_RATE_LIMIT' : 'WEATHER_UNAVAILABLE');
    this.retryAfterSeconds = error instanceof WeatherProviderError ? error.retryAfterSeconds : undefined;
  }

  readonly retryAfterSeconds?: number;
}

export function createWeatherService(config: WeatherConfig = defaultWeatherConfig,
  provider: WeatherProvider = createOpenMeteo(config.requestTimeoutMs), clock = () => new Date()) {
  const cache = new BoundedCache<ForecastEntry>(config.cacheMaxEntries);
  const localities = new BoundedCache<{ location: ProviderLocation; expiresAt: number }>(config.cacheMaxEntries);
  const inFlight = new Map<string, Promise<ForecastEntry>>();
  const endpoints: Record<'forecast' | 'geocoding', ProviderEndpointState> = {
    forecast: { status: 'configured', blockedUntil: 0 },
    geocoding: { status: 'configured', blockedUntil: 0 },
  };
  let rateLimitedUntil = 0;
  const minuteBudget = rollingBudget(config.maxRequestsPerMinute, minute);
  const hourBudget = rollingBudget(hourlyUnitLimit, hour);
  const dayBudget = rollingBudget(dailyUnitLimit, day);
  const now = () => clock().getTime();
  const key = ({ latitude, longitude }: Coordinates) => `${provider.id}:${latitude.toFixed(2)}:${longitude.toFixed(2)}:${config.forecastDays}`;

  async function providerRequest<T>(endpoint: keyof typeof endpoints, units: number, request: () => Promise<T>): Promise<T> {
    const time = now();
    const state = endpoints[endpoint];
    if (time < rateLimitedUntil) throw new WeatherProviderError(429, Math.ceil((rateLimitedUntil - time) / 1000));
    if (time < state.blockedUntil) throw new WeatherProviderError(state.blockStatus, Math.ceil((state.blockedUntil - time) / 1000));
    const retryAfter = Math.max(minuteBudget.retryAfter(time, 1), hourBudget.retryAfter(time, units), dayBudget.retryAfter(time, units));
    if (retryAfter) throw new WeatherProviderError(429, retryAfter);
    minuteBudget.consume(time, 1);
    hourBudget.consume(time, units);
    dayBudget.consume(time, units);
    try {
      const response = await request();
      if (now() >= Math.max(state.blockedUntil, rateLimitedUntil)) state.status = 'available';
      return response;
    } catch (error) {
      const failure = error instanceof WeatherProviderError ? error : new WeatherProviderError();
      state.status = 'degraded';
      const wait = failure.retryAfterSeconds ?? (failure.status === 429 ? 60 : 30);
      const until = now() + wait * 1000;
      if (failure.status === 429) {
        rateLimitedUntil = Math.max(rateLimitedUntil, until);
      } else if (until > state.blockedUntil) {
        state.blockedUntil = until;
        state.blockStatus = failure.status;
      }
      throw new WeatherProviderError(failure.status, wait);
    }
  }

  function getForecast(coordinates: Coordinates) {
    const cacheKey = key(coordinates);
    const pending = inFlight.get(cacheKey);
    if (pending) return pending;
    const loading = providerRequest('forecast', forecastUnits, () => provider.forecast(roundWeatherCoordinates(coordinates), config.forecastDays))
      .then(forecast => {
        const entry = { forecast, fetchedAt: now(), refreshFailed: false };
        cache.set(cacheKey, entry);
        return entry;
      }).finally(() => inFlight.delete(cacheKey));
    inFlight.set(cacheKey, loading);
    return loading;
  }

  const fresh = (entry: ForecastEntry | undefined, time: number): entry is ForecastEntry =>
    !!entry && !entry.refreshFailed && time < entry.fetchedAt + config.cacheTtlMs;
  function snapshot(entry: ForecastEntry, location: WeatherLocation, freshness: WeatherSnapshot['freshness']): WeatherSnapshot {
    const { forecast, fetchedAt } = entry;
    const { timezone, ...data } = forecast;
    return {
      ...data, location: { label: location.label, timezone },
      fetchedAt: new Date(fetchedAt).toISOString(), validAt: forecast.current?.validAt ?? null,
      expiresAt: new Date(fetchedAt + config.cacheTtlMs).toISOString(),
      staleUntil: new Date(fetchedAt + config.staleMaxAgeMs).toISOString(), freshness,
    };
  }

  async function forecastFor(location: WeatherLocation, refresh: boolean) {
    const cached = cache.get(key(location));
    const time = now();
    if (fresh(cached, time) && (!refresh || time < cached.fetchedAt + minute)) {
      return { status: 'ready' as const, weather: snapshot(cached, location, 'fresh') };
    }
    try {
      return { status: 'ready' as const, weather: snapshot(await getForecast(location), location, 'fresh') };
    } catch (error) {
      const fallback = cache.get(key(location)) ?? cached;
      const retryAfterSeconds = error instanceof WeatherProviderError ? error.retryAfterSeconds : undefined;
      if (fallback && now() <= fallback.fetchedAt + config.staleMaxAgeMs) {
        fallback.refreshFailed = true;
        return { status: 'stale' as const, weather: snapshot(fallback, location, 'stale'), advisories: [] as [], retryAfterSeconds };
      }
      return { status: 'unavailable' as const, retryAfterSeconds };
    }
  }

  const requireEnabled = () => {
    if (!config.enabled) throw new HttpError(503, 'Layanan cuaca sedang dinonaktifkan.', 'WEATHER_DISABLED');
  };

  return {
    enabled: config.enabled,
    rateLimit: config.maxRequestsPerMinute,
    health: () => {
      if (!config.enabled) return { status: 'disabled' as const };
      const statuses = [endpoints.forecast.status, endpoints.geocoding.status];
      const status = statuses.includes('degraded') ? 'degraded' : statuses.includes('available') ? 'available' : 'configured';
      return { provider: provider.id, status };
    },
    async search(query: string): Promise<WeatherLocationCandidate[]> {
      requireEnabled();
      try {
        const results = await providerRequest('geocoding', 1, () => provider.search(query, config.country, config.searchLimit));
        const expiresAt = now() + searchResultAge;
        return results.map(location => {
          const { latitude: _latitude, longitude: _longitude, ...summary } = location;
          localities.set(location.locationId, { location, expiresAt });
          return summary;
        });
      } catch (error) { throw new WeatherRequestError(error); }
    },
    async manualLocation(locationId: string): Promise<WeatherLocation> {
      requireEnabled();
      const result = localities.get(locationId);
      let location = result && now() < result.expiresAt ? result.location : undefined;
      if (!location) {
        try {
          location = await providerRequest('geocoding', 1, () => provider.findLocation(locationId, config.country)) ?? undefined;
        } catch (error) { throw new WeatherRequestError(error); }
      }
      if (!location) throw new HttpError(409, 'Lokasi belum dapat dikonfirmasi. Cari dan pilih lokasi lagi.', 'WEATHER_LOCATION_UNVERIFIED');
      return {
        ...roundWeatherCoordinates(location), source: 'manual', version: 1,
        label: location.label, timezone: location.timezone, countryCode: location.countryCode, confirmedAt: clock().toISOString(),
      };
    },
    async deviceLocation(input: Coordinates, label?: string): Promise<WeatherLocation> {
      requireEnabled();
      const coordinates = roundWeatherCoordinates(input);
      const cached = cache.get(key(coordinates));
      try {
        const entry = fresh(cached, now()) ? cached : await getForecast(coordinates);
        return {
          ...coordinates, source: 'device', version: 1, label: label || 'Area lokasi perangkat',
          timezone: entry.forecast.timezone, countryCode: null, confirmedAt: clock().toISOString(),
        };
      } catch (error) { throw new WeatherRequestError(error); }
    },
    async get(pool: Pool, user: string, refresh = false): Promise<MemberWeatherResult> {
      if (!config.enabled) return { status: 'disabled' };
      const { location } = await readWeatherPreferences(pool, user);
      if (!location) return { status: 'location-required' };
      const result = await forecastFor(location, refresh);
      if (result.status !== 'ready') return result;
      const context = config.advisoriesEnabled ? await ownedContext(pool, user).catch(() => null) : null;
      const advisories = context ? buildWeatherAdvisories(result.weather, context.categories, clock(), config.advisoryThresholds,
        context.hydroponic ? { plant: { cultivationMethod: 'hydroponic' } } : {}) : [];
      return { ...result, advisories };
    },
    async consultation(pool: Pool, user: string): Promise<ConsultationWeatherContext | null> {
      if (!config.enabled) return null;
      const { location } = await readWeatherPreferences(pool, user);
      if (!location) return null;
      const time = now();
      const entry = cache.get(key(location));
      if (!fresh(entry, time)) return null;
      const forecast = entry.forecast;
      const validAt = forecast.current?.validAt;
      const current = validAt && Math.abs(time - Date.parse(validAt)) <= 90 * minute ? forecast.current : null;
      const upcoming = forecast.hourly.flatMap(hour => {
        const validAt = Date.parse(hour.validAt);
        return validAt > time && validAt <= time + 6 * 60 * minute && hour.precipitationProbabilityPercent !== null
          ? [hour.precipitationProbabilityPercent] : [];
      });
      if ((!current || current.temperatureC === null && current.humidityPercent === null && current.condition === 'unknown') && !upcoming.length) return null;
      return {
        source: forecast.provider, dataKind: 'model-estimate-and-forecast', validAt: current?.validAt ?? null,
        temperatureC: current?.temperatureC ?? null, humidityPercent: current?.humidityPercent ?? null,
        rainProbabilityNextHours: upcoming.length ? Math.max(...upcoming) : null,
        condition: current?.condition ?? 'unknown',
      };
    },
  };
}

export type WeatherService = ReturnType<typeof createWeatherService>;
