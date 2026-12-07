import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {AnimationController} from '../features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../features/pets/animation/manifest.ts';
import {getPetAnimationPackage} from '../features/pets/animation/registry.ts';
import {createRig, transformPoint} from '../features/pets/animation/rig.ts';
import {resolveExpressionAnchor} from '../features/pets/expressions/expressionAnchor.ts';
import {SPECIES} from '../data/species.ts';
import {acceptsExpression, ambientExpressionDelay, expressionRegistry, petConditionLabel, resolvePetExpression} from '../features/pets/expressions/expressionRegistry.ts';

test('expressions reflect authoritative generic state without inferring a care reason', () => {
  for (const category of ['tunas', 'koki', 'kuning'] as const) {
    const context = {category, speciesSlug: 'future-species', visualState: 'normal'};
    assert.equal(resolvePetExpression(context), 'normal');
    assert.equal(resolvePetExpression({...context, visualState: 'sick'}), 'needs-care');
    assert.equal(resolvePetExpression({...context, visualState: 'wilted', conditionReasons: ['water-check']}), 'needs-care');
    assert.equal(resolvePetExpression({...context, visualState: 'resting'}), 'resting');
    assert.equal(resolvePetExpression({...context, visualState: undefined}), 'unknown');
    assert.equal(resolvePetExpression(context, 'petting'), 'petting');
    assert.equal(resolvePetExpression(context, 'care-success'), 'care-success');
    assert.ok(expressionRegistry['needs-care'].emoji[category]);
  }
  assert.equal(petConditionLabel('wilted'), 'Perlu dirawat');
  assert.equal(petConditionLabel('future-state'), 'Kondisi belum diketahui');
});

test('care feedback takes priority and ambient repeats require a bounded cooldown', () => {
  assert.equal(acceptsExpression('care-success', 'petting'), false);
  assert.equal(acceptsExpression('petting', 'needs-care'), false);
  assert.equal(acceptsExpression('normal', 'care-success'), true);
  assert.equal(acceptsExpression(undefined, 'unknown'), true);
  assert.equal(ambientExpressionDelay(0), 18000);
  assert.equal(ambientExpressionDelay(1), 28000);
  assert.equal(ambientExpressionDelay(-1), 18000);
  assert.equal(ambientExpressionDelay(2), 28000);
});

test('production expression points bind to the head or upper growth and follow care and turn poses', () => {
  for (const type of ['kuning', 'koki', 'tunas'] as const) {
    for (const species of SPECIES[type]) {
      const entry = getPetAnimationPackage({slug: species.id, images: {normal: species.image}});
      assert.ok(entry?.expressionAnchor, species.id);
      const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(`public${entry.manifestUrl}`, 'utf8')));
      const track = resolveExpressionAnchor({entry, manifest});
      assert.ok(track, species.id);
      const rig = createRig(manifest.layers, manifest.plantedFeet);
      const controller = new AnimationController(manifest);
      const {layer, point} = entry.expressionAnchor;
      if (type !== 'tunas') assert.equal(layer, 'head');
      const index = manifest.layers.findIndex(item => item.id === layer);
      assert.equal(resolveExpressionAnchor({manifest, entry: {...entry, expressionAnchor: {layer, point: [Infinity, 0]}}}), undefined);
      assert.equal(resolveExpressionAnchor({manifest, entry: {...entry, expressionAnchor: {layer: 'missing', point}}}), undefined);
      const clips = type === 'kuning' ? ['idle-peck', 'look-around'] : type === 'koki' ? ['swim-up', 'turn-around'] : [manifest.states.normal];
      for (const clip of clips) {
        const points = [];
        for (const fraction of [0, .25, .45, .65, .85]) {
          controller.seek(clip, manifest.clips[clip].durationMs * fraction);
          const transforms = rig.calculate(controller.pose);
          const actual = track(transforms);
          assert.deepEqual(actual, transformPoint(transforms[index].matrix, point), `${species.id} ${clip}`);
          points.push(actual.join(','));
        }
        assert.ok(new Set(points).size > 1, `${species.id} ${clip}`);
      }
    }
  }
});
