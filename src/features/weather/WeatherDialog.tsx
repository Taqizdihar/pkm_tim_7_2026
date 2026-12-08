import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Droplet, Leaf, MapPin, RefreshCw, Sunrise, Sunset, Thermometer, Wind, X } from 'lucide-react';
import { Dialog } from '../../components/ui/Dialog.tsx';
import type { PetType, UserProfile } from '../../types/index.ts';
import { LocationPicker } from './LocationPicker.tsx';
import { useWeather } from './WeatherProvider.tsx';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';
import { WeatherIcon } from './WeatherIcon.tsx';
import {
  forecastIntervalMs, formatWeatherTime, formatWeatherWeekday, weatherConditionLabel, weatherLocalDate, weatherValue,
} from './weatherPresentation.ts';
import type { DailyWeather, WeatherAdvisory, WeatherSnapshot } from './types.ts';

type TextSize = UserProfile['textSize'];
const categoryForPet = { tunas: 'plant', koki: 'fish', kuning: 'poultry', ternak: undefined } as const;
const advisoryCategoryLabels = { general: 'Umum', plant: 'Tanaman', fish: 'Ikan', poultry: 'Ayam' };

function WeatherDialogFrame({ title, children, onClose, busy, textSize, narrow = false, headingRef }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy: boolean;
  textSize: TextSize;
  narrow?: boolean;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
}) {
  const id = useId();
  return <Dialog className={`weather-dialog${narrow ? ' weather-dialog--narrow' : ''}`} labelledBy={id}
    dismissible={!busy} onClose={onClose}>
    <div className="weather-dialog-interior" data-weather-text={textSize}>
      <header className="dialog-top weather-dialog-heading">
        <h2 id={id} tabIndex={-1} ref={headingRef}>{title}</h2>
        <button type="button" className="icon-button" aria-label={`Tutup ${title}`} disabled={busy} onClick={onClose}>
          <X size={21} aria-hidden="true" />
        </button>
      </header>
      {children}
    </div>
  </Dialog>;
}

export function WeatherLocationDialog({ onClose, textSize, onLocationSaved }: {
  onClose: () => void; textSize: TextSize; onLocationSaved?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return <WeatherDialogFrame title="Lokasi kebun" textSize={textSize} busy={busy} onClose={onClose} narrow>
    <LocationPicker onDone={onClose} onCancel={onClose} onBusy={setBusy} onLocationSaved={onLocationSaved} />
  </WeatherDialogFrame>;
}

export function WeatherDialog({ petType, textSize, onClose }: { petType?: PetType; textSize: TextSize; onClose: () => void }) {
  const { result, snapshot, location, loading, offline, refresh, retryAt } = useWeather();
  const tutorial = useTutorialScene();
  const [editingLocation, setEditing] = useState(false);
  const editing = editingLocation || tutorial?.panel === 'location';
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasEditing = useRef(false);
  const close = () => editing ? setEditing(false) : onClose();

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (editing || wasEditing.current) {
      heading.current?.closest('dialog')?.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
    wasEditing.current = editing;
  }, [editing]);

  const now = Date.now();
  const today = snapshot ? weatherLocalDate(new Date(now), snapshot.location.timezone) : '';
  const todayWeather = snapshot?.daily.find(day => day.localDate === today);
  const advisories = result?.status === 'ready' ? result.advisories.filter(item =>
    item.localDate === today && Date.parse(item.relevantUntil) > now &&
    (item.category === 'general' || item.category === (petType && categoryForPet[petType]))) : [];
  const status = result?.status;
  return <WeatherDialogFrame title={editing ? 'Lokasi kebun' : 'Cuaca Tani'} textSize={textSize} busy={busy}
    onClose={close} narrow={editing} headingRef={heading}>
    {editing ? <LocationPicker onDone={() => setEditing(false)} onCancel={() => setEditing(false)} onBusy={setBusy} /> :
      <div className="weather-page" data-tour="weather.page">
        {(location || snapshot) && <div className="weather-location-bar">
          <div className="weather-place-name" data-tour="weather.location"><MapPin size={19} aria-hidden="true" />
            <span><strong>{snapshot?.location.label ?? location?.label}</strong>
              <small>{snapshot?.location.timezone ?? location?.timezone}</small></span>
          </div>
          <button className="text-button" type="button" data-tour="weather.change-location" onClick={() => setEditing(true)}>Ubah lokasi</button>
          {snapshot && <button type="button" className="text-button weather-refresh" data-tour="weather.refresh"
            disabled={loading || offline || !!retryAt} onClick={() => void refresh(true)}>
            <RefreshCw size={16} aria-hidden="true" />{loading ? 'Memuat…' : 'Perbarui'}
          </button>}
        </div>}
        {offline && <p className="status-note status-note--warning" role="status">Perangkat sedang luring.</p>}
        {status === 'stale' && snapshot && <p className="status-note status-note--warning" role="status">
          Cuaca terakhir tersedia · {formatUpdate(snapshot)}. Prakiraan terbaru belum dapat dimuat.
        </p>}
        {!!retryAt && <p className="status-note status-note--warning" role="status">Tunggu sebentar sebelum mencoba lagi.</p>}
        {snapshot ? <>
          <div className="weather-overview">
            <WeatherCurrent snapshot={snapshot} today={todayWeather} />
            {advisories.length > 0 && <Advisories items={advisories} />}
          </div>
          <HourlyForecast key={snapshot.location.label} snapshot={snapshot} now={now} />
          <div className="weather-forecast-layout">
            <WeatherDetails snapshot={snapshot} today={todayWeather} />
            <DailyForecast snapshot={snapshot} today={today} />
          </div>
        </> : loading || (!status && !offline) ? <div className="weather-loading" role="status">Memuat prakiraan cuaca…</div> :
          status === 'location-required' ? <div className="weather-empty" data-tour="weather.location">
            <MapPin size={32} aria-hidden="true" /><h3>Atur lokasi kebun</h3>
            <p>Lihat prakiraan dan saran perawatan sesuai area budidaya Anda.</p>
            <button className="app-button" type="button" data-tour="weather.change-location" onClick={() => setEditing(true)}>Atur lokasi</button>
          </div> : status === 'disabled' ? <div className="weather-empty">
            <WeatherIcon size={34} /><h3>Layanan cuaca sedang dinonaktifkan</h3>
            <p>Jadwal dan pencatatan perawatan tetap dapat digunakan.</p>
          </div> : <div className="weather-empty">
            <WeatherIcon size={34} /><h3>Cuaca belum dapat dimuat</h3>
            <p>{offline ? 'Sambungkan perangkat ke internet, lalu coba lagi.' : 'Layanan cuaca sedang mengalami gangguan. Silakan coba kembali beberapa saat lagi.'}</p>
            <button className="app-button app-button--secondary" type="button" data-tour="weather.refresh"
              disabled={offline || !!retryAt} onClick={() => void refresh(true)}>Coba lagi</button>
          </div>}
        <footer className="weather-sources" data-tour={snapshot ? undefined : 'weather.source'}>
          {snapshot?.provider === 'open-meteo' && <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">Lisensi prakiraan CC BY 4.0</a>}
          {snapshot?.provider !== 'bmkg' && <a href="https://www.bmkg.go.id/cuaca/prakiraan-cuaca" target="_blank" rel="noreferrer">Prakiraan resmi BMKG</a>}
          <a href="https://www.bmkg.go.id/peringatan-dini/curah-hujan/nowcasting" target="_blank" rel="noreferrer">Peringatan dini BMKG</a>
        </footer>
      </div>}
  </WeatherDialogFrame>;
}

function formatUpdate(snapshot: WeatherSnapshot) {
  const timeZone = snapshot.location.timezone;
  const date = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone }).format(new Date(snapshot.fetchedAt));
  return `${date}, pukul ${formatWeatherTime(snapshot.fetchedAt, timeZone)}`;
}

function WeatherCurrent({ snapshot, today }: { snapshot: WeatherSnapshot; today?: DailyWeather }) {
  const current = snapshot.current;
  const condition = current?.condition ?? 'unknown';
  const appearance = current?.isDay === false ? 'night' : condition;
  const bmkg = snapshot.provider === 'bmkg';
  const zone = snapshot.location.timezone;
  const chance = today?.precipitationProbabilityPercent;
  return <section className="weather-current" data-tour="weather.current" data-weather-appearance={appearance}>
    <h3>{bmkg ? 'Prakiraan untuk jam ini' : 'Perkiraan cuaca saat ini'}</h3>
    {current ? <div className="weather-current-reading">
      <WeatherIcon condition={condition} isDay={current.isDay} size={60} />
      <div>{current.temperatureC != null && <p className="weather-temperature">{weatherValue(current.temperatureC, '°C', 0)}</p>}
        <p className="weather-current-condition">{weatherConditionLabel(condition, current.weatherCode, current.description)}</p>
        {current.apparentTemperatureC != null && <p className="weather-muted">Terasa seperti {weatherValue(current.apparentTemperatureC, '°C', 0)}</p>}
      </div>
    </div> : <p>Perkiraan saat ini belum tersedia.</p>}
    <div className="weather-current-meta">
      {chance != null && <p className="weather-current-probability"><Droplet size={16} aria-hidden="true" />Peluang hujan hari ini <strong>{weatherValue(chance, '%')}</strong></p>}
      {bmkg && current && <p className="weather-muted">Berlaku {formatWeatherWeekday(weatherLocalDate(new Date(current.validAt), zone))}, pukul{' '}
        <time dateTime={current.validAt}>{formatWeatherTime(current.validAt, zone)}</time>–{formatWeatherTime(
          new Date(Date.parse(current.validAt) + forecastIntervalMs(snapshot.provider)).toISOString(), zone)} waktu setempat</p>}
      <p className="weather-muted">{snapshot.freshness === 'stale' ? 'Terakhir dimuat' : 'Diperbarui'} {formatUpdate(snapshot)}</p>
      <p className="weather-card-source" data-tour="weather.source">Sumber: <a href={snapshot.attribution.url} target="_blank" rel="noreferrer">{snapshot.attribution.label}</a></p>
    </div>
  </section>;
}

function Advisories({ items }: { items: WeatherAdvisory[] }) {
  return <section className="weather-advisories" data-tour="weather.advisory">
    <h3><Leaf size={18} aria-hidden="true" />Saran untuk kebun</h3>
    <ul>{items.slice(0, 3).map(item => <li key={item.key}>
      <p className="weather-advisory-tag">{advisoryCategoryLabels[item.category]}</p>
      <h4>{item.title}</h4><p>{item.message}</p>
    </li>)}</ul>
    <p className="weather-muted">Periksa kondisi kebun sebelum bertindak. Jadwal tetap mengikuti pengaturan Anda.</p>
  </section>;
}

function HourlyForecast({ snapshot, now }: { snapshot: WeatherSnapshot; now: number }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const timezone = snapshot.location.timezone;
  const bmkg = snapshot.provider === 'bmkg';
  const interval = forecastIntervalMs(snapshot.provider);
  const title = bmkg ? 'Prakiraan setiap 3 jam' : 'Prakiraan per jam';
  const hours = snapshot.hourly.filter(item => Date.parse(item.validAt) + interval > now).slice(0, 24);
  return <section className="weather-section weather-hourly" data-tour="weather.hourly" aria-labelledby={id}>
    <div className="section-title"><h3 id={id}>{title}</h3>
      {hours.length > 12 && <button className="text-button" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        {bmkg ? (expanded ? 'Tampilkan 12 prakiraan' : 'Tampilkan semua') : (expanded ? 'Tampilkan 12 jam' : 'Tampilkan hingga 24 jam')}
      </button>}
    </div>
    <p className="weather-muted">{bmkg ? 'Jam setempat' : 'Jam setempat dan peluang hujan'}</p>
    {hours.length ? <div className="weather-hourly-scroll" tabIndex={0} role="region" aria-labelledby={id}>
      <ol>{hours.slice(0, expanded ? 24 : 12).map((item, index) => {
        const time = Date.parse(item.validAt);
        const day = weatherLocalDate(new Date(time), timezone);
        const previousDay = weatherLocalDate(new Date(index ? hours[index - 1].validAt : now), timezone);
        const localForecast = formatWeatherTime(item.validAt, timezone);
        const isNow = !bmkg && time <= now && now < time + interval;
        return <li key={item.validAt}>
          <span className="weather-hour-label">{isNow ? 'Sekarang' : day !== previousDay ? `${formatWeatherWeekday(day)} ${localForecast}` : localForecast}</span>
          <WeatherIcon condition={item.condition} isDay={forecastIsDay(snapshot, day, time)} size={24} />
          <span className="weather-visually-hidden">{weatherConditionLabel(item.condition, item.weatherCode, item.description)}</span>
          {item.temperatureC != null && <strong>{weatherValue(item.temperatureC, '°', 0)}</strong>}
          {item.precipitationProbabilityPercent != null && <span className="weather-rain-value"><span className="weather-visually-hidden">Peluang hujan </span>{weatherValue(item.precipitationProbabilityPercent, '%')}</span>}
        </li>;
      })}</ol>
    </div> : <p>Belum ada prakiraan untuk jam berikutnya.</p>}
  </section>;
}

function forecastIsDay(snapshot: WeatherSnapshot, day: string, time: number) {
  const sunlight = snapshot.daily.find(item => item.localDate === day);
  if (!sunlight?.sunriseAt || !sunlight.sunsetAt) return null;
  return Date.parse(sunlight.sunriseAt) <= time && time < Date.parse(sunlight.sunsetAt);
}

function WeatherDetails({ snapshot, today }: { snapshot: WeatherSnapshot; today?: DailyWeather }) {
  const current = snapshot.current;
  const zone = snapshot.location.timezone;
  const interval = current?.precipitationIntervalMinutes;
  const details = [
    { label: 'Kelembapan udara', value: current?.humidityPercent, unit: '%', icon: Droplet },
    { label: 'Suhu terasa', value: current?.apparentTemperatureC, unit: '°C', icon: Thermometer },
    { label: 'Kecepatan angin', value: current?.windSpeedKmh, unit: ' km/jam', icon: Wind },
    { label: 'Curah hujan', value: current?.precipitationMm, unit: ' mm',
      note: interval && current?.precipitationMm != null ? `Dalam ${interval} menit` : '', icon: Droplet },
    { label: 'Matahari terbit', value: today?.sunriseAt, icon: Sunrise },
    { label: 'Matahari terbenam', value: today?.sunsetAt, icon: Sunset },
    { label: 'Prakiraan curah hujan hari ini', value: today?.precipitationSumMm, unit: ' mm', icon: Droplet },
    { label: 'Prakiraan angin maksimum hari ini', value: today?.maxWindSpeedKmh, unit: ' km/jam', icon: Wind },
  ].filter(detail => detail.value != null);
  if (!details.length) return null;
  return <section className="weather-section weather-details">
    <h3>Detail cuaca</h3>
    <dl>{details.map(({ label, value, unit, note, icon: Icon }) => <div key={label}>
      <dt><Icon size={17} aria-hidden="true" />{label}</dt><dd>{typeof value === 'string' ? formatWeatherTime(value, zone) : weatherValue(value, unit ?? '')}{note && <small>{note}</small>}</dd>
    </div>)}</dl>
  </section>;
}

function DailyForecast({ snapshot, today }: { snapshot: WeatherSnapshot; today: string }) {
  const days = snapshot.daily.filter(item => item.localDate >= today).slice(0, 7);
  const showsRainChance = days.some(day => day.precipitationProbabilityPercent != null);
  return <section className="weather-section weather-daily" data-tour="weather.daily">
    <h3>Prakiraan harian</h3>
    <p className="weather-muted">{days.length > 0 && `${days.length} hari · `}Suhu min–maks{showsRainChance && ' dan peluang hujan'}</p>
    {days.length ? <ul>{days.map(item => <li key={item.localDate}>
      <div className="weather-day-condition"><WeatherIcon condition={item.condition} size={23} />
        <span><strong>{item.localDate === today ? 'Hari ini' : formatWeatherWeekday(item.localDate)}</strong><small>{weatherConditionLabel(item.condition, item.weatherCode, item.description)}</small></span></div>
      <div className="weather-day-values">
        {item.temperatureMinC != null && item.temperatureMaxC != null && <span><span className="weather-visually-hidden">Suhu min–maks </span>
          {weatherValue(item.temperatureMinC, '°', 0)} <span aria-hidden="true">–</span> {weatherValue(item.temperatureMaxC, '°', 0)}</span>}
        {item.precipitationProbabilityPercent != null && <span className="weather-rain-value"><Droplet size={13} aria-hidden="true" /><span className="weather-visually-hidden">Peluang hujan </span>{weatherValue(item.precipitationProbabilityPercent, '%')}</span>}
      </div>
    </li>)}</ul> : <p>Prakiraan harian belum tersedia.</p>}
  </section>;
}
