'use strict';
// A PC with an Athena on it, for the tests: its folders, a small pack, and a pretend program that opens Athena's real door (anansi/src/link.js)
// with the version of whatever is in its folder. bad: versions that never start. Old ones have no door.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto');
const { Link } = require('../anansi/src/link.js');
// From 3.1.0 its package says that it is shown as Athena.
const shown = v => +v[0] > 3 || /^3\.[1-9]/.test(v) ? { shows: 'Athena' } : {};
const sha = f => createHash('sha256').update(f).digest('hex');
function world({ old = '1.9.0', runtime = '45.8.2', offer = '3.0.0', bad = [], doors = v => +v[0] >= 3 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anansi-pc-')), roaming = path.join(dir, 'Roaming'), where = path.join(dir, 'Programs', 'Anansi'), data = path.join(roaming, 'Anansi'), pack = path.join(dir, 'pack'), log = [], w = { dir, roaming, where, data, pack, log, busy: '', got: [], state: { mode: 'asleep', listens: true, watches: 0, prompts: 0 }, running: null, unzipped: 0 };
  const put = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
  const files = { 'package.json': JSON.stringify({ name: 'Anansi', version: offer, ...shown(offer) }), 'dist/main.js': 'new', 'assets/icon.ico': 'i' }; for (const [f, t] of Object.entries(files)) put(path.join(pack, f), t);
  w.zip = Buffer.from('a runtime'); w.list = { version: offer, build: sha(JSON.stringify(files)).slice(0, 16), runtime: { version: '45.8.2', name: 'electron-v45.8.2-win32-x64.zip', sha256: sha(w.zip) }, files: Object.fromEntries(Object.entries(files).map(([f, t]) => [f, sha(t)])) };
  put(path.join(data, 'settings.json'), '{"keys":{"gemini":"sealed"}}'); put(path.join(data, 'Local State'), 'windows'); put(path.join(data, 'schedule.json'), '{"items":[1]}');
  w.place = v => { put(path.join(where, 'Anansi.exe'), 'exe'); put(path.join(where, 'runtime-version.txt'), runtime); put(path.join(where, 'resources', 'app', 'package.json'), JSON.stringify({ name: 'Anansi', version: v, ...shown(v) })); put(path.join(where, 'resources', 'app', 'dist', 'main.js'), 'old ' + v); };
  w.version = () => { try { return JSON.parse(fs.readFileSync(path.join(where, 'resources', 'app', 'package.json'), 'utf8')).version; } catch { return ''; } };
  w.stop = () => { w.running?.link?.stop(); w.running = null; };
  if (old) w.place(old);
  w.tools = {
    end: async () => { if (w.running) log.push('end ' + w.running.version); w.stop(); }, unzip: async (zip, to) => { w.unzipped++; put(path.join(to, 'electron.exe'), 'exe'); }, links: (exe, icon, name, others = []) => log.push(['links', path.basename(exe), 'as', name, ...others.map(() => 'and the other')].join(' ')), unlink: () => log.push('unlink'),
    start: () => {
      const version = w.version(); if (w.running) { log.push('again'); return ''; } log.push('start ' + version); if (bad.includes(version)) return ''; w.running = { version }; if (!doors(version)) return '';
      const link = w.running.link = new Link({ dir: data, version, onGolem: on => { if (on) link.tell('state', w.state); }, does: { state: () => w.state, talk: () => { w.got.push('talk'); return w.state; }, settings: () => { w.got.push('settings'); }, guide: v => { w.got.push(['guide', v.text.length]); }, note: v => { w.got.push(['note', v]); }, golem: v => { w.got.push(['golem', v]); }, close: () => { if (w.busy) return { busy: w.busy }; setTimeout(() => { log.push('closed itself'); w.stop(); }, 20); return { closing: true }; } } }); void link.start(); return '';
    }
  };
  w.end = () => { w.stop(); fs.rmSync(dir, { recursive: true, force: true }); };
  return w;
}
module.exports = { world, sha };
