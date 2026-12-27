'use strict';
// A stand-in for GitHub Copilot: the parts of the SDK that Golem uses, GitHub's answers, and the download. No internet, no account.
// world: what the pretend GitHub is like now. world.answer(asked) gives { text, tools: [{ name, args }] } or { error }.
const PAGE = '<!doctype html><html lang="en"><head><title>Face-off timer</title></head><body><h1>Face-off timer</h1><button onclick="this.textContent=\'Go\'">Start</button></body></html>';
const fresh = () => ({ have: false, signedIn: false, on: true, ended: false, started: 0, stopped: 0, opened: [], sessions: [], clients: [], left: 180, slow: 0, step: { kind: 'open-url', url: 'https://github.com/login/oauth/authorize?client_id=pretend' }, result: { kind: 'completed', account: { accountId: 'a1', login: 'gee-tests' } }, allowed: null, status: null,
  answer: a => a.tools.some(t => t.name === 'make_creation') && /timer/i.test(a.text) && !a.results.length ? { text: 'I will write it.', tools: [{ name: 'make_creation', args: { title: 'Face-off timer', kind: 'page', content: PAGE } }] } : { text: a.results.length ? 'The timer is ready.' : 'Copilot says hello.' } });
const world = fresh(), reset = v => Object.assign(world, fresh(), v), wait = ms => new Promise(r => setTimeout(r, ms));
class Session {
  constructor(client, config) { Object.assign(this, { client, config, results: [], prompts: [], closed: false }); world.sessions.push(this); }
  tell(type, data = {}) { if (!this.closed) this.config.events.onEvent?.({ type, data }); }
  async send(m) { if (this.client.dead) throw new Error('Connection is closed.'); this.prompts.push(m); this.go(m.prompt); return 'm1'; }
  async go(text) {
    await wait(1); const r = await world.answer({ text, results: this.results, tools: this.config.tools.definitions, session: this }); if (this.closed || !r) return; if (r.error) { this.tell('session.error', r.error); this.tell('session.idle'); return; }
    if (r.think) { for (const w of r.think.split(/(?<= )/)) this.tell('assistant.reasoning_delta', { reasoningId: 'r', deltaContent: w }); this.tell('assistant.reasoning', { reasoningId: 'r', content: r.think }); }
    for (const w of (r.text || '').split(/(?<= )/)) { this.tell('assistant.message_delta', { deltaContent: w }); if (world.slow) await wait(20); } this.tell('assistant.usage', { model: 'gpt-pretend', modelDisplayName: 'GPT Pretend', inputTokens: 100, outputTokens: 20 }); world.left -= 2;
    const calls = (r.tools || []).map((t, i) => ({ toolCallId: `c${world.sessions.indexOf(this)}-${this.results.length + i}`, name: t.name, arguments: t.args })); this.tell('assistant.message', { content: r.text || '', toolRequests: calls }); if (!calls.length) { this.tell('session.idle'); return; }
    const out = await Promise.all(calls.map(async c => { const t = this.config.tools.definitions.find(x => x.name === c.name); return { name: c.name, text: t ? await t.handler(c.arguments, c) : `Tool '${c.name}' does not exist.` }; })); this.results.push(...out); if (!this.closed) this.go(text);
  }
  async abort() { this.aborted = true; } async disconnect() { this.closed = true; }
}
class CopilotClient {
  constructor(options) { this.options = options; world.clients.push(this); const c = this; this.rpc = { account: { getCurrentAuth: async () => ({ authInfo: { login: 'gee-tests', copilotUser: world.on ? { access_type_sku: 'free_educational_quota', copilot_plan: 'individual' } : {} } }), getQuota: async () => ({ quotaSnapshots: { premium_interactions: { entitlementRequests: 200, usedRequests: 200 - world.left, remainingPercentage: world.left / 2, overageAllowedWithExhaustedQuota: false, resetDate: '2027-01-01T00:00:00Z' } } }), list: async () => world.signedIn ? [{ accountId: 'a1', login: 'gee-tests', health: world.ended ? 'unavailable' : 'available' }] : [], logout: async ({ accountId }) => { if (accountId === 'a1') world.signedIn = false; },
    // Like the real one: the first step is the page, the second waits for the owner, and the sign-in counts only for a program that starts after it.
    authenticate: { begin: async () => { c.asked = 0; return { flowId: 'f1' }; }, advance: async () => { if (!c.asked++) return world.step; if (world.allowed) await world.allowed; else await wait(world.slow); if (world.result.kind === 'completed') world.signedIn = true; return world.result; }, cancel: async () => { world.cancelled = true; world.refuse?.(new Error('Login cancelled')); } } } }; }
  async start() { world.started++; this.knows = world.signedIn && !world.ended; } async forceStop() { this.dead = true; world.stopped++; }
  async getAuthStatus() { return world.signedIn && this.knows ? { isAuthenticated: true, login: 'gee-tests' } : { isAuthenticated: false }; }
  async listModels() { if (world.status) throw new Error(world.status); if (!world.on) throw new Error('Request models.list failed with message: 403 No access to Copilot'); return [{ id: 'auto', name: 'Auto' }]; }
  async createSession(config) { if (this.dead) throw new Error('Connection is closed.'); return new Session(this, config); }
}
class ToolSet { constructor() { this.items = []; } addCustom(n) { this.items.push('custom:' + n); return this; } }
const pack = { size: 97117897, have: () => world.have, exe: () => 'pretend.exe', remove: () => { world.have = false; }, get: async (tell, signal) => { for (let p = 0; p <= 100; p += 25) { signal?.throwIfAborted(); tell(p); await wait(world.slow); } world.have = true; } };
// In the app tests, the owner needs a moment on GitHub's page, and Copilot is on when they look a second time.
if (process.env.GOLEM_COPILOT) { world.slow = 150; world.on = false; const see = CopilotClient.prototype.getAuthStatus; let n = 0; CopilotClient.prototype.getAuthStatus = async function () { if (world.signedIn && n++) world.on = true; return see.call(this); }; world.allowed = new Promise(r => { world.allow = r; }); }
let pages = 0; const open = url => { world.opened.push(url); if (process.env.GOLEM_COPILOT && ++pages > 1) world.allow(); };
module.exports = { CopilotClient, ToolSet, RuntimeConnection: { forSpawnedStdio: o => ({ kind: 'spawned-stdio', ...o }) }, pack, open, world, reset, PAGE };
