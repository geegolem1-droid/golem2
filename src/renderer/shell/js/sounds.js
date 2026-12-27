// The sounds of the menus, buttons and switches: eight short ones of machined metal, made by code for Golem (src/renderer/assets/sounds).
// They play beside the owner's song without touching it, and are silent while somebody talks, on calls, and while Golem is locked, frozen or put away.
import { h, call, effects, row, toggle } from './lib.js';
import { state, on } from './state.js';
import { addSection, setPref } from './settings.js';
import { talking } from './song.js';
import { NAMES, MENUS, next, pressed, result } from './sound-rules.js';
const REST = 60000, buffers = {}; let ctx = null, loud = null, ready = null, last = null, tick = 0, idle = 0, video = 0, busy = false;
const level = () => state.prefs.menuVolume ?? 0.5, wanted = () => !!state.prefs.menuSounds && !state.locked && !document.hidden;
// A video call runs in the web browser. The helper online says within a minute that it is on, and when it is over.
const quiet = () => !wanted() || talking() || state.onCall || busy || Date.now() < video;

// Everything is decoded beforehand, so a click is heard at once.
function open() {
  if (ctx) return ready; const mine = ctx = new AudioContext({ latencyHint: 'interactive' }); loud = ctx.createGain(); loud.gain.value = level(); loud.connect(ctx.destination); rest();
  return ready = Promise.all(NAMES.map(async n => { if (!buffers[n]) buffers[n] = await mine.decodeAudioData(await (await fetch(`/assets/sounds/${n}.wav`)).arrayBuffer()); })).catch(() => {}); // without them Golem is only silent
}
function shut() { clearTimeout(idle); last = null; ctx?.close().catch(() => {}); ctx = loud = null; }
// While nothing happens, the loudspeaker is let go, because Windows would not sleep otherwise. The first move of the mouse brings it back.
function rest() { clearTimeout(idle); idle = setTimeout(() => ctx?.suspend().catch(() => {}), REST); }
let woke = 0; function wake() { if (!ctx) return; const now = performance.now(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); else if (now - woke < 5000) return; woke = now; rest(); }
function end(s, now) { if (!s || now - s.at > s.ms) return; if (now - s.at < 5) { s.out.disconnect(); return; } const t = ctx.currentTime; s.out.gain.setValueAtTime(1, t); s.out.gain.linearRampToValueAtTime(0, t + 0.008); s.src.stop(t + 0.01); }
export function play(name) {
  if (quiet() || !ctx || !buffers[name]) return; const now = performance.now(); if (!next(last, tick, name, now)) return; wake(); end(last, now);
  const src = ctx.createBufferSource(), out = ctx.createGain(); src.buffer = buffers[name]; src.connect(out).connect(loud); src.start(); if (name === 'hover') tick = now; last = { name, at: now, ms: src.buffer.duration * 1000, src, out };
}

// ---- what is heard ----
// The menus are drawn again all the time, and then a new button lies under a mouse that did not move. So only a mouse that moved counts.
let x = -1, y = -1; const moved = e => { const is = e.clientX !== x || e.clientY !== y; x = e.clientX; y = e.clientY; return is; };
function over(e) { if (!moved(e) || !e.isTrusted || e.pointerType === 'touch' || e.buttons) return; const b = e.target.closest?.(MENUS); if (b && !b.disabled && !b.contains(e.relatedTarget)) play('hover'); }
const click = e => { if (!e.isTrusted) return; const what = pressed(e.target); if (what) play(e.target.closest('[aria-haspopup="dialog"]') ? document.querySelector('.songs-pop') ? 'close' : 'open' : what); };
const change = e => { if (!e.isTrusted) return; if (e.target.matches?.('input[type="checkbox"]')) play(e.target.checked ? 'on' : 'off'); else if (e.target.matches?.('select')) play('click'); };

// ---- Systems, Menu sounds ----
function page(root) {
  const volume = v => { state.prefs.menuVolume = v; if (loud) loud.gain.value = v; };
  const slider = h('input.song-volume', { type: 'range', min: 0, max: 100, value: Math.round(level() * 100), 'aria-label': 'Menu sound volume', oninput: e => volume(e.target.value / 100), onchange: e => { volume(e.target.value / 100); play('click'); setPref({ menuVolume: e.target.value / 100 }); } });
  root.append(h('section.group', row('Menu sounds', 'Machined metal, for menus, buttons and switches', toggle(state.prefs.menuSounds, async v => { await setPref({ menuSounds: v }); if (v) { await open(); play('on'); } }, 'Menu sounds')), row('Menu sound volume', '', slider),
    h('p.muted.small.song-note', 'They play over your song without stopping it. They are silent while you talk to Golem or Anansi, while Golem reads aloud, on calls, and while Golem is locked or frozen.')));
}
export function installSounds() {
  addSection('sounds', 'Menu sounds', 'speaker', page);
  for (const [type, fn] of [['pointerover', over], ['pointermove', moved], ['pointermove', wake], ['pointerdown', wake], ['keydown', wake], ['click', click], ['change', change]]) addEventListener(type, fn, { capture: true, passive: true });
  effects.sound = (name, text) => { if (name !== 'done' || result(text)) play(name); };
  const fit = () => { if (!wanted()) shut(); else { open(); if (loud) loud.gain.value = level(); } }; on('prefs', fit); on('locked', shut); addEventListener('visibilitychange', fit); fit();
  const calls = st => { const now = !!st?.calls?.busy; if (busy && !now) video = 0; busy = now; }; on('texts', calls); on('video-call', () => { video = Date.now() + 150000; }); call('texts:state').then(calls).catch(() => {});
}
