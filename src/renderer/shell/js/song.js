// The owner's song. It starts with the asteroids after unlocking and plays while Golem is open. It waits while somebody talks, because the
// microphone would hear it, and it is gone the moment Golem locks. The file and its settings are kept by src/main/home/song.cjs.
import { h, fill, icon, call, run, toast, row, toggle, select } from './lib.js';
import { state, on, nav } from './state.js';
import { voiceState } from './voice.js';
import { live } from './john-call.js';
const MARK = 'golem-song', wait = new Set();
let song = { file: '' }, el = null, url = '', want = false, fade = 0, late = 0, loading = null, turn = 0, ours = false;
// Why it is quiet, in the order in which it is said.
const WHY = { frozen: 'while Golem is frozen', call: 'while you are on a call', voice: 'while somebody talks', anansi: 'while you talk to Anansi', video: 'for the video call', page: 'while a page in the Browser plays', away: 'while Golem is put away' };
const plays = () => want && !wait.size && !!song.file;

// ---- playing ----
// The whole song is fetched once, so it can start at once and nothing is read again while it plays.
async function load() {
  if (!song.file) return null; if (el) return el;
  return loading ||= (async () => {
    const mine = turn, r = await fetch('/_blob/' + song.file); if (!r.ok) throw new Error('The song is no longer in Golem. Pick it again.'); const b = await r.blob(); if (mine !== turn) return null;
    url = URL.createObjectURL(b); const a = new Audio(url); a.preload = 'auto'; a.loop = !!song.loop; a.volume = 0;
    a.onended = () => { want = false; a.currentTime = 0; draw(); }; a.onerror = () => { if (a !== el) return; want = false; drop(); toast('Golem cannot play that song. Try another file.', { bad: true }); draw(); };
    // The keys for music on the keyboard work too.
    a.onpause = () => { if (ours) { ours = false; return; } if (a === el && !a.ended && plays()) { want = false; draw(); } }; a.onplay = () => { ours = false; if (a === el && !plays()) { want = true; step(); } }; el = a; return a;
  })().finally(() => { loading = null; });
}
function drop() { turn++; clearInterval(fade); clearTimeout(late); fade = late = 0; const a = el; el = null; if (a) { a.pause(); a.removeAttribute('src'); } if (url) URL.revokeObjectURL(url); url = ''; }
// Louder or quieter within a moment. By the clock, because a window in the background gets fewer turns.
function glide(to, ms, then) { clearInterval(fade); const a = el, from = a.volume, at = performance.now(), go = () => { const t = Math.min(1, (performance.now() - at) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * t)); if (t === 1) { clearInterval(fade); fade = 0; then?.(); } }; fade = setInterval(go, 25); go(); }
// Brings the sound to where it should be: playing or silent.
const step = run(async () => {
  clearTimeout(late); draw(); if (!plays()) { if (el && !el.paused) glide(0, 180, () => { ours = true; el?.pause(); draw(); }); return; }
  const a = await load(); if (!a || a !== el || !plays()) return; if (a.paused) await a.play().catch(e => { if (e.name !== 'AbortError') throw e; }); if (a === el && plays()) glide(song.volume, 250); draw();
});
// Somebody talks: quiet at once. Afterwards it waits a moment, so it does not cut in between two sentences.
function hold(name, now) { if (wait.has(name) === !!now) return; if (now) wait.add(name); else wait.delete(name); clearTimeout(late); if (plays()) late = setTimeout(step, 1200); else step(); }
const talks = () => { hold('call', live.on); hold('voice', voiceState.on || voiceState.talk || !!voiceState.phase); };

// ---- after unlocking ----
export const armSong = () => { try { sessionStorage.setItem(MARK, String(Date.now())); } catch { /* then it stays quiet */ } };
let ready = null; const mark = () => { try { const t = +sessionStorage.getItem(MARK); sessionStorage.removeItem(MARK); return Date.now() - t < 15000; } catch { return false; } };
// Called in the moment in which the asteroids set off.
export async function startSong() { if (!ready || !await ready || !song.on || !song.file || state.locked) return; want = true; step(); }

// ---- the button at the top ----
export function toggleSong() {
  if (!song.file) { nav.go('settings/look'); return; } if (plays()) { want = false; step(); return; }
  for (const x of ['video', 'page']) wait.delete(x); const why = Object.keys(WHY).find(k => wait.has(k)); // the owner may want it over a page or a video call
  want = !(want && why); if (want && why) toast(`Your song is quiet ${WHY[why]}. It plays after that.`); step();
}
function draw() {
  const at = document.querySelector('#top .extra'); if (at) {
    let b = at.querySelector('.song'); if (!song.file) b?.remove(); else {
      if (!b) { b = h('button.icon.song', { onclick: toggleSong, oncontextmenu: e => { e.preventDefault(); nav.go('settings/look'); } }, icon('music')); at.prepend(b); }
      const now = plays(), why = want && Object.keys(WHY).find(k => wait.has(k)), label = now ? 'Pause your song' : 'Play your song'; b.classList.toggle('on', now); b.classList.toggle('waits', !!why); b.setAttribute('aria-label', label); b.title = why ? `Your song is quiet ${WHY[why]}` : `${label}: ${song.name}. Right-click for its settings.`;
    }
  }
  const b = document.querySelector('.song-try'); if (b) fill(b, plays() ? 'Pause' : 'Play');
}

// ---- Systems, Look ----
export function songGroup(root) {
  const box = h('section.group'), save = run(async patch => { Object.assign(song, await call('song:set', patch)); if (el) el.loop = !!song.loop; if (el && 'volume' in patch && plays()) glide(song.volume, 60); });
  const pick = run(async () => { const got = await call('song:pick'); if (!got) return; const was = want; drop(); want = false; Object.assign(song, got); show(); draw(); await load(); if (was) { want = true; step(); } });
  const show = () => fill(box, h('h2', 'Your song'), row('Song', song.file ? song.name : 'Pick an MP3 on this PC. It stays here, encrypted, and is not sent anywhere.', h('div.row', song.file && h('button.btn.sm.song-try', { onclick: toggleSong }, plays() ? 'Pause' : 'Play'), h('button.btn.sm', { class: song.file ? '' : 'primary', onclick: pick }, song.file ? 'Change' : 'Choose a song'), song.file && h('button.btn.sm', { onclick: run(async () => { want = false; drop(); Object.assign(song, await call('song:remove')); show(); draw(); }) }, 'Remove'))),
    song.file && [row('Start it when I unlock Golem', 'It begins with the asteroids, from the start of the song', toggle(song.on, v => save({ on: v }), 'Start it when I unlock Golem')),
      row('Song volume', '', h('input.song-volume', { type: 'range', min: 0, max: 100, value: Math.round(song.volume * 100), 'aria-label': 'Song volume', oninput: e => { song.volume = e.target.value / 100; if (el && plays()) glide(song.volume, 60); }, onchange: e => save({ volume: e.target.value / 100 }) })),
      row('When the song ends', '', select(song.loop ? 'again' : 'once', [['again', 'Play it again'], ['once', 'Stay quiet until I unlock again']], v => save({ loop: v === 'again' }), 'When the song ends')),
      h('p.muted.small.song-note', 'It goes quiet while you talk to Golem or Anansi, on calls, while a page in the Browser plays, and while Golem is frozen or put away. Locking ends it. If "Hey Golem" is on, loud music from your speakers can keep Golem from hearing you.')]);
  show(); root.append(box);
}
export function installSong() {
  const now = mark(); ready = call('song:get').then(({ wait: w, ...s }) => { song = s; for (const k of Object.keys(w)) hold(k, w[k]); draw(); if (now && song.on) load().catch(() => {}); return now; }).catch(() => false); // fetched before the asteroids come, so that it is there with them
  on('top-ready', draw); on('song-wait', w => { for (const k of Object.keys(w)) hold(k, w[k]); }); on('voice-state', talks); on('john-call', talks); on('frozen', cold => hold('frozen', cold)); on('video-call', () => hold('video', true)); hold('frozen', !!state.sentry?.frozen); talks();
  on('locked', () => { want = false; drop(); });
}
