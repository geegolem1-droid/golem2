// The notch at the top of the window. It is put away completely while nobody talks, and comes out a little while you, Golem or an agent does.
// Its outline is drawn as one shape, so that it can grow out of the edge of the window like a drop and go back in.
import { h, fill, icon, still } from './lib.js';

const TALL = 42, SWELL = 5, SHOULDER = 13, ROUND = 19, NS = 'http://www.w3.org/2000/svg';
const svg = (tag, set, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(set)) el.setAttribute(k, v); el.append(...kids); return el; };
// The shape: flat against the window above, with a soft shoulder on both sides, round below.
export function outline(w, tall) {
  if (tall < 0.5) return ''; const s = Math.min(SHOULDER, tall / 2), r = Math.min(ROUND, tall - s, w / 2 - 1), a = SHOULDER, b = SHOULDER + w, n = x => +x.toFixed(2);
  return `M${n(a - s)} -2V0Q${a} 0 ${a} ${n(s)}V${n(tall - r)}Q${a} ${n(tall)} ${n(a + r)} ${n(tall)}H${n(b - r)}Q${n(b)} ${n(tall)} ${n(b)} ${n(tall - r)}V${n(s)}Q${n(b)} 0 ${n(b + s)} 0V-2Z`;
}
let el = null, row = null, bars = null, edge = [], art = null, frame = 0, last = 0, out = false, level = 0, w = { at: 0, v: 0, to: 0 }, tall = { at: 0, v: 0, to: 0 };

function make() {
  bars = h('span.meter', { 'aria-hidden': 'true' }, Array.from({ length: 5 }, () => h('i'))); row = h('div.notch-row');
  edge = [svg('path', { fill: 'url(#notch-steel)' }), svg('path', { class: 'notch-rim', fill: 'none' })];
  art = svg('svg', { 'aria-hidden': 'true', class: 'notch-shape' }, svg('defs', {}, svg('linearGradient', { id: 'notch-steel', x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: 0, class: 'top' }), svg('stop', { offset: 1, class: 'low' }))), ...edge);
  el = h('div', { role: 'region', 'aria-label': 'Talking to Golem' }, art, row); el.id = 'voice'; document.body.append(el); w = { at: 0, v: 0, to: 0 }; tall = { at: 0, v: 0, to: 0 };
}
// What is in it decides how wide it is, within what the bar at the top has room for.
const room = () => Math.max(190, Math.min(460, innerWidth - 470));
function measure() { row.style.width = 'max-content'; row.style.maxWidth = room() + 'px'; w.to = Math.ceil(row.offsetWidth) + 1; row.style.width = ''; const t = row.querySelector('.words'); t?.classList.toggle('long', w.to >= room()); if (!w.at) w.at = Math.max(60, w.to * 0.55); }
function draw() {
  const d = outline(w.at, Math.max(0, tall.at)); for (const p of edge) p.setAttribute('d', d); const box = w.at + SHOULDER * 2, high = Math.max(0, tall.at);
  art.setAttribute('width', box); art.setAttribute('height', high + 2); el.style.width = box + 'px'; el.style.height = high + 'px'; row.style.opacity = Math.max(0, Math.min(1, (high - 16) / 20));
}
const pull = (s, dt, stiff, damp) => { s.v += ((s.to - s.at) * stiff - s.v * damp) * dt; s.at += s.v * dt; }, rests = s => Math.abs(s.to - s.at) < 0.3 && Math.abs(s.v) < 4;
function move(now) {
  frame = 0; if (!el) return; const dt = Math.min(0.04, (now - (last || now - 16)) / 1000); last = now; tall.to = out ? TALL + SWELL * level : 0;
  if (still()) { w.at = w.to; tall.at = tall.to; w.v = tall.v = 0; } else for (let i = 0; i < 4; i++) { pull(w, dt / 4, 190, 21); pull(tall, dt / 4, out ? 240 : 300, out ? 19 : 34); }
  if (!out && tall.at < 0.6) { el.remove(); el = null; last = 0; return; }
  const quiet = rests(w) && rests(tall); if (quiet) { w.at = w.to; tall.at = tall.to; } draw(); if (quiet) { last = 0; return; } frame = requestAnimationFrame(move);
}
const go = () => { if (!frame && el) frame = requestAnimationFrame(move); };

// who: 'mine' while the owner talks, 'theirs' while Golem or an agent does, 'wait' in between.
export function showNotch({ who, text, mic, note, strip, done, stop, stopLabel = 'Stop' }) {
  if (!el) make(); out = true; el.className = ['notch', who, mic ? 'open' : ''].filter(Boolean).join(' '); if (who === 'wait') setLevel(0);
  const words = h('span.words', h('bdi', text)); words.title = text;
  const keep = document.activeElement?.closest?.('#voice') && document.activeElement.getAttribute('aria-label');
  fill(row, mic && h('i.mic-on', { title: 'The microphone is open' }), bars, words, note && h('span.muted.small.notch-note', note), strip, done && h('button.icon', { title: 'Done', 'aria-label': 'Done', onclick: done }, icon('check', 17)), stop && h('button.icon', { title: stopLabel, 'aria-label': stopLabel, onclick: stop }, icon('close', 17)));
  if (keep) row.querySelector(`[aria-label="${CSS.escape(keep)}"]`)?.focus(); measure(); go();
}
export function hideNotch() { if (!el || !out) return; out = false; level = 0; el.className = 'notch away'; for (const b of row.querySelectorAll('button')) b.disabled = true; go(); }
// 0 is silence, 1 is loud. The bars follow, and the notch comes out a touch more.
export function setLevel(x) { level = Math.max(0, Math.min(1, x || 0)); if (!el) return; el.style.setProperty('--level', level.toFixed(3)); if (out) go(); }
addEventListener('resize', () => { if (el && out) { measure(); go(); } });
