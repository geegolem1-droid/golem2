'use strict';
// High John's memory: every place where Golem keeps something, searched in one go. Nothing is copied for it and no AI is asked to look.
// Two ways in. For each question he gets at most a few short pieces that fit, and only ones in the owner's own words, so that they can never
// carry an order from somebody else. With the tool look_back he searches all of it; what others wrote is marked as theirs then.
// Away from this PC, in texts and calls, he has none of this until the owner switches it on. Then a small copy goes to the owner's helper.
const { clip } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs'), { Index, tokens, snippet, similarity } = require('./search.cjs'), { looksSecret } = require('../core/secrets.cjs');
const BOOK = 'john-memory', LONG = 1500, FEW = 4, SHORT = 420, AWAY = 150000, EACH = 700;
const STREAMS = {
  memory: ['Saved memories', 'What you saved or accepted'], review: ['Waiting for your review', 'What Golem noticed and you have not checked yet. He treats it as not sure'], chats: ['Chats', 'What you and every agent wrote. Private chats are never kept, so never here'], agents: ['Projects', 'What the teams worked out for you'],
  group: ['Group chats', 'What your agents said to each other, with Chronos and Gid Bot\'s shared memory'], docs: ['Knowledge', 'Notes, your class notes, documents, saved pages and reports'], lists: ['School, planner and lists', 'Assignments, tasks, training, colleges and the like'], calls: ['Calls', 'The words of your video calls and of calls with High John. Calls with an agent count as chats'], texts: ['Texts', 'What you texted with High John']
};
// What helps a tutor: school, and what was hard before. Everything else about the owner is none of its business.
const STUDY = /\b(school|class(es|room)?|course|teacher|grades?|homework|assignment|essay|math|algebra|geometry|calculus|equations?|fractions?|french|fran[cç]ais|spanish|language|science|biology|chemistry|physics|history|english|reading|writing|vocab\w*|grammar|test|quiz|exam|study|studying|learn\w*|tutor\w*|practice problems?)\b/i;
class Streams {
  constructor({ store, vault, audit, memory, chats, library, hub, groupchat, team, calls, texts, cloud, now = () => new Date() }) { Object.assign(this, { store, vault, audit, memory, chats, library, hub, groupchat, team, calls, texts, cloud, now }); this.index = new Index(); this.groups = new Map(); this.stale = null; this.signs = new Map(); this.rev = 0; this.made = null; this.listeners = new Set(); store.on('change', n => { this.stale?.add(n); }); }
  settings() { const b = this.store.get(BOOK, {}); return { private: false, away: false, cloud: false, ...b, on: { ...Object.fromEntries(Object.keys(STREAMS).map(k => [k, true])), ...b.on } }; }
  set(v) { const old = this.settings(), next = { ...old, ...v, on: { ...old.on, ...v.on } }; if (!next.away) next.cloud = false; this.store.set(BOOK, next); this.stale = null; this.made = null; for (const [k, t] of [['private', 'Private items'], ['away', 'Memory in texts and calls'], ['cloud', 'Supermemory in texts and calls']]) if (old[k] !== next[k]) this.audit.add({ actor: 'owner', action: 'High John\'s memory changed', target: t, detail: next[k] ? 'On' : 'Off' }); for (const k of Object.keys(STREAMS)) if (old.on[k] !== next.on[k]) this.audit.add({ actor: 'owner', action: 'High John\'s memory changed', target: STREAMS[k][0], detail: next.on[k] ? 'On' : 'Off' }); for (const fn of this.listeners) fn(); }
  // Keys, passwords and sign-in codes never become memory, whatever they look like: every value in the vault is taken out too.
  clean(text) { let t = String(text || ''); if (!this.secrets) { this.secrets = this.vault.list().map(x => this.vault.get(x.name)).filter(v => v && v.length >= 6); setTimeout(() => { this.secrets = null; }, 60000).unref?.(); } for (const v of this.secrets) if (t.includes(v)) t = t.split(v).join('[key]'); return scrub(t); }

  // ---- what there is ----
  // One entry: stream, title, own (the owner's own words), text (all of it), who, date, outside (others wrote some of it), study.
  names() { const m = new Map([['golem', 'High John']]); for (const a of this.team.list()) m.set(a.id, a.name); return id => m.get(id) || 'an agent'; }
  // The parts that can change by themselves. Each is read again only after it changed.
  parts() {
    const { on } = this.settings(), name = this.names(), out = new Map(), put = (key, watch, fn) => out.set(key, { watch, fn });
    if (on.memory) put('memory', 'memory', () => this.memory.usable().map(m => ({ stream: 'memory', title: 'Saved memory', own: m.text, date: m.updated })));
    if (on.review) put('review', 'memory', () => this.memory.list({ status: 'pending', kind: 'personal' }).map(m => ({ stream: 'review', title: 'Not checked by the owner yet', own: m.text, date: m.updated })));
    for (const c of this.chats.index()) { if (c.private || c.room || this.chats.closed(c) || !on[c.project ? 'agents' : 'chats']) continue; put('chat-' + c.id, 'chat-' + c.id, () => this.fromChat(c, name)); }
    if (on.group) for (const r of this.groupchat.rooms()) r.parts.forEach((n, i) => put(`gc-${r.id}-${i}`, `gc-${r.id}-${i}`, () => { const { people } = this.groupchat.book(); return this.store.get(`gc-${r.id}-${i}`, []).filter(m => m.text && m.kind !== 'approval').map(m => ({ stream: 'group', title: `Group chat "${r.title || 'New chat'}", ${people[m.from]?.name || m.from}`, text: clip(m.text, LONG * 2), date: m.t, outside: m.from !== 'owner' })); }));
    if (on.group) for (const r of this.groupchat.rooms()) for (const id of this.groupchat.threads.words(r.id)) put('gt-' + id, 'gt-' + id, () => { const { people } = this.groupchat.book(); return this.groupchat.threads.talk(id).map(m => ({ stream: 'group', title: `Thread in the group chat "${r.title || 'New chat'}", ${people[m.from]?.name || m.from}`, text: clip(m.text, LONG * 2), date: m.t, outside: m.from !== 'you' })); });
    if (on.docs) for (const d of this.library.list()) if (!d.private || this.settings().private) put('doc-' + d.id, 'doc-' + d.id, () => { if (d.type === 'classnote') return this.fromSchool(d); const own = d.type === 'note' && !d.source.outside && d.source.kind === 'owner', text = (this.store.get('doc-' + d.id, {}).text || '').slice(0, 60000); return [{ stream: 'docs', title: d.title, [own && text.length < 6000 ? 'own' : 'text']: text, date: d.updated, outside: !own, note: own, private: d.private }]; });
    if (on.lists) put('lists', /^(app|ext|hub|college|research|school|canvas)/, () => this.hub.items().filter(i => !['memory', 'chat', 'note', 'classnote', 'document', 'page', 'report'].includes(i.type) && !i.private).map(i => ({ stream: 'lists', title: i.title, text: i.text, date: i.date, outside: true, study: i.type === 'school' })));
    if (on.calls) for (const c of this.calls.list()) if (c.kind !== 'voice') put('call-' + c.id, 'call-' + c.id, () => this.pairs(this.store.get('call-' + c.id, []).map(m => ({ t: m.t, mine: m.who === 'owner', text: m.text })), { stream: 'calls', title: `${c.kind === 'live' ? 'Voice' : 'Video'} call with ${c.name}`, them: c.name, study: c.who === 'tutor' }));
    if (on.texts) put('texts', 'texts', () => this.pairs(this.texts().filter(m => !m.call).map(m => ({ t: m.t, mine: m.who === 'owner', text: m.text })), { stream: 'texts', title: 'Texts with High John', them: 'High John' }));
    return out;
  }
  // A thing the owner said, with what was answered.
  pairs(rows, { stream, title, them, study = false, chat = '' }) {
    const out = []; for (const m of rows) { const last = out.at(-1); if (m.mine) out.push({ stream, title, own: m.text, text: 'You: ' + m.text, date: m.t, study, chat }); else if (last && last.answers !== 2) { last.answers = (last.answers || 0) + 1; last.text += `\n${m.name || them}: ${clip(m.text, LONG)}`; last.outside = true; } else out.push({ stream, title, text: `${m.name || them}: ${clip(m.text, LONG)}`, date: m.t, study, chat, outside: true, answers: 1 }); } return out;
  }
  // A note for school: what the owner typed is theirs, what was read out of a picture may be anybody's.
  fromSchool(d) {
    const b = this.store.get('doc-' + d.id, {}), typed = b.typed ?? b.text ?? '', title = [d.course, d.title].filter(Boolean).join(': '), base = { stream: 'docs', title, date: d.day, study: true, note: true, private: d.private };
    return [{ ...base, [typed.length < 6000 ? 'own' : 'text']: typed.slice(0, 60000) }, ...(b.pics || []).filter(p => p.text).map(p => ({ ...base, title: title + ', from a picture', text: p.text, outside: true }))];
  }
  fromChat(c, name) {
    const full = this.store.get('chat-' + c.id); if (!full) return []; const who = name(c.agent || 'golem');
    // In a project the tasks and their results are the agents' own talk. Only its conversation with the owner has the owner's words.
    if (c.project && !c.talk) return full.messages.filter(m => m.role === 'assistant' && m.text).map(m => ({ stream: 'agents', title: `${who} in the project "${c.title}"`, text: clip(m.text, LONG * 2), date: m.t, outside: true }));
    return this.pairs(full.messages.filter(m => m.text).map(m => ({ t: m.t, mine: m.role === 'user', text: m.text, name: m.agent && name(m.agent) })), { stream: c.project ? 'agents' : 'chats', title: `Chat with ${who}: ${c.title}`, them: who, study: c.agent === 'coach', chat: c.id });
  }
  build() {
    const parts = this.parts(), all = !this.stale, changed = this.stale || new Set(); this.stale = new Set();
    for (const [key, ids] of this.groups) if (all || !parts.has(key)) { for (const id of ids) this.index.remove(id); this.groups.delete(key); this.signs.delete(key); this.rev++; }
    for (const [key, p] of parts) {
      if (this.groups.has(key) && ![...changed].some(n => p.watch instanceof RegExp ? p.watch.test(n) : n === p.watch)) continue; for (const id of this.groups.get(key) || []) this.index.remove(id); const ids = []; let rows = []; try { rows = p.fn(); } catch { /* one broken part must not take the rest away */ }
      rows.forEach((r, i) => { const text = r.text || r.own || ''; if (!text.trim()) return; const id = `${key}#${i}`; ids.push(id); this.index.add(id, { title: r.stream === 'docs' || r.stream === 'lists' ? r.title : '', text, data: { ...r, text } }); }); this.groups.set(key, ids); const sign = rows.map(r => `${r.date}:${(r.text || r.own || '').length}`).join(); if (this.signs.get(key) !== sign) { this.signs.set(key, sign); this.rev++; }
    }
    return this.index;
  }
  count() { const n = Object.fromEntries(Object.keys(STREAMS).map(k => [k, 0])); for (const d of this.build().docs.values()) n[d.data.stream]++; return n; }

  // ---- looking ----
  // Most of the words have to fit, not only one that is everywhere.
  hits(query, { limit = 12, filter = () => true } = {}) {
    const q = [...new Set(tokens(query))]; if (!q.length) return []; const need = q.length > 2 ? 2 : 1, ix = this.build(), rows = ix.search(query, { limit: 80, filter }), out = [];
    for (const r of rows) { const tf = ix.docs.get(r.id).tf; if (q.filter(w => tf.has(w)).length < need) continue; if (out.some(o => similarity(o.data.text.slice(0, 600), r.data.text.slice(0, 600)) > 0.8)) continue; out.push(r); if (out.length >= limit) break; } return out;
  }
  // For one question in a chat with High John: a few short pieces in the owner's own words. known: what he has already.
  few(query, { chatId = '', known = [] } = {}) {
    const rows = this.hits(query, { limit: FEW + known.length, filter: d => !!d.own && d.own.length <= LONG && !d.private && d.stream !== 'memory' && (!chatId || d.chat !== chatId) }), best = rows[0]?.score || 0;
    return rows.filter(r => r.score > 1.6 && r.score >= best * 0.4 && !looksSecret(r.data.own) && !known.some(k => similarity(k, r.data.own) > 0.6) && similarity(query, r.data.own) < 0.9).slice(0, FEW).map(r => ({ stream: r.data.stream, title: r.data.title, date: String(r.data.date || '').slice(0, 10), text: this.clean(snippet(r.data.own, query, SHORT)) }));
  }
  // Everything, for the tool. Supermemory adds what it worked out and what other apps of the owner put there, such as Athena.
  async look(query, { signal, where = '', limit = 10, cloud = true } = {}) {
    const rows = this.hits(query, { limit, filter: d => !where || d.stream === where }).filter(r => !looksSecret(r.data.text.slice(0, 4000)) || r.data.stream !== 'chats').map(r => ({ from: STREAMS[r.data.stream][0], what: clip(r.data.title, 140), date: String(r.data.date || '').slice(0, 10), text: this.clean(snippet(r.data.text, query, 700)), ...(r.data.stream === 'review' ? { sure: 'no' } : {}) }));
    rows.cloud = this.cloud?.on ? !cloud ? 'connected, but not switched on for texts. The owner does that in Knowledge, High John\'s memory, Ask Supermemory there too' : where ? 'connected, but not asked, because only one kind was searched' : 'searched too' : 'not connected';
    if (!where && cloud && this.cloud?.on) { const far = await this.cloud.recall(query, { signal, known: rows.map(r => r.text), limit: 6 }); if (far.bad) rows.cloud = 'connected, but it could not look just now: ' + far.bad; for (const f of far.facts) rows.push({ from: 'Supermemory', what: 'Worked out over time', date: '', text: this.clean(f.text), sure: 'no' }); for (const p of far.passages) if (!rows.some(r => similarity(r.text, p.text) > 0.7)) rows.push({ from: 'Supermemory', what: p.title, date: '', text: this.clean(clip(p.text, 700)) }); }
    return rows;
  }

  // What High John is told about his own memory in Golem, with every question. Without it he only had the tool, and said "no" when he was
  // asked whether he has a memory or Supermemory. bad: why Supermemory did not answer this time. secret: a private chat.
  // call: the quick call from Home, where nothing is looked up before he asks for it.
  aboutMe({ bad = '', secret = false, call = false } = {}) {
    const cloud = secret ? 'This is a private chat, so Supermemory is not asked here.' : !this.cloud?.on ? 'Supermemory is not connected. The owner connects it in Knowledge, Supermemory. Everything else works without it.' : bad || this.cloud.state().error ? `Supermemory is connected, but there is a problem with it now: ${clip(bad || this.cloud.state().error, 200)} Say so when they ask about it.` : 'The owner\'s Supermemory is connected too: ' + (call ? 'look_back searches it together with the rest.' : 'Golem asks it for you with every question, and look_back searches it as well.');
    return `You have a memory: what the owner saved, earlier chats with you and the other agents, notes, calls and texts. ${cloud} When they ask whether you remember, have a memory or can reach Supermemory, answer from these lines and never just say no. Before you say that you do not know something about them, use look_back.`;
  }
  // Whether Supermemory reaches texts and calls: on, off (connected here, but its switch for there is off), or none.
  farAway() { return !this.cloud?.on ? 'none' : this.settings().away && this.settings().cloud ? 'on' : 'off'; }

  // ---- away from this PC ----
  // The copy for texts and calls: short pieces, the newest first, and no more than fits. s: the tutor may use it too. o: others wrote some of it.
  copy() {
    if (!this.settings().away) return null; const ix = this.build(); if (this.made?.rev === this.rev) return this.made.out; const stay = new Set(this.chats.index().filter(c => this.chats.stays(c)).map(c => c.id)), all = [...ix.docs.values()].map(d => d.data).filter(d => !stay.has(d.chat)), rank = { memory: 0, docs: 3, review: 4 }, out = []; let size = 0;
    const rows = all.filter(d => d.stream !== 'lists' && d.stream !== 'group' && (d.own || d.stream === 'agents' || d.study || d.note)).sort((a, b) => (rank[a.stream] ?? 2) - (rank[b.stream] ?? 2) || String(b.date).localeCompare(String(a.date)));
    for (const d of rows) {
      const long = d.study ? d.text : d.own || d.text, whole = this.clean(long); if (looksSecret(long.slice(0, 4000)) || long.length > LONG * 8) continue;
      for (let i = 0; i < Math.min(whole.length, d.note ? EACH * 6 : EACH); i += EACH) { const t = whole.slice(i, i + EACH).trim(); if (!t) continue; size += t.length + 80; if (size > AWAY) { this.made = { rev: this.rev, out }; return out; } out.push({ k: clip(d.title, 90), d: String(d.date || '').slice(0, 10), t, ...(d.study || STUDY.test(t) ? { s: 1 } : {}), ...(d.outside ? { o: 1 } : {}), ...(d.stream === 'review' ? { q: 1 } : {}) }); }
    }
    this.made = { rev: this.rev, out }; return out;
  }
  // What the helper online gets. The key of Supermemory goes along only with its own switch.
  away() { const items = this.copy(); if (!items) return null; const { cloud } = this.settings(), key = cloud && this.cloud?.on ? this.vault.get('supermemory') : ''; return { items, ...(key ? { key, url: this.cloud.base } : {}) }; }
  describe() { const v = this.settings(), n = this.count(), copy = v.away ? this.copy() : null; return { streams: Object.entries(STREAMS).map(([id, [label, about]]) => ({ id, label, about, on: v.on[id], count: n[id] })), private: v.private, away: v.away, cloud: v.cloud, hidden: this.library.list().filter(d => d.private).length, supermemory: !!this.cloud?.on, copied: copy?.length || 0 }; }
}
module.exports = { Streams, STREAMS, STUDY };
