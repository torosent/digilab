import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrate } from '../app/calibration.js';
import { applyLook } from '../app/filters.js';
import { correctPixel, cubeText, fitLut } from '../app/lut.js';

function scene(vertical, delta) {
  const original = new Uint8ClampedArray(64 * 64 * 4);
  for (let p = 0; p < 4096; p++) {
    const level = 40 + 2 * (vertical ? p % 64 : Math.floor(p / 64));
    original.set([level, level + 12, level - 10, 255], p * 4);
  }
  const base = original.slice();
  applyLook(base, 64, 64, 6, 100);
  const target = base.slice();
  for (let p = 0; p < target.length; p += 4) target[p] += delta;
  return { width: 64, height: 64, original, base, target };
}

test('a known bias improves on a different scene and matches the editor and cube output', () => {
  const check = scene(true, 18);
  const result = calibrate([scene(false, 18)], check);
  assert.ok(result.improved);
  assert.ok(result.after.color < result.before.color / 3);
  const pixels = check.original.slice();
  applyLook(pixels, 64, 64, 6, 100, undefined, result.lut);
  assert.deepEqual(pixels, result.corrected);
  const half = check.original.slice();
  applyLook(half, 64, 64, 6, 50, undefined, result.lut);
  assert.ok(half.every((v, i) => Math.abs(v - (pixels[i] + check.original[i]) / 2) <= .5));
  const rows = cubeText(result.lut, 'FXN R').trim().split('\n').slice(3);
  assert.equal(rows.length, 9 ** 3);
  assert.equal(rows[1].split(' ').slice(1).join(' '), '0.0000000 0.0000000');
  assert.ok(rows.every(row => row.split(' ').every(n => Number(n) >= 0 && Number(n) <= 1)));
});

test('a sparse brightening correction cannot reverse highlights outside training colors', () => {
  const base = new Uint8ClampedArray(152 * 4);
  for (let i = 0; i < 152; i++) base.set([40+i, 40+i, 40+i, 255], i*4);
  const lut = fitLut([{base, target:base.map(v => v + 40)}]);
  let previous = 0;
  for (let v = 0; v < 256; v++) {
    const pixel = new Uint8ClampedArray([v, v, v, 255]);
    correctPixel(pixel, 0, lut);
    assert.ok(pixel[0] >= previous, `inverted ramp at ${v}`);
    previous = pixel[0];
  }
});

test('a gain in RGB cannot hide worse brightness', () => {
  const training = scene(false, 20), check = scene(true, 24);
  for(let i = 1; i < training.target.length; i += 4) {
    training.target[i] -= 20;
    check.target[i] -= 4;
  }
  const result = calibrate([training], check);
  assert.ok(result.after.color < result.before.color);
  assert.ok(result.regressions.includes('brightness'));
  assert.equal(result.improved, false);
});

test('check data never changes the fit, and a worse fit is flagged', () => {
  const training = [scene(false, 18)];
  const good = calibrate(training, scene(true, 18));
  const bad = calibrate(training, scene(true, -18));
  assert.deepEqual(bad.lut, good.lut);
  assert.equal(bad.improved, false);
  assert.ok(bad.after.color > bad.before.color);
});

test('reject reused scenes, wrong pairs, identical exports and transparent images', () => {
  const pair = scene(false, 10);
  const check = scene(true, 10);
  assert.throws(() => calibrate([pair], scene(false, 20)), /Repeated/);
  assert.throws(() => calibrate([pair], { ...check, target: pair.target }), /misaligned/);
  assert.throws(() => calibrate([pair], { ...check, target: check.original }), /identical/);
  check.original[3] = 0;
  assert.throws(() => calibrate([pair], check), /transparency/);
});
