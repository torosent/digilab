const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
const bars = {
  a: [1, 0, 4, 1], b: [5, 1, 1, 4], c: [5, 6, 1, 4], d: [1, 10, 4, 1],
  e: [0, 6, 1, 4], f: [0, 1, 1, 4], g: [1, 5, 4, 1]
};

export function newStamp() {
  const now = new Date();
  const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return { date, color: '#ff852b', position: 'bottom-right' };
}

export function drawStamp(ctx, { date, position, color }) {
  const { width, height } = ctx.canvas;
  const unit = Math.min(width / 240, height / 185);
  const x = position.endsWith('right') ? width - 78 * unit : 7 * unit;
  const y = position.startsWith('bottom') ? height - 18 * unit : 7 * unit;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 1.5 * unit;
  ctx.strokeStyle = 'rgba(35,15,5,.6)';
  ctx.lineWidth = .45;
  function segment(x, y, w, h) {
    ctx.strokeRect(x, y, w, h);
    ctx.fillRect(x, y, w, h);
  }
  for (const char of date) {
    if (char === '-') {
      segment(.75, 9, 1.5, 2);
      ctx.translate(4, 0);
    } else {
      for (const bar of digits[Number(char)]) segment(...bars[bar]);
      ctx.translate(8, 0);
    }
  }
  ctx.restore();
}
