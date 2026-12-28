'use strict';
// Counts how often the owner opened each tab and each entry of a menu. Plain counting on this PC: no AI, and nothing is sent anywhere.
// A key is the tab, or the tab and the entry in it, such as "school" and "school|planner". n: all, by: how many of them came up with something else.
const { s } = require('../core/schema.cjs'), MOST = 1000;
const ITEMS = s.arr(s.obj({ key: s.str({ min: 1, max: 160, pattern: /^[a-z]+(\|[^|]+)?$/ }), by: s.bool({ optional: true }) }), { max: 12 });
class MenuUse {
  constructor({ store, now = () => new Date() }) { this.store = store; this.now = now; if (!store.get('menu-use', null)) store.set('menu-use', { since: now().toISOString(), items: {} }); }
  add(items) {
    const t = this.now().toISOString();
    this.store.update('menu-use', { since: t, items: {} }, d => { for (const { key, by } of items) { const x = Object.hasOwn(d.items, key) ? d.items[key] : Object.keys(d.items).length < MOST ? d.items[key] = { n: 0, by: 0, last: '' } : null; if (x) { x.n++; if (by) x.by++; x.last = t; } } return d; });
  }
  get() { return this.store.get('menu-use', { since: '', items: {} }); }
}
module.exports = { MenuUse, ITEMS };
