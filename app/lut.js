// Residuals in the preset's output space, with red varying fastest (.cube order).
const size = 9;
const nodes = size ** 3;
const step = 255 / (size - 1);

function corners(r, g, b, visit) {
  const x = Math.min(size - 2, Math.floor(r / step));
  const y = Math.min(size - 2, Math.floor(g / step));
  const z = Math.min(size - 2, Math.floor(b / step));
  const u = r / step - x, v = g / step - y, w = b / step - z;
  for (let k = 0; k <= 1; k++) {
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i <= 1; i++) {
        const node = x + i + size * (y + j + size * (z + k));
        visit(node, (i ? u : 1 - u) * (j ? v : 1 - v) * (k ? w : 1 - w));
      }
    }
  }
}

export function fitLut(pairs) {
  if (!pairs.length) throw new Error('Add a training pair.');
  const weights = new Float64Array(nodes);
  const lut = new Float32Array(nodes * 3);
  for (const { base, target } of pairs) {
    const scale = 4 / base.length;
    for (let p = 0; p < base.length; p += 4) {
      corners(base[p], base[p + 1], base[p + 2], (node, weight) => {
        weights[node] += weight * scale;
        for (let c = 0; c < 3; c++) {
          lut[node * 3 + c] += (target[p + c] - base[p + c]) * weight * scale;
        }
      });
    }
  }
  // Sparse colors stay close to the preset.
  for (let i = 0; i < lut.length; i++) {
    const node = Math.floor(i / 3);
    const delta = lut[i] / (weights[node] + 0.0005 * pairs.length);
    lut[i] = Math.max(-48, Math.min(48, delta));
  }
  // Average upper and lower slope-limited envelopes. Even on a neutral ramp
  // the three axes together cannot reverse a rise in the original signal.
  const upper = lut.slice(), lower = lut.slice();
  const limit = step * .3;
  for (const stride of [1, size, size * size]) {
    for (const direction of [1, -1]) {
      for (let j = 0; j < nodes; j++) {
        if (Math.floor(j / stride) % size === 0) continue;
        const node = direction === 1 ? j : nodes - 1 - j;
        for (let c = 0; c < 3; c++) {
          const i = 3 * node + c;
          const neighbor = i - direction * 3 * stride;
          upper[i] = Math.max(upper[i], upper[neighbor] - limit);
          lower[i] = Math.min(lower[i], lower[neighbor] + limit);
        }
      }
    }
  }
  for (let i = 0; i < lut.length; i++) {
    const node = Math.floor(i / 3);
    const value = Math.floor(node / size ** (i % 3)) % size * step;
    lut[i] = Math.max(-value, Math.min(255 - value, (upper[i] + lower[i]) / 2));
  }
  return lut;
}

export function correctPixel(data, p, lut) {
  let r = data[p], g = data[p + 1], b = data[p + 2];
  corners(r, g, b, (node, weight) => {
    r += lut[node * 3] * weight;
    g += lut[node * 3 + 1] * weight;
    b += lut[node * 3 + 2] * weight;
  });
  data[p] = r;
  data[p + 1] = g;
  data[p + 2] = b;
}

export function cubeText(lut, name) {
  const lines = [`TITLE "DigiLab - ${name} correction"`, '# Apply AFTER the full-strength DigiLab preset, not to the original.', `LUT_3D_SIZE ${size}`];
  for (let node = 0; node < nodes; node++) {
    const channels = [0, 1, 2].map(c => {
      const value = Math.floor(node / size ** c) % size * step;
      return ((value + lut[node * 3 + c]) / 255).toFixed(7);
    });
    lines.push(channels.join(' '));
  }
  return lines.join('\n') + '\n';
}
