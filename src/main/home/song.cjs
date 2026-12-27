'use strict';
// The owner's songs: one starts with the asteroids after unlocking and plays while Golem is open, and each unlock brings the next. The files
// are picked on this PC and kept like every other file in Golem, encrypted. They never go anywhere else, not into a backup either, and no
// song comes with Golem. The playing is in the window: song.js.
const fs = require('node:fs'), path = require('node:path'), { s, id } = require('../core/schema.cjs'), { sha256 } = require('../core/util.cjs');
const NAME = 'song', MAX = 60 * 1024 * 1024, MOST = 300, TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' };
// end: what comes when a song is over. order: what comes at the next unlock. begun: the song at `at` has already had its unlock.
const START = { on: true, volume: 0.4, end: 'again', order: 'next', list: [], at: '', begun: false }, ENDS = ['again', 'next', 'once'], ORDERS = ['next', 'mix', 'same'];
// By its first bytes, so that a renamed film or document does not end up here. Returns the type, or ''.
function soundType(data) {
  const at = (i, t) => data.length > i + t.length && data.toString('latin1', i, i + t.length) === t;
  if (at(0, 'ID3') || (data.length > 4 && data[0] === 0xff && (data[1] & 0xe6) === 0xe2)) return TYPES.mp3; if (at(0, 'RIFF') && at(8, 'WAVE')) return TYPES.wav; if (at(0, 'OggS')) return TYPES.ogg; if (at(4, 'ftyp')) return TYPES.m4a; return '';
}
// Title and artist as an MP3 carries them (ID3 2.2 to 2.4). Anything odd in there means no answer, never an error.
function tags(data) {
  const out = {}; if (data.length < 20 || data.toString('latin1', 0, 3) !== 'ID3') return out; const v = data[3], seven = i => (data[i] & 127) * 2097152 + (data[i + 1] & 127) * 16384 + (data[i + 2] & 127) * 128 + (data[i + 3] & 127); if (v < 2 || v > 4 || (data[5] & 0x80 && v < 4)) return out;
  const end = Math.min(data.length, 10 + seven(6)), short = v === 2, head = short ? 6 : 10; let i = 10; if (data[5] & 0x40 && !short) i += v === 4 ? seven(10) : data.readUInt32BE(10) + 4;
  while (i + head < end) {
    const name = data.toString('latin1', i, i + (short ? 3 : 4)); if (!/^[A-Z0-9]+$/.test(name)) break; const size = short ? data.readUIntBE(i + 3, 3) : v === 4 ? seven(i + 4) : data.readUInt32BE(i + 4), from = i + head; if (size < 1 || from + size > end) break;
    const key = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist' }[name]; if (key) { const kind = data[from], b = data.subarray(from + 1, from + size); let t = kind === 0 ? b.toString('latin1') : kind === 3 ? b.toString('utf8') : ''; if (kind === 1 || kind === 2) { const big = kind === 2 || (b[0] === 0xfe && b[1] === 0xff), c = Buffer.from(b.subarray(0, b.length - b.length % 2)); t = (big ? c.swap16() : c).toString('utf16le').replace(/^\ufeff/, ''); } t = clean(t.split('\0')[0]); if (t) out[key] = t; }
    i = from + size;
  } return out;
}
const clean = t => String(t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufffd]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
class Songs {
  constructor({ store, files, audit }, { random = Math.random } = {}) { Object.assign(this, { store, files, audit, random }); this.fromOne(); }
  // 8.1.0 had one song. It becomes the first of the list.
  fromOne() {
    const v = this.store.get(NAME, null); if (!v || v.list) return; const { file, loop, ...rest } = v, f = file && this.files.list().find(x => x.id === file); let sum = ''; if (f) { this.files.apart(f.id); try { sum = sha256(this.files.read(f.id)); } catch { /* it can still be listed */ } }
    this.store.set(NAME, { ...START, on: rest.on !== false, volume: rest.volume ?? START.volume, end: loop === false ? 'once' : 'again', list: f ? [{ id: f.id, title: clean(f.name.replace(/\.\w{1,5}$/, '')) || 'Song', artist: '', sum }] : [], at: f ? f.id : '', begun: !!f });
  }
  // Songs whose file is gone, for example after a restored backup, are left out.
  row() { const v = { ...START, ...this.store.get(NAME, {}) }, have = new Set(this.files.list().map(f => f.id)); v.list = v.list.filter(x => have.has(x.id)); if (!v.list.some(x => x.id === v.at)) { v.at = v.list[0]?.id || ''; v.begun = false; } return v; }
  view() { const { on, volume, end, order, list, at } = this.row(); return { on, volume, end, order, at, list: list.map(({ id: i, title, artist }) => ({ id: i, title, artist })) }; }
  keep(patch) { this.store.set(NAME, { ...this.row(), ...patch }); return this.view(); }
  set(patch) { return this.keep(patch); }
  // Returns 'added', 'same' for one that is in the list already, or throws with the reason.
  add({ name, data }) {
    const type = soundType(data); if (!type) throw new Error('not a song Golem can play'); if (data.length > MAX) throw new Error('larger than 60 MB'); const v = this.row(), sum = sha256(data); if (v.list.some(x => x.sum === sum)) return 'same'; if (v.list.length >= MOST) throw new Error(`the list is full at ${MOST} songs`);
    const base = path.basename(name).replace(/\.\w{1,5}$/, ''), t = tags(data), f = this.files.add({ name: base + '.' + Object.keys(TYPES).find(k => TYPES[k] === type), type, data, apart: true }); this.keep({ list: [...v.list, { id: f.id, title: t.title || clean(base.replace(/_/g, ' ')) || 'Song', artist: t.artist || '', sum }], at: v.at || f.id }); return 'added';
  }
  remove(x) { const v = this.row(), i = v.list.findIndex(y => y.id === x); if (i < 0) return this.view(); const list = v.list.filter(y => y.id !== x), next = v.at === x ? { at: list[i % (list.length || 1)]?.id || '', begun: false } : {}; try { this.files.remove(x); } catch { /* already gone */ } this.audit.add({ actor: 'owner', action: 'Song removed', target: v.list[i].title }); return this.keep({ list, ...next }); }
  rename(x, title) { const t = clean(title); if (!t) throw new Error('Give the song a name.'); return this.keep({ list: this.row().list.map(y => y.id === x ? { ...y, title: t } : y) }); }
  move(x, by) { const list = [...this.row().list], i = list.findIndex(y => y.id === x), to = Math.max(0, Math.min(list.length - 1, i + by)); if (i >= 0) list.splice(to, 0, ...list.splice(i, 1)); return this.keep({ list }); }
  pick(x) { if (!this.row().list.some(y => y.id === x)) throw new Error('That song is no longer in Golem.'); return this.keep({ at: x, begun: true }); }
  step(by) { const { list, at } = this.row(); if (!list.length) return this.view(); return this.pick(list[(list.findIndex(y => y.id === at) + by + list.length) % list.length].id); }
  // The PIN was right. The first unlock with a new list plays its first song, every one after that brings another.
  unlocked() {
    const { on, order, list, at, begun } = this.row(); if (!on || !list.length) return this.view(); if (!begun || order === 'same' || list.length === 1) return this.keep({ begun: true });
    if (order === 'next') return this.step(1); const rest = list.filter(y => y.id !== at); return this.pick(rest[Math.floor(this.random() * rest.length)].id);
  }
}
// The songs in a folder and in the folders inside it, by name.
async function inside(dir, deep = 3) {
  const out = []; let all; try { all = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return out; } all.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  for (const e of all) { if (out.length > MOST) break; const at = path.join(dir, e.name); if (e.isFile() && Object.hasOwn(TYPES, path.extname(e.name).slice(1).toLowerCase())) out.push(at); else if (e.isDirectory() && deep > 1 && !e.name.startsWith('.')) out.push(...await inside(at, deep - 1)); } return out;
}
const SONG = { kind: 'bytes', optional: false, json: () => ({}), check(v) { if (!(v instanceof ArrayBuffer) && !ArrayBuffer.isView(v)) throw new Error('A song must be a file.'); if (v.byteLength > MAX) throw new Error('That song is larger than 60 MB.'); return v instanceof ArrayBuffer ? Buffer.from(v) : Buffer.from(v.buffer, v.byteOffset, v.byteLength); } };
function install({ core, on, ui, app, getWindow }) {
  const songs = core.songs = new Songs(core), heard = new Set(); let told = '', shut = false, busy = false;
  // Why the song waits, as far as only this side can know it: the window is put away, a page in the Browser plays, or the owner talks to Anansi.
  const why = () => ({ away: shut, page: heard.size > 0, anansi: !!core.anansi?.speaks }), tell = () => { const now = JSON.stringify(why()); if (now !== told && !core.sentry.locked) { told = now; ui.send('song-wait', why()); } }, full = v => { told = JSON.stringify(why()); return { ...v, wait: why() }; };
  // One after the other, each shown as soon as it is in. The lock stops it.
  async function addAll(paths) {
    if (busy) throw new Error('Golem is still adding songs.'); busy = true; const r = { added: 0, same: 0, bad: [] };
    try { for (const p of paths) { if (core.sentry.locked) break; try { if ((await fs.promises.stat(p)).size > MAX) throw new Error('larger than 60 MB'); const got = songs.add({ name: path.basename(p), data: await fs.promises.readFile(p) }); r[got]++; if (got === 'added') ui.send('songs', songs.view()); } catch (e) { r.bad.push({ name: path.basename(p), why: /^E[A-Z]+/.test(e.code || '') ? 'could not be read' : e.message }); } } } finally { busy = false; }
    if (r.added) core.audit.add({ actor: 'owner', action: 'Songs added', detail: String(r.added) }); return { ...r, bad: r.bad.slice(0, 20), view: songs.view() };
  }
  on('song:get', s.none(), () => full(songs.view()));
  on('song:unlocked', s.none(), () => full(songs.unlocked()));
  on('song:add', s.obj({ folder: s.bool({ optional: true }) }), async ({ folder }) => { const got = await ui.pickPaths({ folder, filters: [{ name: 'Songs', extensions: Object.keys(TYPES) }] }); return got.length ? addAll(folder ? await inside(got[0]) : got) : null; });
  on('song:drop', s.obj({ name: s.str({ min: 1, max: 260 }), data: SONG }), f => ({ got: songs.add(f), view: songs.view() }));
  on('song:set', s.obj({ on: s.bool({ optional: true }), volume: s.num({ min: 0, max: 1, optional: true }), end: s.str({ enum: ENDS, optional: true }), order: s.str({ enum: ORDERS, optional: true }) }), patch => songs.set(patch));
  on('song:pick', s.obj({ id: id() }), v => songs.pick(v.id)); on('song:step', s.obj({ by: s.num({ int: true, min: -1, max: 1 }) }), v => songs.step(v.by));
  on('song:remove', s.obj({ id: id() }), v => songs.remove(v.id)); on('song:rename', s.obj({ id: id(), title: s.str({ min: 1, max: 120 }) }), v => songs.rename(v.id, v.title)); on('song:move', s.obj({ id: id(), by: s.num({ int: true, min: -MOST, max: MOST }) }), v => songs.move(v.id, v.by));
  if (!app?.on) return; // in the unit tests
  const watch = c => { const n = c.id; c.on('audio-state-changed', e => { if (c === getWindow()?.webContents) return; if (e.audible) heard.add(n); else heard.delete(n); tell(); }); c.once('destroyed', () => { heard.delete(n); tell(); }); };
  app.on('web-contents-created', (_e, c) => watch(c));
  app.on('browser-window-created', (_e, w) => { for (const [type, now] of [['hide', true], ['minimize', true], ['show', false], ['restore', false]]) w.on(type, () => { if (w === getWindow()) { shut = now; tell(); } }); });
  setInterval(() => { if (songs.row().at || core.prefs.get().menuSounds) tell(); }, 700).unref?.(); // Anansi has no event for it
}
module.exports = { install, Songs, soundType, tags, inside };
