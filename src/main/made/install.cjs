'use strict';
// Where each kind of thing is kept, who tells the record about a new one, and what the window may ask for.
const { s, id } = require('../core/schema.cjs'), { clip, nice } = require('../core/util.cjs'), { Made, ofCreation, ID } = require('./made.cjs');
const UPDATE = { writing: 'Writing the prompt', done: 'Finished', cancelled: 'Cancelled', failed: 'Stuck' }, RESEARCH = { working: 'Reading pages', stopped: 'Stopped', failed: 'Did not finish' };
const PLAN = new Set(['task', 'event']); // tasks and events are only listed when somebody of a team made them, or the list would be full of reminders
function install({ core, on, ui }) {
  const { store, team, chats, creations, groupchat, library } = core, map = (rows, fn) => new Map(rows.map(r => { const v = fn(r); return v && [r.id, v]; }).filter(Boolean));
  const made = core.made = new Made({ store }), latest = f => Object.values(f || {}).map(x => x.poster).filter(Boolean).at(-1) || '';
  made.source('creation', () => map(creations.list({ hidden: true }), c => ({ title: c.title, kind: c.kind, language: c.language, version: c.version, updated: c.updated, open: 'creations/' + c.id, poster: latest(c.files), hidden: c.hidden })))
    .source('note', () => map(library.list('any').filter(d => d.status !== 'deleted'), d => ({ title: d.title, kind: d.type === 'page' ? 'saved' : d.type === 'report' ? 'research' : 'note', updated: d.updated, open: 'knowledge/library/' + d.id })))
    .source('research', () => map(core.research.list(), r => ({ title: r.question, kind: 'research', open: 'research/' + r.id, state: RESEARCH[r.status] })))
    .source('draft', () => map(core.drafts.list(), d => ({ title: d.subject || '(no subject)', kind: 'email', updated: d.updated || d.created, open: 'email/drafts/' + d.id, state: d.status === 'sent' ? 'Sent' : d.status === 'in-gmail' ? 'In Gmail' : 'Not sent yet' })))
    .source('task', () => map(core.records.list('plan').filter(t => t?.id && t.status !== 'cancelled'), t => ({ title: t.title, kind: 'plan', open: 'planner', state: t.status === 'done' ? 'Done' : t.date ? nice(t.date, t.time) : '' })))
    .source('event', () => map(core.calendar.saved().events, e => ({ title: e.title, kind: 'plan', open: ['calendar/event', e.account, e.calendarId, e.id].map((x, i) => i ? encodeURIComponent(x) : x).join('/'), state: nice(e.day, e.time) })), { sure: false }) // Golem only knows the events of the next weeks
    .source('plugin', () => map(core.packs.rows(), p => ({ title: p.title, kind: 'plugin', open: 'plugins/' + p.id })))
    .source('update', () => map(core.workshop.data().jobs, j => ({ title: j.title || clip(j.wish, 80), kind: 'update', updated: j.updated, open: 'requests/' + j.id, state: j.release ? 'In Golem ' + j.release : UPDATE[j.status] || 'In progress' })))
    .source('online', () => new Map(), { sure: false })
    // A project that was dropped from the list still has its result in its saved chat.
    .source('project', () => new Map([...groupchat.rooms().filter(r => r.project && r.state === 'done' && r.result).map(r => [r.project, { title: r.title, kind: 'result', updated: r.ended, open: 'group/' + r.id }]), ...store.get('projects', []).filter(p => p.status === 'done' && p.result).map(p => [p.id, { title: p.title, kind: 'result', updated: p.updated, open: (p.table ? 'table/' : 'projects/') + p.id }])]));

  // Where something was made, for the way back: the project, else the chat. Empty when that is gone too.
  let known = null; const places = () => known ||= { projects: new Map(store.get('projects', []).map(p => [p.id, p])), rooms: groupchat.rooms(), chats: new Map(chats.index().map(c => [c.id, c])) };
  made.from = r => {
    const { projects, rooms, chats: all } = places(), p = projects.get(r.project), room = r.project && rooms.find(x => x.project === r.project); if (r.type === 'project') return room ? { label: 'Its group chat', to: 'group/' + room.id } : null;
    if (p) return { label: p.title, to: 'projects/' + p.id, project: true }; if (room) return { label: room.title, to: 'group/' + room.id, project: true };
    if (!r.chat) return null; if (chats.secret.has(r.chat)) return { label: 'Private chat', to: 'chat/' + r.chat }; const c = all.get(r.chat), open = c?.room && rooms.find(x => x.id === c.room); return open ? { label: open.title || 'Group chat', to: 'group/' + open.id } : c ? { label: c.title, to: 'chat/' + c.id } : null;
  };
  // Creations of a private chat live in memory only. They are shown while that chat is open and never written down here.
  const list = () => { known = null; try { return made.list({ extra: [...creations.secret.values()].map(c => ({ ...ofCreation(creations.row(c)), who: c.agent || 'golem', t: c.updated, chat: c.chatId })) }); } finally { known = null; } };

  // ---- who tells it ----
  const teamOf = who => { const a = team.list().find(x => x.id === who); return !!a && !a.staff; };
  const note = (type, ref, { who = 'golem', chatId = '', t, ...more } = {}, how) => {
    // A private chat is written down nowhere. A chat for a call is not saved either, but what is said there is kept with the calls, so a note made on a call is listed.
    const hush = chatId && chats.secret.get(chatId); if (hush && !hush.kept) return null; if (hush) chatId = ''; const c = chatId && store.get('chat-' + chatId); if (c?.private || (PLAN.has(type) && !c?.project && !teamOf(who))) return null;
    return made.add({ type, ref, who, chat: chatId, project: more.project || c?.project || '', ...more, ...(t ? { t } : {}) }, how);
  };
  creations.kept = c => { note('creation', c.id, { who: c.agent || (c.versions[0].by === 'owner' ? 'you' : 'golem'), chatId: c.chatId, project: c.project, t: c.updated }); };
  // Every action that makes something names it in its result as made: [kind, id]. Here it becomes a row, and the card the chat shows.
  core.actions.made = (result, ctx) => {
    if (!Array.isArray(result?.made)) return; const [type, ref, more = {}] = result.made; delete result.made; const who = ctx.agent || 'golem', row = ctx.actor === 'owner' ? null : note(type, ref, { ...more, who, chatId: ctx.ref?.chatId || '' }), c = made.card(type, ref) || (row && { id: row.id, type, ref, kind: row.kind, title: row.title, open: row.open }); if (c) result.card = c;
  };
  team.finished = p => { note('project', p.id, { who: team.lead(p.id), project: p.id }); };
  // Something was renamed, changed or deleted in the place that keeps it.
  let timer = null; const stale = () => { timer ||= setTimeout(() => { timer = null; if (!core.sentry.locked) ui.send('made'); }, 120); timer.unref?.(); };
  made.listeners.add(stale); creations.listeners.add(stale); core.research.listeners.add(j => { if (j.status !== 'working') stale(); }); core.packs.listeners.add(stale); core.workshop.listeners.add(stale); groupchat.listeners.add(e => { if (e.type === 'ended') stale(); }); store.on('change', n => { if (['library', 'drafts', 'app', 'projects', 'calendar'].includes(n)) stale(); });

  // ---- from before ----
  // Creations that are not in the record yet: all of them the first time, and those of a backup that was brought back.
  { const have = new Set(made.rows().map(r => r.id)); for (const c of store.get('creations', [])) if (!have.has('creation-' + c.id)) note('creation', c.id, { who: c.agent || 'golem', chatId: c.chatId, project: c.project, t: c.updated }, { quiet: true }); }
  // Once: what the chats of before say about the rest. Drafts and tasks had no id there, so older ones are not found this way.
  core.addJob('older things', 1440, () => {
    if (store.get('made-info', {}).swept) return; const OPEN = [[/^knowledge\/library\/(\w+)$/, 'note'], [/^research\/(\w+)$/, 'research'], [/^plugins\/([\w-]+)$/, 'plugin'], [/^requests\/(\w+)$/, 'update']];
    for (const row of chats.index()) { const c = store.get('chat-' + row.id); for (const m of c?.messages || []) for (const st of m.steps || []) if (st.status === 'done' && st.open) for (const [rx, type] of OPEN) { const ref = rx.exec(st.open)?.[1]; if (ref && made.card(type, ref)) note(type, ref, { who: m.agent || c.agent || 'golem', chatId: c.id, t: m.t }, { quiet: true }); } }
    for (const d of library.list()) if (d.source.kind === 'research') note('note', d.id, { who: d.source.by === 'owner' ? 'you' : d.source.by || 'chronos', t: d.created }, { quiet: true });
    for (const p of store.get('projects', [])) if (p.status === 'done' && p.result) note('project', p.id, { who: team.lead(p.id), project: p.id, t: p.updated }, { quiet: true }); for (const r of groupchat.rooms()) if (r.project && r.state === 'done' && r.result) note('project', r.project, { who: team.settings(r.project).id ? team.lead(r.project) : r.lead || 'titan', project: r.project, t: r.ended }, { quiet: true });
    store.set('made-info', { swept: true }); made.emit();
  });

  on('made:list', s.none(), list); on('made:look', s.obj({ ids: s.arr(s.str({ min: 3, max: 340, pattern: ID }), { max: 200 }) }), v => made.look(v.ids)); on('made:tidy', s.none(), () => made.tidy());
}
module.exports = { install };
