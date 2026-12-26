// Words in pixel letters that stay sharp. Each of the four Jersey fonts is drawn on a grid, so it is only used at the size where one square of the grid is
// one whole dot of the screen, or two or three. The words are drawn dot by dot: every dot is on or off, nothing is smeared, at every zoom of Windows.
const FACES = [[10, 1400 / 75], [15, 27], [20, 34], [25, 41]].flatMap(([caps, size]) => [1, 2, 3].map(k => ({ family: `"Jersey ${caps}"`, caps: caps * k, size: size * k, k, gap: caps === 10 ? k : 0 }))).sort((a, b) => a.caps - b.caps || a.k - b.k);
// The face whose capitals come closest to so many dots of the screen. Ten dots are the least that reads well.
export const face = dots => FACES.reduce((best, f) => Math.abs(f.caps - dots) < Math.abs(best.caps - dots) ? f : best);
const pen = new OffscreenCanvas(8, 8).getContext('2d', { willReadFrequently: true });
const use = f => { pen.font = `400 ${f.size}px ${f.family}, "Inter", sans-serif`; pen.letterSpacing = f.gap + 'px'; pen.fontKerning = 'none'; pen.textBaseline = 'alphabetic'; pen.textAlign = 'left'; };
export const wide = (text, f) => { use(f); return Math.ceil(pen.measureText(text).width - f.gap - 0.01); };
export const ready = () => Promise.all([10, 15, 20, 25].map(n => document.fonts.load(`20px "Jersey ${n}"`))).catch(() => {});
const EDGE = 2, tall = f => Math.round(f.caps * 1.3), rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

// Lines of words, one below the other and in the middle, with a dark edge around every letter. A line is { text, face, color }. The canvas keeps the dots.
export function paint(canvas, lines, dpr) {
  const widths = lines.map(l => wide(l.text, l.face)), w = Math.max(...widths) + EDGE * 2, gaps = lines.map((l, i) => i ? Math.round(l.face.caps * 0.55) : 0), h = lines.reduce((n, l, i) => n + gaps[i] + tall(l.face), 0) + EDGE * 2; pen.canvas.width = w; pen.canvas.height = h; let y = EDGE;
  lines.forEach((l, i) => { use(l.face); y += gaps[i]; pen.fillStyle = l.color; pen.fillText(l.text, Math.floor((w - widths[i]) / 2), y + l.face.caps); y += tall(l.face); });
  const img = pen.getImageData(0, 0, w, h), d = img.data, on = new Uint8Array(w * h), k = lines.map(l => rgb(l.color)); let row = EDGE; const of = new Uint8Array(h); lines.forEach((l, i) => { row += gaps[i]; of.fill(i, Math.max(0, row - 2)); row += tall(l.face); });
  for (let i = 0; i < on.length; i++) on[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let a = 0, c = [8, 9, 14]; if (on[i]) { a = 255; c = k[of[y]]; } else out: for (let v = -EDGE; v <= EDGE; v++) for (let u = -EDGE; u <= EDGE; u++) if (Math.abs(u) + Math.abs(v) <= EDGE + 1 && x + u >= 0 && x + u < w && y + v >= 0 && y + v < h && on[i + v * w + u]) { a = 235; break out; }
    d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = a;
  }
  canvas.width = w; canvas.height = h; canvas.style.width = w / dpr + 'px'; canvas.style.height = h / dpr + 'px'; canvas.getContext('2d').putImageData(img, 0, 0); return { w, h };
}
