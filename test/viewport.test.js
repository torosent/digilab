import test from 'node:test';
import assert from 'node:assert/strict';
import { fit, maxZoom, reframe, splitPercent } from '../app/viewport.js';

test('comparison uses the visible frame and stops at either edge during captured drags', () => {
  const frame = { left: 40, right: 360 };
  const start = { x: 200, split: 50 };
  assert.equal(splitPercent(start, 200, frame), 50);
  assert.equal(splitPercent(start, 120, frame), 25);
  assert.equal(splitPercent(start, 10, frame), 0);
  assert.equal(splitPercent(start, 400, frame), 100);
});

test('grabbing an inset handle never reverses direction and still reaches the opposite edge', () => {
  const frame = { left: 22, right: 353 };
  const left = { x: 44, split: 0 };
  const right = { x: 331, split: 100 };
  assert.equal(splitPercent(left, 42, frame), 0);
  assert.equal(splitPercent(right, 333, frame), 100);
  assert.equal(splitPercent(left, 46, frame), 1);
  assert.equal(splitPercent(right, 329, frame), 99);
  assert.equal(splitPercent(left, frame.right, frame), 100);
  assert.equal(splitPercent(right, frame.left, frame), 0);
});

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
