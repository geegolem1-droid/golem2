'use strict';
// The Round Table: one job that needs agents of both teams. Chronos writes the prompt and says who sits there, Gid Bot checks it with fixed code,
// starts it and watches it, and the agents work side by side. A job is a project of the team (`table: true`), so its chat, its approvals, stopping
// and carrying on are the ones every project has. What is different here: several work at once, each gets only the results it needs, everybody can
// see what the others have open, and the whole job has a fixed number of AI requests.
const { nowIso, clip, newId, sleep } = require('../core/util.cjs'), { hostOf } = require('./desks.cjs');
const BOOK = 'round-table', LIMITS = [15, 30, 60], AT_ONCE = 3, MOST_SEATS = 8, EXTRA = 10, STILL = 8 * 60e3, SLOW = 45, WAITS = 4, MOVES = 40;
// The areas whose content belongs to the owner alone. What came from there is only handed to an agent whose locker is open for that area.
const OWN = { mail: 'Email', calendar: 'Calendar', canvas: 'Canvas', files: 'Documents', computer: 'This computer', plugins: 'Plugins', hermes: 'Hermes' };
const MEMORY = new Set(['search_memory', 'search_knowledge', 'look_back', 'look_at_class_notes']);
const paused = m => Object.assign(new Error(m), { name: 'Pause' }), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

class RoundTable {
  constructor({ core, desks, now = () => Date.now(), pause = sleep }) {
    Object.assign(this, { core, desks, now, pause, store: core.store, team: core.team }); this.listeners = new Set(); this.steps = new Map(); this.nudges = new Map(); this.slow = new Map(); this.shown = '';
    this.team.table = this; core.chats.listeners.add(e => this.heard(e)); desks.listeners.add((who, what) => { if (what !== 'shot') this.emit(); });
  }
  emit() { for (const fn of this.listeners) fn(); }
  get gid() { return this.core.gidbot; }
  settings() { const v = this.store.get(BOOK, {}); return { limit: LIMITS.includes(v.limit) ? v.limit : 30 }; }
  save({ limit }) { if (!LIMITS.includes(limit)) throw new Error('That limit is not in the list.'); this.store.set(BOOK, { limit }); this.core.audit.add({ actor: 'owner', action: 'AI requests for one job at the Round Table', target: String(limit) }); this.emit(); return this.settings(); }
  jobs() { return this.team.projects().filter(p => p.table); }
  room(id) { return this.core.groupchat.ofProject(id); }
  // Who can sit there. The staff works around the table, and Hermes is outside Golem, so nothing of the others is handed to it.
  crew() { return this.team.list().filter(a => !a.staff && !a.outside && !this.team.off(a.id)); }
  // For Chronos, so that it can choose without looking anybody up.
  brief() { const all = this.crew(), rows = (title, l) => l.length ? `${title}: ${l.map(a => `${a.id} (${clip(a.role, 90)})`).join('; ')}` : ''; return ['Who can sit at the Round Table:', rows('Productivity', all.filter(a => a.dept === 'productivity')), rows('Development', all.filter(a => a.dept === 'development')), rows('The owner\'s own', all.filter(a => !a.dept))].filter(Boolean).join('\n'); }
  // What happened, for the page: who handed something to whom, and who looked at whose browser.
  move(id, kind, from, to, text = '') { this.team.change(id, p => { p.moves = [...(p.moves || []), { id: newId('mv'), t: nowIso(), kind, from, to, ...(text ? { text: clip(text, 160) } : {}) }].slice(-MOVES); }); this.emit(); }

  // ---- Chronos hands a job over ----
  seats(rows) {
    const all = this.team.list(), out = [], ids = [];
    rows.forEach((r, i) => {
      const w = String(r.agent).trim().toLowerCase().replace(/^@/, ''), a = all.find(x => [x.id, x.name.toLowerCase(), x.was?.toLowerCase()].includes(w)); if (!a) throw new Error(`There is no agent called "${clip(r.agent, 60)}". ${this.brief()}`);
      if (a.staff) throw new Error(`${a.name} works around the table and has no seat there.`); if (a.outside) throw new Error(`${a.name} is outside Golem and has no seat at the Round Table.`); if (this.team.off(a.id)) throw new Error(`${a.name} is switched off in its locker. Choose somebody else, or tell the owner.`);
      const after = [...new Set(r.after || [])]; if (after.some(n => n < 1 || n > i)) throw new Error(`Seat ${i + 1} can only wait for seats before it.`); const id = newId('t'); ids.push(id);
      out.push({ id, title: clip(String(r.title), 120), agent: a.id, brief: clip(String(r.brief), 3000), status: 'todo', chatId: '', result: '', error: '', needs: after.map(n => ids[n - 1]) });
    });
    if (new Set(out.map(t => t.agent)).size < 2) throw new Error('One agent can do this alone, so it needs no Round Table. Tell the owner whom to ask, or use offer_project.'); return out;
  }
  bring({ title, prompt, seats }, { chatId = '', outside = false } = {}) {
    if (!this.gid?.on) throw new Error('Gid Bot is switched off in its locker, so nobody would watch the job. Tell the owner to switch it on.'); const chat = chatId ? this.core.chats.get(chatId) : null; if (chat?.private) throw new Error('A private chat is not saved, so its work cannot go to the Round Table. Ask in a normal chat.');
    this.team.ready('chronos'); const tasks = this.seats(seats), { limit } = this.settings();
    const p = this.team.open({ title, goal: prompt, by: 'chat', who: 'chronos', chatId: chat && !chat.project ? chatId : '', outside, status: 'open', members: tasks.map(t => t.agent), table: { limit, used: 0, moves: [], tasks, ...(tasks.some(t => t.agent === 'codebot') ? { code: 'codebot' } : {}) } });
    this.move(p.id, 'start', 'chronos', 'gidbot', 'Asked Gid Bot to check it and start it'); return this.check(p.id);
  }
  // Gid Bot's check. Fixed code: nothing here asks an AI.
  check(id) {
    const p = this.team.project(id), say = (to, text, kind = 'status') => this.gid.tell(this.room(id), 'gidbot', to, text, { kind }), busy = this.busy(id), names = [...new Set(p.tasks.map(t => t.agentName))];
    if (p.outside) {
      const action = this.core.actions.get('start_round_table'), input = { id }; this.team.change(id, x => { x.note = 'Waits for your yes.'; }); say('chronos', 'I checked it. Text from outside Golem played a part in this job, so I ask the owner before anybody starts.');
      this.core.permissions.request(action, input, { actor: 'golem', who: 'gidbot', summary: action.summary(input), reason: 'Text from outside played a part in the plan', ref: { chatId: p.talkId, project: id }, ttl: this.gid.patience(), tainted: true }); this.move(id, 'ask', 'gidbot', 'you', 'Asks you before it starts'); return { id, state: 'asks', names };
    }
    if (busy) { this.team.change(id, x => { x.queued = true; x.note = `Waits until "${busy.title}" is over.`; }); say('chronos', `I checked it. The table is taken by "${busy.title}", so this one starts right after it.`); return { id, state: 'waits', names, for: busy.title }; }
    this.begin(id); return { id, state: 'started', names };
  }
  begin(id) {
    const p = this.team.project(id); if (p.active) return; this.team.ready('chronos'); this.free(id); this.desks.clear(); this.team.change(id, x => { x.status = 'working'; x.note = ''; delete x.queued; }); this.move(id, 'start', 'gidbot', 'table', 'Checked the job and started it');
    this.gid.tell(this.room(id), 'gidbot', 'table', `I checked the job and started it. ${p.tasks.length} seats, and at most ${p.limit} AI requests for all of it. I stop it when it needs more, and I ask the owner whenever a step needs a yes.`, { kind: 'start' }); this.team.run(id);
  }
  // Only one job at a time, so that two of them never use up the free AI limit together.
  busy(not = '') { return this.jobs().find(p => p.active && p.id !== not) || null; }
  free(id) { const b = this.busy(id); if (b) throw new Error(`The Round Table is taken by "${b.title}". Stop it first, or wait until it is done.`); }
  // The owner asked for more in the chat of a finished job: that gets some requests of its own.
  more(id, n = 1) { this.free(id); this.team.change(id, p => { p.limit = Math.max(p.limit, (p.used || 0) + n * 5 + 1); }); }
  // More requests for a job that ran out of them, and on it goes.
  extend(id) { const p = this.team.project(id); if (!p.table) throw new Error('This is not a job of the Round Table.'); this.team.change(id, x => { x.limit = Math.max(x.limit, x.used || 0) + EXTRA; }); if (!p.active) this.team.resume(id); this.emit(); return this.team.project(id); }

  // ---- the requests ----
  // tid: the seat this is for. Everybody who has not finished keeps one request in reserve, so the last ones still get their turn.
  meter(id, tid = '') {
    const row = () => this.team.settings(id), left = () => (row().limit || 0) - (row().used || 0), count = n => this.team.change(id, p => { p.used = Math.max(0, (p.used || 0) + n); const t = p.tasks.find(x => x.id === tid); if (t) t.asks = Math.max(0, (t.asks || 0) + n); });
    return {
      left, take: () => { if (left() <= 0) throw Object.assign(new Error(`This job has used its ${row().limit} AI requests.`), { code: 'budget' }); count(1); },
      spare: () => left() >= 2 + (row().tasks || []).filter(t => t.id !== tid && ['todo', 'working'].includes(t.status)).length,
      // Several agents at once can be too fast for a free AI plan. Then the same request waits and goes out again, and what was done so far stays.
      patient: async (go, signal) => {
        for (let i = 0; ; i++) try { return await go(); } catch (e) {
          if (e.code !== 'limit' || signal?.aborted) throw e; count(-1); if (e.daily || i >= WAITS) throw e; const s = Math.min(90, Math.max(5, e.wait || SLOW * (i + 1))); this.slow.set(tid, this.now() + s * 1000); this.emit(); try { await this.pause(s * 1000, signal); } finally { this.slow.delete(tid); this.emit(); }
        }
      }
    };
  }

  // ---- the work ----
  nudge(id) { this.nudges.get(id)?.(); }
  // Whose result somebody may see. Taking the content of an area the owner closed for it out of another agent's hands would go around the locker.
  closed(who, areas = []) { const l = this.core.lockers; return areas.filter(a => a === 'memory' ? l.get(who).memory === false : l.level(who, a) < 1); }
  areas(id, tid, reply) {
    const p = this.team.settings(id), t = p.tasks.find(x => x.id === tid), out = new Set((t?.needs || []).flatMap(n => { const x = p.tasks.find(y => y.id === n); return x && !this.closed(t.agent, x.areas).length ? x.areas || [] : []; })); for (const a of t?.seen || []) out.add(a);
    for (const s of reply.steps || []) if (s.status === 'done') { const scope = this.core.actions.map.get(s.action)?.scope; if (OWN[scope]) out.add(scope); if (MEMORY.has(s.action)) out.add('memory'); } if ((reply.used || []).some(u => u.kind === 'memory')) out.add('memory'); return [...out];
  }
  // The results a seat waited for, and nothing else of the others.
  handed(p, t) {
    return (t.needs || []).map(n => p.tasks.find(x => x.id === n)).filter(x => x?.status === 'done').map(x => {
      const no = this.closed(t.agent, x.areas), name = this.team.named(x.agent); if (no.length) { const what = list(no.map(a => a === 'memory' ? 'your memory' : OWN[a])); this.move(p.id, 'held', x.agent, t.agent, `Not handed on: the locker of ${this.team.named(t.agent)} is closed for ${what}`); return { title: `Result of "${x.title}" by ${name}`, text: `The owner's settings keep this from you, because it has something from ${what} in it. Work without it and say so.` }; }
      this.move(p.id, 'hand', x.agent, t.agent, x.title); return { title: `Result of "${x.title}" by ${name}`, text: clip(x.result, 6000) };
    });
  }
  note(p, t) {
    const others = p.tasks.filter(x => x.id !== t.id && x.agent !== t.agent).map(x => `${this.team.named(x.agent)}: ${x.title} (${x.status === 'done' ? 'done' : x.status === 'working' ? 'at work now' : 'comes later'})`), can = this.desks.can && !this.closed(t.agent, ['web']).length;
    return `\n\nYou sit at the Round Table, where agents of both teams work on this job at the same time. Your part is only the task above.${others.length ? `\nThe others:\n${others.map(o => '- ' + o).join('\n')}\nWith look_at_table you see what each of them is doing and what is open in their browser. Look before you open a page or search for something somebody else may have already.` : ''}${can ? '\nYou have a browser of your own: use_browser opens public pages, also ones that need scripts. Nobody else works in it.' : ''}\nUse as few steps as the task needs, because the whole job has a fixed number of AI requests.`;
  }
  async work(id, ctl, task) {
    const live = new Map(); let bad = null, pause = null;
    const sit = t => {
      const p = this.team.project(id), run = (async () => {
        try { this.steps.set(t.id, { t: this.now(), what: '' }); await task(t, this.handed(p, t), { note: this.note(p, t), meter: this.meter(id, t.id), from: 'gidbot' }); }
        catch (e) { if (ctl.signal.aborted) return; if (e.code === 'budget') { this.team.change(id, x => { const y = x.tasks.find(z => z.id === t.id); y.status = 'todo'; y.error = ''; }); pause ||= paused(`It used all ${this.team.settings(id).limit} AI requests that one job may have.`); } else if (e.name === 'Pause') pause ||= e; else bad ||= e; }
        finally { this.steps.delete(t.id); this.desks.close(t.agent); this.core.canvasWeb?.hands.get(t.agent)?.close(); live.delete(t.id); this.emit(); }
      })(); live.set(t.id, { agent: t.agent, run });
    };
    for (;;) {
      if (ctl.signal.aborted) { await Promise.all([...live.values()].map(x => x.run)); ctl.signal.throwIfAborted(); }
      const p = this.team.project(id), over = n => { const x = p.tasks.find(y => y.id === n); return !x || x.status === 'done'; }, hold = this.team.waits?.(id); if (hold) pause ||= paused(hold);
      if (!pause) for (const t of p.tasks) if (t.status === 'todo' && live.size < AT_ONCE && (t.needs || []).every(over) && ![...live.values()].some(x => x.agent === t.agent)) sit(t);
      if (!live.size) break; await Promise.race([...[...live.values()].map(x => x.run), new Promise(r => { this.nudges.set(id, r); ctl.signal.addEventListener('abort', r, { once: true }); })]);
    }
    this.nudges.delete(id); if (pause) throw pause; if (bad) throw bad;
  }
  // The seat whose result is the result of the whole job: the only one that nobody waited for. Then no further request is needed to put it together.
  last(use) { const ends = use.filter(t => !use.some(x => x.needs?.includes(t.id))); return ends.length === 1 && ends[0].needs?.length ? ends[0] : null; }
  joined(use) { return `The AI requests of this job are used up, so here is what each one found, without a summary.\n\n${use.map(t => `### ${t.title}, by ${t.agentName}\n\n${clip(t.result, 4000)}`).join('\n\n')}`; }
  // A job ended or was stopped. The next one that waits starts, unless Golem was locked or paused.
  over(id, outcome, note = '') {
    const p = this.store.get('projects', []).find(x => x.id === id); if (!p?.table) return; for (const t of p.tasks) { this.desks.close(t.agent); this.core.canvasWeb?.hands.get(t.agent)?.close(); } this.nudges.delete(id);
    if (outcome === 'stopped' && (p.used || 0) >= p.limit) { this.gid?.tell(this.room(id), 'gidbot', 'you', `${note} So I stopped it. What is done is kept. Give it ${EXTRA} more on the Round Table page, and it goes on from there.`); this.core.notices.add({ key: `table-${id}-${p.limit}`, title: `"${p.title}" needs more AI requests`, body: `${note} You can give it ${EXTRA} more.`, open: 'table/' + id, source: 'Gid Bot', important: true, who: 'gidbot' }); }
    this.move(id, outcome === 'done' ? 'done' : 'stop', 'gidbot', 'you', { done: 'The job is done', failed: 'The job is stuck', cancelled: 'You cancelled it' }[outcome] || clip(note, 160));
    const next = this.jobs().filter(x => x.queued && x.status === 'open').at(-1); if (next && !this.core.sentry.locked && !this.core.permissions.settings().paused && !/locked|paused/.test(note)) setTimeout(() => { try { if (!this.busy() && this.team.settings(next.id).queued) this.begin(next.id); } catch { /* the owner starts it by hand */ } }, 50).unref?.();
  }
  // Gid Bot's round, once a minute: a seat where nothing has moved for long is ended, so a job never hangs unseen.
  round() { const still = this.core.ai?.offline ? 5 * STILL : STILL; for (const p of this.jobs()) if (p.active) for (const t of p.tasks) { const s = this.steps.get(t.id); if (t.status === 'working' && s && !this.slow.has(t.id) && this.now() - s.t > still) { this.gid?.tell(this.room(p.id), 'gidbot', 'you', `Nothing moved at the seat of ${t.agentName} for ${still / 60e3} minutes, so I stopped the job. Press Continue to try that part again.`); this.team.stop(p.id, `${t.agentName} did not get any further.`, 'gidbot'); break; } } }
  heard(e) {
    if (e.type !== 'delta') return; const t = this.at(e.chatId); if (!t) return; const s = [...e.message.steps || []].reverse().find(x => ['running', 'waiting'].includes(x.status)), what = s ? clip(s.action === 'use_browser' && s.detail || s.title, 60) : e.message.text ? 'Writing' : 'Thinking', old = this.steps.get(t.id); if (!old) return;
    old.t = this.now(); if (old.what !== what) { old.what = what; this.emit(); }
  }
  // The seat a chat belongs to.
  at(chatId) { for (const p of this.store.get('projects', [])) if (p.table) { const t = p.tasks.find(x => x.chatId === chatId); if (t) return { ...t, project: p.id }; } return null; }

  // ---- what the agents see of each other ----
  // Of a browser that stays signed in somewhere, the others only learn that it is private: no address, no title, no words, no picture.
  // The Canvas browser of an Apollo agent is such a one. What counts is the browser it used last.
  desk(who) { const d = this.desks.get(who), c = this.core.canvasWeb?.hands.get(who); return c?.url && (!d?.url || c.used > d.used) ? c : d; }
  peek(who) { const d = this.desk(who); if (!d?.url) return null; return d.private ? { private: true } : { open: d.open, title: d.title, site: hostOf(d.url), url: d.url, text: d.text }; }
  look(chatId, name = '') {
    const me = this.at(chatId); if (!me) throw new Error('This works only at the Round Table.'); const p = this.team.project(me.project), seats = p.tasks.filter(t => t.id !== me.id);
    const seen = t => { const b = this.peek(t.agent); return !b ? 'nothing open' : b.private ? 'a private page' : `${b.title} (${b.site})`; };
    if (!name) return { note: `${seats.length} others at the table`, table: seats.map(t => ({ agent: t.agent, name: t.agentName, task: t.title, status: t.status === 'todo' ? 'comes later' : t.status === 'done' ? 'done' : t.status === 'waiting' ? 'waits for the owner' : 'at work', now: this.steps.get(t.id)?.what || '', browser: seen(t) })) };
    const w = name.trim().toLowerCase(), t = seats.find(x => [x.agent, x.agentName.toLowerCase()].includes(w)); if (!t) throw new Error(`Nobody called "${clip(name, 60)}" sits here. At the table: ${seats.map(x => x.agent).join(', ')}.`);
    const b = this.peek(t.agent), no = this.closed(me.agent, t.areas); if (t.result && !no.length && t.areas?.length) this.team.change(p.id, x => { const y = x.tasks.find(z => z.id === me.id); y.seen = [...new Set([...y.seen || [], ...t.areas])]; }); /* what it learns this way counts for its own result too */ this.move(p.id, 'look', me.agent, t.agent, b?.private ? 'Saw only that the page is private' : b ? `Looked at ${b.site}` : 'Looked over');
    return { note: `Looked at ${t.agentName}`, name: t.agentName, task: t.title, status: t.status, browser: !b ? 'Nothing is open.' : b.private ? 'A private page. Only the owner and this agent can see it.' : { title: b.title, url: b.url, text: clip(b.text, 6000) }, ...(t.result ? { result: no.length ? 'The owner\'s settings keep this result from you.' : clip(t.result, 2000) } : {}) };
  }

  // ---- what the window shows ----
  who() { return [...new Set([...this.desks.map.keys(), ...(this.core.canvasWeb?.hands.keys() || [])])]; }
  shots() { return Object.fromEntries(this.who().map(w => [w, this.desk(w)?.shot]).filter(([, x]) => x)); }
  view() {
    const jobs = this.jobs(), row = p => ({ id: p.id, title: p.title, status: p.status, note: p.note, queued: !!p.queued, created: p.created, updated: p.updated, used: p.used || 0, limit: p.limit, seats: p.tasks.length }), now = jobs.find(p => p.active) || jobs[0];
    const desk = who => { const d = this.desk(who); return d?.url || d?.loading ? { open: d.open, loading: d.loading, url: d.url, site: hostOf(d.url), title: d.title, private: d.private } : null; };
    return { limits: LIMITS, extra: EXTRA, ...this.settings(), now: now?.id || '', jobs: jobs.slice(0, 20).map(row), desks: Object.fromEntries(this.who().map(who => [who, desk(who)])), steps: Object.fromEntries([...this.steps].map(([id, s]) => [id, s.what])), slow: Object.fromEntries(this.slow) };
  }
}
module.exports = { RoundTable, LIMITS, EXTRA, AT_ONCE, MOST_SEATS, OWN };
