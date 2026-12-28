'use strict';
// Puts the Athena that came with this Golem in place, so that one update brings both. Athena stays an app of its own: it runs
// while Golem is closed or locked. Inside, everything keeps the name Anansi: its folders, its program file and its door. An Athena
// from long before may still have a folder of the name Athena on this PC, and the two must never mix. Its keys, settings, notes, schedules and watches are in its own data folder, which is
// copied first and never replaced. The program before it is kept, and comes back by itself when the new one does not start.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto'), { Readable } = require('node:stream');
const { newer } = require('../updates/updates.cjs');
// Everything Athena keeps. "Local State" holds the key of Windows for its saved API keys, so it has to go along.
const BELONGINGS = ['settings.json', 'Local State', 'notes.json', 'memory.json', 'lessons.json', 'supermemory.json', 'chats.json', 'schedule.json', 'triggers.json', 'habits.json', 'usage.json', 'golem.json', 'repeats.json'];
const COPIES = 3, START = 60000, MAX_RUNTIME = 400e6;
const wait = ms => new Promise(r => setTimeout(r, ms)), sha = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

class AnansiPlace {
  // pack: the folder with Athena's files. list: what has to be in it, from inside Golem's own sealed code. where(): Athena's own folder, the only one
  // that is ever moved or emptied. chosen(): an Anansi.exe that the owner showed Golem somewhere else; it is only looked at, closed and started.
  // tools: end(exe) closes Athena by force, start(exe), unzip(zip, folder), links(exe, icon, name, others) makes the shortcuts with that name
  // and takes away those of another name to the same program, unlink(exe) removes them.
  constructor({ pack, list, where, chosen = () => '', moved = () => {}, data, copies, temp, link, store, audit, tools, fetcher = fetch, now = () => new Date(), start = START, tries = 40 }) {
    Object.assign(this, { pack, list, where, chosen, moved, data, copies, temp, link, store, audit, tools, fetcher, now, startWithin: start, tries }); this.doing = null; this.step = ''; this.percent = 0; this.onChange = () => {};
  }
  saved() { return { auto: true, bad: '', held: '', last: null, ...this.store.get('anansi-place', {}) }; }
  keep(p) { this.store.set('anansi-place', { ...this.saved(), ...p }); }
  tell(step, percent = 0) { this.step = step; this.percent = percent; this.onChange(); }
  app() { return path.join(this.where(), 'resources', 'app'); }
  exe() { return path.join(this.where(), 'Anansi.exe'); }
  // The name that the one on this PC goes by. Up to 3.0.0 it was Anansi.
  name() { return json(path.join(this.app(), 'package.json'))?.shows === 'Athena' ? 'Athena' : 'Anansi'; }
  links(others = []) { try { this.tools.links(this.exe(), path.join(this.app(), 'assets', 'icon.ico'), this.name(), others.filter(Boolean)); } catch { /* Golem can still start it */ } }
  // An Athena from long before, an app of its own in its own folder. Golem only looks whether it is there.
  old() { return fs.existsSync(path.join(path.dirname(this.where()), 'Athena', 'Athena.exe')); }
  installed() {
    if (!fs.existsSync(this.exe())) { const exe = this.chosen(), app = exe && json(path.join(path.dirname(exe), 'resources', 'app', 'package.json')); return app?.name === 'Anansi' && fs.existsSync(exe) ? { version: String(app.version || ''), build: '', away: exe } : null; }
    const about = json(path.join(this.app(), 'package.json')), mark = json(path.join(this.app(), 'pack.json'));
    return { version: String(about?.version || ''), build: mark && mark.version === about?.version ? String(mark.build || '') : '' };
  }
  // none: Golem has no Athena with it. absent: Athena is not on this PC. same, older, newer: the one on this PC against the one that came with Golem. other: the same number, but not the same program.
  describe() {
    const here = this.installed(), s = this.saved(); let how = 'none';
    if (this.list) how = !here ? 'absent' : here.build === this.list.build ? 'same' : newer(here.version, this.list.version) ? 'newer' : here.version === this.list.version ? 'other' : 'older';
    return { how, here: here?.version || '', offered: this.list?.version || '', before: json(path.join(this.app() + '.before', 'package.json'))?.version || '', auto: s.auto, bad: !!this.list && s.bad === this.list.build, held: !!this.list && s.held === this.list.build, last: s.last, old: this.old(), busy: !!this.doing, step: this.step, percent: this.percent };
  }
  // By itself only when an older or a changed Athena is there, and not again after it failed or was sent back.
  due() { const d = this.describe(); return d.auto && !d.busy && !d.bad && !d.held && (d.how === 'older' || d.how === 'other'); }
  check() {
    if (!this.list) throw new Error('This copy of Golem has no Athena with it.');
    for (const [name, hash] of Object.entries(this.list.files)) { const f = path.join(this.pack, name); if (name.includes('..') || path.isAbsolute(name) || !fs.existsSync(f) || sha(f) !== hash) throw new Error('A file of Athena inside Golem is missing or was changed. Install Golem again.'); }
  }
  ready() { try { return fs.existsSync(this.exe()) && fs.readFileSync(path.join(this.where(), 'runtime-version.txt'), 'utf8').trim() === this.list.runtime.version; } catch { return false; } }
  // Takes a folder away. Athena may have closed only a moment ago, and Windows holds on to its files a little longer.
  async drop(folder) { for (let i = 0; ; i++) try { fs.rmSync(folder, { recursive: true, force: true }); return; } catch (e) { if (i >= this.tries || !['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(e.code)) throw new Error('Windows is still using Athena\'s files. Close Athena from its icon by the clock and try again.'); await wait(500); } }
  async move(from, to) { for (let i = 0; ; i++) try { fs.renameSync(from, to); return; } catch (e) { if (i >= this.tries || !['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(e.code)) throw new Error('Windows is still using Athena\'s files. Close Athena from its icon by the clock and try again.'); await wait(500); } }
  // The program that Athena runs on, from Electron's own releases on GitHub. Only when it is not there yet.
  async runtime() {
    const { version, name, sha256 } = this.list.runtime; fs.mkdirSync(this.temp, { recursive: true }); const zip = path.join(this.temp, name), folder = path.join(this.temp, 'runtime'); this.tell('Downloading what Athena runs on', 0);
    try {
      if (!fs.existsSync(zip) || sha(zip) !== sha256) {
        const r = await this.fetcher(`https://github.com/electron/electron/releases/download/v${version}/${name}`, { signal: AbortSignal.timeout(30 * 60e3) }); if (!r.ok || !r.body) throw new Error(`GitHub did not give the download (error ${r.status}).`);
        const size = Number(r.headers.get('content-length')) || 0, hash = createHash('sha256'), out = await fs.promises.open(zip, 'w'); let got = 0, shown = 0;
        try { for await (const piece of Readable.fromWeb(r.body)) { got += piece.length; if (got > MAX_RUNTIME) throw new Error('The download was too large.'); hash.update(piece); await out.write(piece); const percent = size ? Math.floor(got / size * 100) : 0; if (percent > shown) { shown = percent; this.tell('Downloading what Athena runs on', percent); } } } finally { await out.close(); }
        if (hash.digest('hex') !== sha256) throw new Error('The download was damaged, so Golem threw it away.');
      }
      fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(folder); this.tell('Unpacking'); await this.tools.unzip(zip, folder); if (!fs.existsSync(path.join(folder, 'electron.exe'))) throw new Error('The download was not complete.');
      fs.renameSync(path.join(folder, 'electron.exe'), path.join(folder, 'Anansi.exe')); fs.writeFileSync(path.join(folder, 'runtime-version.txt'), version); fs.rmSync(zip, { force: true }); return folder;
    } catch (e) { fs.rmSync(zip, { force: true }); fs.rmSync(folder, { recursive: true, force: true }); throw e; }
  }
  copyData(version) {
    const from = BELONGINGS.filter(f => fs.existsSync(path.join(this.data, f))); if (!from.length) return ''; const name = `${this.now().toISOString().replace(/[:.]/g, '-').slice(0, 19)} from ${version || 'before'}`, to = path.join(this.copies, name);
    fs.mkdirSync(to, { recursive: true }); for (const f of from) fs.copyFileSync(path.join(this.data, f), path.join(to, f));
    for (const old of fs.readdirSync(this.copies).filter(n => /^\d{4}-\d\d-\d\dT.* from /.test(n)).sort().slice(0, -COPIES)) fs.rmSync(path.join(this.copies, old), { recursive: true, force: true }); return name;
  }
  // Asks Athena to close. An Athena from before the link cannot be asked, so it is ended.
  async close({ force = false } = {}) {
    if (this.link.on) { const r = await this.link.ask('close', {}).catch(() => null); if (r?.busy && !force) return r.busy; if (r?.closing) for (let i = 0; i < 40 && this.link.on; i++) await wait(100); }
    const away = this.installed()?.away; await this.tools.end(this.exe()); if (away) await this.tools.end(away); return '';
  }
  async comesUp(version) { this.link.look(); for (const end = Date.now() + this.startWithin; Date.now() < end; await wait(200)) { this.link.look(); if (this.link.on && this.link.version === version) return true; } return false; }
  install(o) { this.doing ||= this.put(o).finally(() => { this.doing = null; this.tell(''); }); return this.doing; }
  // Resolves to { done, from } or { waiting: why }.
  async put({ byOwner = false } = {}) {
    this.check(); const here = this.installed(), called = this.name(), app = this.app(), next = app + '.new', before = app + '.before', { version, build } = this.list; let fresh = null; if (!this.ready()) fresh = await this.runtime();
    this.tell('Closing Athena'); if (here) { const busy = await this.close({ force: byOwner }); if (busy) return { waiting: busy }; }
    this.tell('Saving a copy of its settings'); const copy = this.copyData(here?.version); this.tell('Putting the new Athena in place');
    let gone = '';
    try {
      if (fresh) { if (fs.existsSync(this.where())) { gone = this.where() + '.before'; await this.drop(gone); await this.move(this.where(), gone); } fs.mkdirSync(path.dirname(this.where()), { recursive: true }); try { fs.renameSync(fresh, this.where()); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.cpSync(fresh, this.where(), { recursive: true }); } }
      fs.rmSync(next, { recursive: true, force: true }); fs.mkdirSync(next, { recursive: true }); for (const name of Object.keys(this.list.files)) { const to = path.join(next, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(this.pack, name), to); }
      for (const [name, hash] of Object.entries(this.list.files)) if (sha(path.join(next, name)) !== hash) throw new Error('Athena could not be copied completely. Is the disk full?');
      fs.writeFileSync(path.join(next, 'pack.json'), JSON.stringify({ version, build, by: 'Golem' }));
      if (fs.existsSync(app)) { await this.drop(before); await this.move(app, before); } else if (gone && fs.existsSync(path.join(gone, 'resources', 'app', 'package.json'))) fs.cpSync(path.join(gone, 'resources', 'app'), before, { recursive: true });
      await this.move(next, app);
    } catch (e) { fs.rmSync(next, { recursive: true, force: true }); await this.back({ gone, here }); throw e; }
    this.tell('Starting it'); this.tools.start(this.exe());
    if (!await this.comesUp(version)) {
      await this.tools.end(this.exe()); this.keep({ bad: build }); await this.back({ gone, here, bad: true }); const e = new Error(here ? `Athena ${version} did not start, so Golem put ${here.version || 'the old one'} back.` : `Athena ${version} did not start on this PC.`); this.audit.add({ actor: 'golem', action: 'New Athena did not start', target: 'Athena ' + version, outcome: 'failed' }); throw e;
    }
    this.links([here?.away]); // Only now, so that a new one that does not start leaves the shortcuts as they were.
    if (gone) await this.drop(gone).catch(() => {}); if (here?.away) this.moved();
    this.keep({ bad: '', held: '', last: { version, from: here?.version || '', at: this.now().toISOString(), copy } }); this.audit.add({ actor: byOwner ? 'owner' : 'golem', action: here ? 'Athena updated' : 'Athena installed', target: 'Athena ' + version, detail: here?.version ? 'It was ' + here.version : '' }); return { done: version, from: here?.version || '', ...(here && called !== this.name() ? { renamed: true } : {}) };
  }
  // The program from before the last change, exactly as it was.
  async back({ gone = '', here, bad = false }) {
    if (here?.away) { fs.rmSync(this.where(), { recursive: true, force: true }); this.tools.start(here.away); return; }
    const app = this.app(), before = app + '.before';
    if (gone && fs.existsSync(gone)) { await this.drop(this.where()); await this.move(gone, this.where()); } else if (fs.existsSync(before) && (bad || !fs.existsSync(app))) { await this.drop(app); await this.move(before, app); }
    if (here && fs.existsSync(this.exe()) && fs.existsSync(app)) this.tools.start(this.exe());
  }
  // The owner wants the one from before. It stays, until Golem brings another one.
  async goBack() {
    if (this.doing) throw new Error('Golem is still busy with Athena.'); const app = this.app(), before = app + '.before', here = this.installed(); if (!fs.existsSync(before)) throw new Error('There is no Athena from before on this PC.');
    this.doing = (async () => { this.tell('Putting the one from before back'); await this.close({ force: true }); this.copyData(here?.version); const away = app + '.away'; await this.drop(away); await this.move(app, away); try { await this.move(before, app); } catch (e) { await this.move(away, app); this.tools.start(this.exe()); throw e; } await this.move(away, before); this.keep({ held: this.list?.build || '' }); this.links(); this.tools.start(this.exe()); this.audit.add({ actor: 'owner', action: 'Went back to an older Athena', target: 'Athena ' + (this.installed()?.version || '') }); })().finally(() => { this.doing = null; this.tell(''); });
    await this.doing;
  }
  // Takes the program off this PC. What Athena keeps stays, unless the owner wants that gone too.
  async remove({ data = false } = {}) {
    if (this.doing) throw new Error('Golem is still busy with Athena.'); const dir = this.where(); if (path.basename(dir).toLowerCase() !== 'anansi' || !fs.existsSync(this.exe())) throw new Error('Golem only removes Athena from its own folder.'); this.tell('Removing Athena');
    try { await this.close({ force: true }); const away = dir + '.away'; await this.drop(away); await this.move(dir, away); await this.drop(away); this.tools.unlink(this.exe()); if (data) { fs.rmSync(this.data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); fs.rmSync(this.copies, { recursive: true, force: true }); } this.audit.add({ actor: 'owner', action: 'Athena removed', detail: data ? 'With its settings and keys' : 'Its settings and keys were kept' }); } finally { this.tell(''); }
  }
}
module.exports = { AnansiPlace, BELONGINGS };
