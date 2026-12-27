'use strict';
// The owner's song: it starts with the asteroids after unlocking and plays while Golem is open. The file is picked on this PC and kept like
// every other file in Golem, encrypted. It never goes anywhere else, and no song comes with Golem. The playing is in the window: song.js.
const { s } = require('../core/schema.cjs');
const NAME = 'song', MAX = 60 * 1024 * 1024, TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' };
const START = { on: true, volume: 0.4, loop: true };
// By its first bytes, so that a renamed film or document does not end up here. Returns the type, or ''.
function soundType(data) {
  const at = (i, t) => data.length > i + t.length && data.toString('latin1', i, i + t.length) === t;
  if (at(0, 'ID3') || (data.length > 4 && data[0] === 0xff && (data[1] & 0xe6) === 0xe2)) return TYPES.mp3; if (at(0, 'RIFF') && at(8, 'WAVE')) return TYPES.wav; if (at(0, 'OggS')) return TYPES.ogg; if (at(4, 'ftyp')) return TYPES.m4a; return '';
}
class Song {
  constructor({ store, files, audit }) { Object.assign(this, { store, files, audit }); }
  row() { return { ...START, ...this.store.get(NAME, {}) }; }
  // What the window gets. A song whose file is gone, for example after a restored backup, counts as no song.
  view() { const { on, volume, loop, file } = this.row(), f = file && this.files.list().find(x => x.id === file); return { on, volume, loop, file: f ? f.id : '', name: f ? f.name.replace(/\.\w{1,5}$/, '') : '', size: f ? f.size : 0 }; }
  set(patch) { this.store.set(NAME, { ...this.row(), ...patch }); return this.view(); }
  use({ name, data }) {
    const type = soundType(data); if (!type) throw new Error('Golem cannot play that file. Pick an MP3, M4A, WAV or OGG.'); if (data.length > MAX) throw new Error('That song is too large. It can be up to 60 MB.');
    const was = this.row().file, ext = Object.keys(TYPES).find(k => TYPES[k] === type), f = this.files.add({ name: name.replace(/\.\w{1,5}$/, '') + '.' + ext, type, data }); this.set({ file: f.id }); this.drop(was); this.audit.add({ actor: 'owner', action: 'Song picked', target: f.name }); return this.view();
  }
  remove() { const was = this.row().file; this.set({ file: '' }); this.drop(was); this.audit.add({ actor: 'owner', action: 'Song removed' }); return this.view(); }
  drop(id) { if (id) try { this.files.remove(id); } catch { /* already gone */ } }
}
function install({ core, on, ui, app, getWindow }) {
  const song = core.song = new Song(core), heard = new Set(); let told = '', shut = false;
  // Why the song waits, as far as only this side can know it: the window is put away, a page in the Browser plays, or the owner talks to Anansi.
  const why = () => ({ away: shut, page: heard.size > 0, anansi: !!core.anansi?.speaks }), tell = () => { const now = JSON.stringify(why()); if (now !== told && !core.sentry.locked) { told = now; ui.send('song-wait', why()); } };
  on('song:get', s.none(), () => { told = JSON.stringify(why()); return { ...song.view(), wait: why() }; });
  on('song:pick', s.none(), async () => { const f = await ui.pick([{ name: 'Songs', extensions: Object.keys(TYPES) }]); return f ? song.use(f) : null; });
  on('song:set', s.obj({ on: s.bool({ optional: true }), volume: s.num({ min: 0, max: 1, optional: true }), loop: s.bool({ optional: true }) }), patch => song.set(patch));
  on('song:remove', s.none(), () => song.remove());
  if (!app?.on) return; // in the unit tests
  const watch = c => { const id = c.id; c.on('audio-state-changed', e => { if (c === getWindow()?.webContents) return; if (e.audible) heard.add(id); else heard.delete(id); tell(); }); c.once('destroyed', () => { heard.delete(id); tell(); }); };
  app.on('web-contents-created', (_e, c) => watch(c));
  app.on('browser-window-created', (_e, w) => { for (const [type, now] of [['hide', true], ['minimize', true], ['show', false], ['restore', false]]) w.on(type, () => { if (w === getWindow()) { shut = now; tell(); } }); });
  setInterval(() => { if (song.row().file) tell(); }, 700).unref?.(); // Anansi has no event for it
}
module.exports = { install, Song, soundType };
