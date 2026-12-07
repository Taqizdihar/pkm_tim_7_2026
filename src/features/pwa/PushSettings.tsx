import {useId,useState} from 'react';
import {BellRing, ChevronRight, Smartphone, X} from 'lucide-react';
import {Dialog} from '../../components/ui/Dialog.tsx';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';
import type {PushDevice} from './pushClient.ts';
import type {PushSettings} from './usePushSettings.ts';
import './pushSettings.css';

const deviceName=(device:PushDevice)=>device.label&&device.label!=='Perangkat ini'?device.label:
  [device.platform,device.browser].filter(Boolean).join(' · ')||'Perangkat terdaftar';

export function DeviceNotificationSetting({settings}: {settings:PushSettings}) {
  const {busy,currentDevice,feedback,loadError,online,permission,problem,status}=settings;
  const [label,setLabel]=useState('');
  const labelId=useId();
  return <div className="sc-preference-row push-setting" data-tour="profile.device-notifications">
    <span className="sc-row-icon" aria-hidden="true"><BellRing size={21}/></span>
    <div className="sc-preference-copy push-setting-copy">
      <strong>Notifikasi perangkat</strong>
      <small data-tour="push.status">{status}</small>
      <p data-tour="push.permission">{permission==='denied'
        ?'Ubah izin notifikasi melalui pengaturan browser atau perangkat.'
        :'Izinkan pemberitahuan untuk menerima pengingat perawatan di perangkat ini.'}</p>
      {settings.canActivate&&<details className="push-device-name">
        <summary>Beri nama perangkat (opsional)</summary>
        <form className="field" onSubmit={event=>event.preventDefault()}>
          <label htmlFor={labelId}>Nama perangkat</label>
          <input id={labelId} value={label} onChange={event=>setLabel(event.target.value)} maxLength={60} autoComplete="off"
            disabled={busy} placeholder="Contoh Laptop rumah"/>
        </form>
      </details>}
      <div className="push-actions">
        {settings.canActivate&&<button className="sc-button sc-button-primary" type="button" data-tour="push.activate"
          disabled={busy} onClick={()=>settings.activate(label)}>Aktifkan notifikasi perangkat</button>}
        {currentDevice&&<button className="sc-button sc-button-light" type="button" data-tour="push.deactivate"
          disabled={busy||!online} onClick={()=>settings.deactivate(currentDevice.id)}>Nonaktifkan di perangkat ini</button>}
        {settings.testAvailable&&<button className="sc-button sc-button-light" type="button" data-tour="push.test-notification"
          disabled={busy} onClick={settings.sendTest}>Kirim notifikasi uji</button>}
        {loadError&&online&&<button className="text-button" type="button" onClick={()=>void settings.refresh()}>Coba lagi</button>}
      </div>
      {busy&&<p role="status">Memproses pengaturan perangkat…</p>}
      {feedback&&<p role="status">{feedback}</p>}
      {problem&&<p className="push-setting-error" role="alert">{problem}</p>}
    </div>
  </div>;
}

export function PushDevicesEntry({settings,onEnableReminders}: {settings:PushSettings;onEnableReminders:()=>Promise<void>}) {
  const demo=useTutorialScene()?.panel==='push-devices';
  const [open,setOpen]=useState(false);
  const [confirmation,setConfirmation]=useState<PushDevice>();
  const close=()=>{setOpen(false);setConfirmation(undefined);};
  const registered=settings.devices.filter(device=>device.active);
  const showInstallation=settings.standalone&&!registered.some(device=>device.current);
  return <>
    <button type="button" data-tour="profile.push-devices" onClick={()=>{setOpen(true);void settings.refresh();}}>
      <Smartphone size={21} aria-hidden="true"/>
      <span><strong>Kelola perangkat</strong><small>Lihat perangkat yang terhubung ke akun ini</small></span>
      <ChevronRight size={18} aria-hidden="true"/>
    </button>
    {(open||demo)&&<Dialog onClose={close} labelledBy="push-devices-heading" className="sc-dialog push-devices-dialog">
      <div className="sc-dialog-heading"><h2 id="push-devices-heading">Perangkat terhubung</h2>
        <button type="button" className="sc-icon-button" aria-label="Tutup daftar perangkat" onClick={close}><X size={21}/></button>
      </div>
      <div data-tour="push.device-list">
        {!!registered.length&&<ul className="push-device-list">
          {registered.map(device=><li key={device.id}>
            <div><strong>{device.current?'Perangkat ini':deviceName(device)}</strong>
              {device.current&&<p>{deviceName(device)}</p>}
              {device.lastConfirmedAt&&<p>Aktivasi terakhir {new Intl.DateTimeFormat('id-ID',{dateStyle:'medium'}).format(new Date(device.lastConfirmedAt))}</p>}
            </div>
            <button type="button" className="sc-button sc-button-light" disabled={!settings.online||settings.busy}
              aria-label={`Nonaktifkan ${device.current?'perangkat ini':deviceName(device)}`} onClick={()=>setConfirmation(device)}>Nonaktifkan</button>
          </li>)}
        </ul>}
        {showInstallation&&<div className="push-installation">
          <Smartphone size={21} aria-hidden="true"/>
          <div><strong>Perangkat ini</strong><p>Dewi Sri terpasang</p></div>
        </div>}
        {!settings.online&&<p role="status">Sambungkan perangkat ke internet untuk memperbarui daftar.</p>}
        {settings.online&&!registered.some(device=>device.current)&&<p>
          {settings.canActivate?'Aktifkan notifikasi untuk menghubungkan perangkat ini ke akun Anda.'
            : settings.permission==='denied'?'Ubah izin notifikasi melalui pengaturan browser atau perangkat.'
            : settings.status}
        </p>}
        {settings.loadError&&settings.online&&<p role="status">Daftar perangkat belum dapat diperbarui. <button type="button"
          className="text-button" onClick={()=>void settings.refresh()}>Coba lagi</button></p>}
        {!demo&&<div className="push-actions">
          {settings.canActivate&&<button type="button" className="sc-button sc-button-primary" disabled={settings.busy}
            onClick={()=>settings.activate()}>Aktifkan notifikasi perangkat</button>}
          {settings.canEnableReminders&&<EnableReminders onEnable={onEnableReminders}/>}
        </div>}
        {confirmation&&<div className="push-revoke">
          <p>Hentikan pengiriman ke {confirmation.current?'perangkat ini':deviceName(confirmation)}? Izin di browser tetap dikelola melalui pengaturan perangkat.</p>
          <div className="push-actions">
            <button type="button" className="sc-button sc-button-light" onClick={()=>setConfirmation(undefined)}>Batal</button>
            <button type="button" className="sc-button sc-button-primary" disabled={!settings.online||settings.busy}
              onClick={()=>{settings.deactivate(confirmation.id);setConfirmation(undefined);}}>Hentikan pengiriman</button>
          </div>
        </div>}
        {settings.feedback&&<p role="status">{settings.feedback}</p>}
        {settings.problem&&<p className="push-setting-error" role="alert">{settings.problem}</p>}
      </div>
    </Dialog>}
  </>;
}

function EnableReminders({onEnable}: {onEnable:()=>Promise<void>}) {
  const [saving,setSaving]=useState(false);
  return <button type="button" className="sc-button sc-button-light" disabled={saving}
    onClick={()=>{setSaving(true);void onEnable().finally(()=>setSaving(false));}}>Aktifkan pengingat perawatan</button>;
}
