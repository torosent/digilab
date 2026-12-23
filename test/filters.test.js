import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLook, filterOrder, filters, hasEdits, presetEffects } from '../app/filters.js';

const input = new Uint8ClampedArray([
  55, 90, 115, 255, 180, 90, 40, 200, 230, 235, 220, 50,
  20, 15, 30, 0, 118, 118, 118, 255, 10, 160, 205, 255,
  100, 45, 22, 255, 192, 128, 84, 128, 118, 118, 118, 255
]);

function render(index, amount) {
  const pixels = input.slice();
  applyLook(pixels, 3, 3, index, amount, () => 105/255);
  return pixels;
}

test('each recipe is repeatable, preserves alpha and blends back to the source', () => {
  const outputs = new Set([input.join()]);
  for (let i = 1; i < filters.length; i++) {
    const full = render(i, 100);
    assert.deepEqual(render(i, 100), full);
    assert.deepEqual(render(i, 0), input);
    const half = render(i, 50);
    for (let j = 0; j < full.length; j++) {
      if (j % 4 === 3) assert.equal(full[j], input[j]);
      assert.ok(Math.abs(half[j] - (input[j] + full[j]) / 2) <= 0.5);
    }
    assert.ok(!outputs.has(full.join()), `indistinguishable recipe: ${filters[i][0]}`);
    outputs.add(full.join());
  }
});

test('the monochrome preset removes chroma and the warm film preset warms neutral gray', () => {
  const silver = render(filters.findIndex(([name]) => name === 'Soft Silver'), 100);
  for (let i = 0; i < silver.length; i += 4) {
    assert.equal(silver[i], silver[i + 1]);
    assert.equal(silver[i], silver[i + 2]);
  }
  const warm = render(filters.findIndex(([name]) => name === 'FXN R'), 100);
  assert.ok(warm[16] > warm[18]);
});

test('Original can add grain alone without changing alpha or introducing a color cast', () => {
  const pixels = input.slice();
  applyLook(pixels, 3, 3, 0, 0);
  assert.deepEqual(pixels, input);
  assert.equal(hasEdits(0, 0), false);
  const effects = { ...presetEffects(0), grain: 50 };
  assert.equal(hasEdits(0, 0, effects), true);
  applyLook(pixels, 3, 3, 0, 0, undefined, undefined, effects);
  assert.notDeepEqual(pixels, input);
  for (let i = 0; i < input.length; i += 4) {
    assert.equal(pixels[i + 3], input[i + 3]);
    assert.equal(pixels[i] - input[i], pixels[i + 1] - input[i + 1]);
    assert.equal(pixels[i] - input[i], pixels[i + 2] - input[i + 2]);
  }
});

test('grain overrides the preset noise and zero strength still bypasses the whole look', () => {
  const flat = new Uint8ClampedArray(64 * 4).fill(128);
  const look = (strength, grain) => {
    const pixels = flat.slice();
    applyLook(pixels, 8, 8, 3, strength, undefined, undefined, { ...presetEffects(3), grain });
    return pixels;
  };
  assert.deepEqual(look(0, 100), flat);
  assert.equal(hasEdits(3, 0, { ...presetEffects(3), grain: 100 }), false);
  const clean = look(100, 0);
  assert.notDeepEqual(clean, flat);
  assert.equal(new Set(clean.filter((_, i) => i % 4 === 0)).size, 1);
  const noisy = look(100, 100);
  assert.ok(new Set(noisy.filter((_, i) => i % 4 === 0)).size > 1);
  assert.deepEqual(look(100, 100), noisy);
});

test('the camera collection leads the sheet without changing recipe IDs or dropping presets', () => {
  const names = filterOrder.map(i => filters[i][0]);
  assert.deepEqual(names.slice(0, 3), ['Original', 'FXN R', 'CPM35 Y2K']);
  assert.equal(new Set(names).size, filters.length);
  assert.ok(filterOrder.slice(-5).every(i => filters[i][2] === 'DigiLab'));
});

function neutral(name, settings = {}) {
  const index = filters.findIndex(([label]) => label === name);
  const pixels = new Uint8ClampedArray(9 * 9 * 4).fill(110);
  const glow = () => 110/255;
  applyLook(pixels, 9, 9, index, 100, glow, undefined, { ...presetEffects(index), grain: 0, ...settings });
  return (x, y, c = 0) => pixels[4 * (9 * y + x) + c];
}

test('both CCD looks have central flash with falloff; setting flash and vignette to zero removes it', () => {
  for (const name of ['CCD 2000', 'CPM35 Y2K']) {
    const lit = neutral(name);
    const flat = neutral(name, { flash: 0, vignette: 0 });
    assert.ok(lit(4, 4) > lit(2, 2) && lit(2, 2) > lit(0, 0));
    assert.ok(lit(4, 4) > flat(4, 4));
    assert.equal(flat(4, 4), flat(0, 0));
  }
});

test('each optical control can affect Original, and a date alone counts as an edit', () => {
  assert.ok(neutral('Original', { flash: 50 })(4, 4) > 110);
  assert.ok(neutral('Original', { vignette: 80 })(0, 0) < 110);
  assert.ok(neutral('Original', { bloom: 70 })(4, 4) > 110);
  const leak = neutral('Original', { leak: 55 });
  assert.ok(leak(0, 4) > leak(8, 4));
  assert.equal(hasEdits(0, 0, presetEffects(0), { date: '2004-01-02' }), true);
  assert.equal(hasEdits(6, 0, presetEffects(6), { date: '2004-01-02' }), true);
});

test('FXN R keeps cool blacks and warm, distinguishable highlights', () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 255, 236, 236, 236, 255, 255, 255, 255, 255]);
  applyLook(pixels, 3, 1, 6, 100, undefined, undefined, { ...presetEffects(6), grain: 0 });
  assert.ok(pixels[2] > pixels[0]);
  assert.ok(pixels[8] > pixels[10] && pixels[8] < 255 && pixels[4] < pixels[8]);
});

test('flash preserves dark backgrounds and FN 1600 shifts the glow around a bright light toward red', () => {
  const dark = new Uint8ClampedArray([0,0,0,255]);
  applyLook(dark, 1, 1, 0, 0, null, null, { ...presetEffects(0), flash: 100 });
  assert.ok(Math.max(...dark.slice(0,3)) < 10);
  const night = new Uint8ClampedArray([32,32,32,255,32,32,32,255]);
  applyLook(night, 2, 1, 21, 100, x => x, null, { ...presetEffects(21), grain: 0, leak: 0 });
  assert.ok(night[4] - night[0] > night[6] - night[2]);
  assert.ok(night[2] > night[0]);
});
