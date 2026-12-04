import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from './api.ts';
import { relevanceLabels } from './PlaygroundDiagnostics.tsx';

const endpoint = '/ai/playground/knowledge';
const names: Record<string,string> = {sorgum:'Sorgum',kangkung:'Kangkung',sawi:'Sawi',selada:'Selada',melon:'Melon',
  semangka:'Semangka',cabai:'Cabai',lele:'Lele',nila:'Nila',mas:'Ikan mas',petelur:'Ayam petelur'};
const sources: Record<string,string> = {audited:'Dokumen audit',tutorial:'Materi Phase 11A',cms:'Panduan CMS'};
const readiness: Record<string,string> = {ready:'Siap',degraded:'Sebagian sumber belum tersedia',disabled:'Dinonaktifkan'};
const cmsLabels: Record<string,string> = {...readiness,loading:'Memuat',unavailable:'Sumber CMS belum tersedia'};
const coverageLabels: Record<string,string> = {full:'Budidaya dan gejala',partial:'Sebagian topik',missing:'Belum tersedia'};
const skipLabels: Record<string,string> = {invalid:'Tidak valid',missing:'Berkas belum tersedia',duplicate:'Duplikat',obsolete:'Versi lebih lama',
  unlisted:'Di luar manifest',limit:'Melebihi batas indeks'};
const date = new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
const numbers = new Intl.NumberFormat('id-ID',{maximumFractionDigits:2});
const label = (slug:string) => names[slug] ?? slug;
type Catalog = {
  state:string; corpusVersion?:string; bundledVersion?:string; expected:number; updatedAt?:string;
  bundledCount:number; tutorialCount:number; cmsCount:number; cmsStatus:string; documentCount:number; chunkCount:number;
  skipped:{id:string;reason:string}[];
  coverage:{slug:string;coverage:string;documents:string[]}[];
  documents:{id:string;version:string;title:string;species:string[];scope:string;type:string;chunkCount:number;review:string}[];
};
type Search = {
  state:string; explanation:string; corpusVersion?:string; durationMs:number; contextMs:number;
  query:{species:string[];method?:string;documentCode?:string;version?:string};
  references:{chunkId:string;documentName:string;section?:string;score:number;matched:string[];selected:boolean;excerpt:string;
    references:{id:string;text:string;url?:string}[]}[];
};

export function LocalKnowledge({species}: {species:{slug:string;name:string}[]}) {
  const [opened,setOpened]=useState(false);
  const [catalog,setCatalog]=useState<Catalog>();
  const [problem,setProblem]=useState('');
  const [attempt,retry]=useState(0);
  const [term,setTerm]=useState('');
  const [question,setQuestion]=useState('');
  const [scope,setScope]=useState('');
  const [search,setSearch]=useState<Search>();
  const [searchError,setSearchError]=useState('');
  const [searching,setSearching]=useState(false);
  const currentSearch=useRef<AbortController|undefined>(undefined);

  useEffect(()=>{
    if(!opened)return;
    const controller=new AbortController();
    setProblem('');
    void api(endpoint,'GET',undefined,controller.signal).then(setCatalog).catch(error=>{
      if(!controller.signal.aborted)setProblem(error.message);
    });
    return ()=>controller.abort();
  },[opened,attempt]);
  useEffect(()=>()=>currentSearch.current?.abort(),[]);

  async function lookup(event:FormEvent) {
    event.preventDefault();
    if (!question.trim() || searching) return;
    const controller=new AbortController();
    currentSearch.current=controller;
    setSearching(true);setSearch(undefined);setSearchError('');
    try { setSearch(await api(`${endpoint}/search`,'POST',{text:question.trim(),species:scope||undefined},controller.signal)); }
    catch (error) { if(!controller.signal.aborted)setSearchError((error as Error).message); }
    finally { if(!controller.signal.aborted)setSearching(false); }
  }

  const visible=catalog?.documents.filter(item=>[item.id,item.title,item.type,...item.species.map(label)].join(' ')
    .toLocaleLowerCase('id-ID').includes(term.trim().toLocaleLowerCase('id-ID')));
  return <section className="admin-panel playground-knowledge" id="playground-knowledge" aria-labelledby="playground-knowledge-title">
    <h2 id="playground-knowledge-title">Pengetahuan lokal</h2>
    <details onToggle={event=>setOpened(event.currentTarget.open)}>
      <summary>Periksa indeks dan cuplikan</summary>
      {!catalog && !problem && <p role="status">Memuat status indeks…</p>}
      {problem && <p role="alert">{problem} <button type="button" onClick={()=>retry(value=>value+1)}>Muat ulang status</button></p>}
      {catalog && <>
        <dl className="playground-kb-facts">
          <div><dt>Kesiapan</dt><dd>{readiness[catalog.state]}</dd></div>
          <div><dt>Versi indeks aktif</dt><dd>{catalog.corpusVersion??'Belum tersedia'}</dd></div>
          <div><dt>Indeks terakhir dibangun</dt><dd>{catalog.updatedAt?date.format(new Date(catalog.updatedAt))+' WIB':'Belum dibangun'}</dd></div>
          <div><dt>Dokumen audit</dt><dd>{catalog.bundledCount} dari {catalog.expected} · V{catalog.bundledVersion??'—'}</dd></div>
          <div><dt>Materi Phase 11A</dt><dd>{catalog.tutorialCount} dokumen</dd></div>
          <div><dt>Panduan CMS</dt><dd>{catalog.cmsCount} dokumen · {cmsLabels[catalog.cmsStatus]}</dd></div>
          <div><dt>Jumlah potongan</dt><dd>{catalog.chunkCount} dari {catalog.documentCount} dokumen</dd></div>
        </dl>
        <form className="playground-composer" onSubmit={lookup} aria-label="Pencarian pengetahuan lokal">
          <label htmlFor="playground-knowledge-question">Pertanyaan pencarian</label>
          <textarea id="playground-knowledge-question" rows={2} maxLength={1000} value={question} onChange={event=>setQuestion(event.target.value)}/>
          <label>Batasi pencarian menurut jenis<select value={scope} onChange={event=>setScope(event.target.value)}>
            <option value="">Ikuti pertanyaan</option>{species.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select></label>
          <p>Pencarian hanya memakai indeks lokal. Gemini dan Aiones tidak dipanggil.</p>
          <button type="submit" className="primary" disabled={searching||!question.trim()||catalog.state==='disabled'}>Cari saja</button>
        </form>
        {searching && <p role="status">Mencari cuplikan…</p>}
        {searchError && <p role="alert">{searchError}</p>}
        {search && <div className="playground-kb-results" aria-label="Hasil pencarian lokal">
          <p role="status"><strong>{relevanceLabels[search.explanation]??search.state}</strong> · {numbers.format(search.durationMs)} ms
            {search.corpusVersion? ` · ${search.corpusVersion}`:''}</p>
          {!!search.query.species.length && <p>Jenis yang dicari {search.query.species.map(label).join(', ')}
            {search.query.method?` · ${search.query.method}`:''}</p>}
          {search.references.map(item=><details key={item.chunkId}>
            <summary>{item.documentName} · {item.selected?'Terpilih':'Kandidat'}</summary>
            <p>{item.section} · Skor {numbers.format(item.score)} · {item.matched.join(', ')}</p>
            <p className="playground-excerpt">{item.excerpt}</p>
            {!!item.references.length && <ul>{item.references.map(ref=><li key={ref.id}>
              {ref.url ? <a href={ref.url} target="_blank" rel="noreferrer">{ref.id}</a> : ref.id} · {ref.text}
            </li>)}</ul>}
          </details>)}
        </div>}
        <details>
          <summary>Cakupan jenis budidaya</summary>
          <ul className="playground-kb-list">{catalog.coverage.map(item=><li key={item.slug}>
            <strong>{label(item.slug)}</strong><span>{coverageLabels[item.coverage]} · {item.documents.length} dokumen</span>
          </li>)}</ul>
        </details>
        <details>
          <summary>Daftar dokumen dan status tinjauan</summary>
          <label>Cari dokumen<input type="search" value={term} onChange={event=>setTerm(event.target.value)}/></label>
          {visible?.length ? <ul className="playground-kb-list">{visible.map(item=><li key={item.id}>
            <strong>{item.id} · {item.title}</strong>
            <span>{sources[item.type]} · Versi {item.version} · {item.species.map(label).join(', ')} · {item.chunkCount} potongan</span>
            <span>{item.review}</span>
          </li>)}</ul> : <p>Dokumen tidak ditemukan.</p>}
        </details>
        {!!catalog.skipped.length && <details><summary>Dokumen yang dilewati ({catalog.skipped.length})</summary>
          <ul>{catalog.skipped.map((item,i)=><li key={i}>{item.id} · {skipLabels[item.reason]??item.reason}</li>)}</ul>
        </details>}
      </>}
    </details>
  </section>;
}
