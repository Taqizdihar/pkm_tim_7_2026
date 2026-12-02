import { memberApi } from '../../api/memberApi.ts';
import type { LocationResult, MemberWeatherResult, WeatherLocationInput, WeatherSettings } from './types.ts';

const weatherPath = '/member/weather';
const locationPath = `${weatherPath}/location`;

export function getWeatherSettings() {
  return memberApi<WeatherSettings>(locationPath);
}

export function getWeather(manual: boolean) {
  return memberApi<MemberWeatherResult>(manual ? `${weatherPath}/refresh` : weatherPath, manual ? 'POST' : 'GET');
}

export function searchWeatherLocation(query: string) {
  return memberApi<{ results: LocationResult[] }>(`${locationPath}/search`, 'POST', { query });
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
