import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationController, getPersistentClip} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {getPetAnimationPackage, leleAnimationV1, nilaAnimationV1, petelurAnimationV12} from '../features/pets/animation/registry.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {LayerPose, Point} from '../features/pets/animation/types.ts';

const assets = new URL('../../public/assets/', import.meta.url);
const directory = new URL('pets/nila/v1/', assets);
const readJson = (file: URL) => JSON.parse(readFileSync(file, 'utf8'));
const manifest = validatePetAnimationManifest(readJson(new URL('manifest.json', directory)));
const {mouthContact, tailTip}: {mouthContact: Point; tailTip: Point} =
  readJson(new URL('../../scripts/nila-v1-layers.json', import.meta.url));
const rig = createRig(manifest.layers);
const indices = new Map(manifest.layers.map(({id}, i) => [id, i]));
function index(id: string) {
  const result = indices.get(id);
  assert.notEqual(result, undefined, id);
  return result!;
}
const layer = (id: string) => manifest.layers[index(id)];
const normal = ['swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'hover-fin',
  'swim-burst', 'fin-flutter', 'glide', 'surface-approach'];
const subdued = ['needs-care-hover', 'needs-care-swim'];
const care = {beri_makan: 'feed', ganti_air: 'water-change', bersihkan_kolam: 'clean'};

test('Nila V1.0 uses its approved illustration and its own validated texture package', () => {
  const resolve = (slug: string, image: string) => getPetAnimationPackage({slug, images: {normal: image}});
  assert.equal(resolve('nila', '/assets/generated/nila.webp'), nilaAnimationV1);
  assert.equal(resolve('nila', '/assets/generated/nila.png'), undefined);
  assert.equal(resolve('nila', '/assets/generated/lele.webp'), undefined);
  assert.equal(resolve('lele', '/assets/generated/lele.webp'), leleAnimationV1);
  assert.equal(resolve('petelur', '/assets/generated/ayam-petelur.webp'), petelurAnimationV12);
  for (const slug of ['ikan-mas', 'sorgum', 'tomat']) {
    assert.equal(resolve(slug, `/assets/generated/${slug}.webp`), undefined);
  }
  assert.equal(manifest.speciesSlug, nilaAnimationV1.speciesSlug);
  assert.equal(manifest.assetVersion, nilaAnimationV1.assetVersion);
  assert.equal(manifest.staticFallback, nilaAnimationV1.sourceImages[0]);
  assert.equal(manifest.sourceImage, manifest.staticFallback);
  assert.deepEqual(manifest.group, {representatives: 1});
  assert.equal(manifest.plantedFeet, undefined);
  assert.deepEqual(manifest.actions, care);
  assert.deepEqual(Object.keys(manifest.clips).sort(),
    ['idle', 'needs-care', 'rest', 'petting', ...normal, ...subdued, ...Object.values(care)].sort());

  for (const [file, sha256] of [
    ['nila.png', '356c0130ddfb63eff5abbdb0b697d6f7b2cd0c2162269c44002d25a92daab107'],
    ['nila.webp', '66f57abfe79a60e8622e55a7f9fe91e92e8597786c803f2e7e294fbeb3d9a886'],
  ]) {
    const data = readFileSync(new URL(`generated/${file}`, assets));
    assert.equal(createHash('sha256').update(data).digest('hex'), sha256);
  }
  const textures = new Set(manifest.layers.flatMap(item =>
    [item.asset, ...Object.values(item.variants ?? {})].filter((asset): asset is string => !!asset)));
  for (const asset of textures) {
    assert.equal(readFileSync(new URL(asset, directory)).toString('ascii', 8, 12), 'WEBP', asset);
  }
});

test('the shared validator rejects unsafe assets, unordered anchors and singular orientations', () => {
  const invalidAsset = structuredClone(manifest);
  invalidAsset.layers[index('head')].asset = '../nila.webp';
  assert.throws(() => validatePetAnimationManifest(invalidAsset), /Invalid Pet animation manifest/);
  const invalidAnchors = structuredClone(manifest);
  invalidAnchors.layers[index('body')].deform!.anchors.reverse();
  assert.throws(() => validatePetAnimationManifest(invalidAnchors), /deformation anchor/);
  const invalidOrientation = structuredClone(manifest);
  invalidOrientation.clips['turn-around'].tracks['orientation-root'][0].scaleX = 0;
  assert.throws(() => validatePetAnimationManifest(invalidOrientation), /scaleX/);
});

test('five-second segments alternate in order for an entire normal and needs-care cycle', () => {
  for (const [base, variations] of [['idle', normal], ['needs-care', subdued]] as const) {
    const controller = new AnimationController(manifest);
    controller.setBase(base);
    for (const clip of variations) {
      assert.equal(controller.clipId, base);
      assert.deepEqual(controller.segment, {elapsedMs: 0, durationMs: 5000, nextClipId: clip});
      assert.deepEqual(controller.advance(4999, true), []);
      assert.equal(controller.clipId, base);
      const before = controller.pose[index('fish-motion-root')];
      assert.deepEqual(controller.advance(1, true), []);
      assert.equal(controller.clipId, clip);
      assert.deepEqual(controller.segment, {elapsedMs: 0, durationMs: 5000, nextClipId: base});
      const after = controller.pose[index('fish-motion-root')];
      assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 1);
      assert.deepEqual(controller.advance(5000, true), []);
    }
    assert.equal(controller.segment?.nextClipId, variations[0]);
  }
  const controller = new AnimationController(manifest);
  controller.setBase(getPersistentClip(manifest, 'resting'));
  assert.deepEqual(controller.advance(10_000, true), []);
  assert.equal(controller.clipId, 'rest');
  assert.equal(controller.segment, undefined);
  assert.equal(manifest.clips.rest.loop, true);
});

const body = layer('body');
const anchors = body.deform!.anchors.map(id => ({index: index(id), x: layer(id).pivot[0]}));

function bodyOffset(poses: LayerPose[], x: number) {
  const right = anchors.findIndex(anchor => anchor.x >= x);
  if (right === 0) return poses[anchors[0].index].y;
  if (right < 0) return poses[anchors.at(-1)!.index].y;
  const from = anchors[right - 1];
  const to = anchors[right];
  return poses[from.index].y + (poses[to.index].y - poses[from.index].y) * (x - from.x) / (to.x - from.x);
}

function close(actual: Point, expected: Point, tolerance: number, label: string) {
  assert.ok(Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) <= tolerance,
    `${label}: [${actual}] differs from [${expected}]`);
}

test('anterior movement stays restrained while fins, tail and mouth remain attached in the habitat', () => {
  const controller = new AnimationController(manifest);
  const {width, height} = manifest.canvas;
  const moving = ['pectoral-near', 'pelvic-near', 'tail-fin'];
  const face = ['gill-cover', 'jaw-lower', 'mouth-interior'];
  const assertInCanvas = ([x, y]: Point, label: string) => {
    assert.ok(x >= 0 && x <= width && y >= 0 && y <= height, `${label}: [${x}, ${y}]`);
  };
  assert.ok(anchors.length >= 4);
  assert.ok(Math.abs(manifest.clips.idle.waves!['spine-front']?.amplitude ?? 0) <
    Math.abs(manifest.clips.idle.waves!['spine-peduncle'].amplitude));

  for (const [clip, {durationMs}] of Object.entries(manifest.clips)) {
    const times = [...Array.from({length: Math.ceil(durationMs / 40)}, (_, i) => i * 40), durationMs];
    for (const time of times) {
      controller.seek(clip, time);
      const transforms = rig.calculate(controller.pose);
      for (const id of moving) {
        const [x, y] = layer(id).pivot;
        close(transformPoint(transforms[index(id)].matrix, [x, y]),
          transformPoint(transforms[index('body')].matrix, [x, y + bodyOffset(controller.pose, x)]), .5, id);
      }
      for (const id of face) {
        const {parent, pivot} = layer(id);
        close(transformPoint(transforms[index(id)].matrix, pivot),
          transformPoint(transforms[index(parent!)].matrix, pivot), 4, id);
      }
      for (const [i, item] of manifest.layers.entries()) {
        const transform = transforms[i];
        assert.ok(transform.matrix.every(Number.isFinite));
        assert.ok(controller.pose[i].scaleX > 0 && controller.pose[i].scaleY > 0);
        if (!item.bounds || transform.opacity < .05) continue;
        const [x, y, w, h] = item.bounds;
        const cuts = item.deform ? anchors.map(anchor => anchor.x).filter(px => px > x && px < x + w) : [];
        for (const px of [x, ...cuts, x + w]) {
          const offset = item.deform ? bodyOffset(controller.pose, px) : 0;
          for (const py of [y, y + h]) {
            assertInCanvas(transformPoint(transform.matrix, [px, py + offset]), `${clip}/${time}ms/${item.id}`);
          }
        }
      }
      assertInCanvas(transformPoint(transforms[index('tail-fin')].matrix, tailTip), `${clip} tail tip`);
    }
  }
});

test('turning mirrors at shallow positive scale and confirmed care can safely interrupt it', () => {
  const controller = new AnimationController(manifest);
  const orientation = index('orientation-root');
  const root = index('fish-motion-root');
  const flips = manifest.clips['turn-around'].tracks['orientation-root'].filter(frame => frame.flipX !== undefined);
  const facing = (at: number) => {
    controller.seek('turn-around', at);
    const [a, b, c, d] = rig.calculate(controller.pose)[orientation].matrix;
    return {reversed: a * d - b * c < 0, scale: controller.pose[orientation].scaleX};
  };
  const turn = flips.find(frame => frame.flipX)!;
  assert.equal(facing(0).reversed, false);
  assert.equal(facing(turn.at - 1).reversed, false);
  assert.equal(facing(turn.at).reversed, true);
  assert.ok(facing(turn.at).scale < .72);
  assert.equal(facing(5000).reversed, false);
  const current = facing(turn.at + 50);
  assert.equal(current.reversed, true);
  const {x, y} = controller.pose[root];
  assert.equal(controller.receive({id: 'change', action: 'ganti_air'}), true);
  controller.advance(16, true);
  assert.ok(Math.hypot(controller.pose[root].x - x, controller.pose[root].y - y) < 5);
  for (let elapsed = 16; elapsed < manifest.transitionMs + 40; elapsed += 10) {
    controller.advance(10, true);
    assert.ok(controller.pose[orientation].scaleX > .35);
  }
  controller.setBase('needs-care');
  controller.advance(manifest.clips['water-change'].durationMs, true);
  assert.equal(controller.clipId, 'needs-care');
  assert.equal(controller.receive({id: 'change', action: 'ganti_air'}), false);
  assert.equal(controller.receive({id: 'poultry-action', action: 'beri_minum'}), false);
});

test('stationary feed pellets vanish at the measured mouth contact and only then play the bite cue', () => {
  const controller = new AnimationController(manifest);
  const bites = manifest.clips.feed.cues!.filter(cue => cue.id === 'lele-feed-bite');
  const pellets = manifest.layers.filter(item => item.id.startsWith('feed-pellet-'));
  assert.ok(bites.length > 0);
  assert.equal(pellets.length, bites.length);
  for (const [i, cue] of bites.entries()) {
    const pellet = pellets[i];
    const pelletIndex = index(pellet.id);
    const contact = new AnimationController(manifest);
    contact.setBase('idle');
    assert.equal(contact.receive({id: 'meal', action: 'beri_makan'}), true);
    assert.equal(contact.advance(cue.at - 1, true).filter(id => id === cue.id).length, i);
    assert.ok(contact.pose[pelletIndex].opacity > .85);
    const before = rig.calculate(contact.pose)[pelletIndex];
    assert.deepEqual(contact.advance(1, true), [cue.id]);
    const after = rig.calculate(contact.pose);
    assert.equal(after[pelletIndex].opacity, 0);
    close(transformPoint(after[pelletIndex].matrix, pellet.pivot),
      transformPoint(after[index('head')].matrix, mouthContact), .02, pellet.id);
    assert.deepEqual(after[pelletIndex].matrix, before.matrix);
  }
  for (const [action, clip, cue, effect] of [
    ['ganti_air', 'water-change', 'lele-water-flow', 'water-flow'],
    ['bersihkan_kolam', 'clean', 'lele-clean', 'cleanup'],
  ] as const) {
    assert.equal(controller.receive({id: action, action}), true);
    assert.equal(controller.clipId, clip);
    const at = manifest.clips[clip].cues!.find(sound => sound.id === cue)!.at;
    assert.ok(controller.advance(at, true).includes(cue));
    let peakOpacity = 0;
    const samples = new AnimationController(manifest);
    for (let time = 0; time < manifest.clips[clip].durationMs; time += 50) {
      samples.seek(clip, time);
      peakOpacity = Math.max(peakOpacity, rig.calculate(samples.pose)[index(effect)].opacity);
    }
    assert.ok(peakOpacity > .35, effect);
    controller.advance(manifest.clips[clip].durationMs - at, true);
    assert.equal(controller.clipId, 'idle');
  }
});
