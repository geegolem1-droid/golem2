'use strict';
// Puts the Anansi that came with this Golem in place, so that one update brings both. Anansi stays an app of its own: it runs
// while Golem is closed or locked. Its keys, settings, notes, schedules and watches are in its own data folder, which is
// copied first and never replaced. The program before it is kept, and comes back by itself when the new one does not start.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto'), { Readable } = require('node:stream');
const { newer } = require('../updates/updates.cjs');
// Everything Anansi keeps. "Local State" holds the key of Windows for its saved API keys, so it has to go along.
const BELONGINGS = ['settings.json', 'Local State', 'notes.json', 'memory.json', 'lessons.json', 'supermemory.json', 'chats.json', 'schedule.json', 'triggers.json', 'habits.json', 'usage.json', 'golem.json'];
const COPIES = 3, START = 60000, MAX_RUNTIME = 400e6;
const wait = ms => new Promise(r => setTimeout(r, ms)), sha = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

class AnansiPlace {
  // pack: the folder with Anansi's files. list: what has to be in it, from inside Golem's own sealed code. where(): Anansi's own folder, the only one
  // that is ever moved or emptied. chosen(): an Anansi.exe that the owner showed Golem somewhere else; it is only looked at, closed and started.
  // tools: end(exe) closes Anansi by force, start(exe), unzip(zip, folder), links(exe, icon) makes the shortcuts, unlink() removes them.
  constructor({ pack, list, where, chosen = () => '', moved = () => {}, data, copies, temp, link, store, audit, tools, fetcher = fetch, now = () => new Date(), start = START, tries = 40 }) {
    Object.assign(this, { pack, list, where, chosen, moved, data, copies, temp, link, store, audit, tools, fetcher, now, startWithin: start, tries }); this.doing = null; this.step = ''; this.percent = 0; this.onChange = () => {};
  }
  saved() { return { auto: true, bad: '', held: '', last: null, ...this.store.get('anansi-place', {}) }; }
  keep(p) { this.store.set('anansi-place', { ...this.saved(), ...p }); }
  tell(step, percent = 0) { this.step = step; this.percent = percent; this.onChange(); }
  app() { return path.join(this.where(), 'resources', 'app'); }
  exe() { return path.join(this.where(), 'Anansi.exe'); }
  installed() {
    if (!fs.existsSync(this.exe())) { const exe = this.chosen(), app = exe && json(path.join(path.dirname(exe), 'resources', 'app', 'package.json')); return app?.name === 'Anansi' && fs.existsSync(exe) ? { version: String(app.version || ''), build: '', away: exe } : null; }
    const about = json(path.join(this.app(), 'package.json')), mark = json(path.join(this.app(), 'pack.json'));
    return { version: String(about?.version || ''), build: mark && mark.version === about?.version ? String(mark.build || '') : '' };
  }
  // none: Golem has no Anansi with it. absent: Anansi is not on this PC. same, older, newer: the one on this PC against the one that came with Golem. other: the same number, but not the same program.
  describe() {
    const here = this.installed(), s = this.saved(); let how = 'none';
    if (this.list) how = !here ? 'absent' : here.build === this.list.build ? 'same' : newer(here.version, this.list.version) ? 'newer' : here.version === this.list.version ? 'other' : 'older';
    return { how, here: here?.version || '', offered: this.list?.version || '', before: json(path.join(this.app() + '.before', 'package.json'))?.version || '', auto: s.auto, bad: !!this.list && s.bad === this.list.build, held: !!this.list && s.held === this.list.build, last: s.last, busy: !!this.doing, step: this.step, percent: this.percent };
  }
  // By itself only when an older or a changed Anansi is there, and not again after it failed or was sent back.
  due() { const d = this.describe(); return d.auto && !d.busy && !d.bad && !d.held && (d.how === 'older' || d.how === 'other'); }
  check() {
    if (!this.list) throw new Error('This copy of Golem has no Anansi with it.');
    for (const [name, hash] of Object.entries(this.list.files)) { const f = path.join(this.pack, name); if (name.includes('..') || path.isAbsolute(name) || !fs.existsSync(f) || sha(f) !== hash) throw new Error('A file of Anansi inside Golem is missing or was changed. Install Golem again.'); }
  }
  ready() { try { return fs.existsSync(this.exe()) && fs.readFileSync(path.join(this.where(), 'runtime-version.txt'), 'utf8').trim() === this.list.runtime.version; } catch { return false; } }
  // Takes a folder away. Anansi may have closed only a moment ago, and Windows holds on to its files a little longer.
  async drop(folder) { for (let i = 0; ; i++) try { fs.rmSync(folder, { recursive: true, force: true }); return; } catch (e) { if (i >= this.tries || !['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(e.code)) throw new Error('Windows is still using Anansi\'s files. Close Anansi from its icon by the clock and try again.'); await wait(500); } }
  async move(from, to) { for (let i = 0; ; i++) try { fs.renameSync(from, to); return; } catch (e) { if (i >= this.tries || !['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(e.code)) throw new Error('Windows is still using Anansi\'s files. Close Anansi from its icon by the clock and try again.'); await wait(500); } }
  // The program that Anansi runs on, from Electron's own releases on GitHub. Only when it is not there yet.
  async runtime() {
    const { version, name, sha256 } = this.list.runtime; fs.mkdirSync(this.temp, { recursive: true }); const zip = path.join(this.temp, name), folder = path.join(this.temp, 'runtime'); this.tell('Downloading what Anansi runs on', 0);
    try {
      if (!fs.existsSync(zip) || sha(zip) !== sha256) {
        const r = await this.fetcher(`https://github.com/electron/electron/releases/download/v${version}/${name}`, { signal: AbortSignal.timeout(30 * 60e3) }); if (!r.ok || !r.body) throw new Error(`GitHub did not give the download (error ${r.status}).`);
        const size = Number(r.headers.get('content-length')) || 0, hash = createHash('sha256'), out = await fs.promises.open(zip, 'w'); let got = 0, shown = 0;
        try { for await (const piece of Readable.fromWeb(r.body)) { got += piece.length; if (got > MAX_RUNTIME) throw new Error('The download was too large.'); hash.update(piece); await out.write(piece); const percent = size ? Math.floor(got / size * 100) : 0; if (percent > shown) { shown = percent; this.tell('Downloading what Anansi runs on', percent); } } } finally { await out.close(); }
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
  // Asks Anansi to close. An Anansi from before the link cannot be asked, so it is ended.
  async close({ force = false } = {}) {
    if (this.link.on) { const r = await this.link.ask('close', {}).catch(() => null); if (r?.busy && !force) return r.busy; if (r?.closing) for (let i = 0; i < 40 && this.link.on; i++) await wait(100); }
    const away = this.installed()?.away; await this.tools.end(this.exe()); if (away) await this.tools.end(away); return '';
  }
  async comesUp(version) { this.link.look(); for (const end = Date.now() + this.startWithin; Date.now() < end; await wait(200)) { this.link.look(); if (this.link.on && this.link.version === version) return true; } return false; }
  install(o) { this.doing ||= this.put(o).finally(() => { this.doing = null; this.tell(''); }); return this.doing; }
  // Resolves to { done, from } or { waiting: why }.
  async put({ byOwner = false } = {}) {
    this.check(); const here = this.installed(), app = this.app(), next = app + '.new', before = app + '.before', { version, build } = this.list; let fresh = null; if (!this.ready()) fresh = await this.runtime();
    this.tell('Closing Anansi'); if (here) { const busy = await this.close({ force: byOwner }); if (busy) return { waiting: busy }; }
    this.tell('Saving a copy of its settings'); const copy = this.copyData(here?.version); this.tell('Putting the new Anansi in place');
    let gone = '';
    try {
      if (fresh) { if (fs.existsSync(this.where())) { gone = this.where() + '.before'; await this.drop(gone); await this.move(this.where(), gone); } fs.mkdirSync(path.dirname(this.where()), { recursive: true }); try { fs.renameSync(fresh, this.where()); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.cpSync(fresh, this.where(), { recursive: true }); } }
      fs.rmSync(next, { recursive: true, force: true }); fs.mkdirSync(next, { recursive: true }); for (const name of Object.keys(this.list.files)) { const to = path.join(next, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(this.pack, name), to); }
      for (const [name, hash] of Object.entries(this.list.files)) if (sha(path.join(next, name)) !== hash) throw new Error('Anansi could not be copied completely. Is the disk full?');
      fs.writeFileSync(path.join(next, 'pack.json'), JSON.stringify({ version, build, by: 'Golem' }));
      if (fs.existsSync(app)) { await this.drop(before); await this.move(app, before); } else if (gone && fs.existsSync(path.join(gone, 'resources', 'app', 'package.json'))) fs.cpSync(path.join(gone, 'resources', 'app'), before, { recursive: true });
      await this.move(next, app);
    } catch (e) { fs.rmSync(next, { recursive: true, force: true }); await this.back({ gone, here }); throw e; }
    try { this.tools.links(this.exe(), path.join(app, 'assets', 'icon.ico')); } catch { /* Golem can still start it */ }
    this.tell('Starting it'); this.tools.start(this.exe());
    if (!await this.comesUp(version)) {
      await this.tools.end(this.exe()); this.keep({ bad: build }); await this.back({ gone, here, bad: true }); const e = new Error(here ? `Anansi ${version} did not start, so Golem put ${here.version || 'the old one'} back.` : `Anansi ${version} did not start on this PC.`); this.audit.add({ actor: 'golem', action: 'New Anansi did not start', target: 'Anansi ' + version, outcome: 'failed' }); throw e;
    }
    if (gone) await this.drop(gone).catch(() => {}); if (here?.away) this.moved();
    this.keep({ bad: '', held: '', last: { version, from: here?.version || '', at: this.now().toISOString(), copy } }); this.audit.add({ actor: byOwner ? 'owner' : 'golem', action: here ? 'Anansi updated' : 'Anansi installed', target: 'Anansi ' + version, detail: here?.version ? 'It was ' + here.version : '' }); return { done: version, from: here?.version || '' };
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
    if (this.doing) throw new Error('Golem is still busy with Anansi.'); const app = this.app(), before = app + '.before', here = this.installed(); if (!fs.existsSync(before)) throw new Error('There is no Anansi from before on this PC.');
    this.doing = (async () => { this.tell('Putting the one from before back'); await this.close({ force: true }); this.copyData(here?.version); const away = app + '.away'; await this.drop(away); await this.move(app, away); try { await this.move(before, app); } catch (e) { await this.move(away, app); this.tools.start(this.exe()); throw e; } await this.move(away, before); this.keep({ held: this.list?.build || '' }); this.tools.start(this.exe()); this.audit.add({ actor: 'owner', action: 'Went back to an older Anansi', target: 'Anansi ' + (this.installed()?.version || '') }); })().finally(() => { this.doing = null; this.tell(''); });
    await this.doing;
  }
  // Takes the program off this PC. What Anansi keeps stays, unless the owner wants that gone too.
  async remove({ data = false } = {}) {
    if (this.doing) throw new Error('Golem is still busy with Anansi.'); const dir = this.where(); if (path.basename(dir).toLowerCase() !== 'anansi' || !fs.existsSync(this.exe())) throw new Error('Golem only removes Anansi from its own folder.'); this.tell('Removing Anansi');
    try { await this.close({ force: true }); const away = dir + '.away'; await this.drop(away); await this.move(dir, away); await this.drop(away); this.tools.unlink(); if (data) { fs.rmSync(this.data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); fs.rmSync(this.copies, { recursive: true, force: true }); } this.audit.add({ actor: 'owner', action: 'Anansi removed', detail: data ? 'With its settings and keys' : 'Its settings and keys were kept' }); } finally { this.tell(''); }
  }
}
module.exports = { AnansiPlace, BELONGINGS };
