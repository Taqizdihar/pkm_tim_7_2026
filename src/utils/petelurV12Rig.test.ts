import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationController} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {Point} from '../features/pets/animation/types.ts';

const publicFiles = new URL('../../public/', import.meta.url);
const packages = new URL('assets/pets/petelur/', publicFiles);
const current = new URL('v1.2/', packages);
const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(new URL('manifest.json', current), 'utf8')));
const baseline = validatePetAnimationManifest(JSON.parse(readFileSync(new URL('v1.1/manifest.json', packages), 'utf8')));
const rig = createRig(manifest.layers, manifest.plantedFeet);
const indexOf = (id: string) => manifest.layers.findIndex(layer => layer.id === id);

function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

test('the V1.2 package preserves the approved source, neutral rig and existing clip inventory', () => {
  assert.equal(manifest.assetVersion, '1.2.0');
  assert.equal(manifest.sourceImage, baseline.sourceImage);
  const fallback = new URL(manifest.staticFallback, current);
  assert.deepEqual(readFileSync(fallback), readFileSync(new URL(baseline.staticFallback.slice(1), publicFiles)));

  const assets = new Set([manifest.staticFallback]);
  for (const layer of manifest.layers) {
    if (layer.asset) assets.add(layer.asset);
    for (const variant of Object.values(layer.variants ?? {})) assets.add(variant);
  }
  for (const asset of assets) {
    const url = asset.startsWith('/') ? new URL(asset.slice(1), publicFiles) : new URL(asset, current);
    assert.equal(readFileSync(url).toString('ascii', 8, 12), 'WEBP', asset);
  }
  assert.deepEqual(Object.keys(manifest.clips).sort(), [...Object.keys(baseline.clips), 'preening', 'wing-stretch'].sort());
  assert.deepEqual(manifest.states, baseline.states);
  assert.deepEqual(manifest.actions, baseline.actions);
  assert.deepEqual(rig.calculate(new AnimationController(manifest).defaults),
    createRig(baseline.layers, baseline.plantedFeet).calculate(new AnimationController(baseline).defaults));
});

test('the turn renders both oblique silhouettes and left profile while keeping the head attached', () => {
  const controller = new AnimationController(manifest);
  const head = indexOf('head');
  const neck = indexOf('neck');
  const eye = indexOf('eye');
  const beak = indexOf('beak-lower');
  const pivot = manifest.layers[head].pivot;
  const order: string[] = [];
  for (const frame of manifest.clips['look-around'].tracks.head) {
    if (!frame.variant) continue;
    assert.ok(controller.seek('look-around', frame.at));
    const transforms = rig.calculate(controller.pose);
    const currentHead = transforms[head];
    const [a, b, c, d] = currentHead.matrix;
    assert.equal(controller.pose[head].variant, frame.variant);
    assert.ok(a * d - b * c > 0.5, `visible head width at ${frame.at} ms`);
    assert.ok(distance(transformPoint(currentHead.matrix, pivot), transformPoint(transforms[neck].matrix, pivot)) < 8);
    if (frame.variant !== 'default') {
      assert.equal(transforms[eye].opacity, 0, 'right-facing eye must not overlay the turned head');
      assert.equal(transforms[beak].opacity, 0, 'right-facing beak must not overlay the turned head');
    }
    order.push(frame.variant);
  }
  assert.deepEqual(order.slice(0, 5), ['default', 'head-right-quarter', 'head-transition', 'head-left-quarter', 'head-left']);
  assert.ok(order.includes('head-left-closed'));
  assert.deepEqual(order.slice(-3), ['head-transition', 'head-right-quarter', 'default']);
});

test('care can interrupt a left-facing pose without ghosting the right-facing eye or beak', () => {
  const controller = new AnimationController(manifest);
  const head = indexOf('head');
  const eye = indexOf('eye');
  const beak = indexOf('beak-lower');
  controller.setBase('idle');
  controller.advance(6600, false);
  assert.equal(controller.clipId, 'look-around');
  assert.equal(controller.pose[head].variant, 'head-left');
  assert.ok(controller.receive({id: 'left-to-feed', action: 'beri_makan'}));
  const transition = Math.max(manifest.transitionMs, manifest.clips.feed.transitionMs ?? 0,
    manifest.clips['look-around'].transitionMs ?? 0);
  controller.advance(transition / 4, false);
  assert.equal(controller.pose[head].variant, 'head-left');
  assert.equal(controller.pose[eye].opacity, 0);
  assert.equal(controller.pose[beak].opacity, 0);
  controller.advance(transition * 3 / 4, false);
  assert.equal(controller.pose[head].variant, 'default');
  assert.equal(controller.pose[eye].opacity, 1);
  assert.equal(controller.pose[beak].opacity, 1);
});

test('wing flapping and stretching reveal reconstructed feathers and retain a shared shoulder pivot', () => {
  const controller = new AnimationController(manifest);
  const nearWing = indexOf('wing-near');
  const body = indexOf('body');
  const shoulder = manifest.layers[nearWing].pivot;
  const parent = rig.parentIndices[nearWing]!;
  for (const id of ['wing-flap', 'wing-stretch']) {
    const variants = new Set<string>();
    for (let time = 0; time <= manifest.clips[id].durationMs; time += 20) {
      assert.ok(controller.seek(id, time));
      const transforms = rig.calculate(controller.pose);
      const renderedVariant = controller.pose[nearWing].variant;
      if (transforms[nearWing].opacity > 0.5) variants.add(renderedVariant);
      const anchor = transformPoint(transforms[nearWing].matrix, shoulder);
      assert.ok(distance(anchor, transformPoint(transforms[parent].matrix, shoulder)) < 0.01);
      assert.equal(controller.pose[body].variant, renderedVariant === 'default' ? 'default' : 'body-wing-open');
    }
    assert.ok(variants.has('wing-partial') && variants.has('wing-extended') && variants.has('wing-settle'));
    assert.equal(variants.has('wing-downstroke'), id === 'wing-flap');
    assert.equal(controller.pose[nearWing].variant, 'default');
  }
});

test('ordinary poses retain ground contact and scratching moves one foot while the other supports the hen', () => {
  const controller = new AnimationController(manifest);
  const neutral = rig.calculate(controller.defaults);
  const contacts = (manifest.plantedFeet ?? []).map(({foot}) => ({index: indexOf(foot), pivot: manifest.layers[indexOf(foot)].pivot}));
  const scenery = ['ground-shadow', 'eggs', 'straw'].map(indexOf);
  assert.equal(contacts.length, 2);

  const stationaryClips = ['idle', 'look-around', 'wing-flap', 'wing-stretch', 'feed', 'drink'];
  for (const id of [...stationaryClips, 'idle-scratch', 'small-step']) {
    let movement = 0;
    for (let time = 0; time <= manifest.clips[id].durationMs; time += 20) {
      controller.seek(id, time);
      const transforms = rig.calculate(controller.pose);
      const stride = contacts.map(({index, pivot}) => distance(transformPoint(transforms[index].matrix, pivot), pivot));
      movement = Math.max(movement, ...stride);
      assert.ok(Math.min(...stride) < 0.01, `${id} must retain a supporting foot at ${time} ms`);
      for (const sceneryIndex of scenery) assert.deepEqual(transforms[sceneryIndex].matrix, neutral[sceneryIndex].matrix);
    }
    if (stationaryClips.includes(id)) assert.ok(movement < 0.01);
    else assert.ok(movement > 12, `${id} must visibly move a foot`);
  }
});

test('the production sequence visits all normal behaviors and needs-care uses its own subdued turn', () => {
  const controller = new AnimationController(manifest);
  controller.setBase('idle');
  const naturalBehaviors = ['look-around', 'idle-scratch', 'wing-flap', 'idle-peck', 'preening',
    'idle-feather-settle', 'small-step', 'tail-sway', 'wing-stretch'];
  for (const id of naturalBehaviors) {
    assert.equal(controller.segment?.nextClipId, id);
    assert.deepEqual(controller.advance(5000, true), []);
    assert.equal(controller.clipId, id);
    assert.equal(controller.segment?.elapsedMs, 0);
    assert.deepEqual(controller.advance(5000, true), []);
    assert.equal(controller.clipId, 'idle');
  }
  assert.equal(controller.segment?.nextClipId, 'look-around');
  controller.setBase('needs-care');
  assert.equal(controller.segment?.nextClipId, 'needs-care-look');
  controller.advance(5000, false);
  assert.equal(controller.clipId, 'needs-care-look');
});

test('rest stays grounded, continues breathing with eyes closed, and returns smoothly to idle', () => {
  const controller = new AnimationController(manifest);
  const body = indexOf('body');
  const eye = indexOf('eye');
  const rest = manifest.clips.rest;
  const bellyY = () => transformPoint(rig.calculate(controller.pose)[body].matrix, [335, 510])[1];
  controller.setBase('idle');
  controller.advance(1000, false);
  const standing = bellyY();
  controller.setBase('rest');
  controller.advance(rest.transitionMs! / 2, false);
  const settling = bellyY();
  controller.advance(rest.transitionMs! / 2, false);
  const settled = bellyY();
  assert.ok(settling > standing + 40 && settled > settling + 40);
  assert.ok(settled > 630);
  assert.equal(rest.durationMs, 5000);
  assert.equal(controller.pose[eye].variant, 'closed');
  controller.advance(680, false);
  assert.ok(Math.abs(settled - bellyY()) > 1);
  assert.equal(controller.pose[eye].variant, 'closed');
  assert.equal(controller.segment, undefined);
  controller.setBase('idle');
  controller.advance(rest.transitionMs!, false);
  assert.ok(bellyY() < standing + 8);
  assert.equal(controller.clipId, 'idle');
});

test('successful feeding and drinking retain their V1.1 beak contacts, fixed props, and cues', () => {
  const controller = new AnimationController(manifest);
  const head = indexOf('head');
  const neck = indexOf('neck');
  const upright = indexOf('neck-upright');
  const mantle = indexOf('neck-mantle');
  const pivot = manifest.layers[head].pivot;
  const neutral = rig.calculate(controller.defaults);
  for (const [id, action, prop] of [
    ['feed', 'beri_makan', 'feed-prop'], ['drink', 'beri_minum', 'water-prop'],
  ]) {
    const propIndex = indexOf(prop);
    const cues = manifest.clips[id].cues ?? [];
    assert.deepEqual(cues, baseline.clips[id].cues);
    controller.setBase('idle');
    assert.ok(controller.receive({id, action}));
    let elapsed = 0;
    for (const cue of cues) {
      assert.deepEqual(controller.advance(cue.at - elapsed - 1, true), []);
      assert.deepEqual(controller.advance(1, true), [cue.id]);
      if (cue.id === 'hen-feed-peck' || cue.id === 'hen-drink') {
        const transforms = rig.calculate(controller.pose);
        assert.ok(distance(transformPoint(transforms[head].matrix, [613, 105]), manifest.layers[propIndex].pivot) < 1);
        assert.equal(transforms[propIndex].opacity, 1);
      }
      elapsed = cue.at;
    }
    controller.setBase('needs-care');
    controller.advance(manifest.clips[id].durationMs - elapsed, true);
    assert.equal(controller.clipId, 'needs-care');
    controller.advance(500, false);
    for (let time = 0; time <= manifest.clips[id].durationMs; time += 20) {
      controller.seek(id, time);
      const transforms = rig.calculate(controller.pose);
      assert.ok(Math.abs(controller.pose[neck].rotation) <= 62);
      assert.equal(controller.pose[upright].scaleX, 1);
      assert.equal(controller.pose[upright].scaleY, 1);
      if (controller.pose[neck].rotation > 8) assert.equal(transforms[mantle].opacity, 0);
      assert.ok(distance(transformPoint(transforms[head].matrix, pivot), transformPoint(transforms[neck].matrix, pivot)) < 0.01);
      assert.deepEqual(transforms[propIndex].matrix, neutral[propIndex].matrix);
    }
    controller.reset();
  }
});
