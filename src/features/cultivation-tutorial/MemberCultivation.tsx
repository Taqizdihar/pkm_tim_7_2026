import { useEffect, useRef, useState } from 'react';
import { findCultivationTutorial, findWrittenCultivationGuide, type CultivationProgressEntry, type CultivationProgressUpdate, type CultivationTutorial } from '../../../backend/src/content/cultivation.ts';
import { memberApi } from '../../api/memberApi.ts';
import type { Cultivation } from '../../api/memberTypes.ts';
import type { Catalog } from '../../data/catalog.ts';
import type { CultivationDemoView } from '../tutorial/tutorialRegistry.ts';
import { speciesThumbnail, TutorialLibrary, WrittenCultivation, type LessonSpecies } from './TutorialLibrary.tsx';
import { TutorialPlayer } from './TutorialPlayer.tsx';
import { useCultivationProgress } from './useCultivationProgress.ts';

export interface CultivationLocation {slug: string; step: string}

interface MemberCultivationProps {
  location: CultivationLocation; pets: Cultivation[]; ready: boolean; suspended: boolean;
  demoView?: CultivationDemoView;
  onOpen: (slug: string) => void; onStep: (step: string) => void; onHome: () => void;
  onAdd: (slug: string) => void; onPet: (pet: Cultivation) => void;
  onChat: (species: LessonSpecies, pet?: Cultivation) => void;
}

export function MemberCultivation({demoView, ...props}: MemberCultivationProps) {
  const [catalog, setCatalog] = useState<LessonSpecies[]>();
  const [catalogError, setCatalogError] = useState('');
  const [attempt, retryCatalog] = useState(0);
  useEffect(() => {
    let active = true;
    setCatalogError('');
    void memberApi<Catalog>('/catalog').then(data => {
      if (active) setCatalog(data.species.filter(item => item.available !== false));
    }).catch(error => {if (active) setCatalogError(error.message);});
    return () => {active = false;};
  }, [attempt]);
  return <main className="app-content cultivation">
    {catalogError && <div className="cultivation-notice" role="alert">
      <p>{catalogError}</p><button type="button" className="app-button" onClick={() => retryCatalog(value => value + 1)}>Muat katalog lagi</button>
    </div>}
    {!catalog && !catalogError && <p role="status">Memuat tutorial budidaya…</p>}
    {demoView ? catalog && <CultivationDemo view={demoView} catalog={catalog} ready={props.ready}/> :
      <SavedMemberCultivation catalog={catalog} {...props}/>}
  </main>;
}

function SavedMemberCultivation({catalog, location, pets, ready, suspended, onOpen, onStep, onHome, onAdd, onPet, onChat}:
  MemberCultivationProps & {catalog?: LessonSpecies[]}) {
  const {progress, message, retry, record} = useCultivationProgress();
  const current = catalog?.find(item => item.slug === location.slug);
  const tutorial = current && findCultivationTutorial(current.slug);
  const canOpenWritten = current && (current.additional || !!current.guides?.length || !!findWrittenCultivationGuide(current.slug));
  const entry = tutorial && progress?.tutorials[tutorial.id];
  const activePets = pets.filter(item => item.status === 'active');
  const owned = activePets.find(item => item.species.slug === current?.slug);
  const saveMessage = message && <div className="cultivation-notice" role="status">
    <p>Kemajuan tutorial belum tersimpan. {message}</p>
    <button type="button" className="cultivation-back" onClick={() => void retry()}>Coba simpan lagi</button>
  </div>;
  return <>
    {catalog && !location.slug && <>
      {saveMessage}
      <TutorialLibrary species={catalog} owned={new Set(activePets.map(pet => pet.species.slug))} progress={progress} onOpen={onOpen} onBack={onHome}/>
    </>}
    {current && tutorial && (progress || message) && <MemberLesson key={tutorial.id} {...{current, tutorial, entry, record, saveMessage, suspended}}
      requested={location.step} onBack={() => onOpen('')} onStep={onStep}
      completionActions={<>
        {owned ? <button type="button" className="app-button app-button--secondary" onClick={() => onPet(owned)}>Buka Pet Saya</button>
          : ready && <button type="button" className="app-button app-button--secondary" onClick={() => onAdd(current.slug)}>Tambah Pet</button>}
        <button type="button" className="app-button app-button--secondary" onClick={() => onChat(current, owned)}>Tanya Tani</button>
      </>}/>}
    {current && tutorial && !progress && !message && <p role="status">Memuat kemajuan tutorial…</p>}
    {current && !tutorial && canOpenWritten && <WrittenCultivation species={current} onBack={() => onOpen('')}
      onChat={current.additional?()=>onChat(current,owned):undefined}/>}
    {catalog && location.slug && !tutorial && !canOpenWritten &&
      <><h1>Tutorial tidak tersedia</h1><button type="button" className="app-button" onClick={() => onOpen('')}>Kembali ke daftar tutorial</button></>}
  </>;
}

function CultivationDemo({view, catalog, ready}: {
  view: CultivationDemoView; catalog: LessonSpecies[]; ready: boolean;
}) {
  // Guided controls advance the tutorial scene. This branch never mounts the progress store.
  const firstSpecies = catalog.find(item => findCultivationTutorial(item.slug));
  const lesson = firstSpecies && findCultivationTutorial(firstSpecies.slug);
  const ignore = () => {};
  if (view === 'library') return <TutorialLibrary species={catalog} owned={new Set()} onOpen={ignore} onBack={ignore}
    exampleSpecies={firstSpecies?.slug}/>;
  if (!lesson || !firstSpecies) return <p role="status">Belum ada contoh tanaman yang tersedia.</p>;

  const lastIndex = lesson.steps.length - 1;
  const index = view === 'second' ? 1 : view === 'last' || view === 'complete' ? lastIndex : 0;
  return <TutorialPlayer tutorial={lesson} thumbnail={speciesThumbnail(firstSpecies)} index={index}
    visited={lesson.steps.slice(0, index + 1).map(item => item.id)}
    complete={view === 'complete'} guided={view} onBack={ignore} onStep={ignore} onComplete={ignore} onRestart={ignore}
    completionActions={<>
      {ready && <button type="button" className="app-button app-button--secondary" disabled>Tambah Pet</button>}
      <button type="button" className="app-button app-button--secondary" disabled>Tanya Tani</button>
    </>}/>;
}

function MemberLesson({current, tutorial, entry, requested, onStep, onBack, record, completionActions, saveMessage, suspended}: {
  current: LessonSpecies; tutorial: CultivationTutorial; entry?: CultivationProgressEntry; requested: string;
  onStep: (id: string) => void; onBack: () => void;
  record: (change: Omit<CultivationProgressUpdate, 'expectedUpdatedAt'>) => void;
  completionActions: React.ReactNode; saveMessage: React.ReactNode; suspended: boolean;
}) {
  const findIndex = (id?: string) => tutorial.steps.findIndex(step => step.id === id);
  const [fallbackStep] = useState(entry?.currentStepId);
  const requestedIndex = findIndex(requested);
  const index = Math.max(0, requestedIndex >= 0 ? requestedIndex : findIndex(fallbackStep));
  const step = tutorial.steps[index];
  const [viewed, setViewed] = useState(() => new Set(entry?.visitedStepIds));
  const [restartStamp, setRestartStamp] = useState<string>();
  const complete = !!entry?.completed && (requested === 'selesai' || (!requested && restartStamp === undefined));
  const completedFromSave = !!entry?.completed && !!requested && entry.currentStepId === step.id &&
    entry.updatedAt !== restartStamp;
  const [finishing, setFinishing] = useState(false);
  const shownComplete = complete || (finishing && completedFromSave);
  useEffect(() => {
    if (shownComplete && requested && requested !== 'selesai') onStep('selesai');
  }, [shownComplete, requested]);
  const last = useRef('');
  const recordStep = (stepId: string, operation: CultivationProgressUpdate['operation']) => {
    record({tutorialId: tutorial.id, contentVersion: tutorial.contentVersion, stepId, operation});
  };
  useEffect(() => {
    if (shownComplete || last.current === step.id) return;
    last.current = step.id;
    setViewed(previous => new Set(previous).add(step.id));
    recordStep(step.id, 'visit');
  }, [step.id, shownComplete]);
  const move = (id: string) => {
    onStep(id);
    window.scrollTo({top: 0, behavior: 'instant'});
  };
  const restart = () => {
    const id = tutorial.steps[0].id;
    setRestartStamp(entry?.updatedAt ?? '');
    setFinishing(false);
    setViewed(new Set([id]));
    last.current = id;
    recordStep(id, 'restart');
    move(id);
  };
  return <>
    <TutorialPlayer {...{tutorial, index, onBack, completionActions, saveMessage, suspended}} thumbnail={speciesThumbnail(current)}
      visited={[...viewed]} complete={shownComplete} onStep={next => move(tutorial.steps[next].id)}
      onComplete={() => {setFinishing(true); recordStep(step.id, 'complete');}} onRestart={restart}/>
    {!shownComplete && <WrittenCultivation species={current} tutorial={tutorial}/>}
  </>;
}
