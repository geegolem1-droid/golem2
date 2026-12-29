'use strict';
const path = require('node:path');

const DOC_TITLE = 'Golem tools and menus for Athena';
const executableName = value => String(value || '').split(/[\\/]/).at(-1).toLowerCase();
const RAIL = [
  'Chats: start a new High John chat; chat with Apollo or Chronos from Agents.',
  'Systems: keys and accounts, AI provider, permissions, privacy, backups, activity, updates and About.',
  'School: Planner, Briefing, School, Notes, Canvas, Grades and Recruiting. Tools: Knowledge, Automations, Research and Computer.',
  'Athena, above Systems: a click starts Athena, a right-click opens its settings in Golem.',
  'Email: inbox, approvals and update requests.',
  'Call: start a spoken conversation with an agent; optional local camera preview.',
  'Browser: web pages in tabs inside the Golem window, an account to sign in with, Apollo chat and missions, browser-session history.',
  'Tools, Request Center: updates to Golem. Agents: the agent team, the Productivity department, and the Development department with its group chat.',
  'Productivity: Apollo-team assignment chats and missions.'
];

const NOTES = 'anansi-notes', WAITS = 20; // Notes for Athena that it has not got yet.
class AnansiBridge {
  // link and place are Athena's door and its program folder, see src/main/anansi. state(): what Athena may know about Golem.
  constructor({ store, library, supermemory, actions, fs, platform, home, localAppData, selectPath, launch, link = null, place = null, state = () => ({ locked: true, pin: true, call: '' }), notices = null, audit = null, send = () => {} }) {
    Object.assign(this, { store, library, supermemory, actions, fs, platform, home, localAppData, selectPath, launch, link, place, state, notices, audit, send });
    this.docId = ''; this.told = ''; this.later = 0;
    if (link) { link.onReady = () => { this.told = ''; this.tell(); this.guideOver(); }; link.onChange = () => this.send('anansi', null); }
    if (place) place.onChange = () => this.send('anansi', null);
  }
  // Looks for Athena, keeps it told whether Golem is locked, and puts a newer one in place when it is not busy.
  begin({ first = 15000, every = 2000 } = {}) {
    this.link?.start(); const beat = setInterval(() => this.tell(), every); beat.unref?.();
    const keep = setInterval(() => this.upkeep(), 60000); keep.unref?.(); const soon = setTimeout(() => this.upkeep(), first); soon.unref?.();
    this.end = () => { clearInterval(beat); clearInterval(keep); clearTimeout(soon); this.link?.stop(); };
  }
  tell() { if (!this.link?.on) return; const now = this.state(), text = JSON.stringify(now); if (text !== this.told) { this.told = text; this.link.ask('golem', now).catch(() => { this.told = ''; }); } if (!now.locked) void this.deliver(); }
  guideOver() { this.link.ask('guide', { text: this.guide() }, 15000).catch(() => {}); }
  async upkeep() {
    if (!this.place || Date.now() < this.later || this.state().frozen || !this.place.due()) return null; const was = this.place.describe();
    try {
      const r = await this.place.install(); if (r.waiting) { this.later = Date.now() + 3 * 60000; return r; }
      this.notices?.add({ key: 'anansi-' + r.done, title: `Athena ${r.done} is on your PC`, body: `${r.from ? `It was ${r.renamed ? 'Anansi ' : ''}${r.from}. ` : ''}${r.renamed ? 'Say "Athena" now. "Anansi" still works too. ' : ''}Your keys and settings are the same.${r.renamed ? ' Do "Practise its name" once in its settings, so it knows the new name in your voice.' : ' Golem keeps it up to date from now on.'}`, open: 'anansi', source: 'Athena' }); return r;
    } catch (e) { this.later = Date.now() + 30 * 60000; this.notices?.add({ key: 'anansi-failed-' + was.offered, title: 'The new Athena is not in place yet', body: e.message, open: 'anansi', source: 'Athena' }); return null; }
  }
  async install() { const r = await this.place.install({ byOwner: true }); return { ...this.status(), ...r }; }
  async goBack() { await this.place.goBack(); return this.status(); }
  async remove({ data }) { await this.place.remove({ data }); return this.status(); }
  setAuto(on) { this.place.keep({ auto: on, ...(on ? { held: '', bad: '' } : {}) }); return this.status(); }
  // Athena's own settings window. It starts Athena first when that is needed.
  async settings() {
    if (!this.link) throw new Error('This only works on Windows.');
    if (!this.link.on) { await this.start(); for (let i = 0; i < 100 && !this.link.on; i++) { this.link.look(); await new Promise(r => setTimeout(r, 200)); } }
    if (!this.link.on) throw new Error('This Athena cannot be reached from Golem. Press Update on this page, or open Athena and choose Settings under its three dots.'); await this.link.ask('settings', {}); return this.status();
  }
  // The owner is talking to Athena at this moment, or it is talking. High John does not listen then, so only one of them answers.
  get speaks() { return !!this.link?.on && this.link.state?.mine === true; }
  get reachable() { return !!this.link?.on && !this.state().locked; }
  // Something Athena should know. It waits here until Athena is open and Golem is unlocked. Resolves to true when Athena has it.
  async note({ id, title, text }) { this.store.update(NOTES, [], rows => { const i = rows.findIndex(r => r.id === id); if (i >= 0) rows.splice(i, 1); rows.push({ id, title, text }); rows.splice(0, Math.max(0, rows.length - WAITS)); }); await this.deliver(); return !this.store.get(NOTES, []).some(r => r.id === id); }
  deliver() {
    if (!this.link?.on || this.state().locked || !this.store.get(NOTES, []).length) return this.going || Promise.resolve();
    return this.going ||= (async () => { for (const row of [...this.store.get(NOTES, [])]) { await this.link.ask('note', row); this.store.update(NOTES, [], rows => { const i = rows.findIndex(r => r.id === row.id && r.text === row.text); if (i >= 0) rows.splice(i, 1); }); } })().catch(() => {}).finally(() => { this.going = null; });
  }
  // Where Golem puts it, and where it is: the owner may have shown Golem another Anansi.exe.
  own() { return this.platform === 'win32' ? path.join(this.localAppData || path.join(this.home, 'AppData', 'Local'), 'Programs', 'Anansi', 'Anansi.exe') : ''; }
  executable() { return this.store.get('anansi-executable', '') || this.own(); }
  available() {
    const executable = this.executable();
    try { return !!executable && executableName(executable) === 'anansi.exe' && this.fs.statSync(executable).isFile(); }
    catch (error) { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false; throw error; }
  }
  status() {
    const cloud = this.supermemory.describe();
    const guide = this.library.all().find(row => row.source?.kind === 'anansi-bridge');
    return { executable: this.executable(), available: this.available(), supermemory: cloud.on, librarySync: cloud.send.library, guidePrivate: !!guide?.private, error: cloud.error || '', ...(this.place ? { place: this.place.describe() } : {}), linked: !!this.link?.on, version: this.link?.version || '', now: this.link?.state || null, waiting: this.link ? this.store.get(NOTES, []).length : 0 };
  }
  async choose() {
    const executable = await this.selectPath();
    if (!executable) return this.status();
    if (executableName(executable) !== 'anansi.exe') throw new Error('Choose Anansi.exe. The program file of Athena still has that name.');
    let stat;
    try { stat = this.fs.statSync(executable); } catch (error) { if (error.code === 'ENOENT') throw new Error('That Anansi.exe file no longer exists.'); throw error; }
    if (!stat.isFile()) throw new Error('Choose the Anansi.exe application file.');
    this.store.set('anansi-executable', executable);
    return this.status();
  }
  // Starts Athena. When it is already running, a conversation with it opens.
  async open() {
    if (this.link?.on) { await this.link.ask('talk', {}); return { ...this.status(), talking: true }; }
    return this.start();
  }
  async start() {
    const executable = this.executable();
    if (!this.available()) throw new Error('Athena was not found on this PC. Its program file is Anansi.exe. Install it on Athena\'s page, or show Golem where it is.');
    const error = await this.launch(executable);
    if (error) throw new Error('Could not launch Athena: ' + error);
    return this.status();
  }
  guide() {
    const actions = this.actions.list().sort((a, b) => a.id.localeCompare(b.id));
    const tools = actions.map(tool => `- ${tool.id} — ${tool.title} [${tool.scope}; level ${tool.level}; ${tool.use.join(', ')}]: ${tool.about}\n  Input schema: ${JSON.stringify(tool.input)}`).join('\n');
    const text = [
      'Purpose: Reference map for Athena to answer questions about the Golem desktop app. This is capability documentation only; Athena cannot operate Golem through it.',
      'Use this shared Supermemory guide to find Golem navigation, features and tool names. Golem refreshes it when the app starts after an update.',
      'Navigation:', ...RAIL,
      'Agent team: Apollo orchestrates Assignment bot, Calendar bot, GradeBot, RubricChaser and Progress report bot. Chronos, Eshu and Gid Bot are staff roles. High John is Golem’s built-in chat assistant.',
      'Available Golem actions (names, scopes and permission levels):', tools
    ].join('\n');
    return text.slice(0, 400000);
  }
  updateGuide() {
    const text = this.guide();
    const existing = this.library.all().find(row => row.source?.kind === 'anansi-bridge');
    if (existing) {
      const current = this.library.get(existing.id);
      if (current.title !== DOC_TITLE || current.text !== text) this.library.edit(existing.id, { title: DOC_TITLE, text, source: { kind: 'anansi-bridge' } });
      this.docId = existing.id;
    } else {
      this.docId = this.library.add({ type: 'note', title: DOC_TITLE, text, tags: ['Athena', 'Golem'], source: { kind: 'anansi-bridge' } }).id;
    }
    return { id: this.docId, characters: text.length };
  }
  async sync() {
    this.updateGuide();
    const result = await this.supermemory.sync();
    return { ...this.status(), waiting: result.waiting, error: result.error || '' };
  }
}

module.exports = { AnansiBridge, DOC_TITLE };
