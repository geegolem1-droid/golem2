'use strict';
// The browser of an Apollo agent for the owner's own Canvas. It shares the sign-in that the owner made by hand in Golem's Browser, so this one
// is held much tighter than a desk at the Round Table: only pages of the one school, only the kinds of page in OPEN, and nothing is ever sent.
// The one exception are the questions with which Canvas loads its own newer pages (GraphQL "query"); a "mutation" is a change and is refused.
const { sleep, clip } = require('../core/util.cjs'), { Desk, DeskError } = require('../table/desks.cjs'), { code } = require('./canvas-pages.cjs'), { addRule } = require('../web-watch.cjs');
const OPEN = /^\/(?:courses(?:\/\d+(?:\/(?:assignments(?:\/(?:syllabus|\d+(?:\/submissions\/\d+)?))?|grades|modules(?:\/items\/\d+)?|announcements|discussion_topics\/\d+|wiki|pages(?:\/[^/]+)?|files(?:\/(?:\d+|folder\/.*))?|quizzes(?:\/\d+)?))?)?)?\/?$/, FILE = /^\/courses\/\d+\/files\/(\d+)/, QUERY = new Set(['assignments_2', 'module_item_id', 'grading_period_id', 'wrap', 'page']);
const LOOKS = new Set(['script', 'stylesheet', 'image', 'font', 'xhr', 'other']), WAIT = 12000, STEP = 300, FILE_MOST = 20_000_000;
// Whether a page of the school may be opened. '' means yes.
function refused(u) { if (!OPEN.test(u.pathname)) return 'Golem does not open this part of Canvas.'; for (const k of u.searchParams.keys()) if (!QUERY.has(k)) return 'Golem does not open this part of Canvas.'; return ''; }
// Canvas asks for data with GraphQL. Only a question passes, never a change, and nothing that cannot be read here. What counts is the word in
// front of each part, so everything inside brackets and texts is taken out first.
function kinds(query) {
  const q = String(query || '').replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"/g, ' ').replace(/#.*/g, ' '); let deep = 0, out = ''; for (const c of q) { if ('{('.includes(c)) { if (!deep) out += c === '{' ? ' {} ' : ' '; deep++; } else if ('})'.includes(c)) { if (--deep < 0) return ['?']; } else if (!deep) out += c; }
  return deep ? ['?'] : out.split('{}').slice(0, -1).map(x => /^\s*(\w*)/.exec(x)[1]).concat(/\S/.test(out.split('{}').at(-1)) ? ['?'] : []);
}
function asksOnly(data) {
  try { const parts = (data || []).map(p => p.bytes); if (!parts.length || parts.some(b => !b)) return false; const j = JSON.parse(Buffer.concat(parts.map(b => Buffer.from(b))).toString('utf8')), list = Array.isArray(j) ? j : [j]; return list.length > 0 && list.every(x => { const k = kinds(x?.query); return k.length > 0 && k.every(w => ['', 'query', 'fragment'].includes(w)); }); } catch { return false; }
}
// All windows of these agents and the tabs of that account in Golem's Browser use one session, and a session has one watcher, which src/main/web-watch.cjs shares out. This rule only judges the
// agents' windows; what the owner does in a tab of their own passes. What nobody's window sent, as a worker in the background does, is stopped only when it is Canvas's.
const watched = new WeakMap();
function watch(ses) {
  let desks = watched.get(ses); if (desks) return desks; desks = new Map(); watched.set(ses, desks);
  addRule(ses, 'canvas desks', d => { const desk = desks.get(d.webContentsId); return desk ? desk.lets(d) : !(d.webContentsId === undefined && !['GET', 'HEAD'].includes(d.method) && [...desks.values()].some(k => d.url.startsWith(k.site + '/') || String(d.referrer || '').startsWith(k.site + '/'))); });
  ses.on('will-download', (e, _item, c) => { const desk = c && desks.get(c.id); if (desk) { e.preventDefault(); desk.why = 'That is a file.'; desk.file = true; } }); return desks;
}

class CanvasDesk extends Desk {
  // site: the address of the school's Canvas. storage: the session of the account the owner signed in with.
  constructor({ site, storage, ...o }) { super({ ...o, kept: true, isPrivate: true }); Object.assign(this, { site, storage, wait: WAIT }); }
  partition() { return this.storage; }
  guard(ses) { this.desks = watch(ses); }
  start() { if (this.open) return; super.start(); this.win.webContents.setFrameRate(8); const { id } = this.win.webContents; this.desks.set(id, this); this.win.once('closed', () => this.desks.delete(id)); }
  outside(url) { return new URL(url).origin === this.site && this.allow === this.site ? Promise.resolve(true) : super.outside(url); }
  async lets(d) {
    const u = new URL(d.url), home = u.origin === this.site, get = ['GET', 'HEAD'].includes(d.method);
    if (d.resourceType === 'mainFrame') {
      if (!get) { this.why = 'The page wanted to send something, and an agent never does.'; return false; }
      if (!home || /^\/(?:login|logout|saml|enroll)\b/.test(u.pathname)) { this.gone = home ? 'out' : u.host; this.why = home ? 'Canvas wants you to sign in.' : `Canvas sent Golem to ${u.host}.`; return false; }
      this.why = refused(u); if (this.why) return false; if (!await this.outside(d.url)) { this.why = 'There is no such website.'; return false; }
      if (this.allow !== this.site) { if (!await this.web.allowed(u)) { this.robots = true; this.why = `${u.hostname} asks programs not to read this page.`; return false; } await this.web.polite(u.hostname); } return true;
    }
    if (d.resourceType === 'subFrame') return home && get && !/^\/(?:courses\/\d+\/)?external_tools/.test(u.pathname); // tools and films from other websites stay out
    if (['data:', 'blob:'].includes(u.protocol)) return true; if (!LOOKS.has(d.resourceType)) return false;
    if (!get) return home && u.pathname === '/api/graphql' && d.method === 'POST' && asksOnly(d.uploadData);
    return u.protocol === 'https:' || home ? this.outside(d.url) : false;
  }
  fail(message, code) { return new DeskError(message, code); }
  // Opens a page and waits until the reader finds what belongs there. Canvas fills many pages only after they are loaded.
  async visit(path, what, { signal, moves = null } = {}) { // moves: other pages of the school that may come in place of this one
    const want = new URL(path, this.site); this.gone = ''; this.robots = this.file = false;
    try {
      return await this.load(want.href, async () => {
        const began = Date.now(), end = began + this.wait, look = code(what); let r = null;
        for (;;) {
          r = await this.run(look); if (!this.open || !r) { signal?.throwIfAborted(); throw this.fail('That page does not answer.', 'down'); } this.text = ''; this.links = [];
          if (r.state.human) throw this.fail(`${want.host} wants to know whether a person is there. An agent never answers that.`, 'human'); if (r.state.login) throw this.fail('Canvas wants you to sign in.', 'out');
          if (this.code === 429 || (this.code === 403 && !r.state.canvas)) throw this.fail(`${want.host} does not let Golem in right now (${this.code}).`, this.code === 429 ? 'busy' : 'closed'); if (this.code >= 500) throw this.fail(`Canvas answered with an error (${this.code}).`, 'down'); if (this.code === 404) throw this.fail('That page does not exist.', 'gone');
          if (!r.state.in && Date.now() > began + this.wait / 4) throw this.fail(r.state.canvas ? 'Canvas wants you to sign in.' : `${want.host} does not look like Canvas.`, r.state.canvas ? 'out' : 'strange'); if (r.state.in && (r.state.no || this.code === 401 || this.code === 403)) throw this.fail('Your school keeps this page closed.', 'hidden');
          const now = new URL(r.at).pathname; if (r.state.in && now.replace(/\/$/, '') !== want.pathname.replace(/\/$/, '') && !moves?.test(now)) throw this.fail('Your school keeps this page closed.', 'hidden'); // Canvas goes to the start page of the class instead
          if (r.page?.ready || Date.now() > end) { await this.painted(); return { ...r.page, ready: !!r.page?.ready, who: r.state.who, zone: r.state.zone }; } await sleep(STEP, signal);
        }
      }, { signal });
    } catch (e) { if (this.gone) { this.last = null; this.shot = ''; this.change('shot'); } /* nothing was let in, so there is only an empty page */ throw this.told(e, signal); }
  }
  // The page goes by quickly, so its picture is taken once it shows what was read. Whoever watches sees that, and not an empty page.
  async painted() { const c = this.win?.webContents; if (!c || c.isDestroyed()) return; await Promise.race([this.run('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))').then(() => new Promise(r => { c.once('paint', () => r()); c.invalidate(); })), sleep(900)]).catch(() => {}); this.snap(); }
  told(e, signal) { if (signal?.aborted) return signal.reason || e; if (this.gone === 'out') return this.fail('Canvas wants you to sign in.', 'out'); if (this.gone) return Object.assign(this.fail(`Canvas sent Golem to ${this.gone} in place of the page.`, 'out'), { host: this.gone }); if (this.robots) return this.fail(this.why, 'closed'); return e; }
  // The page as words and links, for an agent in a chat.
  async open_(path, { signal } = {}) { this.gone = ''; this.robots = this.file = false; try { return await this.load(new URL(path, this.site).href, async () => { await this.settled(signal); return this.read(); }, { signal }); } catch (e) { throw this.told(e, signal); } }
  // Canvas fills a page in after it is loaded, so its words count once they stop growing.
  async settled(signal) { let last = -1; for (let i = 0; i < 14; i++) { await sleep(450, signal); const n = await this.run('document.body ? document.body.innerText.length : 0'); if (n && n === last) return; last = n; } }
  // A file from Canvas, only into memory. The address has to be a file of the school; where Canvas keeps it is Canvas's business.
  async fetchFile(path, { signal } = {}) {
    const u = new URL(path, this.site), id = FILE.exec(u.pathname)?.[1]; if (u.origin !== this.site || !id) throw this.fail('That is not a file in Canvas.', 'file'); this.start(); if (this.allow !== this.site) await this.web.polite(u.hostname, signal);
    const r = await this.ses.fetch(`${u.origin}${/^\/courses\/\d+\/files\/\d+/.exec(u.pathname)[0]}/download?download_frd=1`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000) }); this.used = Date.now();
    if (!r.ok) throw this.fail(r.status === 404 ? 'That file does not exist any more.' : `Canvas does not give out this file (${r.status}).`, 'file'); if (/^text\/html/.test(r.headers.get('content-type') || '') && !/attachment/i.test(r.headers.get('content-disposition') || '')) throw this.fail('Canvas showed a page in place of the file. It may be locked, or you may have to sign in again.', 'file');
    if (+r.headers.get('content-length') > FILE_MOST) throw this.fail('That file is too large.', 'file'); const data = Buffer.from(await r.arrayBuffer()); if (data.length > FILE_MOST) throw this.fail('That file is too large.', 'file');
    const cd = r.headers.get('content-disposition') || '', star = /filename\*=(?:UTF-8|utf-8)''([^;]+)/.exec(cd)?.[1]; let name = ''; try { name = star ? decodeURIComponent(star) : /filename="?([^";]+)"?/.exec(cd)?.[1] || ''; } catch { /* an odd name */ } return { name: clip(name, 200), data };
  }
}
module.exports = { CanvasDesk, asksOnly, refused, OPEN, FILE };
