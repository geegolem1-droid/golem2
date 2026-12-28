'use strict';
// What each account of the Browser likes: bookmarks, search engine, home page, languages, text size, and the owner's addresses for forms.
const { newId, clip } = require('../core/util.cjs');
const EMPTY = { bar: [], other: [], showBar: false, search: null, home: '', start: [], langs: [], zoom: {}, font: 0, addresses: [], typed: {} }, MOST = 6000;
const same = (a, b) => a.replace(/\/$/, '') === b.replace(/\/$/, '');
const web = v => { try { const u = new URL(String(v || '').trim()); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
const count = list => list.reduce((n, x) => n + (x.kids ? count(x.kids) : 1), 0), flat = list => list.flatMap(x => x.kids ? flat(x.kids) : [x]);
class Own {
  constructor({ store }) { this.store = store; this.listeners = new Set(); this.turn = 1; this.fast = new Map(); }
  get(account) { if (!this.fast.has(account)) this.fast.set(account, { ...structuredClone(EMPTY), ...this.store.get('browser-own', {})[account] }); return this.fast.get(account); }
  set(account, patch) { const all = this.store.get('browser-own', {}); all[account] = { ...this.get(account), ...patch }; this.store.set('browser-own', all); this.changed(); }
  changed() { this.fast.clear(); this.turn++; for (const fn of this.listeners) fn(); }
  drop(account) { const all = this.store.get('browser-own', {}); if (!all[account]) return; delete all[account]; this.store.set('browser-own', all); this.store.flush(); this.store.write('browser-own'); this.changed(); }
  starred(account, url) { const o = this.get(account); return [...flat(o.bar), ...flat(o.other)].some(x => same(x.url, url)); }
  star(account, { name, url }) { const at = web(url), o = structuredClone(this.get(account)); if (!at) throw new Error('This page has no address to keep.'); if (count(o.bar) + count(o.other) >= MOST) throw new Error('That is a lot of bookmarks. Remove some first.'); if (!this.starred(account, at)) o.bar.push({ id: newId('bk'), name: clip(name || at, 200), url: at }); this.set(account, { bar: o.bar, showBar: o.showBar || count(o.bar) === 1 }); }
  // Takes off a bookmark by its id, or every one of an address.
  unstar(account, { id, url }) { const o = structuredClone(this.get(account)), keep = list => list.filter(x => x.id !== id && !(url && x.url && same(x.url, url))).map(x => x.kids ? { ...x, kids: keep(x.kids) } : x); this.set(account, { bar: keep(o.bar), other: keep(o.other) }); }
  rename(account, { id, name }) { const o = structuredClone(this.get(account)), walk = list => list.map(x => x.id === id ? { ...x, name: clip(name, 200) } : x.kids ? { ...x, kids: walk(x.kids) } : x); this.set(account, { bar: walk(o.bar), other: walk(o.other) }); }
  settings(account, v) {
    const patch = {}; if (v.showBar !== undefined) patch.showBar = v.showBar; if (v.home !== undefined) { patch.home = v.home && web(/^[a-z]+:\/\//i.test(v.home) ? v.home : 'https://' + v.home); if (v.home && !patch.home) throw new Error('That is not a web address.'); } if (v.noSearch) patch.search = null; if (v.noAddress !== undefined) patch.addresses = this.get(account).addresses.filter((_, i) => i !== v.noAddress); if (v.noTyped) patch.typed = {}; if (v.noStart) patch.start = []; this.set(account, patch);
  }
  // Puts in the ticked parts of a Chrome profile. Bookmarks that are there already are not doubled, and nothing of Golem's own is lost.
  bring(account, parts, want) {
    const o = this.get(account), patch = {}, had = new Set([...flat(o.bar), ...flat(o.other)].map(x => x.url.replace(/\/$/, ''))), fresh = list => list.flatMap(x => { if (x.kids) { const kids = fresh(x.kids); return kids.length ? [{ id: newId('bk'), name: x.name, kids }] : []; } return had.has(x.url.replace(/\/$/, '')) ? [] : [{ id: newId('bk'), name: x.name, url: x.url }]; });
    if (want.includes('bookmarks')) { patch.bar = [...o.bar, ...fresh(parts.bookmarks.bar)]; patch.other = [...o.other, ...fresh(parts.bookmarks.other)]; if (count(patch.bar) + count(patch.other) > MOST) throw new Error('That is more bookmarks than Golem keeps.'); patch.showBar = o.showBar || patch.bar.length > 0; }
    for (const k of ['search', 'home', 'start', 'langs', 'font']) if (want.includes(k)) patch[k] = parts[k]; if (want.includes('zoom')) patch.zoom = { ...o.zoom, ...parts.zoom };
    if (want.includes('addresses')) { const key = a => JSON.stringify(Object.entries(a).sort()), seen = new Set(o.addresses.map(key)); patch.addresses = [...o.addresses, ...parts.addresses.filter(a => !seen.has(key(a)))].slice(0, 40); }
    if (want.includes('typed')) { patch.typed = { ...o.typed }; for (const [k, list] of Object.entries(parts.typed)) patch.typed[k] = [...new Set([...(patch.typed[k] || []), ...list])].slice(0, 8); } this.set(account, patch);
  }
}
module.exports = { Own, web, count };
