import assert from 'node:assert/strict';
import {test} from 'node:test';
import {intersect, placeBubble, spotlightRect} from '../features/tutorial/geometry.ts';

const phone = {left: 12, top: 12, right: 308, bottom: 590};
const bubble = {width: 296, height: 210};

test('spotlight keeps padding inside a visual viewport with an offset', () => {
  const viewport = {left: 23, top: 104, right: 343, bottom: 560};
  const control = {left: 25, top: 106, right: 69, bottom: 150};
  assert.deepEqual(spotlightRect(control, viewport), {left: 23, top: 104, right: 77, bottom: 158});
  assert.equal(intersect(control, {...viewport, top: 150}), null);
});

test('mobile bubbles favor below and move above a low target', () => {
  const top = placeBubble(phone, {left: 125, top: 50, right: 175, bottom: 96}, bubble);
  assert.deepEqual(top, {side: 'bottom', x: 12, y: 112, pointer: 138});
  const bottom = placeBubble(phone, {left: 123, top: 507, right: 183, bottom: 559}, bubble);
  assert.deepEqual(bottom, {side: 'top', x: 12, y: 281, pointer: 141});
});

test('desktop honors the requested side when it fits and drops misaligned pointers', () => {
  const desktop = {left: 15, top: 15, right: 1250, bottom: 780};
  const target = {left: 550, top: 18, right: 697, bottom: 46};
  assert.deepEqual(placeBubble(desktop, target, bubble, 'left'), {
    side: 'left', x: 238, y: 15, pointer: undefined,
  });
});

test('large targets and short viewports have a bounded reading region', () => {
  const short = {left: 12, top: 102, right: 308, bottom: 360};
  const target = {left: 5, top: 103, right: 311, bottom: 287};
  assert.deepEqual(placeBubble(short, target, bubble), {x: 12, y: 150});
  assert.deepEqual(placeBubble(short, null, bubble), {x: 12, y: 126});
});
