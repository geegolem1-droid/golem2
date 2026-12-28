// The inbox, in Email: every message in one list. Email from all accounts, what Golem has to say, and what the agents finished.
import { h, fill, icon, iconBtn, call, run, toast, dialog, menu, stamp } from './lib.js';
import { state, on, nav } from './state.js';
import { approvalCard } from './chat.js';
import { line, listPage, KIND } from './mail-list.js';
import { when } from './mail-tools.js';
import { spotOf } from './mail.js';
const FILTERS = [...Object.entries(KIND), ['golem', 'Golem']], DONE = { done: 'Done.', do: 'Done. It is in the planner.', later: 'Back in an hour.', snooze: 'I will remind you in 10 minutes.', dismiss: 'Dismissed.', turned_in: 'Noted as turned in.', not_yet: 'All right.', finished: 'Noted as finished.', on_track: 'Nice.', behind: 'All right.' };
export const workButtons = n => [['Yes', 'on_track', true], ['Turned in', 'turned_in', true], ['Finished', 'finished'], ['Not yet', 'not_yet'], ['Not yet', 'behind']].filter(b => n.actions.includes(b[1]));
export const act = (n, a) => run(async () => { const r = await call('notices:act', { id: n.id, act: a }); toast(r?.note && (n.ref?.loop || n.ref?.work) ? r.note : DONE[a], r?.undo ? { action: 'Undo', onaction: run(() => call('undo:run', { id: r.undo })) } : {}); });
const buttons = n => n.ref?.work && n.actions?.length ? n.read ? [] : workButtons(n) : [n.ref?.loop && !n.read && ['Push it', 'push', true], n.ref?.loop && !n.read && ['Drop it', 'drop'], n.proposal && !n.taken && [n.proposal.label, 'do', true], n.actions?.includes('done') && !n.read && ['Done', 'done', true], n.actions?.includes('done') && !n.ref?.loop && !n.read && ['Snooze', 'snooze'], n.mind && !n.ref?.loop && !n.read && ['Dismiss', 'dismiss'], !n.read && !n.actions?.length && ['In an hour', 'later']].filter(Boolean);
async function openNotice(n) {
  const todo = buttons(n).filter(b => b[1] !== 'later'), opened = () => call('notices:act', { id: n.id, act: 'open' }); if (n.open && !todo.some(b => b[1] !== 'dismiss')) { opened(); nav.go(n.open); return; }
  const v = await dialog({ title: n.title, body: [n.body && h('p', n.body), h('p.muted.small', [n.source || 'Golem', stamp(n.t)].join(' · ')), n.why && h('p.muted.small', 'Why: ' + n.why)], actions: [{ label: 'Close', value: 'read' }, n.open && { label: 'Open', value: 'open' }, ...todo.map(([label, a, main]) => ({ label, value: a, primary: main }))].filter(Boolean) });
  if (v === 'open') { opened(); nav.go(n.open); } else if (v === 'read') { if (!todo.length) call('notices:read', { id: n.id }); } else if (v) act(n, v)();
}
export function inboxView(root) {
  const noteOf = c => state.notices.find(n => (n.open || '').replace(/^(email\/open|inbox)\//, '') === `${c.account}/${c.threadId}`), aboutMail = n => /^(email\/open|inbox)\/[^/]+\//.test(n.open || '');
  return listPage(root, { folder: 'inbox', title: 'Inbox', spot: spotOf('inbox') }, {
    kinds: FILTERS, extraOn: ['notices', 'approvals'], onseen: c => { const n = noteOf(c); if (n && !n.read) call('notices:read', { id: n.id }); },
    // A note about an email that is in the list itself is not shown twice.
    extra: ({ kind, typed }) => state.notices.filter(n => !aboutMail(n)).filter(n => (!kind || kind === 'golem' || (kind === 'important' && n.important)) && (!typed || `${n.title} ${n.body} ${n.source}`.toLowerCase().includes(typed.toLowerCase()))).slice(0, 100).map(n => ({ t: n.t, el: () => line({ id: n.id, title: 'To you, in Golem', mark: icon(n.kind === 'reminder' ? 'bell' : 'orb', 17), who: n.source || 'Golem', subject: n.title, text: n.body, date: n.until ? 'Snoozed' : when(n.t), unread: !n.read, go: () => openNotice(n), quick: buttons(n).map(([label, a]) => ({ label, icon: { do: 'check', done: 'check', later: 'clock', snooze: 'clock', push: 'clock', drop: 'close', dismiss: 'close', turned_in: 'check', not_yet: 'clock' }[a], run: act(n, a) })) }) })),
    top: ({ kind }) => state.approvals.length > 0 && !kind && h('div.waiting', h('p.muted.small', 'Waiting for your OK'), state.approvals.slice(0, 3).map(a => approvalCard(a, true)), state.approvals.length > 3 && h('button.link', { onclick: () => nav.go('approvals') }, `See all ${state.approvals.length}`)),
    tools: () => state.notices.length > 0 && iconBtn('orb', 'Updates from Golem', e => menu(e.currentTarget, [{ label: 'Mark all updates from Golem as read', icon: 'check', run: run(() => call('notices:read', { id: 'all' })) }, { label: 'Clear the updates from Golem', icon: 'close', run: run(async () => { await call('notices:clear'); toast('Updates cleared. Your email is untouched.'); }) }]))
  });
}
function approvalsView(root) { const draw = () => fill(root, h('div.page.narrow', h('div.page-head', h('div', h('h1', 'Approvals'), h('p.muted', 'Golem does nothing on this list until you allow it. Requests expire by themselves.'))), state.approvals.length ? state.approvals.map(a => approvalCard(a)) : h('div.empty', h('p', 'Nothing is waiting.')))); draw(); return on('approvals', draw); }
export function installInbox(addView) { addView('inbox', inboxView); addView('approvals', approvalsView); }
