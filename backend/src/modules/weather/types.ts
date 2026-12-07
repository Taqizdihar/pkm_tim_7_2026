export type WeatherCondition = 'clear' | 'partly-cloudy' | 'overcast' | 'fog' | 'drizzle'
  | 'freezing-drizzle' | 'rain' | 'freezing-rain' | 'snow' | 'rain-showers' | 'snow-showers'
  | 'thunderstorm' | 'unknown';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface WeatherLocationSummary {
  version: 1;
  source: 'manual' | 'device';
  label: string;
  timezone: string;
  countryCode: string | null;
  confirmedAt: string;
}

export type WeatherLocation = WeatherLocationSummary & Coordinates & { adm4?: string };

export interface WeatherLocationResult {
  enabled: boolean;
  location: WeatherLocationSummary | null;
  onboardingDismissed: boolean;
  skyMode: 'garden' | 'device';
}

export interface WeatherLocationCandidate {
  locationId: string;
  name: string;
  administrativeArea: string;
  label: string;
  timezone: string;
  countryCode: string;
  level?: 'village' | 'district' | 'regency';
}

export interface CurrentWeather {
  validAt: string;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  humidityPercent: number | null;
  precipitationMm: number | null;
  precipitationIntervalMinutes: number | null;
  cloudCoverPercent: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  condition: WeatherCondition;
  description?: string;
  isDay: boolean | null;
}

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

export type WeatherForecast = Pick<WeatherSnapshot, 'provider' | 'attribution' | 'current' | 'hourly' | 'daily'> & { timezone: string };
export type OwnedWeatherCategory = 'plant' | 'fish' | 'poultry';

export interface WeatherAdvisory {
  key: string;
  category: 'general' | OwnedWeatherCategory;
  topic: 'rain' | 'heat' | 'wind' | 'thunderstorm' | 'environment';
  title: string;
  message: string;
  localDate: string;
  relevantFrom: string;
  relevantUntil: string;
  source: 'weather-rule';
  requiresObservation: true;
}

export type MemberWeatherResult =
  | { status: 'ready'; weather: WeatherSnapshot; advisories: WeatherAdvisory[] }
  | { status: 'stale'; weather: WeatherSnapshot; advisories: []; retryAfterSeconds?: number }
  | { status: 'location-required' | 'disabled' }
  | { status: 'unavailable'; retryAfterSeconds?: number };

export type ConsultationWeatherContext = {
  source: WeatherSnapshot['provider'];
  dataKind: 'model-estimate-and-forecast' | 'forecast';
  validAt: string | null;
  temperatureC: number | null;
  humidityPercent: number | null;
  rainProbabilityNextHours: number | null;
  condition: WeatherCondition;
};
