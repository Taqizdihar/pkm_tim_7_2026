import type {PetSceneGuides} from '../features/pets/animation/LayeredPetRenderer.tsx';
import type {PetAnimationManifest, Point} from '../features/pets/animation/types.ts';

type Landmark = {layer: string; point: number[]};

export type HangingFruitDiagnostic = {
  id: string;
  label: string;
  fruitLayer: string;
  supportLayer: string;
  supportContact: number[];
  fruitAttachment: number[];
  center: number[];
  tip: number[];
} & ({stalkLayer?: never} | {
  stalkLayer: string;
  stalkContact: number[];
  stalkFruitContact: number[];
});

export interface BotanicalPreviewGeometry {
  rootContacts: number[][];
  soilTarget: number[];
  stemChains: {label: string; layers: string[]}[];
  leafTips: Landmark[];
  panicle?: Landmark;
  canopy?: Landmark[];
  basalCrown?: Landmark;
  foliage?: (Landmark & {label: string})[];
  branchingNodes?: (Landmark & {label: string})[];
  showSoilTarget?: boolean;
  focusContact?: string;
  fruit?: {layer: string; center: number[]; attachment: number[]; groundContact?: number[]};
  peduncle?: {layer: string; vineLayer: string; vineContact: number[]; fruitContact: number[]};
  fruits?: readonly HangingFruitDiagnostic[];
  flowers?: Landmark[];
  tendrils?: {layer: string; base: number[]; tip: number[]}[];
  wiltedReference: {src: string; label: string; size: Point};
}

export interface PlantPropLandmarks {
  'watering-can': {outlet: number[]};
  'water-stream': {origin: number[]; targetOffset: number[]};
  'fertilizer-container': {outlet: number[]};
  'fertilizer-particles': {origin: number[]; targetOffset: number[]};
}

export function botanicalContactGuides(
  manifest: PetAnimationManifest, clip: string, geometry: BotanicalPreviewGeometry, props: PlantPropLandmarks,
  hangingFruit?: HangingFruitDiagnostic,
): PetSceneGuides {
  const layers = new Map(manifest.layers.map(layer => [layer.id, layer]));
  const position = layers.get('plant-origin')?.defaults;
  const fixedPoint = ([x, y]: number[]): Point => [x + (position?.x ?? 0), y + (position?.y ?? 0)];
  const fixed = geometry.rootContacts.map((point, index) => ({label: `Akar ${index + 1}`, point: fixedPoint(point)}));
  const moving: PetSceneGuides['moving'] = [];
  const chains = geometry.stemChains.map(({label, layers: ids}) => ({label, points: ids.flatMap(id => {
    const layer = layers.get(id);
    return layer ? [{label: id, layer: id, point: layer.pivot}] : [];
  })}));
  for (const [index, {layer, point}] of geometry.leafTips.entries()) {
    const base = layers.get(layer)?.pivot;
    if (base) moving.push({label: `Pangkal daun ${index + 1}`, layer, point: base});
    if (index === 0) moving.push({label: 'Ujung daun', layer, point: [point[0], point[1]]});
  }
  moving.push(...new Map(chains.flatMap(chain => chain.points.map(point => [point.layer, point] as const))).values());
  if (geometry.basalCrown) {
    const {layer, point: [x, y]} = geometry.basalCrown;
    moving.push({label: 'Pangkal rumpun', layer, point: [x, y]});
  }
  const upper = geometry.panicle ? [{...geometry.panicle, label: 'Ujung malai'}] :
    (geometry.canopy ?? []).map((point, index) => ({...point, label: `Tajuk ${index + 1}`}));
  for (const {label, layer, point} of [...upper, ...(geometry.foliage ?? []), ...(geometry.branchingNodes ?? [])]) {
    moving.push({label, layer, point: [point[0], point[1]]});
  }
  if (geometry.showSoilTarget) fixed.push({label: 'Sasaran media tanam', point: fixedPoint(geometry.soilTarget)});
  const landmark = (label: string, layer: string, [x, y]: number[]) => ({label, layer, point: [x, y] as Point});
  for (const [index, {layer, point}] of (geometry.flowers ?? []).entries()) {
    moving.push(landmark(`Pangkal bunga ${index + 1}`, layer, point));
  }
  for (const [index, {layer, base, tip}] of (geometry.tendrils ?? []).entries()) {
    moving.push(landmark(`Pangkal sulur ${index + 1}`, layer, base), landmark(`Ujung sulur ${index + 1}`, layer, tip));
  }
  const {fruit, peduncle} = geometry;
  if (fruit) {
    moving.push(landmark('Pusat buah', fruit.layer, fruit.center), landmark('Sambungan tangkai ke buah', fruit.layer, fruit.attachment));
    if (fruit.groundContact) moving.push(landmark('Pijakan buah', fruit.layer, fruit.groundContact));
  }
  if (peduncle) {
    const vineContact = landmark('Sambungan batang ke tangkai', peduncle.vineLayer, peduncle.vineContact);
    moving.push(vineContact);
    chains.push({label: 'Tangkai buah', points: [vineContact, landmark('Ujung tangkai buah', peduncle.layer, peduncle.fruitContact)]});
  }
  if (hangingFruit) {
    const {label, fruitLayer, supportLayer, supportContact, fruitAttachment, center, tip} = hangingFruit;
    const branch = landmark(`Cabang penyangga · ${label}`, supportLayer, supportContact);
    const calyx = landmark(`Kelopak buah · ${label}`, fruitLayer, fruitAttachment);
    const stalk = hangingFruit.stalkLayer ? [
      landmark(`Pangkal tangkai · ${label}`, hangingFruit.stalkLayer, hangingFruit.stalkContact),
      landmark(`Ujung tangkai · ${label}`, hangingFruit.stalkLayer, hangingFruit.stalkFruitContact),
    ] : [];
    moving.push(branch, ...stalk, calyx, landmark(`Pusat · ${label}`, fruitLayer, center), landmark(`Ujung · ${label}`, fruitLayer, tip));
    chains.push({label: `Tangkai · ${label}`, points: [branch, ...stalk, calyx]});
  }

  const addProp = (label: string, layer: keyof PlantPropLandmarks, [x, y]: number[]) => {
    const bounds = layers.get(layer)?.bounds;
    if (bounds) moving.push({label, layer, point: [bounds[0] + x, bounds[1] + y]});
  };
  const target = ([x, y]: number[]) => fixedPoint([geometry.soilTarget[0] + x, geometry.soilTarget[1] + y]);
  if (clip === 'water' || clip.startsWith('water-')) {
    fixed.push({label: 'Sasaran air', point: target(props['water-stream'].targetOffset)});
    addProp('Ujung cerat penyiram', 'watering-can', props['watering-can'].outlet);
    addProp('Awal aliran', 'water-stream', props['water-stream'].origin);
  }
  if (clip === 'fertilize' || clip.startsWith('fertilize-')) {
    fixed.push({label: 'Sasaran pupuk', point: target(props['fertilizer-particles'].targetOffset)});
    addProp('Bukaan wadah pupuk', 'fertilizer-container', props['fertilizer-container'].outlet);
    addProp('Awal jatuh pupuk', 'fertilizer-particles', props['fertilizer-particles'].origin);
  }
  return {fixed, moving, chains};
}

export function botanicalTrajectories(geometry: BotanicalPreviewGeometry, hangingFruit?: HangingFruitDiagnostic) {
  const trajectories = geometry.leafTips.map(({layer, point}, index) => ({
    id: layer, label: `Lintasan daun ${index + 1}`, point: [point[0], point[1]] as Point,
  }));
  if (geometry.panicle) {
    const {layer, point} = geometry.panicle;
    trajectories.push({id: layer, label: 'Lintasan malai', point: [point[0], point[1]]});
  }
  for (const [index, {layer, point}] of (geometry.canopy ?? []).entries()) {
    trajectories.push({id: layer, label: `Lintasan tajuk ${index + 1}`, point: [point[0], point[1]]});
  }
  for (const [index, {layer, tip}] of (geometry.tendrils ?? []).entries()) {
    trajectories.push({id: layer, label: `Lintasan sulur ${index + 1}`, point: [tip[0], tip[1]]});
  }
  if (hangingFruit) {
    const {fruitLayer, label, tip: [x, y]} = hangingFruit;
    trajectories.push({id: fruitLayer, label: `Lintasan ujung · ${label}`, point: [x, y]});
  }
  return trajectories;
}
