import {readFileSync, writeFileSync} from 'node:fs';
import {ambient, clips} from './lele-v1-motion.mjs';

const packageDirectory = new URL('../public/assets/pets/lele/v1/', import.meta.url);
const {layers: anatomy, bodyAnchors} = JSON.parse(readFileSync(new URL('./lele-v1-layers.json', import.meta.url), 'utf8'));
const sourceImage = '/assets/generated/lele.webp';
const orientation = 'orientation-root';
const anchorIds = [
  'spine-front', 'spine-shoulder', 'spine-anterior', 'spine-middle', 'spine-rear', 'spine-peduncle',
];
if (bodyAnchors.length !== anchorIds.length) throw new Error('Lele anatomy must supply six measured body anchors');
const attachments = {
  body: orientation,
  head: orientation,
  'pectoral-near': 'spine-shoulder',
  'pelvic-near': 'spine-middle',
  'tail-fin': 'spine-peduncle',
};

function prop(id, file, bounds, zIndex) {
  const [x, y, width, height] = bounds;
  return {id, asset:`props/${file}.webp`, bounds, pivot:[x+width/2,y+height/2], zIndex, defaults:{opacity:0}};
}

const layers = [
  {id:'fish-motion-root', pivot:[256,85], zIndex:0, defaults:{x:104,y:92}},
  {id:orientation, parent:'fish-motion-root', pivot:[256,85], zIndex:0, defaults:{flipX:false}},
  ...anchorIds.map((id, index) => ({id, parent:orientation, pivot:bodyAnchors[index], zIndex:0})),
  ...anatomy.map(layer => ({
    ...layer,
    ...(attachments[layer.id] && {parent:attachments[layer.id]}),
    ...(layer.id === 'body' && {deform:{anchors:anchorIds}}),
  })),
  prop('water-flow', 'water-flow', [257,105,186,34], 21),
  prop('cleanup', 'cleanup', [115,239,130,40], 22),
  prop('feed-pellet-a', 'pellet', [97,158,12,12], 31),
  prop('feed-pellet-b', 'pellet', [118,131,12,12], 31),
  prop('bubbles', 'bubbles', [95,96,27,34], 32),
];

const manifest = {
  schemaVersion:1,
  assetVersion:'1.0.0',
  speciesSlug:'lele',
  renderer:'layered-2d',
  sourceImage,
  staticFallback:sourceImage,
  canvas:{width:720,height:350},
  layers,
  states:{normal:'idle', needsCare:'needs-care', resting:'rest'},
  actions:{beri_makan:'feed', ganti_air:'water-change', bersihkan_kolam:'clean'},
  transitionMs:270,
  clips,
  ambient,
  group:{representatives:1},
};

writeFileSync(new URL('manifest.json', packageDirectory), JSON.stringify(manifest, null, 2) + '\n');
