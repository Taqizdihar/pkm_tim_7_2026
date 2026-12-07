import { useId, useState, type ReactNode } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { WeatherLocationDialog } from './WeatherDialog.tsx';
import { useWeather } from './WeatherProvider.tsx';
import type { WeatherSkyMode } from './types.ts';
import type { UserProfile } from '../../types/index.ts';

export function WeatherSettings({ textSize, children }: { textSize: UserProfile['textSize']; children?: ReactNode }) {
  const { location, skyMode, enabled, offline, loading, changeSettings } = useWeather();
  const [picking, setPicking] = useState(false);
  const [locationSaved, setLocationSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const selectId = useId();
  const helpId = useId();

  async function updateSkyMode(mode: WeatherSkyMode) {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await changeSettings({ skyMode: mode });
      setSaved(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="sc-section" aria-labelledby="profile-weather-title">
    <h2 id="profile-weather-title">Lokasi dan cuaca</h2>
    <div className="sc-card weather-settings">
      <div className="sc-link-list"><button type="button" data-tour="profile.weather-location" disabled={!location && enabled === false}
        onClick={() => { setLocationSaved(false); setPicking(true); }}>
        <MapPin size={21} aria-hidden="true" /><span><strong>Lokasi kebun</strong><small>{location?.label ??
          (loading ? 'Memuat lokasi…' : enabled === false ? 'Layanan cuaca dinonaktifkan' : 'Atur lokasi kebun')}</small></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button></div>
      <p className="sc-field-help">Prakiraan mengikuti area kebun yang Anda pilih.</p>
      {locationSaved && <p className="sc-field-help" role="status">Lokasi kebun berhasil diperbarui.</p>}
    </div>
    {children}
    <div className="sc-card weather-settings">
      <div className="field">
        <label htmlFor={selectId}>Tampilan langit</label>
        <select id={selectId} value={skyMode} data-tour="profile.weather-sky-mode" aria-describedby={helpId}
          disabled={saving || offline || enabled === undefined} onChange={event => void updateSkyMode(event.target.value as WeatherSkyMode)}>
          <option value="device">Ikuti waktu perangkat</option>
          <option value="garden">Ikuti cuaca kebun</option>
        </select>
      </div>
      <p id={helpId} className="sc-field-help">Langit mengikuti waktu perangkat saat prakiraan kebun belum tersedia.</p>
      {saved && <p className="sc-field-help" role="status">Tampilan langit tersimpan.</p>}
      {error && <p className="status-note status-note--warning" role="alert">{error}</p>}
    </div>
    {picking && <WeatherLocationDialog textSize={textSize} onClose={() => setPicking(false)} onLocationSaved={() => setLocationSaved(true)} />}
  </section>;
}
