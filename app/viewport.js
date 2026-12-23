export const fit = { scale: 1, x: 0, y: 0 };
export const maxZoom = 8;

// The handle stays inset at the ends. Map each drag from its grab point to the
// corresponding frame edge so grabbing off-center never jumps the divider.
export function splitPercent(start, clientX, rect) {
  if (clientX === start.x) return start.split;
  const left = clientX < start.x;
  const end = left ? 0 : 100;
  const distance = left ? start.x - rect.left : rect.right - start.x;
  const moved = Math.abs(clientX - start.x);
  if (moved >= distance) return end;
  return Math.round(start.split + (end - start.split) * moved / distance);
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
