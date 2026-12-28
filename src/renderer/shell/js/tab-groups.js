// Tab groups in the strip of the Browser: the name of a group stands in front of its tabs, a click folds it, a right click opens its menu, and
// tabs and whole groups can be dragged. What belongs where is decided in src/main/tab-groups.cjs; this only shows it and asks for changes.
import { h, call, run, menu, promptBox, toast, plural, $ } from './lib.js';

const COLORS = { gold: 'Gold', silver: 'Silver', steel: 'Steel', bronze: 'Bronze', sage: 'Sage', rose: 'Rose', plum: 'Plum', graphite: 'Graphite' };
const nameOf = g => g.name || 'Group without a name', FAR = 6; // how far the mouse moves before it is a drag and not a click

// now: what the browser says at this moment. take: shows what it answers.
export function groupStrip({ strip, now, take, close }) {
  const chips = new Map(), change = run(async input => take(await call('browser:group', input))), group = id => now().groups?.find(g => g.id === id), inside = id => now().tabs.filter(t => t.group === id);
  const label = async (title, value = '') => { const name = await promptBox(title, { value, placeholder: 'For example School', note: 'It can also stay empty. Then only the color shows.' }); return name === null ? null : name.trim().slice(0, 60); };

  // ---- menus ----
  const byAccount = () => ({ label: 'Stop grouping by account', icon: 'user', run: () => change({ do: 'by', on: false }) });
  function chipMenu(anchor, id) {
    const g = group(id); if (!g) return; const fold = { label: g.folded ? 'Show the tabs' : 'Fold the tabs away', icon: g.folded ? 'down' : 'chevron', run: () => change({ do: 'edit', id, folded: !g.folded }) };
    if (g.account) return menu(anchor, [fold, '-', byAccount()]);
    menu(anchor, [{ label: 'Rename', icon: 'edit', run: async () => { const name = await label('Name of the group', g.name); if (name !== null) await change({ do: 'edit', id, name }); } }, fold, '-', { label: 'Ungroup, keep the tabs open', icon: 'close', run: () => change({ do: 'free', id }) }]);
    const m = $('.popmenu'); m?.prepend(h('div.bx-colors', { role: 'group', 'aria-label': 'Color of the group' }, Object.entries(COLORS).map(([c, name]) => h('button', { class: 'g-' + c, title: name, 'aria-label': name, 'aria-pressed': String(g.color === c), onclick: () => { m.remove(); void change({ do: 'edit', id, color: c }); } }))));
  }
  function tabMenu(anchor, t) {
    const own = group(t.group), others = (now().groups || []).filter(g => g.id !== t.group);
    menu(anchor, now().byAccount ? [byAccount(), '-', { label: 'Close tab', icon: 'close', run: () => close(t.id) }] : [
      { label: 'New group with this tab', icon: 'plus', run: async () => { const name = await label('Name of the new group'); if (name !== null) await change({ do: 'new', tab: t.id, name }); } },
      ...others.map(g => ({ label: 'Move to ' + nameOf(g), icon: 'forward', run: () => change({ do: 'put', tab: t.id, id: g.id }) })), own && { label: 'Take out of ' + nameOf(own), icon: 'back', run: () => change({ do: 'put', tab: t.id, id: '' }) }, '-', { label: 'Close tab', icon: 'close', run: () => close(t.id) }]);
  }

  // ---- the names of the groups ----
  function chip(g) {
    let el = chips.get(g.id); if (!el) { el = h('button.bx-group', { data: { group: g.id }, onclick: () => change({ do: 'edit', id: g.id, folded: !group(g.id)?.folded }), oncontextmenu: e => { e.preventDefault(); chipMenu(el, g.id); } }, h('span.bx-gname'), h('span.bx-gcount')); chips.set(g.id, el); }
    const n = inside(g.id).length, say = `${nameOf(g)}, ${plural(n, 'tab')}`; el.className = `bx-group g-${g.color}${g.folded ? ' folded' : ''}${g.name ? '' : ' bare'}${el.classList.contains('drag') ? ' drag' : ''}`; el.setAttribute('aria-expanded', String(!g.folded)); el.setAttribute('aria-label', say); el.title = `${say}\nClick to ${g.folded ? 'show' : 'fold away'} the tabs. Right-click for more.`;
    $('.bx-gname', el).textContent = g.name; $('.bx-gcount', el).textContent = g.folded ? String(n) : ''; return el;
  }
  // Called for each tab from left to right. first: puts the name of a group in front of its first tab.
  const seen = new Set();
  function start() { seen.clear(); for (const [id, el] of chips) if (!group(id)) { el.remove(); chips.delete(id); } }
  function tab(el, t, first) {
    const g = t.group && group(t.group); if (g && !seen.has(g.id)) { seen.add(g.id); first(chip(g)); } if (el.dataset.color !== (g?.color || '')) { if (el.dataset.color) el.classList.remove('g-' + el.dataset.color); el.dataset.color = g?.color || ''; if (g) el.classList.add('g-' + g.color); }
    el.dataset.group = g?.id || ''; el.classList.toggle('in', !!g); el.hidden = !!g?.folded && t.id !== now().active;
  }

  // ---- dragging ----
  let drag = null; const MARKS = ['at-left', 'at-right', 'into'], clear = () => { for (const c of strip.children) c.classList.remove(...MARKS); }, box = el => el.getBoundingClientRect(), tabId = el => el.dataset.tab || '', chipOf = el => el.classList.contains('bx-group');
  // The first tab there that is not being dragged itself. When its group holds nothing else, that is the next tab after it.
  const firstOf = el => { const all = now().tabs, off = new Set(drag.moving.map(tabId)), at = all.findIndex(t => chipOf(el) || el.dataset.group ? t.group === el.dataset.group : t.id === tabId(el)); return all.slice(Math.max(0, at)).find(t => !off.has(t.id))?.id || 'end'; };
  // Where a tab would land: between the tabs of a group it joins that group. Behind the last one it joins only while it is still over it.
  function tabGoal(x) {
    const all = [...strip.children].filter(c => !c.hidden && !drag.moving.includes(c)), over = all.find(c => chipOf(c) && c.classList.contains('folded') && x >= box(c).left && x <= box(c).right); if (over) return { mark: [over, 'into'], put: { id: over.dataset.group } };
    let i = all.findIndex(c => { const b = box(c); return x < b.left + b.width / 2; }); if (i < 0) i = all.length; const next = all[i], prev = all[i - 1], left = prev?.dataset.group || '';
    if (next && !chipOf(next) && next.dataset.group) return { mark: [next, 'at-left'], put: { id: next.dataset.group, before: tabId(next) } };
    if (left && x < box(prev).right + (chipOf(prev) ? 60 : 0)) return { mark: [prev, 'at-right'], put: { id: left } };
    return next ? { mark: [next, 'at-left'], put: { id: '', before: firstOf(next) } } : { mark: prev && [prev, 'at-right'], put: { id: '', before: 'end' } };
  }
  // A whole group only lands between groups and single tabs.
  function groupGoal(x) {
    const units = []; for (const c of [...strip.children].filter(k => !k.hidden && !drag.moving.includes(k))) { const last = units.at(-1); if (last && c.dataset.group && last[0].dataset.group === c.dataset.group) last.push(c); else units.push([c]); }
    const next = units.find(u => x < (box(u[0]).left + box(u.at(-1)).right) / 2); return next ? { mark: [next[0], 'at-left'], before: firstOf(next[0]) } : { mark: units.length && [units.at(-1).at(-1), 'at-right'], before: '' };
  }
  const end = () => { if (!drag) return; for (const el of drag.moving) { el.classList.remove('drag'); el.style.transform = ''; } clear(); drag = null; };
  const hushed = c => { c.stopPropagation(); c.preventDefault(); }, hush = () => { strip.addEventListener('click', hushed, { capture: true, once: true }); setTimeout(() => strip.removeEventListener('click', hushed, true), 0); }; let dropped = false; // letting go after a drag is no click
  const down = e => {
    dropped = false; if (e.button !== 0 || e.target.closest('.bx-close')) return; const el = e.target.closest('.bx-tab, .bx-group'); if (!el || !strip.contains(el)) return; end();
    drag = { el, x: e.clientX, id: e.pointerId, on: false, moving: chipOf(el) ? [el, ...[...strip.children].filter(c => !chipOf(c) && c.dataset.group === el.dataset.group)] : [el], goal: null };
  };
  const move = e => {
    if (!drag || e.pointerId !== drag.id) return; if (!drag.on) { if (Math.abs(e.clientX - drag.x) < FAR) return; drag.on = true; drag.from = strip.scrollLeft; try { drag.el.setPointerCapture(drag.id); } catch { /* the button was let go already */ } for (const el of drag.moving) el.classList.add('drag'); }
    const s = box(strip); if (e.clientX > s.right - 24) strip.scrollLeft += 12; else if (e.clientX < s.left + 24) strip.scrollLeft -= 12; for (const el of drag.moving) el.style.transform = `translateX(${e.clientX - drag.x + strip.scrollLeft - drag.from}px)`;
    drag.goal = chipOf(drag.el) ? groupGoal(e.clientX) : tabGoal(e.clientX); clear(); const own = drag.el.dataset.group, no = now().byAccount && !chipOf(drag.el) && drag.goal.put.id !== own; if (no) drag.goal = { no }; else if (drag.goal.mark) drag.goal.mark[0].classList.add(drag.goal.mark[1]);
  };
  const up = e => {
    if (dropped) { dropped = false; hush(); }
    if (!drag || e.pointerId !== drag.id) return; const { on, el, goal } = drag; end(); if (!on) return;
    hush();
    if (!goal) return; if (goal.no) toast('Your tabs are grouped by account. Switch that off to move one into another group.'); else if (chipOf(el)) void change({ do: 'shift', id: el.dataset.group, ...(goal.before ? { before: goal.before } : {}) }); else void change({ do: 'put', tab: tabId(el), ...goal.put });
  };
  const stop = e => { if (drag?.on && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); dropped = true; } };
  strip.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', end); addEventListener('keydown', stop, true);
  const done = () => { end(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', end); removeEventListener('keydown', stop, true); };
  return { start, tab, tabMenu, change, done };
}
