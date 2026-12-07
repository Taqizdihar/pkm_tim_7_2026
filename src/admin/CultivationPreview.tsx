import { AdminLink } from './AdminLink.tsx';
import { useRef, useState } from 'react';
import { cultivationTutorials, findCultivationTutorial } from '../../backend/src/content/cultivation.ts';
import { TutorialPlayer } from '../features/cultivation-tutorial/TutorialPlayer.tsx';

export function CultivationPreview({suspended}: {suspended: boolean}) {
  const [slug, select] = useState(cultivationTutorials[0].slug);
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const tutorial = findCultivationTutorial(slug)!;
  return <>
    <div className="admin-page-heading"><div>
      <h1>Pratinjau Tutorial Budidaya</h1>
      <p>Periksa animasi dan sumber setiap langkah. Materi tutorial dikelola di repositori.</p>
    </div></div>
    <div className="admin-tabs" role="navigation" aria-label="Jenis panduan">
      <AdminLink href="/admin/guides">Panduan tertulis</AdminLink>
      <AdminLink href="/admin/guides/tutorials" aria-current="page">Tutorial animasi</AdminLink>
    </div>
    <div className="admin-toolbar cultivation-preview-tools">
      <label>Jenis tanaman<select value={slug} onChange={event => {select(event.target.value); setIndex(0);}}>
        {cultivationTutorials.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
      </select></label>
      <button type="button" onClick={() => setWidth(value => !value)} aria-pressed={width}>{width ? 'Lebar penuh' : 'Lebar ponsel'}</button>
    </div>
    <div ref={viewport} className={`cultivation cultivation-preview${width ? ' cultivation-preview--phone' : ''}`}>
      <TutorialPlayer key={slug} {...{tutorial, index, suspended}}
        onStep={next => {setIndex(next); viewport.current?.scrollIntoView({block:'start'});}}
        onBack={() => setIndex(0)} preview/>
    </div>
  </>;
}
