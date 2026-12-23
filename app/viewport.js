export const fit = { scale: 1, x: 0, y: 0 };
export const maxZoom = 8;

export function splitPercent(clientX, rect) {
  return Math.min(100, Math.max(0, Math.round((clientX - rect.left) * 100 / rect.width)));
}

// Positions are fractions of the frame relative to its center, so rotation and
// resizing preserve the point under inspection without measuring the canvas.
export function reframe(view, factor, from = fit, to = from) {
  const scale = Math.min(maxZoom, Math.max(1, view.scale * factor));
  if (scale === 1) return fit;
  const limit = (scale - 1) / 2;
  const offset = axis => {
    const value = to[axis] + (view[axis] - from[axis]) * scale / view.scale;
    return Math.max(-limit, Math.min(limit, value));
  };
  return { scale, x: offset('x'), y: offset('y') };
}
