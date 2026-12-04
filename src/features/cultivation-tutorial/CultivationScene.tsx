import { useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';
import type { CultivationStep, CultivationTutorial } from '../../../backend/src/content/cultivation.ts';
import { LayeredPetRenderer } from '../pets/animation/LayeredPetRenderer.tsx';
import { validatePetAnimationManifest } from '../pets/animation/manifest.ts';
import { loadPetAnimationTexture, petAnimationAssetUrl } from '../pets/animation/registry.ts';
import type { PetAnimationPackage } from '../pets/animation/types.ts';

const base = '/assets/cultivation-tutorials/v1/';
const sceneCache = new Map<string, PetAnimationPackage>();

async function loadScene(tutorial: CultivationTutorial, step: CultivationStep, signal: AbortSignal) {
  const key = `${tutorial.assetVersion}/${step.clip}`;
  const cached = sceneCache.get(key);
  if (cached) return cached;
  const entry = {
    speciesSlug: tutorial.slug, assetVersion: tutorial.assetVersion,
    manifestUrl: `${base}${step.clip}.json`,
    sourceImages: [`${base}stills/${step.clip}.webp`],
  };
  const response = await fetch(entry.manifestUrl, {signal});
  if (!response.ok) throw new Error('Paket adegan tidak ditemukan.');
  const manifest = validatePetAnimationManifest(await response.json());
  const clip = manifest.clips[step.clip];
  if (manifest.speciesSlug !== tutorial.slug || manifest.assetVersion !== tutorial.assetVersion ||
      manifest.sourceImage !== entry.sourceImages[0] || manifest.staticFallback !== `stills/${step.clip}.webp` ||
      manifest.states.normal !== step.clip || !clip || clip.loop || clip.cues?.length || clip.durationMs !== step.durationMs) {
    throw new Error('Isi paket adegan tidak cocok dengan langkah.');
  }
  const paths = new Set(manifest.layers.flatMap(layer => [layer.asset, ...Object.values(layer.variants ?? {})]).filter(Boolean));
  await Promise.all([manifest.staticFallback, ...paths].map(path => loadPetAnimationTexture(petAnimationAssetUrl(entry, path!), signal)));
  signal.throwIfAborted();
  const pkg = {entry, manifest};
  sceneCache.set(key, pkg);
  if (sceneCache.size > 8) sceneCache.delete(sceneCache.keys().next().value!);
  return pkg;
}

export function useReducedTutorialMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return reduced;
}

export function CultivationScene({tutorial, step, thumbnail, paused, reduced, inspect, run, setStatus, onFinish}: {
  tutorial: CultivationTutorial; step: CultivationStep; thumbnail?: string;
  paused: boolean; reduced: boolean; inspect?: boolean; run: number;
  setStatus: (status: 'loading' | 'ready' | 'failed') => void;
  onFinish: () => void;
}) {
  const [pkg, setPackage] = useState<PetAnimationPackage>();
  const [stillFailed, setStillFailed] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (reduced && !inspect) {
      setStatus(stillFailed ? 'failed' : 'ready');
      return;
    }
    const controller = new AbortController();
    setFailed(false);
    setStatus('loading');
    loadScene(tutorial, step, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])).then(value => {
      if (controller.signal.aborted) return;
      setPackage(value);
      setStatus('ready');
    }).catch(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      setFailed(true);
      setStatus('failed');
    });
    return () => controller.abort();
  }, [tutorial, step, reduced, inspect, setStatus, stillFailed]);

  return <div className="cultivation-scene" data-cultivation-scene={step.scene} data-scene-clip={step.clip}>
    {!reduced && !failed && pkg
      ? <LayeredPetRenderer key={run} pkg={pkg} label={`Demonstrasi ${step.title.toLocaleLowerCase('id-ID')}`}
          paused={paused} ambient={false} onError={() => {setFailed(true); setStatus('failed');}}
          onProgress={(_, elapsed) => {if (elapsed >= step.durationMs) onFinish();}}/>
      : !stillFailed
        ? <img className="cultivation-scene__still" src={`${base}stills/${step.clip}.webp`} width={640} height={420}
            alt={`Ilustrasi ${step.title.toLocaleLowerCase('id-ID')}`} onError={() => setStillFailed(true)}/>
        : thumbnail && !thumbnailFailed
          ? <img className="cultivation-scene__species" src={thumbnail} width={640} height={420} alt={tutorial.name} onError={() => setThumbnailFailed(true)}/>
          : <div className="cultivation-scene__missing"><Leaf aria-hidden="true"/><span>Ilustrasi belum dapat dimuat</span></div>}
  </div>;
}
