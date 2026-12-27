'use strict';
// Offline mode: one switch, and everything in Golem that needs an AI asks a model on this PC instead of one on the internet.
// The model runs in Ollama (https://ollama.com), a free program the owner installs. Golem finds it, starts it, has it fetch a model after
// the owner's own press, and lets go of the memory again when offline mode ends. Which AI a request goes to is decided in src/main/ai/service.cjs.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn, execFile } = require('node:child_process');
const { localFetch } = require('./line.cjs'), { MODELS } = require('./models.cjs'), { clip } = require('../core/util.cjs');
const HERE = 'http://127.0.0.1:11434', SITE = 'https://ollama.com/download/windows', GB = 1e9, QUIET = 90e3;
// How Golem starts Ollama: nothing of its makers' online models, one model and one answer at a time, and a smaller working memory.
const ENV = { OLLAMA_NO_CLOUD: '1', OLLAMA_NUM_PARALLEL: '1', OLLAMA_MAX_LOADED_MODELS: '1', OLLAMA_FLASH_ATTENTION: '1', OLLAMA_KV_CACHE_TYPE: 'q8_0' };
// The providers' own addresses, and the ones that think about what they are sent. While offline, nothing in Golem reaches them, whoever asks.
const OUTSIDE = /(^|\.)(generativelanguage\.googleapis\.com|api\.anthropic\.com|api\.openai\.com|api\.x\.ai|api\.deepseek\.com|api\.groq\.com|openrouter\.ai|api\.supermemory\.ai|ollama\.com)$/i;
const guard = (ai, go) => (url, init) => { let host = ''; try { host = new URL(String(url?.url || url)).hostname; } catch { /* the request itself will say so */ } return ai().offline && OUTSIDE.test(host) ? Promise.reject(Object.assign(new Error('Offline mode is on, so Golem asks no AI on the internet.'), { code: 'private' })) : go(url, init); };

class Offline {
  constructor({ store, ai, audit, fetcher = localFetch, run = spawn, home = os.homedir(), programs = process.env.LOCALAPPDATA || '', windows = process.platform === 'win32', memory = () => ({ total: os.totalmem(), free: os.freemem() }), online = () => true, wait = ms => new Promise(r => setTimeout(r, ms)), now = Date.now }) {
    Object.assign(this, { store, ai, audit, fetcher, run, home, programs, windows, memory, online, wait, now }); this.listeners = new Set(); this.seen = { running: false, version: '', models: [], loaded: '' }; this.job = null; this.mine = null; this.disk = 0; this.eyes = new Map(); this.going = null; this.doing = '';
    ai.title = id => MODELS.find(m => m.id === id)?.name || id; ai.sees = model => this.sees(model); ai.fits = model => this.fits(model); ai.wake = signal => this.start(signal); ai.loaded = model => { this.seen.loaded = model; this.at = Date.now(); };
  }
  get base() { return (this.ai.local().base || HERE).replace(/\/+$/, ''); }
  emit() { const v = this.describe(); for (const fn of this.listeners) fn(v); return v; }
  saved() { return { fast: '', deep: '', ...this.store.get('offline', {}) }; }
  has(name) { return this.seen.models.find(m => m.name === name || m.name === name + ':latest'); }
  async ask(where, body, { signal, method = body ? 'POST' : 'GET', timeout = 5000 } = {}) {
    const r = await this.fetcher(this.base + where, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: timeout ? AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]) : signal });
    if (r.ok) return r; let why = ''; try { why = JSON.parse(await r.text()).error; } catch { /* it gave no reason */ } throw new Error(clip(String(why || `Ollama answered with error ${r.status}.`), 300));
  }
  // What is on this PC right now.
  async look() {
    let now = { running: false, version: '', models: this.seen.models, loaded: '' };
    try {
      const { version = '' } = await (await this.ask('/api/version')).json(), { models = [] } = await (await this.ask('/api/tags')).json(), ps = await (await this.ask('/api/ps')).json().catch(() => ({}));
      // One with a remote address runs on somebody else's computer, so it is not for offline mode.
      now = { running: true, version: String(version).slice(0, 20), models: models.filter(m => m?.name && !m.remote_host && !m.remote_model && m.size > 1e7).map(m => ({ name: String(m.name), size: m.size })), loaded: ps.models?.[0]?.name || '' };
    } catch { /* not there */ }
    this.seen = now; if (now.loaded) this.at = Date.now(); const { fast } = this.ai.local(), { deep } = this.saved(); if (now.running) for (const m of [fast, deep]) if (m && this.has(m) && !this.eyes.has(m)) try { const { capabilities } = await (await this.ask('/api/show', { model: m })).json(); if (Array.isArray(capabilities)) this.eyes.set(m, capabilities.includes('vision')); } catch { /* an older Ollama does not say */ }
    try { const s = await fs.promises.statfs(this.home); this.disk = s.bavail * s.bsize; } catch { this.disk = 0; } return this.emit();
  }
  program() { if (!this.windows || !this.programs) return ''; const exe = path.join(this.programs, 'Programs', 'Ollama', 'ollama.exe'); try { return fs.statSync(exe).isFile() ? exe : ''; } catch { return ''; } }
  // Whether a model can look at pictures. Ollama knows it of every model it has.
  sees(model) { return this.eyes.get(model) ?? MODELS.find(m => m.id === model)?.sees ?? true; }
  size(model) { return this.has(model)?.size || MODELS.find(m => m.id === model)?.size || 0; }
  // Enough free memory for this one? The one that is loaded already has its place.
  fits(model) { const s = this.size(model); return !!s && ((this.seen.loaded === model && Date.now() - (this.at || 0) < 9 * 60e3) || this.memory().free > s * 1.15 + 1.2 * GB); }
  describe() {
    const s = this.saved(), m = this.memory(), l = this.ai.local(), row = (id, more = {}) => ({ id, size: this.size(id), have: !!this.has(id), fits: this.fits(id), ...more });
    return { on: this.ai.offline, ready: !!l.fast && (!this.seen.running || !!this.has(l.fast)), running: this.seen.running, version: this.seen.version, program: !!this.program() || this.seen.running, site: SITE, fast: l.fast, deep: s.deep, memory: { total: m.total, free: m.free }, disk: this.disk, online: this.online(), doing: this.doing, job: this.job && { model: this.job.model, percent: this.job.percent, got: this.job.got, all: this.job.all, state: this.job.state, error: this.job.error },
      models: [...MODELS.map(x => row(x.id, { name: x.name, about: x.about, role: x.role, sees: !!x.sees, terms: x.terms, page: x.page })), ...this.seen.models.filter(x => !MODELS.some(y => y.id === x.name || y.id + ':latest' === x.name)).map(x => row(x.name, { name: x.name, about: 'You put this one in Ollama yourself.', role: '', own: true }))] };
  }
  // What it is busy with, for the button at the top. Empty when it is done.
  say(what) { if (this.doing !== what) { this.doing = what; this.emit(); } }
  // Ollama answers, or Golem starts it. Says plainly when it is not on this PC.
  async start(signal) {
    if ((await this.look()).running) return true; signal?.throwIfAborted(); const exe = this.program(); if (!exe) throw Object.assign(new Error('Ollama is not on this PC yet. Get it in Systems, Offline mode.'), { code: 'no-ollama' });
    if (this.going) this.say('Starting Ollama');
    if (!this.mine) { const p = this.mine = this.run(exe, ['serve'], { env: { ...process.env, ...ENV }, stdio: 'ignore', windowsHide: true }); p.once('exit', () => { if (this.mine === p) this.mine = null; }); p.once('error', () => { if (this.mine === p) this.mine = null; }); }
    // By the clock and not by tries: on Windows a try at an address where nobody answers can take seconds. When it closed itself, waiting longer does not help.
    const p = this.mine, till = this.now() + 40e3; for (let ended = 0; this.now() < till && ended < 4; ended += this.mine !== p) { signal?.throwIfAborted(); await this.wait(500); if ((await this.look()).running) return true; }
    signal?.throwIfAborted(); throw Object.assign(new Error('Ollama did not start. Open Ollama from the Start menu, then try again.'), { code: 'no-start' });
  }
  // Fetches a model. Ollama checks every piece it gets, and carries on where it stopped when it is started again.
  async get(model) {
    if (this.job && !this.job.error) throw new Error('A download is running already.'); const known = MODELS.find(m => m.id === model); if (!known) throw new Error('Golem does not offer that model.');
    await this.start(); if (this.has(model)) { this.choose({ [known.role === 'deep' ? 'deep' : 'fast']: model }); return this.emit(); } if (this.disk && this.disk < known.size + 3 * GB) throw new Error(`This model needs ${(known.size / GB).toFixed(1)} GB, and there is not enough free space on this PC.`);
    const job = this.job = { model, percent: 0, got: 0, all: known.size, state: 'starting', error: '', stop: new AbortController() }; this.emit(); this.audit.add({ actor: 'owner', action: 'Offline model download started', target: model });
    job.done = this.pull(job, known).then(() => { this.job = null; }, e => { if (job.stop.signal.aborted && !job.late) this.job = null; else job.error = job.late ? 'The download stopped moving. Check the internet and press Get again; it carries on from here.' : e.message; }).then(() => this.look()); return this.describe();
  }
  async pull(job, known) {
    const parts = new Map(); let timer = null, shown = 0; const alive = () => { clearTimeout(timer); timer = setTimeout(() => { job.late = true; job.stop.abort(); }, QUIET); }; alive();
    try {
      const r = await this.ask('/api/pull', { model: job.model, stream: true }, { signal: job.stop.signal, timeout: 0 }), reader = r.body.getReader(), dec = new TextDecoder(); let rest = '', ok = false;
      const read = line => { if (!line.trim()) return; const x = JSON.parse(line); if (x.error) throw new Error(/no such host|dial tcp|connection|timeout|lookup/i.test(x.error) ? 'Golem could not reach the place where the models are. Check the internet.' : clip(String(x.error), 300)); alive(); if (x.status === 'success') ok = true; job.state = /verif|writing|removing/.test(x.status || '') ? 'checking' : 'loading'; if (x.digest && x.total) parts.set(x.digest, [x.completed || 0, x.total]); const sum = i => [...parts.values()].reduce((n, p) => n + p[i], 0); job.got = sum(0); job.all = Math.max(sum(1), known.size); job.percent = Math.min(99, Math.floor(job.got / job.all * 100)); if (Date.now() - shown > 500) { shown = Date.now(); this.emit(); } };
      for (;;) { const { value, done } = await reader.read(); rest += dec.decode(value || new Uint8Array(), { stream: !done }); const lines = rest.split('\n'); rest = lines.pop(); lines.forEach(read); if (done) { read(rest); break; } }
      if (!ok) throw new Error('The download ended too early. Press Get again; it carries on from here.');
    } finally { clearTimeout(timer); }
    await this.look(); this.choose({ [known.role === 'deep' ? 'deep' : 'fast']: job.model }); this.audit.add({ actor: 'golem', action: 'Offline model is ready', target: job.model });
  }
  async cancel() { const j = this.job; if (!j) return this.describe(); j.stop.abort(); await j.done; this.job = null; return this.emit(); }
  async remove(model) {
    if (!this.has(model)) throw new Error('That model is not on this PC.'); if (this.ai.offline && model === this.ai.local().fast) throw new Error('Golem is using this one. Pick another one or turn offline mode off first.');
    await this.ask('/api/delete', { model }, { method: 'DELETE', timeout: 30000 }); const s = this.saved(); this.store.set('offline', { ...s, fast: s.fast === model ? '' : s.fast, deep: s.deep === model ? '' : s.deep }); this.audit.add({ actor: 'owner', action: 'Offline model removed', target: model }); return this.look();
  }
  // fast: the one that answers. deep: the one for bigger jobs; empty for none.
  choose(patch) { const s = this.saved(); for (const k of ['fast', 'deep']) if (patch[k] !== undefined) { if (patch[k] && !this.has(patch[k])) throw new Error('That model is not on this PC yet.'); s[k] = patch[k]; } this.store.set('offline', s); return this.emit(); }
  // On: Ollama has to answer and a model has to be there before anything changes, so a switch that fails leaves Golem online.
  // Off while it is still being switched on stops that.
  async turn(on) {
    if (this.going) { const g = this.going; if (on) return g.done; g.stop.abort(Object.assign(new Error('Stopped. Golem stays online.'), { code: 'stopped' })); await g.done.catch(() => {}); if (!this.ai.offline) return this.describe(); }
    if (!on) { this.ai.save({ privateMode: false }); this.turned?.(false); this.audit.add({ actor: 'owner', action: 'Offline mode switched off' }); this.say(''); await this.rest(); return this.look(); }
    const g = this.going = { stop: new AbortController() }; g.done = this.on(g.stop.signal).finally(() => { this.going = null; }); return g.done;
  }
  async on(signal) {
    try {
      if (!this.ai.offline) {
        this.say('Looking for the model'); await Promise.race([this.start(signal), new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }))]); // a stop counts at once, also while Ollama does not answer
        let { fast } = this.ai.local(); signal.throwIfAborted();
        // The one that was chosen is gone, or none was: another one that is on this PC does as well.
        if (!fast || !this.has(fast)) { fast = (MODELS.find(m => m.role === 'fast' && this.has(m.id)) || MODELS.find(m => this.has(m.id)))?.id || ''; if (!fast) throw Object.assign(new Error(this.seen.models.length ? 'Choose first which of the models on this PC should answer.' : 'Offline mode needs a model on this PC first.'), { code: 'no-model' }); this.choose({ fast, ...(this.saved().deep === fast ? { deep: '' } : {}) }); }
      }
      this.ai.save({ privateMode: true }); this.turned?.(true); this.audit.add({ actor: 'owner', action: 'Offline mode switched on', target: this.ai.local().fast }); this.warm(); return await this.look();
    } catch (e) { this.audit.add({ actor: 'owner', action: 'Offline mode did not switch on', outcome: 'failed', detail: clip(e.message, 200) }); this.say(''); if (e.code === 'stopped' && !this.job) this.end(); throw e; }
  }
  // Puts the model into memory now, so the first answer does not wait for it.
  warm() { const { fast } = this.ai.local(); if (!fast || this.seen.loaded === fast) { this.say(''); return; } this.say('Loading the model'); this.ask('/api/generate', { model: fast, keep_alive: '10m', options: { num_ctx: 8192 } }, { timeout: 120000 }).catch(() => {}).then(() => { this.say(''); return this.look(); }).catch(() => {}); }
  // Lets go of the memory. An Ollama that Golem started ends with it; one the owner started stays.
  async rest() { if (this.seen.loaded) await this.ask('/api/generate', { model: this.seen.loaded, keep_alive: 0 }).catch(() => {}); if (!this.job) this.end(); }
  end() { const p = this.mine; this.mine = null; if (!p?.pid) return; if (this.windows) execFile('taskkill', ['/T', '/F', '/PID', String(p.pid)], { windowsHide: true }, () => {}); else p.kill(); }
}
module.exports = { Offline, guard, OUTSIDE, ENV };
