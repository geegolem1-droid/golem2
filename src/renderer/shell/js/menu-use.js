// Counts how often the owner opens each tab and each entry of its menu. menu-use-page.js shows it. Plain code: no AI, nothing leaves this PC.
// app.js notes every entry it draws (mark), so a new tab or entry is counted and listed by itself. What counts is one press by the owner:
// a click, a key, or something chosen in the search. Going back, Golem's start, an agent and a page that opens by itself do not count.
import { call } from './lib.js';
import { nav } from './state.js';
import { frozen } from './freeze.js';
const FRESH = 1500; let hand = -FRESH, via = null, list = null, now = { tab: '', on: new Map() };
const meant = e => e.isTrusted && (e.type !== 'keydown' || e.ctrlKey || e.metaKey || (e.key === 'Enter' && !e.target.matches?.('textarea, [contenteditable]')));
for (const type of ['click', 'contextmenu', 'keydown', 'change']) addEventListener(type, e => { if (meant(e)) hand = performance.now(); }, true);
// Something else is about to open a page, such as High John on a call.
export const notOwner = () => { hand = -FRESH; via = null; };

// ---- what the menu holds ----
// key: its name in the count. many: one line for all of its kind, such as every saved chat, so no names are kept. on: it is open now.
export function mark(item) { list?.push(item); return item; }
// Pages with tabs of their own put them here: the entry of the menu they belong to, and a function that gives [page, label] for each.
export const inner = {};
export function markInner(to, label, lit) {
  const tabs = inner[to]?.() || [], at = nav.current(), here = tabs.filter(([k]) => at === k || at.startsWith(k + '/')).sort((a, b) => b[0].length - a[0].length)[0] || tabs[0];
  tabs.forEach((t, i) => mark({ key: `${to}>${t[0]}`, to: t[0], label: t[1], under: label, on: lit && t === here, first: i === 0 && to }));
}
const gather = make => { const before = list; list = []; try { return [make(), list]; } finally { list = before; } };
export function drawn(tab, make) { const [out, items] = gather(make); now = { tab, on: new Map(items.filter(x => x.on).map(x => [x.many ? x.key + ' ' + x.to : x.key, x])) }; return out; }

// ---- counting ----
const add = items => { if (items.length) call('menu-use:add', { items: items.slice(0, 12) }).catch(() => {}); };
export const menuNow = () => now;
// Runs what a button of the menu does, and knows meanwhile which one it was. by: 'tab', or the key of the entry.
export function pressed(by, go) { via = by; try { return go(); } finally { via = null; } }
// Called after the page has changed. One press opens one page: where that page sends you on by itself is not counted.
export function opened(before, counts = true) {
  const mine = counts && performance.now() - hand < FRESH && !frozen(), by = via; notOwner(); if (!mine) return; const moved = before.tab !== now.tab, out = moved ? [{ key: now.tab }] : [];
  if (moved && by && by !== 'tab') out.push({ key: `${before.tab}|${by}` }); // it stands in one tab and leads to another: it counts where it was pressed
  else for (const [id, x] of now.on) if (moved || !before.on.has(id)) out.push({ key: `${now.tab}|${x.key}`, ...(by === 'tab' || (x.first && (moved || !before.on.has(x.first))) ? { by: true } : {}) });
  add(out);
}
// For what opens no page in Golem, such as Anansi.
export const countOne = key => { if (!frozen()) add([{ key }]); };
// Everything there is to open, opened or not: the entries of every tab, drawn once for their names only.
export const whole = (tabs, make) => tabs.map(t => { const seen = new Map(); for (const x of gather(() => make(t.id))[1]) if (!seen.has(x.key)) seen.set(x.key, x); return { ...t, items: [...seen.values()] }; });
