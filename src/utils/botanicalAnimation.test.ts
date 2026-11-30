import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import cabaiGeometry from '../../scripts/cabai-v1-layers.json';
import kangkungGeometry from '../../scripts/kangkung-v1.1-layers.json';
import melonGeometry from '../../scripts/melon-v1-layers.json';
import props from '../../scripts/plant-care-props.json';
import sawiGeometry from '../../scripts/sawi-v1-layers.json';
import seladaGeometry from '../../scripts/selada-v1-layers.json';
import semangkaGeometry from '../../scripts/semangka-v1-layers.json';
import sorgumGeometry from '../../scripts/sorgum-v1.1-layers.json';
import {AnimationController, getPersistentClip} from '../features/pets/animation/animationController.ts';
import {botanicalEvent, plantCareState, showBotanicalBasePose} from '../features/pets/animation/botanicalPlayback.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {cabaiAnimationV1, getPetAnimationPackage, kangkungAnimationV1, kangkungAnimationV11, melonAnimationV1, sawiAnimationV1, seladaAnimationV1, semangkaAnimationV1, sorgumAnimationV1, sorgumAnimationV11} from '../features/pets/animation/registry.ts';
import {animationPreviewProfiles} from '../admin/petAnimationPreviewProfiles.ts';
import {SPECIES} from '../data/species.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import type {PetAnimationEvent, Point} from '../features/pets/animation/types.ts';

const semanticActions = {siram: 'water', beri_pupuk: 'fertilize', cek_cahaya: 'sunlight'};
const entries = [
  {entry: sorgumAnimationV11, geometry: sorgumGeometry, special: 'panicle-sway'},
  {entry: kangkungAnimationV11, geometry: kangkungGeometry, special: 'canopy-sway'},
  {entry: sawiAnimationV1, geometry: sawiGeometry, special: 'rosette-sway'},
  {entry: seladaAnimationV1, geometry: seladaGeometry, special: 'rosette-sway'},
  {entry: melonAnimationV1, geometry: melonGeometry, special: 'vine-sway'},
  {entry: semangkaAnimationV1, geometry: semangkaGeometry, special: 'vine-sway'},
  {entry: cabaiAnimationV1, geometry: cabaiGeometry, special: 'fruit-sway'},
];

test('only compatible botanical sources resolve an active rig and wilted fallback', () => {
  for (const {entry} of entries) {
    const {speciesSlug: slug, sourceImages: [normal]} = entry;
    assert.equal(getPetAnimationPackage({slug, images: {normal, wilted: '/catalog/weathered.webp'}}), entry);
    assert.equal(getPetAnimationPackage({slug, images: {normal: '/catalog/replacement.webp'}}), undefined);
    assert.equal(readFileSync(`public${entry.wiltedFallback}`).toString('ascii', 8, 12), 'WEBP');
  }
  for (const historical of [kangkungAnimationV1, sorgumAnimationV1]) {
    assert.notEqual(getPetAnimationPackage({slug: historical.speciesSlug, images: {normal: historical.sourceImages[0]}}), historical);
  }
});

test('each current catalog species resolves its production package, care actions, textures, and administrator profile', () => {
  const versions: Record<string, string> = {petelur: '1.2.0', lele: '1.0.0', nila: '1.0.0', mas: '1.0.0', sorgum: '1.1.0',
    kangkung: '1.1.0', sawi: '1.0.0', selada: '1.0.0', melon: '1.0.0', semangka: '1.0.0', cabai: '1.0.0'};
  const catalog = Object.entries(SPECIES).flatMap(([type, list]) => list.map(species => ({...species, type})));
  assert.deepEqual(catalog.map(({id}) => id).sort(), Object.keys(versions).sort());
  assert.deepEqual(animationPreviewProfiles.map(({species}) => species.slug).sort(), Object.keys(versions).sort());
  for (const {id, type, image} of catalog) {
    const entry = getPetAnimationPackage({slug: id, images: {normal: image}});
    assert.ok(entry, id);
    const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(`public${entry.manifestUrl}`, 'utf8')));
    const profile = animationPreviewProfiles.find(({species}) => species.slug === id)!;
    assert.equal(profile.versions[0].entry, entry);
    assert.equal(profile.species.type, type);
    assert.equal(manifest.speciesSlug, id);
    assert.equal(manifest.assetVersion, versions[id]);
    assert.equal(manifest.sourceImage, image);
    assert.equal(manifest.staticFallback, id === 'petelur' ? 'preview.webp' : image);
    assert.ok(manifest.states.normal && manifest.states.needsCare);
    assert.deepEqual(Object.keys(manifest.actions).sort(), profile.actions.map(({code}) => code).sort());
    const textures = new Set([image, manifest.staticFallback, entry.wiltedFallback, ...manifest.layers.flatMap(layer =>
      [layer.asset, ...Object.values(layer.variants ?? {})])]);
    for (const texture of textures) {
      if (!texture) continue;
      const path: string = texture.startsWith('/') ? texture : entry.manifestUrl.replace('manifest.json', texture);
      assert.equal(readFileSync(`public${path}`).toString('ascii', 8, 12), 'WEBP', path);
    }
  }
  assert.equal(getPetAnimationPackage({slug: 'tomat', images: {normal: '/assets/generated/cabai.webp'}}), undefined);
});

test('Sorgum V1.1 preserves the approved V1.0 motion and layer geometry', () => {
  const original = validatePetAnimationManifest(JSON.parse(readFileSync(`public${sorgumAnimationV1.manifestUrl}`, 'utf8')));
  const refined = validatePetAnimationManifest(JSON.parse(readFileSync(`public${sorgumAnimationV11.manifestUrl}`, 'utf8')));
  assert.deepEqual({...refined, assetVersion: original.assetVersion}, original);
});

for (const {entry, geometry, special} of entries) {
  const slug = entry.speciesSlug;
  const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(`public${entry.manifestUrl}`, 'utf8')));
  const wilt = manifest.layers.flatMap((layer, index) => layer.id.endsWith('-wilted') ? [index] : []);
  const root = manifest.layers.findIndex(layer => layer.id === 'plant-origin');
  const soil = manifest.layers.findIndex(layer => layer.id === 'soil-root');
  const rig = createRig(manifest.layers);

  test(`${slug} clips keep roots stationary and every texture attached`, () => {
    assert.equal(manifest.sourceImage, entry.sourceImages[0]);
    assert.deepEqual(manifest.actions, semanticActions);
    assert.deepEqual(manifest.group, {representatives: 1});
    assert.ok(root >= 0 && soil >= 0 && wilt.length >= 3);
    assert.equal(manifest.assetVersion, entry.assetVersion);
    assert.deepEqual(Object.keys(manifest.clips).sort(), [
      'idle', 'breeze-left', 'breeze-right', 'wind-gust', 'leaf-flutter', 'sway-wave', special, 'settle',
      'needs-care', 'wilted-breeze', 'wilted-leaf-sway', 'rest', 'petting', 'petting-wilted',
      ...Object.values(semanticActions).flatMap(action => [action, `${action}-wilted`, `${action}-recover`]),
    ].sort());
    const controller = new AnimationController(manifest);
    const neutral = rig.calculate(controller.pose);
    const textures = new Set(manifest.layers.flatMap(layer => [layer.asset, ...Object.values(layer.variants ?? {})]
      .filter((asset): asset is string => Boolean(asset))));
    for (const asset of textures) {
      const path = `public${asset.startsWith('/') ? asset : entry.manifestUrl.replace('manifest.json', asset)}`;
      assert.equal(readFileSync(path).toString('ascii', 8, 12), 'WEBP', asset);
    }
    for (const [clip, {durationMs}] of Object.entries(manifest.clips)) {
      for (let step = 0; step <= 50; step++) {
        controller.seek(clip, durationMs * step / 50);
        const pose = rig.calculate(controller.pose);
        assert.deepEqual(pose[root].matrix, neutral[root].matrix, clip);
        assert.deepEqual(pose[soil].matrix, neutral[soil].matrix, clip);
        pose.forEach(({matrix}, i) => {
          assert.ok(matrix.every(Number.isFinite), `${clip}:${manifest.layers[i].id}`);
          const parent = rig.parentIndices[i];
          if (parent === undefined || controller.pose[i].x || controller.pose[i].y) return;
          const pivot = manifest.layers[i].pivot;
          const [x, y] = transformPoint(matrix, pivot);
          const [px, py] = transformPoint(pose[parent].matrix, pivot);
          assert.ok(Math.hypot(x - px, y - py) < 1e-6);
        });
      }
    }
  });

  test(`${slug} continuously alternates all normal and wilted five-second variations`, () => {
    for (const [base, sequence] of [
      [manifest.states.normal, ['breeze-left', 'breeze-right', 'wind-gust', 'leaf-flutter', 'sway-wave', special, 'settle']],
      [manifest.states.needsCare!, ['wilted-breeze', 'wilted-leaf-sway']],
    ] as const) {
      const schedule = manifest.ambient?.[base];
      assert.equal(schedule?.mode, 'fixed-segments');
      if (schedule?.mode !== 'fixed-segments') throw Error('Missing fixed botanical schedule');
      assert.equal(schedule.segmentDurationMs, 5000);
      assert.deepEqual(schedule.variations.map(({clip}) => clip), sequence);
      assert.equal(manifest.clips[base].durationMs, 5000);
      const controller = new AnimationController(manifest);
      controller.setBase(base);
      for (const {clip} of schedule.variations) {
        assert.equal(manifest.clips[clip].durationMs, 5000);
        assert.equal(controller.clipId, base);
        assert.deepEqual(controller.advance(4999, true), []);
        assert.equal(controller.clipId, base);
        assert.deepEqual(controller.advance(1, true), []);
        assert.equal(controller.clipId, clip);
        assert.deepEqual(controller.advance(5000, true), []);
      }
      assert.equal(controller.segment?.nextClipId, schedule.variations[0].clip);
    }
  });

  test(`${slug} recovery begins wilted and only resolves to green on an authoritative normal result`, () => {
    for (const [action, base] of Object.entries(semanticActions)) {
      const event = (before: string, after: string): PetAnimationEvent => ({id: `${action}-${after}`, action, plantState: plantCareState(before, after)});
      const recovery = botanicalEvent(manifest, event('wilted', 'normal'), 'normal');
      assert.equal(recovery.clip, `${base}-recover`);
      assert.equal(botanicalEvent(manifest, event('wilted', 'wilted'), 'wilted').clip, `${base}-wilted`);
      assert.equal(botanicalEvent(manifest, event('wilted', 'normal'), 'wilted').clip, `${base}-wilted`);
      assert.equal(botanicalEvent(manifest, event('normal', 'normal'), 'normal').clip, undefined);

      const controller = new AnimationController(manifest);
      showBotanicalBasePose(controller, manifest, 'wilted');
      assert.equal(controller.clipId, getPersistentClip(manifest, 'wilted'));
      assert.ok(wilt.every(index => controller.pose[index].opacity > .9));
      controller.setBase(getPersistentClip(manifest, 'normal'));
      assert.equal(controller.receive(recovery), true);
      assert.ok(wilt.every(index => controller.pose[index].opacity > .9));
      const duration = manifest.clips[recovery.clip!].durationMs;
      assert.deepEqual(controller.advance(duration - 16, false), []);
      assert.ok(wilt.every(index => controller.pose[index].opacity < .1));
      controller.advance(32, true);
      assert.equal(controller.clipId, 'idle');
      assert.equal(controller.receive(recovery), false);
    }
    assert.equal(botanicalEvent(manifest, {id: 'pet', clip: 'petting'}, 'wilted').clip, 'petting-wilted');
  });

  test(`${slug} switches from healthy to wilted through an aligned opacity blend`, () => {
    const controller = new AnimationController(manifest);
    showBotanicalBasePose(controller, manifest, 'normal');
    controller.setBase(getPersistentClip(manifest, 'wilted'));
    controller.advance(manifest.transitionMs / 2, false);
    assert.ok(wilt.every(index => controller.pose[index].opacity > 0 && controller.pose[index].opacity < 1));
    controller.advance(manifest.transitionMs, false);
    assert.ok(wilt.every(index => controller.pose[index].opacity > .9));
  });

  test(`${slug} visible water and fertilizer flow from the transformed outlet to the soil`, () => {
    const controller = new AnimationController(manifest);
    const indexOf = (id: string) => manifest.layers.findIndex(layer => layer.id === id);
    const atTexture = (index: number, [x, y]: number[]): Point => {
      const [left, top] = manifest.layers[index].bounds!;
      return [left + x, top + y];
    };
    for (const [clip, emitter, flow] of [
      ['water', 'watering-can', 'water-stream'], ['fertilize', 'fertilizer-container', 'fertilizer-particles'],
    ] as const) {
      const from = indexOf(emitter);
      const stream = indexOf(flow);
      const {origin, target, targetOffset} = props[flow];
      let sampled = 0;
      for (let at = 0; at <= manifest.clips[clip].durationMs; at += 32) {
        controller.seek(clip, at);
        const matrices = rig.calculate(controller.pose);
        if (matrices[stream].opacity <= .01) continue;
        sampled++;
        const outlet = transformPoint(matrices[from].matrix, atTexture(from, props[emitter].outlet));
        const start = transformPoint(matrices[stream].matrix, atTexture(stream, origin));
        const end = transformPoint(matrices[stream].matrix, atTexture(stream, target));
        const soil = transformPoint(matrices[root].matrix,
          [geometry.soilTarget[0] + targetOffset[0], geometry.soilTarget[1] + targetOffset[1]]);
        assert.ok(Math.hypot(outlet[0] - start[0], outlet[1] - start[1]) < .002, `${clip}@${at} outlet`);
        assert.ok(Math.hypot(end[0] - soil[0], end[1] - soil[1]) < .002, `${clip}@${at} soil`);
      }
      assert.ok(sampled > 10);
    }
  });
}
