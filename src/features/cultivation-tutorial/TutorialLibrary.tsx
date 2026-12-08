import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Search, Sprout } from 'lucide-react';
import type { CultivationProgress, CultivationTutorial } from '../../../backend/src/content/cultivation.ts';
import { findCultivationTutorial, findWrittenCultivationGuide } from '../../../backend/src/content/cultivation.ts';
import { pendingCultivationGuide, type Catalog } from '../../data/catalog.ts';
import { CultivationSources } from './TutorialPlayer.tsx';

export type LessonSpecies = Catalog['species'][number];

export function speciesThumbnail(species: LessonSpecies) {
  return species.media.find(image => image.stateKey === 'normal' &&
    /^\/(?:assets\/generated\/[a-z0-9._/-]+|api\/v1\/media\/[a-f0-9-]+\.webp)$/i.test(image.storagePath))?.storagePath;
}

function Thumb({species}: {species: LessonSpecies}) {
  const [failed, setFailed] = useState(false);
  const url = speciesThumbnail(species);
  return <span className="cultivation-thumb" aria-hidden="true">
    {url && !failed ? <img src={url} alt="" width={82} height={74} loading="lazy" onError={() => setFailed(true)}/> : <Sprout size={26}/>}
  </span>;
}

export function TutorialLibrary({species, owned, progress, onOpen, onBack, exampleSpecies}: {
  species: LessonSpecies[]; owned: Set<string>; progress?: CultivationProgress; exampleSpecies?: string;
  onOpen: (slug: string) => void; onBack: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {heading.current?.focus({preventScroll: true});}, []);
  const animated = species.flatMap(item => {
    const tutorial = findCultivationTutorial(item.slug);
    return tutorial ? [{item, tutorial, entry: progress?.tutorials[tutorial.id]}] : [];
  });
  const continuation = animated.filter(({entry}) => entry && !entry.completed)
    .sort((a, b) => b.entry!.updatedAt.localeCompare(a.entry!.updatedAt))[0];
  const ownedLessons = animated.filter(({item}) => owned.has(item.slug));
  const normalized = query.trim().toLocaleLowerCase('id-ID');
  const matches = (item: LessonSpecies, aliases: string[]) =>
    normalized.split(/\s+/).every(word => [item.name, item.slug, ...aliases].join(' ').toLocaleLowerCase('id-ID').includes(word));
  const visible = animated.filter(({item, tutorial}) => matches(item, tutorial.aliases));
  const written = species.filter(item => {
    const guide = findWrittenCultivationGuide(item.slug);
    const hasWritten = !!item.guides?.length || !!guide;
    return hasWritten && !findCultivationTutorial(item.slug) && matches(item, guide?.aliases ?? []);
  });
  const preparing = normalized ? species.filter(item=>item.additional && !item.guides?.length &&
    !findCultivationTutorial(item.slug) && !findWrittenCultivationGuide(item.slug) && matches(item,[])) : [];
  return <>
    <button className="cultivation-back" type="button" data-tour="cultivation.home" onClick={onBack}><ArrowLeft size={19} aria-hidden="true"/> Beranda</button>
    <header className="cultivation-page-heading" data-tour="cultivation.library">
      <h1 ref={heading} tabIndex={-1}>Tutorial Budidaya</h1>
      <p>Lihat cara menanam, merawat, dan memanen di pekarangan.</p>
    </header>
    {!normalized && continuation && <section className="cultivation-continuation" aria-label="Lanjutkan belajar">
      <Thumb species={continuation.item}/>
      <div><h2>Lanjutkan {continuation.item.name}</h2>
        <p>{continuation.tutorial.steps.find(step => step.id === continuation.entry?.currentStepId)?.title}</p>
        <button type="button" className="app-button" onClick={() => onOpen(continuation.item.slug)}>Lanjutkan belajar <ArrowRight size={18} aria-hidden="true"/></button>
      </div>
    </section>}
    {!normalized && !!ownedLessons.length && <section className="cultivation-list-section" aria-labelledby="cultivation-owned">
      <h2 id="cultivation-owned">Pet Saya</h2>
      <div className="cultivation-owned">
        {ownedLessons.map(({item}) => <button key={item.slug} type="button" onClick={() => onOpen(item.slug)}><Sprout size={18} aria-hidden="true"/>{item.name}</button>)}
      </div>
    </section>}
    <label className="cultivation-search">
      <span>Cari tutorial atau panduan</span>
      <span><Search size={19} aria-hidden="true"/><input type="search" placeholder="Contoh: caisim atau cabai" value={query}
        onChange={event => setQuery(event.target.value)}/></span>
    </label>
    {!!visible.length && <section className="cultivation-list-section" aria-labelledby="cultivation-plants">
      <h2 id="cultivation-plants">Tutorial tanaman</h2>
      <div className="cultivation-list">
        {visible.map(({item, tutorial, entry}) => <button key={item.slug} type="button" className="cultivation-item"
          data-tour={item.slug === exampleSpecies ? 'cultivation.species' : undefined} onClick={() => onOpen(item.slug)}>
          <Thumb species={item}/>
          <span className="cultivation-item__copy"><strong>{item.name}</strong><span>{tutorial.summary}</span>
            <span className="cultivation-item__status" data-started={!!entry}>{entry?.completed ? 'Selesai' : entry ? 'Sedang dipelajari' : 'Belum dimulai'} · {tutorial.steps.length} langkah</span>
          </span><ChevronRight size={18} aria-hidden="true"/>
        </button>)}
      </div>
    </section>}
    {!!written.length && <section className="cultivation-list-section" aria-labelledby="cultivation-written">
      <h2 id="cultivation-written">Panduan tertulis</h2>
      <div className="cultivation-list">
        {written.map(item => <button key={item.slug} type="button" className="cultivation-item" onClick={() => onOpen(item.slug)}>
          <Thumb species={item}/><span className="cultivation-item__copy"><strong>{item.name}</strong><span>Baca panduan</span></span>
          <BookOpen size={19} aria-hidden="true"/>
        </button>)}
      </div>
    </section>}
    {!!preparing.length && <section className="cultivation-list-section" aria-labelledby="cultivation-preparing">
      <h2 id="cultivation-preparing">Panduan sedang disiapkan</h2>
      <div className="cultivation-list">{preparing.map(item=><button key={item.slug} type="button" className="cultivation-item" onClick={()=>onOpen(item.slug)}>
        <Thumb species={item}/><span className="cultivation-item__copy"><strong>{item.name}</strong></span>
        <ChevronRight size={18} aria-hidden="true"/>
      </button>)}</div>
    </section>}
    {!visible.length && !written.length && !preparing.length && <p className="cultivation-empty" role="status">
      {normalized ? `Belum ada hasil untuk “${query.trim()}”.` : 'Belum ada panduan yang terbit di katalog.'}
    </p>}
  </>;
}

export function WrittenCultivation({species, tutorial, onBack, onChat}: {
  species: LessonSpecies; tutorial?: CultivationTutorial; onBack?: () => void; onChat?: () => void;
}) {
  const starter = findWrittenCultivationGuide(species.slug);
  const guides = species.guides ?? [];
  if (tutorial && !guides.length) return null;
  return <section className="cultivation-written">
    {onBack && <button type="button" className="cultivation-back" onClick={onBack}><ArrowLeft size={19} aria-hidden="true"/> Daftar tutorial</button>}
    {onBack ? <header className="cultivation-page-heading"><h1>{species.name}</h1>{(guides.length>0||starter)&&<p>Panduan tertulis</p>}</header> : <h2>Panduan tertulis {species.name}</h2>}
    {species.additional&&!guides.length&&!starter&&<div className="cultivation-notice"><p>{pendingCultivationGuide}</p>
      <p>Ilustrasi sudah tersedia. Panduan khusus akan ditambahkan setelah melalui peninjauan.</p>
    </div>}
    {guides.map((guide, i) => <details key={i} className="cultivation-fold">
      <summary>{guide.title}</summary><p className="cultivation-guide-text">{guide.bodyText}</p>
    </details>)}
    {!guides.length && starter && <>
      {starter.sections.map(section => <article key={section.id}><h2>{section.title}</h2><p>{section.body}</p></article>)}
      <CultivationSources ids={starter.sections.flatMap(item => item.sources)} review={starter.review}/>
    </>}
    {onChat&&<button type="button" className="app-button app-button--secondary" onClick={onChat}>Tanya Tani</button>}
  </section>;
}
