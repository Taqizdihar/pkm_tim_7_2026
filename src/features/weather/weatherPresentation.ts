import type { WeatherCondition, WeatherSnapshot } from './types.ts';

export const forecastIntervalMs = (provider: WeatherSnapshot['provider']) => (provider === 'bmkg' ? 3 : 1) * 3_600_000;

export const weatherConditionLabels: Record<WeatherCondition, string> = {
  clear: 'Cerah', 'partly-cloudy': 'Cerah berawan', overcast: 'Berawan tebal',
  fog: 'Berkabut', drizzle: 'Gerimis', 'freezing-drizzle': 'Gerimis beku',
  rain: 'Hujan', 'freezing-rain': 'Hujan beku', snow: 'Salju',
  'rain-showers': 'Hujan setempat', 'snow-showers': 'Hujan salju',
  thunderstorm: 'Hujan disertai petir', unknown: 'Kondisi cuaca belum diketahui',
};

const intensityLabels: Record<number, string> = {
  51: 'Gerimis ringan', 53: 'Gerimis sedang', 55: 'Gerimis lebat',
  56: 'Gerimis beku ringan', 57: 'Gerimis beku lebat',
  61: 'Hujan ringan', 63: 'Hujan sedang', 65: 'Hujan lebat',
  66: 'Hujan beku ringan', 67: 'Hujan beku lebat',
  71: 'Salju ringan', 73: 'Salju sedang', 75: 'Salju lebat', 77: 'Butiran salju',
  80: 'Hujan setempat ringan', 81: 'Hujan setempat sedang', 82: 'Hujan setempat sangat lebat',
  85: 'Hujan salju ringan', 86: 'Hujan salju lebat',
  96: 'Hujan petir disertai hujan es ringan', 97: 'Badai petir kuat', 99: 'Hujan petir disertai hujan es lebat',
};

export function weatherConditionLabel(condition: WeatherCondition, code: number | null, description?: string) {
  return description ?? (code === null || condition === 'unknown' ? undefined : intensityLabels[code]) ?? weatherConditionLabels[condition];
}

export function weatherLocalDate(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function formatWeatherTime(iso: string | null, timeZone: string) {
  if (!iso) return 'Belum tersedia';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(iso));
}

export function formatWeatherWeekday(localDate: string) {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(`${localDate}T00:00:00Z`));
}

const valueFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

export function weatherValue(value: number | null | undefined, unit: string, maximumFractionDigits = 1): string {
  if (value == null) return 'Belum tersedia';
  const formatted = maximumFractionDigits === 0 ? valueFormat.format(Math.round(value)) : valueFormat.format(value);
  return formatted + unit;
}
