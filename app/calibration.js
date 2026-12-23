import { correctPixel, fitLut } from './lut.js';

function light(data, i) {
  return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
}

// Compare coarse luminance patterns rather than filenames or exact colors.
function pattern(data, width, height) {
  const cells = new Float64Array(16 * 16);
  const count = new Uint32Array(cells.length);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 255) throw new Error('Use photos without transparency for calibration.');
    const x = Math.floor((i / 4 % width) * 16 / width);
    const y = Math.floor(Math.floor(i / 4 / width) * 16 / height);
    cells[y * 16 + x] += light(data, i);
    count[y * 16 + x]++;
  }
  const means = cells.map((sum, i) => sum / count[i]);
  const average = means.reduce((s, v) => s + v, 0) / means.length;
  const centered = means.map(v => v - average);
  const norm = Math.hypot(...centered);
  if (norm < 32) throw new Error('Use a scene with more light and dark detail.');
  return centered.map(v => v / norm);
}

function similarity(a, b) {
  return a.reduce((s, v, i) => s + v * b[i], 0);
}

function errors(data, target, width) {
  let rgb = 0, brightness = 0, texture = 0, edges = 0;
  let sum = 0, squares = 0, refSum = 0, refSquares = 0;
  const count = data.length / 4, height = count / width;
  let edgeCount = 0;
  for (let p = 0; p < count; p++) {
    const i = p * 4, x = p % width, y = Math.floor(p / width);
    for (let c = 0; c < 3; c++) rgb += Math.abs(data[i + c] - target[i + c]);
    const a = light(data, i), b = light(target, i);
    sum += a;
    squares += a * a;
    refSum += b;
    refSquares += b * b;
    brightness += Math.abs(a - b);
    if (x < width * .1 || x >= width * .9 || y < height * .1 || y >= height * .9) {
      edges += Math.abs(a - b);
      edgeCount++;
    }
    if (x) texture += Math.abs(Math.abs(a - light(data, i - 4)) - Math.abs(b - light(target, i - 4)));
  }
  const contrast = (s, sq) => Math.sqrt(Math.max(0, sq / count - (s / count) ** 2));
  return {
    color: rgb / (3 * count),
    brightness: brightness / count,
    contrast: Math.abs(contrast(sum, squares) - contrast(refSum, refSquares)),
    edges: edges / edgeCount,
    texture: texture / (count - height)
  };
}

export function calibrate(training, check) {
  const prior = [];
  for (const [i, pair] of [...training, check].entries()) {
    const label = i === training.length ? 'Check pair' : `Training pair ${i + 1}`;
    const { width, height, original, target, base } = pair;
    if (width < 32 || height < 32 || [original, target, base].some(a => a.length !== width * height * 4)) {
      throw new Error(`${label}: use matching images with at least 32 pixels on both sides.`);
    }
    const source = pattern(original, width, height);
    const reference = pattern(target, width, height);
    if (original.every((v, i) => v === target[i])) throw new Error(`${label}: the original and export are identical. Choose a filtered export.`);
    if (similarity(source, reference) < .65) throw new Error(`${label}: images appear misaligned. Use the same scene, crop and orientation.`);
    if (prior.some(old => similarity(source, old.source) > .95 || similarity(reference, old.reference) > .95)) {
      throw new Error(`${label}: Repeated or very similar scene. Choose a different photo for each pair.`);
    }
    prior.push({ source, reference });
  }
  const lut = fitLut(training);
  const corrected = check.base.slice();
  for (let p = 0; p < corrected.length; p += 4) correctPixel(corrected, p, lut);
  const before = errors(check.base, check.target, check.width);
  const after = errors(corrected, check.target, check.width);
  const colorGain = before.color - after.color;
  const regressions = Object.keys(before).filter(key => after[key] - before[key] > 1);
  const improved = colorGain >= Math.max(1, before.color * .1) && regressions.length === 0;
  return { lut, corrected, before, after, improved, regressions };
}
