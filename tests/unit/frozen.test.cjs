'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { Sentry } = require('../../src/main/core/sentry.cjs'), { READ, GRACE, guard, scrolls, holdWeb } = require('../../src/main/core/frozen.cjs');
const store = (data = {}) => ({ data, get: (k, d) => data[k] ?? d, set: (k, v) => { data[k] = v; }, flush() {} }), audit = { add() {} };
test('frozen: only reading gets through, what was typed just before is still saved, and the PIN ends it', async () => {
  let t = 1000; const s = store(), a = new Sentry({ store: s, audit, now: () => t }), g = guard(a); assert.throws(() => a.freeze(), /Set a PIN/); await a.setPin('4321'); g('chats:send'); a.freeze(); assert.equal(a.describe().frozen, true); assert.equal(a.describe().locked, false);
  g('prefs:set'); t += GRACE + 1; for (const c of ['prefs:set', 'chats:send', 'approvals:answer', 'john:call', 'app:open', 'sentry:pin', 'mail:send-draft', 'browser:navigate', 'anansi:open']) assert.throws(() => g(c), e => e.code === 'frozen', c); for (const c of ['app:state', 'chats:get', 'browser:state', 'sentry:unlock', 'sentry:lock']) g(c);
  assert.equal(await a.unlock('1'), false); assert.equal(a.frozen, true); assert.equal(await a.unlock('4321'), true); g('chats:send');
  a.freeze(); assert.equal(new Sentry({ store: s, audit }).locked, true, 'closed while frozen: it opens with the lock screen'); a.lock(); assert.equal(await a.unlock('4321'), true); assert.deepEqual([a.locked, a.frozen], [false, false]); assert.equal(new Sentry({ store: s, audit }).locked, false);
});
test('frozen: the list has only channels that exist, and none that changes something', () => {
  const known = fs.readFileSync(path.join(__dirname, '../../src/main/preload.cjs'), 'utf8'); for (const c of READ) { assert.ok(known.includes(`'${c}'`), c); assert.ok(!/:(set|save|send|start|run|stop|key|delete|remove|add|open-|answer|edit|act|new|settings|mode|setup)$/.test(c), c); }
});
test('frozen: a website can be scrolled, not clicked', () => {
  const on = {}, no = (name, x) => { let hit = false; on[name]({ preventDefault() { hit = true; } }, x); return hit; }; let cold = true; holdWeb({ on: (n, f) => { on[n] = f; } }, () => cold); assert.ok(no('before-mouse-event', { type: 'mouseDown' })); assert.ok(no('before-mouse-event', { type: 'contextMenu' })); assert.ok(!no('before-mouse-event', { type: 'mouseWheel' })); assert.ok(no('will-navigate')); cold = false; assert.ok(!no('before-mouse-event', { type: 'mouseDown' }));
  assert.ok(scrolls({ key: 'PageDown' })); assert.ok(!scrolls({ key: 'a' })); assert.ok(!scrolls({ key: 'Enter' })); assert.ok(!scrolls({ key: 'ArrowLeft', alt: true }));
});
test('Golem opens on Home: a start page from before gives way once, and what is chosen after that stays', () => {
  const { Prefs } = require('../../src/main/core/prefs.cjs'), s = store({ prefs: { startPage: 'chat', nick: 'Sam' } }), p = new Prefs(s); assert.equal(p.get().startPage, 'home'); assert.equal(p.get().nick, 'Sam'); p.set({ startPage: 'planner' }); assert.equal(new Prefs(s).get().startPage, 'planner'); const fresh = store(), q = new Prefs(fresh); assert.equal(q.get().startPage, 'home'); q.set({ startPage: 'inbox' }); assert.equal(new Prefs(fresh).get().startPage, 'inbox');
});
test('the retired X-tab preference is removed from saved settings', () => {
  const { Prefs } = require('../../src/main/core/prefs.cjs'), s = store({ prefs: { homeFirst: true, xTab: true, startPage: 'planner', nick: 'Sam' } }), prefs = new Prefs(s);
  assert.equal(Object.hasOwn(prefs.get(), 'xTab'), false); assert.equal(Object.hasOwn(s.data.prefs, 'xTab'), false); assert.equal(prefs.get().nick, 'Sam'); assert.equal(prefs.get().startPage, 'planner');
});
