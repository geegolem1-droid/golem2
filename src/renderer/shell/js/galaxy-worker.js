// Makes the pictures of the galaxy beside the window, so that typing and scrolling never wait for it. galaxy-home.js says who is where, what they do
// and from where you look; between two messages this turns, flies the spaceships and lets the dust drift by itself.
// The sky is drawn in large pixels. The suns, the planets and the ships are pixel pictures of their own, and those glide over it by parts of a dot
// of the screen: that is why they move evenly and still look like pixels.
import { RGB, START, eyes, bodies, prepare, backdrop, circles, hole, body, ship, tether, pointer, bend, bent } from './galaxy.js';
export const HOUR = 3600e3, FLY = 2.6, CAST = 0.9; // one turn, and in seconds: a ship arrives, its line reaches the planet
const ease = t => t * t * (3 - 2 * t), clamp = v => Math.max(0, Math.min(1, v)), soft = (from, to, k) => from === undefined ? to : from + (to - from) * k, INK = RGB.map(c => `rgb(${c})`);
const REST = { sky: 500, golem: 130, sun: 170, planet: 320 }; // how long each kind of picture lasts, in thousandths of a second
let ctx = null, set = null, view = START, fps = 0, timer = null, frame = 0, last = 0, glow = 0, loud = 0, moved = 0, sky = null, skyAt = 0, flying = false, told = false; const at = new Map(), pics = new Map(), scratch = new OffscreenCanvas(1, 1), sc = scratch.getContext('2d', { willReadFrequently: true });

// The small picture of a sun, a planet or a ship, with every one of its pixels already as large as on the screen.
function picture(id, tile) {
  const { dots } = set, img = new ImageData(tile.w, tile.h), d = img.data, cells = tile.cells; for (let i = 0, q = 0; i < cells.length; i++, q += 4) { const v = cells[i]; if (v === 255) continue; const c = RGB[v]; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255; }
  if (scratch.width < tile.w || scratch.height < tile.h) { scratch.width = Math.max(scratch.width, tile.w); scratch.height = Math.max(scratch.height, tile.h); } sc.clearRect(0, 0, tile.w, tile.h); sc.putImageData(img, 0, 0);
  let p = pics.get(id); const w = tile.w * dots, h = tile.h * dots; if (!p) { const c = new OffscreenCanvas(w, h); p = { c, g: c.getContext('2d') }; pics.set(id, p); } if (p.c.width !== w || p.c.height !== h) { p.c.width = w; p.c.height = h; } else p.g.clearRect(0, 0, w, h);
  p.g.imageSmoothingEnabled = false; p.g.drawImage(scratch, 0, 0, tile.w, tile.h, 0, 0, w, h); p.x = (tile.hw + 0.5) * dots; p.y = (tile.hh + 0.5) * dots; return p;
}
function draw(turning) {
  if (!ctx || !set) return; const now = Date.now(), k = clamp((now - last) / 350), time = set.still ? 100 : (now - set.zero) / 1000, { P, W, H, dots, q } = set, turn = now % HOUR / HOUR; last = now; glow = soft(glow, loud, clamp(k * 2));
  const w = Math.round(W * q), h = Math.round(H * q); if (ctx.canvas.width !== w || ctx.canvas.height !== h) { ctx.canvas.width = w; ctx.canvas.height = h; sky = null; pics.clear(); }
  const O = prepare(W, H, P), E = eyes(view, set.cx, set.cy); E.W = W; E.H = H; const list = bodies(set.agents, turn, E).sort((a, b) => b.w[2] - a.w[2]), by = new Map(list.map(b => [b.a.id, b]));

  // The sky with the dust.
  if (!sky || turning || now - skyAt > REST.sky) { if (!sky || sky.canvas.width !== O.w || sky.canvas.height !== O.h) { sky = new OffscreenCanvas(O.w, O.h).getContext('2d', { willReadFrequently: false }); sky.img = sky.createImageData(O.w, O.h); sky.img.data.fill(255); } const out = backdrop(O, E, { turn, time, cx: set.cx, cy: set.cy }), d = sky.img.data; for (let i = 0, j = 0; i < out.length; i++, j += 4) { const c = RGB[out[i]]; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; } sky.putImageData(sky.img, 0, 0); skyAt = now; }
  ctx.imageSmoothingEnabled = false; ctx.drawImage(sky.canvas, 0, 0, O.w * dots, O.h * dots);
  // The circles. Each has its pixels on the grid of its own sun and moves along with it.
  const dot = (x, y, gx, gy, c) => { if (INK[c] !== ctx.ink) { ctx.fillStyle = ctx.ink = INK[c]; } ctx.fillRect(Math.round(x * q - dots / 2) + gx * dots, Math.round(y * q - dots / 2) + gy * dots, dots, dots); }, ring = circles(list, E, turn, P); ctx.ink = ''; for (const c of ring) if (!c[5]) dot(c[0], c[1], c[2], c[3], c[4]);
  // Everybody, the ones far away first.
  ctx.imageSmoothingEnabled = true; const lay = (p, x, y) => ctx.drawImage(p.c, x * q - p.x, y * q - p.y), live = new Set();
  for (const b of list) {
    const { a, p } = b, kind = a.team === 'john' ? 'golem' : a.lead ? 'sun' : 'planet', reach = (kind === 'golem' ? 150 * E.zoom : b.R * 2.6) + 20, key = `${a.state} ${Math.round(b.R / P * 2)}`; live.add(a.id); if (p.x < -reach || p.y < -reach || p.x > W + reach || p.y > H + reach) continue;
    let pic = pics.get(a.id); if (!pic || turning || pic.key !== key || (now - pic.t > REST[kind] && !(set.still && pic.t))) { pic = picture(a.id, kind === 'golem' ? hole(E, P, time, glow, turning) : body(b, E, P, turn, time)); pic.t = now; pic.key = key; } lay(pic, p.x, p.y);
  }
  for (const c of ring) if (c[5]) dot(c[0], c[1], c[2], c[3], c[4]);
  // Where a ship or the end of a line belongs, reached softly when galaxy-home.js found a better place.
  const near = (id, v) => { const o = at.get(id), p = { x: soft(o?.x, v.x, k), y: soft(o?.y, v.y, k), seen: now }; at.set(id, p); return p; }; flying = false;
  for (const l of set.leads) { const b = by.get(l.id); if (!b) continue; const t = near('lead ' + l.id, l); for (const c of pointer(b, t.x, t.y, P)) dot(b.p.x, b.p.y, c[0], c[1], c[2]); }
  for (const s of set.ships) {
    const b = by.get(s.id), age = (now - s.from) / 1000, over = s.until ? (now - s.until) / 1000 : -1; if (!b || over > FLY + CAST) continue; const p = near(s.id, s), size = set.still ? 1 : over > 0 ? 1 - clamp((over - CAST) / FLY) : clamp(age / FLY), line = set.still ? 1 : over > 0 ? 1 - clamp(over / CAST) : clamp((age - FLY) / CAST);
    if (size < 1 || line < 1) flying = true; const u = 1 - ease(size), d = Math.hypot(p.x, p.y) || 1, dx = p.x + p.x / d * u * 90, dy = p.y + p.y / d * u * 60 - u * 40; if (line > 0) for (const c of tether(b, p.x, p.y, P, ease(line), time)) dot(b.p.x, b.p.y, c[0], c[1], c[2]); live.add('ship ' + s.id); lay(picture('ship ' + s.id, ship(size, dx > 0, time, s.seed)), b.p.x + dx, b.p.y + dy);
  }
  for (const [id, p] of at) if (p.seen !== now) at.delete(id); for (const id of pics.keys()) if (!live.has(id)) pics.delete(id); if (!told) { told = true; postMessage('ready'); }
}
// While you turn it, a picture for every one the screen shows. Otherwise at the pace galaxy-home.js asks for; 0: only when something changed.
const turned = () => { frame = 0; const t = performance.now(); draw(true); draw.cost = soft(draw.cost, performance.now() - t, 0.2); clearTimeout(timer); timer = setTimeout(rest, 140); };
// It stands still again: now the light round the black hole is worked out for exactly this height.
const rest = () => { if (set && !bent(eyes(view).up)) bend(eyes(view).up); draw(false); pics.delete('golem'); loop(); };
const loop = () => { clearTimeout(timer); if (!fps || !set) return; const t = performance.now(); draw(false); const pace = fps > 2 && flying ? 30 : fps; timer = setTimeout(loop, Math.max(8, 1000 / pace - (performance.now() - t))); };
onmessage = ({ data: m }) => {
  if (m.canvas) ctx = m.canvas.getContext('2d', { alpha: false }); if (m.loud !== undefined) loud = m.loud; if (m.fps !== undefined) fps = m.fps; if (m.set) set = m.set; if (m.cost) postMessage({ cost: draw.cost });
  if (m.view) { view = m.view; moved = Date.now(); if (!frame) frame = requestAnimationFrame(turned); return; }
  if (Date.now() - moved < 160) return; if (fps) { if (m.fps !== undefined) loop(); } else { clearTimeout(timer); if (m.set) { pics.clear(); draw(false); } }
};
