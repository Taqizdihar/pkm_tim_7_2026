import { AdminLink } from './AdminLink.tsx';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AssistantTypingIndicator } from '../components/consultation/AssistantTypingIndicator.tsx';
import { AnswerText } from '../components/consultation/AnswerText.tsx';
import type { ConsultationDisplay } from '../types/index.ts';
import { api } from './api.ts';
import { PlaygroundDiagnostics, testStateLabel, type TestAnswer } from './PlaygroundDiagnostics.tsx';
import { LocalKnowledge } from './LocalKnowledge.tsx';
import './aiPlayground.css';

const strategies = [
  ['app','Ikuti konfigurasi aplikasi'], ['full','Aiones Full RAG saja'], ['hybrid','Aiones Hybrid RAG'],
  ['local_rag','Local RAG + Gemini'], ['gemini','Gemini tanpa Knowledge Base'], ['local','Local Fallback tanpa AI'],
] as const;
const modes: Record<string,string> = {full_first:'Full RAG lebih dulu',hybrid_first:'Hybrid RAG lebih dulu',
  local_first:'Local RAG lebih dulu',gemini_only:'Gemini',local:'Panduan lokal'};
const zones = [['Asia/Jakarta','WIB'],['Asia/Makassar','WITA'],['Asia/Jayapura','WIT']] as const;
const path = '/ai/playground';
type Settings = {species:{slug:string;name:string}[];mode:string;display:ConsultationDisplay;external:boolean};
type Turn = { id:string; question:string; photo?:string; answer?:TestAnswer; error?:string };

export function AIPlayground() {
  const [settings,setSettings]=useState<Settings>();
  const [strategy,setStrategy]=useState<typeof strategies[number][0]>('app');
  const [species,setSpecies]=useState('');
  const [timezone,setTimezone]=useState('Asia/Jakarta');
  const [withPhoto,setWithPhoto]=useState(false);
  const [consent,setConsent]=useState(false);
  const [photo,setPhoto]=useState<File>();
  const [text,setText]=useState('');
  const [turns,setTurns]=useState<Turn[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [stage,setStage]=useState('');
  const [openControls]=useState(()=>window.matchMedia('(min-width: 1120px)').matches);
  const conversation=useRef('');
  const call=useRef<AbortController|undefined>(undefined);
  const previews=useRef(new Set<string>());
  const end=useRef<HTMLDivElement>(null);
  const textField=useRef<HTMLTextAreaElement>(null);
  const fileField=useRef<HTMLInputElement>(null);

  useEffect(()=>{
    const controller=new AbortController();
    void api(`${path}/config`,'GET',undefined,controller.signal).then(setSettings)
      .catch(issue=>{if(!controller.signal.aborted)setError(issue.message);});
    const urls=previews.current;
    return ()=>{controller.abort();call.current?.abort();urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();};
  },[]);
  useEffect(()=>{
    if (!turns.length) return;
    end.current?.scrollIntoView({block:'nearest',behavior:'instant'});
  },[turns,busy]);

  function clearConversation(message: string) {
    call.current?.abort();
    call.current=undefined;
    const previous=conversation.current;
    conversation.current='';
    setBusy(false);setTurns([]);setText('');setPhoto(undefined);setError('');setNotice(message);
    if(fileField.current)fileField.current.value='';
    previews.current.forEach(url=>URL.revokeObjectURL(url));
    previews.current.clear();
    if(previous)void api(`${path}/${previous}`,'DELETE').catch(()=>{});
    textField.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (call.current || !settings || (!text.trim() && !photo) || (settings.external && strategy!=='local' && !consent)) return;
    if (photo && photo.size > 5*1024*1024) { setError('Foto maksimal 5 MB.'); return; }
    if (photo && strategy==='full') { setError('Uji Full RAG hanya menerima pertanyaan teks.'); return; }
    conversation.current ||= crypto.randomUUID();
    const requestId=crypto.randomUUID();
    const question=text.trim();
    const payload={requestId,conversationId:conversation.current,text:question,strategy,species:species||undefined,timezone,externalConsent:consent};
    const controller=new AbortController();
    call.current=controller;
    const form=photo ? new FormData() : undefined;
    let preview: string | undefined;
    if(form && photo) {
      form.set('message',JSON.stringify(payload));
      form.set('photo',photo);
      preview=URL.createObjectURL(photo);
      previews.current.add(preview);
    }
    const discarded = turns.length >= 20 ? turns[0].photo : undefined;
    if (discarded) { URL.revokeObjectURL(discarded); previews.current.delete(discarded); }
    setTurns(previous=>[...previous.slice(-19),{id:requestId,question:question||'Foto kondisi',photo:preview}]);
    setText('');setError('');setNotice('');setPhoto(undefined);setBusy(true);
    if(fileField.current)fileField.current.value='';
    setStage(photo?'Mengunggah foto dan menyiapkan jawaban…':'Sedang menyiapkan jawaban…');
    try {
      const answer:TestAnswer=await api(`${path}/messages`,'POST',form||payload,controller.signal);
      if (!controller.signal.aborted) setTurns(previous=>previous.map(turn=>turn.id===requestId?{...turn,answer}:turn));
    } catch(issue) {
      if (!controller.signal.aborted) setTurns(previous=>previous.map(turn=>turn.id===requestId?{...turn,error:(issue as Error).message}:turn));
    } finally {
      if (call.current===controller) {call.current=undefined;setBusy(false);}
    }
  }

  async function copy(text: string) {
    try {await navigator.clipboard.writeText(text);setNotice('Jawaban disalin.');}
    catch {setNotice('Jawaban belum bisa disalin di browser ini.');}
  }

  return <>
    <header className="playground-heading"><div><h1>Uji Tanya Tani</h1>
      {settings && <p>Konfigurasi anggota · {modes[settings.mode] ?? 'Belum tersedia'}</p>}</div>
      <div className="playground-header-links">
        <a href="#playground-knowledge">Pengetahuan lokal</a>
        <AdminLink href="/admin/settings#admin-ai-title">Diagnostik AI</AdminLink>
      </div>
    </header>
    <div className="playground-layout">
      <details className="admin-panel playground-controls" open={openControls}>
        <summary>Konteks simulasi</summary>
        <fieldset disabled={!settings || busy}>
          <label>Mode pengujian<select value={strategy} onChange={event=>setStrategy(event.target.value as typeof strategy)}>
            {strategies.map(([value,label])=><option value={value} key={value}>{label}</option>)}
          </select></label>
          {strategy!=='app' && <small>Mode ini hanya berlaku untuk pesan uji berikutnya.</small>}
          <label>Jenis budidaya<select value={species} onChange={event=>setSpecies(event.target.value)}>
            <option value="">Umum</option>{settings?.species.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select></label>
          <label>Zona waktu simulasi<select value={timezone} onChange={event=>setTimezone(event.target.value)}>
            {zones.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Jenis konsultasi<select value={withPhoto?'photo':'text'} onChange={event=>{setWithPhoto(event.target.value==='photo');setPhoto(undefined);}}>
            <option value="text">Pertanyaan teks</option><option value="photo">Foto kondisi</option>
          </select></label>
        </fieldset>
        <div className="playground-actions">
          <button type="button" onClick={()=>clearConversation('Percakapan baru siap.')}>Percakapan baru</button>
          <button type="button" disabled={!turns.length} onClick={()=>clearConversation('Percakapan dibersihkan.')}>Bersihkan percakapan</button>
        </div>
        <small>Percakapan uji dapat hilang saat halaman dimuat ulang, sesi berakhir, atau backend dimulai ulang.</small>
      </details>
      <section className="admin-panel playground-chat" aria-label="Percakapan uji">
        <div className="playground-scroll" role="region" aria-label="Pesan dan hasil uji" tabIndex={0}>
        <div className="playground-messages" aria-live="polite" aria-relevant="additions">
          {!turns.length && <p>Gunakan pertanyaan dan foto contoh tanpa data pribadi anggota.</p>}
          {turns.map(turn=><div key={turn.id} className="playground-turn">
            <article className="playground-message playground-outgoing" aria-label="Pesan uji Anda">
              {turn.photo && <img src={turn.photo} alt="Foto uji" />}
              <p>{turn.question}</p>
            </article>
            {turn.answer && settings && <article className="playground-message" aria-label="Hasil uji Tanya Tani">
              {turn.answer.text ? <AnswerText text={turn.answer.text}/> : <p>{testStateLabel(turn.answer.state)}.</p>}
              <PlaygroundDiagnostics answer={turn.answer} display={settings.display}/>
              {turn.answer.text && <button type="button" onClick={()=>void copy(turn.answer!.text!)}>Salin jawaban</button>}
            </article>}
            {turn.error && <p role="alert">{turn.error}</p>}
          </div>)}
        </div>
        {busy && <AssistantTypingIndicator stage={stage}/>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        {notice && <p role="status" className="playground-notice">{notice}</p>}
        <div ref={end}/>
        </div>
        <form className="playground-composer" onSubmit={submit}>
          {withPhoto && <label>Foto uji <small>(JPEG, PNG, atau WebP, maksimal 5 MB)</small>
            <input ref={fileField} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>setPhoto(event.target.files?.[0])}/>
          </label>}
          <label htmlFor="playground-question">Pertanyaan uji</label>
          <textarea ref={textField} id="playground-question" value={text} onChange={event=>setText(event.target.value)} rows={3} maxLength={4000}/>
          {settings?.external && strategy!=='local' && <label className="playground-consent">
            <input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/> Izinkan bahan uji diproses layanan AI eksternal
          </label>}
          <button className="primary" type="submit" disabled={busy||!settings||(!text.trim()&&!photo)||!!(settings.external&&strategy!=='local'&&!consent)}>Kirim pesan uji</button>
        </form>
      </section>
    </div>
    <LocalKnowledge species={settings?.species ?? []}/>
  </>;
}
