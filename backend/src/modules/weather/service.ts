import type { Pool } from 'mysql2/promise';
import { HttpError } from '../../utils/http.js';
import { rows, typeMap } from '../member/shared.js';
import { buildWeatherAdvisories } from './advisories.js';
import { createAdministrativeResolver, type ResolveAdm4 } from './administrative-location.js';
import { createAdministrativeSearch, type AdministrativeSearch } from './administrative-search.js';
import { bmkgCurrent, bmkgIntervalMs, createBmkg } from './bmkg.js';
import { BoundedCache } from './cache.js';
import { defaultWeatherConfig, type WeatherConfig } from './config.js';
import { readWeatherPreferences, roundWeatherCoordinates } from './location-repository.js';
import { createOpenMeteo } from './open-meteo.js';
import { isAdm4, isAdministrativeVillageId, WeatherProviderError, type BmkgProvider, type ProviderLocation, type WeatherProvider } from './provider.js';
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
    const category = categoryTypes[types[id]??''];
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
  provider: WeatherProvider = createOpenMeteo(config.requestTimeoutMs), clock = () => new Date(),
  bmkg: BmkgProvider = createBmkg(config.requestTimeoutMs), resolve: ResolveAdm4 = createAdministrativeResolver(config.requestTimeoutMs),
  directory: AdministrativeSearch = createAdministrativeSearch(config.requestTimeoutMs)) {
  const cache = new BoundedCache<ForecastEntry>(config.cacheMaxEntries);
  const localities = new BoundedCache<{ location: ProviderLocation; expiresAt: number }>(config.cacheMaxEntries);
  const directorySearches = new BoundedCache<{ results: WeatherLocationCandidate[]; expiresAt: number }>(config.cacheMaxEntries);
  const confirmedVillages = new BoundedCache<{ location: ProviderLocation & {adm4: string}; expiresAt: number }>(config.cacheMaxEntries);
  const inFlight = new Map<string, Promise<ForecastEntry>>();
  const administrative = new BoundedCache<{ code?: string; expiresAt: number }>(config.cacheMaxEntries);
  const resolving = new Map<string, Promise<string | undefined>>();
  const missingCodes = new BoundedCache<number>(config.cacheMaxEntries);
  const endpoints: Record<'forecast' | 'geocoding' | 'bmkg' | 'administrative' | 'directory', ProviderEndpointState> = {
    forecast: { status: 'configured', blockedUntil: 0 },
    geocoding: { status: 'configured', blockedUntil: 0 },
    bmkg: { status: 'configured', blockedUntil: 0 },
    administrative: { status: 'configured', blockedUntil: 0 },
    directory: { status: 'configured', blockedUntil: 0 },
  };
  let rateLimitedUntil = 0;
  const minuteBudget = rollingBudget(config.maxRequestsPerMinute, minute);
  const hourBudget = rollingBudget(hourlyUnitLimit, hour);
  const dayBudget = rollingBudget(dailyUnitLimit, day);
  const bmkgBudget = rollingBudget(45, minute);
  const administrativeBudget = rollingBudget(30, minute);
  const directoryBudget = rollingBudget(15, minute);
  const now = () => clock().getTime();
  const coordinateKey = ({ latitude, longitude }: Coordinates) => `${latitude.toFixed(2)}:${longitude.toFixed(2)}`;
  const openMeteoKey = (coordinates: Coordinates) => `open-meteo:${coordinateKey(coordinates)}:${config.forecastDays}`;
  const bmkgKey = (adm4: string) => `bmkg:${adm4}`;

  async function providerRequest<T>(endpoint: keyof typeof endpoints, units: number, request: () => Promise<T>): Promise<T> {
    const time = now();
    const state = endpoints[endpoint];
    const openMeteo = endpoint === 'forecast' || endpoint === 'geocoding';
    if (openMeteo && time < rateLimitedUntil) throw new WeatherProviderError(429, Math.ceil((rateLimitedUntil - time) / 1000));
    if (time < state.blockedUntil) throw new WeatherProviderError(state.blockStatus, Math.ceil((state.blockedUntil - time) / 1000));
    const budget = endpoint === 'bmkg' ? bmkgBudget : endpoint === 'administrative' ? administrativeBudget
      : endpoint === 'directory' ? directoryBudget : minuteBudget;
    const retryAfter = Math.max(budget.retryAfter(time, 1), openMeteo ? hourBudget.retryAfter(time, units) : 0,
      openMeteo ? dayBudget.retryAfter(time, units) : 0);
    if (retryAfter) throw new WeatherProviderError(429, retryAfter);
    budget.consume(time, 1);
    if (openMeteo) {
      hourBudget.consume(time, units);
      dayBudget.consume(time, units);
    }
    try {
      const response = await request();
      if (now() >= Math.max(state.blockedUntil, openMeteo ? rateLimitedUntil : 0)) state.status = 'available';
      return response;
    } catch (error) {
      const failure = error instanceof WeatherProviderError ? error : new WeatherProviderError();
      if (endpoint === 'bmkg' && [400, 404].includes(failure.status ?? 0)) throw failure;
      state.status = 'degraded';
      const wait = failure.retryAfterSeconds ?? (failure.status === 429 ? 60 : 30);
      const until = now() + wait * 1000;
      if (openMeteo && failure.status === 429) {
        rateLimitedUntil = Math.max(rateLimitedUntil, until);
      } else if (until > state.blockedUntil) {
        state.blockedUntil = until;
        state.blockStatus = failure.status;
      }
      throw new WeatherProviderError(failure.status, wait);
    }
  }

  const administrativeKey = (location: WeatherLocation) => location.source === 'device' ? `device:${coordinateKey(location)}`
    : `manual:${location.latitude}:${location.longitude}:${location.label}`;
  function knownAdm4(location: WeatherLocation) {
    if (config.provider !== 'bmkg' || location.countryCode && location.countryCode !== 'ID') return;
    if (isAdm4(location.adm4)) return { code: location.adm4 };
    const match = administrative.get(administrativeKey(location));
    return match && match.expiresAt > now() ? match : undefined;
  }

  async function resolveAdm4(location: WeatherLocation): Promise<string | undefined> {
    if (config.provider !== 'bmkg' || location.countryCode && location.countryCode !== 'ID') return;
    const match = knownAdm4(location);
    if (match) return match.code;
    const key = administrativeKey(location);
    const pending = resolving.get(key);
    if (pending) return pending;
    const lookup = providerRequest('administrative', 0, () => resolve(location))
      .then(code => {
        const verified = isAdm4(code) ? code : undefined;
        administrative.set(key, { code: verified, expiresAt: now() + (verified ? 7 * day : hour) });
        return verified;
      }).catch(() => undefined).finally(() => resolving.delete(key));
    resolving.set(key, lookup);
    return lookup;
  }

  function getForecast(cacheKey: string, location: Coordinates, adm4?: string) {
    const pending = inFlight.get(cacheKey);
    if (pending) return pending;
    const loading = (adm4
      ? providerRequest('bmkg', 0, () => bmkg.forecast(adm4, now())).catch(error => {
        if (error instanceof WeatherProviderError && [400, 404].includes(error.status ?? 0)) missingCodes.set(adm4, now() + hour);
        throw error;
      })
      : providerRequest('forecast', forecastUnits, () => provider.forecast(roundWeatherCoordinates(location), config.forecastDays)))
      .then(forecast => {
        const entry = { forecast, fetchedAt: now(), refreshFailed: false };
        cache.set(cacheKey, entry);
        return entry;
      }).finally(() => inFlight.delete(cacheKey));
    inFlight.set(cacheKey, loading);
    return loading;
  }

  const ttl = (entry: ForecastEntry) => entry.forecast.provider === 'bmkg' ? config.bmkgCacheTtlMs : config.cacheTtlMs;
  const staleAge = (entry: ForecastEntry) => Math.max(ttl(entry), config.staleMaxAgeMs);
  function expiresAt(entry: ForecastEntry) {
    const ttlEnd = entry.fetchedAt + ttl(entry);
    const last = entry.forecast.provider === 'bmkg' ? entry.forecast.hourly.at(-1) : undefined;
    return last ? Math.min(ttlEnd, Date.parse(last.validAt) + bmkgIntervalMs) : ttlEnd;
  }
  const fresh = (entry: ForecastEntry | undefined, time: number): entry is ForecastEntry =>
    !!entry && !entry.refreshFailed && time < expiresAt(entry);
  const currentFor = (forecast: WeatherForecast, time: number) =>
    forecast.provider === 'bmkg' ? bmkgCurrent(forecast.hourly, time) : forecast.current;

  function snapshot(entry: ForecastEntry, location: WeatherLocation, freshness: WeatherSnapshot['freshness']): WeatherSnapshot {
    const { forecast, fetchedAt } = entry;
    const { timezone, ...data } = forecast;
    const current = currentFor(forecast, freshness === 'fresh' ? now() : fetchedAt);
    return {
      ...data, location: { label: location.label, timezone },
      current, fetchedAt: new Date(fetchedAt).toISOString(), validAt: current?.validAt ?? null,
      expiresAt: new Date(expiresAt(entry)).toISOString(),
      staleUntil: new Date(fetchedAt + staleAge(entry)).toISOString(), freshness,
    };
  }

  async function forecastFor(location: WeatherLocation, refresh: boolean) {
    const adm4 = await resolveAdm4(location);
    const choices = [...(adm4 ? [{ key: bmkgKey(adm4), adm4 }] : []), { key: openMeteoKey(location), adm4: undefined }];
    let stale: ForecastEntry | undefined;
    const waits: number[] = [];
    for (const choice of choices) {
      const entry = cache.get(choice.key);
      const time = now();
      if (fresh(entry, time) && (choice.adm4 || !refresh || time < entry.fetchedAt + minute)) {
        return { status: 'ready' as const, weather: snapshot(entry, location, 'fresh') };
      }
      if (!choice.adm4 || (missingCodes.get(choice.adm4) ?? 0) <= time) {
        try {
          const loaded = await getForecast(choice.key, location, choice.adm4);
          return { status: 'ready' as const, weather: snapshot(loaded, location, 'fresh') };
        } catch (error) {
          if (error instanceof WeatherProviderError && error.retryAfterSeconds) waits.push(error.retryAfterSeconds);
        }
      }
      const candidate = cache.get(choice.key) ?? entry;
      if (candidate) {
        candidate.refreshFailed = true;
        if (now() <= candidate.fetchedAt + staleAge(candidate) && (!stale || candidate.fetchedAt > stale.fetchedAt)) stale = candidate;
      }
    }
    const retryAfterSeconds = waits.length ? Math.min(...waits) : undefined;
    return stale && now() <= stale.fetchedAt + staleAge(stale)
      ? { status: 'stale' as const, weather: snapshot(stale, location, 'stale'), advisories: [] as [], retryAfterSeconds }
      : { status: 'unavailable' as const, retryAfterSeconds };
  }

  const requireEnabled = () => {
    if (!config.enabled) throw new HttpError(503, 'Layanan cuaca sedang dinonaktifkan.', 'WEATHER_DISABLED');
  };

  const officialSearch = config.country === 'ID' && config.provider === 'bmkg';
  const unverified = () => new HttpError(409, 'Lokasi belum dapat dikonfirmasi. Cari dan pilih lokasi lagi.', 'WEATHER_LOCATION_UNVERIFIED');

  async function searchDirectory(query: string, parentId?: string) {
    const key = `${parentId ?? ''}:${query.toUpperCase()}`;
    const saved = directorySearches.get(key);
    if (saved && saved.expiresAt > now()) return saved.results;
    const results = await providerRequest('directory', 0, () => directory.search(query, parentId ? 50 : config.searchLimit, parentId));
    directorySearches.set(key, { results, expiresAt: now() + (results.length ? searchResultAge : minute) });
    return results;
  }

  return {
    enabled: config.enabled,
    rateLimit: config.maxRequestsPerMinute,
    health: () => {
      if (!config.enabled) return { status: 'disabled' as const };
      const statuses = [endpoints.forecast.status, endpoints.geocoding.status];
      if (config.provider === 'bmkg') statuses.push(endpoints.bmkg.status, endpoints.administrative.status, endpoints.directory.status);
      const status = statuses.includes('degraded') ? 'degraded' : statuses.includes('available') ? 'available' : 'configured';
      return { provider: config.provider, status };
    },
    async search(query: string, parentId?: string): Promise<WeatherLocationCandidate[]> {
      requireEnabled();
      if (parentId || officialSearch) {
        if (!officialSearch) return [];
        try {
          const found = await searchDirectory(query, parentId);
          if (found.length || parentId) return found;
        } catch (error) {
          if (parentId) throw new WeatherRequestError(error);
        }
      }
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
      if (isAdministrativeVillageId(locationId)) {
        if (!officialSearch) throw unverified();
        const cached = confirmedVillages.get(locationId);
        let village = cached && cached.expiresAt > now() ? cached.location : undefined;
        if (!village) {
          try { village = await providerRequest('directory', 0, () => directory.confirmVillage(locationId)); }
          catch (error) { throw new WeatherRequestError(error); }
          if (!village) throw unverified();
          confirmedVillages.set(locationId, { location: village, expiresAt: now() + searchResultAge });
        }
        return {
          ...roundWeatherCoordinates(village), source: 'manual', version: 1,
          label: village.label, timezone: village.timezone, countryCode: village.countryCode,
          adm4: village.adm4, confirmedAt: clock().toISOString(),
        };
      }
      const result = localities.get(locationId);
      let location = result && now() < result.expiresAt ? result.location : undefined;
      if (!location) {
        try {
          location = await providerRequest('geocoding', 1, () => provider.findLocation(locationId, config.country)) ?? undefined;
        } catch (error) { throw new WeatherRequestError(error); }
      }
      if (!location) throw unverified();
      const confirmed: WeatherLocation = {
        latitude: location.latitude, longitude: location.longitude, source: 'manual', version: 1,
        label: location.label, timezone: location.timezone, countryCode: location.countryCode, confirmedAt: clock().toISOString(),
      };
      const adm4 = await resolveAdm4(confirmed);
      const rounded = { ...confirmed, ...roundWeatherCoordinates(location) };
      if (!adm4 && config.provider === 'bmkg') {
        const match = administrative.get(administrativeKey(confirmed));
        if (match) administrative.set(administrativeKey(rounded), match);
      }
      return adm4 ? { ...rounded, adm4 } : rounded;
    },
    async deviceLocation(input: Coordinates, label?: string): Promise<WeatherLocation> {
      requireEnabled();
      const location: WeatherLocation = {
        ...roundWeatherCoordinates(input), source: 'device', version: 1, label: label || 'Area lokasi perangkat',
        timezone: 'UTC', countryCode: null, confirmedAt: clock().toISOString(),
      };
      const adm4 = await resolveAdm4(location);
      if (adm4) location.adm4 = adm4;
      const result = await forecastFor(location, false);
      if (result.status === 'ready' || result.status === 'stale') location.timezone = result.weather.location.timezone;
      return location;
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
      const adm4 = knownAdm4(location)?.code;
      const primary = adm4 ? cache.get(bmkgKey(adm4)) : undefined;
      const entry = fresh(primary, time) ? primary : cache.get(openMeteoKey(location));
      if (!fresh(entry, time)) return null;
      const forecast = entry.forecast;
      const record = currentFor(forecast, time);
      const validAt = record?.validAt;
      const current = validAt && (forecast.provider === 'bmkg' || Math.abs(time - Date.parse(validAt)) <= 90 * minute) ? record : null;
      const upcoming = forecast.hourly.flatMap(hour => {
        const validAt = Date.parse(hour.validAt);
        return validAt > time && validAt <= time + 6 * 60 * minute && hour.precipitationProbabilityPercent !== null
          ? [hour.precipitationProbabilityPercent] : [];
      });
      if ((!current || current.temperatureC === null && current.humidityPercent === null && current.condition === 'unknown') && !upcoming.length) return null;
      return {
        source: forecast.provider, dataKind: forecast.provider === 'bmkg' ? 'forecast' : 'model-estimate-and-forecast',
        validAt: current?.validAt ?? null,
        temperatureC: current?.temperatureC ?? null, humidityPercent: current?.humidityPercent ?? null,
        rainProbabilityNextHours: upcoming.length ? Math.max(...upcoming) : null,
        condition: current?.condition ?? 'unknown',
      };
    },
  };
}

export type WeatherService = ReturnType<typeof createWeatherService>;
