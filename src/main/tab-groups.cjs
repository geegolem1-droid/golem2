'use strict';
// Tab groups of the Browser. A group is a name, a color and whether it is folded; each tab says which group it is in. There are two kinds:
// the ones the owner or an agent made, and, while the switch is on, one for each account. Then the first kind rests and comes back with the
// switch. The tabs of a group always stand together. order() works that out for showing, so the list of tabs itself keeps its order.
const { newId, clip } = require('./core/util.cjs');
const COLORS = ['gold', 'silver', 'steel', 'bronze', 'sage', 'rose', 'plum', 'graphite'], MOST = 20, BY = 'by:', LONG = 40;
const tidy = name => clip(String(name ?? '').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim(), LONG);

class TabGroups {
  constructor(browser) { this.browser = browser; this.list = []; this.before = null; } // before: how it was before an agent sorted, for Undo
  get tabs() { return this.browser.tabs; }
  get kept() { return this.browser.store.get('browser-groups', {}); }
  get by() { return !!this.kept.byAccount; }
  of(tab) { return this.by ? BY + tab.account : this.list.some(g => g.id === tab.group) ? tab.group : ''; }
  // The tabs the way they are shown: a group stands where its first tab is.
  order() { const seen = new Set(), out = []; for (const t of this.tabs) { const g = this.of(t); if (!g) out.push(t); else if (!seen.has(g)) { seen.add(g); out.push(...this.tabs.filter(x => this.of(x) === g)); } } return out; }
  // The groups that have a tab, from left to right.
  shown() {
    const ids = [...new Set(this.order().map(t => this.of(t)).filter(Boolean))]; if (!this.by) return ids.map(id => ({ ...this.list.find(g => g.id === id) }));
    const { list } = this.browser.book(), folded = this.kept.folded || []; return ids.map(id => { const i = list.findIndex(a => BY + a.id === id); return { id, name: list[i]?.name || 'Account', color: COLORS[Math.max(0, i) % COLORS.length], folded: folded.includes(id), account: true }; });
  }
  // What the browser tells its page, with the tabs in the order they show and the group of each.
  onto(state) { const row = new Map(state.tabs.map(t => [t.id, t])); return { ...state, tabs: this.order().map(t => ({ ...row.get(t.id), group: this.of(t) })), groups: this.shown(), byAccount: this.by, sorted: !!this.before }; }
  // Tabs that show: a folded group hides its tabs, except the one that is open.
  visible() { const shut = new Set(this.shown().filter(g => g.folded).map(g => g.id)); return this.order().filter(t => t.id === this.browser.active || !shut.has(this.of(t))); }
  // Which tab comes to the front when this one closes: the next one that shows, or else any.
  near(tab) { const seen = new Set(this.visible()), all = this.order(), i = all.indexOf(tab), after = all.slice(i + 1), before = all.slice(0, i).reverse(); return [...after, ...before].find(t => seen.has(t)) || after[0] || before[0] || null; }
  prune() { if (this.list.some(g => !this.tabs.some(t => t.group === g.id))) this.list = this.list.filter(g => this.tabs.some(t => t.group === g.id)); }

  // ---- by hand ----
  get(id) { const g = this.list.find(x => x.id === id); if (!g || this.by) throw new Error(this.by ? 'Your tabs are grouped by account now. Switch that off to make groups of your own.' : 'That group is gone.'); return g; }
  own() { if (this.by) this.get(''); }
  line(rows) { this.tabs.splice(0, this.tabs.length, ...rows); }
  color() { const used = this.list.map(g => g.color); return COLORS.find(c => !used.includes(c)) || COLORS[this.list.length % COLORS.length]; }
  add(name, color) { if (this.list.length >= MOST) throw new Error(`The browser keeps up to ${MOST} groups.`); const g = { id: newId('tg'), name: tidy(name), color: COLORS.includes(color) ? color : this.color(), folded: false }; this.list.push(g); return g; }
  // before: the tab it goes in front of. Without one it goes to the end of its group, or behind the group it left, or behind all tabs.
  put(tab, to, before = '') {
    const at = this.of(tab), rows = this.order().filter(t => t !== tab); if (this.by) { if (to !== undefined && to !== at) this.get(''); } else { if (to) this.get(to); tab.group = to ?? tab.group; }
    const next = rows.findIndex(t => t.id === before), here = this.of(tab) || (to === '' && !before ? at : ''), last = here ? rows.findLastIndex(t => this.of(t) === here) + 1 : 0; rows.splice(next >= 0 ? next : last || rows.length, 0, tab); this.line(rows);
  }
  shift(id, before = '') { const all = this.order(), mine = all.filter(t => this.of(t) === id), rest = all.filter(t => !mine.includes(t)), i = rest.findIndex(t => t.id === before); if (!mine.length || mine.some(t => t.id === before)) return; rest.splice(i >= 0 ? i : rest.length, 0, ...mine); this.line(rest); }
  edit(id, { name, color, folded }) {
    if (id.startsWith(BY) && this.by) { if (name !== undefined || color !== undefined) this.get(''); const now = (this.kept.folded || []).filter(x => x !== id); this.browser.store.set('browser-groups', { ...this.kept, folded: folded ? [...now, id].slice(-40) : now }); return; }
    const g = this.get(id); if (name !== undefined) g.name = tidy(name); if (COLORS.includes(color)) g.color = color; if (folded !== undefined) g.folded = !!folded;
  }
  // Groups by account need no AI: every tab knows its account.
  setBy(on) { if (this.by !== !!on) this.browser.store.set('browser-groups', { ...this.kept, byAccount: !!on }); }
  do(input) {
    const { do: what, tab, id = '', before, on } = input, row = ['new', 'put'].includes(what) && this.browser.tab(tab || 'none');
    if (what === 'undo') { this.undo(); return; } if (what !== 'edit' || input.name !== undefined) this.before = null; // after a change by hand, going back would lose it
    if (what === 'new') { this.own(); this.line(this.order()); row.group = this.add(input.name, input.color).id; }
    else if (what === 'put') this.put(row, input.id, before); else if (what === 'shift') this.shift(id, before); else if (what === 'edit') this.edit(id, input);
    else if (what === 'free') { const rows = this.order(); if (id) this.get(id); else this.own(); for (const t of rows) if (!id || t.group === id) t.group = ''; this.line(rows); } else if (what === 'by') this.setBy(on);
    this.prune();
  }

  // ---- by an agent ----
  // plan: { groups: [{ name, tabs: [tab ids] }], loose: [tab ids] }. A tab it does not name stays where it is. Nothing is closed and no page is
  // touched. whole: all tabs were sorted, so the groups come first and single tabs after them. Returns whether anything changed.
  arrange({ groups, loose = [] }, { whole = false } = {}) {
    const was = this.snap(), rows = this.order(); this.setBy(false); if (was.by) { this.list = []; for (const t of this.tabs) t.group = ''; } this.line(rows); const taken = new Set(), home = new Map();
    for (const { name, tabs } of groups) { // the same name keeps the group, and so does a new name for a group whose tabs are all in it
      const same = this.list.find(g => !taken.has(g.id) && tidy(g.name).toLowerCase() === tidy(name).toLowerCase()), over = !same && this.list.find(g => { const mine = this.tabs.filter(t => t.group === g.id).map(t => t.id); return !taken.has(g.id) && !groups.some(x => tidy(x.name).toLowerCase() === tidy(g.name).toLowerCase()) && mine.length > 0 && mine.every(x => tabs.includes(x)); });
      const g = same || over || (this.list.length < MOST ? this.add(name) : null); if (!g) continue; if (tidy(name)) g.name = tidy(name); taken.add(g.id); for (const id of tabs) home.set(id, g.id);
    }
    for (const id of loose) if (!home.has(id)) home.set(id, ''); for (const t of this.tabs) if (home.has(t.id)) t.group = home.get(t.id); this.prune();
    const next = this.order(); this.line(whole ? [...next.filter(t => this.of(t)), ...next.filter(t => !this.of(t))] : next);
    const looks = s => JSON.stringify([s.by, s.order, s.groups, [...s.home].filter(([, g]) => g)]); if (looks(this.snap()) === looks(was)) return false; this.before = was; return true;
  }
  snap() { return { by: this.by, order: this.order().map(t => t.id), groups: this.list.map(g => ({ ...g })), home: new Map(this.tabs.map(t => [t.id, t.group || ''])) }; }
  // Back to how it was before the agent sorted. Tabs that were opened since stay at the end, and closed ones stay closed.
  undo() {
    const s = this.before; if (!s) throw new Error('There is nothing to undo.'); this.before = null; this.setBy(s.by); this.list = s.groups.map(g => ({ ...g })); for (const t of this.tabs) t.group = s.home.get(t.id) || '';
    const at = t => { const i = s.order.indexOf(t.id); return i < 0 ? s.order.length : i; }; this.line([...this.tabs].sort((a, b) => at(a) - at(b))); this.prune();
  }

  // ---- for the next start ----
  save() { this.prune(); return this.list.map(({ id, name, color, folded }) => ({ id, name, color, folded })); }
  load(rows) { this.list = (Array.isArray(rows) ? rows : []).filter(g => typeof g?.id === 'string' && /^tg\w{1,40}$/.test(g.id)).slice(0, MOST).map(g => ({ id: g.id, name: tidy(g.name), color: COLORS.includes(g.color) ? g.color : COLORS[0], folded: !!g.folded })); }
}
module.exports = { TabGroups, COLORS, tidy };
