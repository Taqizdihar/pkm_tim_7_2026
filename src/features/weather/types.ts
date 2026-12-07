export type WeatherCondition = 'clear' | 'partly-cloudy' | 'overcast' | 'fog' | 'drizzle'
  | 'freezing-drizzle' | 'rain' | 'freezing-rain' | 'snow' | 'rain-showers' | 'snow-showers'
  | 'thunderstorm' | 'unknown';

export type WeatherSkyMode = 'garden' | 'device';

export interface WeatherLocation {
  version: 1;
  source: 'manual' | 'device';
  label: string;
  timezone: string;
  countryCode: string | null;
  confirmedAt: string;
}

export interface WeatherSettings {
  location: WeatherLocation | null;
  onboardingDismissed: boolean;
  skyMode: WeatherSkyMode;
  enabled: boolean;
}

export interface LocationResult {
  locationId: string;
  name: string;
  administrativeArea: string;
  label: string;
  timezone: string;
  countryCode: string;
  level?: 'village' | 'district' | 'regency';
}

export type WeatherLocationInput =
  | { source: 'manual'; locationId: string }
  | { source: 'device'; latitude: number; longitude: number; label?: string; confirmed: true };

export interface HourlyWeather {
  validAt: string;
  temperatureC: number | null;
  humidityPercent: number | null;
  precipitationProbabilityPercent: number | null;
  precipitationMm: number | null;
  cloudCoverPercent: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  condition: WeatherCondition;
  description?: string;
}

export interface CurrentWeather extends Omit<HourlyWeather, 'precipitationProbabilityPercent'> {
  apparentTemperatureC: number | null;
  precipitationIntervalMinutes: number | null;
  isDay: boolean | null;
}

export interface DailyWeather {
  localDate: string;
  weatherCode: number | null;
  condition: WeatherCondition;
  description?: string;
  temperatureMinC: number | null;
  temperatureMaxC: number | null;
  precipitationProbabilityPercent: number | null;
  precipitationSumMm: number | null;
  maxWindSpeedKmh: number | null;
  sunriseAt: string | null;
  sunsetAt: string | null;
}

export interface WeatherSnapshot {
  provider: 'open-meteo' | 'bmkg';
  attribution: { label: string; url: string };
  location: { label: string; timezone: string };
  fetchedAt: string;
  validAt: string | null;
  expiresAt: string;
  staleUntil: string;
  freshness: 'fresh' | 'stale';
  current: CurrentWeather | null;
  hourly: HourlyWeather[];
  daily: DailyWeather[];
}

export interface WeatherAdvisory {
  key: string;
  category: 'general' | 'plant' | 'fish' | 'poultry';
  topic: 'rain' | 'heat' | 'wind' | 'thunderstorm' | 'environment';
  title: string;
  message: string;
  localDate: string;
  relevantFrom: string;
  relevantUntil: string;
}

export type MemberWeatherResult =
  | { status: 'ready'; weather: WeatherSnapshot; advisories: WeatherAdvisory[] }
  | { status: 'stale'; weather: WeatherSnapshot; advisories: []; retryAfterSeconds?: number }
  | { status: 'location-required' }
  | { status: 'disabled' }
  | { status: 'unavailable'; retryAfterSeconds?: number };
