import {useEffect,useState} from 'react';
import {Check,Clock3,Plus,Pencil} from 'lucide-react';
import type {CareDefinition,CareRule,Cultivation,InstanceSchedule,MemberCarePlan} from '../../api/memberTypes.ts';
import type {CareOccurrence} from '../../api/careConditionTypes.ts';
import {memberApi} from '../../api/memberApi.ts';
import {OccurrenceList} from './condition/OccurrenceList.tsx';
import {todayOccurrences} from './condition/presentation.ts';
import type {CareSlot} from '../../data/care.ts';
import {PetDialogFrame,type PetMutation} from './PetDialogs.tsx';
import {petDescription} from './PetVisual.tsx';
import {fetchPetPlan} from './PetCarePlan.tsx';
import {defaultRule,GraceFields,localDay,longDate,recurrenceLabel,RuleFields,TimezoneField,timezoneLabel} from '../care-planning/rules.tsx';
import {JAKARTA_TIME_ZONE} from '../../utils/dateTime.ts';

const effective = (entry:InstanceSchedule)=>entry.effective??entry.enabled;
export const scheduleDone = (entry:InstanceSchedule,today:string)=>entry.rule?.taskKind!=='check'&&entry.doneOn===(entry.localDay??today);
const availableToday=(entry:InstanceSchedule)=>effective(entry)&&(entry.eligibleToday??true);

export function InstanceScheduleItems({entries,today,onComplete,onEdit}:{entries:InstanceSchedule[];today:string;
  onComplete?:(entry:InstanceSchedule)=>Promise<unknown>;onEdit?:(entry:InstanceSchedule)=>void}){
  const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
  const complete=async(entry:InstanceSchedule)=>{
    setBusy(entry.id);setError('');
    try {await onComplete?.(entry);}
    catch(e) {setError((e as Error).message);}
    finally {setBusy(null);}
  };
  return <div className="pet-schedule-list">{entries.map(s=>{
    const done=scheduleDone(s,today),blocked=s.petStatus!=='active'||!s.ownershipConfirmed;
    const check=s.rule?.taskKind==='check',active=effective(s);
    return <article key={s.id} className={`pet-schedule ${done?'is-done':''}`}>
      <span className="pet-schedule-time"><Clock3 size={18}/>{s.time}{s.timezone&&<small>{timezoneLabel(s.timezone)}</small>}</span>
      <div className="pet-schedule-copy"><h3>{s.rule?.label||s.actionLabel} · {s.nickname}</h3>
        <p>{s.speciesName} · {s.quantity.toLocaleString('id-ID')}</p>
        <p>{s.phase9b?'Jadwal sendiri · ':''}{s.rule?recurrenceLabel(s.rule):'Setiap hari'}{active?'':' · Dijeda'}</p>
        {check&&<small>Pemeriksaan kondisi</small>}{s.rule?.instructions&&<p>{s.rule.instructions}</p>}
        {blocked&&<small>{s.petStatus==='archived'?'Pet diarsipkan':'Pet perlu dikonfirmasi'}</small>}
      </div>
      <div className="pet-schedule-actions">
        {onComplete&&active&&!check&&(s.canComplete??true)&&<button type="button" className="app-button app-button--secondary" disabled={blocked} aria-disabled={done||!!busy}
          onClick={()=>{if(!done&&!busy)void complete(s);}}>{done?<><Check size={17}/>Selesai</>:busy===s.id?'Menyimpan…':'Sudah dirawat'}</button>}
        {onEdit&&<button className="icon-button" aria-label={`Ubah jadwal ${s.rule?.label||s.actionLabel} ${s.nickname}`} onClick={()=>onEdit(s)}><Pencil size={18}/></button>}
      </div>
    </article>;
  })}{error&&<p role="alert" className="status-note status-note--warning">{error}</p>}</div>;
}

function DefaultScheduleItems({entries,pets}:{entries:CareDefinition[];pets:Cultivation[]}) {
  const names=new Map(pets.map(p=>[p.id,p.nickname]));
  return <div className="pet-schedule-list">{entries.map(d=><article key={d.key} className="pet-schedule">
    <span className="pet-schedule-time"><Clock3 size={18}/>{d.time}<small>{timezoneLabel(d.timezone)}</small></span>
    <div className="pet-schedule-copy"><h3>{d.label} · {names.get(d.cultivationId)}</h3>
      <p>Jadwal bawaan · {recurrenceLabel(d)}</p>
      <small>{d.taskKind==='check'?'Pemeriksaan kondisi':'Perawatan langsung'}</small>
      {d.instructions&&<p>{d.instructions}</p>}
    </div>
  </article>)}</div>;
}

export function PetSchedules({pets,schedules,defaults=[],plans=[],timezone=JAKARTA_TIME_ZONE,today,ready,planning=false,initialPetId,
  startEditor=false,initialSlot,onManage,onPlan,onComplete,mutate,agenda,conditionStatus,stale,evaluatedAt,onOpenOccurrence}:{
  pets:Cultivation[];schedules:InstanceSchedule[];defaults?:CareDefinition[];plans?:{cultivationId:string;timezone:string}[];
  timezone?:string;today:string;ready:boolean;planning?:boolean;
  initialPetId?:string;startEditor?:boolean;initialSlot?:CareSlot;onManage:()=>void;onPlan:(pet:Cultivation)=>void;
  onComplete:(entry:InstanceSchedule)=>Promise<unknown>;mutate:PetMutation;
  agenda?:CareOccurrence[];conditionStatus?:'absent'|'incompatible'|'ready';stale?:boolean;evaluatedAt?:string;
  onOpenOccurrence:(item:CareOccurrence)=>void;
}){
  const [filter,setFilter]=useState<'all'|'pending'|'done'|'disabled'>('all'),[petId,setPetId]=useState(initialPetId||'');
  const [editor,setEditor]=useState<InstanceSchedule|'new'|null>(startEditor?'new':null);
  const [source,setSource]=useState('');
  const [activityFilter,setActivityFilter]=useState<'all'|'pending'|'done'>('all');
  const eligible=pets.filter(p=>p.status==='active'&&p.ownershipConfirmed&&p.species.careActions.length);
  const focused=eligible.find(p=>p.id===petId);
  const scoped=schedules.filter(s=>!petId||s.cultivationId===petId);
  const directToday=scoped.filter(s=>availableToday(s)&&s.rule?.taskKind!=='check');
  const entries=source==='default'?[]:scoped.filter(s=>filter==='disabled'?!effective(s):
    effective(s)&&(filter==='all'||(s.rule?.taskKind!=='check'&&availableToday(s)&&(filter==='done')===scheduleDone(s,today))));
  const defaultEntries=filter==='all'&&source!=='custom'?defaults.filter(d=>!petId||d.cultivationId===petId):[];
  const summaryZone=focused ? plans.find(p=>p.cultivationId===focused.id)?.timezone??scoped.find(s=>effective(s))?.timezone??timezone : timezone;
  const summaryDate=evaluatedAt?localDay(new Date(evaluatedAt),summaryZone):summaryZone===JAKARTA_TIME_ZONE?today:localDay(new Date(),summaryZone);
  const agendaForPet=(agenda??[]).filter(item=>!petId||item.cultivationId===petId);
  const dated=todayOccurrences(agendaForPet);
  const visibleToday=dated.filter(item=>activityFilter==='all'||(item.state==='completed')===(activityFilter==='done'));
  const otherActionable=agendaForPet.filter(item=>!item.isToday&&item.isActionable&&item.state==='open'&&item.status==='overdue');
  const sourceFilter=planning&&<label className="pet-filter-label" data-tour="schedule.source-filter">Sumber jadwal<select value={source}
      onChange={e=>{setSource(e.target.value);if(e.target.value==='default')setFilter('all');}}>
      <option value="">Semua sumber</option><option value="default">Jadwal bawaan</option><option value="custom">Jadwal sendiri</option>
    </select></label>;
  const definitions=<>
    {agenda&&sourceFilter}
    {source!=='default'&&<div className="schedule-filters" data-tour="schedule.status-filter" role="group" aria-label="Tampilkan jadwal">
      {(agenda?([{id:'all',label:'Aktif'},{id:'disabled',label:'Nonaktif'}] as const):
        ([{id:'all',label:'Aktif'},{id:'pending',label:'Belum selesai'},{id:'done',label:'Selesai'},{id:'disabled',label:'Nonaktif'}] as const))
        .map(f=><button key={f.id} className={filter===f.id?'is-active':''} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}</button>)}
    </div>}
    <section className="schedule-definition-lists" data-tour="schedule.activity-list" aria-label="Daftar jadwal">
      {defaultEntries.length>0&&<DefaultScheduleItems entries={defaultEntries} pets={pets}/>}
      {entries.length>0&&<InstanceScheduleItems entries={entries} today={today} onComplete={agenda||conditionStatus==='incompatible'?undefined:onComplete}
        onEdit={conditionStatus==='incompatible'?undefined:setEditor}/>}
      {!entries.length&&!defaultEntries.length&&<div className="pet-empty"><h2>Belum ada jadwal sesuai pilihan</h2><p>Pilih Pet, perawatan, dan waktu untuk membangun rutinitas.</p></div>}
    </section>
  </>;
  return <main className="schedule-page app-content pet-schedules-page">
    <header className="page-heading"><div><h1>Jadwal</h1><p>{longDate(summaryDate)} · {timezoneLabel(summaryZone)}</p></div>
      <button className="app-button" aria-label="Tambah jadwal" data-tour="schedule.add" disabled={!ready||!eligible.length||conditionStatus==='incompatible'} onClick={()=>setEditor('new')}>
        <Plus size={19} aria-hidden="true"/>Tambah
      </button>
    </header>
    {!agenda&&directToday.length>0&&<p className="pet-schedule-summary"><strong>{directToday.filter(s=>scheduleDone(s,today)).length} dari {directToday.length} perawatan langsung selesai hari ini</strong></p>}
    {conditionStatus==='absent'&&<p className="pet-help">Kegiatan berbasis tanggal menunggu pembaruan database.</p>}
    {conditionStatus==='incompatible'&&<p className="status-note status-note--warning">Pencatatan jadwal menunggu perbaikan database.</p>}
    {!ready?<p className="status-note status-note--warning">Pengelolaan Pet sedang disiapkan. Hubungi pengelola.</p>:<>
      {!eligible.length&&<div className="status-note"><p>Tambahkan atau konfirmasikan Pet aktif sebelum membuat jadwal.</p><button type="button" className="text-button" onClick={onManage}>Buka Pet Saya</button></div>}
      <div className="schedule-plan-filters">
        <label className="pet-filter-label" data-tour="schedule.pet-filter">Pet<select value={petId} onChange={e=>setPetId(e.target.value)}>
          <option value="">Semua Pet</option>{pets.map(p=><option value={p.id} key={p.id}>{p.nickname} · {p.species.name}{p.locationLabel?` · ${p.locationLabel}`:''}</option>)}
        </select></label>
        {!agenda&&sourceFilter}
      </div>
      {agenda&&<>
        <section className="occurrence-section" data-tour="schedule.occurrence-list" aria-labelledby="schedule-occurrences-title">
          <h2 id="schedule-occurrences-title">Jadwal hari ini</h2>
          <p>{dated.filter(item=>item.state==='completed').length} dari {dated.length} kegiatan selesai</p>
          {stale&&<p className="pet-help">Catatan terakhir · Menunggu sambungan</p>}
          <div className="schedule-filters" role="group" aria-label="Status kegiatan">
            {(['all','pending','done'] as const).map((value,i)=><button key={value} type="button" aria-pressed={activityFilter===value}
              className={activityFilter===value?'is-active':''} onClick={()=>setActivityFilter(value)}>{['Semua','Belum selesai','Selesai'][i]}</button>)}
          </div>
          {visibleToday.length>0?<OccurrenceList items={visibleToday} onOpen={onOpenOccurrence}/>:<p>Belum ada kegiatan sesuai pilihan.</p>}
        </section>
        {otherActionable.length>0&&activityFilter!=='done'&&<section className="occurrence-section" aria-label="Kegiatan sebelumnya">
          <h2>Kegiatan sebelumnya yang belum tercatat</h2><OccurrenceList items={otherActionable} onOpen={onOpenOccurrence}/></section>}
        <PastOccurrences key={petId||'all'} cultivationId={petId} referenceDate={summaryDate} evaluatedAt={evaluatedAt} onOpen={onOpenOccurrence}/>
      </>}
      {planning&&focused&&<section className={agenda?'condition-surface':''}>
        {agenda&&<h2>Rencana dan rekomendasi</h2>}
        <button type="button" className="text-button schedule-plan-link" onClick={()=>onPlan(focused)}>Atur rencana perawatan {focused.nickname}</button>
      </section>}
      {agenda?<details className="condition-surface condition-adherence" data-tour="schedule.manage-definitions"><summary>Kelola jadwal</summary>{definitions}</details>:definitions}
    </>}
    {editor&&<InstanceScheduleEditor key={editor==='new'?'new':editor.id} entry={editor==='new'?undefined:editor} pets={pets} initialPetId={petId}
      initialSlot={editor==='new'?initialSlot:undefined} accountTimezone={timezone} planning={planning} mutate={mutate} onClose={()=>setEditor(null)}/>}
  </main>;
}

function PastOccurrences({cultivationId,referenceDate,evaluatedAt,onOpen}:{
  cultivationId:string;referenceDate:string;evaluatedAt?:string;onOpen:(item:CareOccurrence)=>void;
}) {
  const [date,setDate]=useState(''),[requested,setRequested]=useState<{date:string}>(),[items,setItems]=useState<CareOccurrence[]>();
  const [pending,setPending]=useState(false),[incomplete,setIncomplete]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    if(!requested)return;
    let alive=true;
    setPending(true);setError('');
    const query=new URLSearchParams({from:requested.date,to:requested.date,...(cultivationId&&{cultivationId})});
    memberApi<{items:CareOccurrence[];historyIncomplete:boolean}>(`/member/care-occurrences?${query}`)
      .then(result=>{if(alive){setItems(result.items);setIncomplete(result.historyIncomplete);}})
      .catch(e=>{if(alive)setError(e.message);})
      .finally(()=>{if(alive)setPending(false);});
    return ()=>{alive=false;};
  },[requested,cultivationId,evaluatedAt]);
  return <details className="condition-surface condition-adherence"><summary>Cari jadwal sebelumnya</summary>
    <form className="pet-form" onSubmit={e=>{e.preventDefault();setItems(undefined);setRequested({date});}}>
      <label>Tanggal jadwal<input type="date" max={referenceDate} value={date} required onChange={e=>setDate(e.target.value)}/></label>
      <button type="submit" className="app-button app-button--secondary" disabled={pending}>Tampilkan kegiatan</button>
    </form>
    {pending&&<p role="status">Memuat kegiatan…</p>}
    {incomplete&&<p className="pet-help">Sebagian riwayat masih disiapkan.</p>}
    {error&&<p role="alert">{error}</p>}
    {items&&(items.length?<OccurrenceList items={items} onOpen={onOpen}/>:<p>Belum ada kegiatan untuk tanggal ini.</p>)}
  </details>;
}

function InstanceScheduleEditor({entry,pets,initialPetId,initialSlot,accountTimezone,planning,mutate,onClose}:{
  entry?:InstanceSchedule;pets:Cultivation[];initialPetId?:string;initialSlot?:CareSlot;accountTimezone:string;
  planning:boolean;mutate:PetMutation;onClose:()=>void;
}){
  const eligible=pets.filter(p=>p.status==='active'&&p.ownershipConfirmed&&p.species.careActions.length);
  const original=entry?pets.find(p=>p.id===entry.cultivationId):undefined;
  const [petId,setPetId]=useState(entry?.cultivationId||eligible.find(p=>p.id===initialPetId)?.id||eligible[0]?.id||'');
  const [slot,setSlot]=useState<CareSlot|''>(entry?.slot||initialSlot||''),[rule,setRule]=useState(entry?.rule??{...defaultRule(),time:entry?.time??'07:00'});
  const [timezone,setTimezone]=useState(entry?.timezone??accountTimezone),[enabled,setEnabled]=useState(entry?.enabled??true);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[plan,setPlan]=useState<MemberCarePlan>();
  const [ruleEdited,setRuleEdited]=useState(false),[timezoneEdited,setTimezoneEdited]=useState(false);
  const pet=pets.find(p=>p.id===petId),action=pet?.species.careActions.find(a=>a.slot===slot)||pet?.species.careActions[0];
  const blocked=!pet||pet.status!=='active'||!pet.ownershipConfirmed||!action;
  useEffect(()=>{
    if (!planning||entry||!petId) return;
    let active=true;
    fetchPetPlan(petId).then(value=>{if(active)setPlan(value);}).catch(()=>{});
    return ()=>{active=false;};
  },[entry,petId,planning]);
  const preset=plan?.defaults.find(item=>item.speciesCareActionId===action?.associationId);
  const currentRule=!entry&&!ruleEdited&&preset ? {
    label:preset.label,time:preset.time,taskKind:preset.taskKind,recurrence:preset.recurrence,
    weekdaysMask:preset.weekdaysMask,intervalDays:preset.intervalDays,graceMinutes:preset.graceMinutes,
    priority:preset.priority,instructions:preset.instructions,
  } : rule;
  const currentTimezone=!entry&&!timezoneEdited ? plan?.timezone??accountTimezone : timezone;
  const effectiveDate=currentRule.effectiveFrom??localDay(new Date(),safeZone(currentTimezone,accountTimezone));
  const changeRule=(changes:Partial<CareRule>)=>{
    const resetLabel=changes.taskKind&&changes.taskKind!==currentRule.taskKind;
    setRule({...currentRule,...(resetLabel?{label:'',instructions:''}:{}),...changes});setRuleEdited(true);
  };
  const invalidWeek=currentRule.recurrence==='weekly'&&!currentRule.weekdaysMask;
  return <PetDialogFrame title={entry?'Ubah jadwal':'Tambah jadwal'} onClose={onClose} busy={busy}>
    <form className="pet-form" onSubmit={async e=>{
      e.preventDefault();if(!action||blocked||invalidWeek)return;
      setBusy(true);setError('');
      const {time,...rest}=currentRule;
      const {effectiveFrom,...metadata}=rest;
      const needsRule=planning&&(!entry||ruleEdited||timezoneEdited);
      const body={cultivation_id:petId,slot:action.slot,time,enabled,...(needsRule?{rule:{...metadata,...(timezoneEdited?{timezone:currentTimezone}:{}),
        ...(effectiveFrom||currentRule.recurrence!=='daily'?{effectiveFrom:effectiveDate}:{})}}:{})};
      try{await mutate(`/schedules${entry?`/${entry.id}`:''}`,entry?'PATCH':'POST',body,'Jadwal tersimpan.');onClose();}
      catch(e){setError((e as Error).message);}finally{setBusy(false);}
    }}>
      <fieldset className="care-schedule-fields" disabled={busy}>
        <label>Pet<select required disabled={!!entry} value={petId} onChange={e=>{setPetId(e.target.value);setSlot('');setPlan(undefined);setRule(defaultRule());setRuleEdited(false);setTimezoneEdited(false);}}>
          {(original&&!eligible.some(p=>p.id===original.id)?[original,...eligible]:eligible).map(p=><option key={p.id} value={p.id}>{p.nickname} · {p.species.name}</option>)}
        </select></label>
        {pet&&<p className="pet-help">{petDescription(pet)}</p>}
        <label>Perawatan<select required disabled={!!entry} value={action?.slot||''} onChange={e=>{setSlot(e.target.value as CareSlot);setRule(defaultRule());setRuleEdited(false);}}>
          {pet?.species.careActions.map(a=><option value={a.slot} key={a.associationId}>{a.label}</option>)}
        </select></label>
        {planning?<>
          <RuleFields rule={{...currentRule,effectiveFrom:effectiveDate}} member anchor onChange={changeRule}/>
          {invalidWeek&&<p className="status-note" role="alert">Pilih setidaknya satu hari.</p>}
          {currentRule.taskKind==='check'&&<p className="pet-help">Pemeriksaan dapat dilihat di jadwal. Pencatatan hasil pemeriksaan belum tersedia.</p>}
          <details className="care-schedule-advanced"><summary>Pengaturan tambahan</summary>
            <div className="care-context-fields">
              <label>Nama kegiatan (opsional)<input value={currentRule.label} maxLength={160} onChange={e=>changeRule({label:e.target.value})}/></label>
              <TimezoneField value={currentTimezone} onChange={value=>{setTimezone(value);setTimezoneEdited(true);}} kind="schedule"/>
              <GraceFields rule={currentRule} member onChange={changeRule}/>
            </div>
          </details>
        </>:<label>Waktu setiap hari ({timezoneLabel(entry?.timezone??JAKARTA_TIME_ZONE)})<input type="time" required
          value={currentRule.time} onChange={e=>changeRule({time:e.target.value})}/></label>}
        <label className="pet-check"><input type="checkbox" checked={enabled} disabled={blocked} onChange={e=>setEnabled(e.target.checked)}/>Jadwal aktif</label>
      </fieldset>
      {blocked&&<p className="status-note">Pet atau tindakannya belum tersedia. Konfirmasikan Pet atau periksa katalog sebelum mengaktifkan jadwal.</p>}
      <div className="pet-button-row">
        <button className="app-button" data-tour="schedule.submit" disabled={busy||blocked||invalidWeek}>{busy?'Menyimpan…':'Simpan jadwal'}</button>
        {entry&&entry.enabled&&<button type="button" className="app-button app-button--secondary" disabled={busy} onClick={async()=>{
          setBusy(true);setError('');
          try{await mutate(`/schedules/${entry.id}`,'PATCH',{enabled:false},'Jadwal dinonaktifkan.');onClose();}
          catch(e){setError((e as Error).message);}finally{setBusy(false);}
        }}>Nonaktifkan jadwal</button>}
      </div>
      {error&&<p className="status-note status-note--warning" role="alert">{error}</p>}
    </form>
  </PetDialogFrame>;
}

function safeZone(value:string,fallback:string) {
  try {new Intl.DateTimeFormat('en',{timeZone:value});return value;}
  catch {return fallback;}
}
