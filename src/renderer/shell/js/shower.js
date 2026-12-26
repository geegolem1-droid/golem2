// Asteroids after unlocking: three big ones knock the lock screen out of the way, and a shower follows. It is only drawn: it covers nothing
// that can be pressed, holds nothing up, and is gone after about two seconds. With Less movement it does not play.
import { h, icon, still } from './lib.js';
const MARK = 'golem-unlocked', LONG = 2100, GOLD = ['#f3d28a', '#d4b072', '#ffe6b0'], ROCK = ['#c3c7ce', '#8f949d', '#6c7079'], HITS = [300, 420, 540], WAY = { x: -0.55, y: 0.835 };
// Set right after the PIN was right. The window then opens again, and the mark is used up there. It also keeps the colours and the text size,
// so that the lock screen can stand there again before anything is loaded.
export const arm = () => { const r = document.documentElement; try { sessionStorage.setItem(MARK, JSON.stringify({ t: Date.now(), theme: r.dataset.theme, accent: r.dataset.accent, size: r.style.fontSize, still: still() })); } catch { /* then there is no shower */ } };
export function armed() {
  try { const m = JSON.parse(sessionStorage.getItem(MARK)), r = document.documentElement; sessionStorage.removeItem(MARK); if (!m || m.still || !(Date.now() - m.t < 15000)) return false; r.dataset.theme = m.theme; r.dataset.accent = m.accent; r.style.fontSize = m.size; return true; } catch { return false; }
}
// The small rocks: each has its start, its way, its size and when it sets off, as parts of the window. They all come from the upper right.
export function rocks(n, R = Math.random) {
  return Array.from({ length: n }, () => { const gold = R() < 0.45; return { x: 0.25 + R() * 1.05, y: -0.12 - R() * 0.25, wait: R() * 0.55, time: 0.38 + R() * 0.16, way: 1.15 + R() * 0.35, lean: 0.62 + R() * 0.12, size: 2 + R() * R() * 5, color: (gold ? GOLD : ROCK)[Math.floor(R() * 3)], tail: gold ? 1 : 0.45, turn: (R() - 0.5) * 9, shape: Array.from({ length: 8 }, () => 0.68 + R() * 0.32) }; });
}
// Where a big rock is after t: straight at its mark, there at the time of the hit, and then on, slower and thrown a little to the side.
export function aim(to, hit, tall, t) {
  const speed = (to.y + tall * 0.2) / WAY.y / hit, d = (t - hit) * speed; return d < 0 ? { x: to.x + d * WAY.x, y: to.y + d * WAY.y } : { x: to.x + d * WAY.x * 0.75, y: to.y + d * WAY.y * 0.42 };
}
// The way of one knocked-off piece, as frames: away with the rock, turning, and falling faster and faster until it is out of the window.
export function flight(piece, at, tall, R = Math.random) {
  const off = Math.max(-1, Math.min(1, (piece.x - at.x) / 160)), vx = WAY.x * (0.35 + R() * 0.4) + off * 0.3, vy = -0.1 - R() * 0.35, turn = (R() - 0.5) * 620, frames = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, ms = t * 950; frames.push({ transform: `translate(${(vx * ms).toFixed(1)}px,${(vy * ms + 0.0013 * tall / 900 * ms * ms).toFixed(1)}px) rotate(${(turn * t).toFixed(1)}deg)`, opacity: t < 0.6 ? 1 : +((1 - t) / 0.4).toFixed(2) }); } return frames;
}
// A picture of the lock screen over the app that is already open. Nothing in it can be pressed, and it never stays: after five seconds it is gone in any case.
export function cover() {
  if (still() || document.hidden || document.querySelector('.knock')) return null; const root = document.documentElement.classList, word = t => h('span.word', [...t].map(c => h('span.bit', c)));
  const box = h('div.knock.night', { 'aria-hidden': 'true' }, h('div.knock-in', h('span.mark.bit', icon('lock', 30)), h('h1', word('Golem'), ' ', word('is'), ' ', word('locked')), h('span.input.bit', '••••'), h('span.btn.primary.bit', 'Unlock'))); box.inert = true;
  document.body.append(box); root.add('under'); const show = () => root.remove('under'), end = () => { clearTimeout(late); show(); box.remove(); }, late = setTimeout(end, 5000); return { box, show, end };
}
export function shower(lock) {
  if (still() || document.hidden || document.querySelector('.shower')) { lock?.end(); return null; } const cv = document.createElement('canvas'), c = cv.getContext('2d'), dpr = Math.min(1.5, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (!c || !W || !H) { lock?.end(); return null; }
  cv.className = 'shower'; cv.setAttribute('aria-hidden', 'true'); cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); document.body.append(cv); const all = rocks(Math.round(Math.min(46, 20 + W * H / 60000))), big = [], dust = [], R = Math.random; let frame = 0, open = false;
  if (lock) {
    const mid = el => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, bits = [...lock.box.querySelectorAll('.bit')].map(el => ({ el, ...mid(el) })), marks = ['.mark', 'h1', '.btn'].map((s, i) => ({ ...mid(lock.box.querySelector(s)), hit: HITS[i] }));
    marks.forEach((m, i) => { big.push({ ...m, size: [30, 44, 34][i] * Math.min(1, H / 700), gold: i === 1, turn: (i % 2 ? -1 : 1) * 2.6, shape: Array.from({ length: 11 }, () => 0.8 + R() * 0.2), pits: Array.from({ length: 5 }, () => [R() * 6.28, 0.2 + R() * 0.5, 0.1 + R() * 0.14]) }); for (let k = 0; k < 16; k++) { const a = Math.atan2(WAY.y * 0.6, WAY.x) + (R() - 0.5) * 3.4, v = 0.15 + R() * 0.6; dust.push({ x: m.x, y: m.y, hit: m.hit, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 1.5 + R() * 3, color: (k % 2 ? GOLD : ROCK)[k % 3], life: 350 + R() * 350 }); } });
    for (const b of bits) { const i = b.el.classList.contains('mark') ? 0 : b.el.closest('h1') ? 1 : 2, m = marks[i], far = i === 1 ? Math.max(0, (m.x - b.x) + 70) * 0.35 : b.el.classList.contains('btn') ? 0 : 40; b.el.animate(flight(b, m, H), { duration: 950, delay: m.hit + far, fill: 'both', easing: 'linear' }); }
  }
  const began = performance.now(), end = () => { cancelAnimationFrame(frame); clearTimeout(late); lock?.end(); cv.remove(); }, late = setTimeout(end, LONG + 1500); // also when no frame is drawn any more
  const tail = (x, y, tx, ty, wide, color, a) => { const g = c.createLinearGradient(x, y, tx, ty); g.addColorStop(0, color); g.addColorStop(1, 'rgba(212,176,114,0)'); c.globalAlpha = a; c.strokeStyle = g; c.lineCap = 'round'; c.lineWidth = wide; c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke(); };
  const stone = (shape, size) => { c.beginPath(); shape.forEach((s, i) => { const w = i / shape.length * Math.PI * 2; c.lineTo(Math.cos(w) * size * s, Math.sin(w) * size * s); }); c.closePath(); };
  const draw = now => {
    const ms = now - began, t = ms / LONG; if (t >= 1 || document.hidden || still()) { end(); return; } c.clearRect(0, 0, W, H); const fade = t > 0.8 ? (1 - t) / 0.2 : 1; if (lock && !open && ms >= HITS[0]) { open = true; lock.show(); }
    for (const r of all) {
      const p = (t - r.wait) / r.time; if (p <= 0 || p >= 1) continue; const go = p * (0.6 + 0.4 * p) * r.way * H * 1.25, x = r.x * W - go * r.lean, y = r.y * H + go, a = fade * Math.min(1, p * 5) * Math.min(1, (1 - p) * 4), long = (40 + r.size * 13) * r.tail * Math.min(1, p * 3), k = Math.hypot(r.lean, 1);
      tail(x, y, x + long * r.lean / k, y - long / k, Math.max(1, r.size * 0.8), r.color, a * 0.55); c.globalAlpha = a; c.fillStyle = r.color; if (r.size < 4) { c.fillRect(x - r.size / 2, y - r.size / 2, r.size, r.size); continue; } c.save(); c.translate(x, y); c.rotate(r.turn * p); stone(r.shape, r.size); c.fill(); c.restore();
    }
    for (const d of dust) { const q = ms - d.hit; if (q <= 0 || q >= d.life) continue; c.globalAlpha = 1 - q / d.life; c.fillStyle = d.color; c.fillRect(d.x + d.vx * q, d.y + d.vy * q + 0.0007 * q * q, d.size, d.size); }
    for (const b of big) {
      const { x, y } = aim(b, b.hit, H, ms), q = ms - b.hit, a = q > 260 ? Math.max(0, 1 - (q - 260) / 340) : 1; if (!a || y < -b.size * 6) continue; const long = b.size * (q > 0 ? 2.2 : 6);
      if (q > 0 && q < 170) { const f = q / 170, g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, 40 + 110 * f); g.addColorStop(0, '#fff3d0'); g.addColorStop(1, 'rgba(243,210,138,0)'); c.globalAlpha = (1 - f) * 0.75; c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, 40 + 110 * f, 0, 7); c.fill(); }
      tail(x, y, x - WAY.x * long, y - WAY.y * long, b.size * 1.5, b.gold ? '#f3d28a' : '#d9c08f', a * 0.5); c.globalAlpha = a; c.save(); c.translate(x, y);
      const g = c.createRadialGradient(b.size * 0.45, -b.size * 0.5, b.size * 0.1, 0, 0, b.size * 1.15); if (b.gold) { g.addColorStop(0, '#ffe9b8'); g.addColorStop(0.45, '#b98f4a'); g.addColorStop(1, '#2d2110'); } else { g.addColorStop(0, '#eef0f4'); g.addColorStop(0.45, '#83878f'); g.addColorStop(1, '#1b1d21'); }
      const w = b.turn * ms / 1000; c.fillStyle = g; c.beginPath(); b.shape.forEach((s, i) => { const v = i / b.shape.length * Math.PI * 2 + w; c.lineTo(Math.cos(v) * b.size * s, Math.sin(v) * b.size * s); }); c.closePath(); c.fill(); // the light stays where it is while the rock turns
      c.fillStyle = '#0a0b0d'; c.globalAlpha = a * 0.3; for (const [v, far, wide] of b.pits) { c.beginPath(); c.arc(Math.cos(v + w) * b.size * far, Math.sin(v + w) * b.size * far, b.size * wide, 0, 7); c.fill(); } c.restore();
    }
    frame = requestAnimationFrame(draw);
  }; frame = requestAnimationFrame(draw); return end;
}
// For the See it button: the lock screen stands there for a moment, and then they come.
export function tryShower() { const lock = cover(); if (lock) setTimeout(() => shower(lock), 600); }
