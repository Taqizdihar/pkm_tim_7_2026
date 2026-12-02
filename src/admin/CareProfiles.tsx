import {useEffect,useState} from 'react';
import {ArrowLeft,Sprout} from 'lucide-react';
import type {CareRule} from '../api/memberTypes.ts';
import {defaultRule,GraceFields,recurrenceLabel,RuleFields} from '../features/care-planning/rules.tsx';
import {api} from './api.ts';
import './care-profiles.css';

type Status = 'draft'|'published'|'retired';
const statuses = {draft:'Draf',published:'Terbit',retired:'Dipensiunkan'};
interface Version {id:string;version:number;title:string;status:Status;templateCount:number}
interface SpeciesRow {id:string;name:string;category:string;thumbnail:string|null;versions:Version[]}
interface Overview {counts:Record<'species'|'withProfiles'|'withoutProfiles'|'published'|'drafts',number>;species:SpeciesRow[]}
interface Source {title:string;organization:string;url:string;applicability:string;reviewNote:string;reviewStatus?:string}
interface Template extends CareRule {ruleKey:string;speciesCareActionId:string;enabled:boolean}
interface Content {
  title:string;applicability:string;reviewNote:string;
  sources:{cultivationMethod:string;growthStage:string;references:Source[]};
  templates:Template[];
}
interface Action {id:string;label:string}
interface Detail extends Content {id:string;status:Status;version:number;actions:Action[];findings:string[]}

const newSource = ():Source => ({title:'',organization:'',url:'',applicability:'',reviewNote:''});
const newContent = (species:SpeciesRow):Content=>({title:`Perawatan ${species.name}`,applicability:'',reviewNote:'',
  sources:{cultivationMethod:'',growthStage:'',references:[]},templates:[]});
const counts = {species:'Jenis dalam katalog',withProfiles:'Jenis dengan standar',published:'Standar terbit',
  drafts:'Draf ditinjau',withoutProfiles:'Jenis tanpa standar'};
const activeVersion = (species:SpeciesRow) => species.versions.find(v=>v.status==='published') ?? species.versions.find(v=>v.status==='draft');
const path='/care-profiles';

export function CareProfiles() {
  const [overview,setOverview]=useState<Overview>();
  const [selected,setSelected]=useState<string>();
  const [entry,setEntry]=useState<{detail?:Detail;actions:Action[];content:Content}>();
  const [query,setQuery]=useState(''),[filter,setFilter]=useState(''),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const species=overview?.species.find(item=>item.id===selected);
  const reload=async()=>setOverview(await api(path));
  useEffect(()=>{void reload().catch(e=>setError(e.message));},[]);
  const run=async (operation:()=>Promise<void>)=>{
    setBusy(true);setError('');setNotice('');
    try{await operation();}catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  const read=async (item:SpeciesRow,key?:string)=>{
    if (!key) {
      setEntry({actions:await api(`${path}/species/${item.id}/actions`),content:newContent(item)});
      setSelected(item.id);return;
    }
    const detail:Detail=await api(`${path}/${key}`);
    const {title,applicability,reviewNote,sources,templates}=detail;
    const content={title,applicability,reviewNote,sources,templates:templates.map(t=>{
      const {ruleKey,speciesCareActionId,label,taskKind,recurrence,time,weekdaysMask,intervalDays,graceMinutes,priority,reasonCode,instructions,enabled}=t;
      return {ruleKey,speciesCareActionId,label,taskKind,recurrence,time,weekdaysMask,intervalDays,graceMinutes,priority,reasonCode,instructions,enabled};
    })};
    setEntry({detail,actions:detail.actions,content});setSelected(item.id);
  };
  const rows=overview?.species.filter(item=>{
    const matches=[item.name,item.category].some(text=>text.toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID').trim()));
    return matches&&(!filter||(filter==='missing'?!item.versions.length:item.versions.some(v=>v.status===filter)));
  })??[];
  return <div className="care-admin">
    <div className="admin-page-heading"><div><h1>Standar Perawatan</h1><p>Kelola rekomendasi jadwal untuk setiap jenis budidaya.</p></div></div>
    {error&&<p className="admin-error" role="alert">{error}</p>}{notice&&<p className="admin-success" role="status">{notice}</p>}
    {!overview&&!error&&<p role="status">Memuat standar perawatan…</p>}
    {species&&entry?<section className="admin-editor">
      <button className="admin-back" type="button" disabled={busy} onClick={()=>{setSelected(undefined);setEntry(undefined);setError('');setNotice('');}}>
        <ArrowLeft size={18}/>Kembali ke daftar
      </button>
      <ProfileEditor key={entry.detail?.id??`new-${species.id}`} species={species} {...entry} busy={busy}
        onOpen={key=>void run(()=>read(species,key))}
        onSave={content=>run(async()=>{
          const key=entry.detail?.id;
          const saved=await api(key?`${path}/${key}`:path,key?'PATCH':'POST',key?content:{...content,speciesId:species.id});
          await Promise.all([reload(),read(species,saved.id)]);
          setNotice('Draf tersimpan.');
        })}
        onLifecycle={operation=>run(async()=>{
          const saved=await api(`${path}/${entry.detail!.id}/${operation}`,'POST',operation==='clone'?{}:{confirmed:true});
          await Promise.all([reload(),read(species,saved.id)]);
          setNotice(operation==='publish'?'Standar diterbitkan.':operation==='retire'?'Standar dipensiunkan.':'Draf versi baru dibuat.');
        })}/>
    </section>:overview&&<>
      <dl className="admin-stats">{Object.entries(overview.counts).map(([key,value])=><div key={key}><dt>{counts[key as keyof typeof counts]}</dt><dd>{value}</dd></div>)}</dl>
      <section className="admin-panel">
        <div className="admin-fields care-admin-filters">
          <label>Cari jenis<input type="search" value={query} onChange={e=>setQuery(e.target.value)} /></label>
          <label>Status<select value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">Semua</option><option value="draft">Draf</option><option value="published">Terbit</option><option value="missing">Belum tersedia</option>
          </select></label>
        </div>
        <ul className="care-admin-list">{rows.map(item=>{
          const current=filter==='draft'?item.versions.find(v=>v.status==='draft'):activeVersion(item);
          const history=item.versions.length>0;
          return <li key={item.id}>
            <span className="care-admin-thumb">{item.thumbnail?<img src={item.thumbnail} alt="" width={60} height={60} loading="lazy"/>:<Sprout aria-hidden="true"/>}</span>
            <div><strong>{item.name}</strong><small>{item.category}</small></div>
            <div><strong>{current?`Versi ${current.version} · ${statuses[current.status]}`:'Belum tersedia'}</strong>
              <small>{current?`${current.templateCount} kegiatan`:history?'Riwayat tersedia':'Belum ada standar'}</small></div>
            <button className="secondary" disabled={busy} onClick={()=>void run(()=>read(item,current?.id??item.versions[0]?.id))}>
              {current?.status==='draft'?'Edit draf':history?'Lihat standar':'Buat draf'}<span className="sr-only"> {item.name}</span>
            </button>
          </li>;
        })}</ul>{!rows.length&&<p>Tidak ada jenis yang sesuai dengan pilihan.</p>}
      </section>
    </>}
  </div>;
}

function ProfileEditor({species,detail,actions,content,busy,onOpen,onSave,onLifecycle}:{
  species:SpeciesRow;detail?:Detail;actions:Action[];content:Content;busy:boolean;onOpen:(id:string)=>void;
  onSave:(content:Content)=>Promise<void>;onLifecycle:(operation:'clone'|'publish'|'retire')=>Promise<void>;
}) {
  const [draft,setDraft]=useState(content),[confirmed,setConfirmed]=useState(false),[preview,setPreview]=useState(false);
  useEffect(()=>{setDraft(content);setConfirmed(false);},[content]);
  const editable=!detail||detail.status==='draft';
  const dirty=JSON.stringify(content)!==JSON.stringify(draft);
  const merge=(changes:Partial<Content>)=>{setConfirmed(false);setDraft(previous=>({...previous,...changes}));};
  const templates=(next:Template[])=>merge({templates:next});
  const changeTemplate=(index:number,changes:Partial<Template>)=>templates(draft.templates.map((t,i)=>i===index?{...t,...changes}:t));
  const move=(from:number,to:number)=>{
    const next=[...draft.templates];
    next.splice(to,0,next.splice(from,1)[0]);templates(next);
  };
  const invalidWeek=draft.templates.some(t=>t.recurrence==='weekly'&&!t.weekdaysMask);
  return <>
    <h2>{species.name} {detail?`· Versi ${detail.version} · ${statuses[detail.status]}`:'· Draf baru'}</h2>
    {species.versions.length>0&&<details className="care-admin-section"><summary>Riwayat versi</summary><ul className="care-version-list">{species.versions.map(v=><li key={v.id}>
      <button className="secondary" type="button" disabled={busy||v.id===detail?.id} onClick={()=>onOpen(v.id)}>Versi {v.version} · {statuses[v.status]}</button>
    </li>)}</ul></details>}
    <form onSubmit={e=>{e.preventDefault();if(editable&&!invalidWeek)void onSave(draft);}}>
      <fieldset className="care-admin-section" disabled={busy||!editable}>
        <legend>Informasi umum</legend>
        <div className="admin-fields">
          <label>Judul<input required maxLength={160} value={draft.title} onChange={e=>merge({title:e.target.value})}/></label>
          <label>Catatan penerapan<textarea maxLength={3000} value={draft.applicability} onChange={e=>merge({applicability:e.target.value})}/></label>
          <label>Metode budidaya<textarea maxLength={3000} value={draft.sources.cultivationMethod} onChange={e=>merge({sources:{...draft.sources,cultivationMethod:e.target.value}})}/></label>
          <label>Tahap pertumbuhan<textarea maxLength={3000} value={draft.sources.growthStage} onChange={e=>merge({sources:{...draft.sources,growthStage:e.target.value}})}/></label>
          <label>Catatan peninjauan<textarea maxLength={3000} value={draft.reviewNote} onChange={e=>merge({reviewNote:e.target.value})}/></label>
        </div>
      </fieldset>
      <fieldset className="care-admin-section" disabled={busy||!editable}>
        <legend>Referensi</legend>
        {draft.sources.references.map((source,index)=><div className="care-admin-card" key={index}>
          <div className="admin-fields">{([
            ['title','Judul','text',250],['organization','Organisasi','text',200],['url','URL','url',500],
            ['applicability','Konteks penerapan','text',3000],['reviewNote','Catatan tinjauan sumber','text',3000],
          ] as const).map(([field,label,type,maxLength])=><label key={field}>{label}
            <input required={field==='title'||field==='url'} type={type} maxLength={maxLength} value={source[field]}
              onChange={e=>merge({sources:{...draft.sources,references:draft.sources.references.map((s,i)=>i===index?{...s,[field]:e.target.value}:s)}})}/>
          </label>)}</div>
          {/^(https?):\/\//i.test(source.url)&&<p><a href={source.url} target="_blank" rel="noopener noreferrer">Buka sumber {index+1}</a></p>}
          {editable&&<button type="button" className="secondary" onClick={()=>merge({sources:{...draft.sources,references:draft.sources.references.filter((_,i)=>i!==index)}})}>Hapus referensi {index+1}</button>}
        </div>)}
        {editable&&<button type="button" className="secondary" disabled={draft.sources.references.length>=30} onClick={()=>merge({sources:{...draft.sources,references:[...draft.sources.references,newSource()]}})}>Tambah referensi</button>}
      </fieldset>
      <fieldset className="care-admin-section" disabled={busy||!editable}>
        <legend>Kegiatan bawaan</legend>
        {draft.templates.map((t,index)=><div className="care-admin-card" key={t.ruleKey}>
          <h3>{t.label||'Kegiatan baru'}</h3>
          <div className="admin-fields">
            <label>Tindakan<select required value={t.speciesCareActionId} onChange={e=>changeTemplate(index,{speciesCareActionId:e.target.value})}>
              {!actions.some(a=>a.id===t.speciesCareActionId)&&<option value={t.speciesCareActionId}>Tindakan nonaktif</option>}
              {actions.map(a=><option value={a.id} key={a.id}>{a.label}</option>)}
            </select></label>
            <label>Nama kegiatan<input required maxLength={160} value={t.label} onChange={e=>changeTemplate(index,{label:e.target.value})}/></label>
            <RuleFields rule={t} onChange={changes=>changeTemplate(index,changes)}/>
            <GraceFields rule={t} onChange={changes=>changeTemplate(index,changes)}/>
            <label>Petunjuk<textarea maxLength={3000} value={t.instructions??''} onChange={e=>changeTemplate(index,{instructions:e.target.value})}/></label>
            <label>Kode alasan (opsional)<input pattern="[a-z][a-z0-9_\x2d]{0,59}" maxLength={60} value={t.reasonCode??''}
              onChange={e=>changeTemplate(index,{reasonCode:e.target.value||null})}/></label>
            <label className="care-admin-checkbox"><input type="checkbox" checked={t.enabled} onChange={e=>changeTemplate(index,{enabled:e.target.checked})}/>Kegiatan aktif</label>
          </div>
          {editable&&<div className="care-admin-actions">
            <button type="button" className="secondary" disabled={!index} onClick={()=>move(index,index-1)}>Naikkan</button>
            <button type="button" className="secondary" disabled={index===draft.templates.length-1} onClick={()=>move(index,index+1)}>Turunkan</button>
            <button type="button" className="secondary" onClick={()=>templates(draft.templates.filter((_,i)=>i!==index))}>Hapus kegiatan</button>
          </div>}
        </div>)}
        {editable&&<button type="button" className="secondary" disabled={!actions.length||draft.templates.length>=60} onClick={()=>templates([...draft.templates,{...defaultRule(),taskKind:'check',ruleKey:`rule-${crypto.randomUUID()}`,speciesCareActionId:actions[0].id,enabled:true}])}>Tambah kegiatan</button>}
        {invalidWeek&&<p role="alert">Pilih setidaknya satu hari pada setiap kegiatan mingguan.</p>}
      </fieldset>
      {editable&&<button type="submit" className="primary" disabled={busy||invalidWeek||(!!detail&&!dirty)}>Simpan draf</button>}
    </form>
    <section className="care-admin-section" aria-label="Peninjauan standar">
      <h3>Peninjauan</h3>
      <div className="care-admin-actions">
        <button type="button" className="secondary" aria-expanded={preview} onClick={()=>setPreview(!preview)}>Pratinjau untuk anggota</button>
        {detail&&<button type="button" className="secondary" disabled={busy} onClick={()=>void onLifecycle('clone')}>Salin ke draf baru</button>}
      </div>
      {preview&&<div className="care-admin-card"><strong>{draft.title}</strong><p>{draft.applicability}</p><p>{draft.sources.cultivationMethod}</p><p>{draft.sources.growthStage}</p>
        <ul>{draft.templates.filter(t=>t.enabled).map(t=><li key={t.ruleKey}>{t.time} · {recurrenceLabel(t)} · {t.label} · {t.taskKind==='check'?'Pemeriksaan':'Perawatan langsung'}{t.instructions&&<p>{t.instructions}</p>}</li>)}</ul>
      </div>}
      {editable&&detail&&(dirty?<p>Simpan draf sebelum meninjau publikasi.</p>:detail.findings.length>0?<ul>{detail.findings.map(finding=><li key={finding}>{finding}</li>)}</ul>:null)}
      {detail&&detail.status!=='retired'&&(!editable||!dirty&&detail.findings.length===0)&&<>
        <label className="care-admin-checkbox"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
          {editable?'Saya telah meninjau referensi, kecocokan kegiatan dengan jenisnya, dan penerapan jadwal.':'Hentikan rekomendasi versi ini untuk penerimaan baru.'}
        </label>
        <button type="button" className="primary" disabled={!confirmed||busy} onClick={()=>void onLifecycle(editable?'publish':'retire')}>
          {editable?'Terbitkan standar':'Pensiunkan standar'}
        </button>
      </>}
    </section>
  </>;
}
