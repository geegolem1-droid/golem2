'use strict';
// What every agent is doing right now, for the galaxy on Home. Only what really happens: it listens to the chats, the projects, the background
// checks and the activity log. Nothing here is saved, and no words of a conversation are in it, only the name of the step or the task.
const { clip } = require('../core/util.cjs');
const LINGER = 9000, FLASH = 14000, MOST = 60;
// The background checks that belong to an agent, and the service they talk to. The others are Apollo's.
const CHECKS = { canvas: ['assignment-bot', 'Canvas'], turnedin: ['assignment-bot', 'Canvas'], calendar: ['calendar-bot', 'Google Calendar'], clashes: ['calendar-bot'], progress: ['progress-report-bot'], inbox: ['orchestrator', 'Email'], followups: ['orchestrator'], programs: ['researcher', 'The web'], recruiting: ['researcher'], stocks: ['investment-bot', 'The SEC and news'] };
// Tools whose service is not clear from the area they belong to. '' means that nothing outside Golem is asked.
const TOOLS = { email_me: 'AgentMail', test_eshu: 'AgentMail', text_me: 'Sendblue', ask_for_code: 'ChatGPT', find_plugin_tools: '', find_colleges: 'College Scorecard', look_at_stock: 'The SEC and news', research_stock: 'The SEC and news', find_stock_ideas: 'The SEC and news', draft_coach_email: '' }, AREAS = { web: 'The web', mail: 'Email', calendar: 'Google Calendar', canvas: 'Canvas', hermes: 'Hermes', computer: 'This computer' };

class Pulse {
  constructor({ core, now = () => Date.now(), wait = 150 }) {
    Object.assign(this, { core, now, wait }); this.runs = new Map(); this.links = new Map(); this.flashes = new Map(); this.last = new Map(); this.call = null; this.listeners = new Set(); this.shown = ''; this.timer = null; this.end = null;
    core.chats.listeners.add(e => { try { this.chat(e); } catch { /* a picture on Home must never get in the way of an answer */ } }); core.audit.listeners.add(r => this.log(r)); core.team.listeners.add(() => this.touch()); core.permissions.listeners.add(() => this.touch()); core.proactive?.listeners.add(() => this.touch());
  }
  // Which service a tool talks to.
  service(name) {
    if (Object.hasOwn(TOOLS, name)) return TOOLS[name]; if (name === 'look_back') return this.core.supermemory?.on ? 'Supermemory' : ''; const plugin = this.core.plugins?.made?.get(name); if (plugin) return clip(plugin.row, 28);
    const a = this.core.actions.map.get(name); return a ? AREAS[a.scope] || '' : '';
  }
  task(chatId) { for (const p of this.core.store.get('projects', [])) { const t = p.tasks.find(x => x.chatId === chatId); if (t) return { title: t.title, open: 'projects/' + p.id }; if (p.chatId === chatId || p.talkId === chatId) return { title: p.title, open: 'projects/' + p.id }; } return null; }
  chat(e) {
    if (e.type === 'sent') {
      const c = this.core.chats.get(e.chatId), who = e.message.to || c.agent || 'golem';
      this.runs.set(e.chatId, { who, project: !!c.project, what: c.project ? c.title : c.asked ? 'Answering High John' : e.message.beside ? 'Reading a page with you' : c.private ? 'In a private chat' : 'Answering you', open: c.project || c.asked || c.private ? '' : 'chat/' + e.chatId, step: '', asks: false, t: this.now() });
    } else if (e.type === 'delta') {
      const r = this.runs.get(e.chatId); if (!r) return; const s = [...e.message.steps || []].reverse().find(x => ['running', 'waiting'].includes(x.status)), step = s ? `${s.status} ${s.id}` : ''; if (step === r.at) return; r.at = step;
      r.asks = s?.status === 'waiting'; r.step = s ? clip(String(s.title).replace(/^[^:]{1,40}: (?=\S)/, ''), 60) : ''; const to = s?.status === 'running' ? this.service(s.action) : ''; if (to) this.link(r.who, to, e.chatId); else this.unlink(e.chatId);
    } else if (e.type === 'end') { const r = this.runs.get(e.chatId); if (!r) return; this.runs.delete(e.chatId); this.unlink(e.chatId); if (!/private/.test(r.what)) this.note(r.who, r.what === 'Answering you' ? 'Answered you' : r.what); } else return;
    this.touch();
  }
  note(who, what) { this.last.set(who, { what, t: this.now() }); }
  // key: what it belongs to. A connection stays on the picture for a few seconds, because most take only a moment.
  link(who, to, key) { this.links.set(key, { who, to, from: this.now(), until: 0 }); }
  // What ends at once was refused and never reached the service.
  unlink(key) { const l = this.links.get(key); if (!l || l.until) return; if (this.now() - l.from < 60 && !key.startsWith('log-')) this.links.delete(key); else l.until = Math.max(this.now() + 1500, l.from + LINGER); }
  // The activity log names the agent for what the scripts do, such as an email from Eshu. What an answer in a chat did is known already.
  log(r) {
    if (!r.who || r.who === 'golem' || ['owner', 'chat'].includes(r.actor) || r.outcome === 'blocked') return; const what = clip(r.action, 60); this.flashes.set(r.who, { what, until: this.now() + FLASH }); this.note(r.who, what);
    const to = r.who === 'eshu' && /mail/i.test(r.action) ? 'AgentMail' : ''; if (to) { this.link(r.who, to, 'log-' + r.who); this.unlink('log-' + r.who); } this.touch();
  }
  // Something else that is going on, such as the call with High John. null when it is over.
  hold(what) { this.call = what; if (!what) this.note('golem', 'Talked with you'); this.touch(); }
  view() {
    const now = this.now(), out = {}, { core } = this, set = (who, state, doing, more = {}) => { const old = out[who]; if (old && (old.state === 'asks' || (old.state === 'working' && state !== 'asks'))) return; out[who] = { state, doing: clip(doing, 70), ...more }; };
    for (const [id, r] of this.runs) { const t = r.project ? this.task(id) : null, open = t?.open || r.open; set(r.who, r.asks ? 'asks' : 'working', r.asks ? `Needs your OK: ${r.step}` : r.step || t?.title || r.what, open ? { open } : {}); }
    if (this.call) set('golem', 'working', this.call);
    for (const a of core.permissions.pending()) if (a.who) set(a.who, 'asks', `Needs your OK: ${a.title}`);
    const busy = core.team.projects().filter(p => p.active); for (const p of busy) { set(p.leader, 'working', p.status === 'planning' ? `Planning ${p.title}` : `Leading ${p.title}`, { open: 'projects/' + p.id }); for (const t of p.tasks) if (['working', 'waiting'].includes(t.status)) set(t.agent, t.status === 'waiting' ? 'asks' : 'working', t.status === 'waiting' ? `Needs your OK: ${t.title}` : t.title, { open: 'projects/' + p.id }); }
    if (busy.length && !core.lockers?.off('gidbot')) set('gidbot', 'working', `Watching ${busy.length === 1 ? 'a project' : busy.length + ' projects'}`);
    const checks = []; for (const id of core.proactive?.busy.keys() || []) { const [who, to] = CHECKS[id] || ['orchestrator']; set(who, 'working', core.proactive.map.get(id)?.title || 'Background check'); checks.push(id); if (to && !this.links.has('check-' + id)) this.link(who, to, 'check-' + id); }
    for (const [k, l] of this.links) { if (k.startsWith('check-') && !checks.includes(k.slice(6))) this.unlink(k); if (l.until && now > l.until + 6000) this.links.delete(k); } while (this.links.size > MOST) this.links.delete(this.links.keys().next().value);
    for (const [who, f] of this.flashes) { if (now > f.until) this.flashes.delete(who); else set(who, 'working', f.what); }
    // One ship for each agent: the newest connection.
    for (const l of this.links.values()) { const a = out[l.who] ||= { state: 'idle', doing: '' }; if (!a.link || a.link.from < l.from) a.link = { to: l.to, from: l.from, ...(l.until ? { until: l.until } : {}) }; }
    for (const [who, l] of this.last) { const a = out[who] ||= { state: 'idle', doing: '' }; if (a.state === 'idle') a.last = l; } return out;
  }
  // The same in words, for High John on a call.
  words() {
    const v = this.view(), rows = this.core.team.list().map(a => [a.name, v[a.id]]).filter(([, x]) => x && x.state !== 'idle').map(([name, x]) => `${name}: ${x.doing}${x.link && !x.link.until ? `, connected to ${x.link.to}` : ''}`); return rows.length ? rows.join('\n') : 'Nobody is working on anything right now.';
  }
  touch() { this.timer ||= setTimeout(() => { this.timer = null; this.tell(); }, this.wait); this.timer.unref?.(); }
  tell() {
    const v = this.view(), text = JSON.stringify(v); clearTimeout(this.end); const next = Math.min(...[...this.flashes.values()].map(f => f.until), ...[...this.links.values()].filter(l => l.until).map(l => l.until + 6000)) - this.now(); if (Number.isFinite(next)) { this.end = setTimeout(() => this.touch(), Math.max(50, next + 20)); this.end.unref?.(); }
    if (text === this.shown) return; this.shown = text; for (const fn of this.listeners) fn(v);
  }
}
module.exports = { Pulse, CHECKS };
