import {readFileSync, writeFileSync} from 'node:fs';
import {ambient, buildAmbientClips} from './petelur-v1.1-ambient.mjs';

const packageUrl = new URL('../public/assets/pets/petelur/', import.meta.url);
const baselineUrl = new URL('v1/manifest.json', packageUrl);
const outputUrl = new URL('v1.1/manifest.json', packageUrl);
const v1 = JSON.parse(readFileSync(baselineUrl, 'utf8'));
const shared = path => `/assets/pets/petelur/v1/${path}`;

const propLayers = [
  {id: 'feed-prop', asset: 'props/feed-tray.webp', bounds: [650, 588, 156, 73], pivot: [728, 627], zIndex: 4},
  {id: 'water-prop', asset: 'props/water-bowl.webp', bounds: [658, 588, 156, 73], pivot: [736, 611], zIndex: 4},
].map(layer => ({...layer, defaults: {opacity: 0}}));
const layers = v1.layers.flatMap(layer => {
  const {id, asset, variants, parent} = layer;
  if (id === 'neck-flex' || id === 'feed-prop' || id === 'water-prop') return [];
  if (id === 'neck-upright') {
    return [
      {...layer, asset: 'layers/neck-core.webp'},
      {...layer, id: 'neck-mantle', asset: 'layers/neck-mantle.webp', zIndex: layer.zIndex + 1},
    ];
  }
  return [{
    ...layer,
    ...(asset && {asset: id.startsWith('thigh-') ? asset : shared(asset)}),
    ...(variants && {variants: Object.fromEntries(Object.entries(variants).map(([key, path]) => [key, shared(path)]))}),
    ...(parent === 'body' && {parent: 'torso'}),
    ...(id === 'neck' && {pivot: [493, 253]}),
    ...(id === 'eggs' && {zIndex: 36}),
    ...(id === 'body' && {zIndex: 31}),
  }];
}).concat(propLayers);

const neutral = {};
const notice = {lean: 2, x: 9, y: 4, neck: 5, head: 4, tail: 3, mantle: 0};
const reach = {lean: 12, x: -5, y: 26, neck: 30, neckX: 4, neckY: 16, head: -9, tail: -9, mantle: 0};
const lower = {lean: 22, x: -12, y: 74, neck: 51, neckX: 5, neckY: 39, head: -12, tail: -17, mantle: 0};
const peck = {lean: 27, x: -11, y: 119, neck: 61, neckX: 5, neckY: 53, head: -15, tail: -23, mantle: 0, beak: 3};
const lift = {lean: 25, x: -12, y: 92, neck: 56, neckX: 5, neckY: 44, head: -13, tail: -20, mantle: 0};
const dip = {...peck, x: -3, y: 103, tail: -21, beak: 4};
const retreat = {lean: 10, x: 1, y: 17, neck: 28, neckY: 12, head: -12, tail: -9, mantle: 0};
const swallow = {lean: 4, x: 3, y: 5, neck: 4, head: -21, tail: -4, beak: 2};

function choreography(poses) {
  const tracks = {
    torso: ({lean = 0, x = 0, y = 0}) => ({rotation: lean, x, y}),
    neck: ({neck = 0, neckX = 0, neckY = 0}) => ({rotation: neck, x: neckX, y: neckY}),
    head: ({head = 0}) => ({rotation: head}),
    tail: ({tail = 0}) => ({rotation: tail}),
    'neck-mantle': ({mantle = 1}) => ({opacity: mantle}),
    'beak-lower': ({beak = 0}) => ({rotation: beak}),
  };
  return Object.fromEntries(Object.entries(tracks).map(([layer, sample]) => [
    layer,
    poses.map(([at, pose, ease]) => ({at, ...sample(pose), ...(ease && {ease})})),
  ]));
}

const propOpacity = (...stops) => stops.map(([at, opacity]) => ({at, opacity}));
const cues = (...beats) => beats.map(([at, id]) => ({at, id: `hen-${id}`}));
const feed = {
  durationMs: 2540,
  tracks: {
    ...choreography([
      [0, neutral], [200, notice], [432, reach], [675, lower],
      [860, peck, 'in'], [1000, lift, 'out'], [1160, peck, 'in'], [1325, lift, 'out'],
      [1480, peck, 'in'], [1700, lower, 'out'], [2030, retreat], [2280, {...notice, head: 0, x: 1}],
      [2540, neutral],
    ]),
    'feed-prop': propOpacity([0, 0], [300, 1], [1830, 1], [2240, 0]),
  },
  cues: cues([230, 'feed-rustle'], [860, 'feed-peck'], [1160, 'feed-peck'], [1480, 'feed-peck']),
};
const drink = {
  durationMs: 2740,
  tracks: {
    ...choreography([
      [0, neutral], [220, notice], [450, reach], [710, lower], [940, dip],
      [1110, {...dip, beak: 0}], [1360, {...retreat, neck: 41, neckY: 21, head: -31}],
      [1650, {...swallow, neck: 6, head: -15, mantle: 0}], [1790, swallow],
      [2020, {...swallow, head: -16, beak: 0}], [2740, neutral],
    ]),
    'water-prop': propOpacity([0, 0], [320, 1], [1600, 1], [2070, 0]),
  },
  cues: cues([940, 'drink']),
};

const manifest = {
  ...v1,
  assetVersion: '1.1.0',
  canvas: {width: 840, height: v1.canvas.height},
  staticFallback: shared(v1.staticFallback),
  layers,
  plantedFeet: [
    {thigh: 'thigh-near', shank: 'shank-near', foot: 'foot-near'},
    {thigh: 'thigh-far', shank: 'shank-far', foot: 'foot-far'},
  ],
  ambient,
  clips: {...buildAmbientClips(v1.clips), feed, drink},
};

writeFileSync(outputUrl, JSON.stringify(manifest, null, 2) + '\n');
