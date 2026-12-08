import {useEffect,useState} from 'react';
import {ArrowLeft,NotebookPen,Users} from 'lucide-react';
import type {Cultivation,JournalActivity} from '../../api/memberTypes.ts';
import type {CareOccurrence,InspectionPage} from '../../api/careConditionTypes.ts';
import {memberApi} from '../../api/memberApi.ts';
import {actualTime} from './condition/presentation.ts';
import {PetVisual} from './PetVisual.tsx';

export function PetJournal({activities,pets,total,hasMore,onLoadMore,onBack,initialPetId,inspectionsReady,inspectionRevision,onOpenOccurrence}:{
  activities:JournalActivity[];pets:Cultivation[];total:number;hasMore:boolean;onLoadMore:()=>Promise<void>;onBack:()=>void;initialPetId?:string;
  inspectionsReady?:boolean;inspectionRevision?:number;onOpenOccurrence:(item:CareOccurrence)=>void;
}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[onlyPet,setOnlyPet]=useState(!!initialPetId);
  const visible=onlyPet?activities.filter(a=>a.entries.some(e=>e.cultivationId===initialPetId)):activities;
  const byId=new Map(pets.map(pet=>[pet.id,pet]));
  return <main className="schedule-page app-content"><header className="page-heading"><button className="icon-button" onClick={onBack} aria-label="Kembali ke beranda"><ArrowLeft/></button><div><h1>Jurnal perawatan</h1><p>Catatan kegiatan yang sudah dilakukan</p></div></header><p data-tour="journal.records">{activities.length} dari {total} kegiatan dimuat. Rawat Bersama ditampilkan sebagai satu kegiatan.</p>
    {initialPetId&&<label className="pet-check"><input type="checkbox" checked={onlyPet} onChange={e=>setOnlyPet(e.target.checked)}/>Tampilkan kegiatan Pet ini</label>}
    <div className="pet-journal-list">{visible.map(activity=>{const first=activity.entries[0],quantity=activity.representedQuantity,unit=first?.type==='tunas'?'tanaman':'ekor';
      const pet=first&&byId.get(first.cultivationId);
      return <article key={activity.id} className="pet-journal-entry"><div className="pet-journal-heading pet-record-identity">
      {pet && pet.species.slug===first.speciesSlug?<PetVisual pet={pet} compact/>:activity.batchId?<Users size={23} aria-hidden="true"/>:<NotebookPen size={23} aria-hidden="true"/>}
      <div><h2>{activity.batchId?'Rawat Bersama':first?.petName} · {activity.actionLabel}</h2><time dateTime={activity.createdAt}>{new Date(activity.createdAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})} WIB</time></div></div>
      {activity.batchId&&<p>{activity.entries.length} Pet · {quantity===null?'Jumlah saat perawatan tidak tercatat':`${quantity.toLocaleString('id-ID')} ${unit}`}</p>}
      {activity.batchId?<details><summary>Lihat {activity.entries.length} Pet yang dirawat</summary><ul>{activity.entries.map(e=><li key={e.id}><strong>{e.petName}</strong> · {e.speciesName}<br/>{e.quantity===null?'Jumlah saat perawatan tidak tercatat':`${e.quantity.toLocaleString('id-ID')} ${e.type==='tunas'?'tanaman':'ekor'}`}</li>)}</ul></details>:<p>{first?.speciesName} · {first?.quantity==null?'Jumlah saat perawatan tidak tercatat':`${first.quantity.toLocaleString('id-ID')} ${unit}`}</p>}
      {first?.note&&<p className="condition-note">{first.note}</p>}
      {first?.recordedAt&&first.performedAt&&Date.parse(first.recordedAt)-Date.parse(first.performedAt)>=60000&&
        <p className="pet-help">Disimpan {actualTime(first.recordedAt,'Asia/Jakarta',true)}</p>}
    </article>;})}</div>
    {!visible.length&&<div className="pet-empty"><h2>Belum ada catatan yang ditampilkan</h2><p>Setelah melakukan perawatan, catat melalui Rawat, Rawat Bersama, atau jadwal Pet Anda.</p></div>}
    {hasMore&&<button className="app-button app-button--secondary app-button--wide" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await onLoadMore();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{busy?'Memuat…':'Muat kegiatan sebelumnya'}</button>}{error&&<p role="alert">{error}</p>}
    {inspectionsReady&&<InspectionRecords key={`${onlyPet?initialPetId:'all'}:${inspectionRevision??0}`} cultivationId={onlyPet?initialPetId:undefined}
      onOpen={onOpenOccurrence}/>}
  </main>;
}

function InspectionRecords({cultivationId,onOpen}:{cultivationId?:string;onOpen:(item:CareOccurrence)=>void}) {
  const [items,setItems]=useState<CareOccurrence[]>([]),[total,setTotal]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [offset,setOffset]=useState(0),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    setBusy(true);setError('');
    const query=new URLSearchParams({offset:String(offset),...(cultivationId&&{cultivationId})});
    memberApi<InspectionPage>(`/member/care-inspections?${query}`)
      .then(data=>{if(active){setTotal(data.total);setItems(previous=>offset?[...previous.slice(0,offset),...data.items]:data.items);}})
      .catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[offset,cultivationId,retry]);
  return <section className="condition-surface" data-tour="journal.inspection-records">
    <h2>Catatan pemeriksaan</h2>
    {!items.length&&!busy&&!error&&<p>Belum ada pemeriksaan tercatat.</p>}
    {items.length>0&&<ul className="condition-items">{items.map(item=><li key={`inspection:${item.id}`}>
      <strong>{item.label} · {item.nickname}</strong>
      <p>{item.outcome==='checked-ok'?'Diperiksa · Tidak perlu tindakan':item.concernResolvedAt?'Sudah ditangani':'Perlu perhatian'}</p>
      {item.performedAt&&<time dateTime={item.performedAt}>{actualTime(item.performedAt,item.timezone,true)}</time>}
      {item.note&&<p className="condition-note">{item.note}</p>}
      {item.recordedAt&&item.performedAt&&Date.parse(item.recordedAt)-Date.parse(item.performedAt)>=60000&&
        <p className="pet-help">Disimpan {actualTime(item.recordedAt,item.timezone,true)}</p>}
      {item.canResolveConcern&&<button type="button" className="text-button" onClick={()=>onOpen(item)}>Tinjau laporan</button>}
    </li>)}</ul>}
    {busy&&<p role="status">Memuat pemeriksaan…</p>}
    {error&&<p role="alert">{error} <button type="button" className="text-button" onClick={()=>setRetry(value=>value+1)}>Coba lagi</button></p>}
    {!busy&&!error&&items.length<total&&<button type="button" className="app-button app-button--secondary" onClick={()=>setOffset(items.length)}>Muat pemeriksaan sebelumnya</button>}
  </section>;
}
