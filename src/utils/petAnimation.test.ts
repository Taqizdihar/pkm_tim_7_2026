import assert from 'node:assert/strict';
import test from 'node:test';
import {AnimationController, getPersistentClip} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {getPetAnimationPackage, loadPetAnimationPackage} from '../features/pets/animation/registry.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {PetAnimationManifest} from '../features/pets/animation/types.ts';

function fixtureManifest(): PetAnimationManifest {
  return {
    schemaVersion: 1,
    assetVersion: '1.0.0',
    speciesSlug: 'petelur',
    renderer: 'layered-2d',
    sourceImage: '/assets/generated/ayam-petelur.webp',
    staticFallback: 'preview.webp',
    canvas: {width: 100, height: 100},
    layers: [
      {id: 'head', asset: 'layers/head.webp', parent: 'neck', bounds: [0, 0, 20, 20], pivot: [12, 10], zIndex: 3},
      {id: 'nest', asset: 'props/nest.webp', bounds: [0, 0, 40, 40], pivot: [12, 10], zIndex: 0},
      {id: 'neck', pivot: [10, 10], zIndex: 1},
      {id: 'eye', asset: 'layers/eye.webp', parent: 'head', bounds: [11, 10, 2, 2], pivot: [12, 10],
        zIndex: 4, variants: {closed: 'layers/eye-closed.webp'}},
    ],
    states: {normal: 'idle', needsCare: 'needs-care'},
    actions: {beri_makan: 'feed'},
    transitionMs: 100,
    clips: {
      idle: {durationMs: 500, loop: true, tracks: {head: [{at: 250, x: 2}, {at: 500, x: 0}]}},
      'needs-care': {durationMs: 500, loop: true, tracks: {head: [{at: 0, y: 4}]}},
      feed: {durationMs: 500, tracks: {neck: [{at: 0, rotation: 10}, {at: 500, rotation: 30}]}, cues: [
        {at: 100, id: 'hen-feed-peck'}, {at: 220, id: 'hen-feed-peck'},
      ]},
      blink: {durationMs: 220, tracks: {eye: [{at: 100, variant: 'closed'}, {at: 180, variant: 'default'}]}},
    },
  };
}

test('manifest checks paths, reference cycles, variants, and keyframe bounds', () => {
  const source = fixtureManifest();
  assert.equal(validatePetAnimationManifest(source), source);
  assert.throws(() => validatePetAnimationManifest({...source, schemaVersion: 2}), /schema/);
  assert.throws(() => validatePetAnimationManifest({...source, staticFallback: '../preview.webp'}), /fallback path/);
  assert.throws(() => validatePetAnimationManifest({...source, staticFallback: '//example.test/preview.webp'}), /fallback path/);
  assert.throws(() => validatePetAnimationManifest({...source, staticFallback: 'layers/%2e%2e/preview.webp'}), /fallback path/);

  const cyclic = fixtureManifest();
  cyclic.layers[2].parent = 'eye';
  assert.throws(() => validatePetAnimationManifest(cyclic), /cyclic hierarchy/);
  cyclic.layers[2].parent = 'missing';
  assert.throws(() => validatePetAnimationManifest(cyclic), /parent reference/);

  const malformed = fixtureManifest();
  malformed.clips.feed.tracks.neck[1].rotation = Number.NaN;
  assert.throws(() => validatePetAnimationManifest(malformed), /rotation/);
  malformed.clips.feed.tracks.neck[1].rotation = 15;
  malformed.clips.blink.tracks.eye[1].variant = 'unknown';
  assert.throws(() => validatePetAnimationManifest(malformed), /variant reference/);
  malformed.clips.blink.tracks.eye[1].variant = 'default';
  malformed.clips.blink.tracks.eye[1].at = 100;
  assert.throws(() => validatePetAnimationManifest(malformed), /timing/);
  malformed.clips.blink.tracks.eye = Array.from({length: 65}, (_, at) => ({at}));
  assert.throws(() => validatePetAnimationManifest(malformed), /keyframe count/);
});

test('only the pilot slug with its exact registered source image receives the rig', () => {
  const images = {normal: '/assets/generated/ayam-petelur.webp'};
  assert.equal(getPetAnimationPackage({slug: 'petelur', images})?.manifestUrl, '/assets/pets/petelur/v1/manifest.json');
  assert.equal(getPetAnimationPackage({slug: 'other-chicken', images}), undefined);
  assert.equal(getPetAnimationPackage({slug: 'petelur', images: {normal: '/api/v1/media/replacement.webp'}}), undefined);
  assert.equal(getPetAnimationPackage({slug: 'petelur', images: {normal: images.normal + '?new=1'}}), undefined);
});

test('texture preflight rejects incomplete packages and evicts rejected loads', async t => {
  const source = fixtureManifest();
  const entry = {...getPetAnimationPackage({slug: source.speciesSlug, images: {normal: source.sourceImage}})!};
  let missing = true;
  class Texture {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(url: string) {
      queueMicrotask(() => {
        if (missing && url.endsWith('/head.webp')) this.onerror?.();
        else this.onload?.();
      });
    }
    async decode() {}
  }
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json(source));
  const originalImage = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  Object.defineProperty(globalThis, 'Image', {value: Texture, configurable: true});
  try {
    await assert.rejects(loadPetAnimationPackage(entry), /texture/);
    missing = false;
    const pkg = await loadPetAnimationPackage(entry);
    assert.equal(pkg.manifest.assetVersion, '1.0.0');
    assert.equal(await loadPetAnimationPackage(entry), pkg);
    assert.equal(fetchMock.mock.callCount(), 2);
    assert.equal(Object.isFrozen(pkg.manifest.layers[0]), true);
  } finally {
    if (originalImage) Object.defineProperty(globalThis, 'Image', originalImage);
    else Reflect.deleteProperty(globalThis, 'Image');
  }
});

test('loop playback blends, follows the latest persistent state and handles one cue per batch', () => {
  const manifest = fixtureManifest();
  const controller = new AnimationController(manifest);
  const second = new AnimationController(manifest);
  controller.setBase(getPersistentClip(manifest, 'normal'));
  controller.advance(250, true);
  assert.equal(controller.clipId, 'idle');
  assert.equal(controller.pose[0].x, 2);
  controller.advance(250, true);
  assert.equal(controller.pose[0].x, 0);

  const feed = {id: 'batch-in-1', action: 'beri_makan', cueLimit: 1};
  assert.equal(controller.receive(feed), true);
  assert.equal(controller.receive({...feed, id: 'rub-1', priority: 1, clip: 'blink'}), false);
  assert.equal(controller.receive(feed), false);
  assert.equal(controller.receive({id: 'unknown', action: 'renamed_slot_only'}), false);
  assert.equal(second.clipId, 'neutral');
  assert.deepEqual(controller.advance(100, true), ['hen-feed-peck']);
  assert.deepEqual(controller.advance(150, true), []);
  controller.setBase(getPersistentClip(manifest, 'sick'));
  assert.equal(controller.clipId, 'feed');
  controller.advance(250, true);
  assert.equal(controller.clipId, 'needs-care');
  assert.equal(controller.pose[2].rotation, 30);
  controller.advance(50, true);
  assert.equal(controller.pose[2].rotation, 15);
  controller.advance(50, true);
  assert.equal(controller.pose[2].rotation, 0);
  assert.equal(controller.pose[0].y, 4);
  assert.equal(controller.receive(feed), false);
});

test('cues skipped while muted do not play after re-enabling sound', () => {
  const controller = new AnimationController(fixtureManifest());
  controller.receive({id: 'feed-1', clip: 'feed'});
  assert.deepEqual(controller.advance(210, false), []);
  assert.deepEqual(controller.advance(10, true), ['hen-feed-peck']);
  assert.deepEqual(controller.advance(70, true), []);
});

test('child geometry follows ancestor pivots and static props keep the same scene coordinates', () => {
  const manifest = fixtureManifest();
  const animation = new AnimationController(manifest);
  const rig = createRig(manifest.layers);
  const poses = animation.defaults.map(pose => ({...pose}));
  poses[2].rotation = 90;
  const layers = rig.calculate(poses);
  assert.deepEqual(transformPoint(layers[0].matrix, [12, 10]).map(Math.round), [10, 12]);
  assert.deepEqual(transformPoint(layers[3].matrix, [12, 10]).map(Math.round), [10, 12]);
  assert.deepEqual(transformPoint(layers[1].matrix, [12, 10]), [12, 10]);
});
