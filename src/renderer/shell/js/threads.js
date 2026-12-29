// The threads of the Group Chat: a small line under a message, and beside the chat what the agent thought and did for it, step by step.
import { h, fill, icon, iconBtn, call, run, toast, dialog, markdown, menu, clock, stamp, plural, safeLink, badge } from './lib.js';
import { state, on, emit, nav, scope } from './state.js';
import { beside, toggle } from './panel.js';
import { approvalCard } from './chat.js';
import { loader } from './loaders.js';
import { tint, face, nameOf } from './groupchat.js';

const all = new Map(); // chat -> message -> the short version of its thread
const of = room => { if (!all.has(room)) all.set(room, new Map()); return all.get(room); };
export const threadOf = (room, id) => all.get(room)?.get(id);
export const threadsOf = room => [...(all.get(room)?.values() || [])].filter(t => t.steps).sort((a, b) => (b.state === 'working') - (a.state === 'working') || b.t.localeCompare(a.t));
export async function loadThreads(room) { const rows = await call('groupchat:threads', { id: room }); all.set(room, new Map(rows.map(t => [t.id, t]))); emit('threads', room); }
export const threadOfTask = (room, task) => task ? threadsOf(room).find(t => t.task === task) : undefined;

const took = ms => ms < 950 ? '' : ms < 59500 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min${Math.round(ms % 60000 / 1000) ? ` ${Math.round(ms % 60000 / 1000)} s` : ''}`;
const ENDS = { failed: ['Stuck', 'bad'], stopped: ['Stopped', 'warn'] };
// The line under a message. It says what happens right now, and afterwards how much there is to read.
export function threadLine(t, open) {
  const live = t.state === 'working', end = ENDS[t.state], [word, kind] = end || [];
  return h('button.th-line', { class: [live ? 'at-work' : '', showing?.id === t.id ? 'on' : ''].join(' ').trim(), 'aria-expanded': String(showing?.id === t.id), 'aria-label': `Thread of ${nameOf(t.who)}, ${plural(t.steps, 'step')}${live ? ', working' : word ? ', ' + word.toLowerCase() : ''}`, data: { thread: t.id }, onclick: open },
    live ? loader(t.who, { size: 15 }) : icon('thread', 15), h('b', 'Thread'), h('span', plural(t.steps, 'step')), live ? h('span.th-doing', t.now) : word ? h('span', { class: 'th-' + kind }, word) : took(t.ms) && h('span', took(t.ms)));
}

// ---- beside the chat ----
let showing = null; // { room, id, end } what is open there; id '' is the list
export const shownThread = () => showing && { room: showing.room, id: showing.id };
export function closeThreads() { if (showing) { showing = null; toggle(false); } }
const marks = () => { for (const el of document.querySelectorAll('.th-line')) { const yes = el.dataset.thread === showing?.id; el.classList.toggle('on', yes); el.setAttribute('aria-expanded', String(yes)); } };
function put(room, id, el, end) { const mine = { room, id }; beside(el, () => { end?.(); removeEventListener('keydown', keys); if (showing === mine) { showing = null; marks(); emit('threads', room); } }, 'thread'); showing = mine; addEventListener('keydown', keys); marks(); emit('threads', room); }
// Escape closes it, unless something lies over the page.
const keys = e => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .popmenu, .mentions')) return; const id = showing?.id; closeThreads(); document.querySelector(`.th-line[data-thread="${id}"]`)?.focus(); };

// Every thread of a chat, the ones at work first.
export function openThreads(room) {
  const sc = scope(), rows = h('div.th-rows'), el = h('aside.th', { 'aria-label': 'Threads' }, h('header.th-head', h('div.th-title', h('b', 'Threads')), iconBtn('close', 'Close', closeThreads)), h('div.th-scroll', rows));
  const draw = () => { const l = threadsOf(room); fill(rows, l.length ? l.map(t => h('button.th-row', { onclick: () => openThread(room, t.id) }, h('div.row', face(t.who), h('span.grow'), t.state === 'working' ? h('span.th-doing', t.now) : ENDS[t.state] ? badge(...ENDS[t.state]) : h('span.muted.small', clock(t.t))), h('span.th-row-title', t.title), h('span.muted.small', [plural(t.steps, 'step'), took(t.ms), t.readable && 'thinking to read'].filter(Boolean).join(' · ')))) : h('p.muted.pad', 'No agent has worked on anything here yet.')); };
  draw(); sc.on('threads', r => { if (r === room) draw(); }); sc.on('threads-now', r => { if (r === room) draw(); }); put(room, '', el, () => sc.end());
}

const WHAT = { memory: 'Your memory', document: 'Your documents', web: 'The web', agent: 'Other agents', project: 'The project', lesson: 'Earlier fixes', plugin: 'How it works', creation: 'Creations', mail: 'Email', day: 'Your day', college: 'Recruiting' };
const STATUS = { failed: 'Did not work', blocked: 'Not allowed', denied: 'You said no', expired: 'No answer in time', stopped: 'Stopped' };
const TOOL = [[/browser|web|page|research|canvas/, 'research'], [/mail/, 'mail'], [/creation|3d/, 'creations'], [/event|calendar|day/, 'planner'], [/memor|knowledge|look_back/, 'memory'], [/hermes|ask_|loop_in|give_tasks|table/, 'team'], [/project|task/, 'projects'], [/code|update/, 'branch'], [/math|rubric|progress|assign|grade/, 'school']];
export async function openThread(room, id) {
  if (showing?.id === id && document.querySelector('#panel .th')) { document.querySelector('.th-foot textarea')?.focus(); return; }
  let t = await call('groupchat:thread', { id }), sc = scope(), over = false, tall = new Set(), stay = true, last = 0, foot = ''; const els = new Map();
  const list = h('ol.th-steps'), why = h('p.th-why', { hidden: true }), scroller = h('div.th-scroll'), sign = h('span'), down = h('footer.th-foot'), more = h('div.th-links');
  const title = h('p.th-about', { title: t.title }, t.title), el = h('aside.th', { 'aria-label': 'Thread of ' + nameOf(t.who) }, h('header.th-head', iconBtn('back', 'All threads of this chat', () => openThreads(room)), h('div.th-title', face(t.who), sign), iconBtn('more', 'More', e => menu(e.currentTarget, items())), iconBtn('close', 'Close the thread', closeThreads)), scroller, down);
  scroller.append(title, more, why, list); list.addEventListener('click', e => { if (e.target.closest('summary')) stay = false; }); // unfolding something never moves it away
  const items = () => [{ label: 'Think longer in group chats', icon: 'orb', run: thinking }, { label: 'How threads work', icon: 'eye', run: help }, t.chat && t.task && { label: 'Open the whole work', icon: 'chats', run: () => nav.go('chat/' + t.chat) }];
  const toEnd = () => { stay = true; scroller.scrollTop = last = scroller.scrollHeight - scroller.clientHeight; };
  scroller.addEventListener('scroll', () => { const top = scroller.scrollTop; if (scroller.scrollHeight - top - scroller.clientHeight < 60) stay = true; else if (top < last - 1) stay = false; last = top; }, { passive: true });
  const size = new ResizeObserver(() => { if (stay) toEnd(); }); size.observe(list); size.observe(scroller);

  // ---- the steps ----
  const folded = (s, words) => s.raw && h('details.th-raw', { open: tall.has('raw' + s.id), ontoggle: async e => { const d = e.currentTarget; if (!d.open) { tall.delete('raw' + s.id); return; } tall.add('raw' + s.id); if (d.dataset.full) return; d.dataset.full = '1'; try { const r = await call('groupchat:thread-raw', { id, step: s.id }); d.append(...[['What it asked for', r.in], ['What came back', r.out]].filter(x => x[1]).map(([name, text]) => h('div', h('span.muted.small', name), h('pre', { tabIndex: 0 }, text)))); if (!r.in && !r.out) d.append(h('p.muted.small', 'Nothing was kept.')); } catch (x) { d.dataset.full = ''; toast(x.message, { bad: true }); } } }, h('summary', words));
  // Long text shows its first lines, unless it was read while it came.
  const text = (s, body, from = 700) => { if (s.text.length <= from || tall.has(s.id)) return body; const box = h('div.th-long', body), b = h('button.gc-more', { onclick: () => { tall.add(s.id); stay = false; box.replaceWith(body); b.remove(); } }, 'Show all of it'); return [box, b]; };
  const DRAW = {
    phase: s => h('li.th-phase', h('span', s.text)),
    read: s => h('li.th-step', icon('knowledge', 15), h('details.th-read', h('summary', `Started with ${plural(s.used.length, 'thing')} it had`), Object.entries(Object.groupBy(s.used, u => WHAT[u.kind] || 'Also')).map(([name, l]) => h('div', h('span.muted.small', name), l.map(u => h('p', u.title)))))),
    think: s => {
      if (s.live) tall.add(s.id); const words = s.live ? s.writing ? 'Writing' : 'Thinking' : `${s.text ? 'Thought' : s.failed ? 'Asked the AI, without an answer' : 'Asked the AI'}${took(s.ms) ? ` for ${took(s.ms)}` : ''}`;
      return h('li.th-step.th-think', { class: s.live ? 'at-work' : s.text ? '' : 'quiet' }, s.live ? loader(t.who, { size: 15 }) : icon('orb', 15), h('div', h('span.th-label', { title: s.by ? 'With ' + s.by : null }, words), s.text && text(s, markdown(s.text))));
    },
    say: s => h('li.th-step.th-say', icon('chats', 15), h('div', h('span.th-label', 'Says'), text(s, markdown(s.text)))),
    tool: s => {
      const ask = s.status === 'waiting' && state.approvals.find(a => a.id === s.approvalId); if (ask) return h('li.th-step', icon('shield', 15), approvalCard(ask, true));
      const busy = s.status === 'running', bad = STATUS[s.status], ic = bad ? s.status === 'stopped' ? 'stop' : 'warning' : (TOOL.find(([re]) => re.test(s.action)) || [0, 'check'])[1], other = s.to && nameOf(s.to) !== 'Someone';
      return h('li.th-step.th-tool', { class: s.status }, busy ? loader(t.who, { size: 15 }) : icon(ic, 15), h('div', other ? h('span.th-hand', face(t.who), '→', face(s.to)) : h('span.th-label', s.title), !other && s.about && h('span.muted', ' ' + s.about), bad && h('em', ' · ' + bad), took(s.ms || 0) && h('span.muted.small', ' ' + took(s.ms)),
        other && tint(h('div.th-said', s.said), t.who), other && s.back && tint(h('div.th-said', markdown(s.back)), s.to), (!other || bad || busy) && (s.detail || s.short) && h('p.th-detail', s.detail || s.short), s.trail?.length > 0 && h('details', h('summary', 'On the way'), s.trail.map(x => h('p.th-detail', x))),
        s.warning && h('p.warnline', icon('warning', 14), s.warning), s.sources?.length > 0 && h('div.sources', s.sources.map(x => h('span.source', safeLink(x.url, x.title || x.url)))), s.creation && s.status === 'done' && state.features.madeCard?.(s.creation), s.made && s.status === 'done' && state.features.madeLinks?.([s.made]), s.files?.length > 0 && s.status === 'done' && state.features.madeFiles?.(s.files),
        s.checks?.length > 0 && h('details.checks', { open: s.checks.some(c => !c.ok) }, h('summary', 'What Golem checked'), s.checks.map(c => h('div.checkrow', { class: c.ok ? 'ok' : 'bad' }, icon(c.ok ? 'check' : 'close', 13), h('span', c.name, c.why && h('em', ' · ' + c.why))))), folded(s, 'Details')));
    },
    you: s => h('li.th-you', tint(h('div.gc-bubble', h('div.plain', s.text)), 'you'), h('span.muted.small', s.wait ? 'It reads this before its next step' : s.read ? 'Read while it worked' : s.missed ? 'It was done before it could read this' : clock(s.t))),
    answer: s => h('li.th-answer', h('span.th-label', nameOf(t.who)), tint(h('div.gc-bubble', text(s, markdown(s.text), 1600)), t.who), s.made?.length > 0 && h('div.madecards', s.made.map(state.features.madeCard)), h('span.muted.small', { title: stamp(s.t) }, clock(s.t))),
    note: s => h('li.th-step', { class: s.bad ? 'th-bad' : 'quiet' }, icon(s.bad ? 'warning' : 'clock', 15), h('p', s.text))
  };
  const draw = s => { const next = (DRAW[s.kind] || DRAW.note)(s); next.dataset.id = s.id; const old = els.get(s.id); els.set(s.id, next); return [old, next]; };
  // While words come in, only the text of that one step is new. So nothing jumps, and what is unfolded stays unfolded.
  const change = s => { const i = t.steps.findIndex(x => x.id === s.id), was = t.steps[i]; if (i >= 0) t.steps[i] = s; else { const at = s.kind === 'read' ? t.steps.findLastIndex(x => x.kind === 'think' && x.live) : -1; if (at >= 0) t.steps.splice(at, 0, s); else t.steps.push(s); } if (was && JSON.stringify(was) === JSON.stringify(s)) return; const [old, next] = draw(s); if (old) old.replaceWith(next); else { const after = t.steps[t.steps.indexOf(s) + 1]; if (after && els.has(after.id)) els.get(after.id).before(next); else list.append(next); } };
  const about = () => {
    const live = t.state === 'working', end = ENDS[t.state]; fill(sign, live ? h('span.th-doing', { role: 'status' }, t.now) : end ? badge(...end) : h('span.muted.small', [plural(t.steps.length ? t.count : 0, 'step'), took(t.ms)].filter(Boolean).join(', '))); why.hidden = live || !t.why; why.textContent = t.why || '';
    fill(more, t.table && h('button.link.small', { onclick: () => nav.go('table/' + t.project) }, 'See its browser at the Round Table')); more.hidden = !t.table;
    const next = JSON.stringify([t.write, t.stop, live]); if (next === foot) return; foot = next; const had = down.querySelector('textarea'), keep = had?.value || '', focus = had === document.activeElement && !!had, can = ['now', 'ask'].includes(t.write);
    fill(down, can ? composer(keep, live) : h('p.muted.small', live && t.write === 'Wait until the plan is there.' ? 'You can write here once the plan is there.' : t.write)); if (focus) down.querySelector('textarea')?.focus();
  };
  const composer = (value, live) => {
    const input = h('textarea', { rows: 1, value, maxLength: 20000, 'aria-label': `Write to ${nameOf(t.who)} in this thread`, placeholder: t.write === 'now' ? `Tell ${nameOf(t.who)} something while it works` : `Ask ${nameOf(t.who)} about this`, oninput: () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, innerHeight * 0.25) + 'px'; go.disabled = !input.value.trim(); }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } } });
    const go = h('button.send', { 'aria-label': 'Send', title: 'Send', disabled: !value.trim(), onclick: () => send() }, icon('send', 17)), send = run(async () => { const words = input.value.trim(); if (!words) return; go.disabled = true; try { await call('groupchat:thread-say', { id, text: words }); input.value = ''; input.style.height = 'auto'; tall.clear(); await again(); toEnd(); } finally { go.disabled = !input.value.trim(); down.querySelector('textarea')?.focus(); } });
    return [h('div.composer.th-box', input, h('div.bar', live && t.stop && h('button.link.small', { onclick: run(() => call('groupchat:thread-stop', { id })) }, 'Stop the answer'), h('span.grow'), go)), h('p.muted.small', t.write === 'now' ? 'It reads this before its next step.' : t.task ? 'The answer stays in this thread and does not change the project.' : 'The answer stays in this thread.')];
  };
  const again = async () => { const next = await call('groupchat:thread', { id }).catch(() => null); if (over || !next) return; const { steps } = next; t = { ...next, count: threadOf(room, id)?.steps ?? 0, steps: t.steps }; for (const s of steps) change(s); about(); };
  t.count = threadOf(room, id)?.steps ?? t.steps.filter(s => ['think', 'tool'].includes(s.kind)).length; for (const s of t.steps) list.append(draw(s)[1]); about(); put(room, id, el, () => { over = true; size.disconnect(); sc.end(); });
  // One that is at work opens at its newest step, an old one at its beginning.
  if (t.state === 'working') setTimeout(toEnd, 0); else stay = false;
  sc.on('groupthread', rows => { const x = rows.find(r => r.id === id); if (!x) return; const { changed, steps, ...now } = x, turned = t.state !== x.state; t = { ...t, ...now, count: steps }; for (const s of changed) change(s); if (turned) again(); else about(); });
  sc.on('approvals', () => { for (const s of t.steps) if (s.kind === 'tool' && s.status === 'waiting') { const [old, next] = draw(s); old?.replaceWith(next); } }); sc.on('groupchat', () => { if (t.state !== 'working' || t.write === 'now') again(); });
}

// ---- what it costs ----
export const thinking = run(async () => {
  const now = await call('groupchat:thinking'), box = h('input', { type: 'checkbox', checked: now.deeper });
  const yes = await dialog({ title: 'Think longer in group chats', body: [h('label.row.th-check', box, h('span', 'Light Gemini models think before they answer in a group chat')), h('p.muted', 'Without this, a light model such as Flash-Lite answers almost at once, and there is little to read. With it, answers take a bit longer.'), h('p.muted', 'It never uses more of your free requests for the day. On a paid key, thinking counts like written words, so an answer costs a little more.'), h('p.muted', 'Strong models think anyway, and showing it costs nothing extra.')], actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: () => true }] });
  if (yes) { await call('groupchat:thinking', { deeper: box.checked }); toast(box.checked ? 'Light models think longer in group chats.' : 'Light models answer at once again.'); }
});
const help = () => dialog({ title: 'How threads work', body: [h('p', 'When an agent works on a message, the message gets a thread. You see there what the agent thinks, which tools it uses, what came back, and what it says to other agents. Golem writes each step down when it really happens.'), h('p', 'The thinking is the text that the AI itself gives for reading, usually a summary. Some AIs give none. Then the thread shows only the steps. Golem never makes thinking up.'), h('p', 'While an agent works, you can write in its thread, and it reads that before its next step. When it is done, it answers you in the thread. New work for the team belongs in the chat.'), h('p', 'Keys, passwords and codes are taken out before anything is saved. Threads stay on this PC, encrypted, and go away with their chat. Private chats have none.')] });
on('groupthread', rows => { const rooms = new Set(), turned = new Set(); for (const { changed, ...t } of rows) { const m = of(t.room), old = m.get(t.id); if (!old || old.state !== t.state) turned.add(t.room); m.set(t.id, t); rooms.add(t.room); } for (const r of turned) emit('threads', r); for (const r of rooms) emit('threads-now', r); });
