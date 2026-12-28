'use strict';
// Who is on the web right now, and on what: for the Round Table page of the owner, and for an agent that looks in on another one.
// It opens nothing itself. It listens to the browsers the agents have (desks.cjs, and canvas-desk.cjs for Canvas) and to the tools that read the
// web without a browser, and says so honestly: a page that was only read has no screen. When the owner presses an agent that is at work in a chat,
// its browser opens on the page it reads, and as long as they watch it reads there. Pictures and pages stay in memory, and no AI is asked.
const { clip } = require('../core/util.cjs'), { hostOf } = require('./desks.cjs');
const MOST = 5, STAY = 5000, IDLE = 3 * 60e3, TEXT = 6000, LOOKS = 6, NOT = new Set(['use_browser', 'look_at_table', 'look_at_browsers']);
const CALL = 'On a voice call with you';
const plain = u => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return ''; } }; // what stands behind the ? can belong to the owner alone

class Screens {
  constructor({ core, now = () => Date.now() }) {
    Object.assign(this, { core, now }); this.last = new Map(); this.reads = new Set(); this.jobs = new Map(); this.looks = []; this.work = new Map(); this.showing = null; this.listeners = new Set(); this.watching = false; this.closer = ''; this.count = 0;
    core.eyes = who => !this.watching ? 0 : this.closer === who ? 2 : 1; core.desks.listeners.add((who, what) => this.heard(who, what));
    core.chats.listeners.add(e => this.chat(e));
    core.research?.listeners.add(j => this.research(j)); core.classroom?.listeners.add(e => { if (e.type !== 'live') this.emit(); });
  }
  emit(what = 'state', who = '') { for (const fn of this.listeners) fn(what, who); }
  // ---- who is at work ----
  // An agent is active while its answer in a chat is on its way, whatever that is for, while it is on a voice call in Golem, and in a lesson.
  // Video calls run online: Golem hears of one up to a minute later and not with whom, so they do not count. `what` is the step it is at.
  chat(e) {
    if (e.type === 'sent') { this.work.set(e.chatId, { who: this.core.lockers?.answering(e.chatId) || 'golem', chat: e.chatId, what: 'Thinking', since: this.now(), secret: this.secret(e.chatId) }); this.emit(); }
    else if (e.type === 'end') { this.work.delete(e.chatId); for (const d of this.all()) if (d.open && d.chat === e.chatId) d.close(); this.emit(); }
    else if (e.type === 'delta') { const w = this.work.get(e.chatId); if (!w) return; const s = [...e.message.steps || []].reverse().find(x => ['running', 'waiting'].includes(x.status)), what = s ? s.status === 'waiting' ? 'Waits for your OK' : clip(s.title, 60) : e.message.text ? 'Writing' : 'Thinking'; if (w.what !== what) { w.what = what; this.emit(); } }
  }
  active(who) {
    const mine = [...this.work.values()].filter(w => w.who === who), on = this.call(who); if (on) { const w = mine.filter(x => on.chats.includes(x.chat)).at(-1); return { who, chat: w?.chat || '', what: on.doing || w?.what || CALL, since: on.since, secret: on.secret, place: { label: CALL, open: on.open } }; }
    const l = this.core.classroom?.live.get(who); return mine.at(-1) || (l ? { who, chat: '', what: l.kind === 'proof' ? 'Takes a test' : 'Learns', since: l.t, secret: false, place: { label: l.topic ? 'Classroom: ' + clip(l.topic, 80) : 'Classroom', open: 'classroom/' + who } } : null);
  }
  // The live call with High John, or a voice call with any agent. What High John asks the rest of Golem to do on his call runs in hidden chats.
  call(who) {
    const live = who === 'golem' && this.core.talk?.at, r = this.core.calls?.live?.row; if (live) return { chats: [...live.chats], doing: live.doing || '', since: live.t, secret: false, open: '' };
    return r?.who === who ? { chats: [r.chatId], doing: '', since: Date.parse(r.t), secret: this.secret(r.chatId), open: r.chatId ? 'chat/' + r.chatId : '' } : null;
  }

  // ---- opening the browser of somebody at work ----
  // In a chat agents read pages without a browser, because that is quicker and takes no memory. The owner opened this one to watch, so it goes
  // with them: when they look away it closes, and the agent reads on without it. A seat at the table and Canvas have a browser of their own.
  follows(who, chat) { return !!who && this.watching && !this.core.sentry.locked && this.closer === who && !!chat && this.core.desks.can && !this.core.table?.at(chat); }
  open(who) {
    const w = this.active(who); if (!w || !this.follows(who, w.chat) || this.of(who).some(d => d.open)) return; const page = this.work.get(w.chat).page;
    if (page) this.show(who, w.chat, page);
  }
  show(who, chat, url) { this.showing?.abort(); const ctl = this.showing = new AbortController(); this.go(who, chat, url, ctl.signal).catch(() => {}); }
  async go(who, chat, url, signal) { const d = this.use(this.core.desks.for(who), chat); d.follow = true; await d.go(url, { signal }); return d; }
  // read_page asks here first. Null: nobody watches, or the page is nothing for a browser, such as a file. Then it is read as always.
  async through(url, { agent, ref, signal } = {}) {
    if (!this.follows(agent, ref?.chatId)) return null; this.showing?.abort(); try { const d = await this.go(agent, ref.chatId, url, signal); return d.text ? { title: d.title, url: d.url, publisher: hostOf(d.url), published: '', text: d.text, links: d.links } : null; } catch (e) { if (signal?.aborted) throw e; return null; }
  }
  leave(who) { this.showing?.abort(); for (const d of this.of(who)) if (d.follow) { d.follow = false; d.close(); } }

  // ---- the browsers ----
  // A Canvas agent can have two of them: one for the rounds, one for what the owner asks in a chat.
  of(who) { const c = this.core.canvasWeb; return [this.core.desks.get(who), c?.desks.get(who), c?.hands.get(who)].filter(Boolean); }
  all() { const c = this.core.canvasWeb; return [...this.core.desks.map.values(), ...(c ? [...c.desks.values(), ...c.hands.values()] : [])]; }
  // Whoever opens a page says for which chat. What a private chat opens is for the owner's eyes only and is forgotten with the page.
  use(d, chatId = '') { if (d.chat !== chatId) d.forget(); d.chat = chatId; d.secret = this.secret(chatId); return d; }
  secret(chatId) { const { chats } = this.core; return !!chatId && (chats.secret.has(chatId) || !!chats.closed?.(chats.index().find(c => c.id === chatId))); } // closed: the owner's stocks, see src/main/invest
  note(d) { return { kind: d.site ? 'canvas' : 'browser', closed: !!d.private, title: d.title, url: d.url, text: d.text, since: d.began, chat: d.chat || '', secret: !!d.secret }; }
  heard(who, what) {
    if (what === 'shot') { this.emit('shot', who); return; }
    for (const d of this.of(who)) if (!d.open && d.url && d.began && d.noted !== d.began) { d.noted = d.began; if (d.secret) this.last.delete(who); else this.end(who, { ...this.note(d), shot: d.shot }); } this.emit();
  }
  end(who, rec) { const t = this.now(); this.last.set(who, { ...rec, text: clip(rec.text || '', TEXT), until: t }); setTimeout(() => this.emit(), STAY + 50).unref?.(); }
  // Only so many are open at once, because each one takes memory. The one that was used least lately closes. The rounds through Canvas have their own number.
  room(d) { if (d.open) return; const rounds = new Set(this.core.canvasWeb?.desks.values()), open = this.all().filter(x => x.open && x !== d && !rounds.has(x)); if (open.length >= MOST) open.filter(x => !x.loading).sort((a, b) => a.used - b.used)[0]?.close(); }
  // Once a minute: a browser in which nothing happened for a while closes. Its words and its last picture stay, so its agent can go on.
  sweep() { for (const d of this.all()) if (d.open && !d.loading && this.now() - d.used > IDLE) d.close(); }
  drop(kind) { for (const [who, r] of this.last) if (r.kind === kind) this.last.delete(who); this.emit(); }

  // ---- reading without a browser ----
  read(who, rec) { const r = { who, kind: 'reading', since: this.now(), until: 0, ...rec, secret: this.secret(rec.chat) }; this.reads.add(r); this.reached(r); this.emit(); return r; }
  reached(r) { const w = this.work.get(r.chat); if (w && r.kind === 'reading' && r.url) w.page = r.url; } // where its browser opens; forgotten with the answer, so a private chat leaves nothing
  done(r, text = '') { if (r.until) return; r.until = this.now(); r.text = text; if (!r.secret) this.end(r.who, r); setTimeout(() => { this.reads.delete(r); this.emit(); }, r.secret ? 0 : STAY).unref?.(); }
  // Called by the action code for every step. Gives back what to call at its end.
  watch(action, input, ctx) {
    if (action.scope !== 'web' || NOT.has(action.id) || !ctx.agent) return null; const url = typeof input?.url === 'string' ? input.url : '', r = this.read(ctx.agent, { title: url ? '' : action.title, about: url ? '' : action.summary?.(input) || '', url, chat: ctx.ref?.chatId || '' });
    return out => { const id = /^research\/(\w+)$/.exec(out?.open || '')?.[1]; if (id && this.core.research?.live.has(id)) { this.jobs.set(id, r); r.job = id; return; } if (out?.title) r.title = clip(String(out.title), 120); this.done(r, url && typeof out?.text === 'string' ? out.text : ''); };
  }
  research(j) { const r = this.jobs.get(j.id); if (!r) return; const s = j.sources.at(-1); if (s && s.url !== r.url && this.active(r.who)?.chat === r.chat && this.follows(r.who, r.chat)) this.show(r.who, r.chat, s.url); if (s) Object.assign(r, { title: s.title, url: s.url, about: j.question }), this.reached(r); if (j.status === 'working') { this.emit(); return; } this.jobs.delete(j.id); this.done(r); }
  // The page the owner has open in the Browser, which an agent beside it gets to read for one answer.
  beside(who, seen, chat, over) { const r = this.read(who, { kind: 'beside', title: seen.title, url: seen.url, chat }); const end = () => this.done(r); over.then(end, end); }

  // ---- what each one has in front of it ----
  // now: 'open' a browser is open, 'reading' without one, 'just' closed a moment ago, '' nothing. With chat: only what belongs to that chat.
  one(who, chat = '') {
    const fits = r => !chat || r.chat === chat, d = this.of(who).filter(x => x.open && (x.url || x.loading) && fits(x)).sort((a, b) => b.loading - a.loading || b.used - a.used)[0]; if (d) return { ...this.note(d), now: 'open', loading: d.loading, shot: d.shot };
    const r = [...this.reads].filter(x => x.who === who && fits(x)).at(-1); if (r) return { ...r, now: 'reading' }; const l = this.last.get(who); return l && fits(l) ? { ...l, now: this.now() - l.until < STAY && l.kind !== 'reading' && l.kind !== 'beside' ? 'just' : '' } : null;
  }
  // For which chat or job, in the owner's words. A chat that is gone has none.
  place(o) {
    if (o.kind === 'canvas' && !o.chat) return { label: 'Canvas check', open: 'canvas' }; if (!o.chat) return null; const { chats, team } = this.core, hidden = chats.secret.get(o.chat), c = hidden || chats.index().find(x => x.id === o.chat); if (!c) return null;
    if (hidden) return hidden.asked || hidden.kept ? { label: hidden.asked ? 'A question from High John' : 'A text or a call', open: '' } : { label: 'A private chat', open: 'chat/' + o.chat }; if (c.project) { const p = team.settings(c.project); return p.id ? { label: p.title, open: (p.table ? 'table/' : 'projects/') + p.id, project: true } : null; }
    return c.room ? { label: c.title, open: 'group/' + c.room } : { label: c.title, open: 'chat/' + o.chat };
  }
  who() { return ['golem', ...this.core.team.list().filter(a => a.runs !== 'scripts' && !a.outside).map(a => a.id)]; }
  // For the owner, who sees everything. The pictures go on their own, see shots().
  view() {
    const web = this.core.canvasWeb; return Object.fromEntries(this.who().map(who => {
      const o = this.one(who), off = !!this.core.lockers?.off(who), w = this.active(who), base = { ...(off ? { off } : {}), ...(w ? { active: { what: w.what, since: w.since, chat: w.chat, secret: w.secret, place: w.place || this.place(w), can: !this.core.table?.at(w.chat) } } : {}) }; if (!o) return [who, base]; const at = o.kind === 'canvas' && o.now === 'open' && !o.chat && web?.doing.get(who);
      return [who, { ...base, now: o.now, kind: o.kind, title: clip(o.title || '', 160), site: hostOf(o.url), since: o.since, until: o.until || 0, chat: o.chat, loading: !!o.loading, secret: !!o.secret, ...(o.about ? { about: clip(o.about, 160) } : {}), ...(at ? { doing: at.of > 1 ? `${at.text}, ${at.n} of ${at.of}` : at.text } : {}), place: this.place(o) }];
    }));
  }
  shots() { return Object.fromEntries(this.who().map(w => [w, this.one(w)?.shot]).filter(([, x]) => x)); }
  // Pictures are only made while the page is in front of the owner. Looking closer at one makes it larger, and opens its browser when it has none.
  eyes(on, who = '') { const was = this.closer; this.watching = on; this.closer = on ? who : ''; if (was !== this.closer) { if (was) this.leave(was); if (this.closer) this.open(this.closer); } if (on) for (const d of this.all()) if (d.open) d.snap(); return on ? this.shots() : {}; }

  // ---- what an agent sees of another one ----
  // Canvas is signed in as the owner, so its pages are only for those who could open them there themselves.
  canvas(viewer) { const a = this.core.actions.map.get('look_in_canvas'); return !!a && this.core.permissions.decide(a, { actor: 'chat', who: viewer }).verdict === 'allow'; }
  // null: nothing to see. `shut`: the most that may be said about it. Of a private chat not even that there is something.
  peek(viewer, who, chat = '') {
    const o = this.one(who, chat); if (!o || o.secret) return null; const now = { open: 'open', just: '' }[o.now] ?? o.now, base = { now, since: o.since, until: o.until || 0, kind: o.kind };
    if (o.kind === 'beside') return { ...base, shut: 'a page the owner has open' }; if (o.kind === 'canvas' ? !this.canvas(viewer) : o.closed) return { ...base, shut: o.kind === 'canvas' ? 'Canvas' : 'a private page' };
    return { ...base, title: o.title, site: hostOf(o.url), url: plain(o.url), text: clip(o.text || '', TEXT) };
  }
  looked(from, to) { this.looks = [...this.looks, { id: ++this.count, t: this.now(), from, to }].slice(-LOOKS); this.emit(); }
  look(viewer, name = '') {
    const { team } = this.core, ago = t => { const m = Math.round((this.now() - t) / 6e4); return m < 1 ? 'less than a minute' : m < 90 ? `${m} minutes` : `${Math.round(m / 60)} hours`; }, called = id => id === 'golem' ? 'High John' : team.named(id), all = this.who().filter(id => id !== viewer);
    const page = b => b.shut || [b.title, b.site && `(${b.site})`].filter(Boolean).join(' '), says = b => ({ open: 'browsing', reading: b.kind === 'beside' ? 'reading beside the owner' : 'reading without a browser' })[b.now] || 'idle';
    if (!name) {
      const rows = all.map(id => ({ id, b: this.peek(viewer, id) })), some = rows.filter(r => r.b), live = some.filter(r => r.b.now), at = all.filter(id => { const a = this.active(id); return a && !a.secret && !live.some(r => r.id === id); }), job = r => { const p = !r.b.shut && this.place(this.one(r.id)); return p?.project ? { job: p.label } : {}; };
      return { note: live.length ? `${live.length} on the web right now` : 'Nobody is on the web right now', now: live.map(r => ({ agent: r.id, name: called(r.id), does: says(r.b), page: page(r.b), for_the_last: ago(r.b.since), ...job(r) })), ...(at.length ? { at_work_elsewhere: at.map(called) } : {}), before: some.filter(r => !r.b.now).map(r => ({ agent: r.id, name: called(r.id), last: page(r.b), ago: ago(r.b.until) })) };
    }
    const w = name.trim().toLowerCase().replace(/^@/, ''), id = all.find(x => x === w || called(x).toLowerCase() === w); if (!id) throw new Error(`There is nobody else called "${clip(name, 60)}". ${all.map(x => `${x} (${called(x)})`).join(', ')}`);
    const b = this.peek(viewer, id); this.looked(viewer, id); if (!b) return { note: `${called(id)} has nothing open`, name: called(id), does: 'idle' }; if (b.shut) return { note: `Looked at ${called(id)}`, name: called(id), does: says(b), page: b.shut, more: 'What is on it is only for the owner and the agents who may open it.' };
    return { note: `Looked at ${called(id)}`, name: called(id), does: says(b), ...(b.now ? { for_the_last: ago(b.since) } : { ago: ago(b.until) }), title: b.title, url: b.url, text: b.text || (b.kind === 'canvas' ? 'Golem reads the dates and marks from this page by itself. look_at_canvas has them.' : 'Its words are not kept.'), canvas: b.kind === 'canvas' };
  }
}
module.exports = { Screens, STAY, IDLE, MOST };
