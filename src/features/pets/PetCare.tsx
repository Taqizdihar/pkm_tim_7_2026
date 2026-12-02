import {useState} from 'react';
import {Check,Users} from 'lucide-react';
import type {Cultivation} from '../../api/memberTypes.ts';
import {primePetAudio} from '../../utils/audioEffects.ts';
import {PetDialogFrame,useRequestId,type PetMutation} from './PetDialogs.tsx';
import {PetVisual,petDescription,quantityLabel} from './PetVisual.tsx';
import {PetPreview} from './PetPlayback.tsx';
import {canAnimateOwnedPet,type CareReaction,type TakeCareReaction} from './careAnimation.ts';
import {CareRecordingFields,newRecording,recordingPayload} from './condition/CareRecordingFields.tsx';
import {useTutorialScene} from '../tutorial/tutorialScene.ts';

export function IndividualCare({pet,sound,takeReaction,mutate,onClose,onReview,timezone,evaluatedAt}:{
  pet:Cultivation;sound:boolean;takeReaction:TakeCareReaction;mutate:PetMutation;onClose:()=>void;onReview:()=>void;
  timezone?:string;evaluatedAt?:string;
}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');const requestId=useRequestId();
  const [reaction,setReaction]=useState<CareReaction>();
  const [pendingPlantState,setPendingPlantState]=useState<string>();
  const tutorial=useTutorialScene();
  const [actionToRecord,setActionToRecord]=useState<Cultivation['species']['careActions'][number] | undefined>(
    tutorial?.panel==='care-confirmation'?pet.species.careActions[0]:undefined);
  const [recording,setRecording]=useState(newRecording),[confirmed,setConfirmed]=useState(false);
  const animated=canAnimateOwnedPet(pet);
  const record=async(action:Cultivation['species']['careActions'][number])=>{
    if(animated)primePetAudio(sound);
    if(animated&&pet.species.type==='tunas')setPendingPlantState(pet.visualState);
    setBusy(true);setError('');
    const payload={slot:action.slot,...(timezone&&{confirmed:true,...recordingPayload(recording)})},id=requestId(payload);
    try {
      const result=await mutate(`/cultivations/${pet.id}/care-actions`,'POST',{...payload,client_event_id:id},'Perawatan tercatat.');
      setReaction(takeReaction(result,id,pet.id,undefined,pet.visualState));
      setSaved(action.label);
    } catch(e) {setError((e as Error).message);}
    finally {setBusy(false);setPendingPlantState(undefined);}
  };
  return <PetDialogFrame title={`Rawat ${pet.nickname}`} busy={busy} onClose={onClose}>
    {animated&&<PetPreview pet={pendingPlantState===undefined?pet:{...pet,visualState:pendingPlantState}} sound={sound} event={reaction?.event}/>}
    <div className={animated?'pet-care-caption':'pet-form-species'}>{!animated&&<PetVisual pet={pet} compact/>}<p>{petDescription(pet)}{pet.locationLabel&&<><br/>{pet.locationLabel}</>}</p></div>
    {!pet.ownershipConfirmed?<><p>Catatan lama ini belum dikonfirmasi. Tinjau identitas dan kepemilikannya terlebih dahulu.</p><button className="app-button" onClick={onReview}>Tinjau Pet</button></>
    :saved?<><p className="status-note" role="status"><Check size={20}/> {saved} berhasil dicatat.</p>
      <div className="pet-button-row pet-care-success"><button className="app-button" autoFocus onClick={onClose}>Selesai</button><button className="app-button app-button--secondary" onClick={()=>{requestId.reset();setReaction(undefined);setSaved('');setActionToRecord(undefined);setRecording(newRecording());setConfirmed(false);}}>Catat kegiatan baru</button></div></>
    :actionToRecord&&timezone?<form className="pet-form" onSubmit={e=>{e.preventDefault();if(confirmed)void record(actionToRecord);}}>
      <h3>{actionToRecord.label}</h3>
      <fieldset className="care-schedule-fields" disabled={busy}>
        <CareRecordingFields value={recording} onChange={setRecording} timezone={timezone} evaluatedAt={evaluatedAt}/>
        <label className="pet-check" data-tour="care.confirmation"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Saya sudah melakukan perawatan ini.</label>
      </fieldset>
      <div className="pet-button-row"><button className="app-button" disabled={busy||!confirmed}>Catat perawatan</button>
        <button type="button" className="app-button app-button--secondary" disabled={busy} onClick={()=>{setActionToRecord(undefined);setConfirmed(false);setError('');}}>Pilih tindakan lain</button></div>
    </form>
    :<><p>Catat setelah perawatan benar-benar dilakukan.{pet.petMode==='group'&&<> Satu catatan berlaku untuk seluruh {quantityLabel(pet)}.</>}</p>
      <div className="pet-care-actions" data-tour="care.action-list">{pet.species.careActions.map(action=><button type="button" className="pet-care-button" key={action.associationId} disabled={busy} onClick={()=>timezone?setActionToRecord(action):void record(action)}><strong>{timezone?action.label:`Sudah ${action.label.toLocaleLowerCase('id-ID')}`}</strong><span>{action.description||'Simpan catatan perawatan ini'}</span></button>)}</div>
      {!pet.species.careActions.length&&<p>Jenis ini belum memiliki tindakan perawatan. Hubungi pengelola katalog.</p>}
    </>}
    {error&&<p className="status-note status-note--warning" role="alert">{error}</p>}
  </PetDialogFrame>;
}
export function BulkCare({pets,initialSpecies,visiblePet,sound,takeReaction,limit,mutate,onClose,conditionReady,timezoneFor,evaluatedAt}:{
  pets:Cultivation[];initialSpecies?:string;visiblePet?:Cultivation;sound:boolean;takeReaction:TakeCareReaction;limit:number;mutate:PetMutation;onClose:()=>void;
  conditionReady?:boolean;timezoneFor?:(pet:Cultivation)=>string;evaluatedAt?:string;
}){
  const eligible=pets.filter(p=>p.status==='active'&&p.ownershipConfirmed&&p.species.careActions.length);
  const species=[...new Map(eligible.map(p=>[p.species.id,p.species])).values()];
  const [speciesId,setSpeciesId]=useState(species.find(s=>s.id===initialSpecies)?.id||species[0]?.id||''),[selected,setSelected]=useState<string[]>([]),[actionId,setActionId]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');const requestId=useRequestId();
  const [reaction,setReaction]=useState<CareReaction>();
  const [recording,setRecording]=useState(newRecording),[matched,setMatched]=useState<{complete:number;unscheduled:number}>();
  const scoped=eligible.filter(p=>p.species.id===speciesId),descriptor=species.find(s=>s.id===speciesId),action=descriptor?.careActions.find(a=>a.id===actionId)||descriptor?.careActions[0];
  const represented=scoped.filter(p=>selected.includes(p.id)).reduce((n,p)=>n+p.quantity,0),unit=descriptor?.type==='tunas'?'tanaman':'ekor';
  const zones=[...new Set(scoped.filter(p=>selected.includes(p.id)).map(p=>timezoneFor?.(p)??'Asia/Jakarta'))];
  const record=async()=>{
    if(!action)return;
    const representative=visiblePet
      ? scoped.find(p=>p.id===visiblePet.id&&selected.includes(p.id))
      : scoped.find(p=>p.species.type==='tunas'&&selected.includes(p.id)&&canAnimateOwnedPet(p));
    if(canAnimateOwnedPet(representative))primePetAudio(sound);
    setBusy(true);setError('');
    const payload={cultivation_ids:[...selected].sort(),care_action_id:action.id,confirmed,
      ...(conditionReady&&recordingPayload(recording))},id=requestId(payload);
    try {
      const result=await mutate('/cultivations/bulk-care','POST',{...payload,client_event_id:id},'Rawat Bersama tercatat.');
      const saved=result.careResult;
      setReaction(takeReaction(result,id,representative?.id,1,representative?.visualState));
      setSuccess(saved?.representedQuantity==null?'Rawat Bersama tercatat.':
        `${saved.affectedPetCount} Pet, mewakili ${saved.representedQuantity.toLocaleString('id-ID')} ${unit}, berhasil dicatat.`);
      if(saved?.completedOccurrenceCount!==undefined)setMatched({complete:saved.completedOccurrenceCount,unscheduled:saved.unscheduledCareCount??0});
    } catch(e) {setError((e as Error).message);}
    finally {setBusy(false);}
  };
  return <PetDialogFrame title="Rawat Bersama" onClose={onClose} busy={busy}>{success?<>
      <p className="status-note" role="status"><Check/>{success}</p>
      {matched&&<p>{matched.complete} kegiatan terjadwal selesai. {matched.unscheduled} catatan di luar jadwal.</p>}
      {reaction&&<><PetPreview pet={pets.find(p=>p.id===reaction.pet.id)??reaction.pet} sound={sound} event={reaction.event}/><p>{reaction.pet.nickname!==reaction.pet.species.name&&<><strong>{reaction.pet.nickname}</strong> · </>}{petDescription(reaction.pet)}</p></>}
      <button className="app-button" autoFocus onClick={onClose}>Selesai</button>
    </>:<form className="pet-form" onSubmit={e=>{e.preventDefault();void record();}}>
      <p>Pilih Pet sejenis yang sudah Anda rawat. Satu kegiatan bersama dihitung satu kali dalam perjalanan tani.</p>
      {!eligible.length?<p>Tambahkan atau konfirmasikan Pet aktif dengan tindakan perawatan terlebih dahulu.</p>:<><label>Jenis budidaya<select disabled={busy} value={speciesId} onChange={e=>{setSpeciesId(e.target.value);setSelected([]);setActionId('');setConfirmed(false);}}>{species.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Perawatan<select disabled={busy} value={action?.id||''} onChange={e=>{setActionId(e.target.value);setConfirmed(false);}}>{descriptor?.careActions.map(a=><option key={a.associationId} value={a.id}>{a.label}</option>)}</select></label>
      <div className="pet-select-heading" data-tour="care.bulk-selection"><strong>Pilih Pet</strong><button type="button" className="text-button" disabled={busy||scoped.length>limit} onClick={()=>{setSelected(selected.length===scoped.length?[]:scoped.map(p=>p.id));setConfirmed(false);}}>{selected.length===scoped.length?'Batal pilih semua':'Pilih semua jenis ini'}</button></div>
      <div className="pet-bulk-list">{scoped.map(p=><label key={p.id} className="pet-check pet-bulk-choice"><input type="checkbox" checked={selected.includes(p.id)} disabled={busy||(!selected.includes(p.id)&&selected.length>=limit)} onChange={e=>{setSelected(prev=>e.target.checked?[...prev,p.id]:prev.filter(id=>id!==p.id));setConfirmed(false);}}/><PetVisual pet={p} compact/><span><strong>{p.nickname}</strong><small>{petDescription(p)}</small><small>{p.locationLabel||'Lokasi belum diisi'}</small></span></label>)}</div>
      <p className="pet-bulk-summary" aria-live="polite"><Users size={21}/><span><strong>{selected.length} Pet dipilih</strong><br/>Mewakili {represented.toLocaleString('id-ID')} {unit}</span></p><p className="pet-help">Maksimal {limit} Pet per kegiatan. Pet arsip dan Pet yang belum dikonfirmasi tidak disertakan.</p>
      {conditionReady&&zones.length>0&&<fieldset className="care-schedule-fields" disabled={busy}>
        <CareRecordingFields value={recording} onChange={setRecording} timezone={zones[0]} otherTimezones={zones.slice(1)} evaluatedAt={evaluatedAt}/>
      </fieldset>}
      <label className="pet-check" data-tour={conditionReady?'care.confirmation':undefined}><input required type="checkbox" disabled={busy||!selected.length} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>Saya sudah melakukan {action?.label.toLocaleLowerCase('id-ID')} untuk semua Pet yang dipilih.</span></label>
      <button className="app-button app-button--wide" data-tour="care.bulk-confirmation" disabled={busy||!selected.length||!confirmed}>{busy?'Menyimpan…':`Catat ${action?.label.toLocaleLowerCase('id-ID')||'perawatan'} bersama`}</button></>}
      {error&&<p className="status-note status-note--warning" role="alert">{error}</p>}
    </form>}</PetDialogFrame>;
}
