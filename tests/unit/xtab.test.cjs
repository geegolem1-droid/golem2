'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events');
const { XTab, isX, KEEP, PASSING } = require('../../src/main/xtab/xtab.cjs'), { READ } = require('../../src/main/core/frozen.cjs'), { rule } = require('../../src/main/home/hands.cjs');
function world() {
  const asked = [], kids = [], sent = [], jars = new Map(), store = { touched: 0, get() { this.touched++; }, set() { this.touched++; }, update() { this.touched++; } };
  const session = { fromPartition: (name, o) => { asked.push([name, o]); if (!jars.has(name)) jars.set(name, { cleared: 0, cookies: { get: async () => [] }, setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, async clearStorageData() { this.cleared++; }, async clearCache() {} }); return jars.get(name); } };
  class WebContentsView { constructor({ webPreferences }) { this.prefs = webPreferences; const page = this.webContents = Object.assign(new EventEmitter(), { loads: [], close() { page.emit('destroyed'); }, focus() {}, reload() {}, setAudioMuted() {}, setWindowOpenHandler(f) { page.open = f; }, async executeJavaScriptInIsolatedWorld() { return false; }, async loadURL(u) { page.loads.push(u); }, navigationHistory: { canGoBack: () => false, canGoForward: () => false, getAllEntries: () => [], getActiveIndex: () => 0, async restore() {} } }); } setBounds() {} setVisible() {} }
  const win = { isDestroyed: () => false, getContentBounds: () => ({ width: 1000, height: 700 }), webContents: { focus() {} }, contentView: { addChildView: v => kids.push(v), removeChildView: v => kids.splice(kids.indexOf(v), 1) } };
  return { x: new XTab({ WebContentsView, session, store, getWindow: () => win, send: (t, d) => sent.push([t, d]) }), asked, kids, sent, jars, store };
}
test('only X itself counts as X', () => {
  for (const u of ['https://x.com/home', 'https://mobile.x.com/', 'https://twitter.com/a', 'https://api.twitter.com/']) assert.ok(isX(u), u);
  for (const u of ['https://t.co/abc', 'https://max.com/', 'https://x.com.evil.example/', 'nothing']) assert.ok(!isX(u), u);
});
test('it opens X, saves no history anywhere, and tells the window no address', () => {
  const { x, asked, kids, sent, store } = world(); x.start(); assert.deepEqual(kids[0].webContents.loads, ['https://x.com/home']); kids[0].webContents.emit('did-navigate', {}, 'https://x.com/someone/status/1'); x.leave(); x.start(); x.end();
  assert.equal(store.touched, 0, 'Golem\'s own store is never used'); assert.deepEqual(new Set(asked.map(a => a[0])), new Set([KEEP])); assert.ok(asked.every(a => a[1].cache === false)); assert.ok(sent.every(([t]) => t === 'x-state')); assert.doesNotMatch(JSON.stringify(sent), /someone/);
});
test('a link to another website opens on top in a storage that is not kept, and Back closes it', () => {
  const { x, kids, asked } = world(); x.start(); const page = kids[0].webContents; page.open({ url: 'https://t.co/abc', disposition: 'foreground-tab' }); assert.equal(kids.length, 2); assert.equal(asked.at(-1)[0], PASSING); assert.ok(!PASSING.startsWith('persist:')); assert.deepEqual([x.view().away, x.view().canBack, x.view().host], [true, true, 't.co']);
  x.goBack(); assert.equal(kids.length, 1); assert.equal(x.view().away, false); let held = false; page.emit('will-navigate', { preventDefault() { held = true; } }, 'https://news.example/'); assert.ok(held); assert.equal(x.view().host, 'news.example'); x.goHome(); assert.equal(kids.length, 1); assert.equal(x.view().host, 'x.com');
  held = false; page.emit('will-navigate', { preventDefault() { held = true; } }, 'https://x.com/i/flow/login'); assert.ok(!held);
});
test('signing out clears both storages, and High John has to ask before he shows the tab', async () => {
  const { x, jars, kids } = world(); x.start(); assert.deepEqual(await x.forget(), { signedIn: false }); assert.equal(kids.length, 0); assert.equal(jars.get(KEEP).cleared, 1); assert.equal(jars.get(PASSING).cleared, 1);
  assert.equal(rule({}, 'prefs:set', { xTab: true }), 'ask'); assert.ok(!READ.has('x:home') && !READ.has('x:back'));
});
