import {useEffect, useState} from 'react';
import {validatePetAnimationManifest} from './manifest.ts';
import type {PetAnimationEntry, PetAnimationPackage, PetAnimationStatus} from './types.ts';

export const petelurAnimationV1: PetAnimationEntry = {
  speciesSlug: 'petelur',
  sourceImages: ['/assets/generated/ayam-petelur.webp'],
  manifestUrl: '/assets/pets/petelur/v1/manifest.json',
  assetVersion: '1.0.0',
};
export const petelurAnimationV11: PetAnimationEntry = {
  ...petelurAnimationV1,
  manifestUrl: '/assets/pets/petelur/v1.1/manifest.json',
  assetVersion: '1.1.0',
};
export const petelurAnimationV12: PetAnimationEntry = {
  ...petelurAnimationV11,
  manifestUrl: '/assets/pets/petelur/v1.2/manifest.json',
  assetVersion: '1.2.0',
  expressionAnchor: {layer: 'head', point: [540, 25]},
};
export const leleAnimationV1: PetAnimationEntry = {
  speciesSlug: 'lele',
  sourceImages: ['/assets/generated/lele.webp'],
  manifestUrl: '/assets/pets/lele/v1/manifest.json',
  assetVersion: '1.0.0',
  expressionAnchor: {layer: 'head', point: [106, 52]},
};
export const nilaAnimationV1: PetAnimationEntry = {
  speciesSlug: 'nila',
  sourceImages: ['/assets/generated/nila.webp'],
  manifestUrl: '/assets/pets/nila/v1/manifest.json',
  assetVersion: '1.0.0',
  expressionAnchor: {layer: 'head', point: [72, 68]},
};
export const masAnimationV1: PetAnimationEntry = {
  speciesSlug: 'mas',
  sourceImages: ['/assets/generated/ikan-mas.webp'],
  manifestUrl: '/assets/pets/mas/v1/manifest.json',
  assetVersion: '1.0.0',
  expressionAnchor: {layer: 'head', point: [67, 76]},
};
export const sorgumAnimationV1: PetAnimationEntry = {
  speciesSlug: 'sorgum',
  sourceImages: ['/assets/generated/sorgum.webp'],
  manifestUrl: '/assets/pets/sorgum/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/generated/sorgum-wilted.webp',
};
export const sorgumAnimationV11: PetAnimationEntry = {
  ...sorgumAnimationV1,
  manifestUrl: '/assets/pets/sorgum/v1.1/manifest.json',
  assetVersion: '1.1.0',
  expressionAnchor: {layer: 'panicle', point: [297, 36]},
};
export const kangkungAnimationV1: PetAnimationEntry = {
  speciesSlug: 'kangkung',
  sourceImages: ['/assets/generated/kangkung.webp'],
  manifestUrl: '/assets/pets/kangkung/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/pets/kangkung/v1/wilted.webp',
};
export const kangkungAnimationV11: PetAnimationEntry = {
  ...kangkungAnimationV1,
  manifestUrl: '/assets/pets/kangkung/v1.1/manifest.json',
  assetVersion: '1.1.0',
  wiltedFallback: '/assets/pets/kangkung/v1.1/wilted.webp',
  expressionAnchor: {layer: 'leaf-top-center', wiltedLayer: 'leaf-top-center-wilted', point: [325, 25]},
};
export const sawiAnimationV1: PetAnimationEntry = {
  speciesSlug: 'sawi',
  sourceImages: ['/assets/generated/sawi.webp'],
  manifestUrl: '/assets/pets/sawi/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/pets/sawi/v1/wilted.webp',
  expressionAnchor: {layer: 'leaf-right-rear', wiltedLayer: 'leaf-right-rear-wilted', point: [465, 33]},
};
export const seladaAnimationV1: PetAnimationEntry = {
  speciesSlug: 'selada',
  sourceImages: ['/assets/generated/selada.webp'],
  manifestUrl: '/assets/pets/selada/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/pets/selada/v1/wilted.webp',
  expressionAnchor: {layer: 'foliage-center-rear', wiltedLayer: 'foliage-center-rear-wilted', point: [366, 33]},
};
export const melonAnimationV1: PetAnimationEntry = {
  speciesSlug: 'melon',
  sourceImages: ['/assets/generated/melon.webp'],
  manifestUrl: '/assets/pets/melon/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/pets/melon/v1/wilted.webp',
  expressionAnchor: {layer: 'leaf-upper', wiltedLayer: 'leaf-upper-wilted', point: [392, 22]},
};
export const semangkaAnimationV1: PetAnimationEntry = {
  speciesSlug: 'semangka',
  sourceImages: ['/assets/generated/semangka.webp'],
  manifestUrl: '/assets/pets/semangka/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/pets/semangka/v1/wilted.webp',
  expressionAnchor: {layer: 'leaf-upper-right', wiltedLayer: 'leaf-upper-right-wilted', point: [396, 48]},
};
export const cabaiAnimationV1: PetAnimationEntry = {
  speciesSlug: 'cabai',
  sourceImages: ['/assets/generated/cabai.webp'],
  manifestUrl: '/assets/pets/cabai/v1/manifest.json',
  assetVersion: '1.0.0',
  wiltedFallback: '/assets/pets/cabai/v1/wilted.webp',
  expressionAnchor: {layer: 'branch-left-upper', point: [239, 68]},
};
const registry: readonly PetAnimationEntry[] = [
  petelurAnimationV12, leleAnimationV1, nilaAnimationV1, masAnimationV1, sorgumAnimationV11, kangkungAnimationV11, sawiAnimationV1,
  seladaAnimationV1, melonAnimationV1, semangkaAnimationV1, cabaiAnimationV1,
];
const packages = new Map<PetAnimationEntry, Promise<PetAnimationPackage>>();
const loaded = new Map<PetAnimationEntry, PetAnimationPackage>();

export function getPetAnimationPackage(species: {slug?: string; images: Readonly<Record<string, string>>}) {
  return registry.find(entry => entry.speciesSlug === species.slug && entry.sourceImages.includes(species.images.normal));
}

export function petAnimationAssetUrl(entry: PetAnimationEntry, path: string) {
  return path.startsWith('/') ? path : entry.manifestUrl.slice(0, entry.manifestUrl.lastIndexOf('/') + 1) + path;
}

export async function loadPetAnimationTexture(url: string, signal?: AbortSignal) {
  const image = new Image();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      cancel = () => {
        image.removeAttribute('src');
        reject(signal?.reason);
      };
      if (signal?.aborted) return cancel();
      signal?.addEventListener('abort', cancel, {once: true});
      timer = setTimeout(() => reject(new Error('Pet animation texture timed out')), 10000);
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not load Pet animation texture'));
      image.src = url;
    });
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel);
    clearTimeout(timer);
    image.onload = null;
    image.onerror = null;
  }
}

function freeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function loadPetAnimationPackage(entry: PetAnimationEntry) {
  const cached = packages.get(entry);
  if (cached) return cached;
  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    const manifest = await (async () => {
      try {
        const response = await fetch(entry.manifestUrl, {signal: controller.signal});
        if (!response.ok) throw new Error('Could not load Pet animation manifest');
        return validatePetAnimationManifest(await response.json());
      } finally {
        clearTimeout(timer);
      }
    })();
    if (manifest.speciesSlug !== entry.speciesSlug || manifest.assetVersion !== entry.assetVersion ||
      !entry.sourceImages.includes(manifest.sourceImage)) {
      throw new Error('Pet animation package is incompatible');
    }
    const textures = new Set([manifest.staticFallback]);
    for (const layer of manifest.layers) {
      if (layer.asset) textures.add(layer.asset);
      for (const variant of Object.values(layer.variants ?? {})) textures.add(variant);
    }
    await Promise.all([...textures].map(path => loadPetAnimationTexture(petAnimationAssetUrl(entry, path))));
    const pkg = Object.freeze({entry: freeze(entry), manifest: freeze(manifest)});
    loaded.set(entry, pkg);
    return pkg;
  })();
  packages.set(entry, promise);
  void promise.catch(() => packages.delete(entry));
  return promise;
}

interface PackageState {
  entry?: PetAnimationEntry;
  status: PetAnimationStatus;
  pkg?: PetAnimationPackage;
}

export function usePetAnimationPackage(entry?: PetAnimationEntry, enabled = true): PackageState {
  const target = enabled ? entry : undefined;
  const [result, setResult] = useState<PackageState>({status: 'static'});
  useEffect(() => {
    if (!target) return;
    let active = true;
    loadPetAnimationPackage(target).then(
      pkg => { if (active) setResult({entry: target, pkg, status: 'ready'}); },
      () => { if (active) setResult({entry: target, status: 'failed'}); },
    );
    return () => { active = false; };
  }, [target]);
  if (!target) return {status: 'static'};
  const cached = loaded.get(target);
  if (cached) return {entry: target, status: 'ready', pkg: cached};
  return result.entry === target ? result : {entry: target, status: 'loading'};
}
