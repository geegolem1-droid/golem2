'use strict';
// Menu use: the numbers are right, survive a restart, are sealed on disk, and only fit the shape they should have.
const test = require('node:test'), assert = require('node:assert/strict'), { world, tmp, diskHas } = require('./helpers.cjs'), { MenuUse, ITEMS } = require('../../src/main/usage/menu-use.cjs'), { s } = require('../../src/main/core/schema.cjs'), { READ } = require('../../src/main/core/frozen.cjs');
test('counts, and says since when, how often with the tab, and when last', () => {
  let t = Date.parse('2026-12-27T21:00:00Z'); const w = world(), m = new MenuUse({ store: w.store, now: () => new Date(t) }); assert.deepEqual(m.get(), { since: '2026-12-27T21:00:00.000Z', items: {} });
  t += 60e3; m.add([{ key: 'school' }, { key: 'school|planner', by: true }]); t += 60e3; m.add([{ key: 'school|planner' }]);
  assert.deepEqual(m.get().items, { school: { n: 1, by: 0, last: '2026-12-27T21:01:00.000Z' }, 'school|planner': { n: 2, by: 1, last: '2026-12-27T21:02:00.000Z' } });
  assert.equal(new MenuUse({ store: w.store, now: () => new Date(t + 9e6) }).get().since, '2026-12-27T21:00:00.000Z', 'a restart does not begin again');
});
test('kept over a restart, and not readable on disk', () => {
  const dir = tmp(), a = world({ dir }), m = new MenuUse({ store: a.store }); m.add([{ key: 'email|account:me@example.com' }]); a.store.flush(); assert.equal(diskHas(dir, 'me@example.com'), false);
  const b = world({ dir, key: a.key }); assert.equal(new MenuUse({ store: b.store }).get().items['email|account:me@example.com'].n, 1);
});
test('odd keys are refused, and the list cannot grow without end', () => {
  const check = s.obj({ items: ITEMS }), ok = v => { try { check.check(v); return true; } catch { return false; } }; assert.ok(ok({ items: [{ key: 'systems|fold:Data and updates' }, { key: 'tools|automations>automations/runs', by: true }] }));
  for (const key of ['', 'School', 'a|b|c', '|x', 'x|' + 'y'.repeat(200)]) assert.ok(!ok({ items: [{ key }] }), key); assert.ok(!ok({ items: Array.from({ length: 13 }, () => ({ key: 'school' })) }));
  const m = new MenuUse({ store: world().store }); for (let i = 0; i < 1010; i++) m.add([{ key: 'x|' + i }]); m.add([{ key: 'x|__proto__' }]); assert.equal(Object.keys(m.get().items).length, 1000); assert.equal({}.n, undefined); m.add([{ key: 'x|1' }]); assert.equal(m.get().items['x|1'].n, 2);
});
test('while Golem is frozen the page shows, and nothing is counted', () => { assert.ok(READ.has('menu-use:get')); assert.ok(!READ.has('menu-use:add')); });
