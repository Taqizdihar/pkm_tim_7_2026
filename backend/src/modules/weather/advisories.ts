import { localToUtc, utcToLocal, validTimezone } from '../care-planning/recurrence.js';
import type { DailyWeather, HourlyWeather, WeatherAdvisory, WeatherCondition, WeatherSnapshot } from './types.js';

type Category = Exclude<WeatherAdvisory['category'], 'general'>;
type Topic = Exclude<WeatherAdvisory['topic'], 'environment'>;

interface Thresholds {
  rainProbabilityPercent: number;
  heatTemperatureC: number;
  highWindKmh: number;
}

type CultivationContexts = Partial<Record<Category, { exposure?: 'sheltered' | 'open'; cultivationMethod?: 'hydroponic' }>>;
type Signal = { from: number; until: number; rain: boolean };
type ForecastSignals = Map<Topic, Signal>;

const hour = 3_600_000;
const rainConditions: readonly WeatherCondition[] = ['drizzle', 'freezing-drizzle', 'rain', 'freezing-rain', 'rain-showers'];
const topicOrder: readonly Topic[] = ['thunderstorm', 'wind', 'rain', 'heat'];

function collectSignals(samples: Iterable<{
  from: number; until: number; condition: WeatherCondition; rainChance: number | null;
  temperature: number | null; wind: number | null;
}>, thresholds: Thresholds): ForecastSignals {
  const signals: ForecastSignals = new Map();
  for (const { from, until, condition, rainChance, temperature, wind } of samples) {
    const thunderstorm = condition === 'thunderstorm';
    const rain = rainConditions.includes(condition);
    const matches = {
      thunderstorm,
      rain: rain || (!thunderstorm && rainChance !== null && rainChance >= thresholds.rainProbabilityPercent),
      heat: temperature !== null && temperature >= thresholds.heatTemperatureC,
      wind: wind !== null && wind >= thresholds.highWindKmh,
    };
    for (const topic of topicOrder) {
      if (!matches[topic]) continue;
      const previous = signals.get(topic);
      signals.set(topic, {
        from: Math.min(previous?.from ?? from, from),
        until: Math.max(previous?.until ?? until, until),
        rain: rain || Boolean(previous?.rain),
      });
    }
  }
  return signals;
}

function hourlySamples(hours: readonly HourlyWeather[], interval: number) {
  return hours.map(item => {
    const from = Date.parse(item.validAt);
    return { from, until: from + interval, condition: item.condition,
      rainChance: item.precipitationProbabilityPercent, temperature: item.temperatureC, wind: item.windSpeedKmh };
  });
}

function dailySamples(day: DailyWeather, timezone: string) {
  const start = localToUtc(day.localDate, '00:00', timezone);
  const nextDate = new Date(`${day.localDate}T12:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  if (!start || !Number.isFinite(nextDate.getTime())) return [];
  const end = localToUtc(nextDate.toISOString().slice(0, 10), '00:00', timezone);
  return end ? [{ from: start.getTime(), until: end.getTime(), condition: day.condition,
    rainChance: day.precipitationProbabilityPercent, temperature: day.temperatureMaxC, wind: day.maxWindSpeedKmh }] : [];
}

const generalMessage: Record<Topic, string> = {
  thunderstorm: 'Utamakan keselamatan dan periksa informasi resmi BMKG sebelum beraktivitas di luar.',
  wind: 'Periksa keamanan perlengkapan di area budidaya yang terbuka.',
  rain: 'Periksa kondisi dan saluran air di area budidaya jika berada di tempat terbuka.',
  heat: 'Periksa kebutuhan air dan kondisi tempat budidaya Anda.',
};
const categoryMessages: Record<Category, Record<Exclude<Topic, 'thunderstorm'>, string>> = {
  plant: {
    rain: 'Jika tanaman berada di luar ruangan, periksa kelembapan media sebelum menyiram dan cek saluran airnya.',
    heat: 'Periksa kelembapan media dan kondisi tanaman. Sesuaikan pemeriksaan dengan umur tanaman, terutama saat masih bibit.',
    wind: 'Jika tanaman berada di area terbuka, periksa penopang atau rambatan yang digunakan.',
  },
  fish: {
    rain: 'Jika kolam berada di luar ruangan, periksa kondisi air dan perubahan tinggi air.',
    heat: 'Periksa kondisi ikan dan air kolam, terutama bila kolam berada di area terbuka.',
    wind: 'Periksa keamanan perlengkapan di sekitar kolam yang berada di area terbuka.',
  },
  poultry: {
    rain: 'Periksa apakah kandang dan alasnya tetap kering dan terlindung dari hujan.',
    heat: 'Pastikan air minum bersih tersedia dan periksa kenyamanan serta ventilasi kandang.',
    wind: 'Jika kandang berada di area terbuka, periksa keamanan perlengkapan dan pelindungnya.',
  },
};

function messageFor(category: Category, topic: Exclude<Topic, 'thunderstorm'>, context: CultivationContexts[Category]) {
  if (context?.exposure === 'sheltered' && (topic === 'wind' || (topic === 'rain' && category !== 'poultry'))) return null;
  if (category === 'plant' && context?.cultivationMethod === 'hydroponic') {
    if (topic === 'rain') return 'Jika instalasi hidroponik terkena hujan, periksa kondisi dan tinggi larutan nutrisi.';
    if (topic === 'heat') return 'Periksa kondisi tanaman dan larutan pada instalasi hidroponik.';
  }
  return categoryMessages[category][topic];
}

export function buildWeatherAdvisories(
  snapshot: WeatherSnapshot, ownedCategories: readonly Category[], now: Date, thresholds: Thresholds,
  contexts: CultivationContexts = {},
): WeatherAdvisory[] {
  const time = now.getTime();
  const { timezone } = snapshot.location;
  if (snapshot.freshness !== 'fresh' || !Number.isFinite(time) || !(Date.parse(snapshot.expiresAt) > time) || !validTimezone(timezone)) return [];

  const today = utcToLocal(now, timezone).date;
  const categories = new Set(ownedCategories);
  const hoursByDate = new Map<string, ReturnType<typeof hourlySamples>>();
  for (const sample of hourlySamples(snapshot.hourly, snapshot.provider === 'bmkg' ? 3 * hour : hour)) {
    if (!Number.isFinite(sample.from) || sample.until <= time) continue;
    const date = utcToLocal(new Date(sample.from), timezone).date;
    const hours = hoursByDate.get(date) ?? [];
    hours.push(sample);
    hoursByDate.set(date, hours);
  }

  const result: WeatherAdvisory[] = [];
  for (const day of snapshot.daily) {
    if (day.localDate < today) continue;
    const samples = hoursByDate.get(day.localDate) ?? (day.localDate > today ? dailySamples(day, timezone) : []);
    const signals = collectSignals(samples, thresholds);
    for (const topic of topicOrder) {
      const signal = signals.get(topic);
      if (!signal) continue;
      const title: Record<Topic, string> = {
        thunderstorm: 'Hujan disertai petir diprakirakan',
        wind: 'Angin diprakirakan cukup kencang',
        rain: signal.rain ? 'Hujan diprakirakan turun' : 'Ada kemungkinan hujan',
        heat: 'Cuaca diprakirakan cukup panas',
      };
      const add = (category: WeatherAdvisory['category'], message: string) => result.push({
        key: `${day.localDate}:${topic}:${category}`, category, topic,
        title: title[topic], message, localDate: day.localDate,
        relevantFrom: new Date(signal.from).toISOString(), relevantUntil: new Date(signal.until).toISOString(),
        source: 'weather-rule', requiresObservation: true,
      });
      const before = result.length;
      if (topic !== 'thunderstorm') {
        for (const category of categories) {
          const message = messageFor(category, topic, contexts[category]);
          if (message) add(category, message);
        }
      }
      if (result.length === before) add('general', generalMessage[topic]);
    }
  }
  return result;
}
