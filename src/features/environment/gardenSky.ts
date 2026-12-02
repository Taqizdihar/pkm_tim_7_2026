import type { WeatherSnapshot } from '../weather/types.ts';
import { weatherLocalDate } from '../weather/weatherPresentation.ts';
import { validateTimeZone, type SkyPhase } from './deviceEnvironment.ts';

export type WeatherVisualState = 'clear' | 'partly-cloudy' | 'overcast' | 'drizzle' | 'rain' | 'thunderstorm' | 'fog' | 'unknown';

const hour = 3_600_000;
const minute = 60_000;

function weatherVisual(condition: string | undefined): WeatherVisualState {
  switch (condition) {
    case 'clear': case 'partly-cloudy': case 'overcast': case 'drizzle':
    case 'rain': case 'thunderstorm': case 'fog':
      return condition;
    case 'freezing-drizzle':
      return 'drizzle';
    case 'freezing-rain': case 'rain-showers':
      return 'rain';
    default:
      return 'unknown';
  }
}

function solarBoundaries(sunrise: number, sunset: number) {
  const dusk = Math.max(sunrise, sunset - .5 * hour);
  const midpoint = sunrise + (dusk - sunrise) / 2;
  return [sunrise, Math.min(sunrise + 3 * hour, midpoint), Math.max(sunset - 3 * hour, midpoint), dusk, sunset + .5 * hour];
}

export function resolveGardenSky(now: Date, fallback: SkyPhase, snapshot?: WeatherSnapshot) {
  const time = now.getTime();
  const expires = Date.parse(snapshot?.expiresAt ?? '');
  const timezone = validateTimeZone(snapshot?.location.timezone);
  if (!snapshot || snapshot.freshness !== 'fresh' || !timezone || !Number.isFinite(time) || !(expires > time)) {
    return { phase: fallback, weather: 'unknown' as const, refreshIn: Infinity };
  }

  const today = weatherLocalDate(now, timezone);
  const forecast = snapshot.daily.find(day => day.localDate === today);
  const sunrise = Date.parse(forecast?.sunriseAt ?? '');
  const sunset = Date.parse(forecast?.sunsetAt ?? '');
  const currentValidAt = Date.parse(snapshot.current?.validAt ?? '');
  const currentExpires = currentValidAt + 1.5 * hour;
  const weather = currentValidAt <= time + 15 * minute && currentExpires > time
    ? weatherVisual(snapshot.current?.condition) : 'unknown';
  const refreshAt = Math.min(expires, currentExpires > time ? currentExpires : Infinity);

  if (!(sunset > sunrise) || weatherLocalDate(new Date(sunrise), timezone) !== today || weatherLocalDate(new Date(sunset), timezone) !== today) {
    return { phase: fallback, weather, refreshIn: refreshAt - time };
  }

  const phases = ['night', 'morning', 'daytime', 'afternoon', 'sunset'] as const;
  const boundaries = solarBoundaries(sunrise, sunset);
  const next = boundaries.findIndex(boundary => boundary > time);
  const phase = next === -1 ? 'night' : phases[next];
  return { phase, weather, refreshIn: Math.min(refreshAt, boundaries[next] ?? Infinity) - time };
}
