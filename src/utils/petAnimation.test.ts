import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationController, getPersistentClip} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {getPetAnimationPackage, loadPetAnimationPackage, petelurAnimationV1} from '../features/pets/animation/registry.ts';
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
  assert.equal(getPetAnimationPackage({slug: 'petelur', images})?.manifestUrl, '/assets/pets/petelur/v1.1/manifest.json');
  assert.equal(getPetAnimationPackage({slug: 'other-chicken', images}), undefined);
  assert.equal(getPetAnimationPackage({slug: 'petelur', images: {normal: '/api/v1/media/replacement.webp'}}), undefined);
  assert.equal(getPetAnimationPackage({slug: 'petelur', images: {normal: images.normal + '?new=1'}}), undefined);
});

test('texture preflight rejects incomplete packages and evicts rejected loads', async t => {
  const source = fixtureManifest();
  const entry = {...petelurAnimationV1};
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

test('production package rejects a V1 manifest served at the V1.1 address', async t => {
  const source = fixtureManifest();
  const entry = {...getPetAnimationPackage({slug: source.speciesSlug, images: {normal: source.sourceImage}})!};
  t.mock.method(globalThis, 'fetch', async () => Response.json(source));
  await assert.rejects(loadPetAnimationPackage(entry), /incompatible/);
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

function ambientManifest() {
  const manifest = fixtureManifest();
  manifest.clips.stretch = {
    durationMs: 360, tracks: {neck: [{at: 180, rotation: 30}, {at: 360, rotation: 0}]},
    cues: [{at: 180, id: 'hen-wing-flutter'}],
  };
  manifest.ambient = {
    idle: {
      intervalMs: {min: 1150, max: 1150},
      variations: [{clip: 'stretch', weight: 5, cooldownMs: 5000}, {clip: 'blink', weight: 1}],
    },
  };
  return manifest;
}

test('ambient profiles validate bounds, persistent profiles and eligible clips', () => {
  assert.doesNotThrow(() => validatePetAnimationManifest(ambientManifest()));
  const manifest = ambientManifest();
  manifest.ambient!.idle.intervalMs.max = 1000;
  assert.throws(() => validatePetAnimationManifest(manifest), /ambient interval/);
  manifest.ambient!.idle.intervalMs.max = 1150;
  manifest.ambient!.idle.variations[0].clip = 'feed';
  assert.throws(() => validatePetAnimationManifest(manifest), /ambient temporary clip/);
  manifest.ambient!.idle.variations[0].clip = 'blink';
  assert.throws(() => validatePetAnimationManifest(manifest), /ambient variation clip/);
  manifest.ambient!.idle.variations[0].clip = 'stretch';
  manifest.ambient!.idle.variations[0].weight = Infinity;
  assert.throws(() => validatePetAnimationManifest(manifest), /ambient variation weight or cooldown/);
});

test('visible-time ambient playback is silent, cools down and continues the base loop phase', () => {
  const controller = new AnimationController(ambientManifest(), () => 0);
  controller.setBase('idle');
  controller.advance(1149, true);
  assert.equal(controller.clipId, 'idle');
  controller.advance(1, true);
  assert.equal(controller.clipId, 'stretch');
  assert.deepEqual(controller.advance(180, true), []);
  assert.deepEqual(controller.advance(180, true), []);
  assert.equal(controller.clipId, 'idle');
  assert.equal(controller.elapsedMs, 150);
  controller.advance(1150, true);
  assert.equal(controller.clipId, 'blink');
  controller.advance(220, true);
  controller.advance(1150, true);
  assert.equal(controller.clipId, 'idle');
  controller.advance(2120, true);
  assert.equal(controller.clipId, 'stretch');
  controller.setAmbientEnabled(false);
  assert.equal(controller.clipId, 'idle');
  controller.advance(20000, true);
  assert.equal(controller.clipId, 'idle');
});

test('petting and confirmed care preempt ambient motion and return to the latest persistent state', () => {
  const controller = new AnimationController(ambientManifest(), () => 0);
  controller.setBase('idle');
  controller.advance(1150, false);
  assert.equal(controller.clipId, 'stretch');
  assert.equal(controller.receive({id: 'petting', clip: 'blink', priority: 1}), true);
  assert.equal(controller.receive({id: 'care', action: 'beri_makan'}), true);
  assert.equal(controller.receive({id: 'petting-2', clip: 'blink', priority: 1}), false);
  controller.setBase('needs-care');
  assert.equal(controller.clipId, 'feed');
  assert.deepEqual(controller.advance(500, true), ['hen-feed-peck', 'hen-feed-peck']);
  assert.equal(controller.clipId, 'needs-care');
  controller.advance(20000, true);
  assert.equal(controller.clipId, 'needs-care');
});

test('timeline inspection holds a pose and resumes without replaying cues at or before the scrub time', () => {
  const controller = new AnimationController(fixtureManifest());
  assert.equal(controller.seek('feed', 100), true);
  assert.equal(controller.ticking, false);
  assert.equal(controller.seek('unavailable', 0), false);
  assert.deepEqual(controller.advance(20, true), []);
  assert.equal(controller.elapsedMs, 100);
  controller.setBase('needs-care');
  assert.equal(controller.clipId, 'feed');
  controller.resumeFromSeek();
  assert.equal(controller.ticking, true);
  assert.deepEqual(controller.advance(119, true), []);
  assert.deepEqual(controller.advance(1, true), ['hen-feed-peck']);
  assert.deepEqual(controller.advance(280, true), []);
  assert.equal(controller.clipId, 'needs-care');
});

test('the production resting loop lowers the belly, folds the legs and blends back to standing', () => {
  const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(
    new URL('../../public/assets/pets/petelur/v1.1/manifest.json', import.meta.url), 'utf8',
  )));
  const controller = new AnimationController(manifest);
  const rig = createRig(manifest.layers, manifest.plantedFeet);
  const position = (id: string, point?: [number, number]) => {
    const index = manifest.layers.findIndex(layer => layer.id === id);
    return transformPoint(rig.calculate(controller.pose)[index].matrix, point ?? manifest.layers[index].pivot);
  };
  const belly = () => position('body', [335, 510])[1];
  controller.setAmbientEnabled(false);
  controller.setBase('idle');
  controller.advance(700, false);
  const standing = belly();
  const planted = position('foot-near')[1];
  const eggPosition = position('eggs');

  controller.setBase('rest');
  const transition = manifest.clips.rest.transitionMs!;
  controller.advance(transition / 2, false);
  const halfway = belly();
  controller.advance(transition / 2, false);
  const resting = belly();
  assert.ok(halfway > standing + 40 && halfway < resting - 40);
  assert.ok(resting > 630);
  assert.ok(Math.abs(position('foot-near')[1] - planted) < 2);
  assert.deepEqual(position('eggs'), eggPosition);
  controller.advance(2500, false);
  assert.ok(Math.abs(belly() - resting) > 1);
  assert.equal(controller.ticking, true);

  controller.setBase('idle');
  controller.advance(transition, false);
  assert.ok(belly() < standing + 6);
  assert.equal(controller.clipId, 'idle');
});
