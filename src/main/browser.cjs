'use strict';
// The browser inside Golem's own window: tabs, and a separate sign-in for each account. A web page is drawn by a view of its own on top of
// the window. It has no bridge to Golem, may ask for nothing but the whole screen, and only opens http and https.
const { newId, nowIso, clip } = require('./core/util.cjs'), { scrolls } = require('./core/frozen.cjs'), { TabGroups } = require('./tab-groups.cjs');

const HOME = 'https://www.google.com/', SIGN_IN = 'https://accounts.google.com/', MOST_TABS = 40, MOST_ACCOUNTS = 10, MAIN = 'main';
const BLANK = 'about:blank', CODE_WAIT = 10 * 60e3, STUCK = 3000, TOLD = 4000; // how long a sign-in may wait for its code, how long a page may take to close, and how long the words about full screen stay
const safeURL = value => {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw new Error('Enter a complete website address.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('The Golem browser only opens http and https pages.');
  return url.href;
};
const hostOf = url => { try { return new URL(url).hostname; } catch { return ''; } };
const emailIn = text => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text.toLowerCase() : '';
const signInPage = (email, at = SIGN_IN, home = HOME) => email ? `${at}AccountChooser?${new URLSearchParams({ Email: email, continue: home })}` : `${at}ServiceLogin?${new URLSearchParams({ continue: home })}`;
// Google can refuse a sign-in in a browser that is part of another app. These are the pages it then shows.
const refusedPage = url => { try { const u = new URL(url); return u.hostname === 'accounts.google.com' && (/\/signin\/rejected/.test(u.pathname) || (/\/oauth\/error/.test(u.pathname) && /disallowed_useragent/.test(u.search + Buffer.from(u.searchParams.get('authError') || '', 'base64url').toString('latin1')))); } catch { return false; } };
// The first account keeps the storage of earlier versions, so sign-ins made there still count.
const partition = id => 'persist:golem-browser' + (id === MAIN ? '' : '-' + id);
// Reads the page the way it looks: the text in its main part, what is selected, and how far down the owner is. It runs in a world of its own,
// so the page's scripts can neither see nor change it. What is typed into a field is never taken. `closed`: a password or card field shows.
const WORLD = 7301, READ = `(() => {
  const shows = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; }, docs = [document];
  for (const f of document.querySelectorAll('iframe')) try { if (f.contentDocument?.body && shows(f)) docs.push(f.contentDocument); } catch { /* another website */ }
  const words = d => { const all = d.body?.innerText || '', main = [...d.querySelectorAll('main,[role=main],article')].map(e => e.innerText || '').sort((a, b) => b.length - a.length)[0] || ''; return main.length > 400 && main.length > all.length * 0.3 ? main : all; };
  const text = docs.map(words).join('\\n\\n').replace(/[ \\t\\u00a0]+/g, ' ').replace(/ ?\\n ?/g, '\\n').replace(/\\n{3,}/g, '\\n\\n').trim(), high = Math.max(1, document.documentElement.scrollHeight);
  return { text: text.slice(0, 400000), picked: docs.map(d => String(d.getSelection?.() || '')).join('\\n').trim().slice(0, 20000), at: Math.min(1, scrollY / high), closed: docs.some(d => [...d.querySelectorAll('input[type=password],input[autocomplete^=cc-]')].some(shows)) };
})()`;
// The owner's own work on the page, for GradeBot: what is selected, or else the longest text in an editor, such as the answer box in Canvas.
// Small fields are left out, and so is every page part from another website.
const WORK = `(() => {
  const docs = [document]; for (const f of document.querySelectorAll('iframe')) try { if (f.contentDocument?.body) docs.push(f.contentDocument); } catch { /* another website */ }
  const picked = docs.map(d => String(d.getSelection?.() || '')).join('\\n').trim(), boxes = docs.flatMap(d => [...(d.body?.isContentEditable || d.designMode === 'on' ? [d.body] : []), ...d.querySelectorAll('textarea,[contenteditable=""],[contenteditable=true],[role=textbox]')]).filter(e => e.tagName !== 'INPUT');
  const text = boxes.map(e => (e.value ?? e.innerText ?? '').trim()).sort((a, b) => b.length - a.length)[0] || ''; return { picked: picked.slice(0, 200000), text: text.slice(0, 200000) };
})()`;
// A sign-in that is under way: a field for a password or for a code that was just sent. Only whether there is one.
const SIGNING = `[...document.querySelectorAll('input[type=password],input[autocomplete="one-time-code"]')].some(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; })`, FEW = 40, DOCUMENT = /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]{20,120})(?:[/?#]|$)/;
const MOST_TEXT = 12000, THIN = 250, DOC_WAIT = 40e3;
// A long page is cut to the part around what the owner sees, because every word of it counts at the AI.
const around = (text, at) => { if (text.length <= MOST_TEXT) return text; const from = Math.max(0, Math.min(text.length - MOST_TEXT, Math.round(text.length * at) - 2000)); return (from ? '[…] ' : '') + text.slice(from, from + MOST_TEXT) + (from + MOST_TEXT < text.length ? ' […]' : ''); };

class GolemBrowser {
  constructor({ WebContentsView, session, store, getWindow, send = () => {}, show = () => {}, openOutside = () => {}, isLocked = () => false, isFrozen = () => false, hasPin = () => false, home = HOME, signInAt = SIGN_IN }) {
    Object.assign(this, { WebContentsView, session, store, getWindow, send, show, openOutside, isLocked, isFrozen, hasPin, home, signInAt });
    this.tabs = []; // `view` is the page of a tab. It is null while the tab is only remembered.
    this.active = '';
    this.groups = new TabGroups(this); // which tabs belong together, and in which order they show
    this.sessionRow = null;
    this.lastChat = ''; // the side chat of the session before, so that it is still there on coming back
    this.remember();
    this.shown = false; // only while the Browser page of the window is open and nothing of Golem lies over it
    this.bounds = { x: 0, y: 0, width: 0, height: 0 };
    this.here = false; // the Browser page is the one that is open, also while a menu lies over it
    this.full = null; // the tab whose page fills the whole screen, such as a video, and how the window was before
    this.heldAt = 0;
    this.spoken = new Map(); // the languages each account asks websites for
    this.own = this.logins = this.gone_ = null; // bookmarks and settings of each account, and what fits a page; joined in logins/install.cjs
  }

  // ---- staying unlocked ----
  // The lock next to the tabs. While it is open, Golem does not lock by itself as long as the Browser page is in front of the owner. On any
  // other page, or with the window put away, the time counts as usual, from the moment the owner left. It holds off nothing but that clock:
  // locking by hand, and Windows locking itself, still lock Golem.
  get stay() { return !!this.store.get('browser-stay', {}).on; }
  setStay(on) { this.held(); this.store.set('browser-stay', { on: !!on }); this.held(); this.emit(); return this.state(); }
  held() { const win = this.getWindow(), on = this.stay && this.here && !this.isLocked() && !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized(); if (on) this.heldAt = Date.now(); return on; }
  setHere(here) { this.held(); this.here = here; this.held(); }
  // How long Golem was left alone, in seconds, from how long the PC was.
  quietFor(seconds) { return this.held() ? 0 : Math.min(seconds, Math.max(0, (Date.now() - this.heldAt) / 1000)); }

  // ---- accounts ----
  book() { const b = this.store.get('browser-accounts', {}), list = b.list?.length ? b.list : [{ id: MAIN, name: 'Main account', email: '' }]; return { list, current: list.some(a => a.id === b.current) ? b.current : list[0].id }; }
  account(id) { const a = this.book().list.find(x => x.id === id); if (!a) throw new Error('That browser account is not in the list any more.'); return a; }
  ses(id) {
    const ses = this.session.fromPartition(partition(id));
    ses.setPermissionRequestHandler((contents, permission, callback) => callback(permission === 'fullscreen' && this.mayFill(contents)));
    ses.setPermissionCheckHandler(() => false);
    const langs = this.own?.get(id).langs || []; if (langs.length && this.spoken.get(id) !== langs.join()) { this.spoken.set(id, langs.join()); ses.setUserAgent(ses.getUserAgent(), langs.join(',')); }
    return ses;
  }
  // Only looks whether Google's sign-in cookie is there. Its value is never read into Golem's data.
  async signedIn(id) { try { return (await this.ses(id).cookies.get({ url: this.signInAt, name: 'SID' })).length > 0; } catch { return false; } }
  async accounts() { const { list, current } = this.book(); return { current, list: await Promise.all(list.map(async a => ({ ...a, signedIn: await this.signedIn(a.id) }))) }; }
  save(book) { this.store.set('browser-accounts', book); this.emit(); }
  label(text, not) {
    const name = String(text || '').trim().replace(/\s+/g, ' '), email = emailIn(name);
    if (!name) throw new Error('Type the email address of the account, or a name for it.');
    if (this.book().list.some(a => a.id !== not && a.name.toLowerCase() === name.toLowerCase())) throw new Error('That account is in the list already.');
    return { name: clip(email || name, 80), email };
  }
  addAccount(text) {
    const book = this.book(), row = { id: newId('ba'), ...this.label(text) };
    if (book.list.length >= MOST_ACCOUNTS) throw new Error(`The browser keeps up to ${MOST_ACCOUNTS} accounts. Remove one first.`);
    this.save({ list: [...book.list, row], current: row.id });
    return this.accounts();
  }
  // An account for one purpose, such as Canvas. It is made once, and the owner's new tabs keep the account they had.
  keepAccount(name) {
    const book = this.book(), had = book.list.find(a => a.name.toLowerCase() === name.toLowerCase()); if (had) return had; if (book.list.length >= MOST_ACCOUNTS) throw new Error(`The browser keeps up to ${MOST_ACCOUNTS} accounts. Remove one first.`);
    const row = { id: newId('ba'), ...this.label(name) }; this.save({ ...book, list: [...book.list, row] }); return row;
  }
  renameAccount(id, text) { this.account(id); const book = this.book(), to = this.label(text, id); this.save({ ...book, list: book.list.map(a => a.id === id ? { ...a, ...to } : a) }); return this.accounts(); }
  // New tabs open with this account. A tab that is open keeps its own, because a page cannot change accounts without losing what is in it.
  useAccount(id) { this.account(id); this.save({ ...this.book(), current: id }); return this.accounts(); }
  async clear(id) { const ses = this.ses(id); await ses.clearStorageData(); await ses.clearCache(); await ses.clearAuthCache?.(); }
  async signOut(id) { this.account(id); await this.clear(id); for (const t of this.tabs) if (t.account === id) { t.kept = null; t.view?.webContents.reload(); } this.emit(); return this.accounts(); }
  async removeAccount(id) {
    this.account(id); if (id === MAIN) throw new Error('The first account stays. You can sign it out or rename it.');
    for (const t of this.tabs.filter(x => x.account === id)) this.drop(t);
    this.gone_?.(id); await this.clear(id); const book = this.book(), list = book.list.filter(a => a.id !== id);
    this.save({ list, current: book.current === id ? MAIN : book.current });
    if (!this.tabs.length) this.end(); else if (this.sessionRow) this.select(this.active); else this.emit();
    return this.accounts();
  }
  // Google's own sign-in page, with the address filled in. Golem never sees the password.
  signIn(id) { this.useAccount(id); this.reveal(); this.addTab(signInPage(this.account(id).email, this.signInAt, this.home)); return this.state(); }

  // ---- sessions ----
  list() { return this.store.get('browser-sessions', []); }
  logs() {
    const active = this.sessionRow ? [{ ...this.sessionRow, active: true }] : [];
    return [...active, ...this.list()].map(row => ({
      id: row.id, startedAt: row.startedAt, endedAt: row.endedAt || '',
      lengthMs: Math.max(0, Date.parse(row.endedAt || nowIso()) - Date.parse(row.startedAt)),
      chatId: row.chatId || '', active: !!row.active
    }));
  }
  begin() { if (!this.sessionRow) this.sessionRow = { id: newId('bs'), startedAt: nowIso(), chatId: this.lastChat }; }
  state() { return this.groups.onto(this.all()); }
  all() {
    const { list, current } = this.book(), now = this.tabs.find(t => t.id === this.active), nav = now?.view?.webContents.navigationHistory;
    return {
      sessionId: this.sessionRow?.id || '', chatId: this.sessionRow?.chatId || '', active: this.active, stay: this.stay, accounts: list, account: current, canBack: !!nav?.canGoBack(), canForward: !!nav?.canGoForward(), ...this.likes(now),
      tabs: this.tabs.map(({ id, url, title, icon, loading, account, refused, error }) => ({ id, url, title, icon, loading, account, refused, error }))
    };
  }
  // What the owner's own choices for the account of this tab say, for the bar: search engine, star, and how many sign-ins fit the page.
  likes(t) { const a = t?.account || this.book().current, o = this.own?.get(a); return o ? { search: this.own.get(this.book().current).search?.url || '', liked: { account: a, turn: this.own.turn, show: o.showBar }, star: !!t && this.own.starred(a, t.url), fits: t && this.logins ? this.logins.forPage(a, t.url).length : 0 } : {}; }
  emit() { this.keep(); this.send('browser-state', this.state()); }
  reveal() { if (!this.shown) this.show('browser'); }
  // Opens the browser, or a new tab in it. Links from other parts of Golem come here too.
  start(url = '', { reveal = false, email = '' } = {}) {
    const target = url && safeURL(url); if (target && this.isFrozen()) throw Object.assign(new Error('Golem is frozen.'), { code: 'frozen' }); // the tabs that are there can be read, and no other page opens
    this.begin();
    if (reveal) this.reveal(); // first, so that there is a window to put the tab in
    if (target) { const mine = email && this.book().list.find(a => a.email === email.toLowerCase()); this.addTab(target, mine ? { account: mine.id } : {}); } else if (!this.tabs.length) this.opening(); else this.select(this.active);
    this.emit();
    return this.state();
  }

  // The first tabs of a session: the start pages of the account, or its home page.
  opening() { const list = this.own?.get(this.book().current).start || []; if (!list.length) { this.addTab(); return; } for (const [i, u] of list.entries()) this.addTab(u, { behind: i > 0 }); }

  // ---- tabs ----
  // `made`: the page a website opened itself, from Chromium. `by`: the tab it came from.
  addTab(value, { account = this.book().current, behind = false, group = '', by = '', made = null } = {}) {
    if (this.tabs.length >= MOST_TABS) throw new Error('That is a lot of tabs. Close one first.');
    this.begin();
    // A page that a website opened starts as an empty one, and the website may write into it until the real page is there. So it goes by no other
    // address before that: else any website could show a sign-in of its own under Google's name.
    const url = made ? BLANK : safeURL(value || this.own?.get(account).home || this.home), id = newId('bt');
    this.tabs.push({ id, url, title: hostOf(url) || 'New tab', icon: '', loading: true, account, refused: false, error: '', from: '', view: null, kept: null, stays: false, group, by });
    if (!behind || !this.active) this.active = id;
    this.wake(this.tabs.at(-1), made); this.layout(); this.emit();
    return id;
  }
  // Opens the page of a tab. A tab that was only remembered gets back the pages it had been on, where each was scrolled to, and what was typed.
  wake(tab, made = null) {
    if (tab.view || !this.sessionRow) return;
    const { account, kept } = tab, view = new this.WebContentsView({ ...(made ? { webContents: made } : {}), webPreferences: { session: this.ses(account), contextIsolation: true, nodeIntegration: false, sandbox: true, disableHtmlFullscreenWindowResize: true, ...(this.own?.get(account).font ? { defaultFontSize: this.own.get(account).font } : {}) } }), page = view.webContents;
    Object.assign(tab, { view, kept: null, leaving: false, loading: true, error: '' });
    view.setBackgroundColor?.('#ffffff'); view.setBorderRadius?.(10);
    page.setWindowOpenHandler(({ url: target, disposition }) => {
      if (this.isFrozen() || !this.sessionRow) return { action: 'deny' }; // Golem is frozen, or the owner has left the Browser and this page only waits
      const own = !target || target === BLANK; // a page often opens an empty one first and sends it to the sign-in after that
      try {
        if (!own) safeURL(target); if (this.tabs.length >= MOST_TABS) return { action: 'deny' };
        if (disposition === 'background-tab') { if (!own) this.addTab(target, { account, behind: true, group: tab.group }); return { action: 'deny' }; }
      } catch { return { action: 'deny' }; /* The blocked target is not opened. */ }
      // The new page keeps its tie to the page that opened it. "Continue with Google" and the like need it to tell the website who signed in.
      // It gets the same settings as its opener: the same account, sandboxed, and no bridge to Golem.
      return { action: 'allow', outlivesOpener: true, createWindow: options => { const id = this.addTab(target, { account, group: tab.group, by: tab.id, made: options.webContents }); return this.tab(id).view.webContents; } };
    });
    page.on('will-navigate', (event, target) => { try { if (target !== BLANK) safeURL(target); } catch { event.preventDefault(); } });
    const change = patch => { if (tab.view !== view) return; Object.assign(tab, patch); if (this.tabs.includes(tab)) { this.layout(); this.emit(); } };
    // What stopped before it was there leaves the page that was there, so the tab goes back to that address.
    page.on('did-start-loading', () => change({ loading: true })); page.on('did-stop-loading', () => { const at = tab.error ? '' : page.getURL?.() ?? ''; change({ loading: false, ...(tab.error || at === tab.url || page.getURL === undefined ? {} : { url: at || BLANK, title: clip(page.getTitle?.() || hostOf(at) || 'New tab', 100) }) }); });
    page.on('did-start-navigation', d => { if (!d.isMainFrame || d.isSameDocument) return; tab.error = ''; tab.filled = false; if (hostOf(d.url) !== 'accounts.google.com') tab.from = ''; else if (!tab.from) tab.from = d.url; });
    const arrived = target => { this.onpage?.({ url: target, account, refused: refusedPage(target) }); change({ url: target, refused: refusedPage(target), ...(hostOf(target) === hostOf(tab.url) ? {} : { icon: '' }) }); };
    page.on('did-navigate', (_event, target) => { arrived(target); const zoom = this.own?.get(account).zoom[hostOf(target)]; if (zoom) page.setZoomFactor(zoom); }); page.on('did-navigate-in-page', (_event, target, main) => { if (main) arrived(target); });
    page.on('page-title-updated', (_event, title) => change({ title: String(title || hostOf(tab.url)).slice(0, 100) }));
    page.on('page-favicon-updated', (_event, list) => { void this.icon(tab, list?.[0]).then(icon => change({ icon })); });
    page.on('did-fail-load', (_event, code, _why, target, main) => { if (main && code !== -3) change({ url: target || tab.url, title: hostOf(target || tab.url), loading: false, error: code === -106 ? 'There is no internet connection.' : code === -105 ? 'No website was found at this address.' : 'This page could not be opened.' }); });
    page.on('render-process-gone', (_event, d) => { if (d.reason !== 'clean-exit') change({ loading: false, error: 'This page stopped working.' }); });
    page.on('enter-html-full-screen', () => { if (tab.view === view) this.fill(tab); }); page.on('leave-html-full-screen', () => { if (this.full?.tab === tab) this.leaveFull(); });
    page.on('will-prevent-unload', () => { tab.stays = true; tab.leaving = false; });
    page.once('destroyed', () => this.gone(tab, view));
    page.on('before-input-event', (event, input) => { if (this.key(input)) event.preventDefault(); });
    this.getWindow()?.contentView.addChildView(view);
    if (!made) (kept ? page.navigationHistory.restore(kept) : page.loadURL(tab.url)).catch(() => {});
  }
  // The little picture of a website, fetched the way the page itself would and handed over as data, because Golem's own page has no internet.
  async icon(tab, url) {
    try {
      if (/^data:image\/[\w.+-]+[;,]/.test(url || '')) return url.length < 100000 ? url : '';
      const r = await this.ses(tab.account).fetch(safeURL(url), { credentials: 'omit' }), type = (r.headers.get('content-type') || '').split(';')[0].trim();
      if (!r.ok || !/^image\/[\w.+-]+$/.test(type)) return '';
      const data = Buffer.from(await r.arrayBuffer()); return data.length && data.length < 75000 ? `data:${type};base64,${data.toString('base64')}` : '';
    } catch { return ''; }
  }
  tab(id = this.active) {
    const row = this.tabs.find(x => x.id === id);
    if (!row) throw new Error('That browser tab is no longer open.');
    return row;
  }
  navigate(url, id = this.active) {
    const row = this.tab(id), target = safeURL(url);
    Object.assign(row, { ...(row.by && row.view ? {} : { url: target }), error: '', refused: false }); // the website behind a pop-up can still write into it, so its address waits for the page
    if (!row.view) { row.kept = null; this.wake(row); return this.select(row.id); }
    row.view.webContents.loadURL(target).catch(() => {});
    this.layout(); if (this.shown) row.view.webContents.focus();
    this.emit();
    return this.state();
  }
  select(id) { const row = this.tab(id); this.active = id; this.wake(row); this.layout(); this.emit(); return this.state(); }
  drop(row) {
    const i = this.tabs.indexOf(row); if (i < 0) return;
    const near = this.groups.near(row); this.tabs.splice(i, 1); if (this.active === row.id) this.active = near?.id || '';
    this.shut(row);
  }
  // Ends the page of a tab at once.
  shut(row) { if (this.full?.tab === row) this.unfill(); const { view } = row; row.view = null; if (view) try { this.getWindow()?.contentView.removeChildView(view); view.webContents.close(); } catch { /* The window may already be closing. */ } }
  // A page ended. One that closed itself, as a sign-in in a tab of its own does, takes its tab along. One that Golem closed on leaving is only
  // remembered, and when the owner is back already, the tab in front opens again.
  gone(row, view) {
    if (row.view !== view) return; if (this.sessionRow && !row.leaving) { const back = this.active === row.id && this.tabs.find(t => t.id === row.by); this.closeTab(row.id); if (back) this.select(back.id); return; } this.shut(row); row.loading = false;
    if (this.sessionRow && this.tabs.includes(row)) this.select(this.active);
  }
  closeTab(id = this.active) {
    const row = this.tabs.find(x => x.id === id);
    if (!row) return this.state();
    this.drop(row);
    if (!this.tabs.length) this.addTab(); else this.select(this.active);
    return this.state();
  }
  back() { const n = this.tab().view.webContents.navigationHistory; if (n.canGoBack()) n.goBack(); }
  forward() { const n = this.tab().view.webContents.navigationHistory; if (n.canGoForward()) n.goForward(); }
  reload() { const t = this.tab(); if (t.error) this.navigate(t.url); else t.view.webContents.reload(); }
  stop() { this.tab().view.webContents.stop(); }
  // The same page in the owner's usual browser, for example when Google refuses a sign-in here.
  outside() { const t = this.tab(), url = safeURL(t.refused && t.from ? t.from : t.url); this.openOutside(url); }
  // The keys people know from Chrome, while a web page has the keyboard. Everything else belongs to the page.
  key(input) {
    if (input.type !== 'keyDown') return false; const k = input.key.toLowerCase(), c = input.control || input.meta, ask = what => { this.leaveFull(); this.getWindow()?.webContents.focus(); this.send('browser-key', what); };
    if (c && !input.alt && k === 'l') { ask(input.shift ? 'freeze' : 'lock'); return true; } if (this.isFrozen()) return !scrolls(input); if (input.alt && !c && k === 'd') { ask('address'); return true; }
    if (c && !input.alt && k === 'tab') { this.next(input.shift ? -1 : 1); return true; }
    if (c && !input.shift && !input.alt && ['t', 'w', 'r'].includes(k)) { if (k === 'w') this.closeTab(); else if (k === 'r') this.reload(); else ask('new'); return true; }
    if (k === 'f5') { this.reload(); return true; }
    if (input.alt && !c && (k === 'arrowleft' || k === 'arrowright')) { if (k === 'arrowleft') this.back(); else this.forward(); return true; }
    return false;
  }
  next(step) { const row = this.groups.visible(), i = row.findIndex(t => t.id === this.active); if (i >= 0) this.select(row[(i + step + row.length) % row.length].id); }
  // Groups of tabs, by the owner's own hand: see tab-groups.cjs.
  group(input) { this.groups.do(input); this.emit(); return this.state(); }

  // ---- where the page is drawn ----
  // The Browser page says where the free space is, in its own pixels, and whether a web page may be drawn there now.
  place({ visible = true, ...b }) {
    const win = this.getWindow(); if (!win || win.isDestroyed()) return;
    const { width: maxWidth, height: maxHeight } = win.getContentBounds(), zoom = win.webContents.getZoomFactor?.() || 1, fit = (v, max) => Math.max(0, Math.min(max, Math.round(v * zoom)));
    const x = fit(b.x, maxWidth), y = fit(b.y, maxHeight);
    this.bounds = { x, y, width: Math.min(maxWidth - x, fit(b.width, maxWidth)), height: Math.min(maxHeight - y, fit(b.height, maxHeight)) };
    this.shown = visible; this.layout();
  }
  hide() { this.setHere(false); this.shown = false; this.layout(); }
  drawn(t) { return this.shown && !this.isLocked() && t.id === this.active && !t.error && this.bounds.width > 0 && this.bounds.height > 0; }
  layout() {
    const locked = this.isLocked(); if (this.full && (!this.drawn(this.full.tab) || this.isFrozen())) this.unfill();
    for (const t of this.tabs) try {
      const on = this.drawn(t);
      if (!t.view) continue; if (on) t.view.setBounds(this.full?.tab === t ? this.whole() : this.bounds);
      t.view.setVisible(on); t.view.webContents.setAudioMuted(locked || !this.sessionRow);
    } catch { /* The window may already be closing. */ }
  }

  // ---- a video on the whole screen ----
  // The one thing a page may ask for, and only the page in front, after a press or a key in it (Chromium sees to that). Golem moves the window
  // itself, so that it always comes back: when the page is done, when Escape is pressed, and as soon as the page is not the one in front any more,
  // because Golem was locked or frozen, another tab or menu was opened, or a question of Golem has to be seen.
  mayFill(contents) { const t = this.tabs.find(x => x.view && x.view.webContents === contents), win = this.getWindow(); return !!t && !!win && !win.isDestroyed() && this.drawn(t) && !this.isFrozen(); }
  whole() { const { width, height } = this.getWindow().getContentBounds(); return { x: 0, y: 0, width, height }; }
  fill(tab) {
    if (this.full?.tab === tab) return; if (!this.mayFill(tab.view.webContents)) { this.letOut(tab); return; }
    const win = this.getWindow(), had = win.isFullScreen(), again = () => { if (this.full?.tab === tab) this.layout(); }, left = () => { if (this.full?.tab === tab && !win.isFullScreen()) this.leaveFull(); };
    this.full = { tab, had, box: this.bounds, off: () => { win.off('resize', again); win.off('leave-full-screen', left); } };
    tab.view.setBorderRadius?.(0); if (!had) win.setFullScreen(true); win.on('resize', again); win.on('leave-full-screen', left); this.layout(); tab.view.webContents.focus(); this.tell(tab);
  }
  // Puts the window back. The view goes back to its place in layout(), which whoever calls this comes to next.
  unfill() {
    const { tab, had, box, off, told } = this.full, win = this.getWindow(); this.full = null; told?.(); this.bounds = box; this.letOut(tab);
    try { tab.view?.setBorderRadius?.(10); if (win && !win.isDestroyed()) { off(); if (!had) win.setFullScreen(false); } } catch { /* The window may already be closing. */ }
  }
  leaveFull() { if (!this.full) return; this.unfill(); this.layout(); }
  // Tells the page that it does not fill the screen any more, so that its own button fits again.
  letOut(tab) { try { tab.view?.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: 'if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); 0' }])?.catch(() => {}); } catch { /* the page is gone */ } }
  // Whose page fills the screen, and the way back, for some seconds, as in Chrome. Without it a website could draw a Golem of its own there and
  // ask for the PIN. It is a view above the page, so the page cannot cover it.
  tell(tab) {
    const win = this.getWindow(), { width } = this.whole(), wide = Math.min(560, width), name = hostOf(tab.url).replace(/[^\w.:[\]-]/g, ''), host = name.length > 40 ? '…' + name.slice(-40) : name, say = new this.WebContentsView({ webPreferences: { partition: 'golem-full-screen', sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, focusOnNavigation: false } });
    const gone = () => { clearTimeout(timer); if (this.full) this.full.told = null; try { win.contentView.removeChildView(say); say.webContents.close(); } catch { /* The window may already be closing. */ } }, timer = setTimeout(gone, TOLD); timer.unref?.(); this.full.told = gone;
    say.setBackgroundColor?.('#00000000'); say.setBounds({ x: Math.round((width - wide) / 2), y: 20, width: wide, height: 60 }); win.contentView.addChildView(say);
    say.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><title>Full screen</title><style>body{margin:0;height:60px;display:grid;place-items:center;font:15px "Segoe UI",sans-serif;color:#f1eee6}p{margin:0;max-width:92%;box-sizing:border-box;padding:11px 20px;border-radius:12px;background:#141312ee;border:1px solid #ffffff2e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style><p><b>${host}</b> fills the screen. Press <b>Esc</b> to go back.</p>`)).catch(() => {});
  }
  // A still picture of the page, shown while a menu or question of Golem lies over it.
  async picture() { const t = this.tabs.find(x => x.id === this.active); if (!t?.view || !this.shown || t.error) return ''; const img = await t.view.webContents.capturePage(); return img.isEmpty() ? '' : 'data:image/jpeg;base64,' + img.toJPEG(80).toString('base64'); }

  // The page in the open tab, for an agent the owner asks something. Only that tab, and only at that moment. A page that shows no text of
  // its own, such as a Google Doc or a PDF, comes as a picture, unless it has a field for a password or a card.
  async read() {
    const t = this.tabs.find(x => x.id === this.active); if (!t?.view || t.error || this.isLocked()) return null; const page = t.view.webContents, host = hostOf(t.url), base = { url: t.url, host, title: t.title };
    if (host === hostOf(SIGN_IN)) return { ...base, private: true, text: '' };
    let got = null; try { got = await Promise.race([page.executeJavaScriptInIsolatedWorld(WORLD, [{ code: READ }]), new Promise(r => { setTimeout(r, 4000, null).unref?.(); })]); } catch { /* the page does not answer */ }
    const text = String(got?.text || ''), picked = clip(String(got?.picked || ''), MOST_TEXT), out = { ...base, text: picked || around(text, Number(got?.at) || 0), picked: !!picked, part: !picked && text.length > MOST_TEXT };
    if (out.text.length < THIN && !picked && !got?.closed && !t.filled) try { let img = await page.capturePage(); if (!img.isEmpty()) { if (img.getSize().width > 1280) img = img.resize({ width: 1280 }); out.picture = 'data:image/jpeg;base64,' + img.toJPEG(75).toString('base64'); } } catch { /* then there is only the text */ }
    return out;
  }

  page() { const t = this.tabs.find(x => x.id === this.active); return t?.view && !t.error ? { tab: t.id, url: t.url, title: t.title } : null; }
  // The owner's work in the open tab, when they press Grade this. Google Docs draws its text as a picture, so the document comes as plain text
  // the way File, Download gives it, with the sign-in of that tab. When that is not allowed, GradeBot gets a picture of what shows.
  async work() {
    const t = this.tabs.find(x => x.id === this.active); if (!t?.view || t.error || this.isLocked()) return null; const base = { tab: t.id, url: t.url, title: t.title }, page = t.view.webContents; if (hostOf(t.url) === hostOf(SIGN_IN)) return { ...base, private: true };
    let got = null; try { got = await Promise.race([page.executeJavaScriptInIsolatedWorld(WORLD, [{ code: WORK }]), new Promise(r => { setTimeout(r, 4000, null).unref?.(); })]); } catch { /* the page does not answer */ }
    if (got?.picked?.length >= FEW) return { ...base, text: got.picked, how: 'selected' }; const doc = DOCUMENT.exec(t.url)?.[1];
    if (doc) try { const r = await page.session.fetch(`https://docs.google.com/document/d/${doc}/export?format=txt`, { signal: AbortSignal.timeout(15000) }); if (r.ok && /^text\/plain/.test(r.headers.get('content-type') || '')) { const text = (await r.text()).replace(/^\uFEFF/, '').trim().slice(0, 200000); if (text) return { ...base, text, how: 'document' }; } } catch { /* then a picture */ }
    if (!doc && got?.text?.length >= FEW) return { ...base, text: got.text, how: 'editor' }; const seen = await this.read(); if (!seen) return null; if (!doc && seen.text.length >= THIN) return { ...base, text: seen.text, how: 'page' };
    return { ...base, text: '', picture: seen.picture || (doc && !seen.private && !t.filled ? await this.picture() : ''), closed: !seen.picture, how: 'picture' };
  }

  // One Google Doc as plain text, with a sign-in the owner made here by hand: first the account that has it open, then `first`, then the others.
  // The address is built from the id alone, and nothing is ever sent. null when no account may see it. When Google could not be asked at all, that is said, because a new sign-in would not help then.
  async document(doc, { first = '', signal } = {}) {
    if (this.isLocked()) throw new Error('Golem is locked.'); if (!/^[\w-]{20,120}$/.test(doc || '')) return null; let down = false; const { list } = this.book(), has = this.tabs.find(t => DOCUMENT.exec(t.url)?.[1] === doc)?.account, end = AbortSignal.any([AbortSignal.timeout(DOC_WAIT), ...(signal ? [signal] : [])]);
    for (const id of new Set([has, first, ...list.map(a => a.id)].filter(x => list.some(a => a.id === x)))) {
      if (!await this.signedIn(id)) continue;
      for (const user of ['', 'u/1/']) try { // the second sign-in of the same account, such as school next to home
        const r = await this.ses(id).fetch(`https://docs.google.com/document/${user}d/${doc}/export?format=txt`, { signal: end }); if (r.status === 429 || r.status >= 500) { down = true; continue; } if (!r.ok || !/^text\/plain/.test(r.headers.get('content-type') || '')) continue;
        const cd = r.headers.get('content-disposition') || '', star = /filename\*=utf-8''([^;]+)/i.exec(cd)?.[1]; let title = ''; try { title = star ? decodeURIComponent(star) : /filename="?([^";]+)"?/.exec(cd)?.[1] || ''; } catch { /* an odd name */ }
        const a = this.account(id); return { title: clip(title.replace(/\.txt$/i, ''), 200), text: (await r.text()).replace(/^\uFEFF/, '').trim().slice(0, 200000), account: a.email || a.name };
      } catch { signal?.throwIfAborted(); down = true; if (end.aborted) break; }
      if (end.aborted) break;
    }
    if (down) throw new Error('Google did not answer, so the document could not be opened just now. The sign-in is not the problem. Try again in a moment.'); return null;
  }

  linkChat(id) {
    if (!this.sessionRow) throw new Error('There is no active browser session.');
    this.sessionRow.chatId = id;
    this.emit();
  }
  log() {
    const row = { ...this.sessionRow, endedAt: nowIso() };
    this.store.update('browser-sessions', [], list => { list.unshift(row); list.splice(100); });
    this.sessionRow = null;
  }
  // The owner ends the session and closes all tabs, so nothing of them stays.
  end() {
    if (this.sessionRow) this.log();
    for (const tab of [...this.tabs]) this.drop(tab);
    this.active = this.lastChat = '';
    this.emit();
  }

  // ---- leaving and coming back ----
  // On any other page of Golem the browser session is over: the pages close, and only the tabs are remembered. Two kinds of page stay behind
  // the scenes, without sound, because closing them would lose something: one that says it has unsaved work, and for ten minutes a sign-in,
  // because its code may be in Golem's own Email. `now`: Golem itself is closing.
  leave({ now = false } = {}) {
    this.leaveFull(); if (!this.sessionRow) { if (now) for (const t of this.tabs) this.shut(t); return; }
    this.lastChat = this.sessionRow.chatId; this.log();
    for (const t of this.tabs) { t.kept = this.past(t); if (now) this.shut(t); else if (t.view) void this.letGo(t, t.view); }
    this.layout(); this.emit();
  }
  async letGo(t, view) {
    const page = view.webContents, turn = t.turn = (t.turn || 0) + 1, back = () => this.sessionRow || t.view !== view || t.turn !== turn, close = () => { if (!back()) this.shut(t); };
    const signing = async x => hostOf(x.url) === hostOf(SIGN_IN) || await Promise.race([x.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: SIGNING }]).catch(() => false), new Promise(r => { setTimeout(r, 1000, false).unref?.(); })]);
    const code = (await Promise.all([t, ...this.tabs.filter(x => x.by === t.id && x.view)].map(signing))).some(Boolean); // the page that waits for a sign-in in another tab stays with it
    if (back()) return; if (code) { setTimeout(close, CODE_WAIT).unref?.(); return; }
    t.stays = false; t.leaving = true; page.close({ waitForBeforeUnload: true }); setTimeout(() => { if (!t.stays) close(); }, STUCK).unref?.();
  }
  // Where a tab has been, for Back. What was typed is in it too, so this stays in memory and is never saved.
  past(t) {
    try {
      const nav = t.view.webContents.navigationHistory, all = nav.getAllEntries(), at = all[nav.getActiveIndex()], entries = all.filter(e => /^https?:/.test(e.url));
      return !t.error && at?.url === t.url && entries.includes(at) ? { entries, index: entries.indexOf(at) } : null;
    } catch { return t.kept; }
  }
  // The open tabs, for the next start of Golem: address, name, account, group, their order and the one in front.
  keep() {
    const groups = this.groups.save(), tabs = this.tabs.map(({ url, title, account, group }) => ({ url, title, account, group })), active = this.tabs.findIndex(t => t.id === this.active), is = JSON.stringify([active, groups, tabs.map(t => [t.url, t.account, t.group])]);
    if (is === this.saved) return; this.saved = is; this.store.set('browser-tabs', { tabs, active, groups });
  }
  remember() {
    const { tabs = [], active = 0, groups } = this.store.get('browser-tabs', {}), known = new Set(this.book().list.map(a => a.id));
    this.groups.load(groups); for (const [i, { url, title, account, group }] of tabs.slice(0, MOST_TABS).entries()) try {
      if (!known.has(account)) continue; const id = newId('bt');
      this.tabs.push({ id, url: safeURL(url), title: clip(title || hostOf(url), 100), icon: '', loading: false, account, refused: false, error: '', from: '', view: null, kept: null, stays: false, group: typeof group === 'string' ? group : '' }); if (i === active || !this.active) this.active = id;
    } catch { /* an address that does not open any more is left out */ }
  }
  dispose() { this.leave({ now: true }); }
}

module.exports = { GolemBrowser, around, READ, WORK, safeURL, signInPage, refusedPage, partition };
