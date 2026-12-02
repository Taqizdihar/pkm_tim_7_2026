import {useState} from 'react';
import {Check,Clock3,Plus,Pencil} from 'lucide-react';
import type {Cultivation,InstanceSchedule} from '../../api/memberTypes.ts';
import type {CareSlot} from '../../data/care.ts';
import {PetDialogFrame,type PetMutation} from './PetDialogs.tsx';
import {petDescription} from './PetVisual.tsx';
import {JAKARTA_TIME_ZONE} from '../../utils/dateTime.ts';

const scheduleTimezoneLabel = new Intl.DateTimeFormat('id-ID',{timeZone:JAKARTA_TIME_ZONE,timeZoneName:'short'}).formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value || JAKARTA_TIME_ZONE;

export function InstanceScheduleItems({entries,today,onComplete,onEdit}:{entries:InstanceSchedule[];today:string;onComplete:(entry:InstanceSchedule)=>Promise<unknown>;onEdit?:(entry:InstanceSchedule)=>void}){
  const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
  const complete=async(entry:InstanceSchedule)=>{
    setBusy(entry.id);setError('');
    try {await onComplete(entry);}
    catch(e) {setError((e as Error).message);}
    finally {setBusy(null);}
  };
  return <div className="pet-schedule-list">{entries.map(s=>{
    const done=s.doneOn===today,blocked=s.petStatus!=='active'||!s.ownershipConfirmed;
    return <article key={s.id} className={`pet-schedule ${done?'is-done':''}`}>
      <span className="pet-schedule-time"><Clock3 size={18}/>{s.time}</span>
      <div className="pet-schedule-copy"><h3>{s.actionLabel} · {s.nickname}</h3><p>{s.speciesName} · {s.quantity.toLocaleString('id-ID')}</p><p>{s.enabled?'Setiap hari':'Nonaktif'}</p>{blocked&&<small>{s.petStatus==='archived'?'Pet diarsipkan':'Pet perlu dikonfirmasi'}</small>}</div>
      <div className="pet-schedule-actions">
        {s.enabled&&<button type="button" className="app-button app-button--secondary" disabled={blocked} aria-disabled={done||!!busy}
          onClick={()=>{if(!done&&!busy)void complete(s);}}>{done?<><Check size={17}/>Selesai</>:busy===s.id?'Menyimpan…':'Sudah dirawat'}</button>}
        {onEdit&&<button className="icon-button" aria-label={`Ubah jadwal ${s.actionLabel} ${s.nickname}`} onClick={()=>onEdit(s)}><Pencil size={18}/></button>}
      </div>
    </article>;
  })}{error&&<p role="alert" className="status-note status-note--warning">{error}</p>}</div>;
}
export function PetSchedules({pets,schedules,today,ready,initialPetId,onManage,onComplete,mutate}:{pets:Cultivation[];schedules:InstanceSchedule[];today:string;ready:boolean;initialPetId?:string;onManage:()=>void;onComplete:(entry:InstanceSchedule)=>Promise<unknown>;mutate:PetMutation}){
  const [filter,setFilter]=useState<'all'|'pending'|'done'|'disabled'>('all'),[petId,setPetId]=useState(initialPetId||''),[editor,setEditor]=useState<InstanceSchedule|'new'|null>(null);
  const active=schedules.filter(s=>s.enabled),doneCount=active.filter(s=>s.doneOn===today).length;
  const entries=schedules.filter(s=>(!petId||s.cultivationId===petId)&&(filter==='disabled'?!s.enabled:s.enabled&&(filter==='all'||(filter==='done'?s.doneOn===today:s.doneOn!==today))));
  const eligible=pets.filter(p=>p.status==='active'&&p.ownershipConfirmed&&p.species.careActions.length);
  return <main className="schedule-page app-content pet-schedules-page"><header className="page-heading"><div><h1>Jadwal perawatan</h1><p>{new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'long',timeZone:JAKARTA_TIME_ZONE}).format(new Date(`${today}T12:00:00Z`))} · {scheduleTimezoneLabel}</p></div><button className="app-button" data-tour="schedule.add" disabled={!ready||!eligible.length} onClick={()=>setEditor('new')}><Plus size={19} aria-hidden="true"/>Tambah jadwal</button></header>
    <div className="pet-schedule-summary"><strong>{doneCount} dari {active.length} jadwal aktif selesai</strong><p>Jadwal disimpan untuk masing-masing Pet. Notifikasi perangkat belum aktif.</p></div>
    {!ready?<p className="status-note status-note--warning">Pengelolaan Pet sedang disiapkan. Hubungi pengelola.</p>:<><button type="button" className="text-button pet-schedule-manage" onClick={onManage}>Buka Pet Saya</button>
    {!eligible.length&&<p className="status-note">Tambahkan atau konfirmasikan Pet aktif sebelum membuat jadwal.</p>}
    <label className="pet-filter-label" data-tour="schedule.pet-filter">Pet<select value={petId} onChange={e=>setPetId(e.target.value)}><option value="">Semua Pet</option>{pets.map(p=><option value={p.id} key={p.id}>{p.nickname} · {p.species.name}{p.locationLabel?` · ${p.locationLabel}`:''}</option>)}</select></label>
    <div className="schedule-filters" data-tour="schedule.status-filter" role="group" aria-label="Tampilkan jadwal">{([{id:'all',label:'Aktif'},{id:'pending',label:'Belum selesai'},{id:'done',label:'Selesai'},{id:'disabled',label:'Nonaktif'}] as const).map(f=><button key={f.id} className={filter===f.id?'is-active':''} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div>
    <section data-tour="schedule.activity-list" aria-label="Daftar jadwal">{entries.length?<InstanceScheduleItems entries={entries} today={today} onComplete={onComplete} onEdit={setEditor}/>:<div className="pet-empty"><h2>Belum ada jadwal sesuai pilihan</h2><p>Pilih Pet, perawatan, dan waktu untuk membangun rutinitas.</p></div>}</section></>}
    {editor&&<InstanceScheduleEditor key={editor==='new'?'new':editor.id} entry={editor==='new'?undefined:editor} pets={pets} initialPetId={petId} mutate={mutate} onClose={()=>setEditor(null)}/>}
  </main>;
}
function InstanceScheduleEditor({entry,pets,initialPetId,mutate,onClose}:{entry?:InstanceSchedule;pets:Cultivation[];initialPetId?:string;mutate:PetMutation;onClose:()=>void}){
  const eligible=pets.filter(p=>p.status==='active'&&p.ownershipConfirmed&&p.species.careActions.length),original=entry?pets.find(p=>p.id===entry.cultivationId):undefined;
  const [petId,setPetId]=useState(entry?.cultivationId||eligible.find(p=>p.id===initialPetId)?.id||eligible[0]?.id||''),[slot,setSlot]=useState<CareSlot|''>(entry?.slot||''),[time,setTime]=useState(entry?.time||'07:00'),[enabled,setEnabled]=useState(entry?.enabled??true),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pet=pets.find(p=>p.id===petId),action=pet?.species.careActions.find(a=>a.slot===slot)||pet?.species.careActions[0],blocked=!pet||pet.status!=='active'||!pet.ownershipConfirmed||!action;
  return <PetDialogFrame title={entry?'Ubah jadwal':'Tambah jadwal'} onClose={onClose} busy={busy}><form className="pet-form" onSubmit={async e=>{e.preventDefault();if(!action||blocked)return;setBusy(true);setError('');try{await mutate(`/schedules${entry?`/${entry.id}`:''}`,entry?'PATCH':'POST',{cultivation_id:petId,slot:action.slot,time,enabled},'Jadwal tersimpan.');onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
    <label>Pet<select required disabled={!!entry||busy} value={petId} onChange={e=>{setPetId(e.target.value);setSlot('');}}>{(original&&!eligible.some(p=>p.id===original.id)?[original,...eligible]:eligible).map(p=><option key={p.id} value={p.id}>{p.nickname} · {p.species.name}{p.locationLabel?` · ${p.locationLabel}`:''}</option>)}</select></label>{pet&&<p className="pet-help">{petDescription(pet)}</p>}
    <label>Perawatan<select required disabled={!!entry||busy} value={action?.slot||''} onChange={e=>setSlot(e.target.value as CareSlot)}>{pet?.species.careActions.map(a=><option value={a.slot} key={a.associationId}>{a.label}</option>)}</select></label><label>Waktu setiap hari ({scheduleTimezoneLabel})<input type="time" required disabled={busy} value={time} onChange={e=>setTime(e.target.value)}/></label>
    <label className="pet-check"><input type="checkbox" checked={enabled} disabled={busy||blocked} onChange={e=>setEnabled(e.target.checked)}/>Jadwal aktif</label>
    {blocked&&<p className="status-note">Pet atau tindakannya belum tersedia. Konfirmasikan Pet atau periksa katalog sebelum mengaktifkan jadwal.</p>}
    <div className="pet-button-row"><button className="app-button" disabled={busy||blocked}>{busy?'Menyimpan…':'Simpan jadwal'}</button>{entry&&<button type="button" className="app-button app-button--secondary" disabled={busy||!entry.enabled} onClick={async()=>{setBusy(true);try{await mutate(`/schedules/${entry.id}`,'PATCH',{enabled:false},'Jadwal dinonaktifkan.');onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Nonaktifkan jadwal</button>}</div>
    {error&&<p className="status-note status-note--warning" role="alert">{error}</p>}
  </form></PetDialogFrame>;
}
