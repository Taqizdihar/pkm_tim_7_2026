import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationController, getPersistentClip} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {
  getPetAnimationPackage, leleAnimationV1, masAnimationV1, nilaAnimationV1, petAnimationAssetUrl, petelurAnimationV12,
} from '../features/pets/animation/registry.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {LayerPose, Point} from '../features/pets/animation/types.ts';

const root = new URL('../../', import.meta.url);
const publicAssets = new URL('public/', root);
const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const manifest = validatePetAnimationManifest(readJson('public/assets/pets/mas/v1/manifest.json'));
const geometry: {mouthContact: Point; tailTip: Point; tailLobes: {upper: Point; lower: Point}; pivots: Record<string, Point>} =
  readJson('scripts/mas-v1-layers.json');
const source = '/assets/generated/ikan-mas.webp';
const normal = ['swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'barbel-sense', 'swim-burst', 'tail-sweep', 'glide', 'bottom-forage'];
const subdued = ['needs-care-hover', 'needs-care-swim'];
const actions = {beri_makan: 'feed', ganti_air: 'water-change', bersihkan_kolam: 'clean'};
const indices = new Map(manifest.layers.map(({id}, i) => [id, i]));
function index(id: string) {
  const found = indices.get(id);
  assert.notEqual(found, undefined, `missing layer ${id}`);
  return found!;
}
const layer = (id: string) => manifest.layers[index(id)];
const rig = createRig(manifest.layers);
const body = layer('body');
const anchors = body.deform!.anchors.map(id => ({id, i: index(id), x: layer(id).pivot[0]}));
const rootIndex = index('fish-motion-root');
const tailIndex = index('tail-fin');

test('the canonical mas slug resolves V1.0 only with the exact catalog illustration', () => {
  const resolve = (slug: string, normal: string) => getPetAnimationPackage({slug, images: {normal}});
  assert.equal(resolve('mas', source), masAnimationV1);
  for (const slug of ['ikan-mas', 'ikanmas', 'carp', 'goldfish', 'sorgum']) {
    assert.equal(resolve(slug, source), undefined);
  }
  assert.equal(resolve('mas', '/assets/generated/nila.webp'), undefined);
  assert.equal(resolve('mas', source.replace('.webp', '.png')), undefined);
  assert.equal(resolve('petelur', '/assets/generated/ayam-petelur.webp'), petelurAnimationV12);
  assert.equal(resolve('lele', '/assets/generated/lele.webp'), leleAnimationV1);
  assert.equal(resolve('nila', '/assets/generated/nila.webp'), nilaAnimationV1);
  assert.equal(manifest.speciesSlug, 'mas');
  assert.equal(manifest.assetVersion, '1.0.0');
  assert.equal(manifest.sourceImage, source);
  assert.equal(manifest.staticFallback, source);
  assert.deepEqual(manifest.states, {normal: 'idle', needsCare: 'needs-care', resting: 'rest'});
  assert.deepEqual(manifest.group, {representatives: 1});
  assert.deepEqual(manifest.actions, actions);
  assert.deepEqual(Object.keys(manifest.clips).sort(),
    ['idle', 'needs-care', 'rest', 'petting', ...normal, ...subdued, ...Object.values(actions)].sort());

  const originals = {
    'ikan-mas.png': 'd711a4869d656e3aca16a0bb1d4d74a913d465dc1300cb5e18a27ad3ef065a22',
    'ikan-mas.webp': 'c81c3eb36710c04b233a1127a6132c851a26884f32a85b8fb82b8fee2dcfe243',
  };
  for (const [file, checksum] of Object.entries(originals)) {
    const data = readFileSync(new URL(`assets/generated/${file}`, publicAssets));
    assert.equal(createHash('sha256').update(data).digest('hex'), checksum, file);
  }
  const textures = new Set(['preview.webp', ...manifest.layers.flatMap(item =>
    [item.asset, ...Object.values(item.variants ?? {})].filter((asset): asset is string => !!asset))]);
  for (const texture of textures) {
    const path = petAnimationAssetUrl(masAnimationV1, texture);
    const data = readFileSync(new URL(path.slice(1), publicAssets));
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', path);
  }
});

test('the existing manifest validator rejects unsafe sources, unordered anchors and invalid reflection', () => {
  const changed = structuredClone(manifest);
  changed.layers[index('head')].asset = '../ikan-mas.webp';
  assert.throws(() => validatePetAnimationManifest(changed), /Invalid Pet animation manifest/);
  const reversed = structuredClone(manifest);
  reversed.layers[index('body')].deform!.anchors.reverse();
  assert.throws(() => validatePetAnimationManifest(reversed), /deformation anchor/);
  const collapsed = structuredClone(manifest);
  collapsed.clips['turn-around'].tracks['orientation-root'][0].scaleX = 0;
  assert.throws(() => validatePetAnimationManifest(collapsed), /scaleX/);
  const invalidParent = structuredClone(manifest);
  invalidParent.layers[index('barbel-near')].parent = 'barbel-near';
  assert.throws(() => validatePetAnimationManifest(invalidParent), /Invalid Pet animation manifest/);
});

function bodyOffset(poses: LayerPose[], x: number) {
  const next = anchors.findIndex(anchor => anchor.x >= x);
  if (next === 0) return poses[anchors[0].i].y;
  if (next < 0) return poses[anchors.at(-1)!.i].y;
  const {i: from, x: start} = anchors[next - 1];
  const {i: to, x: end} = anchors[next];
  return poses[from].y + (poses[to].y - poses[from].y) * (x - start) / (end - start);
}

function close(actual: Point, wanted: Point, tolerance: number, label: string) {
  assert.ok(Math.hypot(actual[0] - wanted[0], actual[1] - wanted[1]) <= tolerance,
    `${label}: [${actual}] differs from [${wanted}]`);
}

function inCanvas([x, y]: Point, label: string) {
  const {width, height} = manifest.canvas;
  assert.ok(x >= 0 && x <= width && y >= 0 && y <= height, `${label}: [${x}, ${y}] outside ${width}×${height}`);
}

function assertVisibleBounds(poses: LayerPose[], transforms: ReturnType<typeof rig.calculate>, sample: string) {
  for (const [i, item] of manifest.layers.entries()) {
    const {matrix, opacity} = transforms[i];
    assert.ok(matrix.every(Number.isFinite), `${sample} ${item.id} matrix`);
    assert.ok(poses[i].scaleX > 0 && poses[i].scaleY > 0, `${sample} ${item.id} scale`);
    if (!item.bounds || opacity < .05) continue;
    const [x, y, width, height] = item.bounds;
    const cuts = item.deform ? anchors.map(anchor => anchor.x).filter(cut => cut > x && cut < x + width) : [];
    for (const px of [x, ...cuts, x + width]) {
      const offset = item.deform ? bodyOffset(poses, px) : 0;
      for (const py of [y, y + height]) {
        inCanvas(transformPoint(matrix, [px, py + offset]), `${sample} ${item.id}`);
      }
    }
  }
}

test('both forked tail tips, fins and short barbels stay attached and bounded throughout every clip', () => {
  assert.deepEqual(geometry.tailTip, geometry.tailLobes.upper);
  assert.ok(geometry.tailLobes.upper[1] < layer('tail-fin').pivot[1]);
  assert.ok(geometry.tailLobes.lower[1] > layer('tail-fin').pivot[1]);
  assert.ok(anchors.every(({id}, i) => !layer(id).asset && layer(id).parent === body.parent &&
    (i === 0 || anchors[i - 1].x < anchors[i].x)));
  assert.equal(layer('barbel-near').parent, 'head');
  assert.equal(layer('barbel-far').parent, 'jaw-lower');
  for (const id of ['head', 'jaw-lower', 'gill-cover', 'barbel-near', 'barbel-far', 'tail-fin', 'pectoral-near', 'pelvic-near']) {
    assert.deepEqual(layer(id).pivot, geometry.pivots[id], id);
  }
  const mouth = layer('mouth-interior');
  assert.ok(Object.keys(mouth.variants ?? {}).length >= 2);
  for (const [clip, config] of Object.entries(manifest.clips)) {
    const controller = new AnimationController(manifest);
    const {durationMs, tracks} = config;
    const times = new Set([durationMs,
      ...Array.from({length: Math.ceil(durationMs / 32)}, (_, i) => i * 32),
      ...Object.values(tracks).flatMap(frames => frames.map(frame => frame.at)),
    ]);
    for (const time of times) {
      controller.seek(clip, time);
      const {pose} = controller;
      const transforms = rig.calculate(pose);
      const point = (id: string, pivot: Point) => transformPoint(transforms[index(id)].matrix, pivot);
      for (const id of ['pectoral-near', 'pelvic-near', 'tail-fin']) {
        const [x, y] = layer(id).pivot;
        close(point(id, [x, y]), point('body', [x, y + bodyOffset(pose, x)]), .5, `${clip}/${time} ${id}`);
      }
      for (const id of ['barbel-near', 'barbel-far']) {
        const {parent, pivot} = layer(id);
        close(point(id, pivot), point(parent!, pivot), .5, `${clip}/${time} ${id}`);
      }
      for (const [tip, position] of Object.entries(geometry.tailLobes)) {
        inCanvas(point('tail-fin', position), `${clip}/${time} ${tip} tail tip`);
      }
      assertVisibleBounds(pose, transforms, `${clip}/${time}ms`);
    }
  }
});

test('both automatic sequences alternate in five seconds and remain bounded through transitions', () => {
  for (const [base, variations] of [['idle', normal], ['needs-care', subdued]] as const) {
    const controller = new AnimationController(manifest);
    controller.setBase(base);
    for (const variation of variations) {
      for (const [active, next] of [[base, variation], [variation, base]]) {
        assert.equal(controller.clipId, active);
        assert.deepEqual(controller.segment, {elapsedMs: 0, durationMs: 5000, nextClipId: next});
        for (const step of [23, 113, 251, 4612]) {
          assert.deepEqual(controller.advance(step, true), []);
          assertVisibleBounds(controller.pose, rig.calculate(controller.pose), `${active}/transition`);
        }
        const before = controller.pose[rootIndex];
        assert.equal(controller.clipId, active);
        assert.deepEqual(controller.advance(1, true), []);
        assert.equal(controller.clipId, next);
        const after = controller.pose[rootIndex];
        assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 1);
      }
    }
    assert.equal(controller.segment?.nextClipId, variations[0]);
  }
  const controller = new AnimationController(manifest);
  controller.setBase(getPersistentClip(manifest, 'resting'));
  assert.deepEqual(controller.advance(10_000, true), []);
  assert.equal(controller.clipId, 'rest');
  assert.equal(controller.segment, undefined);
  assert.equal(manifest.clips.rest.loop, true);
  assert.ok(manifest.clips.idle.waves!['spine-peduncle'].amplitude > manifest.clips['needs-care'].waves!['spine-peduncle'].amplitude);
});

test('foraging explores below the cruising path with mouth and barbel motion while keeping care props hidden', () => {
  const controller = new AnimationController(manifest);
  const ranges = (clip: string) => {
    const samples = [];
    for (let time = 0; time < 5000; time += 40) {
      controller.seek(clip, time);
      const {pose} = controller;
      const transforms = rig.calculate(pose);
      const mouth = transformPoint(transforms[index('head')].matrix, geometry.mouthContact);
      samples.push({mouthY: mouth[1], barbel: pose[index('barbel-near')].rotation,
        variant: pose[index('mouth-interior')].variant, tail: pose[tailIndex].rotation});
      for (const [i, item] of manifest.layers.entries()) {
        if (item.id.startsWith('feed-pellet-')) assert.equal(pose[i].opacity, 0);
      }
    }
    return samples;
  };
  const idle = ranges('idle');
  const forage = ranges('bottom-forage');
  const sweep = ranges('tail-sweep');
  const glide = ranges('glide');
  assert.ok(Math.max(...forage.map(value => value.mouthY)) > Math.max(...idle.map(value => value.mouthY)) + 12);
  assert.ok(new Set(forage.map(value => value.variant)).size > 1);
  assert.ok(Math.max(...forage.map(value => value.barbel)) - Math.min(...forage.map(value => value.barbel)) > 1);
  assert.ok(Math.max(...sweep.map(value => Math.abs(value.tail))) > Math.max(...idle.map(value => Math.abs(value.tail))));
  const energy = (samples: typeof idle) => samples.reduce((sum, sample, i) =>
    sum + Math.abs(sample.tail - (samples[i - 1]?.tail ?? sample.tail)), 0);
  assert.ok(energy(glide) < energy(sweep));
  for (const clip of ['bottom-forage', 'barbel-sense', 'tail-sweep']) assert.equal(manifest.clips[clip].cues?.length ?? 0, 0);
});

test('turning briefly foreshortens the fish and care restores the latest authoritative state', () => {
  const controller = new AnimationController(manifest);
  const orientation = index('orientation-root');
  const firstFlip = manifest.clips['turn-around'].tracks['orientation-root'].find(frame => frame.flipX)!;
  assert.ok(firstFlip);
  function facing(at: number) {
    controller.seek('turn-around', at);
    const [a, b, c, d] = rig.calculate(controller.pose)[orientation].matrix;
    return {reflected: a * d - b * c < 0, scale: controller.pose[orientation].scaleX};
  }
  assert.equal(facing(0).reflected, false);
  assert.equal(facing(firstFlip.at - 1).reflected, false);
  const turned = facing(firstFlip.at);
  assert.equal(turned.reflected, true);
  assert.ok(turned.scale >= .2 && turned.scale < .75);
  assert.equal(facing(5000).reflected, false);
  facing(firstFlip.at + 32);
  const before = controller.pose[rootIndex];
  assert.equal(controller.receive({id: 'confirmed-care', action: 'ganti_air'}), true);
  controller.advance(16, true);
  const after = controller.pose[rootIndex];
  assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 5);
  assert.equal(controller.clipId, 'water-change');
  controller.setBase('needs-care');
  controller.advance(manifest.clips['water-change'].durationMs, true);
  assert.equal(controller.clipId, 'needs-care');
  assert.equal(controller.receive({id: 'confirmed-care', action: 'ganti_air'}), false);
});

test('fixed pellets disappear and reuse the aquatic bite cue exactly at world-space mouth contact', () => {
  const bites = manifest.clips.feed.cues!.filter(cue => cue.id === 'lele-feed-bite');
  const pellets = manifest.layers.filter(item => item.id.startsWith('feed-pellet-'));
  assert.ok(bites.length > 0);
  assert.equal(pellets.length, bites.length);
  for (const [i, cue] of bites.entries()) {
    const pellet = pellets[i];
    assert.ok(!pellet.parent);
    const controller = new AnimationController(manifest);
    controller.setBase('idle');
    assert.equal(controller.receive({id: 'confirmed-feed', action: 'beri_makan'}), true);
    assert.equal(controller.advance(cue.at - 1, true).filter(sound => sound === cue.id).length, i);
    const before = rig.calculate(controller.pose)[index(pellet.id)];
    assert.ok(before.opacity > .8);
    assert.deepEqual(controller.advance(1, true), [cue.id]);
    const transforms = rig.calculate(controller.pose);
    const after = transforms[index(pellet.id)];
    assert.equal(after.opacity, 0);
    assert.deepEqual(after.matrix, before.matrix);
    close(transformPoint(after.matrix, pellet.pivot),
      transformPoint(transforms[index('head')].matrix, geometry.mouthContact), .05, pellet.id);
  }
  for (const [clip, cue, effect] of [
    ['water-change', 'lele-water-flow', 'water-flow'], ['clean', 'lele-clean', 'cleanup'],
  ]) {
    assert.ok(manifest.clips[clip].cues?.some(sound => sound.id === cue));
    assert.ok(manifest.clips[clip].tracks[effect].some(frame => (frame.opacity ?? 0) > .2));
    assert.ok(!layer(effect).parent);
  }
  assert.ok(manifest.clips.petting.cues?.some(sound => sound.id === 'lele-pet'));
});
