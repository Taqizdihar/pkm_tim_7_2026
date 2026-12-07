import { MemberApiError, memberApi } from '../../api/memberApi.ts';
import type { LocationResult, MemberWeatherResult, WeatherLocationInput, WeatherSettings } from './types.ts';

const weatherPath = '/member/weather';
const locationPath = `${weatherPath}/location`;

export function getWeatherSettings() {
  return memberApi<WeatherSettings>(locationPath);
}

export function getWeather(manual: boolean) {
  return memberApi<MemberWeatherResult>(manual ? `${weatherPath}/refresh` : weatherPath, manual ? 'POST' : 'GET');
}

export async function searchWeatherLocation(query: string, signal: AbortSignal, parentId?: string) {
  const data = await memberApi<{ results: LocationResult[] }>(`${locationPath}/search`, 'POST', { query, parentId }, signal);
  if (!Array.isArray(data?.results) || data.results.some(item => !item ||
    typeof item.locationId !== 'string' || !item.locationId.trim() || typeof item.label !== 'string' || !item.label.trim() ||
    typeof item.name !== 'string' || !item.name.trim() || typeof item.administrativeArea !== 'string' ||
    (item.level !== undefined && !['village', 'district', 'regency'].includes(item.level)))) {
    throw new MemberApiError(502, 'WEATHER_LOCATION_INVALID', 'Hasil pencarian belum dapat digunakan. Coba cari lagi.');
  }
  return data;
}

export function saveWeatherLocation(input: WeatherLocationInput) {
  return memberApi<WeatherSettings>(locationPath, 'PUT', input);
}

export function removeWeatherLocation() {
  return memberApi<WeatherSettings>(locationPath, 'DELETE');
}

export function updateWeatherSettings(input: Partial<Pick<WeatherSettings, 'onboardingDismissed' | 'skyMode'>>) {
  return memberApi<WeatherSettings>(locationPath, 'PATCH', input);
}
