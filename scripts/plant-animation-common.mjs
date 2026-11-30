import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tsImport} from 'tsx/esm/api';

const segmentDurationMs = 5000;
const props = JSON.parse(readFileSync(new URL('./plant-care-props.json', import.meta.url), 'utf8'));
const round = value => Number(value.toFixed(4));
const ramp = (start, end, at) => Math.min(1, Math.max(0, (at - start) / (end - start)));
const smooth = t => t * t * (3 - 2 * t);
const frame = (at, values) => ({at, ...values});

function getMotionParts(anatomy, style) {
  if (style.parts) return style.parts;
  const leaves = new Map(anatomy.leafTips.map(({layer, point}) => [layer, point]));
  const stems = anatomy.stemChains.flatMap(chain => chain.layers).filter(layer => style.stems[layer]);
  const joints = new Set(stems);
  const crown = anatomy.panicle?.layer;
  const parts = anatomy.layers.filter(({id}) => joints.has(id) || id === crown ||
    (id.startsWith('leaf-') && !anatomy.wiltedLayers.includes(id)));
  let leafIndex = 0;
  return parts.map(layer => {
    const {id, pivot} = layer;
    if (joints.has(id)) {
      const {idle, wind, offset, side} = style.stems[id];
      return {id, kind: 'stem', idle, wind, offset, side};
    }
    if (id === crown) return {id, kind: 'crown', side: 1, ...style.crown};
    const index = leafIndex++;
    const edge = leaves.get(id) ?? leaves.get(`${id}-tip`);
    const side = edge ? Math.sign(edge[0] - pivot[0]) || 1 : -1;
    const isTip = style.tips.includes(id);
    return {id, kind: isTip ? 'tip' : 'leaf', side,
      idle: round(style.leaves.idle * (isTip ? 1.18 : .84 + .14 * (index % 4))),
      wind: round(style.leaves.wind * (isTip ? 1.09 : .84 + .11 * (index % 4))),
      offset: style.leaves.delay + index * style.leaves.lag};
  });
}

function waves(parts, amplitude, cycles, spread) {
  return Object.fromEntries(parts.map((part, i) => [part.id, {
    property: 'rotation', amplitude: round(part.idle * amplitude[part.kind]),
    cycles: cycles[part.kind] + (part.kind === 'leaf' && i % 2 ? 1 : 0),
    phase: -Math.min(330, part.offset * spread),
  }]));
}

function wiltedTracks(anatomy) {
  return Object.fromEntries([
    ...Object.entries(anatomy.wiltedPose).map(([id, rotation]) => [id, [frame(0, {rotation})]]),
    ...anatomy.wiltedLayers.map(id => [id, [frame(0, {opacity: 1})]]),
  ]);
}

function rotatingTracks(parts, curve, getRotation, wiltedPose = {}) {
  return Object.fromEntries(parts.map(part => {
    const from = wiltedPose[part.id] ?? 0;
    const keyframes = typeof curve === 'function' ? curve(part) : curve;
    return [part.id, [frame(0, {rotation: from}), ...keyframes.map(([at, amount]) =>
      frame(at + part.offset, {rotation: round(from + amount * getRotation(part))})),
    frame(segmentDurationMs, {rotation: from})]];
  }));
}

function fixed(variations) {
  return {mode: 'fixed-segments', segmentDurationMs, alternateBase: true, selection: 'round-robin',
    variations: variations.map(clip => ({clip}))};
}

export function botanicalMotion(anatomy, style) {
  const parts = getMotionParts(anatomy, style);
  const understated = {stem: .48, leaf: .52, tip: .52, crown: .55, fruit: .34};
  const idle = waves(parts, {stem: 1, leaf: 1, tip: 1, crown: 1, fruit: 1}, style.idleCycles, style.idlePhase);
  const reduced = waves(parts, understated, {stem: 1, leaf: 1, tip: 2, crown: 1, fruit: 1}, .54);
  const flutter = waves(parts, style.flutter, style.flutterCycles, 1.04);
  const traveling = waves(parts, style.traveling,
    style.travelingCycles ?? {stem: 2, leaf: 2, tip: 3, crown: 2, fruit: 2}, style.travelingPhase);
  const subtle = Object.fromEntries(Object.entries(idle).map(([id, wave]) => [id, {...wave, amplitude: round(wave.amplitude * .40)}]));
  const small = waves(parts, {stem: .22, leaf: .24, tip: .28, crown: .26, fruit: .18},
    {stem: 1, leaf: 1, tip: 2, crown: 1, fruit: 1}, .45);
  const wilted = wiltedTracks(anatomy);
  const normalVariations = ['breeze-left', 'breeze-right', 'wind-gust', 'leaf-flutter', 'sway-wave', style.special.id, 'settle'];
  const still = {durationMs: segmentDurationMs, loop: true, tracks: {}, waves: small};
  const behavior = (tracks, oscillation = subtle, extra = {}) => ({durationMs: segmentDurationMs, tracks, waves: oscillation, ...extra});
  const signedWind = part => part.wind * (part.windDirection ?? 1);
  const bend = (curve, factor, restore) => rotatingTracks(parts, curve, part => factor * signedWind(part), restore);
  const curveFor = (base, fruitCurve) => part => part.kind === 'fruit' && fruitCurve ? fruitCurve : base;
  return {
    parts,
    ambient: {idle: fixed(normalVariations), 'needs-care': fixed(['wilted-breeze', 'wilted-leaf-sway'])},
    clips: {
      idle: behavior({}, idle, {loop: true}),
      'breeze-left': behavior(bend(style.left, -1)),
      'breeze-right': behavior(bend(style.right, 1)),
      'wind-gust': behavior(rotatingTracks(parts, style.gust, part => signedWind(part) * style.gustPower[part.kind])),
      'leaf-flutter': behavior({}, flutter, {cues: [{at: style.flutterCue, id: 'plant-leaf-rustle'}]}),
      'sway-wave': behavior({}, traveling),
      [style.special.id]: behavior(rotatingTracks(parts, curveFor(style.special.curve, style.special.fruitCurve),
        part => style.special.power[part.kind] * signedWind(part) * (style.special.fan && part.kind !== 'crown' ? part.side : 1))),
      settle: behavior(bend(curveFor(style.settle, style.fruitSettle), 1.1), idle),
      'needs-care': behavior(wilted, reduced, {loop: true}),
      'wilted-breeze': behavior({...wilted, ...bend(style.wilted, -.35, anatomy.wiltedPose)}, reduced),
      'wilted-leaf-sway': behavior(wilted, waves(parts, {stem: .18, leaf: .74, tip: .9, crown: .27, fruit: .20},
        {stem: 1, leaf: 2, tip: 2, crown: 1, fruit: 1}, .93)),
      rest: still,
    },
  };
}

function prop(id, x, y, zIndex, animated = false) {
  const info = props[id];
  const [width, height] = info.size;
  const [px, py] = info.pivot ?? info.origin ?? [width / 2, height / 2];
  return {id, asset: `props/${id}.webp`, bounds: [x, y, width, height], pivot: [x + px, y + py],
    zIndex, defaults: {opacity: 0},
    ...(animated ? {variants: {b: `props/${id}-b.webp`, c: `props/${id}-c.webp`}} : {})};
}

function sourceOutlet(layer, pose) {
  const [localX, localY] = props[layer.id].outlet;
  const [px, py] = layer.pivot;
  const dx = layer.bounds[0] + localX - px;
  const dy = layer.bounds[1] + localY - py;
  const angle = pose.rotation * Math.PI / 180;
  return [px + pose.x + Math.cos(angle) * dx - Math.sin(angle) * dy,
    py + pose.y + Math.sin(angle) * dx + Math.cos(angle) * dy];
}

function flowAt(outlet, target, effect) {
  const {origin, target: assetTarget} = props[effect];
  return {x: outlet[0] - origin[0], y: outlet[1] - origin[1],
    scaleX: (target[0] - outlet[0]) / (assetTarget[0] - origin[0]),
    scaleY: (target[1] - outlet[1]) / (assetTarget[1] - origin[1])};
}

function flowTrack(effect, begin, end, cadence, peak) {
  const variants = ['b', 'c', 'default'];
  const frames = [frame(0, {...effect, opacity: 0}), frame(begin, {opacity: 0})];
  for (let i = 0, at = begin + 105; at < end - 130; at += cadence, i++) {
    frames.push(frame(at, {variant: variants[i % variants.length], ...(i === 0 ? {opacity: peak} : {})}));
  }
  frames.push(frame(end - 125, {opacity: peak}), frame(end, {opacity: 0}));
  return frames;
}

function botanicalProps(soil, careFraming) {
  const [sx, sy] = soil;
  const can = prop('watering-can', sx - 243 + careFraming.canX, sy - careFraming.canHeight, 917);
  const stream = prop('water-stream', 0, 0, 916, true);
  const bag = prop('fertilizer-container', sx + 90 + (careFraming.bagX ?? 0), sy - careFraming.bagHeight, 919);
  const particles = prop('fertilizer-particles', 0, 0, 918, true);
  const rays = prop('sunlight-effect', sx - 100, careFraming.lightY, 906);
  const waterPose = {x: 25, y: 7, rotation: 43};
  const fertilizerPose = {x: -13, y: 6, rotation: -54};
  const waterOutlet = sourceOutlet(can, waterPose);
  const fertilizerOutlet = sourceOutlet(bag, fertilizerPose);
  const waterTarget = soil.map((value, i) => value + props['water-stream'].targetOffset[i]);
  const fertilizerTarget = soil.map((value, i) => value + props['fertilizer-particles'].targetOffset[i]);
  const contact = {soil, waterOutlet, waterTarget, fertilizerOutlet, fertilizerTarget};
  return {
    layers: [can, stream, bag, particles, rays],
    contact,
    clips: {
      water: {
        durationMs: 4200, recovery: [1460, 3670], response: [[1180, .22], [1920, -.44], [2750, .20]],
        tracks: {
          'watering-can': [frame(0, {x: -40, y: -8, rotation: -11, opacity: 0}),
            frame(605, {x: 4, y: 0, rotation: 2, opacity: 1}), frame(1210, waterPose), frame(2860, waterPose),
            frame(3380, {x: 2, y: 1, rotation: 2, opacity: 1}), frame(4120, {x: -38, y: 19, rotation: -8, opacity: 0})],
          'water-stream': flowTrack(flowAt(waterOutlet, waterTarget, 'water-stream'), 1210, 2860, 114, .94),
        },
        cues: [{at: 1265, id: 'plant-water-start'}, {at: 1510, id: 'plant-water-pour'}, {at: 2090, id: 'plant-water-pour'},
          {at: 2590, id: 'plant-water-pour'}, {at: 2850, id: 'plant-water-end'}],
      },
      fertilize: {
        durationMs: 3580, recovery: [1430, 3170], response: [[1030, -.19], [1660, .36], [2150, -.22]],
        tracks: {
          'fertilizer-container': [frame(0, {x: 46, y: 18, rotation: 10, opacity: 0}),
            frame(570, {x: 0, y: 0, rotation: 0, opacity: 1}), frame(1190, fertilizerPose), frame(2220, fertilizerPose),
            frame(2760, {x: 2, y: 4, rotation: 5, opacity: 1}), frame(3460, {x: 46, y: 18, rotation: 11, opacity: 0})],
          'fertilizer-particles': flowTrack(flowAt(fertilizerOutlet, fertilizerTarget, 'fertilizer-particles'), 1190, 2220, 121, .95),
        },
        cues: [{at: 1260, id: 'plant-fertilize'}, {at: 1650, id: 'plant-fertilize'}],
      },
      sunlight: {
        durationMs: 3130, recovery: [1070, 2840], response: [[600, .18], [1300, .43], [1880, -.13], [2510, .09]],
        tracks: {'sunlight-effect': [frame(0, {opacity: 0, x: 7, y: -9}), frame(750, {opacity: .82, x: -7, y: 1}),
          frame(1780, {opacity: .93, x: -14, y: 8}), frame(2980, {opacity: 0, x: -22, y: 14})]},
        cues: [{at: 725, id: 'plant-sunlight'}],
      },
      petting: {
        durationMs: 1920, response: [[270, .72], [590, -.51], [950, .28], [1290, -.13]], tracks: {},
        cues: [{at: 285, id: 'plant-petting'}],
      },
    },
  };
}

function movingResponse(curve, durationMs, part, strength) {
  const delay = part.careDelay ?? Math.min(240, Math.round(part.offset * .66));
  return [[0, 0], ...curve.map(([at, amount]) => [at + delay, amount * part.side * part.wind * strength]), [durationMs, 0]];
}

function valueAt(curve, time) {
  const index = curve.findIndex(([at]) => time <= at);
  if (index <= 0) return curve[0][1];
  const [from, start] = curve[index - 1];
  const [to, end] = curve[index];
  return start + (end - start) * smooth(ramp(from, to, time));
}

function careClip(anatomy, parts, action, spec, appearance) {
  const {durationMs, recovery, tracks, response, cues} = spec;
  const recovering = appearance === 'recover';
  const wiltAt = time => recovering ? 1 - smooth(ramp(...recovery, time)) : Number(appearance === 'wilted');
  const recoveryTimes = recovering ? [recovery[0], Math.round((recovery[0] + recovery[1]) / 2), recovery[1]] : [];
  const joints = parts.flatMap(part => {
    const pose = anatomy.wiltedPose[part.id] ?? 0;
    const strength = (action === 'petting' ? part.pettingStrength : part.careStrength) ?? (action === 'petting'
      ? (part.kind === 'stem' ? .34 : 1.18) * (part.kind === 'crown' ? .35 : 1) : .66);
    if (strength === 0) {
      // Inherit interactive movement while maintaining the correct local wilted posture.
      if (!pose || appearance === 'normal') return [];
      return [[part.id, [0, ...recoveryTimes].map(at => frame(at, {rotation: round(pose * wiltAt(at))}))]];
    }
    const curve = movingResponse(response, durationMs, part, strength);
    const times = [...new Set([...curve.map(([at]) => at), ...recoveryTimes])].sort((a, b) => a - b);
    return [[part.id, times.map(at => frame(at, {rotation: round(valueAt(curve, at) + pose * wiltAt(at))}))]];
  });
  const overlays = appearance === 'normal' ? [] : anatomy.wiltedLayers.map(id => [id, recovering
    ? [frame(0, {opacity: 1}), frame(recovery[0], {opacity: 1}), frame(recovery[1], {opacity: 0})]
    : [frame(0, {opacity: 1})]]);
  return {durationMs, tracks: {...Object.fromEntries([...joints, ...overlays]), ...tracks}, cues};
}

export async function buildPlant(slug, geometry, style, {directory = 'v1', version = '1.0.0'} = {}) {
  const {validatePetAnimationManifest} = await tsImport('../src/features/pets/animation/manifest.ts', import.meta.url);
  const anatomy = JSON.parse(readFileSync(new URL(`./${slug}-${directory}-layers.json`, import.meta.url), 'utf8'));
  const {parts, ambient, clips} = botanicalMotion(anatomy, style);
  const sourceImage = `/assets/generated/${slug}.webp`;
  const packageDirectory = new URL(`../public/assets/pets/${slug}/${directory}/`, import.meta.url);
  const soil = anatomy.soilTarget.map((node, axis) => node + geometry.origin[axis]);
  const care = botanicalProps(soil, geometry.care);
  for (const [action, spec] of Object.entries(care.clips)) {
    clips[action] = careClip(anatomy, parts, action, spec, 'normal');
    clips[`${action}-wilted`] = careClip(anatomy, parts, action, spec, 'wilted');
    if (spec.recovery) clips[`${action}-recover`] = careClip(anatomy, parts, action, spec, 'recover');
  }
  const plantOrigin = {id: 'plant-origin', pivot: [0, 0], zIndex: 0,
    defaults: {x: geometry.origin[0], y: geometry.origin[1]}};
  const layers = [plantOrigin, ...anatomy.layers.map(layer => layer.parent ? layer : {...layer, parent: plantOrigin.id}), ...care.layers];
  const manifest = validatePetAnimationManifest({
    schemaVersion: 1, assetVersion: version, speciesSlug: slug, renderer: 'layered-2d',
    sourceImage, staticFallback: sourceImage, canvas: {width: geometry.width, height: geometry.height}, layers,
    states: {normal: 'idle', needsCare: 'needs-care', resting: 'rest'},
    actions: {siram: 'water', beri_pupuk: 'fertilize', cek_cahaya: 'sunlight'},
    transitionMs: 250, clips, ambient, group: {representatives: 1},
  });
  const shared = new URL('../public/assets/pets/sorgum/v1/', import.meta.url);
  if (packageDirectory.href !== shared.href) {
    mkdirSync(new URL('props/', packageDirectory), {recursive: true});
    for (const layer of care.layers) {
      for (const asset of [layer.asset, ...Object.values(layer.variants ?? {})]) {
        copyFileSync(new URL(asset, shared), new URL(asset, packageDirectory));
      }
    }
  }
  writeFileSync(new URL('manifest.json', packageDirectory), JSON.stringify(manifest) + '\n');
  const review = new URL('../.artifacts/pet-animation/botanical-common/', import.meta.url);
  mkdirSync(review, {recursive: true});
  const contacts = {...care.contact, canvas: manifest.canvas,
    cues: Object.fromEntries(Object.entries(care.clips).map(([action, clip]) => [action, clip.cues]))};
  const name = directory === 'v1' ? slug : `${slug}-${directory}`;
  writeFileSync(new URL(`${name}-care-contact.json`, review), JSON.stringify(contacts, null, 2) + '\n');
}
