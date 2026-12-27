'use strict';
// The owner's song: what counts as a song, that it is stored encrypted, that an old one goes, and that nothing of it comes with Golem.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { EventEmitter } = require('node:events');
const { protector, tmp, diskHas } = require('./helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { install, Song, soundType } = require('../../src/main/home/song.cjs'), { READ } = require('../../src/main/core/frozen.cjs');
const mp3 = (text = '') => Buffer.concat([Buffer.from('ID3\x04\0\0\0\0\0\0', 'latin1'), Buffer.from(text), Buffer.alloc(40)]), make = () => { const dir = tmp(), core = createCore({ dir, protector: protector() }); return { dir, core, song: new Song(core) }; };
test('a song is known by its first bytes, not by its name', () => {
  assert.equal(soundType(mp3()), 'audio/mpeg'); assert.equal(soundType(Buffer.from([0xff, 0xfb, 0x90, 0, 0, 0])), 'audio/mpeg'); assert.equal(soundType(Buffer.from('RIFF1234WAVEfmt ')), 'audio/wav'); assert.equal(soundType(Buffer.from('OggS1234')), 'audio/ogg'); assert.equal(soundType(Buffer.from('\0\0\0 ftypM4A ')), 'audio/mp4');
  for (const x of ['', 'ID', '<!doctype html><title>x</title>', '%PDF-1.7 abc', 'MZ\x90\0abcd', '\xff\xd8\xff\xe0abcdef']) assert.equal(soundType(Buffer.from(x, 'latin1')), '', x); const { song } = make(); assert.throws(() => song.use({ name: 'film.mp3', data: Buffer.from('<!doctype html><script>') }), /cannot play that file/); assert.equal(song.view().file, '');
});
test('it is kept encrypted, a new song replaces the old one, and Remove leaves nothing', () => {
  const { dir, core, song } = make(); assert.deepEqual(song.view(), { on: true, volume: 0.4, loop: true, file: '', name: '', size: 0 }); const a = song.use({ name: 'My song.MP3', data: mp3('PLAINMARK') }); assert.equal(a.name, 'My song'); assert.equal(core.files.info(a.file).type, 'audio/mpeg'); assert.ok(core.files.canShow('audio/mpeg')); assert.ok(!diskHas(dir, 'PLAINMARK'));
  song.set({ loop: false, volume: 0.2 }); const b = song.use({ name: 'Other.wav', data: Buffer.from('RIFF1234WAVEfmt 0000') }); assert.deepEqual([b.name, b.loop, b.volume], ['Other', false, 0.2]); assert.deepEqual(core.files.list().map(f => f.id), [b.file]); assert.throws(() => core.files.read(a.file));
  assert.throws(() => song.use({ name: 'x.mp3', data: Buffer.from('nothing') })); assert.equal(song.view().file, b.file, 'a bad file changes nothing'); core.files.remove(b.file); assert.equal(song.view().file, '', 'a file that is gone counts as no song'); song.use({ name: 'c.mp3', data: mp3() }); assert.equal(song.remove().file, ''); assert.equal(core.files.list().length, 0);
});
test('the window hears why to wait: put away, a page that plays, the owner talking to Anansi', t => {
  t.mock.timers.enable({ apis: ['setInterval'] }); const { core } = make(), app = new EventEmitter(), sent = [], calls = {}; let speaks = false; core.anansi = { get speaks() { return speaks; } }; const win = Object.assign(new EventEmitter(), { webContents: Object.assign(new EventEmitter(), { id: 1 }) }), page = Object.assign(new EventEmitter(), { id: 2 });
  install({ core, on: (c, _s, fn) => { calls[c] = fn; }, ui: { send: (type, v) => sent.push([type, v]), pick: async () => ({ name: 'a.mp3', data: mp3() }) }, app, getWindow: () => win }); app.emit('web-contents-created', {}, win.webContents); app.emit('web-contents-created', {}, page); app.emit('browser-window-created', {}, win);
  assert.deepEqual(calls['song:get']().wait, { away: false, page: false, anansi: false }); const last = () => sent.at(-1)[1]; win.webContents.emit('audio-state-changed', { audible: true }); assert.equal(sent.length, 0, 'the song itself does not count');
  page.emit('audio-state-changed', { audible: true }); assert.equal(last().page, true); page.emit('destroyed'); assert.equal(last().page, false); win.emit('minimize'); assert.equal(last().away, true); win.emit('restore'); assert.equal(last().away, false); win.emit('hide'); assert.equal(last().away, true); win.emit('show');
  const n = sent.length; speaks = true; t.mock.timers.tick(1500); assert.equal(sent.length, n, 'without a song nothing is looked at'); return calls['song:pick']().then(() => { t.mock.timers.tick(1500); assert.equal(last().anansi, true); speaks = false; t.mock.timers.tick(1500); assert.equal(last().anansi, false); assert.equal(sent.length, n + 2); });
});
test('no song comes with Golem, and a frozen Golem may still show its name', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [e.name]); assert.deepEqual(['src', 'docs', 'tests'].flatMap(d => walk(path.join(__dirname, '../..', d))).filter(f => /\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(f)), []);
  assert.ok(READ.has('song:get')); for (const c of ['song:pick', 'song:set', 'song:remove']) assert.ok(!READ.has(c));
});
