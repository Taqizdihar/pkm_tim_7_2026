import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';
import {ambient, clips, motionRoot, neutralOrigin} from './mas-v1-motion.mjs';

const [{AnimationController}, {validatePetAnimationManifest}, {createRig, transformPoint}] = await Promise.all([
  tsImport('../src/features/pets/animation/animationController.ts', import.meta.url),
  tsImport('../src/features/pets/animation/manifest.ts', import.meta.url),
  tsImport('../src/features/pets/animation/rig.ts', import.meta.url),
]);

const packageDirectory = new URL('../public/assets/pets/mas/v1/', import.meta.url);
const aquaticProps = new URL('../public/assets/pets/lele/v1/props/', import.meta.url);
const anatomy = JSON.parse(readFileSync(new URL('./mas-v1-layers.json', import.meta.url), 'utf8'));
const sourceImage = '/assets/generated/ikan-mas.webp';
const orientation = 'orientation-root';
const center = [256, 130];
const anchors = ['spine-front', 'spine-shoulder', 'spine-anterior', 'spine-middle', 'spine-rear', 'spine-peduncle'];

if (anatomy.bodyAnchors.length !== anchors.length) throw new Error('Ikan Mas requires six measured body anchors');

function prop(id, file, bounds, zIndex) {
  const [x, y, width, height] = bounds;
  return {id, asset: `props/${file}.webp`, bounds, pivot: [x + width / 2, y + height / 2], zIndex, defaults: {opacity: 0}};
}

const [pelletA, pelletB] = ['feed-pellet-a', 'feed-pellet-b'].map(id => prop(id, 'pellet', [0, 0, 12, 12], 51));
const layers = [
  {id: motionRoot, pivot: center, zIndex: 0, defaults: {x: neutralOrigin[0], y: neutralOrigin[1]}},
  {id: orientation, parent: motionRoot, pivot: center, zIndex: 0, defaults: {flipX: false}},
  ...anchors.map((id, i) => ({id, parent: orientation, pivot: anatomy.bodyAnchors[i], zIndex: 0})),
  ...anatomy.layers.map(layer => layer.id === 'body' ? {...layer, deform: {anchors}} : layer),
  prop('water-flow', 'water-flow', [276, 69, 198, 34], 42),
  prop('cleanup', 'cleanup', [131, 337, 170, 38], 43),
  pelletA,
  pelletB,
  prop('bubbles', 'bubbles', [172, 126, 28, 34], 52),
];

const manifest = {
  schemaVersion: 1,
  assetVersion: '1.0.0',
  speciesSlug: 'mas',
  renderer: 'layered-2d',
  sourceImage,
  staticFallback: sourceImage,
  canvas: {width: 708, height: 416},
  layers,
  states: {normal: 'idle', needsCare: 'needs-care', resting: 'rest'},
  actions: {beri_makan: 'feed', ganti_air: 'water-change', bersihkan_kolam: 'clean'},
  transitionMs: 250,
  clips,
  ambient,
  group: {representatives: 1},
};

const controller = new AnimationController(manifest);
const rig = createRig(layers);
const headIndex = layers.findIndex(layer => layer.id === 'head');
const feedBites = clips.feed.cues.filter(cue => cue.id === 'lele-feed-bite');
const pellets = [pelletA, pelletB];
if (feedBites.length !== pellets.length) throw new Error('Each Ikan Mas feed pellet requires one bite cue');
feedBites.forEach(({at}, i) => {
  controller.seek('feed', at);
  const {matrix} = rig.calculate(controller.pose)[headIndex];
  const [x, y] = transformPoint(matrix, anatomy.mouthContact);
  const waypoint = clips.feed.tracks[motionRoot].find(frame => frame.at === at);
  const [targetX, targetY] = [Math.round(x), Math.round(y)];
  // Integer prop bounds require a subpixel correction to meet the measured target exactly.
  waypoint.x += targetX - x;
  waypoint.y += targetY - y;
  pellets[i].pivot = [targetX, targetY];
  pellets[i].bounds = [targetX - 6, targetY - 6, 12, 12];
});

validatePetAnimationManifest(manifest);
mkdirSync(new URL('props/', packageDirectory), {recursive: true});
for (const file of ['pellet.webp', 'water-flow.webp', 'bubbles.webp', 'cleanup.webp']) {
  copyFileSync(new URL(file, aquaticProps), new URL(`props/${file}`, packageDirectory));
}
writeFileSync(new URL('manifest.json', packageDirectory), JSON.stringify(manifest) + '\n');
