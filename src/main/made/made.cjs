'use strict';
// One record of everything Golem and his agents make: a creation, a note, a research report, an email draft, a plan, a plugin, the result of a
// project. The record holds no copy. A row says what kind of thing it is, which one, who made it, and from which chat or project. Its name, its
// version and whether it is still there are looked up in the place that keeps it, so nothing here can be out of date.
const { nowIso, clip } = require('../core/util.cjs');
const BOOK = 'made-things', MOST = 3000, ID = /^[a-z]+-[\w.:@-]{1,300}$/;
const keyOf = (type, ref) => `${type}-${ref}`;
// What a message keeps about one thing, to show its card. The name in it is the one from that moment, for when the thing is gone.
const card = r => ({ id: r.id, type: r.type, ref: r.ref, kind: r.kind, title: r.title, ...(r.language ? { language: r.language } : {}), ...(r.version ? { version: r.version } : {}) });
const ofCreation = c => ({ id: keyOf('creation', c.id), type: 'creation', ref: c.id, kind: c.kind, title: c.title, ...(c.language ? { language: c.language } : {}), ...(c.version ? { version: c.version } : {}) });
// The same thing twice counts once, with its newest version.
function once(list) { const by = new Map(); for (const c of list) if (c?.id) { const old = by.get(c.id); if (!old || (c.version || 0) >= (old.version || 0)) by.set(c.id, c); } return [...by.values()]; }
// Everything an answer made. steps: what it did, creations: code it only typed, made: what a finished project hands over.
const cardsOf = m => once([...(m?.steps || []).filter(s => s.status === 'done').map(s => s.creation ? ofCreation(s.creation) : s.made), ...(m?.creations || []).map(ofCreation), ...(m?.made || [])].filter(Boolean));

class Made {
  // from: where a row came from, as { label, to }, worked out by the part that knows chats and projects.
  constructor({ store, from = () => null }) { Object.assign(this, { store, from }); this.sources = new Map(); this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  // Each part of Golem that keeps something names itself here once. all(): a Map from the id there to { title, kind, open, version, updated, state },
  // with nothing in it for what is gone. sure: false when that part cannot know that something is gone.
  source(type, all, { sure = true } = {}) { if (this.sources.has(type)) throw new Error('That kind is there already: ' + type); this.sources.set(type, { all, sure }); return this; }
  rows() { return this.store.get(BOOK, []); }
  // title, kind and open stay with the row for the day the thing is gone or cannot be looked up.
  add({ type, ref, title = '', kind = '', open = '', who = 'golem', chat = '', project = '', t = nowIso() }, { quiet = false } = {}) {
    const id = keyOf(type, ref); if (!this.sources.has(type) || !ID.test(id)) return null; const now = this.live(type).get(ref), v = { title: clip(now?.title || title, 200), kind: now?.kind || kind, open: now?.open || open }; let row;
    this.store.update(BOOK, [], rows => {
      row = rows.find(x => x.id === id); if (row) { Object.assign(row, { ...v, title: v.title || row.title }, t > row.t ? { t } : {}); return; } // who made it first, and where, stays
      row = { id, type, ref, ...v, who: who || 'golem', made: t, t, ...(chat ? { chat } : {}), ...(project ? { project } : {}) }; rows.push(row);
      if (rows.length > MOST) this.within(() => { const gone = rows.findIndex(x => this.sources.get(x.type)?.sure && !this.live(x.type).has(x.ref)); rows.splice(gone < 0 ? 0 : gone, 1); }); // what is gone goes first, then the oldest
    }); if (!quiet) this.emit(); return row;
  }
  // The places are asked once for a whole list, not once for each row.
  live(type) { const s = this.sources.get(type); if (!s) return new Map(); if (this.cache?.has(type)) return this.cache.get(type); let m; try { m = s.all(); } catch { m = new Map(); } this.cache?.set(type, m); return m; }
  within(fn) { this.cache = new Map(); try { return fn(); } finally { this.cache = null; } }
  show(r) {
    const s = this.sources.get(r.type), now = this.live(r.type).get(r.ref), gone = !now && !!s?.sure, from = this.from(r);
    return { id: r.id, type: r.type, ref: r.ref, kind: now?.kind || r.kind, title: now?.title || r.title || 'Untitled', who: r.who, t: now?.updated > r.t ? now.updated : r.t, project: r.project || '', open: gone ? '' : now?.open || r.open, ...(now?.language ? { language: now.language } : {}), ...(now?.version ? { version: now.version } : {}), ...(now?.poster ? { poster: now.poster } : {}), ...(now?.state ? { state: now.state } : {}), ...(now?.hidden ? { hidden: true } : {}), ...(gone ? { gone } : {}), from, ...(!from && r.chat ? { lost: true } : {}) };
  }
  // Newest first. extra: what is only in memory, such as the creations of a private chat that is open right now.
  list({ extra = [] } = {}) { return this.within(() => [...extra, ...this.rows()].map(r => this.show(r)).sort((a, b) => b.t.localeCompare(a.t))); }
  // One thing by its id, also one from a private chat, which is on no list.
  look(ids) { return this.within(() => { const rows = new Map(this.rows().map(r => [r.id, r])); return ids.map(id => { const i = id.indexOf('-'), type = id.slice(0, i), ref = id.slice(i + 1), r = rows.get(id); return r ? this.show(r) : this.live(type).has(ref) ? this.show({ id, type, ref, who: '', t: '' }) : { id, gone: true }; }); }); }
  card(type, ref) { return this.within(() => { const now = this.live(type).get(ref); return now ? card({ id: keyOf(type, ref), type, ref, ...now }) : null; }); }
  find(words = '') { const w = String(words || '').toLowerCase().split(/\s+/).filter(Boolean); return this.list().filter(r => !r.gone && w.every(x => `${r.title} ${r.kind} ${r.language || ''}`.toLowerCase().includes(x))); }
  // What is gone can be taken off the list. Nothing else is deleted by that.
  tidy() { const gone = new Set(this.list().filter(r => r.gone).map(r => r.id)); if (gone.size) { this.store.update(BOOK, [], rows => rows.filter(r => !gone.has(r.id))); this.emit(); } return gone.size; }
}
module.exports = { Made, cardsOf, card, ofCreation, once, keyOf, ID, BOOK };
