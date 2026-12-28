'use strict';
// Picks the provider, adds the key, and runs requests. Callers never see the key.
const { SPECS, ProviderError, chat, models, checkKey, resolve } = require('./providers.cjs');
const { newId } = require('../core/util.cjs'), { fit } = require('../offline/kit.cjs'), { localFetch, Line } = require('../offline/line.cjs');
const ROOM = 8192, ANSWER = 1800, MAKING = { room: 16384, answer: 6000 }, // making: a whole page has to fit, both to read and to write
  SLOW = 20 * 60e3, KEEP = '10m'; // how much the model on this PC holds, what is kept free for its answer, and how long it may take
// Ollama also offers models that run on its makers' computers, under the same address on this PC. Their names end in "cloud".
const NO_MODEL = 'Offline mode is on, but there is no model on this PC yet. Get one in Systems, Offline mode, or turn offline mode off.';
// Some models write their thoughts into the answer. The owner asked for the answer.
const quiet = t => String(t || '').replace(/^\s*<think>[\s\S]*?(<\/think>\s*|$)/, '');
const FAR = /(^|[:-])cloud$/i;

class AI {
  constructor({ store, vault, audit, fetcher }) { this.store = store; this.vault = vault; this.audit = audit; this.fetcher = fetcher || ((...a) => fetch(...a)); this.near = fetcher || localFetch; this.line = new Line(); this.fits = () => false; this.sees = () => true; this.wake = null; this.running = new Map(); this.used = null; this.copilot = null; }
  // What the owner chose for when Golem is online.
  own() { const v = this.store.get('ai', {}); return { provider: SPECS[v.provider] && !SPECS[v.provider].code ? v.provider : '', model: v.model || '', base: v.base || '', privateMode: !!v.privateMode }; }
  // Offline mode: everything that needs an AI gets the model on this PC, and nothing goes to an AI on the internet.
  get offline() { return !!this.store.get('ai', {}).privateMode; }
  // The models for offline mode. fast: for everything. deep: for bigger jobs, when there is enough free memory.
  local() { const v = this.store.get('offline', {}), own = this.own(), mine = own.provider === 'ollama' && !FAR.test(own.model); return { fast: v.fast || (mine ? own.model : ''), deep: v.deep || '', base: mine && /^http:\/\/(localhost|127(\.\d{1,3}){3}|\[::1\])(:|\/|$)/i.test(own.base) ? own.base : this.here || '' }; }
  settings() { const own = this.own(); if (!own.privateMode) return own; const l = this.local(); return { provider: 'ollama', model: l.fast, base: l.base, privateMode: true }; }
  describe() {
    const st = this.settings(), own = this.own();
    return { ...st, own: { provider: own.provider, model: own.model, base: own.base }, ready: this.ready(), providers: Object.entries(SPECS).filter(([, x]) => !x.code).map(([id, x]) => ({ id, label: x.label, note: x.note, needsKey: x.needsKey, local: !!x.local, model: x.model, hasKey: this.vault.has(id) })) };
  }
  // use: another provider than Golem's own for one request, { provider, model }. Offline that can only be another model on this PC.
  config(use) {
    const st = this.settings();
    if (st.privateMode) { const model = use?.provider === 'ollama' && use.model ? use.model : st.model; return { provider: 'ollama', model: FAR.test(model) ? '' : model, base: st.base, key: '' }; }
    if (use) return { provider: use.provider, model: use.model || SPECS[use.provider]?.model || '', base: st.provider === use.provider ? st.base : '', key: this.vault.get(use.provider) };
    return { provider: st.provider, model: st.model || SPECS[st.provider]?.model || '', base: st.base, key: st.provider ? this.vault.get(st.provider) : '' };
  }
  ready() { try { const c = this.config(); resolve(c); return !!c.model; } catch { return false; } }
  // Why nothing can be asked, in words for the owner.
  missing(otherwise = 'Choose an AI provider in Systems first.') { return this.offline ? NO_MODEL : otherwise; }
  hears() { const st = this.settings(); return !!SPECS[st.provider]?.audio && this.ready(); }
  isLocal(use) { return this.offline || !!SPECS[(use || this.settings()).provider]?.local; }
  // Asks a provider on the internet whether a key works, so not while offline.
  async checkKey(provider, key) { if (this.offline) throw new ProviderError('Offline mode is on, so Golem cannot check a key on the internet.', 'private'); return checkKey({ provider, key: String(key).trim() }, AbortSignal.timeout(15000), this.fetcher); }
  save({ provider, model, base, privateMode }) {
    if (provider && !SPECS[provider]) throw new Error('Unknown provider.'); if (SPECS[provider]?.code) throw new Error(`${SPECS[provider].label} is only for the Development agents.`);
    const st = this.own();
    this.store.set('ai', { provider: provider ?? st.provider, model: model ?? st.model, base: base ?? st.base, privateMode: privateMode ?? st.privateMode });
    if (this.offline) this.copilot?.end(); // it runs on the internet
    if (provider !== undefined || model !== undefined || base !== undefined) this.audit.add({ actor: 'owner', action: 'AI provider set', target: SPECS[provider ?? st.provider]?.label || 'none', detail: model ?? st.model });
  }
  setKey(provider, key) {
    if (!SPECS[provider] || SPECS[provider].code) throw new Error('Unknown provider.');
    const k = String(key || '').trim();
    if (!k) { this.vault.delete(provider); this.audit.add({ actor: 'owner', action: 'API key removed', target: SPECS[provider].label }); return; }
    if (/\s/.test(k) || k.length > 400) throw new Error('That does not look like an API key.');
    this.vault.set(provider, k, { label: SPECS[provider].label }); this.audit.add({ actor: 'owner', action: 'API key saved', target: SPECS[provider].label });
  }
  models(signal, use) { if (use?.provider === 'copilot') { if (this.offline) throw new ProviderError('Offline mode is on, and Copilot runs on the internet.', 'private'); return this.copilot.models(); } return models(this.config(use), signal || AbortSignal.timeout(15000), this.offline ? this.near : this.fetcher).then(l => this.offline ? l.filter(m => !FAR.test(m)) : l); }
  // from: which part of Golem or which agent asks, for the Usage page.
  from(name) { return { chat: (m, o) => this.chat(m, { ...o, from: name }), json: (m, o) => this.json(m, { ...o, from: name }) }; }
  // onStart: called before every request that is really sent, so a caller can count them and stop at a limit.
  // front: the owner is waiting for this one, so offline it goes before work in the background.
  async chat(messages, { signal, onText, onStart, use, from = '', timeout = 180000, front = false, making = false, ...options } = {}) {
    const near = this.offline, config = this.config(use);
    if (near) {
      if (!config.model) throw new ProviderError(NO_MODEL, 'private');
      if (messages.some(m => m.audio)) throw new ProviderError('The model on this PC cannot listen to sound.', 'private');
      // A picture goes to the other model when that one can see and there is memory for it.
      if (messages.some(m => m.images?.length) && !this.sees(config.model)) { const { deep } = this.local(); if (deep && deep !== config.model && this.sees(deep) && this.fits(deep)) config.model = deep; }
      if (!this.sees(config.model)) messages = messages.map(m => m.images?.length ? { ...m, images: undefined, content: `${m.content || ''}\n[A picture came with this. The model on this PC cannot look at pictures. Tell the owner so, and ask them to describe it.]` } : m);
      const big = !!this.local().deep && config.model === this.local().deep, room = making ? MAKING.room : big ? ROOM * 1.5 : ROOM, most = options.maxTokens || (making ? MAKING.answer : big ? ANSWER * 2 : ANSWER); messages = fit(messages, options.tools, room - most); options = { ...options, maxTokens: most, local: { num_ctx: room, temperature: options.json ? 0.1 : 0.3, keep: KEEP, think: false } }; timeout = SLOW;
    }
    onStart?.(); const id = newId('r'), ctl = new AbortController(), late = () => ctl.abort(new ProviderError('The AI took too long to answer.', 'timeout')); let timer = near ? null : setTimeout(late, timeout), mine = false;
    const stop = () => ctl.abort(signal.reason); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true });
    this.running.set(id, ctl);
    try { if (near) { await this.line.turn(front, ctl.signal); mine = true; timer = setTimeout(late, timeout); } const go = () => config.provider === 'copilot' ? this.copilot.chat(config, messages, { ...options, signal: ctl.signal, onText }) : chat(config, messages, { ...options, signal: ctl.signal, onText: near && onText ? t => onText(quiet(t)) : onText, fetcher: near ? this.near : this.fetcher }), r = await go().catch(async e => {
      if (near && e.code === 'empty') { messages = [...messages, { role: 'user', content: 'Answer now, in words.' }]; options.tools = undefined; return go().catch(x => { throw x.code === 'empty' ? new ProviderError('The model on this PC gave no answer. Ask it in smaller steps, or again when you are back online.', 'empty') : x; }); }
      if (!near || e.code !== 'network' || !this.wake) throw e; await this.wake(ctl.signal); return go(); }); if (near) { r.text = quiet(r.text); this.loaded?.(config.model); } this.used?.(config.provider, { ...r.usage, from, model: config.model }); r.asked = { here: near || (!!SPECS[config.provider]?.local && !FAR.test(config.model)), model: this.title?.(config.model) || config.model }; return r; }
    catch (e) { if (e.code === 'limit') this.used?.(config.provider, { limited: true, from, model: config.model, max: e.max }); if (ctl.signal.aborted) throw ctl.signal.reason instanceof Error ? ctl.signal.reason : Object.assign(new Error('Stopped.'), { name: 'AbortError' }); throw e; }
    finally { if (mine) this.line.done(); clearTimeout(timer); signal?.removeEventListener('abort', stop); this.running.delete(id); }
  }
  // One request that must come back as JSON. Retries once when the reply cannot be read. send: another way to ask, such as the boost.
  async json(messages, { send, ...options } = {}) {
    let last;
    for (let i = 0; i < 2; i++) {
      const r = await (send || ((m, o) => this.chat(m, o)))(i ? [...messages, { role: 'user', content: 'Reply again with valid JSON only. No other text.' }] : messages, { ...options, json: true });
      const t = r.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      try { return JSON.parse(t); } catch { const m = t.match(/[[{][\s\S]*[\]}]/); try { if (m) return JSON.parse(m[0]); } catch { /* try again */ } last = t; }
    }
    throw new ProviderError('The AI did not answer in the format Golem needed. Try again, or pick another model.' + (last ? '' : ''), 'json');
  }
}
module.exports = { AI, FAR };
