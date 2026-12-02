import assert from 'node:assert/strict';
import test from 'node:test';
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
