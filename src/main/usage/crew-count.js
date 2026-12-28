'use strict';
// Golem put this file here, after its owner pressed "Count Crew too" on Golem's Usage page. It counts how often this app asks an AI, so that
// Golem can add it to the total. It keeps numbers and nothing else in usage.json, beside the settings: the day, which AI, which model, how many
// requests and how many tokens. Never a word that was asked or answered, never an address, a file name or a key. It sends nothing anywhere.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { AsyncLocalStorage } = require('node:async_hooks');
const KEEP = 62, MODELS = 20;
// The AIs this app can use, by the address it asks. Only questions to a model count, not a look at which models there are.
const HOSTS = { 'generativelanguage.googleapis.com': 'gemini', 'api.anthropic.com': 'claude', 'api.openai.com': 'openai', 'api.x.ai': 'grok' };
const QUESTION = /(:(stream)?generateContent|\/(interactions|chat\/completions|responses|messages))$/i;
const SAME = { gemini: 'gemini', google: 'gemini', claude: 'claude', anthropic: 'claude', openai: 'openai', grok: 'grok', xai: 'grok' };
const whole = v => Number.isFinite(v) && v > 0 ? Math.round(v) : 0, day = () => new Date().toLocaleDateString('en-CA');
const home = () => process.env.CREW_HOME ? path.resolve(process.env.CREW_HOME) : process.platform === 'win32' ? path.join(process.env.APPDATA || os.homedir(), 'Crew') : path.join(os.homedir(), '.crew');

class Count {
  constructor({ folder = home(), hosts = HOSTS } = {}) { this.file = path.join(folder, 'usage.json'); this.hosts = hosts; this.data = null; this.dirty = false; this.asking = new AsyncLocalStorage(); }
  load() { if (this.data) return this.data; let v = null; try { v = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* the first time, or damaged */ } return this.data = v?.days && typeof v.days === 'object' ? v : { v: 1, since: day(), days: {} }; }
  // Lets Golem see that the count is running, before anything was asked.
  begin() { if (!fs.existsSync(this.file)) { this.load(); this.dirty = true; this.save(); } }
  save() {
    clearTimeout(this.timer); this.timer = null; if (!this.dirty) return; const d = this.data, tmp = `${this.file}.tmp`; d.days = Object.fromEntries(Object.entries(d.days).sort().slice(-KEEP));
    try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(tmp, this.file); this.dirty = false; } catch { /* the next one tries again */ }
  }
  add(ai, model, { requests = 0, limited = 0, input = 0, output = 0 }) {
    const row = (this.load().days[day()] ||= { ai: {} }).ai[ai] ||= { calls: 0, input: 0, output: 0, limited: 0, models: {} }, name = /^[\w.:/-]{1,80}$/.test(model || '') ? model : 'other', m = row.models[name] || Object.keys(row.models).length < MODELS ? name : 'other';
    row.calls += requests; row.limited += limited; row.input += whole(input); row.output += whole(output); if (requests) row.models[m] = (row.models[m] || 0) + requests; this.dirty = true; this.timer ||= setTimeout(() => this.save(), 300); this.timer.unref?.();
  }
  whom(input) { try { const u = new URL(String(input?.url || input)); return this.hosts[u.host] && QUESTION.test(u.pathname) ? { ai: this.hosts[u.host], path: u.pathname } : null; } catch { return null; } }
  // A question that was answered counts once. One that was refused because a limit was reached counts too, and is marked. Any other error does not.
  seen(who, init, res) {
    const limited = res.status === 429; if (!res.ok && !limited) return; let model = /\/models\/([^/:]+):/.exec(who.path)?.[1] || ''; if (!model && typeof init?.body === 'string') try { model = String(JSON.parse(init.body).model || ''); } catch { /* it stays unnamed */ }
    const mine = this.asking.getStore(); if (mine) mine.n++; this.add(who.ai, model, { requests: 1, limited: limited ? 1 : 0 }); if (res.ok && res.body) res.clone().text().then(t => this.add(who.ai, model, tokens(t)), () => { /* broken off: the request counts, its tokens are not known */ });
  }
  watch(target = globalThis) { const real = target.fetch, me = this; target.fetch = async function (input, init) { const who = me.whom(input), res = await real.call(this, input, init); if (who) try { me.seen(who, init, res); } catch { /* counting never gets in the way */ } return res; }; }
  // For the case that the app asks an AI in a way that is not seen above: then each finished turn counts as one request.
  turns(Ai) {
    const real = Ai?.prototype?.next, me = this; if (typeof real !== 'function') return;
    Ai.prototype.next = function (...a) { const mine = { n: 0 }; return me.asking.run(mine, async () => { const t = await real.apply(this, a); if (!mine.n) try { const s = typeof this.settings === 'function' ? this.settings() : this.settings; me.add(SAME[s?.provider] || 'other', '', { requests: 1, input: t?.usage?.in, output: t?.usage?.out }); } catch { /* the same */ } return t; }); };
  }
}
// What the AI itself says it counted. An answer that comes in pieces repeats or raises its numbers, so the highest one is it.
function tokens(text) {
  const out = { input: 0, output: 0 }, look = v => { for (const x of Array.isArray(v) ? v : [v]) { const u = x?.usageMetadata, w = x?.message?.usage || x?.response?.usage || x?.usage; const a = u ? whole(u.promptTokenCount) + whole(u.toolUsePromptTokenCount) : w ? whole(w.prompt_tokens ?? w.total_input_tokens ?? w.input_tokens) + whole(w.cache_creation_input_tokens) + whole(w.cache_read_input_tokens) : 0, b = u ? whole(u.candidatesTokenCount) + whole(u.thoughtsTokenCount) : w ? whole(w.completion_tokens ?? w.total_output_tokens ?? w.output_tokens) : 0; out.input = Math.max(out.input, a); out.output = Math.max(out.output, b); } };
  try { look(JSON.parse(text)); return out; } catch { /* in pieces */ } for (const line of String(text).split('\n')) if (line.startsWith('data:')) try { look(JSON.parse(line.slice(5))); } catch { /* the end mark */ } return out;
}
function start() {
  if (process.argv[2] === 'send' || globalThis.__golemCount) return; const c = globalThis.__golemCount = new Count(), base = process.env.CREW_AI_BASE; if (base) try { c.hosts = { ...HOSTS, [new URL(base).host]: 'gemini' }; } catch { /* not an address */ }
  c.watch(); try { c.turns(require('./ai').Ai); } catch { /* another version of the app: the requests themselves are still seen */ } try { c.begin(); } catch { /* the first request tries again */ } process.on('exit', () => c.save());
}
module.exports = { start, Count, tokens };
