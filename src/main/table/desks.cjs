'use strict';
// The agents' own browsers. Each agent has one for itself, in a window nobody sees, on this PC: no cloud service, no account, no cost.
// It has a session of its own, so it knows neither the owner's sign-ins nor what another agent has open. It opens public pages, follows links and
// reads. It never types, sends a form, signs in, downloads or gets past a check for humans.
// What others may see of it is decided in screens.cjs. `private` marks one that nobody but the owner and its own agent may look into.
// For an agent that has to stay signed in somewhere: put({ who, kept: true, private: true }) before it is used.
const { sleep, clip } = require('../core/util.cjs'), { READ } = require('../browser.cjs'), { isPrivate } = require('../research/web.cjs');
const WIDTH = 1280, HEIGHT = 800, LONGEST = 25000, SETTLE = 700, PAGE = 8000, LINKS = 40, SHOT = 900, WORLD = 7302;
const CLOSED = new Set([401, 402, 403, 407, 429, 451]), HUMAN = /just a moment|attention required|verify (?:that )?you are (?:a )?human|are you a robot|unusual traffic|security check/i;
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// The links a person could see, and whether the page asks for a sign-in or a check for humans.
const MORE = `(() => {
  const shows = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; }, seen = new Set(), links = [];
  for (const a of document.querySelectorAll('main a[href],article a[href],[role=main] a[href],a[href]')) { const t = (a.innerText || a.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim(); let u; try { u = new URL(a.href); } catch { continue; } u.hash = ''; if (!/^https?:$/.test(u.protocol) || !t || seen.has(u.href) || u.href === location.href.split('#')[0] || !shows(a)) continue; seen.add(u.href); links.push({ text: t.slice(0, 80), url: u.href.slice(0, 1500) }); if (links.length >= ${LINKS}) break; }
  return { links, human: !!document.querySelector('iframe[src*="recaptcha/api2/anchor"],iframe[src*="hcaptcha.com"],iframe[src*="challenges.cloudflare.com"],#challenge-form'), title: document.title };
})()`;
class DeskError extends Error { constructor(m, code) { super(m); this.name = 'DeskError'; this.code = code; } }

class Desk {
  // web: Golem's rules for public pages (robots.txt, one page a second). allow: an address that tests may use though it is on this PC.
  constructor({ who, windows, web, change, eyes = () => 0, kept = false, isPrivate: closed = false, allow = '' }) {
    Object.assign(this, { who, windows, web, change, eyes, kept, private: closed, allow }); this.win = null; this.url = this.title = this.text = this.shot = this.why = ''; this.links = []; this.loading = false; this.at = 0; this.past = []; this.timer = null; this.used = Date.now(); this.began = 0; this.chat = ''; this.secret = this.follow = false; this.hosts = new Map();
  }
  get open() { return !!this.win && !this.win.isDestroyed(); }
  // An address on the home network is refused, whatever name it hides behind, for the page and for everything the page loads.
  async outside(url) {
    const u = new URL(url); if (['data:', 'blob:'].includes(u.protocol)) return true; if (!['https:', 'http:', 'wss:', 'ws:'].includes(u.protocol)) return false; if (this.allow && u.origin === this.allow) return true;
    const host = u.hostname.replace(/^\[|\]$/g, ''); if (/^[\d.]+$/.test(host) || host.includes(':')) return !isPrivate(host); const old = this.hosts.get(host); if (old && Date.now() - old.t < 60000) return old.ok;
    let ok = false; try { const { endpoints } = await this.ses.resolveHost(host); ok = endpoints.length > 0 && endpoints.every(e => !isPrivate(e.address)); } catch { /* no such name */ } this.hosts.set(host, { ok, t: Date.now() }); return ok;
  }
  async lets(d) {
    if (d.resourceType === 'media' || d.resourceType === 'object') return false; if (!await this.outside(d.url)) { if (d.resourceType === 'mainFrame') this.why = 'Golem does not open addresses on your own network, or there is no such website.'; return false; }
    if (d.resourceType !== 'mainFrame') return true; if (d.method !== 'GET') { this.why = 'The page wanted to send something, and an agent\'s browser never does.'; return false; }
    const u = new URL(d.url); if (this.allow && u.origin === this.allow) return true; if (!await this.web.allowed(u)) { this.why = `${u.hostname} asks programs not to read this page.`; return false; } await this.web.polite(u.hostname); return true;
  }
  // Where the pages keep what they need, and who watches over what they load. A desk that shares a sign-in has its own, see src/main/school/canvas-desk.cjs.
  partition() { return this.kept ? 'persist:golem-desk-' + this.who : 'golem-desk-' + this.who; }
  guard(ses) {
    ses.removeAllListeners('will-download'); ses.on('will-download', e => { e.preventDefault(); this.why = 'That is a file and not a page. Try read_page for it.'; });
    ses.webRequest.onBeforeRequest((d, cb) => { this.lets(d).then(ok => cb({ cancel: !ok }), () => cb({ cancel: true })); });
  }
  start() {
    if (this.open) return; const { BrowserWindow, session } = this.windows, ses = this.ses = session.fromPartition(this.partition(), { cache: this.kept });
    ses.setPermissionRequestHandler((_c, _k, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); this.guard(ses);
    this.began = Date.now(); const win = this.win = new BrowserWindow({ width: WIDTH, height: HEIGHT, show: false, skipTaskbar: true, focusable: false, webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false, devTools: false, disableDialogs: true, backgroundThrottling: false } }), c = win.webContents;
    c.setFrameRate(2); c.setAudioMuted(true); c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-attach-webview', e => e.preventDefault()); c.on('will-prevent-unload', e => e.preventDefault());
    c.on('paint', (_e, _r, image) => { this.last = image; this.timer ||= setTimeout(() => { this.timer = null; this.snap(); }, SHOT); this.timer.unref?.(); });
    c.on('did-navigate', (_e, url, code) => { this.code = code; this.url = url; this.title = hostOf(url); this.change(); }); c.on('did-navigate-in-page', (_e, url, main) => { if (main) this.url = url; }); c.on('page-title-updated', (_e, t) => { this.title = clip(t, 120); this.change(); });
    c.on('render-process-gone', () => this.close());
  }
  // The newest picture, small while it stands on the table and larger when the owner looks closer. Nobody watches: then none is made, but for the last one.
  snap(last = false) { const i = this.last, eyes = this.eyes(this.who); if (!i || i.isEmpty() || (!eyes && !last)) return; const big = eyes === 2, w = big ? 1200 : 560, img = i.getSize().width > w ? i.resize({ width: w, quality: 'better' }) : i; this.shot = 'data:image/jpeg;base64,' + img.toJPEG(big ? 78 : 68).toString('base64'); this.change('shot'); }
  // Another chat begins with an empty browser, so nothing of the one before shows up in it.
  forget() { this.url = this.title = this.text = this.shot = this.why = ''; this.links = []; this.past = []; this.at = 0; this.last = null; }
  // Opens a page and reads it. Gives what the agent gets to see.
  go(url, o = {}) { return this.load(url, async () => { await sleep(SETTLE, o.signal); return this.read(); }, o); }
  // then: what happens with the page once it is there, while it still counts as loading.
  async load(url, then, { signal } = {}) {
    signal?.throwIfAborted(); this.start(); const c = this.win.webContents, stop = () => { try { c.stop(); } catch { /* gone */ } }; this.why = ''; this.code = 0; this.loading = true; this.used = Date.now(); this.change(); signal?.addEventListener('abort', stop, { once: true }); let timer;
    try {
      const late = new Promise((_, no) => { timer = setTimeout(() => { stop(); no(new DeskError('That page took too long.', 'timeout')); }, LONGEST); });
      try { await Promise.race([c.loadURL(url), late]); } catch (e) { signal?.throwIfAborted(); if (e instanceof DeskError && !this.code) throw e; if (!this.why && !this.code) await new Promise(r => setTimeout(r, 250)); /* the word that it is a file comes a moment later */ if (this.why) throw new DeskError(this.why, 'closed'); if (!this.code) throw new DeskError(`${hostOf(url)} could not be opened.`, 'down'); /* a page that is there and still loads something is read as it is */ }
      return await then();
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); this.loading = false; this.change(); }
  }
  async run(code) { return Promise.race([this.win.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]), new Promise(r => { setTimeout(r, 5000, null).unref?.(); })]); }
  async read() {
    const got = await this.run(READ), more = await this.run(MORE), host = hostOf(this.url); if (!this.open || !got) throw new DeskError('That page does not answer.', 'down'); this.text = String(got.text || ''); this.links = Array.isArray(more?.links) ? more.links : []; this.title = clip(more?.title || host, 120); this.at = 0;
    if ((more?.human || HUMAN.test(this.title)) && this.text.length < 1500) { this.text = ''; throw new DeskError(`${host} wants to know whether a person is there. An agent never answers that. Try another page.`, 'closed'); }
    if (CLOSED.has(this.code)) throw new DeskError(`${host} does not let Golem read this page (${this.code}).`, 'closed'); if (this.code === 404 || this.code === 410) throw new DeskError('That page does not exist.', 'gone'); if (this.code >= 500) throw new DeskError(`${host} answered with an error (${this.code}).`, 'down');
    if (this.past.at(-1) !== this.url) { this.past.push(this.url); if (this.past.length > 20) this.past.shift(); } return this.part(got.closed);
  }
  part(signIn = false) { const from = this.at, text = this.text.slice(from, from + PAGE), left = this.text.length - from - text.length; return { title: this.title, url: this.url, text, ...(left > 0 ? { more: `${left} more characters. Use do: "more" for them.` } : {}), ...(signIn ? { note: 'This page also asks for a sign-in. You cannot sign in anywhere.' } : {}), ...(from ? {} : { links: this.links.map((l, i) => `${i + 1}. ${l.text}`) }) }; }
  // The next part of a long page. The page scrolls along, so whoever watches sees where the agent is.
  async more() { if (!this.text) throw new DeskError('No page is open.', 'none'); if (this.at + PAGE >= this.text.length) throw new DeskError('That was the end of the page.', 'end'); this.at += PAGE; if (this.open) await this.run(`scrollTo(0, ${(this.at / this.text.length).toFixed(3)} * document.documentElement.scrollHeight)`).catch(() => {}); this.used = Date.now(); return this.part(); }
  // The window goes, and with it everything the pages kept. The last picture and words stay, so the others still see what was there.
  close() { if (!this.win) return; clearTimeout(this.timer); this.timer = null; if (this.last) this.snap(true); this.last = null; const { win, ses } = this; this.win = null; this.loading = false; if (win && !win.isDestroyed()) win.destroy(); if (ses && !this.kept) ses.clearStorageData().catch(() => {}); this.change(); }
}

class Desks {
  constructor({ windows = null, web, allow = '', now = () => Date.now() }) { Object.assign(this, { windows, web, allow, now }); this.map = new Map(); this.listeners = new Set(); this.eyes = () => 0; this.room = null; }
  emit(who, what) { for (const fn of this.listeners) fn(who, what); }
  get can() { return !!this.windows; }
  get(who) { return this.map.get(who) || null; }
  put({ who, kept = false, private: closed = false }) { this.get(who)?.close(); const d = new Desk({ who, windows: this.windows, web: this.web, allow: this.allow, kept, isPrivate: closed, eyes: w => this.eyes(w), change: what => this.emit(who, what || 'state') }); this.map.set(who, d); return d; }
  // The desk of an agent. room() keeps the number of open ones small, see screens.cjs.
  for(who) { if (!this.can) throw new DeskError('Agents have a browser only in the app.', 'none'); const d = this.get(who) || this.put({ who }); this.room?.(d); return d; }
  close(who) { this.get(who)?.close(); }
  closeAll() { for (const d of this.map.values()) d.close(); }
  // A new job starts with empty desks, but one that stays signed in keeps its own.
  clear() { for (const [who, d] of this.map) { d.close(); if (!d.kept) this.map.delete(who); } }
}
module.exports = { Desks, Desk, DeskError, hostOf };
