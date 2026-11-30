import {useEffect, useRef, useState} from 'react';
import type {CSSProperties} from 'react';
import {LayeredPetRenderer} from '../features/pets/animation/LayeredPetRenderer.tsx';
import type {PetSceneGuides} from '../features/pets/animation/LayeredPetRenderer.tsx';
import {
  getPetAnimationPackage, petAnimationAssetUrl, petelurAnimationV1, usePetAnimationPackage,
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
  'idle-peck': 'Patuk tanah',
  'idle-scratch': 'Kais tanah',
  'idle-feather-settle': 'Rapikan bulu',
  'needs-care-look': 'Lihat sekitar perlahan',
};
const clipLabel = (id: string) => clipLabels[id] ?? id;

const sizes = {
  compact: 'Ponsel ringkas',
  home: 'Beranda ponsel',
  care: 'Dialog perawatan',
  desktop: 'Habitat desktop',
};

function sceneGuides(clip: string, version: string): PetSceneGuides {
  const fixed: PetSceneGuides['fixed'] = [
    {label: 'Pijakan dekat', point: [241, 619]},
    {label: 'Pijakan jauh', point: [371, 614]},
  ];
  if (version === '1.1' && clip === 'feed') fixed.push({label: 'Permukaan pakan', point: [728, 627]});
  if (version === '1.1' && clip === 'drink') fixed.push({label: 'Permukaan air', point: [736, 611]});
  return {fixed, moving: [
    {label: 'Paruh', layer: 'head', point: [613, 105]},
    {label: 'Kaki dekat', layer: 'foot-near', point: [241, 619]},
    {label: 'Kaki jauh', layer: 'foot-far', point: [371, 614]},
  ]};
}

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
  const [version, setVersion] = useState('1.1');
  const {status, pkg} = usePetAnimationPackage(version === '1' ? petelurAnimationV1 : pilotEntry);
  const [failedVersion, setFailedVersion] = useState('');
  const renderFailed = failedVersion === version;
  const ready = renderFailed ? undefined : pkg;
  const [clip, setClip] = useState('idle');
  const [event, setEvent] = useState<PetAnimationEvent>();
  const [paused, setPaused] = useState(false);
  const [neutral, setNeutral] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [size, setSize] = useState('desktop');
  const [debug, setDebug] = useState(false);
  const [contact, setContact] = useState(false);
  const [sound, setSound] = useState(false);
  const [isolate, setIsolate] = useState(false);
  const [layerId, setLayerId] = useState('');
  const [rendererKey, setRendererKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [inspection, setInspection] = useState<{clip: string; timeMs: number}>();
  const timeline = useRef<HTMLInputElement>(null);
  const elapsed = useRef<HTMLOutputElement>(null);
  const activeClip = useRef('neutral');
  const sceneAspect = ready ? `${ready.manifest.canvas.width} / ${ready.manifest.canvas.height}` : undefined;
  const selected = ready?.manifest.clips[clip] ? clip : 'idle';
  const reportProgress = (clipId: string, timeMs: number) => {
    activeClip.current = clipId;
    if (clipId !== selected) return;
    const position = Math.round(timeMs);
    if (timeline.current && Number(timeline.current.value) !== position) timeline.current.value = String(position);
    if (elapsed.current) {
      const label = `${(timeMs / 1000).toFixed(2).replace('.', ',')} dtk`;
      if (elapsed.current.value !== label) elapsed.current.value = label;
    }
  };

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  const play = (replay: boolean) => {
    primePetAudio(sound);
    if (selected === 'idle' && (replay || neutral)) {
      setRendererKey(value => value + 1);
      setEvent(undefined);
    } else if (replay || neutral || (!inspection && selected !== 'idle' && activeClip.current !== selected)) {
      setEvent({id: crypto.randomUUID(), clip: selected});
    }
    setInspection(undefined);
    setPaused(false);
    setNeutral(false);
  };
  const reset = () => {
    setRendererKey(value => value + 1);
    setEvent(undefined);
    setInspection(undefined);
    reportProgress(selected, 0);
    setNeutral(true);
    setPaused(true);
  };
  const seek = (id: string, timeMs: number) => {
    setInspection({clip: id, timeMs});
    setPaused(true);
    setNeutral(false);
  };

  return <>
    <div className="admin-page-heading">
      <div>
        <h1>Pratinjau animasi Ayam Petelur</h1>
        <p>Bandingkan gerakan V1 dan V1.1 pada ukuran tampilan anggota.</p>
      </div>
    </div>
    {status === 'loading' && <p className="admin-state" role="status">Memuat lapisan Ayam Petelur…</p>}
    {(status === 'failed' || status === 'static' || renderFailed) &&
      <p className="admin-error" role="alert">Paket animasi gagal dimuat. Ilustrasi asli masih tersedia.</p>}
    <section className="admin-panel admin-animation-preview" aria-label="Perbandingan ilustrasi">
      <div className="admin-animation-scenes">
        <div className="admin-animation-scene admin-animation-scene-live">
          <h2>Animasi V{version}</h2>
          <div className="admin-animation-canvas" data-size={size} style={{'--scene-aspect': sceneAspect} as CSSProperties}>
            {ready ? <LayeredPetRenderer
              key={rendererKey}
              label="Ayam Petelur saat dianimasikan"
              pkg={ready}
              event={event}
              paused={paused || suspended}
              neutral={neutral}
              speed={speed}
              debug={debug}
              guides={contact ? sceneGuides(selected, version) : undefined}
              sound={sound}
              ambient={selected === 'idle'}
              inspection={inspection?.clip === selected ? inspection : undefined}
              onProgress={reportProgress}
              onCue={playPetAudioCue}
              onError={() => setFailedVersion(version)}
            /> : <img src={original} width={512} height={468} alt="Ayam Petelur" />}
          </div>
        </div>
        <div className="admin-animation-controls">
          {reducedMotion && <p role="status">Pengurangan gerak aktif. Pratinjau menampilkan pose netral.</p>}
          <div className="admin-animation-selects">
            <label>Versi
              <select value={version} onChange={e => {
                if (timeline.current) seek(selected, Number(timeline.current.value));
                setEvent(undefined);
                setLayerId('');
                setVersion(e.target.value);
              }}>
                <option value="1.1">V1.1</option><option value="1">V1</option>
              </select>
            </label>
            <label>Ukuran adegan
              <select value={size} onChange={e => setSize(e.target.value)}>
                {Object.entries(sizes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          {ready && <>
            <div className="admin-animation-selects">
              <label>Gerakan
                <select value={selected} onChange={e => {
                  setClip(e.target.value);
                  seek(e.target.value, 0);
                }} disabled={reducedMotion}>
                  {Object.keys(ready.manifest.clips).map(id => <option key={id} value={id}>{clipLabel(id)}</option>)}
                </select>
              </label>
              <label>Kecepatan
                <select value={speed} onChange={e => setSpeed(Number(e.target.value))} disabled={reducedMotion}>
                  <option value={.5}>0,5×</option><option value={1}>1×</option><option value={1.5}>1,5×</option>
                </select>
              </label>
            </div>
            <div className="admin-animation-timeline">
              <label htmlFor="animation-time">Posisi klip</label>
              <output ref={elapsed} htmlFor="animation-time" aria-live="off">0,00 dtk</output>
              <input id="animation-time" ref={timeline} type="range" min={0} step={1}
                max={ready.manifest.clips[selected].durationMs} defaultValue={0} disabled={reducedMotion}
                onChange={e => seek(selected, Number(e.target.value))} />
            </div>
            <div className="admin-animation-actions">
              <button type="button" className="primary" onClick={() => play(false)} disabled={reducedMotion}>Putar</button>
              <button type="button" onClick={() => setPaused(true)} disabled={paused || reducedMotion}>Jeda</button>
              <button type="button" onClick={() => play(true)} disabled={reducedMotion}>Putar ulang</button>
              <button type="button" onClick={reset}>Reset pose</button>
            </div>
            <div className="admin-animation-actions">
              <label><input type="checkbox" checked={debug} onChange={e => setDebug(e.target.checked)} /> Tampilkan titik putar</label>
              <label><input type="checkbox" checked={contact} onChange={e => setContact(e.target.checked)} /> Tampilkan titik kontak</label>
              <label><input type="checkbox" checked={sound} disabled={reducedMotion} onChange={e => {
                primePetAudio(e.target.checked);
                setSound(e.target.checked);
              }} /> Efek suara</label>
            </div>
          </>}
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
              onError={() => setFailedVersion(version)}
            />}
          </div>
        </div>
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
