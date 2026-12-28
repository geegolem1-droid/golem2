// Shared by the pages of Email: names and dates, the presses that change the mailbox with their Undo, and the small menus for labels, moving and snoozing.
import { h, fill, icon, call, run, toast, menu, dialog, promptBox, ymd, clock, day, effects } from './lib.js';
import { state, emit } from './state.js';
export const agentic = id => state.accounts.find(a => a.id === id)?.kind === 'agentmail', boxOf = id => state.accounts.find(a => a.id === id), canMark = id => !!boxOf(id)?.caps.includes('mail.label');
export const nameOf = f => String(f || '').replace(/<[^>]*>/, '').replace(/^["'\s]+|["'\s]+$/g, '') || String(f || '').replace(/[<>]/g, ''), addr = f => (/<([^>]+)>/.exec(f || '') || [0, f])[1] || '';
// The people on a To or Cc line. A name may have a comma in it when it is in quotes.
export const everyone = v => (String(v || '').match(/(?:"[^"]*"|[^,"])+/g) || []).map(x => x.trim()).filter(x => x), names = (list, me) => { const n = list.map(x => addr(x).toLowerCase() === me ? 'me' : nameOf(x)); return n.slice(0, 3).join(', ') + (n.length > 3 ? ` and ${n.length - 3} more` : ''); };
export const when = t => { const d = new Date(t), today = ymd(); return ymd(d) === today ? clock(d) : day(ymd(d)).toLocaleDateString('en-US', d.getFullYear() === new Date().getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }); };
export const face = (f, small) => { const n = nameOf(f), e = h('span.face', { 'aria-hidden': 'true', class: small ? 'small-face' : '' }, (/[\p{L}\p{N}]/u.exec(n)?.[0] || '?').toUpperCase()); e.style.background = `hsl(${[...addr(f)].reduce((k, c) => (k * 31 + c.charCodeAt(0)) % 360, 7)} 42% 38%)`; return e; };
export const itemOf = c => ({ account: c.account, threadId: c.threadId, subject: String(c.subject || '').slice(0, 900) });

// ---- pressing something ----
export let lastUndo = null; const back = token => run(async () => { lastUndo = null; const r = await call('mail:undo', { token }); toast(r.note); emit('mail-undone'); });
export const undoLast = () => lastUndo ? back(lastUndo)() : toast('There is nothing to take back.');
const told = (r, quiet) => { if (r.undo) lastUndo = r.undo; if (!quiet) toast(r.note, r.undo ? { action: 'Undo', onaction: back(r.undo), ms: 9000 } : {}); return r; };
// Changes the conversations in the mailbox itself. AgentMail and Gmail may go in one press.
export async function act(items, what, { quiet = false, ...more } = {}) { if (!items.length) return null; return told(await call('mail:act', { items, do: what, ...more }), quiet); }
const at = (days, hour, d = new Date()) => { const x = new Date(d); x.setDate(x.getDate() + days); x.setHours(hour, 0, 0, 0); return x; };
export function snoozeMenu(anchor, items, done = () => {}) {
  const now = new Date(), wd = now.getDay(), go = until => run(async () => { told(await call('mail:snooze', { items, until: until.toISOString() })); done(); }), say = (label, d) => ({ label: `${label}  ${d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`, icon: 'clock', run: go(d) });
  menu(anchor, [now.getHours() < 17 && say('Later today', at(0, 18)), say('Tomorrow', at(1, 8)), wd < 5 && wd > 0 && say('This weekend', at(6 - wd, 8)), say('Next week', at((8 - wd) % 7 || 7, 8)), '-', { label: 'Pick a date and time', icon: 'calendar', run: run(async () => { const v = await promptBox('Snooze until', { type: 'datetime-local', label: 'Snooze', note: 'Golem brings it back, so Golem has to be open then. If it is not, it comes back at the next start.' }); if (v) await go(new Date(v))(); }) }]);
}

// ---- a small window next to a button ----
export function popover(anchor, cls, build) {
  document.querySelector('.pop')?.remove(); const p = h('div.popmenu.pop', { class: cls, role: 'dialog' }), close = () => { p.remove(); removeEventListener('pointerdown', off, true); removeEventListener('keydown', key, true); }, off = e => { if (!p.contains(e.target) && !e.target.closest?.('.popmenu')) close(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus?.(); } };
  const put = () => { const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, top: anchor.y, bottom: anchor.y }, b = { width: p.offsetWidth, height: p.offsetHeight }; p.style.left = Math.max(8, Math.min(r.left, innerWidth - b.width - 8)) + 'px'; p.style.top = (r.bottom + b.height + 8 > innerHeight ? Math.max(8, Math.min(r.top - b.height - 4, innerHeight - b.height - 8)) : r.bottom + 4) + 'px'; };
  (document.querySelector('dialog.modal[open]:not(.writer)') || document.body).append(p); build(p, close, put); put(); effects.lens(p); effects.sound('open'); addEventListener('pointerdown', off, true); addEventListener('keydown', key, true); return { el: p, close, put };
}
// ---- labels ----
const lists = new Map(); export const labelsOf = async (account, fresh = false) => { const had = lists.get(account); if (!fresh && had && Date.now() - had.at < 30e3) return had.list; const list = await call('mail:labels', { account }); lists.set(account, { at: Date.now(), list }); return list; }; export const forgetLabels = () => lists.clear();
export const dot = color => { const d = h('i.label-dot'); if (color) d.style.background = color; return d; };
const COLORS = ['#fb4c2f', '#ffad47', '#fad165', '#16a766', '#43d692', '#4a86e8', '#a479e2', '#f691b3', '#666666', '#cccccc'];
export async function editLabel(account, label = null) {
  let color = COLORS.includes(label?.color) ? label.color : ''; const name = h('input.input', { value: label?.name || '', placeholder: 'Coaches', maxLength: 200, 'aria-label': 'Name' }), dots = h('div.row.label-colors'), draw = () => fill(dots, ['', ...COLORS].map(c => { const b = h('button.swatch', { class: c === color ? 'on' : '', 'aria-label': c ? 'Color ' + c : 'No color', 'aria-pressed': String(c === color), onclick: () => { color = c; draw(); } }); if (c) b.style.background = c; return b; })); draw();
  const ok = await dialog({ title: label ? 'Change this label' : 'New label', body: [h('label.field', 'Name', name), h('p.muted.small', 'A slash puts it under another label, like School/Math.'), h('div.field', 'Color', dots)], actions: [{ label: 'Cancel', value: null }, { label: label ? 'Save' : 'Create', primary: true, value: async () => { try { const n = name.value.trim(); if (!n) throw new Error('Give it a name.'); return await call('mail:label-save', { account, name: n, ...(label ? { label: label.id } : {}), ...(color ? { color } : {}) }); } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => name.focus() });
  if (ok) { forgetLabels(); emit('mail-labels'); } return ok;
}
// Tick labels for conversations of one mailbox. on: the names they have now.
export async function labelPicker(anchor, account, on, apply) {
  const agent = agentic(account), all = (await labelsOf(account)).filter(l => l.own), had = new Set(on.map(x => x.toLowerCase())), now = new Set(had);
  popover(anchor, 'picker', (p, close, put) => {
    const q = h('input.input', { placeholder: 'Label as', 'aria-label': 'Find a label', oninput: () => draw() }), list = h('div.pick-list'), save = run(async () => { const add = [...now].filter(x => !had.has(x)), off = [...had].filter(x => !now.has(x)); close(); const name = k => all.find(l => l.name.toLowerCase() === k)?.name || k; if (add.length || off.length) await apply(add.map(name), off.map(name)); });
    const draw = () => { const v = q.value.trim(), rows = all.filter(l => l.name.toLowerCase().includes(v.toLowerCase())); fill(list, rows.map(l => h('label.check', h('input', { type: 'checkbox', checked: now.has(l.name.toLowerCase()), onchange: e => { e.target.checked ? now.add(l.name.toLowerCase()) : now.delete(l.name.toLowerCase()); } }), dot(l.color), h('span', l.name))), !rows.length && h('p.muted.small', v ? 'No label with that name.' : 'No labels yet.')); put(); };
    p.append(q, list, h('hr'), h('div.row', h('button.btn.sm', { onclick: run(async () => { const v = q.value.trim(); if (agent) { if (!v) { q.placeholder = 'Type the new label'; q.focus(); return; } now.add(v.toLowerCase()); all.push({ name: v, own: true, color: '' }); q.value = ''; draw(); return; } close(); const n = await editLabel(account, null); if (n) await apply([n.name], []); }) }, icon('plus', 14), 'New label'), h('span.grow'), h('button.btn.primary.sm', { onclick: save }, 'Apply'))); draw(); q.focus();
  });
}
export async function movePicker(anchor, account, apply) {
  const all = (await labelsOf(account)).filter(l => l.own); popover(anchor, 'picker', (p, close, put) => { const q = h('input.input', { placeholder: 'Move to', 'aria-label': 'Find a place', oninput: () => draw() }), list = h('div.pick-list'), go = fn => () => { close(); run(fn)(); }, draw = () => { const v = q.value.trim().toLowerCase(), rows = [['Inbox', 'inbox', () => apply('inbox')], ...all.map(l => [l.name, l.color, () => apply('move', { label: l.name })]), ['Spam', 'shield', () => apply('spam')], ['Trash', 'trash', () => apply('trash')]].filter(r => r[0].toLowerCase().includes(v)); fill(list, rows.map(([n, look, fn]) => h('button', { onclick: go(fn) }, ['inbox', 'shield', 'trash'].includes(look) ? icon(look, 15) : dot(look), h('span', n)))); put(); }; p.append(q, list); draw(); q.focus(); });
}
