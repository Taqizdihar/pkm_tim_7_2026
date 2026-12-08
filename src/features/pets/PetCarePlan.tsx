import {useEffect,useRef,useState} from 'react';
import type {CareDefinition,CareMode,Cultivation,MemberCarePlan,MemberCareProfile} from '../../api/memberTypes.ts';
import type {CareSlot} from '../../data/care.ts';
import {memberApi,MemberApiError} from '../../api/memberApi.ts';
import {recurrenceLabel,TimezoneField,timezoneName} from '../care-planning/rules.tsx';
import {PetDialogFrame,type PetMutation} from './PetDialogs.tsx';

export const modeLabels:Record<CareMode,string>={inherit:'Jadwal bawaan',custom:'Jadwal sendiri',paused:'Dijeda'};
const growthStages = {seedling:'Bibit',vegetative:'Pertumbuhan daun atau batang',fruiting:'Pembentukan buah',
  juvenile:'Anakan atau benih ikan',growout:'Pembesaran',adult:'Dewasa',laying:'Produksi telur',other:'Lainnya'};
const contextGroups={
  tunas:[
    ['growingMedium','Media tumbuh',{soil:'Tanah',substrate:'Substrat',water:'Air',other:'Lainnya'}],
    ['growthStage','Tahap tumbuh',{seedling:growthStages.seedling,vegetative:growthStages.vegetative,fruiting:growthStages.fruiting,adult:'Tanaman dewasa',other:'Lainnya'}],
    ['cultivationMethod','Cara budidaya',{soil:'Media tanah',wet:'Budidaya basah',hydroponic:'Hidroponik',other:'Lainnya'}],
  ],
  koki:[
    ['pondType','Jenis kolam',{earthen:'Tanah',concrete:'Beton',lined:'Terpal',tank:'Bak',other:'Lainnya'}],
    ['growthStage','Tahap tumbuh',{juvenile:'Benih',growout:growthStages.growout,adult:growthStages.adult,other:'Lainnya'}],
    ['cultivationMethod','Cara budidaya',{biofloc:'Bioflok',conventional:'Konvensional',other:'Lainnya'}],
  ],
  kuning:[
    ['housingSystem','Sistem kandang',{coop:'Kandang',free_range:'Umbaran',other:'Lainnya'}],
    ['growthStage','Tahap tumbuh',{juvenile:'Anakan',adult:growthStages.adult,laying:growthStages.laying,other:'Lainnya'}],
    ['feedingSystem','Pemberian pakan',{manual:'Manual',feeder:'Wadah pakan otomatis',other:'Lainnya'}],
  ],
  ternak:[
    ['housingSystem','Sistem kandang',{coop:'Kandang',free_range:'Umbaran',other:'Lainnya'}],
    ['growthStage','Tahap tumbuh',{juvenile:'Anakan',adult:growthStages.adult,other:'Lainnya'}],
    ['feedingSystem','Pemberian pakan',{manual:'Manual',feeder:'Wadah pakan otomatis',other:'Lainnya'}],
  ],
} as const;

export const petPlanPath = (petId:string) => `/cultivations/${petId}/care-plan`;
export const fetchPetPlan = (petId:string) => memberApi<MemberCarePlan>(`/member${petPlanPath(petId)}`);

export function DefinitionList({definitions}:{definitions:CareDefinition[]}) {
  return <ul className="care-definitions">{definitions.map(d=><li key={d.key}>
    <strong>{d.label}</strong><small>{d.time} · {recurrenceLabel(d)} · {d.taskKind==='check'?'Pemeriksaan':'Perawatan langsung'}</small>
    {d.instructions&&<p>{d.instructions}</p>}
  </li>)}</ul>;
}

function Scope({profile}:{profile:MemberCareProfile}) {
  return <><p>{profile.applicability}</p>{profile.cultivationMethod&&<p>{profile.cultivationMethod}</p>}
    {profile.growthStage&&<p>{profile.growthStage}</p>}</>;
}

export function PetCarePlan({pet,initial,mutate,onClose,onCustom}:{pet:Cultivation;initial?:MemberCarePlan;
  mutate:PetMutation;onClose:()=>void;onCustom:(slot?:CareSlot)=>void}) {
  const [plan,setPlan]=useState(initial),[opening,setOpening]=useState(!initial),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [timezone,setTimezone]=useState(initial?.timezone??'Asia/Jakarta');
  const [context,setContext]=useState<Record<string,string>>(initial?.accepted?.context??{});
  const [acceptedReview,setAcceptedReview]=useState(false),[pendingMode,setPendingMode]=useState<{id:string;mode:CareMode}>();
  const acceptedHeading=useRef<HTMLHeadingElement>(null);
  const install=(value:MemberCarePlan)=>{
    setPlan(value);setTimezone(value.timezone);setContext(value.accepted?.context??{});setAcceptedReview(false);setPendingMode(undefined);
  };
  useEffect(()=>{
    if (initial) return;
    let active=true;
    fetchPetPlan(pet.id).then(value=>{if(active)install(value);}).catch(e=>{if(active)setError(e.message);})
      .finally(()=>{if(active)setOpening(false);});
    return ()=>{active=false;};
  },[pet.id,initial]);
  const refresh=async()=>install(await fetchPetPlan(pet.id));
  const send=async(path:string, method:'POST'|'PATCH'|'PUT', body:unknown, notice:string)=>{
    setBusy(true);setError('');
    try {await mutate(petPlanPath(pet.id)+path,method,body,notice);await refresh();}
    catch(e){
      setError((e as Error).message);
      if (e instanceof MemberApiError&&e.code==='CARE_PROFILE_CHANGED') await refresh().catch(()=>{});
    } finally {setBusy(false);}
  };
  const recommendation=plan?.recommendation,accepted=plan?.accepted;
  useEffect(()=>{
    const heading=acceptedHeading.current;
    if(!heading)return;
    heading.closest('.garden-dialog-content')?.scrollTo({top:0});
  },[accepted?.id]);
  const contextFields=pet.species.type?contextGroups[pet.species.type]:[];
  const contextValues=Object.fromEntries(Object.entries(context).filter(([,value])=>value));
  const active=pet.status==='active'&&pet.ownershipConfirmed;
  return <PetDialogFrame title={`Rencana perawatan · ${pet.nickname}`} busy={busy} onClose={onClose}>
    {opening&&<p role="status">Memuat jadwal…</p>}
    {error&&<p role="alert" className="status-note status-note--warning">{error}</p>}
    {plan&&<>
      {accepted&&<section className="care-plan-section">
        <h3 ref={acceptedHeading}>Jadwal bawaan · Versi {accepted.version}</h3>
        <p>Mulai {accepted.effectiveFrom.split('-').reverse().join('/')} · {timezoneName(accepted.timezone)}</p>
        <Scope profile={accepted}/>
        {active&&<details><summary>Lihat kegiatan bawaan</summary><DefinitionList definitions={plan.defaults}/></details>}
      </section>}
      {recommendation&&<section className="care-plan-section care-recommendation" data-tour="pet-detail.recommended-plan">
        <h3>{accepted?'Rekomendasi versi baru':'Jadwal rekomendasi tersedia'}</h3>
        <p>Gunakan jadwal ini atau sesuaikan dengan rutinitas Anda.</p>
        <Scope profile={recommendation}/>
        <DefinitionList definitions={recommendation.definitions}/>
      </section>}
      {!accepted&&!recommendation&&<p>{pet.species.additional?'Belum ada jadwal bawaan untuk jenis ini. Anda bisa membuat jadwal sendiri.':'Belum ada jadwal rekomendasi untuk jenis ini.'}</p>}
      {active&&(accepted||recommendation)&&<form className="pet-form care-plan-section" onSubmit={event=>{
        event.preventDefault();
        if(recommendation&&acceptedReview)void send('/accept','POST',{profileId:recommendation.id,confirmed:true,timezone,context:contextValues},'Jadwal rekomendasi digunakan.');
        else if(accepted)void send('/context','PATCH',{timezone,context:contextValues},'Pengaturan rencana tersimpan.');
      }}>
        <TimezoneField value={timezone} onChange={setTimezone} kind="plan" disabled={busy}/>
        <p className="pet-help">Zona ini mengatur jam jadwal bawaan. Jadwal sendiri menyimpan zona waktunya masing-masing.</p>
        <details>
          <summary>Konteks budidaya (opsional)</summary>
          <div className="care-context-fields">{contextFields.map(([key,label,values])=><label key={key}>{label}
            <select value={context[key]??''} disabled={busy} onChange={e=>setContext(previous=>({...previous,[key]:e.target.value}))}>
              <option value="">Belum ditentukan</option>
              {Object.entries(values).map(([value,name])=><option key={value} value={value}>{name}</option>)}
            </select>
          </label>)}</div>
        </details>
        {recommendation&&<label className="pet-check"><input type="checkbox" disabled={busy} checked={acceptedReview}
          onChange={e=>setAcceptedReview(e.target.checked)}/>Gunakan versi {recommendation.version} untuk Pet ini</label>}
        <div className="pet-button-row">
          {recommendation&&<button type="submit" className="app-button" data-tour="pet-detail.accept-plan" disabled={busy||!acceptedReview}>Gunakan jadwal rekomendasi</button>}
          {accepted&&<button type={recommendation?'button':'submit'} className="app-button app-button--secondary" disabled={busy||!timezone.trim()}
            onClick={recommendation?()=>void send('/context','PATCH',{timezone,context:contextValues},'Pengaturan rencana tersimpan.'):undefined}>Simpan pengaturan</button>}
          {recommendation&&<button type="button" className="app-button app-button--secondary" data-tour="pet-detail.custom-plan"
            disabled={busy} onClick={()=>onCustom()}>Atur sendiri</button>}
          {recommendation&&<button type="button" className="app-button app-button--secondary" onClick={onClose} disabled={busy}>Nanti saja</button>}
        </div>
      </form>}
      {active&&<section className="care-plan-section">
        <h3>Jadwal per tindakan</h3>
        <ul className="care-mode-list">{plan.actions.map(action=>{
          const label=action.mode==='inherit'&&!plan.defaults.some(d=>d.speciesCareActionId===action.id)?'Belum diatur':modeLabels[action.mode];
          return <li key={action.id}>
            <label>{action.label}<small>{label}</small>
              <select disabled={busy} value={pendingMode?.id===action.id?pendingMode.mode:action.mode}
                onChange={e=>setPendingMode({id:action.id,mode:e.target.value as CareMode})}>
                <option value="inherit">Jadwal bawaan</option><option value="custom">Jadwal sendiri</option><option value="paused">Dijeda</option>
              </select>
            </label>
            {pendingMode?.id===action.id&&pendingMode.mode!==action.mode&&<div className="care-mode-confirm">
              {pendingMode.mode==='inherit'&&<p>Jadwal sendiri untuk tindakan ini akan dinonaktifkan.</p>}
              {pendingMode.mode==='paused'&&<p>Perawatan tetap dilakukan sesuai kebutuhan.</p>}
              <button className="app-button app-button--secondary" type="button" disabled={busy}
                onClick={()=>void send(`/actions/${action.id}`,'PUT',{mode:pendingMode.mode},'Jadwal tindakan diubah.')}>Simpan pilihan</button>
            </div>}
            {action.mode==='custom'&&<button type="button" className="text-button" disabled={busy} onClick={()=>onCustom(action.slot)}>Tambah jadwal {action.label.toLocaleLowerCase('id-ID')}</button>}
          </li>;
        })}</ul>
        {!recommendation&&<button type="button" className="app-button app-button--secondary" data-tour="pet-detail.custom-plan"
          disabled={busy} onClick={()=>onCustom()}>Atur sendiri</button>}
      </section>}
    </>}
  </PetDialogFrame>;
}
