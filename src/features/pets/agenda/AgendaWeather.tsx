import type { CareOccurrence } from '../../../api/careConditionTypes.ts';
import type { Cultivation } from '../../../api/memberTypes.ts';
import { timezoneLabel } from '../../care-planning/rules.tsx';
import { validateTimeZone } from '../../environment/deviceEnvironment.ts';
import type { WeatherAdvisory } from '../../weather/types.ts';
import { WeatherIcon } from '../../weather/WeatherIcon.tsx';
import { useWeather } from '../../weather/WeatherProvider.tsx';
import { formatWeatherTime, weatherConditionLabels, weatherLocalDate, weatherValue } from '../../weather/weatherPresentation.ts';

const categories = { tunas: 'plant', koki: 'fish', kuning: 'poultry', ternak: undefined } as const;

function wateringToReview(advisory: WeatherAdvisory | undefined, items: readonly CareOccurrence[], selected: string, timezone: string, now: Date) {
  if (advisory?.topic !== 'rain' || advisory.category !== 'plant') return;
  const from = Math.max(Date.parse(advisory.relevantFrom), now.getTime());
  const until = Date.parse(advisory.relevantUntil);
  return items.find(item => {
    const time = Date.parse(item.dueAt);
    return item.state === 'open' && item.taskKind === 'direct' && item.actionCode === 'siram' && time >= from && time < until
      && weatherLocalDate(new Date(time), timezone) === selected;
  });
}

export function AgendaWeather({ selected, today, petId, pets, activities }: {
  selected: string; today: string; petId: string; pets: readonly Cultivation[]; activities: readonly CareOccurrence[];
}) {
  const { snapshot, result } = useWeather();
  if (!snapshot || selected < today) return null;

  const now = new Date();
  const { label, timezone } = snapshot.location;
  if (!validateTimeZone(timezone)) return null;
  const weatherToday = weatherLocalDate(now, timezone);
  const forecast = snapshot.daily.find(day => day.localDate === selected);
  if (!forecast || selected < weatherToday) return null;

  const fresh = result?.status === 'ready' && snapshot.freshness === 'fresh' && Date.parse(snapshot.expiresAt) > now.getTime();
  const currentTime = Date.parse(snapshot.current?.validAt ?? '');
  const current = fresh && weatherToday === selected && Number.isFinite(currentTime)
    && weatherLocalDate(new Date(currentTime), timezone) === selected ? snapshot.current : null;
  const activeCategories = new Set(pets.filter(pet => pet.status === 'active' && (!petId || pet.id === petId))
    .map(pet => pet.species.type ? categories[pet.species.type] : undefined));
  const advisory = fresh && result.status === 'ready' ? result.advisories.find(item => item.localDate === selected
    && Date.parse(item.relevantUntil) > now.getTime() && (item.category === 'general' || activeCategories.has(item.category))) : undefined;
  const watering = wateringToReview(advisory, activities, selected, timezone, now);
  const temperatures = [forecast.temperatureMinC, forecast.temperatureMaxC].filter(value => value !== null);
  const temperatureRange = temperatures.length === 2
    ? `${weatherValue(temperatures[0], '°')}–${weatherValue(temperatures[1], '°C')}`
    : temperatures.length === 1 ? weatherValue(temperatures[0], '°C') : null;
  const fetchedAt = new Date(snapshot.fetchedAt);
  const fetchedDate = !fresh && Number.isFinite(fetchedAt.getTime())
    ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: timezone }).format(fetchedAt) : null;

  return <section className="agenda-weather" data-tour="schedule.weather-summary" aria-label="Prakiraan cuaca tanggal terpilih">
    <WeatherIcon condition={forecast.condition} size={26}/>
    <div className="agenda-weather-copy">
      <h3>{forecast.description ?? weatherConditionLabels[forecast.condition]}{temperatureRange && ` · ${temperatureRange}`}</h3>
      <p>{label} · {timezoneLabel(timezone)} · {snapshot.attribution.label}</p>
      {snapshot.provider === 'open-meteo' && <p>Peluang hujan {forecast.precipitationProbabilityPercent === null ? 'belum tersedia' : weatherValue(forecast.precipitationProbabilityPercent, '%')}</p>}
      {current && <p>Perkiraan saat ini {(current.description ?? weatherConditionLabels[current.condition]).toLowerCase()}
        {current.temperatureC !== null && ` · ${weatherValue(current.temperatureC, '°C')}`}</p>}
      {!fresh && <p>Prakiraan tersimpan{fetchedDate && ` · ${fetchedDate}, ${formatWeatherTime(snapshot.fetchedAt, timezone)} ${timezoneLabel(timezone)}`}</p>}
      {advisory && <aside className="agenda-weather-advisory" data-tour="schedule.weather-advisory" aria-label="Saran perawatan">
        <h4>Saran perawatan</h4>
        <p>{advisory.message}</p>
        {watering && <p>Jadwal siram pukul {watering.time.replace(':', '.')} {timezoneLabel(watering.timezone)}.</p>}
      </aside>}
    </div>
  </section>;
}
