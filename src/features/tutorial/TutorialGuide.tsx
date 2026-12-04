import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {BookOpen, Check} from 'lucide-react';
import {activateTutorialMutationGuard} from '../../api/memberApi.ts';
import {Dialog} from '../../components/ui/Dialog.tsx';
import type {TutorialOverlay} from './TutorialOverlay.tsx';
import {TUTORIAL_CHAPTERS, tutorialSteps, type TutorialAvailability, type TutorialStep} from './tutorialRegistry.ts';
import {useTutorialProgress} from './tutorialPersistence.ts';
import {tutorialActionScene, type TutorialScene} from './tutorialScene.ts';
import './tutorialGuide.css';

type ChapterId = (typeof TUTORIAL_CHAPTERS)[number]['id'];
type Run = {chapter: ChapterId; steps: TutorialStep[]; index: number; scene: TutorialScene; expectsDialog: boolean; offsets: Map<number, number>};
type Opening = {element: HTMLElement | null; x: number; y: number; url: string};
const historyKey = 'dewiSriGuidedTour';

interface Props {
  memberId: string;
  available: TutorialAvailability;
  home: boolean;
  busy: boolean;
  onScene: (scene: TutorialScene | null) => boolean;
  onHome: () => void;
  children: (options: {open: (element: HTMLElement) => void; invitation?: ReactNode}) => ReactNode;
}

export function TutorialGuide({memberId, available, home, busy, onScene, onHome, children}: Props) {
  const {progress, error, loading, reload, dismissInvitation, save, flush} = useTutorialProgress(memberId, true);
  const [menu, setMenu] = useState<'start' | 'chapters' | 'complete' | null>(null);
  const [finished, setFinished] = useState<ChapterId>('intro');
  const [loadingTour, setLoadingTour] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [overlay, setOverlay] = useState<typeof TutorialOverlay>();
  const [run, setRun] = useState<Run | null>(null);
  const [exitRequested, setExitRequested] = useState(false);
  const [invitationHidden, setInvitationHidden] = useState(false);
  const latestRun = useRef<Run | null>(null);
  const releaseGuard = useRef<() => void>(undefined);
  const opening = useRef<Opening>(undefined);
  const transition = useRef(0);
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    const back = () => { if (latestRun.current) setExitRequested(true); };
    window.addEventListener('popstate', back);
    return () => {
      alive.current = false;
      transition.current++;
      window.removeEventListener('popstate', back);
      releaseGuard.current?.();
      if (history.state?.[historyKey]) history.replaceState(null, '', location.href);
    };
  }, []);

  const remember = (element: HTMLElement | null) => {
    opening.current = {element, x: window.scrollX, y: window.scrollY, url: location.href};
  };
  const restoreOpening = () => {
    const from = opening.current;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!alive.current || !from) return;
      if (location.href === from.url) window.scrollTo({left:from.x, top:from.y, behavior:'instant'});
      const target = from.element?.isConnected ? from.element :
        document.querySelector<HTMLElement>('[data-tour="home.tutorial"], #page-content [data-tour="profile.tutorial"]') ??
        document.querySelector<HTMLElement>('#page-content');
      target?.focus({preventScroll:true});
    }));
  };
  const open = (element: HTMLElement) => {
    if (busy || latestRun.current || document.querySelector('dialog[open]')) return;
    remember(element);
    setLoadFailed(false);
    setMenu('start');
    void import('./TutorialOverlay.tsx').catch(() => {});
    void reload();
  };
  const closeMenu = () => {
    transition.current++;
    setLoadingTour(false);
    setMenu(null);
    restoreOpening();
  };

  const entryFor = (chapter: ChapterId) => chapter === 'intro' ? progress?.intro : progress?.chapters[chapter];
  const makeRun = (chapter: ChapterId, steps: TutorialStep[], index: number, calendarOffset: number, offsets?: Map<number, number>): Run => {
    const step = steps[index];
    const scene: TutorialScene = {screen:step.screen, panel:step.panel, calendarOffset, stepId:step.id,
      cultivationView:step.cultivationView, archivedList:step.archivedList};
    return {chapter,steps,index,scene,expectsDialog:onScene(scene),offsets:new Map(offsets).set(index,calendarOffset)};
  };

  async function start(chapter: ChapterId, resume = false) {
    if (loadingTour || busy || latestRun.current) return;
    const token = ++transition.current;
    setLoadingTour(true);
    setLoadFailed(false);
    try {
      const {TutorialOverlay: Presentation} = await import('./TutorialOverlay.tsx');
      if (!alive.current || token !== transition.current) return;
      const steps = tutorialSteps(chapter,available);
      if (!steps.length) throw new Error('Panduan kosong.');
      const savedIndex = resume ? steps.findIndex(step => step.id === entryFor(chapter)?.lastStepId) : 0;
      if (menu === 'complete') remember(null);
      releaseGuard.current = activateTutorialMutationGuard();
      history.pushState({...history.state,[historyKey]:true},'',location.href);
      const next = makeRun(chapter,steps,Math.max(0,savedIndex),0);
      latestRun.current = next;
      setOverlay(() => Presentation);
      setMenu(null);
      setRun(next);
      save(chapter,steps[next.index].id,resume?'resume':'start');
    } catch {
      if (alive.current && token === transition.current) setLoadFailed(true);
    } finally {
      if (alive.current && token === transition.current) setLoadingTour(false);
    }
  }

  const stop = (completed: boolean) => {
    const current = latestRun.current;
    if (!current) return;
    if (completed) save(current.chapter,current.steps[current.index].id,'complete');
    else flush();
    latestRun.current = null;
    setRun(null);
    setExitRequested(false);
    onScene(null);
    if (history.state?.[historyKey]) history.back();
    if (completed) {
      setFinished(current.chapter);
      setMenu('complete');
    } else restoreOpening();
  };

  const move = (from: Run, direction: number, useAction: boolean) => {
    if (latestRun.current !== from) return;
    const nextIndex = from.index+direction;
    if (nextIndex < 0) return;
    if (nextIndex === from.steps.length) { stop(true); return; }
    const step = from.steps[from.index];
    const nextStep = from.steps[nextIndex];
    const command = useAction && step.interaction?.action;
    const scene = command ? tutorialActionScene(command,step,from.scene.calendarOffset) : from.scene;
    const offset = direction < 0 ? from.offsets.get(nextIndex)??0 : scene.calendarOffset;
    const next = makeRun(from.chapter,from.steps,nextIndex,offset,from.offsets);
    latestRun.current = next;
    setRun(next);
    save(next.chapter,nextStep.id,'checkpoint');
  };

  const cancelExit = () => {
    if (!history.state?.[historyKey]) history.pushState({...history.state,[historyKey]:true},'',location.href);
    setExitRequested(false);
  };
  const invitation = home && !busy && !run && !menu && !loading && !error && progress && !progress.invitationDismissed && !progress.intro && !invitationHidden
    ? <aside className="tutorial-invitation" aria-label="Undangan panduan">
        <div><strong>Baru menggunakan Dewi Sri?</strong><p>Kenali Pet, jadwal, dan cara mencatat perawatan.</p></div>
        <div className="tutorial-menu-actions">
          <button type="button" className="app-button" onClick={event=>open(event.currentTarget)}>Mulai panduan</button>
          <button type="button" className="app-button app-button--secondary" onClick={()=>{setInvitationHidden(true);dismissInvitation();}}>Nanti saja</button>
        </div>
      </aside> : undefined;
  const intro = entryFor('intro');
  const currentStep = run?.steps[run.index];
  const commandedScene = currentStep?.interaction && run ? tutorialActionScene(currentStep.interaction.action,currentStep,run.scene.calendarOffset) : null;
  const nextStep = run?.steps[run.index+1];
  const safe = commandedScene && nextStep && commandedScene.screen===nextStep.screen && commandedScene.panel===nextStep.panel;
  const Presentation = overlay;

  useLayoutEffect(() => {
    if (!run || !releaseGuard.current) return;
    return () => {
      if (!latestRun.current) {
        releaseGuard.current?.();
        releaseGuard.current = undefined;
      }
    };
  }, [run]);

  return <>
    {children({open,invitation})}
    {run && currentStep && Presentation && <Presentation
      step={run.scene.panel && !run.expectsDialog ? {...currentStep, target:undefined,
        description:currentStep.fallback??currentStep.description} : currentStep} index={run.index} total={run.steps.length}
      chapterTitle={TUTORIAL_CHAPTERS.find(chapter=>chapter.id===run.chapter)?.title}
      targetScope={{dialog:run.expectsDialog}}
      onPrevious={()=>move(run,-1,false)} onNext={()=>move(run,1,!!safe)}
      onSkip={currentStep.optional ? ()=>move(run,1,false) : undefined}
      onInteract={safe ? ()=>move(run,1,true) : undefined}
      onExit={()=>stop(false)} exitRequested={exitRequested} onCancelExit={cancelExit}/>}
    {menu && <Dialog labelledBy="tutorial-menu-heading" className="tutorial-menu" onClose={menu==='complete'?()=>{setMenu(null);onHome();}:closeMenu}>
      <div className="tutorial-menu-heading">
        <span className="tutorial-menu-icon" aria-hidden="true">{menu==='complete'?<Check size={25}/>:<BookOpen size={24}/>}</span>
        <h2 id="tutorial-menu-heading">{menu==='complete'?'Panduan selesai!':menu==='chapters'?'Panduan per fitur':intro?.status==='in-progress'?'Lanjutkan panduan?':intro?.status==='completed'?'Pelajari kembali Dewi Sri':'Mari mengenal Dewi Sri'}</h2>
      </div>
      {error && <p className="tutorial-menu-status" role="status">{error} <button type="button" className="text-button" onClick={()=>void reload()}>Coba lagi</button></p>}
      {loadFailed && <p className="tutorial-menu-status" role="alert">Panduan belum dapat dibuka. Coba lagi.</p>}
      {loadingTour && <p role="status">Menyiapkan panduan…</p>}
      {menu==='start' && <>
        <p>{intro?.status==='in-progress'?'Lanjutkan dari langkah terakhir atau mulai dari awal.':intro?.status==='completed'?'Ulangi panduan awal atau pilih cara memakai satu fitur.':'Kenali Pet, Tutorial Budidaya, jadwal, cuaca, dan Tanya Tani. Selama panduan, Anda bisa mencoba tanpa mengubah data kebun.'}</p>
        <div className="tutorial-menu-actions">
          <button type="button" className="app-button" data-tour="tutorial.start" disabled={loadingTour} onClick={()=>void start('intro',intro?.status==='in-progress')}>{intro?.status==='in-progress'?'Lanjutkan':intro?.status==='completed'?'Ulangi panduan awal':'Mulai panduan'}</button>
          {intro?.status==='in-progress' && <button type="button" className="app-button app-button--secondary" disabled={loadingTour} onClick={()=>void start('intro')}>Mulai dari awal</button>}
          <button type="button" className="app-button app-button--secondary" onClick={()=>setMenu('chapters')}>Pilih panduan fitur</button>
        </div>
        <WrittenGuide/>
        <button type="button" className="text-button tutorial-menu-dismiss" onClick={closeMenu}>Nanti saja</button>
      </>}
      {menu==='chapters' && <>
        <ul className="tutorial-chapters" data-tour="tutorial.chapter-list">{TUTORIAL_CHAPTERS.filter(chapter=>chapter.id!=='intro').map(chapter=>{
          const status=entryFor(chapter.id)?.status;
          return <li key={chapter.id}><div><h3>{chapter.title}</h3><p>{chapter.description}</p></div><div className="tutorial-menu-actions">
            <button type="button" className="app-button app-button--secondary" aria-label={`${status==='completed'?'Ulangi':status==='in-progress'?'Lanjutkan':'Mulai'} ${chapter.title}`} disabled={loadingTour} onClick={()=>void start(chapter.id,status==='in-progress')}>{status==='completed'?'Ulangi':status==='in-progress'?'Lanjutkan':'Mulai'}</button>
            {status==='in-progress'&&<button type="button" className="text-button tutorial-menu-dismiss" aria-label={`Mulai ${chapter.title} dari awal`} disabled={loadingTour} onClick={()=>void start(chapter.id)}>Dari awal</button>}
          </div></li>;
        })}</ul>
        <button type="button" className="app-button app-button--secondary" onClick={()=>setMenu('start')}>Kembali ke panduan</button>
      </>}
      {menu==='complete' && <>
        <p>{TUTORIAL_CHAPTERS.find(chapter=>chapter.id===finished)?.title} dapat dibuka kembali kapan saja dari menu Panduan.</p>
        <div className="tutorial-menu-actions">
          <button type="button" className="app-button" onClick={()=>{setMenu(null);onHome();requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-tour="home.tutorial"]')?.focus());}}>Kembali ke Beranda</button>
          <button type="button" className="app-button app-button--secondary" onClick={()=>setMenu('chapters')}>Pelajari fitur lain</button>
        </div>
      </>}
    </Dialog>}
  </>;
}

function WrittenGuide() {
  return <details className="tutorial-written"><summary>Panduan tertulis</summary>
    <ol>
      <li><strong>Tambahkan Pet Anda.</strong> Buka Pet Saya, pilih jenis dan beri nama. Satu Pet dapat mewakili satu tanaman, satu hewan, atau satu kelompok yang Anda rawat.</li>
      <li><strong>Catat setelah merawat.</strong> Gunakan Rawat Bersama untuk beberapa Pet sejenis. Atur jadwal untuk mengingat perawatan berikutnya.</li>
      <li><strong>Pelajari budidaya.</strong> Buka Tutorial Budidaya dari Beranda untuk melihat contoh cara menanam dan memanen. Progres belajar tersimpan terpisah dari catatan perawatan.</li>
      <li><strong>Gunakan foto.</strong> Ambil atau pilih foto, lalu beri keterangan. AI dapat menganalisis foto saat layanannya terhubung.</li>
      <li><strong>Baca lagi jawabannya.</strong> Buka Riwayat konsultasi dan periksa keterangan pada setiap jawaban, seperti panduan lokal atau jawaban AI.</li>
    </ol>
    <p>Indikator Pet merangkum catatan perawatan. Periksa sendiri kondisi tanaman dan hewan Anda.</p>
  </details>;
}
