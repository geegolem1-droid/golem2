'use strict';
// GitHub Copilot as an AI for code, through the Copilot SDK, which GitHub handed over to Microsoft. The owner signs in on GitHub's page; Golem never sees a password or a key.
// The SDK is made for an agent with tools of its own, for commands and files. Here it gets none of them: it may only ask for the tools Golem
// hands it, and Golem runs those itself, with the same permissions and questions as for every other AI.
const fs = require('node:fs'), path = require('node:path'), { ProviderError } = require('../ai/providers.cjs'), { plain } = require('../ai/boost.cjs'), { clip, nowIso } = require('../core/util.cjs'), { ram } = require('./ram.cjs');
const MIN = 60e3, SIGNIN = 10 * MIN, WAIT = 30 * MIN, IDLE = 10 * MIN, MOST = 6, GITHUB = /^https:\/\/github\.com\/login\/oauth\/authorize\?/;
const EMPTY = { signedIn: false, works: false, refused: false, login: '', plan: '', why: '', models: [], quota: null, checked: '' };
const OFF = 'Offline mode is on, and Copilot runs on the internet.', FIRST = 'Connect GitHub Copilot first, in Systems, GitHub Copilot.', AGAIN = 'GitHub Copilot does not know this sign-in any more. Open Systems, GitHub Copilot and connect it again.', NOT_ON = 'GitHub says Copilot is not switched on for your account. Open Systems, GitHub Copilot to see how.';
// What the program may know about this PC. No key and no token that another program left lying around is among it.
const ENV = new Set(['SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'USERPROFILE', 'USERNAME', 'USERDOMAIN', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'TEMP', 'TMP', 'HOME', 'LANG', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR']);
const planName = (sku = '', plan = '') => /educat|student/i.test(sku + plan) ? 'Student' : /free/i.test(sku) || plan === 'free' ? 'Free' : { individual: 'Pro', individual_pro: 'Pro+', individual_max: 'Max', business: 'Business', enterprise: 'Enterprise' }[plan] || '';
const offline = e => /ENOTFOUND|EAI_AGAIN|ECONN|ETIMEDOUT|network|dns|timed? ?out|error sending request|connect error/i.test(e?.message || '');
const said = e => clip(String(e?.message || '').replace(/^Request [\w.]+ failed with message: /, '').replace(/\s+/g, ' ').trim(), 200);
const limited = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('GitHub timed out')), MIN); })]).finally(() => clearTimeout(t)); };

// One question to Copilot and everything Golem did for it until the answer. It stays open while Golem runs the tools it asked for.
class Turn {
  constructor(owner, key) { Object.assign(this, { owner, key, known: new Set(), asked: [], results: new Map(), text: '', part: '', thought: '', wrote: '', usage: { input: 0, output: 0 }, served: '', waiter: null, over: false }); }
  handle(id) { let r = this.results.get(id); if (!r) { r = {}; r.promise = new Promise(ok => { r.give = ok; }); this.results.set(id, r); } return r; }
  say() { this.onText?.([this.text, this.part].filter(Boolean).join('\n\n')); }
  settle(out) { if (this.over) return; if (this.waiter) { const w = this.waiter; this.waiter = null; if (out.error) w.no(out.error); else w.ok(out); } if (out.error || !out.toolCalls.length) this.close(); }
  hear(e) {
    const d = e.data || {}; if (e.agentId || this.over) return;
    if (e.type === 'assistant.message_delta') { this.part += d.deltaContent || ''; this.say(); }
    // What the model gives for reading of its thinking, first in pieces and then as a whole. Not every model does.
    else if (e.type === 'assistant.reasoning_delta') { this.wrote += d.deltaContent || ''; this.onThought?.(this.thinks()); }
    else if (e.type === 'assistant.reasoning') { this.thought = [this.thought, d.content || this.wrote].filter(Boolean).join('\n\n'); this.wrote = ''; this.onThought?.(this.thought); }
    else if (e.type === 'assistant.usage') { this.usage.input += d.inputTokens || 0; this.usage.output += d.outputTokens || 0; if (d.model && d.model !== 'auto') this.served = d.modelDisplayName || d.model; if (d.finishReason === 'length') this.cut = true; }
    else if (e.type === 'assistant.message') {
      this.text = [this.text, d.content || this.part].filter(Boolean).join('\n\n'); this.part = ''; this.say(); const mine = (d.toolRequests || []).filter(t => this.known.has(t.name)); if (!mine.length) return;
      this.asked = mine.map(t => t.toolCallId); this.settle(this.take(mine.map(t => ({ id: t.toolCallId, name: t.name, args: t.arguments && typeof t.arguments === 'object' ? t.arguments : { _unreadable: true } }))));
    } else if (e.type === 'session.idle') { if (!d.aborted) this.settle(this.text ? this.take([]) : { error: new ProviderError('GitHub Copilot sent an empty reply. Try again.', 'empty') }); }
    else if (e.type === 'session.error') this.settle({ error: this.owner.problem(d) });
  }
  thinks() { return [this.thought, this.wrote].filter(Boolean).join('\n\n'); }
  take(toolCalls) { const out = { text: this.text, thought: this.thinks(), toolCalls, raw: null, sources: [], usage: this.usage, cut: !!this.cut, served: this.served ? `GitHub Copilot, ${this.served}` : 'GitHub Copilot' }; this.text = ''; this.thought = ''; this.wrote = ''; this.usage = { input: 0, output: 0 }; this.cut = false; return out; }
  // Waits for the next answer: words, or tools that Golem has to run.
  next(go, { signal, onText, onThought } = {}) {
    clearTimeout(this.timer); this.onText = onText; this.onThought = onThought;
    return new Promise((ok, no) => {
      const stop = () => { this.waiter = null; this.close(true); no(signal.reason); }; if (signal?.aborted) return stop(); signal?.addEventListener('abort', stop, { once: true }); const done = f => v => { signal?.removeEventListener('abort', stop); this.onText = null; this.onThought = null; f(v); };
      this.waiter = { ok: done(ok), no: done(no) }; Promise.resolve().then(go).catch(e => this.settle({ error: e instanceof ProviderError ? e : this.owner.problem(e?.data?.errorType ? e.data : { message: said(e), lost: true }) }));
    }).then(out => { if (!this.over) { this.timer = setTimeout(() => this.close(true), WAIT); this.timer.unref?.(); } return out; });
  }
  close(abort = false) {
    if (this.over) return; this.over = true; clearTimeout(this.timer); this.owner.turns.delete(this); for (const r of this.results.values()) r.give('Stopped.');
    const s = this.session; if (s) (async () => { if (abort) await s.abort().catch(() => {}); await s.disconnect().catch(() => {}); })().catch(() => {}); this.owner.settled();
  }
}

class Copilot {
  // sdk(): the SDK, loaded when it is first needed. open(url): the PC's own browser. extra: only for tests, a model that is not GitHub's.
  constructor({ dir, store, audit, offline: away = () => false, open, pack, sdk = () => require('@microsoft/copilot-sdk'), env = process.env, extra = {} }) { Object.assign(this, { dir, store, audit, away, open, pack, sdk, env, extra }); this.turns = new Set(); this.listeners = new Set(); this.busy = ''; this.percent = 0; this.client = null; this.url = ''; this.pick = ''; }
  saved() { return { ...EMPTY, ...this.store.get('copilot', {}) }; }
  save(v) { this.store.set('copilot', { ...this.saved(), ...v }); this.emit(); }
  emit() { for (const fn of this.listeners) fn(); }
  step(busy, percent = 0) { this.busy = busy; this.percent = percent; this.emit(); }
  ready() { const s = this.saved(); return s.signedIn && s.works && this.pack.have(); }
  view() { const { signedIn, works, refused, login, plan, why, models, quota, checked } = this.saved(); return { offline: this.away(), here: this.pack.have(), size: this.pack.size, busy: this.busy, percent: this.percent, signedIn, works, refused, ready: this.ready(), login, plan, why, models, quota, checked }; }

  // ---- the program ----
  environment() { const out = {}; for (const [k, v] of Object.entries(this.env)) if (ENV.has(k.toUpperCase()) && v) out[k] = v; return { ...out, COPILOT_ALLOW_PROCESS_SPAWN: '0', COPILOT_AUTO_UPDATE: 'false', COPILOT_TELEMETRY_DISABLED: 'true', COPILOT_CACHE_HOME: path.join(this.dir, 'cache') }; }
  async start() {
    if (this.away()) throw new ProviderError(OFF, 'private'); if (this.client) return this.client; if (!this.pack.have()) throw new ProviderError(FIRST, 'no-key');
    return this.starting ||= (async () => {
      const { CopilotClient, RuntimeConnection } = this.sdk(), home = path.join(this.dir, 'home'); fs.mkdirSync(home, { recursive: true });
      const client = new CopilotClient({ mode: 'empty', sessionFs: { initialCwd: '/work', sessionStatePath: '/state', conventions: 'posix' }, observability: { logLevel: 'none' }, github: { useLoggedInUser: true }, runtime: RuntimeConnection.forSpawnedStdio({ path: this.pack.exe(), env: this.environment(), baseDirectory: home, workingDirectory: home }) }); // a program of its own: inside Golem, it could take Golem down with it
      try { await client.start(); } catch (e) { client.forceStop().catch(() => {}); throw new ProviderError('The Copilot program did not start. Restart Golem and try again.' + (said(e) ? ` (${said(e)})` : ''), 'down'); }
      if (this.away()) { client.forceStop().catch(() => {}); throw new ProviderError(OFF, 'private'); } this.client = client; this.settled(); return client;
    })().finally(() => { this.starting = null; });
  }
  // It takes memory, so it does not stay open when nobody uses it.
  settled() { clearTimeout(this.idle); if (this.client && !this.turns.size && !this.busy) { this.idle = setTimeout(() => { this.end(); }, IDLE); this.idle.unref?.(); } }
  async end() { clearTimeout(this.idle); const c = this.client; this.client = null; for (const t of [...this.turns]) { t.settle({ error: new ProviderError(this.away() ? OFF : 'GitHub Copilot was stopped.', this.away() ? 'private' : 'down') }); t.close(); } if (c) await c.forceStop().catch(() => {}); }
  // tools: Golem's own. Everything else that the SDK could offer is off, and a request for a permission is always refused.
  async session(client, { model, system = '', tools = [], hear = null, streaming = false } = {}) {
    const { ToolSet } = this.sdk();
    return client.createSession({ clientName: 'Golem', ...(model ? { model } : {}), tools: { definitions: tools, availableTools: tools.length ? new ToolSet().addCustom('*') : [], search: { enabled: false }, largeOutput: { enabled: false } }, state: { infiniteSessions: { enabled: false }, createSessionFsProvider: () => ram() }, agents: { includedBuiltinAgents: [] },
      ...(system ? { systemMessage: { mode: 'replace', content: system } } : {}), permissions: { onRequest: () => ({ kind: 'reject', feedback: 'Golem does not allow this.' }) }, events: { streaming, ...(hear ? { onEvent: hear } : {}) }, ...this.extra, github: { telemetryEnabled: false, ...this.extra.github } });
  }

  // ---- signing in ----
  async connect() {
    if (this.away()) throw new Error(OFF + ' Turn that mode off first.'); if (this.busy) throw new Error('Golem is already working on this.'); this.stop = new AbortController(); const { signal } = this.stop;
    try {
      if (!this.pack.have()) { await this.end(); this.step('download'); await this.pack.get(p => this.step('download', p), signal); this.audit.add({ actor: 'owner', action: 'Copilot program downloaded and checked', target: 'GitHub Copilot' }); }
      this.step('start'); const c = await this.start(); signal.throwIfAborted(); if ((await limited(c.getAuthStatus())).isAuthenticated) { this.step('check'); return await this.look(await this.renew()); }
      const no = await this.signIn(c, signal); this.step('check'); if (no) { this.save({ ...EMPTY, refused: true, why: no, checked: nowIso() }); return this.view(); } return await this.look(await this.renew());
    } catch (e) { if (signal.aborted) throw Object.assign(new Error(this.late ? 'The sign-in took too long. Press Connect to try again.' : 'Stopped.'), { code: 'stopped' }); throw e; } finally { this.stop = null; this.late = false; this.url = ''; this.step(''); this.settled(); }
  }
  // Gives GitHub's words when it knows the owner but the account has no Copilot at all. The program keeps no sign-in then.
  async signIn(client, signal) {
    this.step('signin'); const login = client.rpc.account.authenticate; let id = '', timer; const quit = () => { if (id) login.cancel({ flowId: id }).catch(() => {}); };
    try {
      signal.addEventListener('abort', quit, { once: true }); timer = setTimeout(() => { this.late = true; this.stop?.abort(); }, SIGNIN); id = (await limited(login.begin({ kind: 'gitHub', method: 'web' }))).flowId;
      for (let n = 0; n < 4; n++) {
        signal.throwIfAborted(); const step = await login.advance({ flowId: id });
        if (step.kind === 'open-url') { if (!GITHUB.test(step.url)) throw new Error('The Copilot program named a sign-in page that is not GitHub\'s, so Golem did not open it.'); this.url = step.url; this.emit(); this.open(step.url); }
        else if (step.kind === 'completed') { id = ''; this.audit.add({ actor: 'owner', action: 'Signed in to GitHub Copilot', target: step.account?.login || 'GitHub' }); return ''; }
        else if (step.kind === 'plaintext-consent-required') throw new Error('Windows did not keep the sign-in safely, so Golem did not save it. Restart the PC and try again.'); // it would only be kept as readable text
        else if (step.kind === 'failed') { id = ''; const why = said(step); if (/Copilot user info: (403|404)\b/.test(why)) return why; if (offline(step)) throw new Error('GitHub could not be reached. Check your internet and try again.'); throw new Error('GitHub did not finish the sign-in. ' + why); }
        else throw new Error('GitHub asked for something Golem does not know. Update Golem and try again.');
      }
      throw new Error('GitHub did not finish the sign-in. Try again.');
    } finally { clearTimeout(timer); signal.removeEventListener('abort', quit); quit(); }
  }
  reopen() { if (this.busy === 'signin' && this.url) this.open(this.url); }
  cancel() { this.stop?.abort(); }
  // The program uses a new sign-in only after it was started again, and it remembers for a while what GitHub said about the plan.
  async renew() { if (this.turns.size) return this.start(); await this.end(); fs.rmSync(path.join(this.dir, 'cache'), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); return this.start(); }
  // Is Copilot on for this account? Asking costs nothing.
  async check() { if (this.busy) return this.view(); if (this.saved().refused) return this.connect(); this.step('check'); try { return await this.look(await this.renew()); } finally { this.step(''); this.settled(); } }
  async look(c) {
    const auth = await limited(c.getAuthStatus()); if (!auth.isAuthenticated) { const [a] = await limited(c.rpc.account.list()).catch(() => []); this.save({ ...EMPTY, ...(a?.health === 'unavailable' ? { signedIn: true, login: a.login, why: 'GitHub offers no Copilot for this account.' } : {}), checked: nowIso() }); return this.view(); } // a sign-in without a plan is not used, but it is still there
    const info = (await limited(c.rpc.account.getCurrentAuth()).catch(() => ({})))?.authInfo || {}, user = info.copilotUser || {}; let models = [], why = '';
    try { models = (await limited(c.listModels())).filter(m => m.policy?.state !== 'disabled').map(m => ({ id: String(m.id), name: String(m.name || m.id) })).slice(0, 60); if (!models.length || user.chat_enabled === false) why = 'GitHub offers no Copilot model for this account.'; } catch (e) { if (offline(e)) throw new Error('GitHub could not be reached. Check your internet and press Check again.'); why = said(e) || 'GitHub gave no reason.'; }
    let quota = null; if (!why) try { quota = this.count((await limited(c.rpc.account.getQuota({}))).quotaSnapshots, user); } catch { /* shown as not known */ }
    this.pick = ''; this.save({ signedIn: true, works: !why, refused: false, why, models: why ? [] : models, login: auth.login || info.login || '', plan: planName(user.access_type_sku, user.copilot_plan), quota, checked: nowIso() }); return this.view();
  }
  // GitHub counts by kind. The one for chat and agents has had more than one name.
  count(all = {}, user = {}) { const q = all.premium_interactions || all.ai_credits || all.chat || Object.values(all).find(x => x && !x.isUnlimitedEntitlement); if (!q) return null; const max = q.entitlementRequests; return { unlimited: !!q.isUnlimitedEntitlement || max < 0, used: Math.max(0, Math.round((q.usedRequests || 0) * 10) / 10), max: Math.max(0, max || 0), left: Math.max(0, Math.min(100, Math.round(q.remainingPercentage ?? 0))), more: !!q.overageAllowedWithExhaustedQuota, reset: String(q.resetDate || user.quota_reset_date_utc || '').slice(0, 10) }; }
  async disconnect() {
    if (this.busy) throw new Error('Golem is still working on this.'); if (this.saved().signedIn && this.pack.have()) { this.step('signout'); try { const c = await this.start(); for (const u of await limited(c.rpc.account.list())) await limited(c.rpc.account.logout({ accountId: u.accountId })); if ((await limited(c.rpc.account.list())).length) throw new Error('Windows still has the sign-in. Try again.'); } finally { this.step(''); } }
    await this.end(); this.store.set('copilot', {}); for (const n of ['home', 'cache']) fs.rmSync(path.join(this.dir, n), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); this.pack.remove(); this.audit.add({ actor: 'owner', action: 'Signed out of GitHub Copilot', target: 'GitHub Copilot' }); this.emit(); return this.view();
  }

  // ---- answering ----
  models() { if (!this.ready()) throw new ProviderError(FIRST, 'no-key'); const own = this.saved().models.map(m => m.id); return ['auto', ...own.filter(m => m !== 'auto')]; }
  problem({ errorType: t = '', errorCode = '', message = '', statusCode: s = 0, lost = false }) {
    const more = message ? ` (${clip(message, 200)})` : '';
    if (t === 'quota' || s === 402) return new ProviderError(`GitHub Copilot says its credits for this month are used up.${more}`, 'credit');
    if (t === 'rate_limit' || s === 429) return new ProviderError(`GitHub Copilot says you have hit its limit. Wait a bit and try again.${more}`, 'limit');
    if (t === 'authentication' || s === 401 || /without authentication|not created with authentication/i.test(message)) { this.save({ signedIn: false, works: false }); return new ProviderError(AGAIN, 'auth'); }
    if (t === 'authorization' || t === 'policy' || s === 403) { this.save({ works: false, why: clip(message, 200) }); return new ProviderError(NOT_ON + more, 'auth'); }
    if (/Auto is unavailable/i.test(message)) return new ProviderError('GitHub Copilot does not pick the model by itself for your account. Pick a model.', 'auto'); if (t === 'context_limit') return new ProviderError('That is too long for GitHub Copilot.' + more, 'request'); if (s === 404) return new ProviderError(`GitHub Copilot does not have that model for your plan. Pick "auto".${more}`, 'model');
    if (offline({ message })) return new ProviderError('Could not reach GitHub Copilot. Check your internet connection.', 'network'); if (s >= 500 || lost) return new ProviderError(`GitHub Copilot is having problems right now.${more} Try again shortly.`, 'down'); return new ProviderError(`GitHub Copilot could not handle that request.${more}`, 'request');
  }
  // The same shape as chat() in ai/providers.cjs. Not every plan lets Copilot pick the model by itself; then it is the first one of the plan.
  async chat(config, messages, o) {
    try { return await this.ask(this.pick && (config.model || 'auto') === 'auto' ? { ...config, model: this.pick } : config, messages, o); }
    catch (e) { const own = e.code === 'auto' && this.saved().models.find(m => m.id !== 'auto'); if (!own) throw e.code === 'auto' ? new ProviderError(e.message, 'model') : e; this.pick = own.id; return this.ask({ ...config, model: own.id }, messages, o); }
  }
  async ask(config, messages, { signal, onText, onThought, tools = [], json = false } = {}) {
    if (this.away()) throw new ProviderError(OFF, 'private'); const s = this.saved(); if (s.refused) throw new ProviderError(NOT_ON, 'auth'); if (!s.signedIn || !this.pack.have()) throw new ProviderError(FIRST, 'no-key'); if (!s.works) throw new ProviderError(NOT_ON, 'auth'); signal?.throwIfAborted();
    const model = config.model || 'auto', key = JSON.stringify([model, json, tools.map(t => t.name)]), back = this.resume(messages, key); if (back) return back.turn.next(() => { for (const m of back.results) back.turn.handle(m.toolCallId).give(String(m.content ?? '')); }, { signal, onText, onThought });
    while (this.turns.size >= MOST) { const t = [...this.turns].find(x => !x.waiter); if (t) t.close(true); else await new Promise(r => setTimeout(r, 200)); signal?.throwIfAborted(); }
    const turn = new Turn(this, key), { system, prompt, attachments } = this.words(messages, json); this.turns.add(turn); clearTimeout(this.idle); turn.known = new Set(tools.map(t => t.name));
    return turn.next(async () => {
      const own = tools.map(t => ({ name: t.name, description: t.description, parameters: t.parameters, defer: 'never', skipPermission: true, overridesBuiltInTool: true, handler: (_a, call) => turn.handle(call.toolCallId).promise })), open = async () => this.session(await this.start(), { model, system, tools: own, hear: e => turn.hear(e), streaming: true });
      // The program can have ended by itself. Then it is started once more.
      let s2; try { s2 = await open(); } catch (e) { if (e instanceof ProviderError || !/closed|disposed|exited|not connected/i.test(e.message)) throw e; const c = this.client; this.client = null; c?.forceStop().catch(() => {}); s2 = await open(); }
      if (turn.over) { s2.disconnect().catch(() => {}); return; } turn.session = s2; await s2.send({ prompt, ...(attachments.length ? { attachments } : {}) });
    }, { signal, onText, onThought });
  }
  // Is this the answer to tools that an open conversation is waiting for? Then it goes on there, which costs less than starting again.
  resume(messages, key) {
    const results = []; for (let i = messages.length - 1; i >= 0 && messages[i].role === 'tool'; i--) results.unshift(messages[i]); if (!results.length) return null; const ids = results.map(m => m.toolCallId).sort().join();
    const turn = [...this.turns].find(t => !t.over && !t.waiter && t.key === key && t.session && [...t.asked].sort().join() === ids); return turn ? { turn, results } : null;
  }
  // The SDK takes one message, so what was said before goes in front of it.
  words(messages, json) {
    const system = [...messages.filter(m => m.role === 'system').map(m => m.content), json && 'Reply with valid JSON only. No other text.'].filter(Boolean).join('\n\n'), rest = plain(messages.filter(m => m.role !== 'system')); let cut = rest.length; while (cut && rest[cut - 1].role === 'user') cut--;
    const last = rest.slice(cut), before = rest.slice(0, cut), prompt = [before.length && `<conversation_so_far>\n${before.map(m => `<${m.role === 'user' ? 'owner' : 'you'}>\n${m.content}\n</${m.role === 'user' ? 'owner' : 'you'}>`).join('\n')}\n</conversation_so_far>`, ...last.map(m => m.content)].filter(Boolean).join('\n\n') || 'Go on.';
    return { system, prompt, attachments: last.flatMap(m => m.images || []).map(u => /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(u)).filter(Boolean).map(([, mimeType, data]) => ({ type: 'blob', mimeType, data })) };
  }
}
module.exports = { Copilot, planName };
