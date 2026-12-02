import {useState} from 'react';
import {Check} from 'lucide-react';
import type {CareOccurrence,CareOutcome} from '../../../api/careConditionTypes.ts';
import type {Cultivation} from '../../../api/memberTypes.ts';
import {MemberApiError} from '../../../api/memberApi.ts';
import {primePetAudio} from '../../../utils/audioEffects.ts';
import {PetDialogFrame,useRequestId,type PetMutation} from '../PetDialogs.tsx';
import {PetPreview} from '../PetPlayback.tsx';
import {canAnimateOwnedPet,type CareReaction,type TakeCareReaction} from '../careAnimation.ts';
import {CareRecordingFields,newRecording,recordingPayload} from './CareRecordingFields.tsx';
import {actualTime,occurrenceLabels} from './presentation.ts';

const inspectionCopy:Record<string,{prompt:string;ok:string}>={
  siram:{prompt:'Bagaimana kondisi media tanam?',ok:'Masih cukup lembap'},
  beri_minum:{prompt:'Bagaimana ketersediaan air minum?',ok:'Air bersih masih tersedia'},
  ganti_air:{prompt:'Bagaimana kondisi air kolam?',ok:'Kondisi sudah diperiksa dan tidak perlu tindakan'},
  beri_makan:{prompt:'Bagaimana hasil pemeriksaan pakan?',ok:'Pakan sudah diperiksa dan tidak perlu tindakan'},
};

export function OccurrenceDialog({item,pet,sound,mutate,takeReaction,onClose,onPhoto,evaluatedAt}:{
  item:CareOccurrence;pet:Cultivation;sound:boolean;mutate:PetMutation;takeReaction:TakeCareReaction;
  onClose:()=>void;onPhoto:()=>void;evaluatedAt?:string;
}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
  const [outcome,setOutcome]=useState<CareOutcome|''>(item.taskKind==='direct'?'care-performed':'');
  const [confirmed,setConfirmed]=useState(false),[recording,setRecording]=useState(()=>
    item.isToday?newRecording():{...newRecording(),mode:'past' as const,date:item.localDate});
  const [allowUnscheduled,setAllowUnscheduled]=useState(false);
  const [reaction,setReaction]=useState<CareReaction>();
  const requestId=useRequestId();
  const inspection=item.taskKind==='check',concern=item.outcome==='checked-concern'&&!item.concernResolvedAt;
  const action=pet.species.careActions.find(a=>a.associationId===item.speciesCareActionId);
  const labels=inspectionCopy[item.actionCode]??{prompt:'Bagaimana hasil pemeriksaan Anda?',ok:'Sudah diperiksa dan tidak perlu tindakan'};
  const target=`/care-occurrences/${item.id}`;
  const send=async(body:Record<string,unknown>,resolve=false)=>{
    setError('');setBusy(true);
    const id=requestId(body);
    if(!resolve&&outcome==='care-performed'&&canAnimateOwnedPet(pet))primePetAudio(sound);
    const notice=resolve?'Laporan ditandai sudah ditangani.':outcome==='checked-concern'?'Hasil pemeriksaan dan perhatian tercatat.':outcome==='checked-ok'?'Pemeriksaan tercatat.':'Perawatan tercatat.';
    try{
      const result=await mutate(`${target}/${resolve?'resolve-concern':'complete'}`,'POST',{...body,client_event_id:id},notice);
      setReaction(takeReaction(result,id,pet.id,undefined,pet.visualState));
      setSaved(allowUnscheduled&&result.careResult?.unscheduledCareCount?'Perawatan tercatat di jurnal. Kegiatan terjadwal tetap terbuka.':notice);
    }catch(e){
      if(outcome==='care-performed'&&e instanceof MemberApiError&&e.code==='OCCURRENCE_TOO_EARLY')setAllowUnscheduled(true);
      setError((e as Error).message);
    }finally{setBusy(false);}
  };
  return <PetDialogFrame title={item.label} busy={busy} onClose={onClose}>
    <div className="condition-surface"><strong>{pet.nickname}</strong><p>{actualTime(item.dueAt,item.timezone,true)}</p>
      {item.instructions&&!concern&&<p>{item.instructions}</p>}</div>
    {saved?<><p className="status-note" role="status"><Check size={18}/>{saved}</p>
      {reaction&&<PetPreview pet={pet} event={reaction.event} sound={sound}/>}
      {outcome==='checked-concern'&&<button type="button" className="app-button app-button--secondary" onClick={onPhoto}>Tanya Tani</button>}
      <button type="button" className="app-button" onClick={onClose}>Selesai</button>
    </>:concern?<form className="pet-form" onSubmit={e=>{e.preventDefault();if(confirmed)void send({confirmed:true},true);}}>
      <p>Perlu perhatian · Dilaporkan saat pemeriksaan.</p>{item.note&&<p className="condition-note">{item.note}</p>}
      {item.performedAt&&<p className="pet-help">Diperiksa {actualTime(item.performedAt,item.timezone,true)}</p>}
      {item.canResolveConcern&&<><label className="pet-check" data-tour="care.confirmation"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>Saya sudah menangani hal yang dilaporkan.</label>
        <button type="submit" className="app-button" disabled={!confirmed||busy}>Tandai sudah ditangani</button></>}
      <button type="button" className="app-button app-button--secondary" disabled={busy} onClick={onPhoto}>Tanya Tani</button>
    </form>:!item.canComplete?<div className="pet-form">
      <p>{occurrenceLabels[item.status]}</p>
      {item.performedAt&&<p>Dicatat sebagai dilakukan {actualTime(item.performedAt,item.timezone,true)}.</p>}
      {item.concernResolvedAt&&<p>Laporan sudah ditangani.</p>}
      {item.status==='cancelled'&&<p>Jadwal berubah atau kegiatan ini dibatalkan.</p>}
      {pet.status==='archived'&&<p>Pet ini sudah diarsipkan.</p>}
      <button type="button" className="app-button app-button--secondary" onClick={onClose}>Tutup</button>
    </div>:<form className="pet-form" data-tour="care.complete-occurrence" onSubmit={e=>{
      e.preventDefault();if(!outcome||!confirmed)return;
      void send({outcome,confirmed:true,...recordingPayload(recording),...(allowUnscheduled&&{allow_unscheduled:true})});
    }}>
      <fieldset className="care-schedule-fields" disabled={busy}>
        {inspection?<fieldset className="inspection-outcomes" data-tour="care.inspection-outcome">
          <legend>{labels.prompt}</legend>
          {([{value:'checked-ok',label:labels.ok},...(action?[{value:'care-performed',label:`Sudah melakukan: ${action.label}`}]:[]),
            {value:'checked-concern',label:'Perlu perhatian'}] as {value:CareOutcome;label:string}[]).map(choice=>
            <label className="pet-check" key={choice.value}><input type="radio" name="inspection-outcome" value={choice.value} required
              checked={outcome===choice.value} onChange={()=>{setOutcome(choice.value);setConfirmed(false);setAllowUnscheduled(false);setError('');}}/>{choice.label}</label>)}
        </fieldset>:<p>Apakah Anda sudah melakukan perawatan ini?</p>}
        <CareRecordingFields value={recording} onChange={value=>{setRecording(value);setAllowUnscheduled(false);setError('');}}
          timezone={item.timezone} evaluatedAt={evaluatedAt} inspection={inspection&&outcome!=='care-performed'}/>
        <label className="pet-check" data-tour="care.confirmation"><input required type="checkbox" checked={confirmed}
          onChange={e=>setConfirmed(e.target.checked)}/>
          {inspection&&outcome!=='care-performed'?'Saya sudah melakukan pemeriksaan ini.':'Saya sudah melakukan perawatan ini.'}</label>
      </fieldset>
      <div className="pet-button-row"><button className="app-button" disabled={busy||!confirmed||!outcome}>
        {allowUnscheduled?'Catat di jurnal saja':inspection&&outcome!=='care-performed'?'Catat pemeriksaan':'Sudah, catat perawatan'}</button>
        <button type="button" className="app-button app-button--secondary" disabled={busy} onClick={onClose}>Kembali</button></div>
    </form>}
    {error&&<p className="status-note status-note--warning" role="alert">{error}</p>}
  </PetDialogFrame>;
}
