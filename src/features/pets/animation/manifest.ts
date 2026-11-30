import {poseProperties} from './types.ts';
import type {PetAnimationLayer, PetAnimationManifest, PoseProperty} from './types.ts';

const identifier = /^[a-z][a-z0-9_-]{0,47}$/;
const version = /^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/;
const assetPath = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:webp|png|jpe?g)$/i;
const sharedPetelurLayer = /^\/assets\/pets\/petelur\/v1\/layers\/[a-z0-9_-]+\.webp$/;
const sharedPetelurV11Asset = /^\/assets\/pets\/petelur\/v1\.1\/(?:layers|props)\/[a-z0-9_-]+\.webp$/;
const sharedPetelurPreview = '/assets/pets/petelur/v1/preview.webp';
const easings = new Set(['linear', 'smooth', 'in', 'out']);
const record = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
);
const fields = (value: Record<string, unknown>, allowed: readonly string[]) => (
  Object.keys(value).every(key => allowed.includes(key))
);
const id = (value: unknown): value is string => (
  typeof value === 'string' && identifier.test(value) && !Object.hasOwn(Object.prototype, value)
);
const asset = (value: unknown): value is string => (
  typeof value === 'string' && value.length <= 160 && assetPath.test(value)
);
const within = (value: unknown, min: number, max: number): value is number => (
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
);
const integer = (value: unknown, min: number, max: number): value is number => (
  within(value, min, max) && Number.isInteger(value)
);
const has = (table: Record<string, unknown>, key: unknown): key is string => (
  id(key) && Object.hasOwn(table, key)
);

function check(condition: unknown, part: string): asserts condition {
  if (!condition) throw new Error(`Invalid Pet animation manifest (${part})`);
}

function transformBound(key: PoseProperty, value: unknown, scene: number) {
  if (key === 'rotation') return within(value, -180, 180);
  if (key === 'opacity') return within(value, 0, 1);
  if (key === 'scaleX' || key === 'scaleY') return within(value, 0.2, 3);
  return within(value, -scene, scene);
}

function checkPose(
  pose: Record<string, unknown>,
  variants: Record<string, unknown>,
  scene: number,
) {
  for (const key of poseProperties) {
    if (Object.hasOwn(pose, key)) check(transformBound(key, pose[key], scene), key);
  }
  if (Object.hasOwn(pose, 'variant')) {
    check(pose.variant === 'default' || has(variants, pose.variant), 'variant reference');
  }
  check(pose.flipX === undefined || typeof pose.flipX === 'boolean', 'horizontal orientation');
}

export function validatePetAnimationManifest(value: unknown): PetAnimationManifest {
  check(record(value) && fields(value, [
    'schemaVersion', 'assetVersion', 'speciesSlug', 'renderer', 'sourceImage', 'staticFallback',
    'canvas', 'layers', 'states', 'actions', 'transitionMs', 'clips', 'ambient', 'plantedFeet', 'group',
  ]), 'root fields');
  check(value.schemaVersion === 1 && value.renderer === 'layered-2d', 'schema or renderer');
  check(typeof value.assetVersion === 'string' && version.test(value.assetVersion), 'asset version');
  check(id(value.speciesSlug), 'species');
  check(typeof value.sourceImage === 'string' && value.sourceImage.startsWith('/assets/') &&
    asset(value.sourceImage.slice('/assets/'.length)), 'source path');
  const petelurV12 = value.speciesSlug === 'petelur' && value.assetVersion === '1.2.0';
  const usesSharedPetelurArt = petelurV12 || (value.speciesSlug === 'petelur' && value.assetVersion === '1.1.0');
  const layerAsset = (path: unknown) => asset(path) || (
    usesSharedPetelurArt && typeof path === 'string' && path.length <= 160 &&
    (sharedPetelurLayer.test(path) || (petelurV12 && sharedPetelurV11Asset.test(path)))
  );
  check(asset(value.staticFallback) || value.staticFallback === value.sourceImage ||
    (usesSharedPetelurArt && value.staticFallback === sharedPetelurPreview),
    'fallback path');
  check(integer(value.transitionMs, 0, 600), 'transition duration');
  const canvas = value.canvas;
  check(record(canvas) && fields(canvas, ['width', 'height']) &&
    integer(canvas.width, 1, 2048) && integer(canvas.height, 1, 2048), 'canvas');
  const {width, height} = canvas;
  const scene = Math.max(width, height);

  check(Array.isArray(value.layers) && value.layers.length > 0 && value.layers.length <= 32, 'layer count');
  const layers = new Map<string, PetAnimationLayer>();
  for (const layer of value.layers) {
    check(record(layer) && fields(layer, [
      'id', 'asset', 'parent', 'bounds', 'pivot', 'zIndex', 'defaults', 'variants', 'deform',
    ]), 'layer fields');
    check(id(layer.id) && !layers.has(layer.id), 'layer identifier');
    check(layer.parent === undefined || layer.parent === null || id(layer.parent), 'parent identifier');
    check(integer(layer.zIndex, -1000, 1000), 'draw order');
    check(Array.isArray(layer.pivot) && layer.pivot.length === 2 &&
      within(layer.pivot[0], 0, width) && within(layer.pivot[1], 0, height), 'pivot');
    if (layer.asset !== undefined) {
      check(layerAsset(layer.asset), 'layer asset path');
      const bounds = layer.bounds;
      check(Array.isArray(bounds) && bounds.length === 4 &&
        integer(bounds[0], 0, width) && integer(bounds[1], 0, height) &&
        integer(bounds[2], 1, width - bounds[0]) && integer(bounds[3], 1, height - bounds[1]), 'layer bounds');
    } else {
      check(layer.bounds === undefined && layer.variants === undefined && layer.deform === undefined, 'transform-only layer');
    }
    let variants: Record<string, unknown> = {};
    if (layer.variants !== undefined) {
      check(record(layer.variants) && Object.keys(layer.variants).length <= 8 &&
        Object.entries(layer.variants).every(([key, path]) => id(key) && key !== 'default' && layerAsset(path)), 'variant assets');
      variants = layer.variants;
    }
    if (layer.defaults !== undefined) {
      check(record(layer.defaults) && fields(layer.defaults, [...poseProperties, 'variant', 'flipX']), 'layer defaults');
      checkPose(layer.defaults, variants, scene);
    }
    if (layer.deform !== undefined) {
      const deform = layer.deform;
      check(record(deform) && fields(deform, ['anchors']) && Array.isArray(deform.anchors) &&
        deform.anchors.length >= 2 && deform.anchors.length <= 8 && deform.anchors.every(id), 'deformation anchors');
    }
    layers.set(layer.id, layer as unknown as PetAnimationLayer);
  }
  check([...layers.values()].some(layer => layer.asset), 'rendered layers');
  for (const layer of layers.values()) {
    const ancestors = new Set([layer.id]);
    let parent = layer.parent;
    while (parent) {
      check(!ancestors.has(parent), 'cyclic hierarchy');
      const ancestor = layers.get(parent);
      check(ancestor, 'parent reference');
      ancestors.add(parent);
      parent = ancestor.parent;
    }
    if (layer.deform) {
      let previousX = -1;
      for (const anchorId of layer.deform.anchors) {
        const anchor = layers.get(anchorId);
        check(anchor && !anchor.asset && anchor.parent === layer.parent && anchor.pivot[0] > previousX,
          'deformation anchor hierarchy or order');
        previousX = anchor.pivot[0];
      }
    }
  }
  if (value.plantedFeet !== undefined) {
    check(Array.isArray(value.plantedFeet) && value.plantedFeet.length > 0 &&
      value.plantedFeet.length <= 4, 'planted feet count');
    const used = new Set<string>();
    for (const chain of value.plantedFeet) {
      check(record(chain) && fields(chain, ['thigh', 'shank', 'foot']) &&
        id(chain.thigh) && id(chain.shank) && id(chain.foot), 'planted foot fields');
      const thigh = layers.get(chain.thigh);
      const shank = layers.get(chain.shank);
      const foot = layers.get(chain.foot);
      check(thigh && shank?.parent === thigh.id && foot?.parent === shank.id &&
        (thigh.pivot[0] !== shank.pivot[0] || thigh.pivot[1] !== shank.pivot[1]) &&
        (shank.pivot[0] !== foot.pivot[0] || shank.pivot[1] !== foot.pivot[1]), 'planted foot chain');
      for (const joint of [thigh.id, shank.id, foot.id]) {
        check(!used.has(joint), 'reused planted foot joint');
        used.add(joint);
      }
    }
  }

  const clips = value.clips;
  check(record(clips) && Object.keys(clips).length > 0 && Object.keys(clips).length <= 32, 'clip count');
  let totalFrames = 0;
  for (const [clipId, clip] of Object.entries(clips)) {
    check(id(clipId) && record(clip) && fields(clip, ['durationMs', 'loop', 'transitionMs', 'tracks', 'cues', 'waves']), 'clip fields');
    check(integer(clip.durationMs, 50, 15000), 'clip duration');
    check(clip.loop === undefined || typeof clip.loop === 'boolean', 'clip loop');
    check(clip.transitionMs === undefined || integer(clip.transitionMs, 0, 1000), 'clip transition duration');
    check(record(clip.tracks) && Object.keys(clip.tracks).length <= layers.size, 'clip tracks');
    for (const [layerId, frames] of Object.entries(clip.tracks)) {
      const layer = layers.get(layerId);
      check(layer && Array.isArray(frames) && frames.length > 0 && frames.length <= 64, 'keyframe count or target');
      totalFrames += frames.length;
      check(totalFrames <= 2048, 'manifest keyframe count');
      let last = -1;
      for (const frame of frames) {
        check(record(frame) && fields(frame, ['at', 'ease', ...poseProperties, 'variant', 'flipX']), 'keyframe fields');
        check(integer(frame.at, last + 1, clip.durationMs), 'keyframe timing');
        check(frame.ease === undefined || (typeof frame.ease === 'string' && easings.has(frame.ease)), 'easing');
        checkPose(frame, layer.variants ?? {}, scene);
        last = frame.at;
      }
    }
    if (clip.waves !== undefined) {
      check(record(clip.waves) && Object.keys(clip.waves).length <= layers.size, 'clip waves');
      for (const [layerId, wave] of Object.entries(clip.waves)) {
        const layer = layers.get(layerId);
        check(layer && record(wave) && fields(wave, ['property', 'amplitude', 'cycles', 'phase']) &&
          (wave.property === 'rotation' || wave.property === 'y') && integer(wave.cycles, 1, 16) &&
          within(wave.phase, -360, 360) && within(wave.amplitude, 0, wave.property === 'rotation' ? 40 : scene / 4),
          'clip wave target or bounds');
        const limit = (wave.property === 'rotation' ? 180 : scene) - wave.amplitude;
        const frames = clip.tracks[layerId] as Record<string, unknown>[] | undefined;
        check(Math.abs(layer.defaults?.[wave.property] ?? 0) <= limit &&
          (!frames || frames.every(frame => frame[wave.property as string] === undefined ||
          within(frame[wave.property as string], -limit, limit))), 'clip wave plus existing motion');
      }
    }
    if (clip.cues !== undefined) {
      check(Array.isArray(clip.cues) && clip.cues.length <= 16 && (!clip.loop || clip.cues.length === 0), 'clip cues');
      let lastCue = 0;
      for (const cue of clip.cues) {
        check(record(cue) && fields(cue, ['at', 'id']) &&
          id(cue.id) && integer(cue.at, lastCue, clip.durationMs), 'cue timing or identifier');
        lastCue = cue.at;
      }
    }
  }
  const states = value.states;
  check(record(states) && fields(states, ['normal', 'needsCare', 'resting']) && has(clips, states.normal) &&
    Object.values(states).every(clip => has(clips, clip)), 'state mapping');
  check(record(value.actions) && Object.keys(value.actions).length <= 32 &&
    Object.entries(value.actions).every(([action, clip]) => id(action) && has(clips, clip)), 'action mapping');
  if (value.ambient !== undefined) {
    check(record(value.ambient) && Object.keys(value.ambient).length <= 3, 'ambient profiles');
    const persistentClips = new Set(Object.values(states));
    const actionClips = new Set(Object.values(value.actions));
    for (const [base, schedule] of Object.entries(value.ambient)) {
      const baseClip = clips[base];
      check(persistentClips.has(base) && record(baseClip) && baseClip.loop === true && record(schedule),
        'ambient base clip');
      const fixed = schedule.mode === 'fixed-segments';
      let duration: number | undefined;
      if (fixed) {
        check(fields(schedule, ['mode', 'segmentDurationMs', 'alternateBase', 'selection', 'variations']) &&
          schedule.alternateBase === true && schedule.selection === 'round-robin', 'fixed ambient settings');
        check(integer(schedule.segmentDurationMs, 50, 15000) && baseClip.durationMs === schedule.segmentDurationMs,
          'fixed ambient duration');
        duration = schedule.segmentDurationMs;
        check(value.transitionMs < duration && (Number(baseClip.transitionMs ?? 0)) < duration,
          'fixed ambient transition');
      } else {
        check(fields(schedule, ['mode', 'intervalMs', 'variations']) &&
          (schedule.mode === undefined || schedule.mode === 'interval'), 'ambient mode');
        const interval = schedule.intervalMs;
        check(record(interval) && fields(interval, ['min', 'max']) &&
          integer(interval.min, 1000, 60000) && integer(interval.max, interval.min, 60000), 'ambient interval');
      }
      const variations = schedule.variations;
      check(Array.isArray(variations) && variations.length > 0 && variations.length <= 12, 'ambient variations');
      const selected = new Set<string>();
      for (const variation of variations) {
        check(record(variation) && fields(variation, fixed ? ['clip'] : ['clip', 'weight', 'cooldownMs']) &&
          has(clips, variation.clip) && !selected.has(variation.clip), 'ambient variation clip');
        const clip = clips[variation.clip];
        check(record(clip) && !clip.loop && !persistentClips.has(variation.clip) &&
          !actionClips.has(variation.clip), 'ambient temporary clip');
        if (duration !== undefined) {
          check(clip.durationMs === duration, 'fixed ambient duration');
          check(Number(clip.transitionMs ?? 0) < duration, 'fixed ambient transition');
        } else {
          check(within(variation.weight, 0.01, 100) &&
            (variation.cooldownMs === undefined || integer(variation.cooldownMs, 0, 120000)), 'ambient variation weight or cooldown');
        }
        selected.add(variation.clip);
      }
    }
  }
  if (value.group !== undefined) {
    check(record(value.group) && fields(value.group, ['representatives']) &&
      value.group.representatives === 1, 'group');
  }
  return value as unknown as PetAnimationManifest;
}
