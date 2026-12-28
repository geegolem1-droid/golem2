'use strict';
// Threads in the Group Chat: what an agent thought and did for one message, step by step, while it happens and afterwards.
// Everything here is written down by the code when it really happens. The thinking is the text the AI service itself gives for reading;
// where a service gives none, the thread says so and shows the steps alone. A private chat never gets a thread.
// A thread is one encrypted file (gt-<message>), and each chat has a short list of its threads (gi-<chat>), so the chat itself stays light.
const { nowIso, newId, clip } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs');
const DATA = 'gt-', LIST = 'gi-', SET = 'group-threads', MOST = 240, THOUGHT = 16000, RAW = 4000, SAID = 20000, FULL = 600000, SAVE = 3000, TRAIL = 12;
const clean = (t, n) => clip(scrub(t).trim(), n), json = v => { try { return typeof v === 'string' ? v : JSON.stringify(v, null, 1); } catch { return ''; } };
// Tools that are a message to another agent. They are shown as one, with the answer under it.
const TALK = { ask_hermes: a => ['hermes', a?.prompt], ask_lead: (a, lead) => [lead(a?.team), a?.question], loop_in_agent: a => [String(a?.agent || ''), a?.task] };

// What came back, in a few words, when the tool itself has none: how many things it found.
const short = t => { try { const list = Object.values(JSON.parse(t.replace(/<\/?outside_content[^>]*>/g, ''))).find(Array.isArray); return !list ? '' : list.length ? `${list.length} ${list.length === 1 ? 'thing' : 'things'} came back` : 'Nothing found'; } catch { return ''; } };

class Threads {
  constructor({ group, store, chats, team, now = () => Date.now() }) {
    Object.assign(this, { group, store, chats, team, now }); this.listeners = new Set(); this.open = new Map(); this.runs = new Map(); this.aims = new Map(); this.of = new Map(); this.dirty = new Map(); this.timer = null; this.heal();
  }
  settings() { return { deeper: this.store.get(SET, {}).deeper !== false }; }
  save({ deeper }) { this.store.set(SET, { deeper: !!deeper }); return this.settings(); }

  // ---- keeping ----
  list(room) { const saved = this.store.get(LIST + room, {}); for (const th of this.open.values()) if (th.room === room) saved[th.id] = this.brief(th); return saved; }
  load(id) { const th = this.open.get(id) || this.store.get(DATA + id); if (!th) throw new Error('This message has no thread.'); return th; }
  keep(th) { th.kept = this.now(); this.store.set(DATA + th.id, th); this.store.update(LIST + th.room, {}, all => { all[th.id] = this.brief(th); }); }
  // Golem was closed while somebody worked: what was saved until then stays, and the thread says why it ends.
  heal() {
    for (const r of this.group.rooms()) { if (r.state !== 'open') continue; const all = this.store.get(LIST + r.id, {}); for (const x of Object.values(all)) if (x.state === 'working') { const th = this.store.get(DATA + x.id); if (!th) continue; this.settle(th, 'stopped'); th.steps.push(this.row('note', { text: 'Golem was closed here, so the work stopped.' })); this.keep(th); } }
  }
  // The chat was deleted, and its threads with it.
  drop(room) { for (const id of Object.keys(this.list(room))) { this.open.delete(id); this.dirty.delete(id); this.store.delete(DATA + id); } for (const [c, a] of this.of) if (a.room === room) this.of.delete(c); this.store.delete(LIST + room); }
  brief(th) {
    const steps = th.steps.filter(s => ['think', 'tool'].includes(s.kind)).length, now = th.state === 'working' ? this.doing(th) : '', readable = th.steps.some(s => s.kind === 'think' && s.text);
    return { id: th.id, room: th.room, who: th.who, title: th.title, state: th.state, steps, now, t: th.t, ms: this.spent(th), ...(readable ? { readable } : {}), ...(th.talks ? { talks: th.talks } : {}), ...(th.task ? { task: th.task } : {}), ...(th.project ? { project: th.project } : {}) };
  }
  // Only the time somebody really worked, not what lies between two answers.
  spent(th) { return (th.ms || 0) + (th.state === 'working' ? this.now() - th.since : 0); }
  doing(th) { const s = th.steps.at(-1); if (!s) return 'Starting'; const live = [...th.steps].reverse().find(x => x.kind === 'tool' && ['running', 'waiting'].includes(x.status)); if (live) return live.status === 'waiting' ? 'Needs your OK' : live.title; return s.kind === 'think' && s.writing ? 'Writing' : 'Thinking'; }

  // ---- telling the window, a few times a second at most ----
  touch(th, ...steps) {
    const set = this.dirty.get(th.id) || new Set(); for (const s of steps) if (s) set.add(s.id); this.dirty.set(th.id, set);
    if (!this.timer) { this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 120); this.timer.unref?.(); }
  }
  flush() {
    const out = []; for (const [id, ids] of this.dirty) { const th = this.open.get(id) || this.store.get(DATA + id); if (!th) continue; for (const run of this.runs.values()) if (run.th === th) this.write(run); if (this.open.has(id) && this.now() - (th.kept || 0) > SAVE) this.keep(th); out.push({ ...this.brief(th), changed: th.steps.filter(s => ids.has(s.id)).map(this.show) }); } this.dirty.clear();
    if (out.length) for (const fn of this.listeners) fn(out);
  }
  show({ raw, ...s }) { return raw ? { ...s, raw: true } : s; }
  view(id) { const th = this.load(id); for (const run of this.runs.values()) if (run.th === th) this.write(run); return { ...this.brief(th), chat: this.chats.store.has('chat-' + th.chatId) ? th.chatId : '', table: !!(th.project && this.team.settings(th.project).table), steps: th.steps.map(this.show), write: this.may(th), stop: this.halts(th), why: th.steps.some(s => s.kind === 'think' && s.text) ? '' : this.why(th) }; }
  // Why there is no thinking to read. The steps are there in any case.
  why(th) {
    if (th.who === 'hermes') return 'Hermes keeps its thinking to itself. You see what it says it is doing.'; if (!th.steps.some(s => s.kind === 'think' && !s.live)) return '';
    if (this.chats.ai.offline || th.ai === 'ollama') return 'This model on your PC answers without thinking first, so there is none to read. The steps are what really happened.'; if (th.ai === 'openai') return 'OpenAI does not hand out what its models think. The steps are what really happened.';
    if (th.ai === 'gemini' && !this.settings().deeper) return 'This model hardly thinks before it answers. "Think longer" in the menu above changes that. The steps are what really happened.'; return 'The AI gave no thinking to read this time. The steps are what really happened.';
  }
  raw(id, step) { return this.load(id).steps.find(s => s.id === step)?.raw || {}; }

  // ---- the steps ----
  row(kind, more) { return { id: newId('y'), kind, t: nowIso(), ...more }; }
  add(th, kind, more) {
    if (th.steps.length >= MOST && !['answer', 'you', 'note'].includes(kind)) { const had = th.steps.find(s => s.more); if (had) return had; const s = this.row('note', { more: true, text: 'This thread is very long, so the steps after this one are not kept.' }); th.steps.push(s); this.touch(th, s); return s; }
    const s = this.row(kind, more); th.steps.push(s); this.touch(th, s); return s;
  }
  // The thinking so far, cleaned of keys and codes. Done when it is shown or saved, not for every word.
  write(run) { const s = run.think; if (s && run.text !== undefined) { s.text = clean(run.text, run.th.size > FULL ? 2000 : THOUGHT); run.text = undefined; } }
  settle(th, state) {
    for (const s of th.steps) { if (s.kind === 'think' && s.live) { delete s.live; delete s.writing; } if (s.kind === 'tool' && ['running', 'waiting'].includes(s.status)) { s.status = 'stopped'; delete s.approvalId; } if (s.kind === 'you' && s.wait) { delete s.wait; s.missed = true; } }
    if (th.since) th.ms = (th.ms || 0) + Math.max(0, (th.state === 'working' && this.open.has(th.id) ? this.now() : th.kept || th.since) - th.since); th.state = state; delete th.since;
  }

  // ---- which message the work belongs to ----
  // key: 'chat|<id>' for an answer to the owner, 'task|<project>|<agent>', 'lead|<project>' or 'ask|<lead>'.
  aim(key, room, m, more = {}) {
    if (!m) return; const who = more.who || m.to, a = this.team.list().find(x => x.id === who), names = [a?.name, a?.was, who === 'golem' && 'Golem'].filter(Boolean); let title = m.text.split('\n')[0]; for (const n of names) if (title.toLowerCase().startsWith('@' + n.toLowerCase())) title = title.slice(n.length + 1).replace(/^[\s:,]+/, '');
    this.aims.set(key, { room: room.id || room, id: m.id, who, title: clip(title || m.text, 90), ...more });
  }
  aimOf(chat, question) {
    if (question.thread) { const th = this.load(question.thread); return { room: th.room, id: th.id, again: true }; }
    if (chat.asked) { const a = this.aims.get('ask|' + chat.agent); this.aims.delete('ask|' + chat.agent); return a; }
    if (chat.talk || chat.room) { const a = this.aims.get('chat|' + chat.id); this.aims.delete('chat|' + chat.id); return a; }
    if (!chat.project) return null; const same = this.of.get(chat.id); if (same) return { ...same, again: true, retry: true };
    const key = `task|${chat.project}|${chat.agent}`, a = this.aims.get(key); if (a && !chat.title.startsWith('Summary: ')) { this.aims.delete(key); return a; }
    return this.leading(chat.project, 'Putting the results together');
  }
  // The thread of a project's lead: how it split the work up, and how it put the results together.
  leading(project, phase) { let a = this.aims.get('lead|' + project); if (!a) { const r = this.group.ofProject(project), m = r && [...this.group.slice(r.id, 0, 1e9)].reverse().find(x => x.kind === 'start' && [x.to, x.from].includes(this.team.lead(project))); if (!m) return null; this.aim('lead|' + project, r, m, { project, who: this.team.lead(project) }); a = this.aims.get('lead|' + project); } return { ...a, phase, again: true }; }
  begin(aim, chatId = '') {
    let th = this.open.get(aim.id) || this.store.get(DATA + aim.id); const old = !!th?.steps.length;
    if (!th) th = { id: aim.id, room: aim.room, who: aim.who, title: aim.title, ...(aim.task ? { task: aim.task } : {}), ...(aim.project ? { project: aim.project } : {}), t: nowIso(), steps: [] };
    th.state = 'working'; th.since = this.now(); if (chatId) { th.chatId = chatId; this.of.set(chatId, { room: th.room, id: th.id }); } this.open.set(th.id, th); if (aim.phase || (aim.retry && old)) this.add(th, 'phase', { text: aim.phase || 'Trying once more' }); this.keep(th); this.touch(th); return th;
  }
  end(th, state) { this.settle(th, state); this.keep(th); this.touch(th, ...th.steps); this.flush(); this.open.delete(th.id); }

  // ---- while an agent answers, called by ai/chats.cjs ----
  // Null when this answer gets no thread. Whatever goes wrong here never stops the work itself.
  watch(chat, question) {
    if (chat.private && !chat.asked) return null; const aim = this.aimOf(chat, question); if (!aim) return null; const th = this.begin(aim, chat.id), run = { th, rows: new Map(), think: null, base: th.steps.length }; this.runs.set(chat.id, run);
    const safe = fn => (...a) => { try { return fn(...a); } catch { return undefined; } };
    return { ask: safe(() => this.ask(run)), done: safe(r => this.asked(run, r)), failed: safe(() => this.asked(run, null)), raw: safe((id, input, output) => this.rawOf(run, id, input, output)), notes: () => safe(() => this.notes(run))() || [], more: () => th.steps.some(s => s.wait) };
  }
  // One request to the AI. What comes back goes along with the request, see ai/providers.cjs.
  ask(run) { run.think = this.add(run.th, 'think', { live: true }); run.from = this.now(); run.text = undefined; const own = run.think; return { deeper: this.settings().deeper, onThought: t => { if (run.think === own) { run.text = t; this.touch(run.th, own); } } }; }
  asked(run, r) {
    const s = run.think; if (!s) return; if (r?.thought) run.text = r.thought; this.write(run); run.think = null; delete s.live; delete s.writing; s.ms = this.now() - run.from; if (r) { s.by = clip(r.served || (r.model ?? this.model()), 80); run.th.ai = r.served ? 'copilot' : r.by?.split('|')[0] || this.chats.ai.config().provider; } if (!r) s.failed = true; run.th.size = (run.th.size || 0) + (s.text || '').length; this.touch(run.th, s);
    if (r?.toolCalls?.length && r.text?.trim()) { this.add(run.th, 'say', { text: clean(r.text, SAID) }); (run.said ||= []).push(r.text.trim()); }
  }
  model() { const c = this.chats.ai.config(); return c.model || c.provider; }
  // What a tool got and gave, kept folded in the thread.
  rawOf(run, id, input, output) {
    const s = run.rows.get(id); if (!s) return; if (run.th.size > FULL) return; s.raw ||= {}; if (input !== undefined) { try { s.about = clean(this.chats.actions.get(s.action).summary?.(input) || '', 160); } catch { /* the folded part has all of it */ } s.raw.in = clean(json(input), RAW); if (s.raw.in === '{}') s.raw.in = ''; const talk = TALK[s.action]?.(input, d => d === 'productivity' ? 'orchestrator' : 'titan'); if (talk?.[1]) { const [to, text] = talk; s.to = this.team.list().find(a => [a.id, a.name.toLowerCase()].includes(to.toLowerCase().replace(/^@/, '')))?.id || to; s.said = clean(text, 1200); } }
    if (output !== undefined) { if (!s.detail && s.status === 'done') s.short = short(output); s.raw.out = clean(output.replace(/<\/?outside_content[^>]*>/g, ''), RAW); if (s.to && s.status === 'done') { const back = /"(?:answer|question)":"((?:[^"\\]|\\.)*)"/.exec(output)?.[1]; if (back) try { s.back = clean(JSON.parse(`"${back}"`), 1200); } catch { /* it stays in the folded part */ } } run.th.size = (run.th.size || 0) + s.raw.out.length; } this.touch(run.th, s);
  }
  // The rows of the answer so far, as the chat shows them.
  sync(run, reply) {
    const { th } = run; if (reply.used?.length && (!run.read || run.read.used.length !== reply.used.length)) { const used = reply.used.map(u => ({ kind: u.kind, title: clean(u.title, 200) })).slice(0, 40); if (run.read) { run.read.used = used; this.touch(th, run.read); } else { run.read = this.add(th, 'read', { used }); const i = th.steps.indexOf(run.read), first = th.steps.findIndex((s, n) => n >= run.base && s.kind === 'think'); if (first >= 0 && first < i) { th.steps.splice(i, 1); th.steps.splice(first, 0, run.read); } } }
    for (const r of reply.steps || []) {
      let s = run.rows.get(r.id); if (!s) { s = this.add(th, 'tool', { action: r.action, title: clip(r.title, 120), status: r.status }); run.rows.set(r.id, s); } const before = JSON.stringify([s.status, s.detail, s.approvalId, s.creation, s.made, s.checks, s.warning]), detail = clean(r.detail || '', 300);
      // The steps on the way of something that takes long, such as Hermes at work.
      if (detail && s.detail && detail !== s.detail && s.status === 'running') s.trail = [...(s.trail || []), s.detail].slice(-TRAIL);
      Object.assign(s, { status: r.status, detail, title: clip(r.title, 120) }); if (r.approvalId) s.approvalId = r.approvalId; else delete s.approvalId; for (const k of ['sources', 'warning', 'creation', 'made', 'checks', 'open', 'undo']) if (r[k] !== undefined) s[k] = r[k]; if (!['running', 'waiting'].includes(r.status) && !s.ms) s.ms = Math.max(0, this.now() - Date.parse(s.t)); if (before !== JSON.stringify([s.status, s.detail, s.approvalId, s.creation, s.made, s.checks, s.warning])) this.touch(th, s);
    }
    if (run.think && !run.think.writing && reply.text && reply.text.length > (run.wrote || 0)) { run.think.writing = true; this.touch(th, run.think); } if (!run.think) run.wrote = (reply.text || '').length;
  }
  heard(e) {
    const run = this.runs.get(e.chatId); if (!run) return; if (e.type === 'delta') { this.sync(run, e.message); return; }
    if (e.type === 'done') {
      const m = e.message, { th } = run; this.sync(run, m); if (run.think) this.asked(run, null); run.over = true;
      let { text } = m; for (const t of run.said || []) if (text.startsWith(t)) text = text.slice(t.length).trim(); // what it said on the way is in the thread already
      if (text || m.text) this.add(th, 'answer', { text: clean(text || m.text, SAID), ...(m.creations?.length || m.made?.length ? { made: [...(m.creations || []), ...(m.made || [])] } : {}), ...(m.outside ? { outside: true } : {}) }); if (m.note) this.add(th, 'note', { text: clean(m.note, 400) }); if (m.error || m.stopped) this.add(th, 'note', { bad: !!m.error, text: m.error ? clean(m.error, 600) : 'It was stopped here.' }); run.state = m.error ? 'failed' : m.stopped ? 'stopped' : 'done';
    }
    if (e.type === 'end') {
      this.runs.delete(e.chatId); const { th } = run, late = run.state === 'done' ? th.steps.filter(s => s.wait) : []; this.end(th, run.state || 'stopped'); if (th.project && this.team.settings(th.project).table && !this.team.table?.steps.has(th.task)) this.team.table?.desks.close(th.who);
      // Written in the last moment, when nothing was asked any more. It becomes a question of its own.
      if (late.length && this.may(th) === 'ask') setTimeout(() => { try { this.send(th, late.map(s => s.text).join('\n\n'), late); } catch { /* the thread already says that it was not read */ } }, 0).unref?.();
    }
  }
  // The lead splits the goal of a project up. That is a single request without a chat. run: asks, with what this gives it.
  async plan(project, run) {
    let w = null; try { const aim = this.leading(project, 'Splitting the goal into tasks'); if (aim) { const th = this.begin(aim); w = { th, rows: new Map() }; this.runs.set('plan|' + project, w); } } catch { w = null; } if (!w) return run({});
    const over = (state, r) => { try { this.asked(w, r); if (w.after) this.add(w.th, 'say', { text: clean(w.after, SAID) }); this.runs.delete('plan|' + project); this.end(w.th, state); } catch { /* the plan matters more */ } };
    try { const r = await run(this.ask(w)), list = (Array.isArray(r?.tasks) ? r.tasks : []).filter(t => t?.title).slice(0, 8).map((t, i) => `${i + 1}. ${t.title}, for ${this.team.list().find(a => a.id === t.agent)?.name || 'Researcher'}`); if (list.length) { w.after = list.join('\n'); } over('done', { model: '' }); return r; } catch (e) { over(e.name === 'AbortError' ? 'stopped' : 'failed', null); throw e; }
  }

  // ---- the owner writes in a thread ----
  // While the agent works it reads this before its next step. Afterwards it answers here, and nothing of the project changes by itself.
  // Gives 'now', 'ask' or why it is not possible.
  may(th) {
    const r = this.group.rooms().find(x => x.id === th.room); if (!r) return 'This chat is gone.'; if (r.kind === 'side') return 'This one is only for reading.'; if (r.state !== 'open') return 'This chat is saved, so its threads are only for reading.';
    const a = th.who === 'golem' ? { id: 'golem' } : this.team.list().find(x => x.id === th.who); if (!a || a.runs === 'scripts') return 'This agent takes no messages here.'; if (this.team.off(a.id)) return `${a.name} is switched off in its locker.`; if (this.runs.has(th.chatId) && this.runs.get(th.chatId).th.id === th.id) return a.id === 'hermes' ? 'Hermes takes your message when it is done.' : 'now';
    if ((th.task || !th.project) && !(th.chatId && this.store.has('chat-' + th.chatId))) return 'What this agent worked with is gone.'; if (th.state === 'working') return 'Wait until the plan is there.'; if (th.project && th.task && this.team.settings(th.project).table && this.team.project(th.project).tasks.some(t => t.agent === th.who && ['working', 'waiting'].includes(t.status))) return `${a.name} is busy with another part of this job.`; return 'ask';
  }
  // An answer can be stopped from its thread. The part of a project stops with the project, from the chat.
  halts(th) { return th.state === 'working' && this.runs.has(th.chatId) && (th.task ? this.team.settings(th.project).tasks?.find(t => t.id === th.task)?.status === 'done' : !(this.chats.store.get('chat-' + th.chatId)?.title || '').startsWith('Summary: ')) && this.group.rooms().find(r => r.id === th.room)?.kind !== 'side'; }
  halt(id) { const th = this.load(id); if (this.halts(th)) this.chats.stop(th.chatId); }
  say(id, text) {
    const th = this.load(id), may = this.may(th), t = String(text).trim(); if (!t) throw new Error('Write a message first.'); if (!['now', 'ask'].includes(may)) throw new Error(may);
    if (may === 'now') { this.add(th, 'you', { text: clean(t, SAID), wait: true }); th.talks = (th.talks || 0) + 1; this.keep(th); return { now: true }; } this.send(th, t); return { now: false };
  }
  send(th, text, had = null) {
    if (th.who !== 'hermes') this.team.ready(this.team.leads(th.who) ? th.who : ''); const task = th.task && th.project, chatId = task ? th.chatId : th.project ? this.team.talk(th.project) : th.chatId, chat = this.chats.clean(chatId);
    if (this.chats.live.has(chatId)) throw new Error('This agent is still answering in the chat. Wait until it is done, or stop it.'); const last = this.store.get(DATA + th.id) || th; if (had) { for (const s of last.steps) if (had.some(x => x.id === s.id)) delete s.missed; } else { last.steps.push(this.row('you', { text: clean(text, SAID) })); last.talks = (last.talks || 0) + 1; } this.keep(last); this.touch(last, ...last.steps.slice(-4));
    this.chats.send({ chatId, text, ...(task ? {} : { to: th.who, only: true }), thread: th.id, outside: chat.messages.some(m => m.outside) }).done.catch(() => {});
  }
  // For the next request of an answer that is under way: what the owner wrote in the meantime.
  notes(run) { const out = []; for (const s of run.th.steps) if (s.wait) { delete s.wait; s.read = true; out.push(s.text); this.touch(run.th, s); } return out; }
  // What the owner and an agent said to each other in threads, for High John's memory. Never the thinking or what tools gave.
  words(room) { return Object.values(this.store.get(LIST + room, {})).filter(x => x.talks).map(x => x.id); }
  talk(id) { const th = this.store.get(DATA + id); if (!th) return []; const from = th.steps.findIndex(s => s.kind === 'you'); return from < 0 ? [] : th.steps.slice(from).filter(s => ['you', 'answer'].includes(s.kind)).map(s => ({ from: s.kind === 'you' ? 'you' : th.who, text: s.text, t: s.t })); }
}
module.exports = { Threads, MOST, THOUGHT, RAW };
