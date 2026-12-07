import { AdminLink } from './AdminLink.tsx';
import {useEffect, useMemo, useRef, useState} from 'react';
import type {CSSProperties} from 'react';
import {PetVisual, quantityLabel} from '../features/pets/PetVisual.tsx';
import {AnimationController} from '../features/pets/animation/animationController.ts';
import {plantCareState} from '../features/pets/animation/botanicalPlayback.ts';
import {LayeredPetRenderer} from '../features/pets/animation/LayeredPetRenderer.tsx';
import type {PetSceneGuides} from '../features/pets/animation/LayeredPetRenderer.tsx';
import {
  getPetAnimationPackage, petAnimationAssetUrl, usePetAnimationPackage,
} from '../features/pets/animation/registry.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {PetAnimationEvent, PetAnimationPackage, PetAnimationProgress, PetAnimationStatus, Point} from '../features/pets/animation/types.ts';
import {playPetAudioCue, primePetAudio} from '../utils/audioEffects.ts';
import {animationPreviewProfile, animationPreviewProfiles, previewClipLabel} from './petAnimationPreviewProfiles.ts';
import type {AnimationPreviewProfile, PreviewVersion} from './petAnimationPreviewProfiles.ts';
import {botanicalContactGuides, botanicalTrajectories, type HangingFruitDiagnostic} from './botanicalAnimationGuides.ts';
import './pet-animation-preview.css';

export const petAnimationPreviewPath = '/admin/pet-animation-preview';

const secondsLabel = (elapsed: number) => `${(elapsed / 1000).toFixed(2).replace('.', ',')} dtk`;

const sizes = {
  compact: 'Beranda ponsel 320 px',
  home: 'Beranda ponsel 390 px',
  care: 'Dialog perawatan 390 px',
  desktop: 'Habitat desktop',
};

function contactGuides(pkg: PetAnimationPackage, clip: string, aquatic: AnimationPreviewProfile['aquatic'], botanical: PreviewVersion['botanical'],
  fruit?: HangingFruitDiagnostic): PetSceneGuides {
  const {manifest} = pkg;
  if (botanical) return botanicalContactGuides(manifest, clip, botanical, botanical.props, fruit);
  if (aquatic) {
    const layers = new Map(manifest.layers.map(layer => [layer.id, layer]));
    const landmarks = [
      ['pectoral-near', 'Sirip dada'], ['pelvic-near', 'Sirip perut'],
      ['tail-fin', 'Pangkal ekor'],
    ];
    const spine = (layers.get('body')?.deform?.anchors ?? []).flatMap(id => {
      const layer = layers.get(id);
      return layer ? [{label: id, layer: id, point: layer.pivot}] : [];
    });
    const feed = clip === 'feed' ? ['feed-pellet-a', 'feed-pellet-b'].flatMap((id, index) => {
      const layer = layers.get(id);
      return layer ? [{label: `Pakan ${index + 1}`, point: layer.pivot}] : [];
    }) : [];
    const moving: PetSceneGuides['moving'] = [
      {label: 'Mulut', layer: 'head', point: aquatic.mouthContact},
      ...landmarks.flatMap(([id, label]) => {
        const layer = layers.get(id);
        return layer ? [{label, layer: id, point: layer.pivot}] : [];
      }),
    ];
    if (aquatic.showTailTipContact) moving.push({label: 'Ujung ekor', layer: 'tail-fin', point: aquatic.tailTip});
    return {fixed: feed, moving, chains: [{label: 'Garis tengah tubuh', points: spine}]};
  }
  const fixed: PetSceneGuides['fixed'] = [
    {label: 'Pijakan dekat', point: [241, 619]},
    {label: 'Pijakan jauh', point: [371, 614]},
  ];
  if (manifest.assetVersion !== '1.0.0' && clip === 'feed') fixed.push({label: 'Permukaan pakan', point: [728, 627]});
  if (manifest.assetVersion !== '1.0.0' && clip === 'drink') fixed.push({label: 'Permukaan air', point: [736, 611]});
  return {fixed, moving: [
    {label: 'Paruh', layer: 'head', point: [613, 105]},
    {label: 'Kaki dekat', layer: 'foot-near', point: [241, 619]},
    {label: 'Kaki jauh', layer: 'foot-far', point: [371, 614]},
  ]};
}

function motionPaths(pkg: PetAnimationPackage, clip: string, aquatic: AnimationPreviewProfile['aquatic'], botanical: PreviewVersion['botanical'],
  fruit?: HangingFruitDiagnostic): NonNullable<PetSceneGuides['paths']> {
  const {manifest} = pkg;
  const controller = new AnimationController(manifest);
  const rig = createRig(manifest.layers, manifest.plantedFeet);
  const landmarks: {id: string; label: string; point?: Point}[] = botanical ? botanicalTrajectories(botanical, fruit) : aquatic
    ? [{id: 'fish-motion-root', label: 'Lintasan renang'}, {id: 'tail-fin', label: 'Lintasan ekor', point: aquatic.tailTip}]
    : [{id: 'head', label: 'Sambungan kepala'}, {id: 'foot-near', label: 'Kaki dekat'}];
  const tracked = landmarks.flatMap(({id, label, point}) => {
    const index = manifest.layers.findIndex(layer => layer.id === id);
    return index < 0 ? [] : [{index, label, point: point ?? manifest.layers[index].pivot, points: [] as Point[]}];
  });
  for (let frame = 0; frame <= 60; frame++) {
    controller.seek(clip, manifest.clips[clip].durationMs * frame / 60);
    const transforms = rig.calculate(controller.pose);
    for (const {index, point, points} of tracked) points.push(transformPoint(transforms[index].matrix, point));
  }
  const paths = tracked.map(({label, points}) => ({label, points}));
  if (aquatic || botanical) {
    const {width, height} = manifest.canvas;
    paths.push({label: botanical ? 'Batas kanvas kebun' : 'Batas kanvas kolam', points: [[2, 2], [width - 2, 2], [width - 2, height - 2], [2, height - 2], [2, 2]]});
  }
  return paths;
}

export function PetAnimationMetadata({slug, source}: {slug: string; source?: string}) {
  const profile = animationPreviewProfile(slug);
  const entry = getPetAnimationPackage({slug, images: source ? {normal: source} : {}});
  const {status, pkg} = usePetAnimationPackage(entry);
  if (!profile) return null;
  const {species, originalSize} = profile;

  const message = !entry ? 'Aset animasi belum kompatibel. Menggunakan gambar statis.' :
    status === 'ready' ? 'Animasi tersedia.' :
    status === 'failed' ? 'Paket animasi gagal dimuat. Menggunakan gambar statis.' : 'Memeriksa paket animasi…';

  return <section className="admin-animation-metadata" aria-label="Visual dan Animasi">
    <h2>Visual dan Animasi</h2>
    <div className="admin-animation-metadata-body">
      <img src={species.images.normal} alt={`Ilustrasi asli ${species.name}`} width={originalSize[0]} height={originalSize[1]} />
      <div>
        <p role="status">{message}</p>
        {pkg && <>
          <p>Layered 2D · Versi {pkg.manifest.assetVersion}</p>
          <p>{Object.keys(pkg.manifest.clips).map(id => previewClipLabel(profile, id)).join(', ')}</p>
        </>}
        <AdminLink className="admin-primary-link" href={`${petAnimationPreviewPath}?species=${encodeURIComponent(slug)}`}>Buka pratinjau animasi</AdminLink>
      </div>
    </div>
  </section>;
}

function useReducedMotionPreference() {
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  return reducedMotion;
}

function SceneSizeSelect({size, onChange}: {size: string; onChange: (value: string) => void}) {
  return <label>Ukuran adegan
    <select value={size} onChange={e => onChange(e.target.value)}>
      {Object.entries(sizes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>;
}

function SoundToggle({sound, reducedMotion, onChange}: {
  sound: boolean; reducedMotion: boolean; onChange: (value: boolean) => void;
}) {
  return <label><input type="checkbox" checked={sound} disabled={reducedMotion} onChange={e => {
    primePetAudio(e.target.checked);
    onChange(e.target.checked);
  }} /> Efek suara</label>;
}

function PlaybackStatus({status, name}: {status: PetAnimationStatus; name: string}) {
  if (status === 'loading') return <p className="admin-state" role="status">Memuat lapisan {name}…</p>;
  if (status === 'failed' || status === 'static') {
    return <p className="admin-error" role="alert">Paket animasi gagal dimuat. Ilustrasi asli masih tersedia.</p>;
  }
  return null;
}

interface PreviewModeProps {profile: AnimationPreviewProfile; suspended: boolean; reducedMotion: boolean}

function ProductionPlayback({profile, suspended, reducedMotion}: PreviewModeProps) {
  const {species, actions} = profile;
  const productionEntry = getPetAnimationPackage(species);
  const botanical = Boolean(productionEntry?.wiltedFallback);
  const [visualState, setVisualState] = useState('normal');
  const [recover, setRecover] = useState(true);
  const [group, setGroup] = useState(false);
  const [size, setSize] = useState('home');
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [status, setStatus] = useState<PetAnimationStatus>('loading');
  const [event, setEvent] = useState<PetAnimationEvent>();
  const progress = useRef<HTMLProgressElement>(null);
  const elapsed = useRef<HTMLOutputElement>(null);
  const current = useRef<HTMLElement>(null);
  const upcoming = useRef<HTMLElement>(null);
  const controlsDisabled = status !== 'ready' || reducedMotion;
  const reportProgress = (clip: string, time: number, info: PetAnimationProgress) => {
    const segment = info.segment;
    const active = clip === 'neutral' ? 'Pose netral' : previewClipLabel(profile, clip);
    if (current.current && current.current.textContent !== active) current.current.textContent = active;
    const next = segment?.nextClipId ? previewClipLabel(profile, segment.nextClipId) : '—';
    if (upcoming.current && upcoming.current.textContent !== next) upcoming.current.textContent = next;
    if (progress.current) {
      if (progress.current.hidden !== !segment) progress.current.hidden = !segment;
      if (segment) {
        if (progress.current.max !== segment.durationMs) progress.current.max = segment.durationMs;
        const value = Math.round(segment.elapsedMs);
        if (progress.current.value !== value) progress.current.value = value;
      }
    }
    if (elapsed.current) {
      const label = segment ? `${secondsLabel(segment.elapsedMs)} / ${secondsLabel(segment.durationMs)}` : secondsLabel(time);
      if (elapsed.current.value !== label) elapsed.current.value = label;
    }
  };
  const simulate = (action?: string) => {
    primePetAudio(sound);
    const id = crypto.randomUUID();
    const after = botanical && action && visualState === 'wilted' && recover ? 'normal' : visualState;
    const plantState = botanical && action ? plantCareState(visualState, after) : undefined;
    setVisualState(after);
    setEvent(action ? {id, action, priority: 2, ...(plantState && {plantState})} : {id, clip: 'petting', priority: 1});
  };

  return <section className="admin-panel admin-animation-preview" aria-label="Simulasi Tampilan Anggota">
    <PlaybackStatus status={status} name={species.name} />
    <div className="admin-animation-scenes">
      <div className="admin-animation-scene admin-animation-scene-live">
        <h2>Animasi anggota V{productionEntry?.assetVersion}</h2>
        <div className={`admin-animation-canvas admin-animation-canvas-production gh-habitat--${species.type}`} data-size={size}>
          <PetVisual pet={{id: `production-preview-${species.slug}`, species, visualState}} animated paused={paused || suspended}
            sound={sound} event={event} onStatus={setStatus} onProgress={reportProgress} />
        </div>
        <p className="admin-animation-representation">{group ? 'Kelompok' : 'Individual'} · {quantityLabel({quantity: group ? 12 : 1, species})}</p>
      </div>
      <div className="admin-animation-controls">
        {reducedMotion && <p role="status">{botanical ? 'Pengurangan gerak aktif. Pratinjau mengikuti kondisi tanaman.' : 'Pengurangan gerak aktif. Pratinjau menampilkan pose netral.'}</p>}
        <div className="admin-animation-selects">
          <label>Kondisi visual
            <select value={visualState} onChange={e => setVisualState(e.target.value)}>
              <option value="normal">Normal</option>
              <option value={botanical ? 'wilted' : 'sick'}>{botanical ? 'Layu' : 'Perlu dirawat'}</option>
              <option value="resting">Istirahat</option>
            </select>
          </label>
          <label>Representasi
            <select value={group ? 'group' : 'individual'} onChange={e => setGroup(e.target.value === 'group')}>
              <option value="individual">Individual</option><option value="group">Kelompok</option>
            </select>
          </label>
          <SceneSizeSelect size={size} onChange={setSize} />
        </div>
        {status === 'ready' && <>
          <dl className="admin-animation-playback-status">
            <div><dt>Sedang ditampilkan</dt><dd ref={current}>Pose netral</dd></div>
            <div><dt>Gerakan berikutnya</dt><dd ref={upcoming}>—</dd></div>
          </dl>
          <div className="admin-animation-timeline">
            <label htmlFor="simulation-time">Waktu gerakan</label>
            <output ref={elapsed} htmlFor="simulation-time" aria-live="off">0,00 dtk</output>
            <progress id="simulation-time" ref={progress} max={5000} value={0} hidden />
          </div>
          <div className="admin-animation-actions">
            <button type="button" className="primary" disabled={controlsDisabled} onClick={() => setPaused(value => !value)}>
              {paused ? 'Lanjutkan' : 'Jeda'}
            </button>
            <SoundToggle sound={sound} reducedMotion={reducedMotion} onChange={setSound} />
          </div>
          <fieldset className="admin-animation-simulation-actions" disabled={controlsDisabled || paused || suspended}>
            <legend>Uji respons pada data contoh</legend>
            <div className="admin-animation-actions">
              {botanical && visualState === 'wilted' && <label>
                <input type="checkbox" checked={recover} onChange={event => setRecover(event.target.checked)} /> Pulih setelah tindakan
              </label>}
              <button type="button" onClick={() => simulate()}>Elus</button>
              {actions.map(({code, label}) => <button key={code} type="button" onClick={() => simulate(code)}>{label}</button>)}
            </div>
          </fieldset>
        </>}
      </div>
    </div>
  </section>;
}

function ClipInspection({profile, suspended, reducedMotion}: PreviewModeProps) {
  const {species, originalSize, versions, aquatic} = profile;
  const [versionId, setVersionId] = useState(versions[0].id);
  const version = versions.find(item => item.id === versionId) ?? versions[0];
  const {botanical} = version;
  const {status, pkg} = usePetAnimationPackage(version.entry);
  const [failedVersion, setFailedVersion] = useState<string>();
  const renderFailed = failedVersion === version.id;
  const ready = renderFailed ? undefined : pkg;
  const [clip, setClip] = useState('idle');
  const [event, setEvent] = useState<PetAnimationEvent>();
  const [paused, setPaused] = useState(false);
  const [neutral, setNeutral] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [size, setSize] = useState('desktop');
  const [debug, setDebug] = useState(false);
  const [contact, setContact] = useState(false);
  const [focusedContact, setFocusedContact] = useState('');
  const [fruitId, setFruitId] = useState('');
  const [arcs, setArcs] = useState(false);
  const [sound, setSound] = useState(false);
  const [isolate, setIsolate] = useState(false);
  const [layerId, setLayerId] = useState('');
  const [rendererKey, setRendererKey] = useState(0);
  const [inspection, setInspection] = useState<{clip: string; timeMs: number}>();
  const timeline = useRef<HTMLInputElement>(null);
  const elapsed = useRef<HTMLOutputElement>(null);
  const activeClip = useRef('neutral');
  const originalAspect = originalSize.join(' / ');
  const sceneAspect = ready ? `${ready.manifest.canvas.width} / ${ready.manifest.canvas.height}` : originalAspect;
  const selected = ready?.manifest.clips[clip] ? clip : 'idle';
  const fruits = botanical?.fruits;
  const fruit = fruits?.find(item => item.id === fruitId) ?? fruits?.[0];
  const guides = useMemo(() => {
    if (!ready || !(contact || arcs)) return undefined;
    const markers = contact ? contactGuides(ready, selected, aquatic, botanical, fruit) : {fixed: [], moving: []};
    return {...markers, paths: arcs ? motionPaths(ready, selected, aquatic, botanical, fruit) : undefined};
  }, [ready, contact, arcs, selected, aquatic, botanical, fruit]);
  const defaultContact = fruit ? `Kelopak buah · ${fruit.label}` : botanical?.focusContact;
  const contactNames = contact && defaultContact && guides ?
    [...guides.fixed, ...guides.moving].map(({label}) => label) : [];
  const contactLabel = contactNames.includes(focusedContact) ? focusedContact : defaultContact;
  const reportProgress = (clipId: string, timeMs: number) => {
    activeClip.current = clipId;
    if (clipId !== selected) return;
    const position = Math.round(timeMs);
    if (timeline.current && Number(timeline.current.value) !== position) timeline.current.value = String(position);
    if (elapsed.current) {
      const label = secondsLabel(timeMs);
      if (elapsed.current.value !== label) elapsed.current.value = label;
    }
  };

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
    <PlaybackStatus status={renderFailed ? 'failed' : status} name={species.name} />
    <section className="admin-panel admin-animation-preview" aria-label="Perbandingan ilustrasi">
      <div className="admin-animation-scenes">
        <div className="admin-animation-scene admin-animation-scene-live">
          <h2>Animasi {version.label}</h2>
          <div className={`admin-animation-canvas gh-habitat--${species.type}`} data-size={size} style={{'--scene-aspect': sceneAspect} as CSSProperties}>
            {ready ? <LayeredPetRenderer
              key={rendererKey}
              label={`${species.name} saat dianimasikan`}
              pkg={ready}
              event={event}
              paused={paused || suspended}
              neutral={neutral}
              speed={speed}
              debug={debug}
              guides={guides && {...guides, contactLabel}}
              sound={sound}
              ambient={false}
              inspection={inspection?.clip === selected ? inspection : undefined}
              onProgress={reportProgress}
              onCue={playPetAudioCue}
              onError={() => setFailedVersion(version.id)}
            /> : <img src={species.images.normal} width={originalSize[0]} height={originalSize[1]} alt={species.name} />}
          </div>
        </div>
        <div className="admin-animation-controls">
          {reducedMotion && <p role="status">Pengurangan gerak aktif. Pratinjau menampilkan pose netral.</p>}
          <div className="admin-animation-selects">
            <label>Versi
              <select value={version.id} disabled={versions.length === 1} onChange={e => {
                if (timeline.current) seek(selected, Number(timeline.current.value));
                setEvent(undefined);
                setLayerId('');
                setFailedVersion(undefined);
                setVersionId(e.target.value);
              }}>
                {versions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <SceneSizeSelect size={size} onChange={setSize} />
          </div>
          {ready && <>
            <div className="admin-animation-selects">
              <label>Gerakan
                <select value={selected} onChange={e => {
                  setClip(e.target.value);
                  seek(e.target.value, 0);
                }} disabled={reducedMotion}>
                  {Object.keys(ready.manifest.clips).map(id => <option key={id} value={id}>{previewClipLabel(profile, id)}</option>)}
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
              <label><input type="checkbox" checked={arcs} onChange={e => setArcs(e.target.checked)} /> Tampilkan lintasan gerak</label>
              <SoundToggle sound={sound} reducedMotion={reducedMotion} onChange={setSound} />
            </div>
            {fruit && fruits && (contact || arcs) && <label>Buah yang diperiksa
              <select value={fruit.id} onChange={e => {setFruitId(e.target.value); setFocusedContact('');}}>
                {fruits.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>}
            {contactNames.length > 0 && <label>Titik kontak berlabel
              <select value={contactLabel} onChange={e => setFocusedContact(e.target.value)}>
                {contactNames.map(label => <option key={label} value={label}>{label}</option>)}
              </select>
            </label>}
            {!!ready.manifest.clips[selected].cues?.length && <details className="admin-animation-cues">
              <summary>Penanda suara</summary>
              <ul>{ready.manifest.clips[selected].cues?.map(cue =>
                <li key={`${cue.at}-${cue.id}`}>{secondsLabel(cue.at)} · {cue.id}</li>)}</ul>
            </details>}
          </>}
        </div>
        <div className="admin-animation-scene">
          <h2>Ilustrasi asli</h2>
          <div className="admin-animation-canvas" style={{'--scene-aspect': originalAspect} as CSSProperties}>
            <img src={species.images.normal} width={originalSize[0]} height={originalSize[1]} alt={`Ilustrasi asli ${species.name}`} />
          </div>
        </div>
        <div className="admin-animation-scene">
          <h2>Pose netral</h2>
          <div className={`admin-animation-canvas gh-habitat--${species.type}`} style={{'--scene-aspect': species.type === 'kuning' ? originalAspect : sceneAspect} as CSSProperties}>
            {ready && <LayeredPetRenderer
              label={`${species.name} dalam pose netral`}
              pkg={ready}
              neutral
              debug={debug}
              isolatedLayer={isolate && layerId ? layerId : null}
              onError={() => setFailedVersion(version.id)}
            />}
          </div>
        </div>
        {botanical && <div className="admin-animation-scene">
          <h2>{botanical.wiltedReference.label}</h2>
          <div className="admin-animation-canvas" style={{'--scene-aspect': botanical.wiltedReference.size.join(' / ')} as CSSProperties}>
            <img src={botanical.wiltedReference.src} width={botanical.wiltedReference.size[0]}
              height={botanical.wiltedReference.size[1]} alt={`${botanical.wiltedReference.label} ${species.name}`} />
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

const selectedPreviewProfile = () =>
  animationPreviewProfile(new URLSearchParams(window.location.search).get('species')) ?? animationPreviewProfiles[0];

export function PetAnimationPreview({suspended = false}: {suspended?: boolean}) {
  const [mode, setMode] = useState<'production' | 'inspection'>('production');
  const [profile, setProfile] = useState(selectedPreviewProfile);
  useEffect(() => {
    const syncSelection = () => setProfile(selectedPreviewProfile());
    window.addEventListener('popstate', syncSelection);
    return () => window.removeEventListener('popstate', syncSelection);
  }, []);
  const reducedMotion = useReducedMotionPreference();
  const selectSpecies = (slug: string) => {
    const next = animationPreviewProfile(slug);
    if (!next || next === profile) return;
    setProfile(next);
    const url = new URL(window.location.href);
    url.searchParams.set('species', slug);
    window.history.replaceState(window.history.state, '', url);
  };
  return <>
    <div className="admin-page-heading">
      <div>
        <h1>Pratinjau animasi {profile.species.name}</h1>
        <p>{mode === 'production' ? 'Amati gerakan otomatis seperti di Beranda anggota.' :
          'Bandingkan versi dan periksa posisi pada setiap klip.'}</p>
      </div>
    </div>
    <div className="admin-animation-species">
      <label>Jenis Pet
        <select value={profile.species.slug} onChange={event => selectSpecies(event.target.value)}>
          {animationPreviewProfiles.map(({species}) => <option key={species.slug} value={species.slug}>{species.name}</option>)}
        </select>
      </label>
    </div>
    <div className="admin-animation-actions admin-animation-modes" role="group" aria-label="Mode pratinjau">
      <button type="button" className={mode === 'production' ? 'primary' : undefined} aria-pressed={mode === 'production'}
        onClick={() => setMode('production')}>Simulasi Tampilan Anggota</button>
      <button type="button" className={mode === 'inspection' ? 'primary' : undefined} aria-pressed={mode === 'inspection'}
        onClick={() => setMode('inspection')}>Inspeksi Animasi</button>
    </div>
    {mode === 'production' ? <ProductionPlayback key={profile.species.slug} profile={profile} suspended={suspended} reducedMotion={reducedMotion} /> :
      <ClipInspection key={profile.species.slug} profile={profile} suspended={suspended} reducedMotion={reducedMotion} />}
  </>;
}
