// What stands beside the ball on a new chat: the time, the one thing that comes first, the rest of today, and what is due after that.
// After half a minute without the mouse only the ball, GOLEM and the message box are left.
import { h, fill, call, run, toast, dayName, daysTo, hhmm, ymd, pad } from './lib.js';
import { state, on, nav } from './state.js';
import { loader } from './loaders.js';

const ROWS = 5, DUE = 3, REST = 30e3, WORDS = [[/^(early )?morning/i, 8 * 60], [/^noon|^lunch/i, 12 * 60], [/^after/i, 15.5 * 60], [/^evening/i, 18 * 60], [/^night/i, 20 * 60]];
// "15:30", "3:30 PM" and "After school" as minutes after midnight. Whatever has no time stays on top of the day.
export function minutesOf(t) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?/i.exec(t || ''); if (!m) return WORDS.find(([rx]) => rx.test(t || ''))?.[1] ?? -1;
  let hour = +m[1]; if (m[3]) hour = hour % 12 + (/p/i.test(m[3]) ? 12 : 0); return hour * 60 + +m[2];
}
const timed = t => /^\d/.test(t || ''), shown = t => /^\d{2}:\d{2}$/.test(t || '') ? hhmm(t) : t || '';
// Today in one list: training and tasks, and what the calendars add to it.
export function todayRows(today, now = new Date()) {
  if (!today || today.date !== ymd(now)) return []; const at = now.getHours() * 60 + now.getMinutes(), rows = today.training.map(t => ({ time: t.time === 'Today' ? '' : t.time, what: t.what, done: t.done })), have = new Set(rows.map(r => r.what.toLowerCase()));
  for (const e of today.events) if (e.day === today.date && !have.has(e.title.replace(/[🥍🏀]/gu, '').trim().toLowerCase())) rows.push({ time: e.at24 || '', what: e.title, done: false });
  return rows.map(r => ({ ...r, min: minutesOf(r.time) })).map(r => ({ ...r, past: r.done || (timed(r.time) && r.min < at - 60) })).sort((a, b) => a.min - b.min);
}
const late = (a, now) => new Date(a.due.length > 10 ? a.due : a.due + 'T23:59') < now, dueWord = a => { const t = a.due.slice(11, 16), name = dayName(a.due).replace(/^(Today|Tomorrow|Yesterday)$/, x => x.toLowerCase()); return name + (t && t !== '23:59' ? ' at ' + hhmm(t) : ''); };
// The one thing that comes first: a question that waits for a yes, then work that is late or due by tomorrow, then what is next today.
export function firstThing({ approvals = [], today = null }, now = new Date()) {
  if (approvals.length) return { kind: 'ok', title: approvals[0].title, about: approvals.length > 1 ? `Waits for your OK, with ${approvals.length - 1} more` : 'Waits for your OK' };
  const work = (today?.assignments || []).filter(a => a.due).sort((a, b) => a.due.localeCompare(b.due)), near = work.find(a => late(a, now) || daysTo(a.due) <= 1), next = todayRows(today, now).find(r => timed(r.time) && !r.past);
  if (near) return { kind: 'work', id: near.id, title: near.title, late: late(near, now), about: [near.course, late(near, now) ? `was due ${dueWord(near)}` : `due ${dueWord(near)}`].filter(Boolean).join(', ') };
  if (next) return { kind: 'next', title: next.what, about: `Today at ${shown(next.time)}` };
  return work[0] ? { kind: 'work', id: work[0].id, title: work[0].title, about: [work[0].course, 'due ' + dueWord(work[0])].filter(Boolean).join(', ') } : null;
}

export function homePanel() {
  const clock = h('div.now'), date = h('p.now-date'), first = h('section.first'), plan = h('section.plan-day'), due = h('section.due'), work = h('section.at-work'), el = h('aside.day', { 'aria-label': 'Your day' }, h('header', clock, date), first, plan, due, work); let minute = '';
  const big = h('b'), sec = h('span'), half = h('span'); fill(clock, big, h('span.stack', sec, half));
  const list = (title, to, rows, more) => [h('h2', h('button', { onclick: () => nav.go(to) }, title)), h('ul', rows), more > 0 && h('button.more', { onclick: () => nav.go(to) }, `${more} more`)];
  function draw() {
    const now = new Date(), t = state.today, top = firstThing(state, now), rows = todayRows(t, now), open = rows.filter(r => !r.past), show = (open.length >= ROWS ? open : rows).slice(open.length >= ROWS ? 0 : Math.max(0, rows.length - ROWS)), later = (t?.assignments || []).filter(a => a.due && a.id !== top?.id).sort((a, b) => a.due.localeCompare(b.due));
    fill(date, now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));
    first.className = 'first' + (top?.late ? ' late' : top ? '' : ' free');
    fill(first, top ? [h('h1', top.title), h('p', top.about), h('div.row', top.kind === 'ok' ? h('button.btn.primary', { onclick: () => nav.go('approvals') }, 'Look at it') : top.kind === 'work' ? [h('button.btn.primary', { onclick: () => nav.go('school/' + encodeURIComponent(top.id)) }, 'Open'), h('button.btn', { onclick: run(async () => { await call('school:tick', { id: top.id, done: true }); toast(`${top.title} is done.`, { action: 'Undo', onaction: run(() => call('school:tick', { id: top.id, done: false })) }); }) }, 'It is done')] : h('button.btn', { onclick: () => nav.go('planner') }, 'Open Planner'))] : [h('h1', 'Nothing is waiting for you'), h('p', 'No work is due and nothing else is planned today.')]);
    fill(plan, rows.length > 0 && list('Today', 'planner', show.map(r => h('li', { class: r.past ? 'past' : '' }, h('span', shown(r.time)), h('span', r.what))), open.length - ROWS)); plan.hidden = !rows.length;
    fill(due, later.length > 0 && list(top?.kind === 'work' ? 'Due after that' : 'Due', 'school', later.slice(0, DUE).map(a => h('li', { class: late(a, now) ? 'late' : '' }, h('span', daysTo(a.due) > 6 ? dayName(a.due).replace(/^.*, /, '') : dayName(a.due).replace(/, .*/, '')), h('button', { onclick: () => nav.go('school/' + encodeURIComponent(a.id)), title: [a.course, 'due ' + dueWord(a)].filter(Boolean).join(', ') }, a.title))), later.length - DUE)); due.hidden = !later.length;
    const busy = (state.team.projects || []).filter(p => p.active).flatMap(p => (p.tasks || []).filter(x => ['working', 'waiting'].includes(x.status)).map(x => ({ p, x }))).slice(0, 3), name = id => [...state.team.agents, ...(state.team.staff || [])].find(a => a.id === id)?.name || 'An agent';
    fill(work, busy.length > 0 && [h('h2', h('button', { onclick: () => nav.go('projects') }, 'At work')), h('ul', busy.map(({ p, x }) => h('li', loader(x.agent, { size: 18 }), h('button', { onclick: () => nav.go('projects/' + p.id) }, h('b', name(x.agent)), ' ', x.status === 'waiting' ? 'needs your OK' : x.title))))]); work.hidden = !busy.length;
  }
  function tick() { const d = new Date(), at = d.getHours() + ':' + d.getMinutes(); sec.textContent = pad(d.getSeconds()); if (at === minute) return; big.textContent = `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`; half.textContent = d.getHours() < 12 ? 'AM' : 'PM'; minute = at; draw(); }
  tick(); const timer = setInterval(() => { if (!document.hidden) tick(); }, 1000), offs = ['today', 'approvals', 'team'].map(e => on(e, draw)); return { el, end() { clearInterval(timer); offs.forEach(f => f()); } };
}

// ---- rest ----
// Everything but the ball and the message box steps back while the mouse lies still. Typing does not wake it, so you can ask something from there.
export function startRest({ stage, busy }) {
  const root = document.documentElement; let timer = 0, x = 0, y = 0;
  const wake = () => { clearTimeout(timer); root.classList.remove('resting'); timer = setTimeout(rest, REST); };
  const rest = () => { if (busy() || document.querySelector('dialog[open], .popmenu')) { wake(); return; } const s = stage.getBoundingClientRect(); root.style.setProperty('--to-middle', `${Math.round(innerWidth / 2 - (s.left + s.width / 2))}px`); const o = stage.querySelector('.orbit')?.getBoundingClientRect(); if (o) root.style.setProperty('--ball-to-middle', `${Math.round(innerWidth / 2 - (o.left + o.width / 2))}px`); root.classList.add('resting'); };
  const moved = e => { if (Math.abs(e.clientX - x) + Math.abs(e.clientY - y) < 3) return; x = e.clientX; y = e.clientY; wake(); }, key = e => { if (['Tab', 'Escape'].includes(e.key) || e.ctrlKey || e.altKey || e.metaKey) wake(); };
  addEventListener('pointermove', moved, { passive: true }); addEventListener('pointerdown', wake, true); addEventListener('wheel', wake, { passive: true }); addEventListener('keydown', key, true); wake();
  return () => { clearTimeout(timer); root.classList.remove('resting'); removeEventListener('pointermove', moved); removeEventListener('pointerdown', wake, true); removeEventListener('wheel', wake); removeEventListener('keydown', key, true); };
}
