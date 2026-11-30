import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationController} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {Point} from '../features/pets/animation/types.ts';

const publicFiles = new URL('../../public/', import.meta.url);
const packageDir = new URL('assets/pets/petelur/v1.1/', publicFiles);
const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(new URL('manifest.json', packageDir), 'utf8')));
const indexOf = (id: string) => manifest.layers.findIndex(layer => layer.id === id);
const rig = createRig(manifest.layers, manifest.plantedFeet);
const near = (left: Point, right: Point, maxError: number) => {
  const gap = Math.hypot(left[0] - right[0], left[1] - right[1]);
  assert.ok(gap <= maxError, `Distance ${gap} between ${left} and ${right} exceeds ${maxError}`);
};

test('production package shares existing textures and the original PNG and WebP match the approved files', () => {
  const assets = new Set([manifest.staticFallback]);
  for (const layer of manifest.layers) {
    if (layer.asset) assets.add(layer.asset);
    for (const variant of Object.values(layer.variants ?? {})) assets.add(variant);
  }
  for (const asset of assets) {
    const path = asset.startsWith('/') ? new URL(asset.slice(1), publicFiles) : new URL(asset, packageDir);
    const data = readFileSync(path);
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', asset);
  }
  const originals = [
    ['png', '3bad98fd78a43a61b30e80d9ff0fcf88161db8da71ad7460c4df7b205f5f37be'],
    ['webp', 'bbc34ac62ebc66cd0a8bf0ca251ca55eaf86dd0a7df9f36380364db50dcba14f'],
  ];
  for (const [extension, checksum] of originals) {
    const file = new URL(`assets/generated/ayam-petelur.${extension}`, publicFiles);
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), checksum);
  }
});

test('every sampled care pose retains neck dimensions, a joined head, planted feet and fixed scenery', () => {
  const controller = new AnimationController(manifest);
  const neutral = rig.calculate(controller.defaults);
  const head = indexOf('head');
  const neck = indexOf('neck');
  for (const id of ['feed', 'drink']) {
    let peakTorso = 0;
    for (let time = 0; time <= manifest.clips[id].durationMs; time += 20) {
      controller.seek(id, time);
      const current = rig.calculate(controller.pose);
      peakTorso = Math.max(peakTorso, controller.pose[indexOf('torso')].rotation);
      assert.ok(Math.abs(controller.pose[neck].rotation) <= 62);
      assert.equal(controller.pose[indexOf('neck-upright')].scaleX, 1);
      assert.equal(controller.pose[indexOf('neck-upright')].scaleY, 1);
      if (controller.pose[neck].rotation > 8) assert.equal(current[indexOf('neck-mantle')].opacity, 0);
      const headPivot = manifest.layers[head].pivot;
      near(transformPoint(current[head].matrix, headPivot), transformPoint(current[neck].matrix, headPivot), 0.01);
      for (const target of ['ground-shadow', 'eggs', 'straw', 'feed-prop', 'water-prop']) {
        const node = indexOf(target);
        assert.deepEqual(current[node].matrix, neutral[node].matrix);
      }
      for (const chain of manifest.plantedFeet ?? []) {
        const [thigh, shank, foot] = [chain.thigh, chain.shank, chain.foot].map(indexOf);
        const hock = manifest.layers[shank].pivot;
        const ankle = manifest.layers[foot].pivot;
        for (const ground of [ankle, [ankle[0] + 53, ankle[1] + 31] as Point]) {
          near(transformPoint(current[foot].matrix, ground), ground, 0.01);
        }
        near(transformPoint(current[thigh].matrix, hock), transformPoint(current[shank].matrix, hock), 0.01);
        near(transformPoint(current[shank].matrix, ankle), ankle, 0.01);
      }
    }
    assert.ok(peakTorso > 24);
  }
});

test('peck and sip cues hit the prop surface, then recover to the latest persistent state', () => {
  const contacts = [
    {clip: 'feed', action: 'beri_makan', prop: 'feed-prop', cue: 'hen-feed-peck', beats: [860, 1160, 1480]},
    {clip: 'drink', action: 'beri_minum', prop: 'water-prop', cue: 'hen-drink', beats: [940]},
  ];
  const head = indexOf('head');
  for (const {clip, action, prop, cue, beats} of contacts) {
    const animation = new AnimationController(manifest);
    animation.setBase('idle');
    assert.ok(animation.receive({id: action, action}));
    const surface = manifest.layers[indexOf(prop)].pivot;
    let elapsed = 0;
    for (const time of beats) {
      assert.ok(!animation.advance(time - elapsed - 1, true).includes(cue));
      assert.deepEqual(animation.advance(1, true), [cue]);
      const pose = rig.calculate(animation.pose);
      near(transformPoint(pose[head].matrix, [613, 105]), surface, 1);
      assert.equal(pose[indexOf(prop)].opacity, 1);
      elapsed = time;
    }
    animation.setBase('needs-care');
    assert.equal(animation.clipId, clip);
    if (clip === 'drink') {
      animation.advance(1790 - elapsed, true);
      const [a, b] = rig.calculate(animation.pose)[head].matrix;
      assert.ok(Math.atan2(b, a) < -0.15, 'beak tilts up to swallow');
      elapsed = 1790;
    }
    animation.advance(manifest.clips[clip].durationMs - elapsed, true);
    assert.equal(animation.clipId, 'needs-care');
    assert.equal(rig.calculate(animation.pose)[indexOf(prop)].opacity, 0);
  }
});
