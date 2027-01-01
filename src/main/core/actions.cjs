'use strict';
// The only way chat, automations and background checks can do anything.
// Each action is typed, has a scope and a level, and passes the permission check every single time.
const { redact } = require('./redact.cjs');
const { clip } = require('./util.cjs');

const PRIVATE = 'In a private chat';
class Actions {
  constructor({ permissions, audit }) { this.permissions = permissions; this.audit = audit; this.map = new Map(); }
  // spec: { id, title, about, scope, level, input (schema), run(input, ctx), summary(input), untrusted }
  // before(input, ctx): looks closer at the input before anybody is asked, and gives it back made exact. When it throws, nothing is asked and nothing happens.
  // hush: the log and emails do not say what it was about. The question itself does, or nobody could answer it.
  // run() names a thing it made in its result as made: [kind, id], see src/main/made.
  add(spec) {
    if (this.map.has(spec.id)) throw new Error('Duplicate action ' + spec.id);
    if (!/^[a-z][a-z0-9_]{2,60}$/.test(spec.id)) throw new Error('Bad action id ' + spec.id);
    for (const k of ['title', 'about', 'scope', 'input', 'run']) if (!spec[k]) throw new Error(`${spec.id} needs ${k}`);
    if (!Number.isInteger(spec.level)) throw new Error(spec.id + ' needs a level');
    this.map.set(spec.id, spec); return this;
  }
  remove(id) { this.map.delete(id); }
  get(id) { const a = this.map.get(id); if (!a) throw new Error(`Golem has no action called "${clip(id, 60)}".`); return a; }
  list() { return [...this.map.values()].map(a => ({ id: a.id, title: a.title, about: a.about, scope: a.scope, level: a.level, untrusted: !!a.untrusted, input: a.input.json(), use: a.use || ['chat', 'automation'] })); }
  tools(use = 'chat') { return [...this.map.values()].filter(a => (a.use || ['chat', 'automation']).includes(use)).map(a => ({ name: a.id, description: clip(a.about, 900), parameters: a.input.json() })); }
  tool(id) { const a = this.get(id); return { name: a.id, description: clip(a.about, 900), parameters: a.input.json() }; }
  // ctx: { actor, tainted, levels, signal, ref, onApproval(row), defer }
  async execute(id, rawInput, ctx = {}) {
    const action = this.get(id);
    let input = action.input.check(rawInput ?? {}); const sum = () => clip(redact(action.summary ? action.summary(input) : action.title), 500);
    let summary = sum();
    const actor = ctx.actor || 'chat', who = ctx.who || (actor === 'chat' ? 'golem' : '');
    // hidden: asked in a private chat. What was only looked up there stands in the Activity log without its words. Changes stand there in full.
    const hidden = !!ctx.hidden && action.level <= 1, told = hidden ? PRIVATE : action.hush ? action.title : summary;
    // far: a text of the owner that does things, see texts/doing.cjs. It looks at the verdict once more and can only make it stricter.
    const said = this.permissions.decide(action, ctx), verdict = ctx.far ? ctx.far.check(action, input, said, ctx) : said;
    if (verdict.verdict === 'deny') {
      this.audit.add({ actor, action: action.title, target: told, level: action.level, outcome: 'blocked', why: verdict.reason, who });
      return { status: 'blocked', message: verdict.reason };
    }
    // Nobody can press Allow by text, and a yes in a text is never one.
    if (verdict.verdict === 'ask' && ctx.texted && !ctx.far) { this.audit.add({ actor, action: action.title, target: told, level: action.level, outcome: 'blocked', why: 'Asked by text, and it needs a yes in Golem', who }); return { status: 'blocked', message: 'This needs the owner\'s yes, and that can only be given in Golem on the computer. Tell them so.' }; }
    if (action.before) try { input = action.input.check(await action.before(input, ctx)); summary = sum(); } catch (e) { if (ctx.signal?.aborted) throw e; return { status: 'failed', message: clip(redact(e?.message || 'It failed.'), 400) }; }
    if (verdict.verdict === 'ask') {
      const ask = () => this.permissions.request(action, input, { actor, reason: ctx.why || verdict.reason, summary, ref: ctx.ref || null, who, ttl: verdict.leave ? 12 * 36e5 : ctx.far?.wait ?? ctx.approvalTtl ?? this.patience?.(ctx.ref), tainted: !!ctx.tainted, hidden }), row = ctx.far ? ctx.far.ask(ask) : ask();
      if (verdict.leave) return { status: 'waiting', approvalId: row.id, summary, message: verdict.say };
      ctx.onApproval?.(row); ctx.far?.asked(row, verdict);
      if (ctx.defer) return { status: 'waiting', approvalId: row.id, summary };
      const answer = await this.permissions.wait(row.id, ctx.signal); ctx.far?.over();
      if (answer !== 'approved' && hidden) this.permissions.strip(row.id);
      if (answer !== 'approved') return { status: answer, message: answer === 'denied' ? 'The owner said no.' : 'Nobody answered in time.' };
      this.permissions.redeem(row.id, action, input); if (hidden) this.permissions.strip(row.id); return this.after(row.id, await this.run(action, input, { ...ctx, actor, agent: who }, told, this.whose(row.id)));
    }
    return this.run(action, input, { ...ctx, actor, agent: who }, told, verdict.reason);
  }
  whose(id) { const by = this.permissions.saved().find(a => a.id === id)?.by; return by === 'gidbot' ? 'Gid Bot approved it, after a test' : by === 'email' ? 'You approved it by email' : by === 'text' ? 'You approved it by text' : 'You approved it'; }
  after(id, out, late = false) { try { this.ran?.(this.permissions.saved().find(a => a.id === id), out, late); } catch { /* telling about it must not change what happened */ } return out; }
  // Used when an approval is answered later, after a restart or inside a paused automation.
  async runApproved(approval, ctx = {}) {
    const action = this.get(approval.actionId), input = action.input.check(approval.input);
    this.permissions.redeem(approval.id, action, input);
    return this.after(approval.id, await this.run(action, input, { ref: approval.ref || undefined, hidden: !!approval.hidden, ...ctx, actor: approval.actor, agent: approval.who || '' }, action.hush ? action.title : approval.summary, this.whose(approval.id)), true);
  }
  async run(action, input, ctx, summary, why) {
    ctx.signal?.throwIfAborted?.(); let over = null; try { over = this.watch?.(action, input, ctx); } catch { /* watching must not stop the work */ } const end = r => { const fn = over; over = null; try { fn?.(r); } catch { /* the same */ } };
    try {
      const result = await this.audit.store.saving(() => action.run(input, ctx)); try { this.made?.(result, ctx); } catch { /* the list of what was made must not change what happened */ }
      if (ctx.far) try { ctx.far.ran(action, result); } catch { /* telling about it later must not change what happened */ } end(result);
      this.audit.add({ actor: ctx.actor, action: action.title, target: summary, level: action.level, outcome: 'done', detail: summary === PRIVATE ? '' : clip(result?.note || '', 300), why, who: ctx.agent, undo: result?.undo });
      return { status: 'done', result: result === undefined ? {} : result, untrusted: !!action.untrusted };
    } catch (e) {
      const message = clip(redact(e?.message || 'It failed.'), 400);
      this.audit.add({ actor: ctx.actor, action: action.title, target: summary, level: action.level, outcome: ctx.signal?.aborted ? 'stopped' : 'failed', detail: summary === PRIVATE || action.hush ? '' : message, why, who: ctx.agent });
      if (ctx.signal?.aborted) throw e;
      return { status: 'failed', message, ...(e?.outside ? { outside: clip(redact(e.outside), 4000) } : {}) };
    } finally { end(null); }
  }
}
module.exports = { Actions };
