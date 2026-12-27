// The owner's songs. One starts with the asteroids after unlocking and plays while Golem is open; each unlock brings the next. It waits while
// somebody talks, because the microphone would hear it, and it is gone the moment Golem locks. The list is kept by src/main/home/song.cjs.
import { h, fill, icon, iconBtn, call, run, toast, row, toggle, select, promptBox, plural, effects } from './lib.js';
import { state, on, emit, nav } from './state.js';
import { addSection } from './settings.js';
import { voiceState } from './voice.js';
import { live } from './john-call.js';
const MARK = 'golem-song', wait = new Set(), broken = new Set();
let songs = { list: [], at: '' }, el = null, want = false, late = 0, loading = null, turn = 0;
// Why it is quiet, in the order in which it is said.
const WHY = { frozen: 'while Golem is frozen', call: 'while you are on a call', voice: 'while somebody talks', anansi: 'while you talk to Anansi', video: 'for the video call', page: 'while a page in the Browser plays', away: 'while Golem is put away' };
const cur = () => songs.list.find(s => s.id === songs.at) || null, plays = () => want && !wait.size && !!cur(), why = () => want ? Object.keys(WHY).find(k => wait.has(k)) || '' : '';
const again = () => songs.end === 'again' || (songs.end === 'next' && songs.list.length < 2), full = s => s.artist ? `${s.title}, ${s.artist}` : s.title;

// ---- playing ----
// A song is fetched once as a whole, so it can start at once and nothing is read again while it plays.
async function load() {
  const s = cur(); if (!s) return null; if (el?.song === s.id) return el; if (loading?.song === s.id) return loading; drop(); const mine = turn;
  const job = (async () => {
    const r = await fetch('/_blob/' + s.id); if (!r.ok) throw new Error('That song is no longer in Golem.'); const b = await r.blob(); if (mine !== turn) return null;
    const a = new Audio(URL.createObjectURL(b)); Object.assign(a, { song: s.id, preload: 'auto', loop: again(), volume: 0 });
    a.onended = () => { if (a !== el) return; if (songs.end === 'next') { go(1); return; } want = false; a.currentTime = 0; draw(); };
    a.onerror = () => { if (a === el) bad(s); };
    // The keys for music on the keyboard work too.
    a.onpause = () => { if (a.ours) { a.ours = false; return; } if (a === el && !a.ended && plays()) { want = false; draw(); } }; a.onplay = () => { a.ours = false; if (a === el && !plays()) { want = true; step(); } }; el = a; return a;
  })(); loading = job; job.song = s.id; try { return await job; } finally { if (loading === job) loading = null; }
}
// Lets go of the song that is loaded, at once or within a moment.
function drop(soft) { turn++; clearTimeout(late); const a = el; el = null; if (!a) return; const end = () => { clearInterval(a.fade); a.pause(); URL.revokeObjectURL(a.src); a.removeAttribute('src'); }; if (soft && !a.paused) glide(a, 0, 260, end); else end(); }
// Louder or quieter within a moment. By the clock, because a window in the background gets fewer turns.
function glide(a, to, ms, then) { clearInterval(a.fade); const from = a.volume, at = performance.now(), go = () => { const t = Math.min(1, (performance.now() - at) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * t)); if (t === 1) { clearInterval(a.fade); then?.(); } }; a.fade = setInterval(go, 25); go(); }
// A song that cannot be played is passed over.
function bad(s) { broken.add(s.id); drop(); toast(`Golem cannot play "${s.title}".`, { bad: true }); const was = want, next = songs.list.length > 1 && songs.list.some(x => !broken.has(x.id)); if (was && next) go(1); else { want = false; draw(); } }
// Brings the sound to where it should be: playing or silent.
const step = run(async () => {
  clearTimeout(late); draw(); if (!plays()) { const a = el; if (a && !a.paused) glide(a, 0, 180, () => { a.ours = true; a.pause(); draw(); }); return; }
  let a; try { a = await load(); } catch (e) { if (cur()) bad(cur()); else throw e; return; } if (!a || a !== el || !plays()) return;
  if (a.paused) try { await a.play(); } catch (e) { if (e.name === 'AbortError' || a !== el || e.name === 'NotSupportedError') return; throw e; } if (a !== el || !plays()) return; glide(a, songs.volume, 250); keysKnow(); draw();
});
// What Windows shows beside its volume, and the keys for the next and the last song.
function keysKnow() { const m = navigator.mediaSession, s = cur(); if (m && s) { m.metadata = new MediaMetadata({ title: s.title, artist: s.artist || 'Golem' }); const many = songs.list.length > 1; m.setActionHandler('nexttrack', many ? () => go(1) : null); m.setActionHandler('previoustrack', many ? () => go(-1) : null); } }
// The list as the main part has it now. Another song under way takes over from the one before.
function take({ wait: w, ...v }) { songs = v; if (w) for (const k of Object.keys(w)) hold(k, w[k]); if (el && el.song !== songs.at) drop(true); if (el) el.loop = again(); if (!cur()) want = false; emit('songs-shown'); if (want) step(); else draw(); }
const go = run(async by => take(await call('song:step', { by }))), play = run(async id => { if (id === songs.at) { toggleSong(); return; } broken.delete(id); release(); const v = await call('song:pick', { id }); want = true; take(v); held(); });
const save = run(async patch => { take(await call('song:set', patch)); });
// Somebody talks: quiet at once. Afterwards it waits a moment, so it does not cut in between two sentences.
function hold(name, now) { if (wait.has(name) === !!now) return; if (now) wait.add(name); else wait.delete(name); clearTimeout(late); if (plays()) late = setTimeout(step, 1200); else step(); }
const talks = () => { hold('call', live.on); hold('voice', voiceState.on || voiceState.talk || !!voiceState.phase); };
const release = () => { for (const x of ['video', 'page']) wait.delete(x); }; // the owner may want it over a page or a video call
const held = () => { if (why()) toast(`Your song is quiet ${WHY[why()]}. It plays after that.`); };
function volume(v, done) { songs.volume = v; if (el && plays()) glide(el, v, 60); if (done) save({ volume: v }); }

// For the menu sounds: somebody talks, or Golem is frozen.
export const talking = () => ['frozen', 'call', 'voice', 'anansi'].some(k => wait.has(k));

// ---- after unlocking ----
export const armSong = () => { try { sessionStorage.setItem(MARK, String(Date.now())); } catch { /* then it stays quiet */ } };
let ready = null; const mark = () => { try { const t = +sessionStorage.getItem(MARK); sessionStorage.removeItem(MARK); return Date.now() - t < 15000; } catch { return false; } };
// Called in the moment in which the asteroids set off.
export async function startSong() { if (!ready || !await ready || !songs.on || !cur() || state.locked) return; want = true; step(); }
export function toggleSong() { if (!cur()) { nav.go('settings/songs'); return; } if (plays()) { want = false; step(); return; } release(); want = !why(); held(); step(); }

// ---- adding ----
let adding = false;
const told = r => { if (!r) return; if (r.view) take(r.view); const bits = [r.added && `${plural(r.added, 'song')} added.`, r.same && `${r.same === 1 ? 'One was' : r.same + ' were'} in the list already.`, r.bad.length && `${r.bad.length === 1 ? `"${r.bad[0].name}" is left out: ${r.bad[0].why}.` : `${r.bad.length} files are left out, like "${r.bad[0].name}": ${r.bad[0].why}.`}`].filter(Boolean); toast(bits.join(' ') || 'There are no songs in there. Golem plays MP3, M4A, WAV and OGG.', { bad: !r.added && !r.same, ms: r.bad.length ? 9000 : 3500 }); };
const busy = fn => run(async (...a) => { if (adding) return; adding = true; emit('songs-shown'); try { told(await fn(...a)); } finally { adding = false; emit('songs-shown'); } });
const add = busy(folder => call('song:add', folder === true ? { folder: true } : {}));
const drops = busy(async files => { const r = { added: 0, same: 0, bad: [] }; for (const f of files) try { if (f.size > 60 * 1048576) throw new Error('larger than 60 MB'); const { got, view } = await call('song:drop', { name: f.name, data: await f.arrayBuffer() }); r[got]++; take(view); } catch (e) { r.bad.push({ name: f.name, why: e.name === 'NotFoundError' || e.name === 'NotReadableError' ? 'could not be read' : e.message }); } return r; });
const addButtons = small => [h('button.btn', { class: `${small ? 'sm' : ''} ${songs.list.length ? '' : 'primary'}`, disabled: adding, onclick: () => add() }, adding ? 'Adding…' : 'Add songs'), h('button.btn', { class: small ? 'sm' : '', disabled: adding, onclick: () => add(true) }, 'Add a folder')];

// ---- the control at the top ----
// Pause, the name, and the next song. The name opens the list.
const slider = () => h('input.song-volume', { type: 'range', min: 0, max: 100, value: Math.round((songs.volume ?? 0.4) * 100), 'aria-label': 'Song volume', oninput: e => volume(e.target.value / 100), onchange: e => volume(e.target.value / 100, true) });
const choice = (label, value, options, set) => h('div.seg', { role: 'group', 'aria-label': label }, options.map(([v, t]) => h('button', { class: v === value ? 'on' : '', 'aria-pressed': String(v === value), onclick: () => set(v) }, t)));
const ENDS = [['again', 'Loop it'], ['next', 'Play the next'], ['once', 'Stop']], line = s => h('span.song-name', h('span', s.title), s.artist && h('span.muted.small', s.artist));
let pop = null;
function draw() {
  const at = document.querySelector('#top .extra'), s = cur(), now = plays(), w = why(); if (at) {
    let b = at.querySelector('.songbar'); if (!b) { b = h('div.songbar', { role: 'group', 'aria-label': 'Your songs' }); at.prepend(b); }
    const key = JSON.stringify([s, now, w, songs.list.length > 1]); if (b.dataset.key !== key) {
      const was = b.contains(document.activeElement) ? document.activeElement.dataset.part : ''; b.dataset.key = key; b.classList.toggle('waits', !!w);
      fill(b, s && h('button.icon', { 'data-part': 'play', class: now ? 'on' : '', 'aria-label': now ? 'Pause your song' : 'Play your song', title: w ? `Quiet ${WHY[w]}` : now ? 'Pause' : 'Play', onclick: toggleSong }, icon(now ? 'pause' : 'play', 16)),
        h('button.song-open', { 'data-part': 'open', 'aria-haspopup': 'dialog', 'aria-label': s ? `Your songs: ${full(s)}` : 'Your songs', title: s ? full(s) : 'Your songs', onclick: e => open(e.currentTarget) }, s ? h('span', s.title) : null, icon(s ? 'down' : 'music', s ? 13 : 18)),
        songs.list.length > 1 && h('button.icon', { 'data-part': 'next', 'aria-label': 'Next song', title: 'Next song', onclick: () => go(1) }, icon('next', 16))); if (was) b.querySelector(`[data-part=${was}]`)?.focus();
    }
  }
  pop?.draw(); emit('song-now');
}
const songLine = (s, ...more) => { const mine = s.id === songs.at; return h('div.song-line', { class: mine ? 'on' : '' }, h('button.song-pick', { 'aria-current': mine ? 'true' : null, 'aria-label': `${mine && plays() ? 'Pause' : 'Play'} ${full(s)}`, onclick: () => play(s.id) }, h('span.song-ic', icon(mine && plays() ? 'pause' : 'play', 14)), line(s)), ...more); };
function open(from) {
  if (pop) { pop.close(); return; } document.querySelector('.popmenu')?.remove(); const box = h('div.popmenu.songs-pop', { role: 'dialog', 'aria-label': 'Your songs' }), list = h('div.song-list'), foot = h('div.song-foot'), vol = h('div.row.song-loud', icon('speaker', 16), slider()); let shown = '';
  const draw = () => {
    if (!box.isConnected && shown) { close(); return; } const key = JSON.stringify([songs.list, songs.at, plays(), songs.end, adding]); if (key === shown) return; const top = list.scrollTop, first = !shown, at = document.activeElement, spot = box.contains(at) ? [...box.querySelectorAll('button')].indexOf(at) : -1; shown = key;
    vol.hidden = !songs.list.length; fill(list, songs.list.length ? songs.list.map(s => songLine(s)) : h('p.muted.small', 'Add the songs you want to hear in Golem. One starts each time you unlock.'));
    fill(foot, songs.list.length > 0 && h('div.song-end', h('span.muted.small', 'When it ends'), choice('When a song ends', songs.end, ENDS, v => save({ end: v }))), h('div.row', addButtons(true), h('span.grow'), h('button.btn.sm', { onclick: () => { close(); nav.go('settings/songs'); } }, 'Settings')));
    if (first) list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); else list.scrollTop = top; if (spot >= 0) box.querySelectorAll('button')[spot]?.focus();
  };
  const close = () => { box.remove(); pop = null; removeEventListener('pointerdown', off, true); removeEventListener('keydown', key, true); }, off = e => { if (!box.contains(e.target) && !e.target.closest?.('.song-open')) close(); };
  const key = e => { if (!box.isConnected) { close(); return; } if (e.key === 'Escape') { e.stopPropagation(); close(); document.querySelector('.song-open')?.focus(); } else if (['ArrowDown', 'ArrowUp'].includes(e.key) && document.activeElement?.closest('.song-list')) { e.preventDefault(); const all = [...list.querySelectorAll('.song-pick')]; all[(all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); } };
  box.append(list, vol, foot); pop = { draw, close }; draw(); document.body.append(box); const r = from.getBoundingClientRect(), b = box.getBoundingClientRect(); box.style.left = Math.max(8, Math.min(r.right - b.width / 2 - r.width / 2, innerWidth - b.width - 8)) + 'px'; box.style.top = r.bottom + 10 + 'px'; effects.lens(box);
  list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); (list.querySelector('.on .song-pick') || box.querySelector('button'))?.focus({ preventScroll: true }); addEventListener('pointerdown', off, true); addEventListener('keydown', key, true);
}

// ---- Systems, Songs ----
function page(root, sc) {
  const box = h('section.group.songs', { ondragover: e => { e.preventDefault(); box.classList.add('over'); }, ondragleave: e => { if (!box.contains(e.relatedTarget)) box.classList.remove('over'); }, ondrop: e => { e.preventDefault(); box.classList.remove('over'); drops([...e.dataTransfer.files]); } }), rest = h('section.group'); let shown = '', kept = '';
  const act = (channel, more = {}) => run(async s => take(await call(channel, { id: s.id, ...more }))), up = act('song:move', { by: -1 }), gone = act('song:remove'), name = run(async s => { const t = await promptBox('Name of the song', { value: s.title }); if (t?.trim()) take(await call('song:rename', { id: s.id, title: t.trim() })); });
  const show = () => {
    const key = JSON.stringify([songs.list, songs.at, plays(), adding]); if (key !== shown) { shown = key; fill(box, h('div.row.between', h('h2', songs.list.length ? plural(songs.list.length, 'song') : 'Your songs'), h('div.row', addButtons(true))),
      songs.list.length ? h('div.song-list', songs.list.map((s, i) => songLine(s, h('div.row.song-acts', i > 0 && iconBtn('up', `Move ${s.title} up`, () => up(s)), iconBtn('edit', `Rename ${s.title}`, () => name(s)), iconBtn('trash', `Remove ${s.title}`, () => gone(s)))))) : h('div.song-none', icon('music', 26), h('p', 'Drop your MP3s here, or press Add songs and pick as many as you like.')),
      h('p.muted.small', 'MP3, M4A, WAV or OGG. They stay on this PC, encrypted, and are not sent anywhere.')); }
    const set = JSON.stringify([!!songs.list.length, songs.on, songs.end, songs.order]); if (set === kept) return; kept = set; fill(rest, songs.list.length > 0 && [h('h2', 'Playing'), row('Start a song when I unlock Golem', 'It begins with the asteroids', toggle(songs.on, v => save({ on: v }), 'Start a song when I unlock Golem')),
      row('At each unlock', '', select(songs.order, [['next', 'The next song in the list'], ['mix', 'Any other song'], ['same', 'The same song']], v => save({ order: v }), 'At each unlock')), row('When a song ends', '', select(songs.end, ENDS, v => save({ end: v }), 'When a song ends')), row('Song volume', '', slider()),
      h('p.muted.small.song-note', 'Songs go quiet while you talk to Golem or Anansi, on calls, while a page in the Browser plays, and while Golem is frozen or put away. Locking ends them. If "Hey Golem" is on, loud music from your speakers can keep Golem from hearing you.')]);
  };
  show(); root.append(box, rest); sc.on('songs-shown', show); sc.on('song-now', show);
}
export function installSong() {
  const now = mark(); ready = call(now ? 'song:unlocked' : 'song:get').then(v => { take(v); if (now && songs.on) load().catch(() => {}); return now; }).catch(() => false); // fetched before the asteroids come, so that it is there with them
  addSection('songs', 'Songs', 'music', page);
  on('top-ready', draw); on('songs', take); on('song-wait', w => { for (const k of Object.keys(w)) hold(k, w[k]); }); on('voice-state', talks); on('john-call', talks); on('frozen', cold => { hold('frozen', cold); pop?.draw(); }); on('video-call', () => hold('video', true)); hold('frozen', !!state.sentry?.frozen); talks();
  on('locked', () => { want = false; drop(); pop?.close(); });
}
