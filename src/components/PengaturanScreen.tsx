import { useEffect, useRef, useState } from 'react';
import { Bell, Check, ChevronRight, CircleHelp, Database, Languages, Leaf, LogOut, Settings, ShieldCheck, Trophy, Volume2, X } from 'lucide-react';
import type { FarmerRank, UserProfile } from '../types/index.ts';
import { playPop, playSparkle } from '../utils/audioEffects.ts';
import { Dialog } from './ui/Dialog.tsx';
import {TimezoneField,timezoneName} from '../features/care-planning/rules.tsx';
import {WeatherSettings} from '../features/weather/WeatherSettings.tsx';
import {InstallAppEntry,usePwa} from '../features/pwa/PwaProvider.tsx';
import {DeviceNotificationSetting,PushDevicesEntry} from '../features/pwa/PushSettings.tsx';
import {usePushSettings} from '../features/pwa/usePushSettings.ts';
import {usePetMotion, type PetMotion} from '../features/pets/animation/motionPreference.tsx';
import '../styles/secondary.css';

interface PengaturanScreenProps {
  userProfile: UserProfile;
  memberId: string;
  farmerRank: FarmerRank;
  onOpenEditProfile: () => void;
  onOpenRankPetani: () => void;
  onUpdateProfile: (updated: Partial<UserProfile>) => Promise<unknown>;
  onLogout: () => void;
  onTutorial: (element: HTMLElement) => void;
}

type SettingsDialog = 'about' | 'language' | 'logout' | null;

export function PengaturanScreen({ userProfile, memberId, farmerRank, onOpenEditProfile, onOpenRankPetani, onUpdateProfile, onLogout, onTutorial }: PengaturanScreenProps) {
  const [dialog, setDialog] = useState<SettingsDialog>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushSettings = usePushSettings(memberId,userProfile.reminderEnabled);
  const [petMotion, setPetMotion, motionSaved] = usePetMotion();
  const {version} = usePwa();
  const progress = farmerRank.targetCare > 0 ? Math.min(100, Math.max(0, (farmerRank.currentCare / farmerRank.targetCare) * 100)) : 0;

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const notify = (message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  };

  const setSound = async () => {
    const enabled = !userProfile.soundEnabled;
    try {await onUpdateProfile({ soundEnabled: enabled });}catch {return;}
    if (enabled) playSparkle(true);
    notify(enabled ? 'Suara diaktifkan.' : 'Suara dimatikan.');
  };

  const setReminder = async () => {
    const enabled = !userProfile.reminderEnabled;
    try {await onUpdateProfile({ reminderEnabled: enabled });}catch {return;}
    playPop(userProfile.soundEnabled);
    notify(enabled ? 'Pengingat perawatan diaktifkan.' : 'Pengingat perawatan dijeda.');
  };

  const setTextSize = async (size: UserProfile['textSize']) => {
    try {await onUpdateProfile({ textSize: size });}catch {return;}
    playPop(userProfile.soundEnabled);
    notify(`Ukuran tulisan ${size === 'small' ? 'kecil' : size === 'large' ? 'besar' : 'normal'} dipilih.`);
  };

  return (
    <div className="sc-screen sc-settings">
      <header className="sc-header">
        <div className="sc-settings-header">
          <span className="sc-header-symbol" aria-hidden="true"><Settings size={23} /></span>
          <div><h1>Profil</h1><p>Pengaturan akun dan perawatan</p></div>
        </div>
      </header>

      <main className="sc-main">
        <section className="sc-profile-card" aria-label="Profil Anda">
          <img className="sc-profile-avatar" src={userProfile.avatarUrl || '/assets/generated/avatar-penyuluh.png'} alt="" width="68" height="68" onError={(event) => { event.currentTarget.src = '/assets/generated/avatar-penyuluh.png'; }} />
          <div className="sc-profile-copy"><h2>{userProfile.name || 'Sobat Tani'}</h2><p>{userProfile.region || 'Lokasi belum diatur'}</p><span>Anggota KWT Dewi Sri</span></div>
          <button className="sc-button sc-button-light sc-profile-edit" type="button" data-tour="profile.edit" onClick={onOpenEditProfile}>Ubah profil<ChevronRight size={17} /></button>
        </section>

        <div className="sc-settings-columns">
          <div className="sc-settings-column">
            <button className="sc-rank-card" type="button" onClick={onOpenRankPetani}>
              <span className="sc-rank-icon" aria-hidden="true"><Trophy size={24} /></span>
              <span className="sc-rank-copy"><small>Perjalanan merawat</small><strong>{farmerRank.title}</strong><span className="sc-rank-progress" aria-hidden="true"><i style={{ width: `${progress}%` }} /></span><span>{farmerRank.currentCare} dari {farmerRank.targetCare} catatan perawatan</span></span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>

            <section className="sc-section" aria-labelledby="sc-text-title">
              <h2 id="sc-text-title">Ukuran tulisan</h2>
              <div className="sc-card sc-text-card">
                <div className="sc-text-options" role="group" aria-label="Pilih ukuran tulisan" data-tour="profile.text-size">
                  {(['small', 'medium', 'large'] as const).map((size) => <button key={size} type="button" aria-pressed={userProfile.textSize === size} className={userProfile.textSize === size ? 'is-selected' : ''} onClick={() => setTextSize(size)}><span className={`sc-text-letter sc-text-letter-${size}`}>A</span><span>{size === 'small' ? 'Kecil' : size === 'large' ? 'Besar' : 'Normal'}</span>{userProfile.textSize === size && <Check size={15} aria-hidden="true" />}</button>)}
                </div>
                <p className="sc-text-preview">Tanaman dan ternak lebih terawat dengan rutinitas setiap hari.</p>
              </div>
            </section>

            <div className="sc-storage-note"><Database size={20} aria-hidden="true" /><p><strong>Tersimpan pada akun Anda</strong><span>Profil, jadwal, dan riwayat dimuat dari server setelah Anda masuk.</span></p></div>
          </div>
          <div className="sc-settings-column">
            <section className="sc-section" aria-labelledby="sc-comfort-title">
              <h2 id="sc-comfort-title">Suara dan pengingat</h2>
              <div className="sc-card sc-preferences">
                <div className="sc-preference-row" data-tour="profile.sound"><span className="sc-row-icon" aria-hidden="true"><Volume2 size={21} /></span><span className="sc-preference-copy"><strong>Suara aplikasi</strong><small>Bunyi saat memilih dan merawat</small></span><button className={`sc-switch ${userProfile.soundEnabled ? 'is-on' : ''}`} type="button" role="switch" aria-label="Suara aplikasi" aria-checked={userProfile.soundEnabled} onClick={setSound}><span /></button></div>
                <div className="sc-preference-row" data-tour="profile.in-app-reminders"><span className="sc-row-icon" aria-hidden="true"><Bell size={21} /></span><span className="sc-preference-copy"><strong>Pengingat perawatan</strong><small>Atur pengingat akun di Dewi Sri dan perangkat yang terhubung</small></span><button className={`sc-switch ${userProfile.reminderEnabled ? 'is-on' : ''}`} type="button" role="switch" aria-label="Pengingat perawatan" aria-checked={userProfile.reminderEnabled} onClick={setReminder}><span /></button></div>
                <DeviceNotificationSetting settings={pushSettings}/>
              </div>
            </section>

            <section className="sc-section" aria-labelledby="sc-device-title">
              <h2 id="sc-device-title">Aplikasi di perangkat</h2>
              <InstallAppEntry/>
              <div className="sc-card sc-pet-motion">
                <label className="field">
                  <span>Animasi Pet</span>
                  <select value={petMotion} onChange={event => setPetMotion(event.target.value as PetMotion)}>
                    <option value="system">Ikuti pengaturan perangkat</option>
                    <option value="enabled">Aktifkan animasi Pet</option>
                    <option value="disabled">Nonaktifkan animasi Pet</option>
                  </select>
                </label>
                {!motionSaved && <p className="sc-field-help" role="status">Pilihan berlaku sampai halaman dimuat ulang.</p>}
              </div>
              <div className="sc-card sc-link-list">
                <PushDevicesEntry settings={pushSettings}/>
                <p className="sc-field-help">Versi Dewi Sri {version}</p>
              </div>
            </section>

            <WeatherSettings textSize={userProfile.textSize}>
              {userProfile.cultivationTimezone&&<TimezoneSettings key={`${userProfile.cultivationTimezone}:${userProfile.cultivationTimezoneConfirmed}`}
                profile={userProfile} save={onUpdateProfile}/>}
            </WeatherSettings>

            <section className="sc-section" aria-labelledby="sc-help-title">
              <h2 id="sc-help-title">Profil dan bantuan</h2>
              <div className="sc-card sc-link-list">
                <a href="/change-password" data-tour="profile.password"><ShieldCheck size={21} /><span><strong>Ubah Kata Sandi</strong><small>Kelola akses akun Anda</small></span><ChevronRight size={18} /></a>
                <button type="button" onClick={() => setDialog('language')}><Languages size={21} /><span><strong>Bahasa</strong><small>Bahasa Indonesia</small></span><ChevronRight size={18} /></button>
                <button type="button" data-tour="profile.tutorial" onClick={event=>onTutorial(event.currentTarget)}><CircleHelp size={21} /><span><strong>Cara memakai Dewi Sri</strong><small>Panduan awal dan panduan per fitur</small></span><ChevronRight size={18} /></button>
                <button type="button" onClick={() => setDialog('about')}><Leaf size={21} /><span><strong>Tentang Dewi Sri</strong><small>Teman merawat kebun dan ternak</small></span><ChevronRight size={18} /></button>
              </div>
            </section>
          </div>
        </div>
        <div className="sc-settings-footer"><button className="sc-logout-button" type="button" onClick={() => setDialog('logout')}><LogOut size={19} />Keluar ke layar awal</button></div>
      </main>

      {toast && <div className="sc-toast" role="status"><Check size={18} aria-hidden="true" />{toast}</div>}

      {dialog && <Dialog onClose={() => setDialog(null)} labelledBy="sc-settings-dialog-title" className="sc-dialog">
        <div className="sc-dialog-heading"><h2 id="sc-settings-dialog-title">{dialog === 'about' ? 'Tentang Dewi Sri' : dialog === 'language' ? 'Bahasa aplikasi' : 'Keluar ke layar awal?'}</h2><button type="button" className="sc-icon-button" aria-label="Tutup informasi" onClick={() => setDialog(null)}><X size={21} /></button></div>
        {dialog === 'about' && <><span className="sc-dialog-illustration" aria-hidden="true"><Leaf size={34} /></span><p>Dewi Sri membantu anggota KWT mencatat perawatan tanaman, ikan, dan ayam. Tanya Tani dapat menganalisis foto saat layanan AI terhubung. Cuaca Tani menampilkan prakiraan untuk lokasi kebun yang Anda pilih.</p><button type="button" className="sc-button sc-button-primary" onClick={() => setDialog(null)}>Mengerti</button></>}
        {dialog === 'language' && <><p>Saat ini aplikasi tersedia dalam Bahasa Indonesia.</p><div className="sc-language-choice"><Check size={20} aria-hidden="true" />Bahasa Indonesia<span>Dipilih</span></div><button type="button" className="sc-button sc-button-primary" onClick={() => setDialog(null)}>Mengerti</button></>}
        {dialog === 'logout' && <><span className="sc-dialog-illustration sc-dialog-illustration-danger" aria-hidden="true"><LogOut size={32} /></span><p>Catatan tetap tersimpan pada akun Anda. Masuk kembali untuk membukanya.</p><div className="sc-dialog-actions"><button type="button" className="sc-button sc-button-light" onClick={() => setDialog(null)}>Batal</button><button type="button" className="sc-button sc-button-danger" onClick={() => { setDialog(null); onLogout(); }}>Ya, keluar</button></div></>}
      </Dialog>}
    </div>
  );
}

function TimezoneSettings({profile,save}:{profile:UserProfile;save:PengaturanScreenProps['onUpdateProfile']}) {
  const [zone,setZone]=useState(profile.cultivationTimezone!);
  const [source,setSource]=useState<'manual'|'device'>('manual');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const device=Intl.DateTimeFormat().resolvedOptions().timeZone;
  return <form className="sc-card sc-care-timezone" onSubmit={async e=>{
      e.preventDefault();setBusy(true);setError('');
      try{await save({cultivationTimezone:zone,cultivationTimezoneSource:source});}
      catch(e){setError((e as Error).message);}finally{setBusy(false);}
    }}>
      <TimezoneField value={zone} onChange={value=>{setZone(value);setSource('manual');}} kind="profile" disabled={busy}/>
      <p className="sc-field-help">{profile.cultivationTimezoneConfirmed?`Tersimpan · ${timezoneName(profile.cultivationTimezone!)}`:'Pilihan zona waktu belum dikonfirmasi.'}
        {' '}Jadwal baru mengikuti pilihan ini. Untuk mengubah jadwal lama, buka rencana atau jadwal Pet.</p>
      <div className="care-timezone-actions">
        {device&&<button className="sc-button sc-button-light" type="button" disabled={busy}
          onClick={()=>{setZone(device);setSource('device');}}>Pilih zona perangkat</button>}
        <button className="sc-button sc-button-primary" type="submit" disabled={busy||!zone.trim()}>Simpan zona waktu</button>
      </div>
      {error&&<p role="alert" className="status-note status-note--warning">{error}</p>}
    </form>;
}
