import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationController, getPersistentClip} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {getPetAnimationPackage, leleAnimationV1, petelurAnimationV12} from '../features/pets/animation/registry.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {LayerPose, PetAnimationLayer, Point} from '../features/pets/animation/types.ts';

const files = new URL('../../public/', import.meta.url);
const packageDirectory = new URL('assets/pets/lele/v1/', files);
const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(new URL('manifest.json', packageDirectory), 'utf8')));
const rig = createRig(manifest.layers);
const index = (id: string) => manifest.layers.findIndex(layer => layer.id === id);
const normal = ['swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'barbel-sense', 'swim-burst',
  'fin-flutter', 'explore-bottom', 'surface-gulp'];
const subdued = ['needs-care-hover', 'needs-care-swim'];
const mouth: Point = [59, 98];

test('Lele resolves only against the approved source while the hen and other fish retain their own resolution', () => {
  const images = {normal: '/assets/generated/lele.webp'};
  assert.equal(getPetAnimationPackage({slug: 'lele', images}), leleAnimationV1);
  assert.equal(getPetAnimationPackage({slug: 'lele', images: {normal: '/assets/generated/lele.png'}}), undefined);
  for (const slug of ['nila', 'ikan-mas', 'tomat']) assert.equal(getPetAnimationPackage({slug, images}), undefined);
  assert.equal(getPetAnimationPackage({slug: 'petelur', images: {normal: '/assets/generated/ayam-petelur.webp'}}), petelurAnimationV12);
  const originals = [
    ['lele.png', 'c16fbb2b25372aac5574e31bf758c6ddddfc616117a589a6874a6b2a67a4cefe'],
    ['lele.webp', '635fc29819bcfd66965656963e55c2bcf4410b74ee2a7290cbeccfc0794049f2'],
  ];
  for (const [name, checksum] of originals) {
    const source = readFileSync(new URL(`assets/generated/${name}`, files));
    assert.equal(createHash('sha256').update(source).digest('hex'), checksum);
  }
  assert.equal(manifest.staticFallback, manifest.sourceImage);
  const assets = new Set(manifest.layers.flatMap(layer => [layer.asset, ...Object.values(layer.variants ?? {})]).filter(Boolean));
  for (const asset of assets) assert.equal(readFileSync(new URL(asset!, packageDirectory)).toString('ascii', 8, 12), 'WEBP');
});

test('aquatic validation rejects arbitrary orientation, cyclic texture bindings, and unsafe wave values', () => {
  let invalid = structuredClone(manifest);
  invalid.clips['turn-around'].tracks['orientation-root'][0].scaleX = 0;
  assert.throws(() => validatePetAnimationManifest(invalid), /scaleX/);
  invalid = structuredClone(manifest);
  invalid.layers[index('body')].deform!.anchors[0] = 'body';
  assert.throws(() => validatePetAnimationManifest(invalid), /deformation anchor/);
  invalid = structuredClone(manifest);
  invalid.layers[index('body')].deform!.anchors.reverse();
  assert.throws(() => validatePetAnimationManifest(invalid), /deformation anchor/);
  invalid = structuredClone(manifest);
  invalid.clips.idle.waves!['spine-anterior'].cycles = Number.POSITIVE_INFINITY;
  assert.throws(() => validatePetAnimationManifest(invalid), /clip wave/);
});

test('normal and needs-care schedules cover every five-second segment without cues or seam jumps', () => {
  const controller = new AnimationController(manifest);
  const root = index('fish-motion-root');
  for (const [base, variations] of [['idle', normal], ['needs-care', subdued]] as const) {
    controller.reset();
    controller.setBase(base);
    for (const variation of variations) {
      assert.equal(controller.clipId, base);
      assert.equal(controller.segment?.durationMs, 5000);
      assert.equal(controller.segment?.nextClipId, variation);
      assert.deepEqual(controller.advance(4999, true), []);
      const before = controller.pose[root];
      assert.deepEqual(controller.advance(1, true), []);
      assert.equal(controller.clipId, variation);
      assert.ok(Math.hypot(controller.pose[root].x - before.x, controller.pose[root].y - before.y) < .1);
      assert.deepEqual(controller.advance(5000, true), []);
    }
    assert.equal(controller.segment?.nextClipId, variations[0]);
  }
  assert.equal(getPersistentClip(manifest, 'resting'), 'rest');
  assert.equal(manifest.clips.rest.loop, true);
});

function displacement(layer: PetAnimationLayer, pose: LayerPose[], x: number) {
  const anchors = layer.deform!.anchors.map(id => ({x: manifest.layers[index(id)].pivot[0], y: pose[index(id)].y}));
  const right = anchors.findIndex(anchor => anchor.x >= x);
  if (right < 0) return anchors.at(-1)!.y;
  if (right === 0) return anchors[0].y;
  const left = anchors[right - 1];
  return left.y + (anchors[right].y - left.y) * (x - left.x) / (anchors[right].x - left.x);
}

test('body wave reaches fins and barbels stay attached while all poses remain in the habitat', () => {
  const controller = new AnimationController(manifest);
  const body = manifest.layers[index('body')];
  const source = (id: string) => manifest.layers[index(id)].pivot;
  let maxTravel = 0;
  for (const [clip, data] of Object.entries(manifest.clips)) {
    for (let time = 0; time <= data.durationMs; time += 25) {
      controller.seek(clip, time);
      const transforms = rig.calculate(controller.pose);
      const matrix = (id: string) => transforms[index(id)].matrix;
      for (const child of ['pectoral-near', 'pelvic-near', 'tail-fin']) {
        const [x, y] = source(child);
        const expected = transformPoint(matrix('body'), [x, y + displacement(body, controller.pose, x)]);
        assert.deepEqual(transformPoint(matrix(child), [x, y]).map(v => Number(v.toFixed(7))), expected.map(v => Number(v.toFixed(7))));
      }
      for (const child of ['barbel-upper', 'barbel-upper-tip', 'barbel-lower', 'barbel-lower-tip', 'barbels-chin', 'jaw-lower', 'gill-cover']) {
        const pivot = source(child);
        const actual = transformPoint(matrix(child), pivot);
        const attached = transformPoint(matrix(manifest.layers[index(child)].parent!), pivot);
        assert.ok(Math.hypot(actual[0] - attached[0], actual[1] - attached[1]) < 1e-6, child);
      }
      for (const [i, layer] of manifest.layers.entries()) {
        if (!layer.bounds || transforms[i].opacity < .05) continue;
        const [x, y, width, height] = layer.bounds;
        const cuts = [x, x + width, ...(layer.deform?.anchors.map(id => source(id)[0]).filter(px => px > x && px < x + width) ?? [])];
        for (const px of cuts) for (const py of [y, y + height]) {
          const offset = layer.deform ? displacement(layer, controller.pose, px) : 0;
          const [worldX, worldY] = transformPoint(transforms[i].matrix, [px, py + offset]);
          assert.ok(worldX >= 0 && worldX <= manifest.canvas.width && worldY >= 0 && worldY <= manifest.canvas.height,
            `${clip} ${time}ms clips ${layer.id} at [${worldX}, ${worldY}]`);
        }
      }
      if (clip === 'idle') maxTravel = Math.max(maxTravel, Math.abs(controller.pose[index('fish-motion-root')].x - 118));
    }
  }
  assert.ok(maxTravel >= 55);
});

test('turn-around faces both directions and an interrupted turn never flattens the fish', () => {
  const controller = new AnimationController(manifest);
  const orientation = index('orientation-root');
  const root = index('fish-motion-root');
  for (const [ms, facing] of [[1000, false], [1350, true], [2500, true], [4500, false]] as const) {
    controller.seek('turn-around', ms);
    const [a, b, c, d] = rig.calculate(controller.pose)[orientation].matrix;
    assert.equal(a * d - b * c < 0, facing);
    assert.ok(controller.pose[orientation].scaleX >= .43);
  }
  controller.seek('turn-around', 2550);
  const current = controller.pose[root];
  assert.equal(controller.receive({id: 'care1', action: 'ganti_air'}), true);
  controller.advance(16, true);
  assert.ok(Math.hypot(controller.pose[root].x - current.x, controller.pose[root].y - current.y) < 2);
  for (let step = 0; step < manifest.transitionMs; step += 10) {
    controller.advance(10, true);
    assert.ok(controller.pose[orientation].scaleX >= .43);
  }
  assert.equal(controller.pose[orientation].flipX, false);
});

test('confirmed aquatic actions are distinct, and each pellet remains still until mouth contact', () => {
  const controller = new AnimationController(manifest);
  controller.setBase('needs-care');
  assert.equal(controller.receive({id: 'feed1', action: 'beri_makan'}), true);
  assert.equal(controller.receive({id: 'feed1', action: 'beri_makan'}), false);
  assert.equal(controller.receive({id: 'wrong', action: 'beri_minum'}), false);
  const first = index('feed-pellet-a');
  const second = index('feed-pellet-b');
  controller.advance(1289, true);
  assert.ok(controller.pose[first].opacity > .9);
  const fixedProp = rig.calculate(controller.pose)[first].matrix;
  assert.deepEqual(controller.advance(1, true), ['lele-feed-bite']);
  assert.equal(controller.pose[first].opacity, 0);
  for (const [pellet, playbackTime] of [[first, 1290], [second, 2230]]) {
    controller.seek('feed', playbackTime);
    const transforms = rig.calculate(controller.pose);
    const contact = transformPoint(transforms[index('head')].matrix, mouth);
    const placement = transformPoint(transforms[pellet].matrix, manifest.layers[pellet].pivot);
    assert.deepEqual(contact, placement);
    assert.deepEqual(transforms[pellet].matrix, fixedProp);
    assert.equal(controller.pose[pellet].opacity, 0);
  }
  for (const [action, clip, cue, effect] of [
    ['ganti_air', 'water-change', 'lele-water-flow', 'water-flow'],
    ['bersihkan_kolam', 'clean', 'lele-clean', 'cleanup'],
  ] as const) {
    assert.equal(controller.receive({id: action, action}), true);
    assert.equal(controller.clipId, clip);
    assert.ok(controller.advance(1400, true).includes(cue));
    assert.ok(controller.pose[index(effect)].opacity > .35);
    controller.advance(manifest.clips[clip].durationMs - 1400, true);
    assert.equal(controller.clipId, 'needs-care');
  }
});
