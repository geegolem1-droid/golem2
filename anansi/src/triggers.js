// Things the person asked Anansi to watch for, and what to say or do when they happen.
// Most kinds need no AI: a window opening or closing, words appearing in a window, a new file, and a chat that has finished a reply.
// "screen" lets an AI look when the screen has changed. Nothing here is ever set up by Anansi itself.
var fs = require('node:fs');
var path = require('node:path');
var { Kept, isSecret } = require('./keep');
var { clean } = require('./uia');
var { isWriting, newest, copyButtons, withoutFields, linesOf, plain } = require('./chat');

var KINDS = ['window', 'text', 'file', 'screen', 'reply'];
var PUTS = ['paste', 'clipboard', 'file', 'note'];
var FOLDERS = ['downloads', 'desktop', 'documents'];
var GAP = { window: 1500, text: 4000, file: 3000, reply: 2000 };
var HOURS = { screen: 4, window: 24 * 7, text: 24 * 7, file: 24 * 7, reply: 24 };
var MOST_HOURS = { screen: 24, window: 720, text: 720, file: 720, reply: 720 };
var MOST = 20;
var CALM_MS = 20000; // Between two times that the same one goes off.
var FLOOD = { times: 6, ms: 10 * 60000 };
var CHATTY = 30; // A chat may well answer more often than anything else.
var ROUNDS = 3; // How often watches may set each other off by sending into each other's chats.
var STILL = { after: 2, alone: 3 }; // How many looks in a row without a change make a reply finished: after a Stop button was seen, and without one.
var UNFINISHED = /\.(crdownload|part|partial|tmp|temp|download|opdownload|!ut)$|^~\$|^\.|^(desktop\.ini|thumbs\.db)$/i;
var ONE_BY_ONE = new Set(['file', 'reply']);
var squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
var time = (t) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

var Triggers = class extends Kept {
  // windows(): the open ones, without private ones. read(window): the words in it, or null when it cannot be read.
  // changed(id): whether the screen changed since that one last asked. judge(trigger): { happened, saw } from an AI, or null.
  // folder(name): where Downloads and the others are. fire(trigger, detail) says and does it. onChange() after every change.
  // told(text): something the person should be able to read, such as that a watch has ended.
  // chat(place): { hwnd, title, url, text, fields, buttons } of a chat, or null while it cannot be seen. whose(lines): { reply, from, to } from an AI,
  // only for chats that do not say who wrote what. put(trigger, reply) copies the reply and puts it where the person said.
  constructor(file, deps) {
    super(file, { next: 1, list: [] });
    Object.assign(this, { busy: () => false, onChange: () => {}, told: () => {}, now: Date.now }, deps);
    this.state = new Map(); // What each one saw last. Starts fresh after a restart, so nothing old goes off.
    this.running = null;
    this.turn = Promise.resolve();
  }
  get list() { return this.data.list; }
  get active() { return this.list.filter((t) => !t.paused); }

  // Checks what the AI wants to set up. words: how the person would read it.
  check(a) {
    const text = (v, most) => squash(v).slice(0, most);
    const kind = KINDS.includes(a.kind) ? a.kind : null;
    if (!kind) throw new Error(`kind must be ${KINDS.join(', ')}`);
    const f = { kind, what: text(a.what, 300), lookFor: text(a.look_for, 120), gone: !!a.gone, window: text(a.window, 120), tell: text(a.tell, 240), do: text(a.do, 600), again: !!a.again };
    if (kind === 'reply') f.what = f.what || '-';
    if (!f.what) throw new Error('Say in what what has to happen');
    if ((kind === 'window' || kind === 'text') && clean(f.lookFor).length < 2) throw new Error(kind === 'window' ? "Give part of the app's or window's name in look_for" : 'Give the exact words in look_for');
    if (kind === 'file' && f.gone) throw new Error('Only new files can be noticed, not files that go away');
    if ([f.what, f.lookFor, f.tell, f.do].some(isSecret)) throw new Error('Leave passwords, codes and card numbers out of it');
    if (kind === 'file') f.folder = FOLDERS.includes(a.folder) ? a.folder : 'downloads';
    if (kind === 'reply') {
      if (!a.chat?.hwnd) throw new Error('Say which window the chat is in');
      f.chat = a.chat;
      if (!f.what || f.what === '-') f.what = `${text(a.chat.title, 80)} has a new reply`;
      f.put = PUTS.includes(a.put) ? a.put : a.to ? 'paste' : f.do || f.tell ? '' : 'clipboard';
      if (f.put === 'paste') {
        if (!a.to?.hwnd) throw new Error('Say in to_window which window to paste it in');
        f.to = a.to;
        f.field = text(a.to_field, 80);
        f.where = a.at_cursor ? 'cursor' : 'end';
        f.send = !!a.send;
        if (f.send && a.to.hwnd === a.chat.hwnd) throw new Error('It cannot send the reply back into the same chat, because then it would go on forever. It can paste it there without sending.');
      }
    }
    if (kind === 'screen') f.every = Math.min(300, Math.max(5, Math.round(Number(a.every_seconds) || 15)));
    const hours = Math.min(MOST_HOURS[kind], Math.max(1 / 60, Number(a.for_hours) || HOURS[kind]));
    f.until = this.now() + hours * 3600000;
    if (!f.tell && !f.do && !f.put) f.tell = f.what;
    // Whether it may press Send for its job. Only when the person said so, which computer.js checks.
    if (a.send && f.do) f.send = true;
    if (this.list.length >= MOST) throw new Error(`There are already ${MOST} of these. Cancel one first.`);
    return { fields: f, words: this.sentence(f) };
  }
  sentence(t) {
    const name = (w) => `"${squash(w?.title).slice(0, 60)}"`;
    const put = !t.put ? '' : `copy the whole reply${{ clipboard: ' to the clipboard', file: ' into a file in Documents\\Anansi', note: ' into a note on the screen', paste: ` and paste it ${t.field ? `in "${t.field}" in` : t.where === 'cursor' ? 'at the cursor in' : 'at the end in'} ${name(t.to)}${t.send ? ', then press Send' : ', without sending it'}` }[t.put]}`;
    const then = [put, t.tell && `say "${t.tell}"`, t.do && `do this: ${t.do}${t.send && !t.to ? ' (it may press Send for this)' : ''}`].filter(Boolean).join(', then ');
    return `${t.again ? 'Every time' : 'When'}: ${t.what}\nThen ${then}`;
  }
  add(fields) {
    const t = { id: this.data.next++, at: this.now(), fired: 0, paused: false, ...fields };
    this.list.push(t);
    this.changedList();
    return t;
  }
  find(id) {
    const t = this.list.find((x) => x.id === Number(id)) || (this.list.length === 1 && (id === undefined || id === null) ? this.list[0] : null);
    if (!t) throw new Error(`There is no such watch. ${this.describe()}`);
    return t;
  }
  cancel(id) {
    const t = this.find(id);
    this.data.list = this.list.filter((x) => x !== t);
    this.state.delete(t.id);
    this.changedList();
    return t;
  }
  pause(id, on) {
    const t = this.find(id);
    t.paused = !!on;
    if (!on) { t.why = ''; t.round = 0; t.until = Math.max(t.until, this.now() + 3600000); this.state.delete(t.id); }
    this.changedList();
    return t;
  }
  changedList() { this.save(); this.onChange(); }
  describeOne(t) {
    return `${t.id}. ${this.sentence(t).replace('\n', '. ')}. ${t.again ? 'Every time' : 'Once'}, until ${time(t.until)}${t.paused ? `. Paused${t.why ? `: ${t.why}` : ''}` : ''}.`;
  }
  describe() { return this.list.length ? this.list.map((t) => this.describeOne(t)).join('\n') : 'Nothing is being watched.'; }

  // Called about once a second. One check at a time, and never two of the same.
  tick() {
    if (this.checking) return this.turn;
    this.checking = true;
    this.turn = this.round().catch(() => {}).finally(() => { this.checking = false; });
    return this.turn;
  }
  async round() {
    for (const t of [...this.active]) {
      const now = this.now();
      if (now > t.until) {
        this.cancel(t.id);
        this.told(`I stopped watching for this, because its time is up: ${t.what}`);
        continue;
      }
      if (this.running) return; // The job of one of them. It must not set off another by what it does on the screen.
      const s = this.state.get(t.id) || {};
      if (now < (s.next || 0)) continue;
      if (t.kind === 'screen' && this.busy()) continue;
      s.next = now + (t.kind === 'screen' ? t.every * 1000 : GAP[t.kind]);
      this.state.set(t.id, s);
      const seen = await this[`see_${t.kind}`](t, s).then((x) => { s.failed = 0; return x; }, () => { s.failed = (s.failed || 0) + 1; return null; });
      if (s.failed >= 12 && this.list.includes(t)) {
        t.paused = true;
        t.why = t.kind === 'screen' ? 'the AI could not look at the screen' : t.kind === 'file' ? 'the folder could not be read' : 'the windows could not be read';
        this.changedList();
        this.told(`I paused this watch, because ${t.why}: ${t.what}`);
        continue;
      }
      if (s.failed) s.next = this.now() + Math.min(300000, 5000 * 2 ** s.failed);
      if (!this.list.includes(t) || t.paused || !seen) continue; // Cancelled meanwhile, or nothing could be seen.
      const was = s.was;
      s.was = seen.now;
      // It has to become true. What was already so when the watching began is not news, except on the screen, where the AI was asked about it.
      // Every new file and every new reply is news of its own.
      if (!seen.now) continue;
      if (!ONE_BY_ONE.has(t.kind) && ((was === undefined && t.kind !== 'screen') || was === true)) continue;
      if (!ONE_BY_ONE.has(t.kind) && now - (s.firedAt || 0) < CALM_MS) { s.was = false; continue; }
      if (t.kind === 'reply' && this.circling(t)) {
        Object.assign(t, { paused: true, round: 0, why: 'two chats kept answering each other' });
        this.changedList();
        this.told(`I paused this, because the two chats kept answering each other: ${t.what}`);
        continue;
      }
      s.firedAt = now;
      await this.goOff(t, s, seen.detail);
    }
  }
  async goOff(t, s, detail = '') {
    const now = this.now();
    t.fired++;
    t.last = now;
    s.times = [...(s.times || []).filter((x) => now - x < FLOOD.ms), now];
    const flood = t.again && s.times.length >= (t.kind === 'reply' ? CHATTY : FLOOD.times);
    if (!t.again) this.data.list = this.list.filter((x) => x !== t);
    else if (flood) { t.paused = true; t.why = 'it went off too often'; }
    this.changedList();
    this.running = t;
    try { await this.fire(t, detail); } finally {
      this.running = null;
      // What its own job did on the screen is the new starting point.
      if (t.kind === 'window' || t.kind === 'text') s.was = undefined;
      // For a chat it is the page as it was, so an answer that came meanwhile is not missed.
      if (t.kind === 'reply') { Object.assign(s, { base: detail.page, text: detail.page, old: plain(detail.text), wrote: false, midway: false, still: 0 }); t.round = 0; }
      s.firedAt = this.now();
      s.next = s.firedAt + 2000;
    }
    if (flood) this.told(`I paused this, because it went off ${s.times.length} times in a few minutes: ${t.what}`);
  }

  async see_window(t) {
    const want = clean(t.lookFor);
    const found = (await this.windows()).find((w) => ` ${clean(`${w.title} ${w.process}`)} `.includes(want.length < 4 ? ` ${want} ` : want));
    return { now: t.gone ? !found : !!found, detail: found?.title || '' };
  }
  async see_text(t) {
    const text = await this.read(t.window);
    if (text === null || text === undefined) return null;
    const there = clean(text).includes(clean(t.lookFor));
    return { now: t.gone ? !there : there, detail: t.lookFor };
  }
  // A file counts when it is new, has stopped growing, and does not have the ending that browsers give to unfinished downloads.
  async see_file(t, s) {
    const dir = this.folder(t.folder);
    const want = squash(t.lookFor).toLowerCase().replace(/^\*(?=\.)/, '');
    const here = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((f) => f.isFile() && !UNFINISHED.test(f.name)).map((f) => f.name);
    if (!s.known) { s.known = new Set(here); s.sizes = new Map(); return { now: false }; }
    for (const name of here) {
      if (s.known.has(name)) continue;
      const size = await fs.promises.stat(path.join(dir, name)).then((x) => x.size, () => -1);
      if (size <= 0 || s.sizes.get(name) !== size) { s.sizes.set(name, size); continue; }
      s.known.add(name);
      s.sizes.delete(name);
      if (want && !(want.startsWith('.') ? name.toLowerCase().endsWith(want) : name.toLowerCase().includes(want))) continue;
      return { now: true, detail: name };
    }
    return { now: false };
  }
  // A chat has finished a reply when new words are there, nothing is being written any more, and the page has stood still for a few looks.
  async see_reply(t, s) {
    const now = await this.chat(t.chat);
    // Another tab in front, or the window is gone. That is no failure: it goes on when the chat is back.
    if (!now !== !!t.away) { t.away = !now; this.changedList(); }
    if (!now) { s.still = 0; return null; }
    // A new chat gets its own address with its first message.
    if (now.hwnd !== t.chat.hwnd || now.url && now.url !== t.chat.url) { Object.assign(t.chat, { hwnd: now.hwnd, title: now.title || t.chat.title }, now.url && { url: now.url }); this.save(); }
    const text = withoutFields(now.text, now.fields);
    const writing = isWriting({ ...now, text });
    const start = (from) => { Object.assign(s, { base: from, text: from, old: plain(newest('', from, now.buttons).lines.join(' ')), wrote: false, midway: false, still: 0 }); return { now: false }; };
    if (s.base === undefined) {
      start(text);
      // A reply that is being written while the watching starts counts, and then all of it.
      Object.assign(s, { wrote: writing, midway: writing }, writing && { old: '' });
      return { now: false };
    }
    if (writing) { Object.assign(s, { wrote: true, still: 0, text }); return { now: false }; }
    if (text !== s.text) { s.text = text; s.still = 0; return { now: false }; }
    if (text === s.base && !s.wrote) return { now: false };
    s.still++;
    if (s.still < (s.wrote ? STILL.after : STILL.alone)) return { now: false };
    let reply = newest(s.base, text, now.buttons);
    if (reply.mine) return { now: false }; // The person's own message. The reply is still to come.
    const canCopy = s.wrote && copyButtons(now.buttons).length > 0;
    let part = false;
    if (!reply.sure && !canCopy) {
      // This chat does not say who wrote what, so an AI looks at the new lines, once.
      const lines = (s.midway ? linesOf(text).filter((l) => l.trim()) : reply.lines).slice(-200);
      const cut = lines.length && this.whose ? await this.whose(lines, t.chat.title).catch(() => null) : null;
      if (cut && !cut.reply) return start(text);
      if (cut) reply = { sure: true, lines: lines.slice(cut.from - 1, cut.to) };
      else part = s.midway;
    }
    if (!reply.lines.length && !canCopy) return start(text);
    const words = reply.lines.join('\n').trim();
    // Something on the page changed, but the newest reply is the one that was there already.
    if (reply.sure && plain(words) === s.old) return start(text);
    return { now: true, detail: { text: words, lines: reply.lines, sure: reply.sure, part, page: text, hwnd: now.hwnd, title: now.title, buttons: now.buttons, canCopy } };
  }
  // Anansi itself sent something into this chat for another watch. The next reply there is its own doing.
  fed(hwnd, by) {
    for (const t of this.list) if (t.kind === 'reply' && t.chat.hwnd === hwnd) t.round = (by.round || 0) + 1;
  }
  // Two chats that keep answering each other would go on forever.
  circling(t) { return !!t.send && (t.round || 0) >= ROUNDS; }

  async see_screen(t, s) {
    if (s.looked && !(await this.changed(t.id))) return null;
    if (!s.looked) await this.changed(t.id);
    s.looked = true;
    const r = await this.judge(t);
    return r && { now: !!r.happened, detail: r.saw || '' };
  }
};
module.exports = { Triggers, KINDS, PUTS, FOLDERS, MOST, CALM_MS, FLOOD, ROUNDS };
