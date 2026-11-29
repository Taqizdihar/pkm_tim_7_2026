import {poseProperties} from './types.ts';
import type {PetAnimationLayer, PetAnimationManifest, PoseProperty} from './types.ts';

const identifier = /^[a-z][a-z0-9_-]{0,47}$/;
const version = /^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/;
const assetPath = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:webp|png|jpe?g)$/i;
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
}

export function validatePetAnimationManifest(value: unknown): PetAnimationManifest {
  check(record(value) && fields(value, [
    'schemaVersion', 'assetVersion', 'speciesSlug', 'renderer', 'sourceImage', 'staticFallback',
    'canvas', 'layers', 'states', 'actions', 'transitionMs', 'clips', 'group',
  ]), 'root fields');
  check(value.schemaVersion === 1 && value.renderer === 'layered-2d', 'schema or renderer');
  check(typeof value.assetVersion === 'string' && version.test(value.assetVersion), 'asset version');
  check(id(value.speciesSlug), 'species');
  check(typeof value.sourceImage === 'string' && value.sourceImage.startsWith('/assets/') &&
    asset(value.sourceImage.slice('/assets/'.length)), 'source path');
  check(asset(value.staticFallback), 'fallback path');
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
      'id', 'asset', 'parent', 'bounds', 'pivot', 'zIndex', 'defaults', 'variants',
    ]), 'layer fields');
    check(id(layer.id) && !layers.has(layer.id), 'layer identifier');
    check(layer.parent === undefined || layer.parent === null || id(layer.parent), 'parent identifier');
    check(integer(layer.zIndex, -1000, 1000), 'draw order');
    check(Array.isArray(layer.pivot) && layer.pivot.length === 2 &&
      within(layer.pivot[0], 0, width) && within(layer.pivot[1], 0, height), 'pivot');
    if (layer.asset !== undefined) {
      check(asset(layer.asset), 'layer asset path');
      const bounds = layer.bounds;
      check(Array.isArray(bounds) && bounds.length === 4 &&
        integer(bounds[0], 0, width) && integer(bounds[1], 0, height) &&
        integer(bounds[2], 1, width - bounds[0]) && integer(bounds[3], 1, height - bounds[1]), 'layer bounds');
    } else {
      check(layer.bounds === undefined && layer.variants === undefined, 'transform-only layer');
    }
    let variants: Record<string, unknown> = {};
    if (layer.variants !== undefined) {
      check(record(layer.variants) && Object.keys(layer.variants).length <= 8 &&
        Object.entries(layer.variants).every(([key, path]) => id(key) && key !== 'default' && asset(path)), 'variant assets');
      variants = layer.variants;
    }
    if (layer.defaults !== undefined) {
      check(record(layer.defaults) && fields(layer.defaults, [...poseProperties, 'variant']), 'layer defaults');
      checkPose(layer.defaults, variants, scene);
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
  }

  const clips = value.clips;
  check(record(clips) && Object.keys(clips).length > 0 && Object.keys(clips).length <= 32, 'clip count');
  let totalFrames = 0;
  for (const [clipId, clip] of Object.entries(clips)) {
    check(id(clipId) && record(clip) && fields(clip, ['durationMs', 'loop', 'tracks', 'cues']), 'clip fields');
    check(integer(clip.durationMs, 50, 15000), 'clip duration');
    check(clip.loop === undefined || typeof clip.loop === 'boolean', 'clip loop');
    check(record(clip.tracks) && Object.keys(clip.tracks).length <= layers.size, 'clip tracks');
    for (const [layerId, frames] of Object.entries(clip.tracks)) {
      const layer = layers.get(layerId);
      check(layer && Array.isArray(frames) && frames.length > 0 && frames.length <= 64, 'keyframe count or target');
      totalFrames += frames.length;
      check(totalFrames <= 2048, 'manifest keyframe count');
      let last = -1;
      for (const frame of frames) {
        check(record(frame) && fields(frame, ['at', 'ease', ...poseProperties, 'variant']), 'keyframe fields');
        check(integer(frame.at, last + 1, clip.durationMs), 'keyframe timing');
        check(frame.ease === undefined || (typeof frame.ease === 'string' && easings.has(frame.ease)), 'easing');
        checkPose(frame, layer.variants ?? {}, scene);
        last = frame.at;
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
  if (value.group !== undefined) {
    check(record(value.group) && fields(value.group, ['representatives']) &&
      value.group.representatives === 1, 'group');
  }
  return value as unknown as PetAnimationManifest;
}
