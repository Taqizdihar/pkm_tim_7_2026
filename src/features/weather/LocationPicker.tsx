import { useEffect, useRef, useState } from 'react';
import { ChevronRight, LocateFixed, MapPin, Search, Trash2 } from 'lucide-react';
import { MemberApiError } from '../../api/memberApi.ts';
import { useWeather } from './WeatherProvider.tsx';
import { searchWeatherLocation } from './weatherApi.ts';
import { getDeviceLocation, type ApproximatePosition } from './useDeviceLocation.ts';
import type { LocationResult, WeatherLocationInput } from './types.ts';

type Candidate = { source: 'manual'; result: LocationResult } | { source: 'device'; position: ApproximatePosition };

export function LocationPicker({ onDone, onCancel, onBusy, onLocationSaved }: {
  onDone: () => void;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
  onLocationSaved?: () => void;
}) {
  const { location, enabled, offline, onboardingDismissed, saveLocation, removeLocation, changeSettings } = useWeather();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [areas, setAreas] = useState<{place: LocationResult; previousQuery: string}[]>([]);
  const area = areas.at(-1)?.place;
  const [candidate, setCandidate] = useState<Candidate>();
  const [remove, setRemove] = useState(false);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const active = useRef(true);
  const locationRequest = useRef(0);
  const stepHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  useEffect(() => {
    if (candidate || remove) stepHeading.current?.focus();
  }, [candidate, remove]);

  async function mutate(operation: () => Promise<void>, onSuccess?: () => void) {
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      await operation();
      if (active.current) {
        onSuccess?.();
        onDone();
      }
    } catch (problem) {
      if (!active.current) return;
      if (problem instanceof MemberApiError && problem.code === 'WEATHER_LOCATION_UNVERIFIED' && candidate?.source === 'manual') {
        setCandidate(undefined);
        setSearchOpen(true);
      }
      setError(candidate && problem instanceof MemberApiError && problem.code === 'WEATHER_UNAVAILABLE'
        ? 'Lokasi belum tersimpan. Layanan cuaca sedang terganggu. Coba lagi beberapa saat.'
        : (problem as Error).message);
    } finally {
      if (active.current) setBusy(false);
      onBusy(false);
    }
  }

  async function locate() {
    if (locating || busy) return;
    setError('');
    setLocating(true);
    const request = ++locationRequest.current;
    const current = () => active.current && request === locationRequest.current;
    try {
      const position = await getDeviceLocation();
      if (current()) {
        setLabel('');
        setCandidate({ source: 'device', position });
      }
    } catch (problem) {
      if (current()) setError((problem as Error).message);
    } finally {
      if (current()) setLocating(false);
    }
  }

  function interruptLocationRequest() {
    locationRequest.current++;
    setLocating(false);
  }

  function confirm() {
    if (!candidate) return;
    const input: WeatherLocationInput = candidate.source === 'manual'
      ? { source: 'manual', locationId: candidate.result.locationId }
      : { source: 'device', ...candidate.position, label: label.trim() || undefined, confirmed: true };
    void mutate(() => saveLocation(input), onLocationSaved);
  }

  function chooseResult(result: LocationResult) {
    interruptLocationRequest();
    setError('');
    if (result.level === 'district' || result.level === 'regency') {
      setAreas([...areas, {place: result, previousQuery: searchValue}]);
      setSearchValue('');
      return;
    }
    setCandidate({ source: 'manual', result });
  }

  if (remove) return <section className="weather-location-picker">
    <h3 ref={stepHeading} tabIndex={-1}>Hapus lokasi cuaca?</h3>
    <p>Prakiraan akan tersedia lagi setelah Anda memilih lokasi. Jadwal dan data Pet tetap tersimpan. Izin lokasi perangkat dikelola di pengaturan peramban.</p>
    {offline && <p className="status-note status-note--warning" role="status">Sambungkan internet untuk menghapus lokasi.</p>}
    {error && <p className="status-note status-note--warning" role="alert">{error}</p>}
    <div className="weather-actions">
      <button className="app-button app-button--warning" type="button" disabled={busy || offline} data-tour="location.remove"
        onClick={() => void mutate(removeLocation)}>{busy ? 'Menghapus lokasi…' : 'Hapus lokasi'}</button>
      <button className="app-button app-button--plain" type="button" disabled={busy} onClick={() => { setRemove(false); setError(''); }}>Batal</button>
    </div>
  </section>;

  if (candidate) return <form className="weather-location-picker" onSubmit={event => { event.preventDefault(); confirm(); }}>
    <h3 ref={stepHeading} tabIndex={-1}>Gunakan lokasi ini?</h3>
    <p className="weather-place-name"><MapPin size={19} aria-hidden="true" />{candidate.source === 'manual' ? candidate.result.label : 'Area lokasi perangkat'}</p>
    <p>Pastikan area ini adalah tempat Anda merawat tanaman, ikan, atau ayam. Kami menyimpan posisi perkiraan untuk mencocokkan wilayah dan mengambil prakiraan cuaca.</p>
    {candidate.source === 'device' && <label className="field"><span>Nama lokasi (opsional)</span>
      <input value={label} onChange={event => setLabel(event.target.value)} placeholder="Contoh: Kebun rumah" maxLength={120} disabled={busy} />
    </label>}
    {offline && <p className="status-note status-note--warning" role="status">Sambungkan internet untuk menyimpan lokasi.</p>}
    {error && <p className="status-note status-note--warning" role="alert">{error}</p>}
    <div className="weather-actions">
      <button className="app-button" type="submit" disabled={busy || offline} data-tour="location.confirm">{busy ? 'Menyimpan lokasi…' : 'Gunakan lokasi ini'}</button>
      <button className="app-button app-button--secondary" type="button" disabled={busy} onClick={() => {
        setCandidate(undefined); setError(''); setSearchOpen(true);
      }}>Cari lokasi lain</button>
      <button className="app-button app-button--plain" type="button" disabled={busy} onClick={onCancel}>Batal</button>
    </div>
  </form>;

  return <section className="weather-location-picker" aria-label="Pilih lokasi kebun">
    {location && <p className="weather-place-name"><MapPin size={19} aria-hidden="true" />{location.label}</p>}
    {!searchOpen && <p>Prakiraan mengikuti satu lokasi utama untuk semua Pet. Untuk Pet di tempat lain, gunakan saran cuaca sebagai panduan umum.</p>}
    {enabled !== false && <>
      {!searchOpen && <p>Jika memakai lokasi perangkat, Anda akan meninjau area yang terdeteksi sebelum menyimpannya.</p>}
      <div className="weather-actions">
        <button className="app-button app-button--secondary" type="button" data-tour="location.device" disabled={locating || busy || offline} onClick={() => void locate()}>
          <LocateFixed size={18} aria-hidden="true" />{locating ? 'Mencari lokasi perangkat…' : 'Gunakan lokasi saya'}
        </button>
        {locating && <button className="text-button" type="button" onClick={interruptLocationRequest}>Batalkan pencarian perangkat</button>}
        {!searchOpen && <button className="app-button" type="button" data-tour="location.search" onClick={() => { interruptLocationRequest(); setSearchOpen(true); }}>
          <Search size={18} aria-hidden="true" />Cari lokasi kebun
        </button>}
      </div>
      {searchOpen && <LocationSearch key={area?.locationId} area={area} value={searchValue} onChange={setSearchValue}
        offline={offline} onSelect={chooseResult} onBack={() => {
          setSearchValue(areas.at(-1)?.previousQuery ?? '');
          setAreas(areas.slice(0, -1));
        }} />}
    </>}
    {offline && <p className="status-note status-note--warning" role="status">Sambungkan internet untuk mengubah lokasi kebun.</p>}
    {error && <p className="status-note status-note--warning" role="alert">{error}</p>}
    <div className="weather-actions">
      {location && <button className="app-button app-button--warning" type="button" disabled={busy || offline}
        data-tour="location.remove" onClick={() => {
          interruptLocationRequest(); setError(''); setRemove(true);
        }}><Trash2 size={17} aria-hidden="true" />Hapus lokasi</button>}
      {!location && !onboardingDismissed && enabled !== false &&
        <button className="text-button" type="button" disabled={busy || offline} onClick={() => void mutate(() => changeSettings({ onboardingDismissed: true }))}>Nanti saja</button>}
      <button className="text-button" type="button" disabled={busy} onClick={onCancel}>Kembali</button>
    </div>
  </section>;
}

const normalizeQuery = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ');

const levelLabels = { village: 'Desa atau kelurahan', district: 'Kecamatan', regency: 'Kabupaten atau kota' };

function LocationSearch({ value, onChange, offline, onSelect, area, onBack }: {
  value: string; onChange: (value: string) => void; offline: boolean; onSelect: (result: LocationResult) => void;
  area?: LocationResult; onBack: () => void;
}) {
  const [submission, setSubmission] = useState<{query: string}>();
  const [search, setSearch] = useState<{ query: string; results?: LocationResult[]; error?: string }>();
  const [retryAt, setRetryAt] = useState(0);
  const query = normalizeQuery(value);
  const eligible = (query.length >= 2 || !!area && !query) && !offline;
  const matching = eligible && search?.query === query ? search : undefined;
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef<AbortController>(null);
  const [loadingQuery, setLoadingQuery] = useState<string>();
  const inputLabel = area?.level === 'regency' ? 'Nama kecamatan' : area ? 'Nama desa atau kelurahan' : 'Nama kota, kecamatan, atau desa';

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);
  useEffect(() => {
    if (!eligible || retryAt || matching) return;
    const controller = new AbortController();
    let deadline: number | undefined;
    const timer = window.setTimeout(async () => {
      inFlight.current = controller;
      setLoadingQuery(query);
      deadline = window.setTimeout(() => {
        controller.abort();
        setSearch({query, error: 'Pencarian lokasi terlalu lama. Periksa koneksi lalu coba lagi.'});
        setLoadingQuery(undefined);
      }, 20_000);
      try {
        const { results } = await searchWeatherLocation(query, controller.signal, area?.locationId);
        if (!controller.signal.aborted) setSearch({ query, results });
      } catch (error) {
        if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) return;
        const message = error instanceof MemberApiError &&
          (error.status < 500 || ['WEATHER_DISABLED', 'WEATHER_LOCATION_INVALID', 'OFFLINE'].includes(error.code))
          ? error.message : 'Pencarian lokasi sedang terganggu. Coba lagi beberapa saat.';
        setSearch({ query, error: message });
        if (error instanceof MemberApiError && error.retryAfterSeconds) {
          setRetryAt(Date.now() + error.retryAfterSeconds * 1000);
        }
      } finally {
        window.clearTimeout(deadline);
        if (inFlight.current === controller) {
          inFlight.current = null;
          setLoadingQuery(undefined);
        }
      }
    }, submission?.query === query ? 0 : 400);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.clearTimeout(deadline);
      if (inFlight.current === controller) inFlight.current = null;
    };
  }, [query, eligible, submission, retryAt, matching, area?.locationId]);

  function submitSearch() {
    if (!eligible || retryAt || loadingQuery === query) return;
    setSearch(undefined);
    setSubmission({query});
  }

  return <div className="weather-search">
    {area && <div className="weather-search-area">
      <p><strong>{area.name}</strong><small>{area.administrativeArea}</small></p>
      <button type="button" className="text-button" onClick={onBack}>Kembali ke hasil sebelumnya</button>
    </div>}
    <form className="weather-search-form" role="search" aria-label="Cari lokasi kebun" onSubmit={event => {
      event.preventDefault();
      submitSearch();
    }}>
      <label className="field"><span>{inputLabel}</span>
        <input ref={input} type="search" data-tour="location.search" maxLength={100} value={value}
          onChange={event => {
            const next = event.target.value;
            onChange(next);
            if (normalizeQuery(next) !== query) {
              setLoadingQuery(undefined);
              setSubmission(undefined);
              setSearch(undefined);
            }
          }} autoComplete="off" placeholder={area ? undefined : 'Contoh: Cipagalo, Bojongsoang'} />
      </label>
      <button className="app-button" type="submit" disabled={!eligible || !!retryAt || loadingQuery === query}>Cari lokasi</button>
    </form>
    <div role="status" className="weather-muted">
      {query.length < 2 && (!area || query.length > 0) && 'Ketik minimal 2 karakter.'}
      {eligible && loadingQuery === query && 'Mencari lokasi…'}
      {eligible && !!retryAt && 'Tunggu sebentar sebelum mencari lagi.'}
      {matching?.results?.length === 0 && (area ? 'Lokasi belum ditemukan di wilayah ini.' :
        <>Lokasi belum ditemukan. Coba nama kota atau kecamatan terdekat, atau pilih <strong>Gunakan lokasi saya</strong>.</>)}
      {matching?.results && matching.results.length > 0 && (area
        ? (area.level === 'regency' ? 'Pilih kecamatan.' : 'Pilih desa atau kelurahan.')
        : `${matching.results.length} lokasi ditemukan. Pilih lokasi yang sesuai.`)}
      {area && matching?.results?.length === 50 && ' Ketik nama untuk mempersempit hasil.'}
    </div>
    {matching?.error && <div className="weather-search-error">
      <p className="status-note status-note--warning" role="alert">{matching.error}</p>
      <button type="button" className="text-button" disabled={!!retryAt} onClick={() => {
        input.current?.focus();
        submitSearch();
      }}>Coba cari lagi</button>
    </div>}
    {matching?.results && matching.results.length > 0 && <>
      <ul className="weather-search-results" data-tour="location.results" aria-label="Hasil pencarian lokasi">
        {matching.results.map(result => <li key={result.locationId}>
          <button type="button" onClick={() => onSelect(result)}>
            <MapPin size={19} aria-hidden="true" />
            <span><strong>{result.name}</strong>
              <small>{result.level && `${levelLabels[result.level]} · `}{result.administrativeArea || result.label}</small></span>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </li>)}
      </ul>
      <p className="weather-muted">Data lokasi dari {matching.results[0].level
        ? <a href="https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0" target="_blank" rel="noreferrer">Badan Informasi Geospasial</a>
        : <><a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> melalui <a href="https://open-meteo.com/en/docs/geocoding-api" target="_blank" rel="noreferrer">Open-Meteo</a></>}.</p>
    </>}
  </div>;
}
