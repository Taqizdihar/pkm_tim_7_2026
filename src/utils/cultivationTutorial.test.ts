import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { cultivationSources, cultivationTutorials, writtenCultivationGuides } from '../../backend/src/content/cultivation.ts';
import { AnimationController } from '../features/pets/animation/animationController.ts';
import { validatePetAnimationManifest } from '../features/pets/animation/manifest.ts';
import { createRig, transformPoint } from '../features/pets/animation/rig.ts';

const folder = new URL('../../public/assets/cultivation-tutorials/v1/', import.meta.url);

test('42 sourced lessons have valid unique clips, complete asset packages, and 5 distinct sampled phases', () => {
  assert.deepEqual(cultivationTutorials.map(item => item.slug), ['sorgum', 'kangkung', 'sawi', 'selada', 'melon', 'semangka', 'cabai']);
  const allIds = new Set<string>();
  const addId = (id: string) => {assert(!allIds.has(id), id); allIds.add(id);};
  for (const tutorial of cultivationTutorials) {
    addId(tutorial.id);
    assert.equal(tutorial.steps.length, 6);
    for (const step of tutorial.steps) {
      addId(step.id);
      addId(step.clip);
      assert(step.instruction.length > 60 && step.tip.length > 24, step.id);
      assert(step.sources.length && step.sources.every(id => new URL(cultivationSources[id].url).protocol === 'https:'), step.id);
      const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(new URL(`${step.clip}.json`, folder), 'utf8')));
      assert.equal(manifest.assetVersion, tutorial.assetVersion);
      assert.equal(manifest.speciesSlug, tutorial.slug);
      assert.deepEqual(Object.keys(manifest.clips), [step.clip]);
      assert.equal(manifest.states.normal, step.clip);
      assert.equal(manifest.clips[step.clip].durationMs, step.durationMs);
      assert(!manifest.clips[step.clip].loop && !manifest.clips[step.clip].cues);
      assert(existsSync(new URL(manifest.staticFallback, folder)), step.id);
      for (const layer of manifest.layers) if (layer.asset) assert(existsSync(new URL(layer.asset, folder)), layer.asset);
      const controller = new AnimationController(manifest);
      const rig = createRig(manifest.layers);
      const samples = new Set();
      const root = manifest.layers.findIndex(layer => layer.id === 'shared-rootball');
      const seedling = manifest.layers.findIndex(layer => layer.id === 'young-plant');
      const can = manifest.layers.findIndex(layer => layer.id === 'shared-can');
      const water = manifest.layers.findIndex(layer => layer.id === 'shared-water');
      for (const fraction of [0, .25, .5, .75, 1]) {
        assert(controller.seek(step.clip, step.durationMs * fraction));
        const frames = rig.calculate(controller.pose);
        samples.add(JSON.stringify(frames));
        assert(frames.every(item => item.matrix.every(Number.isFinite) && item.opacity >= 0 && item.opacity <= 1), step.id);
        if (root >= 0) assert.deepEqual(transformPoint(frames[root].matrix, [312, 302]), transformPoint(frames[seedling].matrix, [312, 302]));
        if (water >= 0) assert.deepEqual(transformPoint(frames[water].matrix, [329, 195]), transformPoint(frames[can].matrix, [329, 195]));
      }
      assert(samples.size >= 3, `Insufficient motion: ${step.id}`);
      controller.reset();
      controller.setBase(step.clip);
      controller.advance(step.durationMs, false);
      assert.equal(controller.elapsedMs, step.durationMs);
      assert(!controller.ticking, step.id);
    }
  }
  assert.deepEqual(writtenCultivationGuides.map(guide => guide.slug), ['lele', 'nila', 'mas', 'petelur']);
  for (const guide of writtenCultivationGuides) {
    addId(guide.id);
    for (const section of guide.sections) {
      addId(section.id);
      assert(section.sources.every(id => Object.hasOwn(cultivationSources, id)));
    }
  }
});
