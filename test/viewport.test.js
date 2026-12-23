import test from 'node:test';
import assert from 'node:assert/strict';
import { fit, maxZoom, reframe } from '../app/viewport.js';

test('a moving pinch keeps the same image point under its midpoint', () => {
  const from = { x: .25, y: -.25 };
  const to = { x: .125, y: 0 };
  const zoom = reframe(fit, 2, from, to);
  assert.equal(from.x * zoom.scale + zoom.x, to.x);
  assert.equal(from.y * zoom.scale + zoom.y, to.y);
  assert.deepEqual(reframe(zoom, .5, to, from), fit);
});

test('drag stops at the frame edges and zooming out always returns to fit', () => {
  const zoom = reframe(fit, 2);
  const edge = reframe(zoom, 1, fit, { x: 1.2, y: -3 });
  assert.deepEqual(edge, { scale: 2, x: .5, y: -.5 });
  assert.equal(reframe(edge, 10).scale, maxZoom);
  assert.deepEqual(reframe(edge, .1), fit);
  assert.deepEqual(reframe(fit, 1, fit, { x: 1, y: 1 }), fit);
});
