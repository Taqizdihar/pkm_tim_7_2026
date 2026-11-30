import {readFileSync, writeFileSync} from 'node:fs';
import {ambient, buildClips} from './petelur-v1.2-motion.mjs';

const packages = new URL('../public/assets/pets/petelur/', import.meta.url);
const baseline = JSON.parse(readFileSync(new URL('v1.1/manifest.json', packages), 'utf8'));
const shared = path => path.startsWith('/') ? path : `/assets/pets/petelur/v1.1/${path}`;
const variants = (...names) => Object.fromEntries(names.map(name => [name, `variants/${name}.webp`]));

const layers = baseline.layers.map(layer => {
  const result = {
    ...layer,
    ...(layer.asset && {asset: shared(layer.asset)}),
    ...(layer.variants && {variants: Object.fromEntries(Object.entries(layer.variants).map(([name, path]) => [name, shared(path)]))}),
  };
  if (layer.id === 'head') Object.assign(result, {
    asset: 'variants/head-right.webp',
    bounds: [410, 4, 216, 161],
    variants: variants('head-right-quarter', 'head-transition', 'head-transition-closed', 'head-left-quarter',
      'head-left', 'head-left-half', 'head-left-closed'),
  });
  if (layer.id === 'wing-near') Object.assign(result, {
    asset: 'variants/wing-folded.webp',
    bounds: [27, 116, 410, 402],
    variants: variants('wing-partial', 'wing-extended', 'wing-downstroke', 'wing-settle'),
  });
  if (layer.id === 'body') result.variants = variants('body-wing-open');
  return result;
});

const manifest = {...baseline, assetVersion: '1.2.0', staticFallback: 'preview.webp', layers, ambient, clips: buildClips(baseline.clips)};
writeFileSync(new URL('v1.2/manifest.json', packages), JSON.stringify(manifest, null, 2) + '\n');
