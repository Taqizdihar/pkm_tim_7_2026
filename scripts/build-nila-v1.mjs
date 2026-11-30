import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';
import {ambient, clips, neutralOrigin} from './nila-v1-motion.mjs';

const [{AnimationController}, {validatePetAnimationManifest}, {createRig, transformPoint}] = await Promise.all([
  tsImport('../src/features/pets/animation/animationController.ts', import.meta.url),
  tsImport('../src/features/pets/animation/manifest.ts', import.meta.url),
  tsImport('../src/features/pets/animation/rig.ts', import.meta.url),
]);

const packageDirectory = new URL('../public/assets/pets/nila/v1/', import.meta.url);
const aquaticProps = new URL('../public/assets/pets/lele/v1/props/', import.meta.url);
const anatomy = JSON.parse(readFileSync(new URL('./nila-v1-layers.json', import.meta.url), 'utf8'));
const sourceImage = '/assets/generated/nila.webp';
const motionRoot = 'fish-motion-root';
const orientation = 'orientation-root';
const center = [259, 126];
const anchorIds = ['spine-front', 'spine-shoulder', 'spine-anterior', 'spine-middle', 'spine-rear', 'spine-peduncle'];

if (anatomy.bodyAnchors.length !== anchorIds.length) throw new Error('Nila anatomy must supply six measured body anchors');

const attachments = {
  body: orientation,
  head: orientation,
  'gill-cover': 'head',
  'jaw-lower': 'head',
  'mouth-interior': 'head',
  'pectoral-near': 'spine-shoulder',
  'pelvic-near': 'spine-shoulder',
  'tail-fin': 'spine-peduncle',
};

function prop(id, file, bounds, zIndex) {
  const [x, y, width, height] = bounds;
  return {id, asset: `props/${file}.webp`, bounds, pivot: [x + width / 2, y + height / 2], zIndex, defaults: {opacity: 0}};
}

const layers = [
  {id: motionRoot, pivot: center, zIndex: 0, defaults: {x: neutralOrigin[0], y: neutralOrigin[1]}},
  {id: orientation, parent: motionRoot, pivot: center, zIndex: 0, defaults: {flipX: false}},
  ...anchorIds.map((id, index) => ({id, parent: orientation, pivot: anatomy.bodyAnchors[index], zIndex: 0})),
  ...anatomy.layers.map(layer => ({
    ...layer,
    parent: attachments[layer.id],
    ...(layer.id === 'body' && {deform: {anchors: anchorIds}}),
  })),
  prop('water-flow', 'water-flow', [261, 74, 203, 37], 42),
  prop('cleanup', 'cleanup', [147, 312, 160, 45], 43),
  prop('feed-pellet-a', 'pellet', [0, 0, 12, 12], 51),
  prop('feed-pellet-b', 'pellet', [0, 0, 12, 12], 51),
  prop('bubbles', 'bubbles', [110, 103, 27, 34], 52),
];

const manifest = {
  schemaVersion: 1,
  assetVersion: '1.0.0',
  speciesSlug: 'nila',
  renderer: 'layered-2d',
  sourceImage,
  staticFallback: sourceImage,
  canvas: {width: 704, height: 400},
  layers,
  states: {normal: 'idle', needsCare: 'needs-care', resting: 'rest'},
  actions: {beri_makan: 'feed', ganti_air: 'water-change', bersihkan_kolam: 'clean'},
  transitionMs: 250,
  clips,
  ambient,
  group: {representatives: 1},
};

// The scene requires integer image bounds. Nudge each bite waypoint by at most half a pixel to meet that center exactly.
const controller = new AnimationController(manifest);
const rig = createRig(layers);
const headIndex = layers.findIndex(layer => layer.id === 'head');
const feedBites = clips.feed.cues.filter(cue => cue.id === 'lele-feed-bite');
const pelletIds = ['feed-pellet-a', 'feed-pellet-b'];
if (feedBites.length !== pelletIds.length) throw new Error('Each Nila feed pellet must have one bite cue');
feedBites.forEach(({at}, index) => {
  controller.seek('feed', at);
  const head = rig.calculate(controller.pose)[headIndex];
  const [x, y] = transformPoint(head.matrix, anatomy.mouthContact);
  const target = [Math.round(x), Math.round(y)];
  const waypoint = clips.feed.tracks[motionRoot].find(frame => frame.at === at);
  waypoint.x += target[0] - x;
  waypoint.y += target[1] - y;
  const pellet = layers.find(layer => layer.id === pelletIds[index]);
  pellet.pivot = target;
  pellet.bounds = [target[0] - 6, target[1] - 6, 12, 12];
});

validatePetAnimationManifest(manifest);
mkdirSync(new URL('props/', packageDirectory), {recursive: true});
for (const file of ['pellet.webp', 'water-flow.webp', 'bubbles.webp', 'cleanup.webp']) {
  copyFileSync(new URL(file, aquaticProps), new URL(`props/${file}`, packageDirectory));
}

writeFileSync(new URL('manifest.json', packageDirectory), JSON.stringify(manifest) + '\n');
