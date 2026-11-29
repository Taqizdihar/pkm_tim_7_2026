import {useEffect, useState} from 'react';
import {LayeredPetRenderer} from '../features/pets/animation/LayeredPetRenderer.tsx';
import {
  getPetAnimationPackage, petAnimationAssetUrl, usePetAnimationPackage,
} from '../features/pets/animation/registry.ts';
import type {PetAnimationEvent} from '../features/pets/animation/types.ts';
import {playPetAudioCue, primePetAudio} from '../utils/audioEffects.ts';
import './pet-animation-preview.css';

export const petAnimationPreviewPath = '/admin/pet-animation-preview';

const original = '/assets/generated/ayam-petelur.webp';
const pilotEntry = getPetAnimationPackage({slug: 'petelur', images: {normal: original}});
const clipLabels: Record<string, string> = {
  idle: 'Gerak tenang',
  blink: 'Kedip',
  'look-around': 'Lihat sekitar',
  petting: 'Elus',
  feed: 'Beri makan',
  drink: 'Beri minum',
  clean: 'Bersihkan kandang',
  'wing-flap': 'Regangkan sayap',
  'tail-sway': 'Gerakkan ekor',
  'small-step': 'Langkah kecil',
  rest: 'Istirahat',
  'needs-care': 'Perlu dirawat',
};
const clipLabel = (id: string) => clipLabels[id] ?? id;

export function PetAnimationMetadata({slug, source}: {slug: string; source?: string}) {
  const entry = getPetAnimationPackage({slug, images: source ? {normal: source} : {}});
  const {status, pkg} = usePetAnimationPackage(entry);
  if (slug !== pilotEntry?.speciesSlug) return null;

  const message = !entry ? 'Aset animasi belum kompatibel. Menggunakan gambar statis.' :
    status === 'ready' ? 'Animasi tersedia.' :
    status === 'failed' ? 'Paket animasi gagal dimuat. Menggunakan gambar statis.' : 'Memeriksa paket animasi…';

  return <section className="admin-animation-metadata" aria-label="Visual dan Animasi">
    <h2>Visual dan Animasi</h2>
    <div className="admin-animation-metadata-body">
      <img src={original} alt="Ilustrasi asli Ayam Petelur" width={512} height={468} />
      <div>
        <p role="status">{message}</p>
        {pkg && <>
          <p>Layered 2D · Versi {pkg.manifest.assetVersion}</p>
          <p>{Object.keys(pkg.manifest.clips).map(clipLabel).join(', ')}</p>
        </>}
        <a className="admin-primary-link" href={petAnimationPreviewPath}>Buka pratinjau animasi</a>
      </div>
    </div>
  </section>;
}

export function PetAnimationPreview({suspended = false}: {suspended?: boolean}) {
  const {status, pkg} = usePetAnimationPackage(pilotEntry);
  const [renderFailed, setRenderFailed] = useState(false);
  const ready = renderFailed ? undefined : pkg;
  const [clip, setClip] = useState('idle');
  const [event, setEvent] = useState<PetAnimationEvent>();
  const [paused, setPaused] = useState(true);
  const [neutral, setNeutral] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [debug, setDebug] = useState(false);
  const [sound, setSound] = useState(false);
  const [isolate, setIsolate] = useState(false);
  const [layerId, setLayerId] = useState('');
  const [rendererKey, setRendererKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  const play = (replay: boolean) => {
    primePetAudio(sound);
    if (replay || !paused || neutral || event?.clip !== clip) {
      setEvent(previous => ({id: String(Number(previous?.id ?? 0) + 1), clip}));
    }
    setPaused(false);
    setNeutral(false);
  };
  const reset = () => {
    setRendererKey(value => value + 1);
    setEvent(undefined);
    setNeutral(true);
    setPaused(true);
  };

  return <>
    <div className="admin-page-heading">
      <div>
        <h1>Pratinjau animasi Ayam Petelur</h1>
        <p>Bandingkan gambar asli dan rig yang dipakai anggota.</p>
      </div>
    </div>
    {status === 'loading' && <p className="admin-state" role="status">Memuat lapisan Ayam Petelur…</p>}
    {(status === 'failed' || status === 'static' || renderFailed) &&
      <p className="admin-error" role="alert">Paket animasi gagal dimuat. Ilustrasi asli masih tersedia.</p>}
    <section className="admin-panel admin-animation-preview" aria-label="Perbandingan ilustrasi">
      <div className="admin-animation-scenes">
        <div className="admin-animation-scene admin-animation-scene-live">
          <h2>Animasi</h2>
          <div className="admin-animation-canvas">
            {ready ? <LayeredPetRenderer
              key={rendererKey}
              label="Ayam Petelur saat dianimasikan"
              pkg={ready}
              event={event}
              paused={paused || suspended}
              neutral={neutral}
              speed={speed}
              debug={debug}
              sound={sound}
              onCue={playPetAudioCue}
              onError={() => setRenderFailed(true)}
            /> : <img src={original} width={512} height={468} alt="Ayam Petelur" />}
          </div>
        </div>
        <div className="admin-animation-scene">
          <h2>Ilustrasi asli</h2>
          <div className="admin-animation-canvas">
            <img src={original} width={512} height={468} alt="Ilustrasi asli Ayam Petelur" />
          </div>
        </div>
        <div className="admin-animation-scene">
          <h2>Pose netral</h2>
          <div className="admin-animation-canvas">
            {ready && <LayeredPetRenderer
              label="Ayam Petelur dalam pose netral"
              pkg={ready}
              neutral
              debug={debug}
              isolatedLayer={isolate && layerId ? layerId : null}
              onError={() => setRenderFailed(true)}
            />}
          </div>
        </div>
        {ready && <div className="admin-animation-controls">
          {reducedMotion && <p role="status">Pengurangan gerak aktif. Pratinjau menampilkan pose netral.</p>}
          <div className="admin-animation-selects">
            <label>Gerakan
              <select value={clip} onChange={e => setClip(e.target.value)} disabled={reducedMotion}>
                {Object.keys(ready.manifest.clips).map(id => <option key={id} value={id}>{clipLabel(id)}</option>)}
              </select>
            </label>
            <label>Kecepatan
              <select value={speed} onChange={e => setSpeed(Number(e.target.value))} disabled={reducedMotion}>
                <option value={.5}>0,5×</option><option value={1}>1×</option><option value={1.5}>1,5×</option>
              </select>
            </label>
          </div>
          <div className="admin-animation-actions">
            <button type="button" className="primary" onClick={() => play(false)} disabled={reducedMotion}>Putar</button>
            <button type="button" onClick={() => setPaused(true)} disabled={paused || reducedMotion}>Jeda</button>
            <button type="button" onClick={() => play(true)} disabled={reducedMotion}>Putar ulang</button>
            <button type="button" onClick={reset}>Reset pose</button>
          </div>
          <div className="admin-animation-actions">
            <label><input type="checkbox" checked={debug} onChange={e => setDebug(e.target.checked)} /> Tampilkan titik putar</label>
            <label><input type="checkbox" checked={sound} disabled={reducedMotion} onChange={e => {
              primePetAudio(e.target.checked);
              setSound(e.target.checked);
            }} /> Efek suara</label>
          </div>
        </div>}
      </div>
    </section>
    {ready && <section className="admin-panel admin-animation-layers" aria-labelledby="pet-animation-layers">
      <h2 id="pet-animation-layers">Lapisan dan titik putar</h2>
      <div className="admin-animation-actions">
        <label>Lapisan
          <select value={layerId} onChange={e => setLayerId(e.target.value)}>
            <option value="">Pilih lapisan</option>
            {[...ready.manifest.layers].sort((a, b) => a.zIndex - b.zIndex).map(layer =>
              <option key={layer.id} value={layer.id}>{layer.id} · urutan {layer.zIndex}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={isolate} disabled={!layerId}
          onChange={e => setIsolate(e.target.checked)} /> Pisahkan pada pose netral</label>
      </div>
      {ready.manifest.layers.filter(layer => layer.id === layerId).map(layer => <div key={layer.id} className="admin-animation-layer">
        {layer.asset && <img src={petAnimationAssetUrl(ready.entry, layer.asset)} alt={layer.id}
          width={layer.bounds?.[2]} height={layer.bounds?.[3]} />}
        <dl>
          <dt>Induk</dt><dd>{layer.parent ?? 'Kanvas'}</dd>
          <dt>Urutan gambar</dt><dd>{layer.zIndex}</dd>
          <dt>Titik putar (x, y)</dt><dd>{layer.pivot.join(', ')} px</dd>
          {layer.bounds && <><dt>Area tekstur (x, y, lebar, tinggi)</dt><dd>{layer.bounds.join(', ')} px</dd></>}
        </dl>
      </div>)}
    </section>}
  </>;
}
