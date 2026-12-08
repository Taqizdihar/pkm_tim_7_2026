import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { memberReply } from '../../backend/src/integrations/ai/replyText.ts';
import type { ChangeEvent, FormEvent, KeyboardEvent } from 'react';
import { Camera, Check, ChevronDown, ChevronRight, Copy, History, ImagePlus, Info, Leaf, LoaderCircle, Plus, Send, Sun, Trash2, X } from 'lucide-react';
import type { ChatConversation, ChatMessage, ConsultationDisplay, PetVariety } from '../types/index.ts';
import { createChatId } from '../utils/chatStorage.ts';
import { playPop } from '../utils/audioEffects.ts';
import { SPECIES } from '../data/species.ts';
import { PET_CATEGORIES } from '../features/pets/PetVisual.tsx';
import { petTypes } from '../../backend/src/modules/catalog/pet-types.ts';
import { Dialog } from './ui/Dialog.tsx';
import {memberApi,MemberApiError,memberSessionGeneration,uploadDataImage} from '../api/memberApi.ts';
import {MemberSectionHeader} from './ui/MemberSectionHeader.tsx';
import {AnswerText} from './consultation/AnswerText.tsx';
import {AnswerAttribution} from './consultation/AnswerAttribution.tsx';
import {AssistantTypingIndicator} from './consultation/AssistantTypingIndicator.tsx';
import {reconcileTurn} from '../features/consultation/reconcileTurn.ts';
import {useWeather} from '../features/weather/WeatherProvider.tsx';
import {useTutorialScene} from '../features/tutorial/tutorialScene.ts';
import '../styles/consultation.css';

interface ChatAIScreenProps {
  conversationId: string | null;
  conversation?: ChatConversation;
  onConversationChange: (conversation: ChatConversation) => void;
  onOpenHistory: () => void;
  onNewChat: () => void;
  openPhotoOnMount?: boolean;
  onPhotoPromptOpened?: () => void;
  cultivationSpecies?: PetVariety;
  cultivationContext?: string;
  initialQuestion?: string;
}

interface ThreadState {
  id: string;
  messages: ChatMessage[];
  hasChanges: boolean;
}

interface PhotoDraft {
  url: string;
  name: string;
}

const TOPICS = [
  { label: 'Daun menguning', prompt: 'Daun kangkung menguning. Apa yang perlu diperiksa?' },
  { label: 'Cara budidaya', prompt: 'Bagaimana cara budidaya kangkung?' },
  { label: 'Siram tanaman', prompt: 'Bagaimana jadwal menyiram tanaman dalam pot?' },
  { label: 'Pupuk tanaman', prompt: 'Apa yang perlu diperiksa sebelum memberi pupuk tanaman?' },
  { label: 'Hama tanaman', prompt: 'Bagaimana memeriksa hama pada tanaman?' },
  { label: 'Kolam ikan', prompt: 'Bagaimana menjaga kualitas air kolam ikan?' },
  { label: 'Ayam petelur', prompt: 'Bagaimana merawat ayam petelur dan kandangnya?' },
];
type TurnPayload = Omit<NonNullable<ChatMessage['request']>, 'state'> & {content:string};
interface Capabilities {externalEnabled:boolean;imageAnalysis:boolean;connectionVerified:boolean;localFallback:boolean;ragDisplay?:ConsultationDisplay}
const INTENTS=[{value:'identify',label:'Identifikasi tanaman atau hewan'},{value:'condition',label:'Periksa kondisi budidaya'},{value:'cause',label:'Cari penyebab masalah'},{value:'grow',label:'Pelajari cara budidaya'},{value:'care',label:'Perawatan harian'}] as const;

const maxPhotoFileBytes = 32 * 1024 * 1024;
const maxSourcePixels = 120_000_000;
const uploadPhotoEdge = 1600;

async function compressPhoto(file: File): Promise<string> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const photo = new Image();
    await new Promise<void>((resolve, reject) => {
      photo.onload = () => resolve();
      photo.onerror = () => reject(new Error('Format foto ini belum dapat dibuka. Gunakan JPG, PNG, atau WebP.'));
      photo.src = sourceUrl;
    });
    const {naturalWidth: width, naturalHeight: height} = photo;
    if (!width || !height) throw new Error('Foto tidak memiliki ukuran yang dapat dibaca. Pilih foto lain.');
    if (width * height > maxSourcePixels) {
      throw new Error('Resolusi foto terlalu tinggi. Gunakan mode kamera standar atau pilih foto lain.');
    }

    const scale = Math.min(1, uploadPhotoEdge / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Foto tidak dapat diproses di perangkat ini.');
    try {
      context.fillStyle = '#fff8f5';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(photo, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (!jpeg) throw new Error();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(reader.error);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(jpeg);
      });
    } catch {
      throw new Error('Foto tidak dapat diproses. Coba pilih foto lain.');
    } finally {
      canvas.width = canvas.height = 0;
    }
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export function ChatAIScreen({ conversationId, conversation, onConversationChange, onOpenHistory, onNewChat, openPhotoOnMount = false, onPhotoPromptOpened,cultivationSpecies,cultivationContext,initialQuestion }: ChatAIScreenProps) {
  const [thread, setThread] = useState<ThreadState>(() => ({
    id: conversationId || conversation?.id || createChatId(),
    messages: conversation?.messages?.length ? [...conversation.messages] : [],
    hasChanges: false,
  }));
  const [input, setInput] = useState(initialQuestion ?? '');
  const [showAttachDialog, setShowAttachDialog] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const tutorial = useTutorialScene();
  const [isSending, setIsSending] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft | null>(null);
  const [photoSpecies, setPhotoSpecies] = useState<PetVariety | ''>('');
  const [photoIntent, setPhotoIntent] = useState<TurnPayload['intent']>('condition');
  const [photoDescription, setPhotoDescription] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [requestError, setRequestError] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [capabilities,setCapabilities]=useState<Capabilities|null>(null);
  const [includeWeather,setIncludeWeather]=useState(false);
  const [weatherOpen,setWeatherOpen]=useState(false);
  const weatherPanelId=useId();
  const weatherButton=useRef<HTMLButtonElement>(null);
  const [stage,setStage]=useState('');
  const [preview,setPreview]=useState<string|null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const screenRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const speciesRef = useRef<HTMLSelectElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const cameraPickerRef = useRef<HTMLInputElement>(null);
  const galleryPickerRef = useRef<HTMLInputElement>(null);
  const threadIdRef = useRef(thread.id);
  const [moreMessages,setMoreMessages]=useState((conversation?.messages.length||0)>=100);
  const requestVersion = useRef(0);
  const photoVersion = useRef(0);
  const savedKey=useRef(/^\d+$/.test(thread.id)?thread.id:'');
  const contextSpecies=useRef(openPhotoOnMount||initialQuestion?cultivationSpecies:undefined);
  const pending=useRef<TurnPayload|null>(null);
  const pendingPhoto=useRef<PhotoDraft|undefined>(undefined);
  const sendingRef = useRef(false);
  const mountedRef = useRef(true);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasUserMessages = thread.messages.some((message) => message.sender === 'user');
  const {result,snapshot,offline}=useWeather();
  const weatherAvailable=Boolean(capabilities?.externalEnabled && result?.status==='ready' && snapshot?.freshness==='fresh' && !offline);
  const shareWeather=weatherAvailable&&includeWeather;
  useEffect(()=>{if(!weatherAvailable)setIncludeWeather(false);},[weatherAvailable]);
  useEffect(()=>{
    let active=true;
    void memberApi<Capabilities>('/member/chat/capabilities').then(value=>{if(active)setCapabilities(value);}).catch(()=>{});
    const unfinished=thread.messages.find(m=>m.request&&m.request.state!=='completed');
    if(unfinished?.request){const {state:_state,...request}=unfinished.request;pending.current={...request,content:unfinished.text};setAcknowledged(true);setRequestError('Pertanyaan tersimpan, tetapi jawaban belum selesai.');}
    return()=>{active=false;};
  },[]);

  useLayoutEffect(() => {
    screenRef.current?.style.setProperty('--consultation-keyboard-offset', `${keyboardOffset}px`);
  }, [keyboardOffset]);

  useLayoutEffect(() => {
    const composer = composerRef.current, screen = screenRef.current!;
    if (!composer) { screen.style.setProperty('--consultation-composer-height', '0px'); return; }
    const update = () => {
      const scroller = document.scrollingElement;
      const atEnd = scroller && scroller.scrollTop > 0 &&
        scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 12;
      screen.style.setProperty('--consultation-composer-height', `${Math.ceil(composer.getBoundingClientRect().height)}px`);
      if (atEnd) scroller.scrollTop = scroller.scrollHeight;
    };
    const observer = new ResizeObserver(update);
    observer.observe(composer);
    update();
    return () => observer.disconnect();
  }, [Boolean(photoDraft)]);

  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    const update = () => {
      field.style.height = 'auto';
      const style = getComputedStyle(field);
      field.style.height = `${field.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)}px`;
    };
    update();
    // Viewport and font changes can wrap an unchanged draft onto additional lines.
    let previousWidth = field.getBoundingClientRect().width;
    const observer = new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;
      if (width !== previousWidth) { previousWidth = width; update(); }
    });
    observer.observe(field);
    let previousFontSize = getComputedStyle(field).fontSize;
    const fontObserver = new MutationObserver(() => {
      const fontSize = getComputedStyle(field).fontSize;
      if (fontSize !== previousFontSize) { previousFontSize = fontSize; update(); }
    });
    fontObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
    document.fonts.addEventListener('loadingdone', update);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect(); fontObserver.disconnect();
      document.fonts.removeEventListener('loadingdone', update);
      window.removeEventListener('resize', update);
    };
  }, [input, Boolean(photoDraft)]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersion.current += 1;
      photoVersion.current += 1;
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    };
  }, []);

  useLayoutEffect(() => {
    const incomingId = conversationId || conversation?.id;
    if (!incomingId || incomingId === threadIdRef.current) return;
    threadIdRef.current = incomingId;
    requestVersion.current += 1;
    photoVersion.current += 1;
    sendingRef.current = false;
    setThread({ id: incomingId, messages: conversation?.id === incomingId ? [...conversation.messages] : [], hasChanges: false });
    savedKey.current=/^\d+$/.test(incomingId)?incomingId:'';
    pending.current=null;
    pendingPhoto.current=undefined;
    contextSpecies.current=openPhotoOnMount||initialQuestion?cultivationSpecies:undefined;
    setMoreMessages((conversation?.messages.length||0)>=100);
    setInput(initialQuestion??'');
    setIsSending(false);
    setIsProcessingPhoto(false);
    setPhotoDraft(null);
    setPhotoError('');
    setRequestError('');
    setAcknowledged(false);
    setShowAttachDialog(false);
    setIncludeWeather(false);
    setWeatherOpen(false);
  }, [conversationId, conversation, cultivationSpecies, openPhotoOnMount, initialQuestion]);


  useEffect(() => {
    if (!openPhotoOnMount) return;
    setShowAttachDialog(true);
    onPhotoPromptOpened?.();
  }, [openPhotoOnMount, onPhotoPromptOpened]);

  useEffect(() => {
    if (!thread.messages.length && !photoDraft && !isProcessingPhoto) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    messagesEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'end' });
  }, [thread.messages.length, photoDraft, isProcessingPhoto, keyboardOffset, isSending]);

  useEffect(() => {
    if (photoDraft) speciesRef.current?.focus({ preventScroll: true });
  }, [photoDraft]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const isComposerFocused = document.activeElement === inputRef.current;
      const hiddenHeight = window.innerHeight - viewport.height - viewport.offsetTop;
      setKeyboardOffset(isComposerFocused && hiddenHeight > 120 ? hiddenHeight : 0);
    };
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    document.addEventListener('focusout', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  async function sendMessage(question = input) {
    const text = question.trim();
    if (!text || isSending || sendingRef.current || pending.current) return;
    const lessonSpecies = text === initialQuestion ? contextSpecies.current : undefined;
    const payload:TurnPayload={content:text,client_request_id:crypto.randomUUID(),intent:lessonSpecies?'grow':'condition',
      ...(contextSpecies.current ? {species:contextSpecies.current} : {}),
      ...(shareWeather ? {include_weather:true} : {})};
    await submitTurn(payload);
  }

  async function submitTurn(payload:Readonly<TurnPayload>,photo?:PhotoDraft) {
    if(isSending||sendingRef.current)return;
    const activeThreadId = threadIdRef.current;
    const version = requestVersion.current;
    const session = memberSessionGeneration();
    const sameSession = () => session===memberSessionGeneration();
    const active = () => sameSession() && mountedRef.current && version===requestVersion.current && activeThreadId===threadIdRef.current;
    let conversationKey = savedKey.current;
    const retry = pending.current?.client_request_id===payload.client_request_id;
    sendingRef.current = true;
    pending.current=payload;
    pendingPhoto.current=photo;
    setRequestError('');
    setWeatherOpen(false);
    setIsSending(true);
    setStage(photo&&!payload.media_id?'Mengunggah foto…':'Sedang menyiapkan jawaban…');
    if (!acknowledged) {
      const optimistic: ChatMessage = {
        id:`pending-${payload.client_request_id}`,sender:'user',text:payload.content||(photo?'Foto kondisi':''),delivery:'sending',
        timestamp:new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit'}).format(new Date()),
        ...(photo?{photoUrl:photo.url,photoName:photo.name}:{}),
      };
      setThread(previous=>({...previous,messages:[...previous.messages.filter(message=>message.id!==optimistic.id),optimistic]}));
    }
    if (!retry&&!photo) setInput(previous=>previous.trim()===payload.content?'':previous);
    if (photo) setPhotoDraft(null);
    playPop();
    const reconcile = (saved: ChatConversation, completed: boolean) => {
      if (completed) {
        threadIdRef.current=saved.id;
        pending.current=null;
        pendingPhoto.current=undefined;
        setAcknowledged(false);
        setRequestError('');
        setPhotoError('');
        setIncludeWeather(false);
        onConversationChange(saved);
      }
      setThread(previous=>({id:saved.id,messages:reconcileTurn(previous.messages,saved.messages,payload.client_request_id),hasChanges:false}));
      setMoreMessages(saved.messages.length>=100);
    };
    try {
      if(photo&&!payload.media_id) {
        const media=await uploadDataImage(photo.url,'/member/chat/media');
        if (!sameSession()) return;
        payload={...payload,media_id:media.id};
        if (active()) pending.current=payload;
      }
      if(!conversationKey) {
        const photoTitle=INTENTS.find(intent=>intent.value===payload.intent)?.label||'Konsultasi foto';
        const created=await memberApi('/member/chat/conversations','POST',{title:(payload.content||photoTitle).slice(0,160),client_request_id:payload.client_request_id});
        if (!sameSession()) return;
        conversationKey=created.id;
        if (active()) savedKey.current=conversationKey;
      }
      if (active()) setStage('Sedang menyiapkan jawaban…');
      const saved = await memberApi<ChatConversation>(`/member/chat/conversations/${conversationKey}/messages`,'POST',payload);
      if (active()) reconcile(saved,true);
    } catch(error) {
      if (!active()) return;
      const polling = error instanceof MemberApiError && error.code === 'CHAT_PENDING';
      let persisted = acknowledged || polling;
      if(conversationKey) {
        for (let check=0; check<(polling?3:1); check++) {
          if (check) await new Promise(resolve=>setTimeout(resolve,check*700));
          if (!active()) return;
          const saved = await memberApi<ChatConversation>(`/member/chat/conversations/${conversationKey}`).catch(()=>undefined);
          if (!active()) return;
          const savedTurn = saved?.messages.find(message=>message.request?.client_request_id===payload.client_request_id);
          if (!saved || !savedTurn) break;
          if (savedTurn.request?.state==='completed') { reconcile(saved,true); return; }
          persisted = true;
          reconcile(saved,false);
          if (savedTurn.request?.state==='failed') break;
        }
      }
      setAcknowledged(persisted);
      setThread(previous=>({...previous,messages:previous.messages.map(message=>message.delivery==='sending'?{...message,delivery:'unsent'}:message)}));
      setRequestError(persisted?'Pertanyaan tersimpan, tetapi jawaban belum selesai.':'Pesan belum terkirim.');
    } finally {
      if (mountedRef.current && version === requestVersion.current) {
        sendingRef.current = false;
        setIsSending(false);
        setStage('');
      }
    }
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function handleInputKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage();
    }
  }

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setShowAttachDialog(false);
    setPhotoError('');
    if ((!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)) || (file.type && !file.type.startsWith('image/'))) {
      setPhotoError('Pilih berkas gambar, seperti JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > maxPhotoFileBytes) {
      setPhotoError('Foto terlalu besar. Pilih foto dengan ukuran maksimal 32 MB.');
      return;
    }
    const version = ++photoVersion.current;
    const activeThreadVersion = requestVersion.current;
    setIsProcessingPhoto(true);
    try {
      const url = await compressPhoto(file);
      if (!mountedRef.current || version !== photoVersion.current || activeThreadVersion !== requestVersion.current) return;
      setPhotoDraft({ url, name: file.name || 'Foto kebun' });
      setPhotoSpecies(contextSpecies.current??'');
      setPhotoIntent('condition');
      setPhotoDescription('');
    } catch (error) {
      if (mountedRef.current && version === photoVersion.current && activeThreadVersion === requestVersion.current) setPhotoError(error instanceof Error ? error.message : 'Foto tidak dapat dibuka. Coba foto lain.');
    } finally {
      if (mountedRef.current && version === photoVersion.current && activeThreadVersion === requestVersion.current) setIsProcessingPhoto(false);
    }
  }

  function openPhotoPicker(mode: 'camera' | 'gallery') {
    setShowAttachDialog(false);
    if (mode === 'camera') cameraPickerRef.current?.click();
    else galleryPickerRef.current?.click();
  }

  async function submitPhotoGuide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photoDraft || sendingRef.current || pending.current)return;
    await submitTurn({content:photoDescription.trim(),client_request_id:crypto.randomUUID(),intent:photoIntent,
      ...(photoSpecies?{species:photoSpecies}:{}),...(shareWeather ? {include_weather:true} : {})},photoDraft);
  }

  async function copyMessage(text: string) {
    try {
      await navigator.clipboard.writeText(memberReply(text));
      setFeedback('Jawaban berhasil disalin.');
    } catch {
      setFeedback('Teks belum bisa disalin di browser ini.');
    }
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(''), 2200);
  }

  const sharedOnPending=Boolean(pending.current?.include_weather);
  const showWeather=Boolean(capabilities?.externalEnabled||sharedOnPending);
  const weatherChecked=pending.current ? sharedOnPending : shareWeather;
  const weatherControl=showWeather && <button type="button" className="consultation-weather-button"
    ref={weatherButton} data-tour="chat.weather-context" aria-expanded={weatherOpen} aria-controls={weatherPanelId}
    onClick={()=>setWeatherOpen(open=>!open)} onKeyDown={event=>{
      if (event.key==='Escape'&&weatherOpen) setWeatherOpen(false);
    }}>
    <Sun size={17} aria-hidden="true"/>Cuaca kebun
    {weatherChecked && <Check size={15} aria-label="Dipilih" role="img"/>}
    <ChevronDown size={16} aria-hidden="true"/>
  </button>;
  const weatherPanel=showWeather && <div className="consultation-weather" id={weatherPanelId} hidden={!weatherOpen}
    onKeyDown={event=>{
      if (event.key==='Escape') {
        event.stopPropagation();
        setWeatherOpen(false);
        weatherButton.current?.focus();
      }
    }}>
    <label>
      <input type="checkbox" checked={pending.current ? sharedOnPending : shareWeather}
        disabled={!weatherAvailable||Boolean(pending.current)||isSending} onChange={event=>setIncludeWeather(event.target.checked)}
        aria-describedby={weatherPanelId+'-help'}/>
      Sertakan cuaca kebun
    </label>
    <p id={weatherPanelId+'-help'}>{sharedOnPending ? 'Pertanyaan ini menyertakan prakiraan kebun.' : weatherAvailable
      ? 'Prakiraan tersedia untuk layanan AI. Lokasi kebun tetap privat.'
      : 'Prakiraan kebun terbaru belum tersedia.'}</p>
  </div>;

  return (
    <section ref={screenRef} className="consultation-screen" aria-label="Tanya Tani">
      <MemberSectionHeader className="consultation-header" title="Tanya Tani" subtitle="Panduan tanaman & ternak" icon={<Leaf size={24} />}>
          <div className="consultation-header-actions consultation-header-tools">
            <button type="button" onClick={() => setShowPrivacy(true)} aria-label="Privasi Tanya Tani" title="Privasi Tanya Tani">
              <Info size={20} aria-hidden="true" />
            </button>
            <button type="button" className="consultation-history-button care-chat-history" data-tour="chat.history" onClick={onOpenHistory} aria-label="Riwayat">
              <History size={20} aria-hidden="true"/><span>Riwayat</span>
            </button>
            {(conversation||hasUserMessages)&&<button type="button" data-tour="chat.new" onClick={onNewChat} aria-label="Percakapan baru">
              <Plus size={20} aria-hidden="true"/>
            </button>}
          </div>
      </MemberSectionHeader>

      <main className="consultation-main">
        {capabilities&&!capabilities.externalEnabled&&<aside className="consultation-mode-note"><Info size={16} /><p>{capabilities.localFallback===false?'Konsultasi sedang tidak tersedia':'Panduan lokal'}</p></aside>}

        {!hasUserMessages && !photoDraft && !isProcessingPhoto && <div className="consultation-start">
          <div className="consultation-intro"><div><h2>Ada yang bisa dibantu?</h2><p>Tanyakan cara merawat tanaman atau ternak Anda.</p></div><img src="/assets/generated/kangkung.webp" alt="" width="94" height="108" /></div>
          <div className="consultation-entry-actions">
            <button type="button" onClick={() => setShowAttachDialog(true)}><span><Camera size={25} /></span><div><strong>Foto kondisi</strong><small>Kamera atau galeri</small></div><ChevronRight size={20} /></button>
          </div>
          <div className="consultation-topics"><h2>Pilih topik</h2><div>{TOPICS.map((topic) => <button type="button" key={topic.label} disabled={isSending} onClick={() => void sendMessage(topic.prompt)}>{topic.label}<ChevronRight size={15} /></button>)}</div></div>
        </div>}

        <div className="consultation-messages" aria-live="polite" aria-relevant="additions">
          {moreMessages&&<button className="sc-button sc-button-light" disabled={isSending} onClick={async()=>{setIsSending(true);try{const older=await memberApi(`/member/chat/conversations/${thread.id}?offset=${thread.messages.length}`);if(mountedRef.current){setMoreMessages(older.messages.length===100);setThread(prev=>({...prev,messages:[...older.messages,...prev.messages]}));}}catch(e){if(mountedRef.current)setRequestError((e as Error).message);}finally{if(mountedRef.current)setIsSending(false);}}}>Muat pesan sebelumnya</button>}
          {thread.messages.map((message) => <article key={message.id} className={`consultation-message consultation-message--${message.sender}`} aria-label={message.sender === 'user' ? 'Pesan Anda' : 'Jawaban Dewi Sri'}>
            <div className="consultation-message-meta"><strong>{message.sender === 'user' ? 'Anda' : 'Dewi Sri'}</strong><span>{message.timestamp}</span></div>
            <div className="consultation-bubble">
              {message.photoUrl && <button type="button" className="consultation-photo-preview" onClick={()=>setPreview(message.photoUrl!)} aria-label="Perbesar foto konsultasi"><img className="consultation-message-photo" src={message.photoUrl} alt={message.photoName || 'Foto yang dilampirkan'} width="320" height="240" /></button>}
              {message.sender==='assistant'?<AnswerText text={message.text}/>:<p>{message.text}</p>}
              {message.delivery==='sending' && <small>Menunggu konfirmasi</small>}
              {message.sender==='assistant'&&<AnswerAttribution metadata={message.providerMetadata} display={capabilities?.ragDisplay}/>}
              {message.sender === 'assistant' && <button type="button" className="consultation-copy" onClick={() => void copyMessage(message.text)}><Copy size={16} /> Salin jawaban</button>}
            </div>
          </article>)}
        </div>

        {isProcessingPhoto && <div className="consultation-processing" role="status"><LoaderCircle size={23} /><span>Menyiapkan foto di perangkat ini...</span></div>}
        {photoError && <p className="consultation-error" role="alert">{photoError}</p>}
        {requestError && <div className="consultation-error" role="alert"><p>{requestError}</p>{pending.current && <button type="button" disabled={isSending} onClick={() => {if(pending.current)void submitTurn(pending.current,pendingPhoto.current);}}>{acknowledged?'Lanjutkan':'Coba lagi'}</button>}</div>}

        {photoDraft && <form className="consultation-photo-form" onSubmit={submitPhotoGuide}>
          <div className="consultation-photo-form-heading"><div><span className="consultation-step-label">FOTO KONDISI</span><h2>Lengkapi keterangan foto</h2></div><button type="button" className="consultation-photo-remove" disabled={isSending||Boolean(pending.current)} onClick={() => { setPhotoDraft(null); setPhotoError(''); }} aria-label="Hapus foto"><Trash2 size={20} /></button></div>
          <img className="consultation-draft-photo" src={photoDraft.url} alt="Foto yang akan dilampirkan" width="320" height="200" />
          <button type="button" className="consultation-change-photo" disabled={isSending||Boolean(pending.current)} onClick={() => setShowAttachDialog(true)}><ImagePlus size={18} /> Ganti foto</button>
          <label htmlFor="photo-species">Jenis tanaman atau hewan</label>
          <select id="photo-species" ref={speciesRef} value={photoSpecies} disabled={isSending||Boolean(pending.current)} onChange={(event) => {setPhotoSpecies(event.target.value as PetVariety|'');setPhotoError('');}}>
            <option value="">Belum tahu jenisnya</option>
            {photoSpecies&&!Object.values(SPECIES).some(group=>group.some(species=>species.id===photoSpecies&&species.available!==false))&&
              <option value={photoSpecies}>{cultivationContext??photoSpecies}</option>}
            {petTypes.map(type=>{
              const available=SPECIES[type].filter(species=>species.available!==false);
              return available.length>0?<optgroup key={type} label={PET_CATEGORIES[type]}>
                {available.map(species=><option key={species.id} value={species.id}>{species.label}</option>)}
              </optgroup>:null;
            })}
          </select>
          <label htmlFor="photo-intent">Apa yang ingin diketahui?</label><select id="photo-intent" value={photoIntent} disabled={isSending||Boolean(pending.current)} onChange={e=>setPhotoIntent(e.target.value as TurnPayload['intent'])}>{INTENTS.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>
          <label htmlFor="photo-description">Ceritakan kondisinya <span>(opsional)</span></label>
          <textarea id="photo-description" value={photoDescription} disabled={isSending||Boolean(pending.current)} onChange={(event) => setPhotoDescription(event.target.value)} maxLength={700} rows={3} placeholder="Misalnya: daun mulai kuning sejak kemarin." />
          {capabilities&&!capabilities.imageAnalysis&&<p className="consultation-photo-note"><Info size={16}/>Analisis foto AI sedang tidak tersedia. Panduan lokal memakai keterangan Anda, bukan isi gambar.</p>}
          {showWeather&&<div className="consultation-photo-weather">{weatherControl}{weatherPanel}</div>}
          <button className="consultation-photo-submit" type="submit" disabled={isSending||Boolean(pending.current)}><Leaf size={19} aria-hidden="true" />{capabilities?.imageAnalysis?'Analisis foto':'Kirim foto'}</button>
        </form>}

        {isSending && stage && <AssistantTypingIndicator stage={stage}/>}
        {hasUserMessages && !photoDraft && <p className="consultation-storage-note">Percakapan dan foto tersimpan privat pada akun Anda.</p>}
        <div ref={messagesEndRef} className="consultation-scroll-end" />
      </main>

      {!photoDraft && <form ref={composerRef} className="consultation-composer" onSubmit={submitQuestion} style={keyboardOffset ? { bottom: `${keyboardOffset + 12}px` } : undefined}>
        <div className="consultation-composer-tools">
          <label htmlFor="consultation-question">Tulis pertanyaan</label>{weatherControl}
        </div>
        {weatherPanel}
        <div className="consultation-composer-row">
          <button type="button" className="consultation-composer-photo" data-tour="chat.photo" disabled={isProcessingPhoto||isSending||Boolean(pending.current)} onClick={() => {setWeatherOpen(false);setShowAttachDialog(true);}} aria-label="Lampirkan foto" title="Lampirkan foto"><Camera size={22} /><span>Foto</span></button>
          <textarea id="consultation-question" data-tour="chat.question-input" ref={inputRef} value={input} onFocus={()=>setWeatherOpen(false)} onChange={(event) => setInput(event.target.value)} onKeyDown={handleInputKey} maxLength={4000} rows={1} placeholder="Tanyakan sesuatu..." />
          <button type="submit" className="consultation-send" data-tour="chat.send" disabled={!input.trim() || isSending||Boolean(pending.current)} aria-label="Kirim pertanyaan" title="Kirim pertanyaan"><Send size={21} /><span>Kirim</span></button>
        </div>
      </form>}

      <input ref={cameraPickerRef} type="file" accept="image/*" capture="environment" onChange={(event) => void handlePhoto(event)} className="consultation-file-input" tabIndex={-1} aria-label="Ambil foto dengan kamera" />
      <input ref={galleryPickerRef} type="file" accept="image/*" onChange={(event) => void handlePhoto(event)} className="consultation-file-input" tabIndex={-1} aria-label="Pilih foto dari galeri" />

      {(showAttachDialog||tutorial?.panel==='chat-photo') && <Dialog onClose={() => setShowAttachDialog(false)} labelledBy="consultation-photo-title" className="consultation-dialog">
        <div className="consultation-dialog-heading"><div><span className="consultation-step-label">FOTO KONDISI</span><h2 id="consultation-photo-title">Tambahkan foto</h2></div><button type="button" onClick={() => setShowAttachDialog(false)} aria-label="Tutup pilihan foto"><X size={22} /></button></div>
        <p>Pilih foto tanaman, ikan, atau ayam yang ingin dirawat.</p>
        <div className="consultation-photo-options" data-tour="chat.photo-options"><button type="button" onClick={() => openPhotoPicker('camera')}><Camera size={26} /><span><strong>Ambil foto</strong><small>Buka kamera ponsel</small></span><ChevronRight size={20} /></button><button type="button" onClick={() => openPhotoPicker('gallery')}><ImagePlus size={26} /><span><strong>Pilih dari galeri</strong><small>Gunakan foto yang sudah ada</small></span><ChevronRight size={20} /></button></div>
        <p className="consultation-dialog-note">Maksimal 12 MB. Foto disiapkan di perangkat ini.{capabilities?.imageAnalysis && ' Foto yang dikirim dapat diproses layanan AI.'}</p>
      </Dialog>}
      {feedback && <div className="consultation-feedback" role="status"><Check size={18} />{feedback}</div>}
      {showPrivacy&&<Dialog onClose={() => setShowPrivacy(false)} labelledBy="consultation-privacy-title" className="consultation-dialog">
        <div className="consultation-dialog-heading">
          <h2 id="consultation-privacy-title">Privasi Tanya Tani</h2>
          <button type="button" onClick={() => setShowPrivacy(false)} aria-label="Tutup informasi privasi"><X size={22} aria-hidden="true" /></button>
        </div>
        <p>Pertanyaan dan foto Anda dapat diproses oleh layanan AI eksternal. Hindari mengirim kata sandi, nomor identitas, atau informasi pribadi yang tidak diperlukan.</p>
        <p>Gunakan jawaban sebagai informasi pendamping. Tetap amati kondisi langsung dan mintalah bantuan penyuluh pertanian, petugas perikanan, atau dokter hewan bila diperlukan.</p>
      </Dialog>}
      {preview&&<Dialog onClose={()=>setPreview(null)} labelledBy="consultation-preview-title" className="consultation-dialog"><div className="consultation-dialog-heading"><h2 id="consultation-preview-title">Foto konsultasi</h2><button type="button" onClick={()=>setPreview(null)} aria-label="Tutup foto"><X size={22}/></button></div><img className="consultation-expanded-photo" src={preview} alt="Foto konsultasi yang diperbesar"/></Dialog>}
    </section>
  );
}
