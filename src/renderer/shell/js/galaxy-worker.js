// Makes the pictures of the galaxy beside the window, so that typing and scrolling never wait for it. galaxy-home.js says who is where and what they do;
// between two messages this turns, flies the spaceships and lets the dust drift by itself, at the pace that galaxy-home.js asks for.
import { pixels, RGB } from './galaxy.js';
export const HOUR = 3600e3, FLY = 2.6, CAST = 0.9; // one turn, and in seconds: a ship arrives, its line reaches the planet
const ease = t => t * t * (3 - 2 * t), clamp = v => Math.max(0, Math.min(1, v)), soft = (from, to, k) => from === undefined ? to : from + (to - from) * k;
let ctx = null, img = null, set = null, fps = 0, timer = null, last = 0, glow = 0, loud = 0; const at = new Map();
function draw() {
  if (!ctx || !set) return; const now = Date.now(), k = clamp((now - last) / 900), time = (now - set.zero) / 1000; last = now; glow = soft(glow, loud, clamp(k * 5));
  // Where a ship or the end of a line belongs, reached softly when galaxy-home.js found a better place.
  const near = (key, v) => { const o = at.get(key), p = { x: soft(o?.x, v.x, k), y: soft(o?.y, v.y, k), seen: now }; at.set(key, p); return p; }, ships = [], flying = [];
  for (const s of set.ships) {
    const age = (now - s.from) / 1000, over = s.until ? (now - s.until) / 1000 : -1; if (over > FLY + CAST) continue; const p = near(s.id, s), size = set.still ? 1 : over > 0 ? 1 - clamp((over - CAST) / FLY) : clamp(age / FLY), line = set.still ? 1 : over > 0 ? 1 - clamp(over / CAST) : clamp((age - FLY) / CAST);
    if (size < 1 || line < 1) flying.push(s.id); const u = 1 - ease(size), d = Math.hypot(p.x, p.y) || 1; ships.push({ id: s.id, seed: s.seed, line: ease(line), size, dx: p.x + p.x / d * u * 90, dy: p.y + p.y / d * u * 60 - u * 40 });
  }
  const leads = set.leads.map(l => ({ id: l.id, ...near('lead ' + l.id, l) })); for (const [key, p] of at) if (p.seen !== now) at.delete(key);
  const { w, h, out } = pixels(set.W, set.H, { ...set, turn: now % HOUR / HOUR, time: set.still ? 100 : time, ships, leads, glow }); if (ctx.canvas.width !== w || ctx.canvas.height !== h || !img) { ctx.canvas.width = w; ctx.canvas.height = h; img = ctx.createImageData(w, h); img.data.fill(255); }
  const d = img.data; for (let i = 0, q = 0; i < out.length; i++, q += 4) { const c = RGB[out[i]]; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; } ctx.putImageData(img, 0, 0); if (!draw.done) { draw.done = true; postMessage('ready'); } draw.fast = flying.length > 0;
}
// fps 0: stand still, and draw only when something changed.
const loop = () => { clearTimeout(timer); if (!fps || !set) return; const t = performance.now(); draw(); const pace = fps > 2 && draw.fast ? 24 : fps; timer = setTimeout(loop, Math.max(8, 1000 / pace - (performance.now() - t))); };
onmessage = ({ data: m }) => {
  if (m.canvas) ctx = m.canvas.getContext('2d', { alpha: false }); if (m.loud !== undefined) loud = m.loud;
  if (m.fps !== undefined) fps = m.fps; if (m.set) { set = m.set; if (!fps) draw(); } if (fps) { if (m.set || m.fps !== undefined) loop(); } else clearTimeout(timer);
};
