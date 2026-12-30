'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { GolemBrowser, safeURL, signInPage, refusedPage, partition } = require('../../src/main/browser.cjs');

// Pretend views, sessions and a window, enough to see what the browser does with them.
function world({ locked = false, pin = false } = {}) {
  const jars = new Map(), kids = [], sent = [], shows = [], outside = [], saved = new Map(), at = { locked, pin };
  const session = { fromPartition: name => { if (!jars.has(name)) jars.set(name, { name, cookies: { list: [], get: async q => jars.get(name).cookies.list.filter(c => c.name === q.name) }, asks: null, check: null, setPermissionRequestHandler(f) { this.asks = f; }, setPermissionCheckHandler(f) { this.check = f; }, async clearStorageData() { this.cookies.list = []; }, async clearCache() {}, async fetch() { return new Response('x', { headers: { 'content-type': 'text/html' } }); } }); return jars.get(name); } };
  class WebContentsView {
    constructor({ webPreferences, webContents }) {
      this.prefs = webPreferences; this.seen = true; const page = this.webContents = webContents || new EventEmitter();
      Object.assign(page, { loads: [], closed: false, muted: false, focus() {}, reload() { page.loads.push('reload'); }, stop() {}, close(o) { if (page.closed) return; if (o?.waitForBeforeUnload && (page.stuck || page.guards)) { if (page.guards) page.emit('will-prevent-unload', {}); return; } page.closed = true; page.emit('destroyed'); }, async executeJavaScriptInIsolatedWorld(_w, [{ code }]) { if (/exitFullscreen/.test(code)) page.out = (page.out || 0) + 1; return !!page.signing; }, setAudioMuted(v) { page.muted = v; }, setWindowOpenHandler(f) { page.open = o => { const r = f(o); if (r.action === 'allow') page.child = r.createWindow({ webContents: new EventEmitter() }); return r; }; }, async loadURL(u) { page.loads.push(u); }, navigationHistory: { canGoBack: () => false, canGoForward: () => false, async restore(o) { page.restored = o; } } });
    }
    setBounds(b) { this.bounds = b; } setVisible(v) { this.seen = v; }
  }
  const win = Object.assign(new EventEmitter(), { full: false, isFullScreen: () => win.full, setFullScreen(v) { win.full = v; win.emit('resize'); if (!v) win.emit('leave-full-screen'); }, isDestroyed: () => false, isVisible: () => at.away !== 'tray', isMinimized: () => at.away === 'small', getContentBounds: () => win.full ? { width: 1920, height: 1080 } : { width: 1000, height: 700 }, webContents: { focus() {}, getZoomFactor: () => at.zoom || 1 }, contentView: { addChildView: v => kids.push(v), removeChildView: v => kids.splice(kids.indexOf(v), 1) } });
  const store = { get: (k, d) => structuredClone(saved.has(k) ? saved.get(k) : d), set: (k, v) => saved.set(k, structuredClone(v)), update(k, d, f) { const v = this.get(k, d); this.set(k, f(v) ?? v); } };
  const again = () => new GolemBrowser({ WebContentsView, session, store, getWindow: () => win, send: (t, d) => sent.push([t, d]), show: v => shows.push(v), openOutside: u => outside.push(u), isLocked: () => at.locked, isFrozen: () => !!at.frozen, hasPin: () => at.pin }), b = again();
  return { b, again, win, jars, kids, sent, shows, outside, at, store };
}
const BOX = { x: 80, y: 100, width: 800, height: 500 };

test('the Golem browser accepts only complete http and https URLs without credentials', () => {
  assert.equal(safeURL(' https://example.com/path '), 'https://example.com/path');
  assert.equal(safeURL('http://example.com/'), 'http://example.com/');
  for (const value of ['file:///etc/passwd', 'javascript:alert(1)', 'https://user:pass@example.com', 'example.com']) {
    assert.throws(() => safeURL(value), /complete website address|only opens http and https/);
  }
});
test('tabs live in the window of Golem, and only the open one is drawn, in the free space', () => {
  const { b, kids, shows } = world(); b.start('https://a.example/', { reveal: true }); assert.deepEqual(shows, ['browser']); assert.equal(kids.length, 1); assert.equal(kids[0].seen, false, 'nothing is drawn before the Browser page is there');
  b.place(BOX); assert.equal(kids[0].seen, true); assert.deepEqual(kids[0].bounds, BOX); b.start('https://b.example/', { reveal: true }); assert.deepEqual(shows, ['browser'], 'the page is open already'); assert.deepEqual(kids.map(k => k.seen), [false, true]);
  b.next(1); assert.deepEqual(kids.map(k => k.seen), [true, false]); b.place({ ...BOX, visible: false }); assert.deepEqual(kids.map(k => k.seen), [false, false]); b.place({ x: 900, y: 600, width: 900, height: 900 }); assert.deepEqual(kids[0].bounds, { x: 900, y: 600, width: 100, height: 100 }, 'never larger than the window');
  b.closeTab(); assert.equal(kids.length, 1); b.end(); assert.equal(kids.length, 0); assert.equal(b.logs().length, 1); assert.equal(b.state().tabs.length, 0);
});
test('a locked Golem shows and plays no web page, and a larger text size is counted in', () => {
  const { b, kids, at } = world(); b.start('https://a.example/'); at.zoom = 1.25; b.place({ x: 80, y: 80, width: 400, height: 400 }); assert.deepEqual(kids[0].bounds, { x: 100, y: 100, width: 500, height: 500 });
  at.locked = true; b.hide(); assert.equal(kids[0].seen, false); assert.equal(kids[0].webContents.muted, true); b.place(BOX); assert.equal(kids[0].seen, false, 'not even when the page asks for it'); at.locked = false; b.place(BOX); assert.equal(kids[0].seen, true); assert.equal(kids[0].webContents.muted, false);
});
test('the lock next to the tabs holds off the clock only while the Browser page is open', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 }); const { b, at, sent, store } = world(), later = s => t.mock.timers.tick(s * 1000); b.start('https://a.example/'); b.setHere(true); b.place(BOX);
  assert.equal(b.state().stay, false); later(600); assert.equal(b.quietFor(600), 600, 'closed, the time counts in the browser too'); assert.equal(b.setStay(true).stay, true); assert.equal(sent.at(-1)[1].stay, true);
  later(3600); assert.equal(b.quietFor(3600), 0, 'an hour of only watching'); b.place({ ...BOX, visible: false }); assert.equal(b.quietFor(3600), 0, 'a menu over the page changes nothing');
  b.setHere(false); assert.equal(b.quietFor(3600), 0, 'the time starts when the owner leaves, also when nothing was touched'); later(299); assert.equal(b.quietFor(3899), 299); later(1); assert.equal(b.quietFor(3900), 300, 'then it counts on another page, with the lock still open'); assert.equal(b.quietFor(20), 20, 'whoever touches the PC starts it again');
  b.setHere(true); assert.equal(b.quietFor(3900), 0); for (const away of ['small', 'tray']) { at.away = away; later(400); assert.equal(b.quietFor(4000), 400, 'put away: ' + away); at.away = ''; assert.equal(b.quietFor(4000), 0); }
  later(500); b.hide(); later(120); assert.equal(b.quietFor(9000), 120, 'the window loads again or locks: nobody is on the page'); b.setHere(true); assert.equal(b.setStay(false).stay, false); later(900); assert.equal(b.quietFor(900), 900);
  b.setStay(true); const again = new GolemBrowser({ store, getWindow: () => null }); assert.equal(again.state().stay, true, 'it stays as it was left'); assert.equal(again.quietFor(900), 900, 'but not without a window');
});
test('a pop-up for a sign-in is a tab that keeps its tie to the page, and goes back to it when it is done', () => {
  const { b, kids } = world(); b.start('https://site.example/'); b.addTab('https://other.example/'); const [site, other] = b.tabs; b.select(site.id); const page = kids[0].webContents;
  const r = page.open({ url: 'https://accounts.google.com/gsi/select', disposition: 'new-window' }), pop = b.tabs[2]; assert.equal(r.action, 'allow'); assert.equal(r.outlivesOpener, true); assert.equal(pop.view.webContents, page.child, 'the page Chromium made is the one in the tab'); assert.deepEqual(page.child.loads, [], 'and it is not opened a second time, which would cut the tie');
  assert.equal(b.active, pop.id); assert.ok(kids[2].prefs.sandbox && kids[2].prefs.contextIsolation && !kids[2].prefs.nodeIntegration); assert.equal(kids[2].prefs.session, kids[0].prefs.session, 'the same account'); page.child.close(); assert.equal(b.tabs.length, 2); assert.equal(b.active, site.id, 'back at the website, not at the tab beside it'); assert.ok(b.tabs.includes(other));
  page.open({ url: 'about:blank', disposition: 'new-window' }); assert.equal(b.tabs[2].title, 'New tab'); let stopped = false; const e = { preventDefault: () => { stopped = true; } }; page.child.emit('will-navigate', e, 'https://appleid.apple.com/auth'); assert.equal(stopped, false); page.child.emit('will-navigate', e, 'file:///etc/passwd'); assert.ok(stopped);
  for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'golem://app/shell/index.html']) assert.deepEqual(page.open({ url, disposition: 'new-window' }), { action: 'deny' }); assert.equal(b.tabs.length, 3);
});
test('a website cannot put its own page under the address of another one', () => {
  const { b, kids, at } = world(); b.start('https://bad.example/'); const page = kids[0].webContents; page.open({ url: 'https://accounts.google.com/', disposition: 'new-window' }); const pop = b.tabs[1], child = page.child; assert.equal(b.state().tabs[1].url, 'about:blank', 'the real page is not there yet'); assert.equal(pop.title, 'New tab');
  child.at = ''; child.getURL = () => child.at; child.emit('did-stop-loading'); assert.equal(pop.url, 'about:blank', 'stopped before it came'); child.at = 'https://accounts.google.com/'; child.emit('did-navigate', {}, child.at); assert.equal(pop.url, 'https://accounts.google.com/');
  b.navigate('https://bank.example/'); assert.equal(pop.url, 'https://accounts.google.com/', 'typed by the owner, and not there yet'); child.at = 'https://bank.example/'; child.emit('did-navigate', {}, child.at); child.emit('did-stop-loading'); assert.equal(pop.url, 'https://bank.example/');
  b.select(b.tabs[0].id); page.getURL = () => 'https://bad.example/'; b.navigate('https://bank.example/'); page.emit('did-stop-loading'); assert.equal(b.tabs[0].url, 'https://bad.example/', 'stopped, so the page that was there is still there');
  at.frozen = true; assert.deepEqual(page.open({ url: 'https://c.example/', disposition: 'new-window' }), { action: 'deny' }); at.frozen = false; b.leave(); assert.deepEqual(page.open({ url: 'https://c.example/', disposition: 'new-window' }), { action: 'deny' }, 'a page that only waits opens nothing'); assert.equal(b.sessionRow, null);
});
test('the page that waits for a sign-in in another tab stays with it when the Browser is left', async () => {
  const { b, kids } = world(); b.start('https://site.example/'); const page = kids[0].webContents; page.open({ url: 'https://login.example/', disposition: 'new-window' }); page.child.signing = true; b.leave(); await new Promise(r => setTimeout(r, 20)); assert.equal(page.closed, false); assert.equal(page.child.closed, false);
  const w = world(); w.b.start('https://site.example/'); const p2 = w.kids[0].webContents; p2.open({ url: 'https://news.example/', disposition: 'foreground-tab' }); w.b.leave(); await new Promise(r => setTimeout(r, 20)); assert.equal(p2.closed, true, 'any other page closes as before'); assert.equal(p2.child.closed, true);
});
test('web pages get no permissions, no bridge, and new windows become tabs', () => {
  const { b, kids, jars } = world(); b.start('https://a.example/'); const { prefs, webContents: page } = kids[0]; assert.equal(prefs.preload, undefined); assert.ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration);
  const jar = jars.get('persist:golem-browser'); let answer = null; jar.asks(null, 'media', v => { answer = v; }); assert.equal(answer, false); assert.equal(jar.check(), false);
  assert.deepEqual(page.open({ url: 'https://b.example/', disposition: 'background-tab' }), { action: 'deny' }); assert.equal(b.state().tabs.length, 2); assert.equal(b.active, b.tabs[0].id, 'a tab opened behind stays behind'); page.open({ url: 'file:///etc/passwd' }); assert.equal(b.state().tabs.length, 2);
  let stopped = false; page.emit('will-navigate', { preventDefault: () => { stopped = true; } }, 'file:///etc/passwd'); assert.ok(stopped); for (let i = 0; i < 60; i++) page.open({ url: 'https://b.example/' }); assert.equal(b.state().tabs.length, 40, 'a page cannot open tabs without end');
});
// A website that is open and drawn, with a video on it. `enter` is what Chromium does when the owner presses the button of the player.
function cinema() {
  const w = world(), { b, kids, jars } = w; b.start('https://video.example/watch'); b.setHere(true); b.place(BOX); const view = kids[0], page = view.webContents, jar = jars.get('persist:golem-browser');
  const may = (contents = page, what = 'fullscreen') => { let a = null; jar.asks(contents, what, v => { a = v; }); return a; }, enter = () => { assert.equal(may(), true); page.emit('enter-html-full-screen'); };
  const back = why => { assert.equal(w.win.full, false, why); assert.equal(b.full, null, why); assert.ok(!kids.some(k => k !== view && k.webContents.loads[0]?.startsWith('data:')), why + ': the words are gone'); };
  return { ...w, view, page, may, enter, back };
}
test('a video fills the whole screen and comes back, and nothing else is allowed', () => {
  const { b, win, view, page, may, enter, back, kids } = cinema(); for (const what of ['media', 'notifications', 'geolocation', 'pointerLock', 'keyboardLock', 'clipboard-read', 'midi', 'openExternal']) assert.equal(may(page, what), false, what);
  enter(); assert.equal(win.full, true); assert.deepEqual(view.bounds, { x: 0, y: 0, width: 1920, height: 1080 }); const words = decodeURIComponent(kids.at(-1).webContents.loads[0]); assert.match(words, /<b>video\.example<\/b> fills the screen\. Press <b>Esc<\/b>/); assert.equal(kids.at(-1).prefs.javascript, false);
  b.place({ x: 80, y: 100, width: 1800, height: 900 }); assert.deepEqual(view.bounds, { x: 0, y: 0, width: 1920, height: 1080 }, 'the page of Golem behind it changes nothing'); page.emit('leave-html-full-screen'); back('the button of the player, or Escape'); assert.deepEqual(view.bounds, BOX); assert.equal(view.seen, true);
  enter(); win.setFullScreen(false); back('the window was put back by Windows'); assert.equal(page.out > 0, true, 'the page is told'); assert.deepEqual(view.bounds, BOX);
  win.full = true; enter(); page.emit('leave-html-full-screen'); assert.equal(win.full, true, 'a window that filled the screen before stays so'); assert.equal(b.full, null); assert.equal(win.listenerCount('resize') + win.listenerCount('leave-full-screen'), 0, 'nothing is left behind');
});
test('a video never stays on the screen when something else has to be seen', () => {
  const ways = { locked: w => { w.at.locked = true; w.b.hide(); }, frozen: w => { w.at.frozen = true; w.b.leaveFull(); }, 'another menu': w => { w.b.setHere(false); w.b.place({ x: 0, y: 0, width: 0, height: 0, visible: false }); }, 'a question of Golem': w => w.b.place({ ...BOX, visible: false }), 'another tab': w => w.b.addTab('https://b.example/'), 'its tab closed': w => w.b.closeTab(), 'the session ended': w => w.b.end(), 'the browser was left': w => w.b.leave(), 'the page crashed': w => w.page.emit('render-process-gone', {}, { reason: 'crashed' }), 'the page closed itself': w => w.page.close(),
    'Alt and D': w => w.b.key({ type: 'keyDown', key: 'd', alt: true }), 'Ctrl and L': w => w.b.key({ type: 'keyDown', key: 'l', control: true }), 'Ctrl and W': w => w.b.key({ type: 'keyDown', key: 'w', control: true }) };
  for (const [why, go] of Object.entries(ways)) { const w = cinema(); w.enter(); assert.equal(w.win.full, true); go(w); w.back(why); if (why === 'locked') assert.equal(w.view.seen, false, 'the lock is never covered'); w.b.end(); }
});
test('only the page in front may fill the screen, and not while Golem is locked or frozen', () => {
  const { b, win, at, page, may, kids } = cinema(); assert.equal(may({}), false, 'a hidden browser of an agent'); assert.equal(may(null), false); at.frozen = true; assert.equal(may(), false); at.frozen = false; at.locked = true; assert.equal(may(), false); at.locked = false; assert.equal(may(), true);
  b.addTab('https://b.example/', { behind: true }); assert.equal(may(kids[1].webContents), false, 'a tab behind'); b.place({ ...BOX, visible: false }); assert.equal(may(), false, 'under a menu'); page.emit('enter-html-full-screen'); assert.equal(win.full, false, 'asked before, and too late now'); assert.equal(page.out, 1);
});
test('each account has its own sign-ins, and the first one keeps those of earlier versions', async () => {
  const { b, kids, jars, shows } = world(); assert.equal(partition('main'), 'persist:golem-browser'); assert.deepEqual((await b.accounts()).list, [{ id: 'main', name: 'Main account', email: '', signedIn: false }]); b.start(); jars.get('persist:golem-browser').cookies.list.push({ name: 'SID', value: 'secret' });
  const { current, list } = await b.addAccount('  Me@School.example '); assert.equal(list[1].name, 'me@school.example'); assert.equal(current, list[1].id); assert.deepEqual(list.map(a => a.signedIn), [true, false]); assert.ok(!JSON.stringify(b.state()).includes('secret')); assert.throws(() => b.addAccount('me@school.example'), /already/); assert.throws(() => b.addAccount('  '), /Type the email/);
  b.signIn(current); assert.deepEqual(shows, ['browser']); assert.match(kids[1].webContents.loads[0], /^https:\/\/accounts\.google\.com\/AccountChooser\?Email=me%40school\.example&/); assert.equal(kids[1].prefs.session.name, partition(current)); assert.notEqual(kids[0].prefs.session, kids[1].prefs.session);
  kids[1].webContents.open({ url: 'https://c.example/' }); assert.equal(kids[2].prefs.session.name, partition(current), 'a link stays in the account of its tab'); await b.useAccount('main'); b.addTab(); assert.equal(kids[3].prefs.session.name, 'persist:golem-browser'); assert.equal(b.tabs[1].account, current, 'open tabs keep theirs');
  await b.signOut('main'); assert.equal((await b.accounts()).list[0].signedIn, false); await b.renameAccount('main', 'Home'); await assert.rejects(b.removeAccount('main'), /first account stays/); await b.removeAccount(current); assert.deepEqual(b.state().tabs.map(t => t.account), ['main', 'main']); assert.deepEqual((await b.accounts()).list.map(a => a.name), ['Home']); assert.throws(() => b.useAccount(current), /not in the list/);
  for (let i = 0; i < 9; i++) await b.addAccount('Extra ' + i); assert.throws(() => b.addAccount('One more'), /up to 10/);
});
test('when Google refuses a sign-in, the same sign-in opens in the usual browser', () => {
  const start = signInPage('me@a.example'), no = 'https://accounts.google.com/v3/signin/rejected?rrk=46'; assert.ok(refusedPage(no)); assert.ok(refusedPage('https://accounts.google.com/signin/oauth/error?authError=' + Buffer.from('disallowed_useragent').toString('base64url'))); for (const u of [start, 'https://evil.example/signin/rejected', 'nonsense']) assert.ok(!refusedPage(u), u);
  const { b, kids, outside } = world(); b.start(start); const page = kids[0].webContents, go = url => { page.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url }); page.emit('did-navigate', {}, url); }; go(start); go('https://accounts.google.com/v3/signin/identifier'); assert.equal(b.state().tabs[0].refused, false); go(no); assert.equal(b.state().tabs[0].refused, true); b.outside(); assert.deepEqual(outside, [start]);
  go('https://a.example/x'); b.outside(); assert.equal(outside[1], 'https://a.example/x'); assert.equal(b.state().tabs[0].refused, false);
});
test('the keys of Chrome work in a page, all others stay with the page', () => {
  const { b, sent, at } = world(); b.start('https://a.example/'); const press = (key, o = {}) => b.key({ type: 'keyDown', key, ...o }), asked = () => sent.filter(s => s[0] === 'browser-key').map(s => s[1]);
  assert.ok(press('t', { control: true })); assert.ok(press('d', { alt: true })); assert.deepEqual(asked(), ['new', 'address']); assert.ok(press('l', { control: true })); assert.equal(asked().at(-1), 'lock', 'also without a PIN: Golem then opens the place to set one'); assert.ok(!press('l', { control: true, alt: true })); for (const k of ['b', 'k', 'n', 'c', 'v']) assert.ok(!press(k, { control: true }), k); assert.ok(!press('a')); assert.ok(press('L', { control: true, shift: true })); assert.equal(asked().at(-1), 'freeze'); b.isFrozen = () => true; for (const k of ['a', 'F5', 'Enter']) assert.ok(press(k), k); assert.ok(press('w', { control: true })); assert.ok(!press('PageDown'));
});
test('pictures of websites come only as small pictures, and a page that cannot open says so', async () => {
  const { b, kids } = world(); b.start('https://a.example/'); const t = b.tabs[0]; assert.equal(await b.icon(t, 'https://a.example/x.ico'), '', 'not a picture'); assert.equal(await b.icon(t, 'file:///etc/passwd'), ''); t.view.prefs.session.fetch = async () => new Response(Buffer.alloc(10, 1), { headers: { 'content-type': 'image/png' } }); assert.match(await b.icon(t, 'https://a.example/x.png'), /^data:image\/png;base64,/); t.view.prefs.session.fetch = async () => new Response(Buffer.alloc(200000, 1), { headers: { 'content-type': 'image/png' } }); assert.equal(await b.icon(t, 'https://a.example/x.png'), '');
  b.place(BOX); kids[0].webContents.emit('did-fail-load', {}, -3, '', 'https://a.example/', true); assert.equal(t.error, ''); kids[0].webContents.emit('did-fail-load', {}, -105, '', 'https://a.example/', true); assert.match(b.state().tabs[0].error, /No website/); assert.equal(kids[0].seen, false); b.reload(); assert.equal(t.error, ''); assert.equal(kids[0].seen, true);
});

test('a page is read only when somebody asks, long pages are cut around what is on the screen, and sign-in pages stay out', async () => {
  const { around } = require('../../src/main/browser.cjs'), long = 'word '.repeat(9000), mid = around(long, 0.5); assert.ok(mid.length < 12100 && mid.startsWith('[…]') && mid.endsWith('[…]')); assert.ok(!around(long, 0).startsWith('[…]')); assert.equal(around('short', 0.9), 'short');
});

test('Grade this takes the selected part, the document or the editor, and says which', async () => {
  const { b, kids, at } = world(), DOC = 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/edit', long = 'My own words about frogs and rivers, '.repeat(3); b.start(DOC); b.place(BOX); const w = kids[0].webContents, asked = []; let got = { picked: '', text: 'x' }, answer = () => new Response('\uFEFF' + long, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  w.executeJavaScriptInIsolatedWorld = async (id, [{ code }]) => /boxes/.test(code) ? got : { text: 'Menu', picked: '', at: 0, closed: false }; w.session = { fetch: async u => { asked.push(u); return answer(); } }; w.capturePage = async () => ({ isEmpty: () => false, getSize: () => ({ width: 800 }), toJPEG: () => Buffer.from('jpg') }); b.tabs[0].url = DOC;
  let r = await b.work(); assert.deepEqual([r.how, r.text], ['document', long.trim()]); assert.equal(asked[0], 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/export?format=txt'); answer = () => new Response('<html>Sign in</html>', { headers: { 'content-type': 'text/html' } }); r = await b.work(); assert.equal(r.how, 'picture'); assert.match(r.picture, /^data:image\/jpeg/); assert.equal(r.text, '', 'not the page of a sign-in');
  got = { picked: long, text: '' }; r = await b.work(); assert.equal(r.how, 'selected'); assert.equal(asked.length, 2); b.tabs[0].url = 'https://school.instructure.com/courses/7/assignments/1'; got = { picked: '', text: long }; r = await b.work(); assert.equal(r.how, 'editor'); assert.equal(asked.length, 2, 'only Google Docs is asked for a document'); b.tabs[0].url = 'https://docs.google.com.evil.example/document/d/abcdefghijklmnopqrstuvwxyz123/edit'; await b.work(); assert.equal(asked.length, 2);
  b.tabs[0].url = 'https://accounts.google.com/x'; assert.equal((await b.work()).private, true); at.locked = true; assert.equal(await b.work(), null);
});
test('after Golem filled something in, an agent gets no picture of that page', async () => {
  const { b, kids } = world(); b.start('https://shop.example/login'); b.place(BOX); const w = kids[0].webContents; w.executeJavaScriptInIsolatedWorld = async () => ({ text: 'Menu', picked: '', at: 0, closed: false }); w.capturePage = async () => ({ isEmpty: () => false, getSize: () => ({ width: 800 }), toJPEG: () => Buffer.from('jpg') }); w.session = { fetch: async () => new Response('', { status: 403 }) };
  assert.ok((await b.read()).picture); b.tabs[0].filled = true; assert.equal((await b.read()).picture, undefined); b.tabs[0].url = 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/edit'; assert.equal((await b.work()).picture, '');
});
test('leaving the browser closes its pages and keeps the tabs, and coming back opens only the one in front', async () => {
  const { b, kids, store, at } = world(), open = () => b.start(''), tick = () => new Promise(r => setTimeout(r, 5)), urls = () => b.state().tabs.map(t => t.url);
  b.start('https://a.example/'); b.addTab('https://b.example/'); b.addTab('https://c.example/'); b.select(b.tabs[1].id); b.linkChat('chat1'); const ids = b.tabs.map(t => t.id), first = b.state().sessionId;
  const entries = [{ url: 'about:blank' }, { url: 'https://b.example/old' }, { url: 'https://b.example/', pageState: 'typed words' }]; Object.assign(b.tabs[1].view.webContents.navigationHistory, { getAllEntries: () => entries, getActiveIndex: () => 2 });
  b.leave(); assert.equal(b.state().sessionId, ''); assert.ok(kids.every(k => k.webContents.muted), 'silent at once'); await tick(); assert.equal(kids.length, 0); assert.deepEqual(b.logs().map(r => [r.id, r.active]), [[first, false]]); assert.equal(b.page(), null); assert.equal(await b.read(), null); b.leave(); assert.equal(b.logs().length, 1, 'leaving twice counts once');
  open(); assert.equal(kids.length, 1); assert.deepEqual(b.tabs.map(t => t.id), ids); assert.equal(b.active, ids[1]); assert.deepEqual(kids[0].webContents.restored, { entries: entries.slice(1), index: 1 }, 'with its Back list and what was typed'); assert.notEqual(b.state().sessionId, first); assert.equal(b.state().chatId, 'chat1', 'the side chat is still there');
  b.select(ids[0]); assert.deepEqual(kids[1].webContents.loads, ['https://a.example/'], 'the others open when they are picked'); assert.ok(!JSON.stringify(store.get('browser-tabs')).includes('typed words')); assert.ok(!JSON.stringify(store.get('browser-tabs')).includes('/old'), 'where a tab was before is not saved');
  b.leave(); await tick(); b.start('https://link.example/', { reveal: true }); assert.deepEqual(urls(), ['https://a.example/', 'https://b.example/', 'https://c.example/', 'https://link.example/']); assert.equal(kids.length, 1); assert.equal(b.page().url, 'https://link.example/');
  b.leave(); await tick(); b.isFrozen = () => true; assert.throws(() => b.start('https://x.example/'), /frozen/); open(); assert.equal(kids.length, 1, 'a frozen Golem shows the tab that was there'); b.isFrozen = () => false; at.locked = true; b.layout(); assert.equal(kids[0].webContents.muted, true);
  b.end(); assert.deepEqual(urls(), []); b.leave(); open(); assert.equal(urls().length, 1); assert.match(urls()[0], /google/); assert.equal(b.state().chatId, '', 'ending the session forgets it all');
});
test('the tabs are there again after Golem was closed, each with its account', async () => {
  const { b, store, again } = world(); b.start('https://a.example/'); await b.addAccount('School'); const school = b.book().current; b.addTab('https://s.example/'); b.addTab('https://t.example/'); b.select(b.tabs[1].id);
  const was = b.state(); let n = again(); assert.deepEqual(n.state().tabs.map(t => [t.url, t.account]), was.tabs.map(t => [t.url, t.account]), 'also when Golem was not closed properly'); b.dispose(); n = again(); assert.ok(n.tabs.every(t => !t.view)); assert.equal(n.state().sessionId, ''); n.start(''); assert.equal(n.page().url, 'https://s.example/'); assert.equal(n.tabs[1].view.prefs.session.name, partition(school));
  n.leave({ now: true }); await n.removeAccount(school); assert.deepEqual(n.state().tabs.map(t => t.url), ['https://a.example/']); assert.ok(!n.sessionRow, 'removing an account in Systems does not start the browser'); assert.equal(n.tabs[0].view, null);
  store.set('browser-tabs', { active: 1, tabs: [{ url: 'file:///etc/passwd', account: 'main' }, { url: 'https://ok.example/', account: 'main' }, { url: 'https://x.example/', account: 'gone' }] }); assert.deepEqual(again().state().tabs.map(t => t.url), ['https://ok.example/']);
});
test('a page with unsaved work and a sign-in that waits for its code stay on leaving, without sound', async t => {
  const { b, kids } = world(), pages = () => kids.map(k => k.webContents); b.start('https://essay.example/'); b.addTab('https://shop.example/login'); b.addTab('https://news.example/'); pages()[0].guards = true; pages()[1].signing = true;
  t.mock.timers.enable({ apis: ['setTimeout'] }); const calm = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }; b.leave(); await calm(); assert.deepEqual(b.tabs.map(x => !!x.view), [true, true, false]); assert.ok(pages().every(p => p.muted)); assert.ok(kids.every(k => !k.seen));
  t.mock.timers.tick(9 * 60e3); assert.equal(kids.length, 2); b.start(''); b.select(b.tabs[0].id); assert.equal(pages()[0].loads.length, 1, 'the very same page'); assert.equal(pages()[0].muted, false); t.mock.timers.tick(5 * 60e3); assert.ok(b.tabs[1].view, 'the time of the first leaving does not count any more');
  b.leave(); await calm(); t.mock.timers.tick(10 * 60e3); assert.deepEqual(b.tabs.map(x => !!x.view), [true, false, false], 'after ten minutes the sign-in ends'); b.start(''); pages()[0].guards = false; pages()[0].stuck = true; b.leave(); await calm(); assert.equal(kids.length, 1); t.mock.timers.tick(3000); assert.equal(kids.length, 0, 'a page that does not answer is closed');
  b.start(''); b.addTab('https://popup.example/'); assert.equal(b.tabs.length, 4); const top = b.tabs.at(-1).view.webContents; top.close(); assert.equal(b.tabs.length, 3, 'a page that closes itself takes its tab along'); assert.ok(b.page());
});
test('the assignment that a page belongs to is guessed from its address, its document or its name', () => {
  const { guess } = require('../../src/main/school/beside.cjs'), rows = [{ id: 'cv:11', title: 'Frog essay', course: 'English 9', doc: '' }, { id: 'cv:1', title: 'Unit 4 review packet', course: 'Algebra', doc: 'abcdefghijklmnopqrstuvwxyz123' }, { id: 'm1', title: 'Lab notes', course: 'Science', doc: '' }];
  assert.equal(guess({ url: 'https://school.instructure.com/courses/7/assignments/11?x=1', title: 'Whatever' }, rows), 'cv:11'); assert.equal(guess({ url: 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/edit', title: 'Untitled document - Google Docs' }, rows), 'cv:1'); assert.equal(guess({ url: 'https://docs.google.com/document/d/zzzzzzzzzzzzzzzzzzzzzzzzz/edit', title: 'Lab notes draft 2 - Google Docs' }, rows), 'm1'); assert.equal(guess({ url: 'https://news.example/', title: 'Weather today' }, rows), ''); assert.equal(guess({ url: '', title: '' }, []), '');
});
