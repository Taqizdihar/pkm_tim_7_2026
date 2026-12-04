import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw } from 'lucide-react';
import { cultivationSources, type CultivationTutorial, type SourceId } from '../../../backend/src/content/cultivation.ts';
import type { CultivationDemoView } from '../tutorial/tutorialRegistry.ts';
import { CultivationScene, useReducedTutorialMotion } from './CultivationScene.tsx';
import './cultivation.css';

export function CultivationSources({ids, review}: {ids: SourceId[]; review: string}) {
  return <details className="cultivation-fold">
    <summary>Sumber panduan</summary>
    <ul>{[...new Set(ids)].map(id => {
      const source = cultivationSources[id];
      return <li key={id}>{source.publisher} · <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>;
    })}</ul>
    <p>{review}</p>
  </details>;
}

interface PlayerProps {
  tutorial: CultivationTutorial;
  thumbnail?: string;
  index: number;
  visited?: string[];
  complete?: boolean;
  completionActions?: ReactNode;
  saveMessage?: ReactNode;
  suspended?: boolean;
  preview?: boolean;
  guided?: CultivationDemoView;
  onBack: () => void;
  onStep: (index: number) => void;
  onComplete?: () => void;
  onRestart?: () => void;
}

export function TutorialPlayer({
  tutorial, thumbnail, index, visited = [], complete, completionActions, saveMessage,
  suspended, preview, guided, onBack, onStep, onComplete, onRestart,
}: PlayerProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!preview && !guided) heading.current?.focus({preventScroll: true}); }, [index, complete, preview, guided]);
  const step = tutorial.steps[index];
  const pending = tutorial.steps.findIndex(item => item.id !== step.id && !visited.includes(item.id));
  return <section className="cultivation-player" aria-label={`Tutorial ${tutorial.name}`}>
    {!preview && <button className="cultivation-back" onClick={onBack} type="button"><ArrowLeft size={19} aria-hidden="true"/> Daftar tutorial</button>}
    <header className="cultivation-page-heading" data-tour="cultivation.intro">
      <h1 ref={heading} tabIndex={-1}>{complete ? 'Tutorial selesai!' : tutorial.name}</h1>
      <p>{complete ? `Anda sudah membuka semua langkah budidaya ${tutorial.name.toLocaleLowerCase('id-ID')}.` : tutorial.method}</p>
    </header>
    {saveMessage}
    {complete ? <div className="cultivation-complete" data-tour="cultivation.complete">
      <span className="cultivation-complete__mark"><Check size={30} aria-hidden="true"/></span>
      <p>{guided ? 'Contoh selesai. Kemajuan belajar Anda tetap sama.' : 'Hasil belajar tersimpan di kemajuan tutorial.'}</p>
      <div className="cultivation-actions" data-tour="cultivation.actions">
        <button type="button" className="app-button" onClick={onRestart} disabled={!!guided}>Ulangi tutorial</button>
        <button type="button" className="app-button app-button--secondary" data-tour="cultivation.back" onClick={onBack}>Kembali ke daftar tutorial</button>
        {completionActions}
      </div>
    </div> : <>
      <div className="cultivation-progress" data-tour="cultivation.progress">
        <p>Langkah <strong>{index + 1}</strong> dari {tutorial.steps.length}</p>
        <progress aria-label={`Posisi langkah ${tutorial.name}`} value={index + 1} max={tutorial.steps.length}/>
        <div className="cultivation-progress__segments" aria-hidden="true">
          {tutorial.steps.map((item, i) => <span key={item.id}
            data-current={i === index || undefined} data-visited={visited.includes(item.id) || undefined}/>)}
        </div>
      </div>
      <div className="cultivation-lesson">
        <Playback key={step.id} {...{tutorial, step, thumbnail, suspended, preview, guided}}/>
        <div className="cultivation-instructions">
          <div className="cultivation-instructions-copy" data-tour="cultivation.instructions">
            <h2>{step.title}</h2>
            <p>{step.instruction}</p>
            <aside className="cultivation-tip"><Lightbulb size={20} aria-hidden="true"/><div><strong>Tips Tani</strong><p>{step.tip}</p></div></aside>
          </div>
          <div className="cultivation-actions cultivation-actions--steps">
            <button type="button" className="app-button app-button--secondary" disabled={index === 0} onClick={() => onStep(index - 1)}>
              <ChevronLeft size={18} aria-hidden="true"/> Kembali
            </button>
            {index < tutorial.steps.length - 1
              ? <button type="button" className="app-button" data-tour="cultivation.next" onClick={() => onStep(index + 1)}>Lanjut <ChevronRight size={18} aria-hidden="true"/></button>
              : !preview && (pending < 0
                ? <button type="button" className="app-button" data-tour="cultivation.finish" onClick={onComplete}>Selesaikan tutorial</button>
                : <button type="button" className="app-button" onClick={() => onStep(pending)}>Buka langkah tersisa</button>)}
          </div>
        </div>
      </div>
      <details className="cultivation-fold" open={preview || undefined}>
        <summary>Daftar langkah</summary>
        <ol>
          {tutorial.steps.map((item, i) => <li key={item.id}>
            <button type="button" className="cultivation-step-link" aria-current={i === index ? 'step' : undefined} onClick={() => onStep(i)}>
              <span>{i + 1}. {item.title}</span>
              {visited.includes(item.id) && <Check size={17} aria-label="Sudah dibuka"/>}
            </button>
          </li>)}
        </ol>
      </details>
      <CultivationSources ids={preview ? tutorial.steps.flatMap(item => item.sources) : step.sources} review={tutorial.review}/>
    </>}
  </section>;
}

function Playback({tutorial, step, thumbnail, suspended, preview, guided}: {
  tutorial: CultivationTutorial; step: CultivationTutorial['steps'][number];
  thumbnail?: string; suspended?: boolean; preview?: boolean; guided?: CultivationDemoView;
}) {
  const reduced = useReducedTutorialMotion();
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [run, setRun] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const isPaused = guided ? guided === 'intro' || guided === 'paused' : paused;
  const playbackTarget = guided === 'playing' ? 'cultivation.pause' : guided === 'paused' ? 'cultivation.replay' : 'cultivation.playback';
  return <div className="cultivation-demonstration">
    <CultivationScene {...{tutorial, step, thumbnail, reduced, setStatus}} inspect={preview}
      run={guided ? Number(guided === 'replaying') : run} paused={isPaused || !!suspended} onFinish={() => setEnded(true)}/>
    <div className="cultivation-playback">
      {!reduced && status !== 'failed' && <>
        <button type="button" data-tour="cultivation.replay" onClick={() => {setRun(value => value + 1); setPaused(false); setEnded(false);}}
          disabled={!guided && status !== 'ready'}>
          <RotateCcw size={17} aria-hidden="true"/> Ulangi animasi
        </button>
        <button type="button" data-tour={isPaused ? 'cultivation.playback' : 'cultivation.pause'}
          onClick={() => setPaused(value => !value)} disabled={!guided && (status !== 'ready' || ended)}>
          {isPaused ? <Play size={17} aria-hidden="true"/> : <Pause size={17} aria-hidden="true"/>}
          {guided === 'intro' ? 'Putar animasi' : isPaused ? 'Lanjutkan animasi' : 'Jeda animasi'}
        </button>
      </>}
      {reduced && <p data-tour={guided ? playbackTarget : undefined}>Ilustrasi diam · pengaturan kurangi gerak aktif</p>}
      {status === 'failed' && <p role="status" data-tour={guided && !reduced ? playbackTarget : undefined}>Paket adegan gagal dimuat. Petunjuk langkah tetap tersedia.</p>}
    </div>
    {step.growth && <p className="cultivation-scene-note">Ilustrasi pertumbuhan · waktu dipercepat</p>}
    {step.scene === 'pollination' && <p className="cultivation-scene-note">Lebah bergerak dari bunga jantan ke bunga dengan bakal buah.</p>}
    <p className="cultivation-scene-note">Simulasi belajar. Catatan perawatan Pet tetap terpisah.</p>
    {preview && <dl className="cultivation-inspection">
      <div><dt>Adegan</dt><dd>{step.scene}</dd></div><div><dt>Klip</dt><dd>{step.clip}</dd></div>
      <div><dt>Versi aset</dt><dd>{tutorial.assetVersion}</dd></div><div><dt>Versi materi</dt><dd>{tutorial.contentVersion}</dd></div>
      <div><dt>Status aset</dt><dd>{status === 'failed' ? 'Gagal dimuat atau tidak valid' : status === 'loading' ? 'Memeriksa paket' : 'Paket valid'}</dd></div>
    </dl>}
  </div>;
}
