import { ChevronRight } from 'lucide-react';
import { useWeather } from './WeatherProvider.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';
import { weatherConditionLabels, weatherLocalDate, weatherValue } from './weatherPresentation.ts';

export function WeatherSummary({ onOpen }: { onOpen: () => void }) {
  const { result, snapshot, loading, offline } = useWeather();
  const current = snapshot?.current;
  const today = snapshot && weatherLocalDate(new Date(), snapshot.location.timezone);
  const rain = snapshot?.daily.find(item => item.localDate === today)?.precipitationProbabilityPercent;
  const details = !snapshot ? offline ? 'Perangkat sedang luring'
    : result?.status === 'location-required' ? 'Atur lokasi kebun'
    : result?.status === 'disabled' ? 'Layanan cuaca dinonaktifkan'
    : loading ? 'Memuat prakiraan…' : 'Cuaca belum tersedia'
    : result?.status === 'stale' ? 'Cuaca terakhir tersedia'
    : rain != null ? `Peluang hujan hari ini ${weatherValue(rain, '%')}` : 'Lihat prakiraan';
  return <button className="weather-shortcut" type="button" data-tour="home.weather" onClick={onOpen}>
    <WeatherIcon condition={current?.condition} isDay={current?.isDay} size={23} />
    <span className="weather-shortcut-copy" data-tour="home.weather-summary">
      <strong>Cuaca tani</strong>
      {current && <small>{current.temperatureC != null && `${weatherValue(current.temperatureC, '°C', 0)} · `}
        {current.description ?? weatherConditionLabels[current.condition]}</small>}
      <small>{details}</small>
    </span>
    <ChevronRight size={17} aria-hidden="true" />
  </button>;
}
