import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MemberApiError } from '../../api/memberApi.ts';
import type { MemberWeatherResult, WeatherLocationInput, WeatherSettings, WeatherSnapshot } from './types.ts';
import { forecastIntervalMs } from './weatherPresentation.ts';
import { getWeather, getWeatherSettings, removeWeatherLocation, saveWeatherLocation, updateWeatherSettings } from './weatherApi.ts';
import './weather.css';

const refreshInterval = 15 * 60 * 1000;
const locationFocusInterval = 60 * 1000;
const idle = async () => {};
type SavedWeather = Extract<MemberWeatherResult, { status: 'ready' | 'stale' }>;
type WeatherPreferenceChanges = Parameters<typeof updateWeatherSettings>[0];

interface WeatherState {
  result?: MemberWeatherResult;
  snapshot?: WeatherSnapshot;
  location?: WeatherSettings['location'];
  skyMode: WeatherSettings['skyMode'];
  enabled?: boolean;
  onboardingDismissed: boolean;
  loading: boolean;
  offline: boolean;
  retryAt: number;
  refresh: (manual?: boolean) => Promise<void>;
  saveLocation: (input: WeatherLocationInput) => Promise<void>;
  removeLocation: () => Promise<void>;
  changeSettings: (input: WeatherPreferenceChanges) => Promise<void>;
}

const WeatherContext = createContext<WeatherState>({
  skyMode: 'device', loading: false, offline: false, onboardingDismissed: false, retryAt: 0,
  refresh: idle, saveLocation: idle, removeLocation: idle, changeSettings: idle,
});

function weatherState(result: MemberWeatherResult | undefined, offline: boolean, last: SavedWeather | undefined, now: number) {
  const available = result?.status === 'ready' || result?.status === 'stale' ? result : last;
  if (!available || result?.status === 'location-required' || result?.status === 'disabled') return result;
  if (!(Date.parse(available.weather.staleUntil) > now)) return { status: 'unavailable' } as const;
  if (offline || result?.status !== 'ready' || !(Date.parse(available.weather.expiresAt) > now)) {
    return { status: 'stale', weather: { ...available.weather, freshness: 'stale' }, advisories: [] } as const satisfies MemberWeatherResult;
  }
  if (result.weather.provider === 'bmkg') {
    const record = result.weather.hourly.filter(item => Date.parse(item.validAt) <= now).at(-1);
    const current = record && now < Date.parse(record.validAt) + forecastIntervalMs('bmkg')
      ? { ...record, isDay: null, apparentTemperatureC: null, precipitationIntervalMinutes: null } : null;
    return { ...result, weather: { ...result.weather, current, validAt: current?.validAt ?? null } };
  }
  return result;
}

function locationChanged(next: WeatherSettings, previous?: WeatherSettings) {
  return next.location?.confirmedAt !== previous?.location?.confirmedAt ||
    next.location?.label !== previous?.location?.label || next.location?.timezone !== previous?.location?.timezone ||
    next.location?.source !== previous?.location?.source;
}

export function WeatherProvider({ memberId, children }: { memberId: string; children: ReactNode }) {
  const [settings, setSettings] = useState<WeatherSettings>();
  const [result, setResult] = useState<MemberWeatherResult>();
  const [last, setLast] = useState<SavedWeather>();
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const saved = useRef<WeatherSettings | undefined>(undefined);
  const request = useRef<Promise<void> | undefined>(undefined);
  const epoch = useRef(0);
  const nextAutomaticRefresh = useRef(0);
  const nextManualRefresh = useRef(0);
  const nextSettingsCheck = useRef(0);
  const locationChanges = useRef<BroadcastChannel | undefined>(undefined);

  const refresh = useCallback((manual = false): Promise<void> => {
    if (!navigator.onLine) {
      setOffline(true);
      return Promise.resolve();
    }
    if (request.current) return request.current;
    const now = Date.now();
    if (manual ? now < nextManualRefresh.current : now < nextAutomaticRefresh.current && now < nextSettingsCheck.current) {
      return Promise.resolve();
    }
    const version = epoch.current;
    const isCurrent = () => version === epoch.current;
    setLoading(true);
    const run = async () => {
      try {
        if (!isCurrent()) return;
        const previous = saved.current;
        const loaded = !previous || manual || now >= nextSettingsCheck.current ? await getWeatherSettings() : previous;
        if (!isCurrent()) return;
        if (loaded !== previous) nextSettingsCheck.current = Date.now() + refreshInterval;
        const changed = locationChanged(loaded, previous);
        saved.current = loaded;
        setSettings(loaded);
        if (!loaded.enabled || !loaded.location) {
          setResult({ status: loaded.enabled ? 'location-required' : 'disabled' });
          setLast(undefined);
          nextAutomaticRefresh.current = Number.POSITIVE_INFINITY;
          return;
        }
        if (changed) {
          setLast(undefined);
          setResult(undefined);
        }
        if (!changed && !manual && now < nextAutomaticRefresh.current) return;
        const forecast = await getWeather(manual);
        if (!isCurrent()) return;
        setResult(forecast);
        if (forecast.status === 'ready' || forecast.status === 'stale') setLast(forecast);
        if (forecast.status === 'location-required' || forecast.status === 'disabled') {
          saved.current = undefined;
          setSettings({ ...loaded, location: null, enabled: forecast.status !== 'disabled' });
          setLast(undefined);
          nextSettingsCheck.current = Date.now() + locationFocusInterval;
        }
        const retry = 'retryAfterSeconds' in forecast ? forecast.retryAfterSeconds : undefined;
        nextManualRefresh.current = retry ? Date.now() + retry * 1000 : 0;
        setRetryAt(nextManualRefresh.current);
        nextAutomaticRefresh.current = forecast.status === 'ready'
          ? Math.max(Date.now() + 30_000, Date.parse(forecast.weather.expiresAt))
          : Math.max(Date.now() + refreshInterval, nextManualRefresh.current);
      } catch (error) {
        if (!isCurrent()) return;
        if (error instanceof Error && error.name === 'AbortError') return;
        setResult({ status: 'unavailable' });
        const retry = error instanceof MemberApiError ? error.retryAfterSeconds ?? (error.status === 429 ? 60 : 0) : 0;
        nextManualRefresh.current = retry ? Date.now() + retry * 1000 : 0;
        setRetryAt(nextManualRefresh.current);
        nextAutomaticRefresh.current = Date.now() + refreshInterval;
        nextSettingsCheck.current = Date.now() + refreshInterval;
      } finally {
        if (isCurrent()) {
          request.current = undefined;
          setClock(Date.now());
          setLoading(false);
        }
      }
    };
    const pending = Promise.resolve().then(run);
    request.current = pending;
    return pending;
  }, []);

  useEffect(() => {
    const check = () => {
      setClock(Date.now());
      if (document.visibilityState !== 'hidden') void refresh();
    };
    const checkOnFocus = () => {
      const lastCheck = nextSettingsCheck.current - refreshInterval;
      if (Date.now() - lastCheck >= locationFocusInterval) nextSettingsCheck.current = 0;
      check();
    };
    const connectionChanged = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) {
        nextSettingsCheck.current = 0;
        nextAutomaticRefresh.current = 0;
      }
      check();
    };
    if (typeof BroadcastChannel !== 'undefined') {
      locationChanges.current = new BroadcastChannel(`dewi-sri-weather:${memberId}`);
      locationChanges.current.onmessage = ({ data }) => {
        if (data !== 'location' && data !== 'preferences') return;
        nextSettingsCheck.current = 0;
        if (data === 'location') {
          epoch.current++;
          request.current = undefined;
          saved.current = undefined;
          nextAutomaticRefresh.current = 0;
          setLoading(false);
          setSettings(undefined);
          setLast(undefined);
          setResult(undefined);
        }
        if (document.visibilityState !== 'hidden') {
          void Promise.resolve(request.current).then(() => {
            if (!locationChanges.current) return;
            nextSettingsCheck.current = 0;
            void refresh();
          });
        }
      };
    }
    check();
    const interval = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', checkOnFocus);
    window.addEventListener('focus', checkOnFocus);
    window.addEventListener('online', connectionChanged);
    window.addEventListener('offline', connectionChanged);
    return () => {
      epoch.current++;
      request.current = undefined;
      locationChanges.current?.close();
      locationChanges.current = undefined;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', checkOnFocus);
      window.removeEventListener('focus', checkOnFocus);
      window.removeEventListener('online', connectionChanged);
      window.removeEventListener('offline', connectionChanged);
    };
  }, [memberId, refresh]);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  const setLocation = useCallback(async (operation: Promise<WeatherSettings>) => {
    const version = epoch.current;
    const next = await operation;
    if (version !== epoch.current) return;
    epoch.current++;
    request.current = undefined;
    saved.current = next;
    nextAutomaticRefresh.current = 0;
    nextManualRefresh.current = 0;
    nextSettingsCheck.current = Date.now() + refreshInterval;
    setRetryAt(0);
    setSettings(next);
    setLast(undefined);
    setResult(next.location ? undefined : { status: next.enabled ? 'location-required' : 'disabled' });
    setLoading(false);
    locationChanges.current?.postMessage('location');
    void refresh();
  }, [refresh]);

  const saveLocation = useCallback((input: WeatherLocationInput) => setLocation(saveWeatherLocation(input)), [setLocation]);
  const removeLocation = useCallback(() => setLocation(removeWeatherLocation()), [setLocation]);
  const changeSettings = useCallback(async (input: WeatherPreferenceChanges) => {
    const version = epoch.current;
    const next = await updateWeatherSettings(input);
    if (version !== epoch.current) return;
    const checking = !!request.current;
    const changed = locationChanged(next, saved.current);
    if (checking) {
      epoch.current++;
      request.current = undefined;
      nextSettingsCheck.current = 0;
      setLoading(false);
    }
    saved.current = next;
    setSettings(next);
    if (changed) {
      nextAutomaticRefresh.current = 0;
      setLast(undefined);
      setResult(undefined);
    }
    locationChanges.current?.postMessage('preferences');
    if (checking || changed) void refresh();
  }, [refresh]);

  const visibleResult = useMemo(() => weatherState(result, offline, last, clock), [result, offline, last, clock]);
  const value = useMemo<WeatherState>(() => ({
    result: visibleResult, snapshot: visibleResult && 'weather' in visibleResult ? visibleResult.weather : undefined,
    location: settings?.location, skyMode: settings?.skyMode ?? 'device', enabled: settings?.enabled,
    onboardingDismissed: settings?.onboardingDismissed ?? false,
    offline, retryAt: retryAt > clock ? retryAt : 0, loading, refresh, saveLocation, removeLocation, changeSettings,
  }), [visibleResult, settings, offline, retryAt, clock, loading, refresh, saveLocation, removeLocation, changeSettings]);

  return <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>;
}

export function useWeather() {
  return useContext(WeatherContext);
}
