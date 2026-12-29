'use strict';
// Texting with High John, and live video calls with High John, Tutor bot or Chronos. Both come from a small worker in the owner's own Cloudflare account
// (john-worker.js and live-worker.js, with the call page in live/), so they also work while this PC is off. Golem sets it up, tells it what is due and planned, and fetches the conversation. The keys are kept in the vault.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { upload, undeploy } = require('../phone/link.cjs'), { nowIso, clip, localDate, addDays, newId } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs'), { openTasks } = require('../core/golem-actions.cjs'), { noticeFacts } = require('../knowledge/memory.cjs');
const SENDBLUE = 'https://api.sendblue.com', GEMINI = 'https://generativelanguage.googleapis.com/v1beta', SECRET = 'high-john-texts', BOOK = 'texts', MODEL = 'gemini-3.5-flash-lite', LIVE = 'gemini-3.8-live', HELPER = 12, KEEP = 300, FRESH = 36e5, MOST = 20;
const SHARES = { school: ['Schoolwork', 'What is due in the next two weeks and whether it is turned in. No grades'], calendar: ['Calendar', 'The next seven days: title, time and place'], tasks: ['Tasks', 'What is open in your planner for the next two weeks'], work: ['Projects and research notes', 'For calls with Chronos: your projects with their goals, and the research notes you kept'],
  ask: ['Look things up in Golem', 'When you text something that is not in the copy, High John says "Give me a moment.", asks Golem on this PC and its agents, and texts you the answer. That can be a grade, a project or something from the web. He can also email it to you: "email me my homework list". Eshu sends it, only to your own address. Golem has to be open. It may be locked or frozen'], mail: ['Email in those answers', 'He may also look in your email then, and text you what it says'],
  golem: ['How Golem works', 'So High John and Chronos can answer questions about Golem itself: its pages, settings, agents and files, and what is switched off or did not work last. No names, nothing you wrote, no keys'] };
// Off until the owner switches it on, because it is more than what is due.
const LATER = ['work', 'mail'], shared = (b, id) => LATER.includes(id) ? b.shares[id] === true : b.shares[id] !== false;
const CALLED = { john: 'High John', tutor: 'Tutor bot', chronos: 'Chronos' };
// The male voices that Gemini has, for Tutor bot. Google gives each a word and nothing about age or where somebody comes from. Algenib is first: the owner asked for
// an older African American man, Google calls it gravelly, and the rest of that is in what Tutor bot is told on a call.
const VOICES = [['Algenib', 'Deep and rough'], ['Schedar', 'Calm and even'], ['Umbriel', 'Easy-going'], ['Algieba', 'Smooth'], ['Enceladus', 'Soft and breathy'], ['Iapetus', 'Clear'], ['Achird', 'Friendly'], ['Zubenelgenubi', 'Casual'], ['Sadaltager', 'Knowing'], ['Rasalgethi', 'Informative'], ['Charon', 'Informative, the voice of High John'], ['Alnilam', 'Firm'], ['Orus', 'Firm'], ['Puck', 'Upbeat'], ['Sadachbia', 'Lively'], ['Fenrir', 'Excitable']];
const SAMPLE = 'Hi, I am Tutor bot. Show me the problem, and we will take it one step at a time. Et si tu veux, on peut aussi parler français ensemble.', SPEECH = 'gemini-3.8-flash-lite-tts';
// How long a question from a text may take here, and how long the line to the helper may stay silent before a new one is made.
const LOOKING = 4 * 60e3, SILENT = 150e3;
// American numbers may be typed any way. Everything else needs the + and the country.
function number(text, what) { const t = String(text || '').trim(), d = t.replace(/\D/g, ''), n = t.startsWith('+') ? '+' + d : d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : ''; if (!/^\+[1-9]\d{9,14}$/.test(n)) throw new Error(`${what} does not look right. Write it like (555) 123-4567, or with + and the country.`); return n; }
// What Google asks for a million tokens on its paid plan (aistudio.google.com/docs/pricing, December 2026). Only for the estimate that Golem shows.
const PRICE = { 'in:audio': 3, 'in:video': 1, 'in:text': 0.75, 'out:audio': 12, 'out:text': 4.5 }, dollars = use => Object.entries(PRICE).reduce((n, [k, p]) => n + (use?.[k] || 0) / 1e6 * p, 0);
// The helper as one file: the texts, the calls, and the call page with its files inside.
function helper() {
  const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), js = 'text/javascript; charset=utf-8', page = { '/live': ['text/html; charset=utf-8', read('live/index.html')], '/live/live.css': ['text/css; charset=utf-8', read('live/live.css')], '/live/live.js': [js, read('live/live.js')], '/live/track.js': [js, read('live/track.js')], '/live/ear.js': [js, read('live/ear.js')], '/live/mic.js': [js, read('../../renderer/shell/js/recorder.js')] };
  // The figure of the agent on a call. A device keeps these files, and only asks whether they are still the same: the third thing is their mark.
  for (const dir of ['figure', 'figure/acts']) for (const f of fs.readdirSync(path.join(__dirname, 'live', dir)).filter(f => /\.(?:js|txt)$/.test(f)).sort()) { const text = read(`live/${dir}/${f}`); page[`/live/${dir}/${f}`] = [f.endsWith('.js') ? js : 'text/plain; charset=utf-8', text, `"${crypto.createHash('sha256').update(text).digest('hex').slice(0, 16)}"`]; }
  return read('john-worker.js').replace(/^\/\/ LIVE: .*$/m, () => read('remind-worker.js') + read('../school/algebra.cjs').replace(/^'use strict';$/m, '').replace(/^module\.exports = .*$/m, '') + read('../know/find.cjs').replace(/^'use strict';$/m, 'const golemKnow = (() => {').replace(/^module\.exports = .*$/m, 'return { answer };\n})();\n') + read('live-worker.js').replace('PAGE = {};', () => `PAGE = ${JSON.stringify(page)};`));
}
const hosts = rows => [...new Set(rows.map(x => { try { return new URL(x).host; } catch { return ''; } }).filter(Boolean))];

class Texts {
  constructor({ store, vault, audit, notices, records, prefs, permissions, school, calendar, calls = null, fetcher = (...a) => fetch(...a), base = {}, now = () => new Date(), wait = ms => new Promise(r => setTimeout(r, ms)), socket = (url, headers) => new WebSocket(url, { headers }) }) { Object.assign(this, { store, vault, audit, notices, records, prefs, permissions, school, calendar, calls, fetcher, base: { sendblue: SENDBLUE, gemini: GEMINI, ...base }, now, wait, socket }); this.listeners = new Set(); this.busy = null; this.memo = null; this.learn = null; this.far = null; this.work = null; this.recall = null; this.answer = null; this.email = null; this.know = null; this.doing = null; this.replies = []; this.looking = new Map(); this.line = null; this.used = null; }
  emit() { for (const fn of this.listeners) fn(); }
  // tone: the voice was chosen after the owner asked for an older one on Dec 26, 2026. The one from before that is replaced once.
  book() { const kept = this.store.get(BOOK, {}); return { shares: { school: true, calendar: true, tasks: true }, log: [], got: 0, checked: '', sent: '', error: '', bad: '', others: { n: 0 }, ...kept, ...(kept.tone ? {} : { voice: VOICES[0][0], tone: 1 }) }; }
  save(v) { this.store.set(BOOK, { ...this.book(), ...v }); this.emit(); }
  secret() { try { return JSON.parse(this.vault.get(SECRET)); } catch { return null; } }
  get on() { return this.vault.has(SECRET); }
  describe() { const b = this.book(), s = this.secret(), l = b.live; return { on: !!s, texting: !!s?.sbId, calls: s && l ? { phones: l.phones || [], left: Math.floor((l.left || 0) / 60), busy: !!l.busy, minutes: Math.round((l.use?.sec || 0) / 60), cost: dollars(l.use), month: l.month || '' } : null, old: !!s && !!b.helper && b.helper < HELPER, helper: s ? b.helper || 0 : 0, held: s ? b.held || null : null, marks: s ? b.marks || null : null, reminders: s && !b.error ? b.reminders || [] : [], line: s?.line || '', owner: s?.owner || '', hasKeys: !!s?.sbId, gemini: this.vault.has('gemini'), live: !!b.checked && !b.error, checked: b.checked, sent: b.sent, error: b.error, bad: b.bad, others: b.others, elsewhere: b.elsewhere || [], shares: Object.entries(SHARES).map(([id, [label, about]]) => ({ id, label, about, on: shared(b, id) })), log: b.log.slice(-100), voice: b.voice, voices: VOICES.map(([id, about]) => ({ id, about })) }; }

  // What the helper sent to Gemini by itself, for the Usage page, in the same form as Golem's own count. Each helper brings its whole list every time,
  // so its days are replaced and never added up. counts: an older helper does not count yet.
  tallies(t) { const id = String(t?.id || ''); if (!/^[\w-]{8,60}$/.test(id) || !t.days || typeof t.days !== 'object') return {}; const n = v => Number.isFinite(v) && v > 0 ? Math.round(v) : 0, days = Object.fromEntries(Object.entries(t.days).filter(([d]) => /^\d{4}-\d\d-\d\d$/.test(d)).slice(-40).map(([d, rows]) => [d, Object.fromEntries(Object.entries(rows || {}).slice(0, 40).map(([k, r]) => [clip(k, 120), [0, 1, 2, 3].map(i => n(r?.[i]))]))])); return { tallies: Object.fromEntries([...Object.entries(this.book().tallies || {}).filter(([k]) => k !== id), [id, days]].slice(-4)) }; }
  online() {
    const b = this.book(), out = {}; for (const days of Object.values(b.tallies || {})) for (const [day, rows] of Object.entries(days)) { const g = (out[day] ||= { gemini: { requests: 0, input: 0, output: 0, limited: 0, by: {}, models: {} } }).gemini; for (const [k, [requests, input, output, limited]] of Object.entries(rows)) { const at = k.lastIndexOf('|'), add = (list, name) => { const x = list[name] ||= { requests: 0, tokens: 0, limited: 0 }; x.requests += requests; x.tokens += input + output; x.limited += limited; }; g.requests += requests; g.input += input; g.output += output; g.limited += limited; add(g.by, k.slice(0, at)); if (k.slice(at + 1)) add(g.models, k.slice(at + 1)); } }
    return { on: this.on, counts: !b.helper || !!b.counts, days: out };
  }

  // ---- Sendblue ----
  async blue(what, { method = 'GET', body, keys = this.secret() } = {}) {
    let r, d; try { r = await this.fetcher(`${this.base.sendblue}/api/${what}`, { method, redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'sb-api-key-id': keys.sbId, 'sb-api-secret-key': keys.sbSecret, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); d = await r.json().catch(() => ({})); } catch { throw new Error('Sendblue could not be reached.'); }
    if (!r.ok || ['ERROR', 'DECLINED'].includes(d.status)) throw new Error(r.status === 401 || r.status === 403 ? 'Sendblue did not accept the keys. Copy both again from its dashboard.' : 'Sendblue said: ' + clip(String(d.error_reason || d.error_message || d.message || r.status), 200)); return d;
  }
  // Where Sendblue already passes incoming texts on to.
  async hooks(keys) { const d = await this.blue('account/webhooks', { keys }), l = d.webhooks?.receive || d.data?.receive || d.receive || []; return [].concat(l).map(x => typeof x === 'string' ? x : x?.url).filter(Boolean); }

  // ---- setting up ----
  // The Cloudflare token is used here once and never kept. Left empty, the Sendblue keys stay the ones from before. With nothing of Sendblue
  // at all, only the video calls are set up.
  async setup({ token, id = '', secret = '', line = '', owner = '', doing }) {
    const old = this.secret(), keys = { sbId: id.trim() || old?.sbId, sbSecret: secret.trim() || old?.sbSecret }, texting = !!(keys.sbId || keys.sbSecret || line.trim() || owner.trim()); if (texting && (!keys.sbId || !keys.sbSecret)) throw new Error('Paste both Sendblue keys. For video calls without texting, leave everything about Sendblue empty.'); const mine = texting ? number(owner, 'Your own number') : '', its = texting ? number(line, 'The Sendblue number') : ''; if (texting && mine === its) throw new Error('Your own number and the Sendblue number cannot be the same.');
    if (!this.vault.has('gemini')) throw new Error('High John answers with Gemini. Add your Gemini key in Systems, AI first.'); const had = texting ? await this.hooks(keys) : [];
    const name = old?.name || 'golem-john-' + crypto.randomBytes(5).toString('hex'), pc = crypto.randomBytes(32).toString('base64url'), hook = crypto.randomBytes(32).toString('base64url'), hide = (n, text) => ({ type: 'secret_text', name: n, text });
    const url = await upload(token, { name, first: !old, code: helper(), room: 'John', bindings: [{ type: 'plain_text', name: 'MODEL', text: MODEL }, { type: 'plain_text', name: 'LIVE', text: LIVE }, { type: 'plain_text', name: 'SENDBLUE', text: this.base.sendblue }, { type: 'plain_text', name: 'GEMINI', text: this.base.gemini }, hide('PC', crypto.createHash('sha256').update(pc).digest('hex')), hide('AI_KEY', this.vault.get('gemini')), ...(texting ? [hide('HOOK', hook), hide('OWNER', mine), hide('LINE', its), hide('SB_ID', keys.sbId), hide('SB_SECRET', keys.sbSecret)] : [])] }, this.fetcher);
    this.vault.set(SECRET, JSON.stringify({ name, url, token: pc, line: its, owner: mine, ...(texting ? keys : {}) }), { label: 'Texting with High John' }); const to = url + '/text';
    if (texting && had.includes(to)) await this.blue('account/webhooks', { method: 'DELETE', body: { webhooks: [to], type: 'receive' } }); if (texting) await this.blue('account/webhooks', { method: 'POST', body: { webhooks: [{ url: to, secret: hook }], type: 'receive' } });
    if (doing !== undefined) this.doing?.setOn(texting && doing); this.audit.add({ actor: 'owner', action: texting ? 'Texting and video calls with High John set up' : 'Video calls with High John set up' }); this.save({ error: '', bad: '', sent: '', stamp: '', memo: '', guide: '', elsewhere: hosts(had.filter(x => x !== to)) });
    for (let i = 0; i < 12; i++) { if (await this.sync().catch(() => false)) { if (this.memo?.() || this.doing?.on) await this.sync().catch(() => {}); break; } await this.wait(5000); } return this.describe(); // a new address at Cloudflare can take a minute
  }
  // Everything that Golem put online goes away again: the worker with its copy, and the way from Sendblue to it.
  async remove(token) {
    const s = this.secret(); if (!s) return this.describe(); await undeploy(token, s.name, this.fetcher).catch(e => { if (e.status !== 404) throw e; }); let left = ''; if (s.sbId) try { await this.blue('account/webhooks', { method: 'DELETE', body: { webhooks: [s.url + '/text'], type: 'receive' } }); } catch (e) { left = e.message; }
    this.hush(); this.replies = []; this.vault.delete(SECRET); this.save({ got: 0, checked: '', sent: '', stamp: '', memo: '', guide: '', error: '', bad: '', elsewhere: [], others: { n: 0 }, live: null, helper: 0 }); this.audit.add({ actor: 'owner', action: 'Texting with High John removed' }); if (left) throw new Error(`High John is offline now. Sendblue still has the old address: ${left} You can remove it in Sendblue's dashboard.`); return this.describe();
  }
  shown(b = this.book()) { return Object.fromEntries(['school', 'calendar', 'tasks', 'work', 'mail'].map(k => [k, shared(b, k)])); }
  share(id, on) { if (!Object.hasOwn(SHARES, id)) throw new Error('There is no such choice.'); this.save({ shares: { ...this.book().shares, [id]: on }, stamp: '' }); this.audit.add({ actor: 'owner', action: 'What High John knows by text changed', target: SHARES[id][0], detail: on ? 'On' : 'Off' }); }

  // ---- how Tutor bot sounds ----
  setVoice(name) { if (!VOICES.some(v => v[0] === name)) throw new Error('There is no such voice.'); this.save({ voice: name, stamp: '' }); this.audit.add({ actor: 'owner', action: 'Voice of Tutor bot chosen', target: name }); }
  // A few seconds of a voice, in English and French. Gemini says it once; after that it is played from this PC.
  async sample(name) {
    const kept = this.store.get('voice-' + name.toLowerCase()); if (kept) return kept; const key = this.vault.get('gemini'); if (!key) throw new Error('Add your Gemini key in Systems, AI first.');
    let r, d; try { r = await this.fetcher(`${this.base.gemini}/interactions`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(40000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ model: SPEECH, input: [{ type: 'user_input', content: [{ type: 'text', text: SAMPLE }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: name }] } }) }); d = await r.json().catch(() => ({})); } catch { throw new Error('Gemini could not be reached.'); } if (r.ok || r.status === 429) this.used?.('gemini', { input: d.usage?.total_input_tokens || 0, output: d.usage?.total_output_tokens || 0, from: 'Voice samples', model: SPEECH, limited: r.status === 429 });
    if (!r.ok) throw new Error(r.status === 429 ? 'Gemini has reached its limit for voices for now. Try again later.' : 'Gemini could not say this sample: ' + clip(String(d.error?.message || r.status).split(key).join('[key]'), 160)); const wav = (d.steps || d.outputs || []).flatMap(x => x.content || [x]).filter(c => c.type === 'audio' && typeof c.data === 'string').at(-1)?.data || '';
    if (!wav.startsWith('UklGR') || wav.length > 3_000_000) throw new Error('Gemini sent no sound.'); this.store.set('voice-' + name.toLowerCase(), wav); return wav;
  }

  // ---- what High John knows while the PC is off ----
  plans() {
    const b = this.book(), now = this.now(), today = localDate(now), end = localDate(addDays(now, 14)), week = localDate(addDays(now, 7)), out = [], add = (title, rows) => out.push(`${title}:\n${rows.length ? rows.map(r => '- ' + clip(r.filter(Boolean).join(', ').replace(/\s+/g, ' '), 300)).join('\n') : '- Nothing'}`), from = localDate(addDays(now, -7)), how = a => ({ in: 'turned in', graded: 'turned in and graded', excused: 'excused', said: 'ticked off by the owner, but Canvas does not say that it is turned in' })[a.turned?.state] || (a.done ? 'done' : a.turned?.by === 'Canvas' ? 'Canvas shows nothing turned in' : 'not ticked off') + (a.late ? ', past due' : '');
    if (shared(b, 'school')) add(`Schoolwork${this.school().readNote() ? ` (${this.school().readNote()})` : ''}`, this.school().assignments().filter(a => a.due && a.due.slice(0, 10) >= from && a.due.slice(0, 10) <= end).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 60).map(a => [a.title, a.course, 'due ' + a.due.replace('T23:59', '').replace('T', ' '), how(a)]));
    const copy = this.school()?.copies(); if (shared(b, 'calendar')) add('Calendar', (this.calendar()?.saved().events || []).filter(e => e.day >= today && e.day <= week && !copy?.(e)).sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || ''))).slice(0, 80).map(e => [e.title, e.day, e.allDay || !e.time ? 'all day' : e.time + (e.end ? ' to ' + e.end : ''), e.place]));
    if (shared(b, 'tasks')) add('Planner', openTasks(this.records, 14, now).slice(0, 60).map(t => [t.title, t.date, t.time, t.overdue && 'overdue'])); return scrub(out.join('\n\n')).slice(0, 50000);
  }
  // Sends what changed and fetches what was said. True when the worker answered.
  sync() { return this.busy ||= this.talk().finally(() => { this.busy = null; }); }
  async talk() {
    const s = this.secret(); if (!s || this.permissions.settings().paused) return false; // Memory goes only to a helper that knows what to do with it, and only while its switch is on. null takes it away again.
    const b = this.book(), memo = b.helper >= 4 ? this.memo?.() || null : null, print = memo ? crypto.createHash('sha256').update(JSON.stringify(memo)).digest('hex') : '', change = b.helper >= 4 && print !== (b.memo || ''), text = this.plans(), asks = !!this.answer && b.helper >= 6 && shared(b, 'ask'), does = !!this.doing && !!s.sbId && b.helper >= 10 && this.doing.on, works = does || (b.helper >= 10 && this.doing?.waiting) ? this.doing.payload() : null, mail = asks && shared(b, 'mail'), answers = this.replies.slice(0, 20), work = shared(b, 'work') ? scrub(this.work?.() || '').slice(0, 20000) : '', far = this.far?.() || 'none', recall = !!this.recall?.(), golem = !!this.know && shared(b, 'golem'), at = golem ? this.know.now() : [], name = this.prefs.get().nick || '', tz = Intl.DateTimeFormat().resolvedOptions().timeZone, stamp = crypto.createHash('sha256').update(JSON.stringify([text, work, name, tz, b.voice, !!memo, far, recall, asks, does, mail, golem, at])).digest('hex'), fresh = stamp !== b.stamp || +this.now() - Date.parse(b.sent || 0) > FRESH;
    let d; const ask = body => this.pc(s, body);
    try { d = await ask({ got: b.got, ...(asks ? { ask: true } : {}), ...(answers.length ? { answers } : {}), ...(works ? { far: works } : {}), ...(fresh ? { state: { ask: asks, do: does, mail, text, work, name, tz, voice: b.voice, memory: !!memo, far: far === 'on' && !memo?.key ? 'off' : far, recall, golem, now: at, newest: HELPER } } : {}), ...(change ? { memo } : {}) }); } catch (e) { if (this.on) this.save({ error: e.message }); throw e; } if (!this.on) return false; this.replies = this.replies.filter(x => !answers.includes(x)); this.listen(s, asks || does); if (works) this.doing.told(works.say.map(x => x.id)); for (const o of (Array.isArray(d.orders) ? d.orders : []).slice(0, 40)) this.doing?.take(o);
    for (const q of (Array.isArray(d.asks) ? d.asks : []).slice(0, 10)) this.look(q);
    this.calls?.merge(d.live?.calls || [], d.log.filter(m => m.call).map(m => ({ t: new Date(m.t).toISOString(), who: m.who, call: m.call, cid: m.cid, text: clip(String(m.text || ''), 6000) })));
    const log = [...b.log, ...d.log.map(m => ({ t: new Date(m.t).toISOString(), who: m.who === 'owner' || Object.hasOwn(CALLED, m.who) ? m.who : 'john', ...(Object.hasOwn(CALLED, m.call || '') ? { call: m.call } : {}), text: clip(String(m.text || ''), 6000), ...(m.failed ? { failed: clip(String(m.failed), 200) } : {}) }))].sort((x, y) => x.t.localeCompare(y.t)).slice(-KEEP); this.save({ log, got: d.log.at(-1)?.n ?? b.got, checked: nowIso(), error: '', bad: d.bad || '', others: d.others || { n: 0 }, live: d.live || null, helper: Number(d.version) || 1, counts: !!d.tally, ...this.tallies(d.tally), reminders: Array.isArray(d.reminders) ? d.reminders.slice(0, 100).map(r => ({ id: String(r.id || ''), what: clip(String(r.what || ''), 1000), exact: !!r.exact, when: clip(String(r.when || ''), 80), repeat: clip(String(r.repeat || ''), 20), at: Number(r.at) || 0 })) : [], marks: d.marks ? { t: Number(d.marks.t) || 0, bad: clip(String(d.marks.bad || ''), 200) } : null, held: d.memory && typeof d.memory === 'object' ? { count: Number(d.memory.count) || 0, key: !!d.memory.key, far: d.memory.far ? { t: Number(d.memory.far.t) || 0, bad: clip(String(d.memory.far.bad || ''), 120) } : null } : null, ...(fresh ? { sent: nowIso(), stamp } : {}), ...(change ? { memo: print } : {}) });
    await this.guide(s, golem, Number(d.version) || 1);
    // What the owner wanted saved. It came by text or in a call, so it is offered here with a button and nothing is added by itself.
    // Facts about the owner wait for the same review as in a chat.
    const facts = (d.saved || []).filter(x => x.fact); if (this.learn) for (const x of facts) this.learn(clip(x.title, 300)); if (this.learn && !facts.length) for (const m of d.log) if (m.who === 'owner') for (const note of noticeFacts(m.text)) this.learn(note);
    // A way worked out with Chronos on a call. Only the owner's press puts it into Research notes.
    for (const x of (d.saved || []).filter(x => x.idea)) this.notices.add({ key: 'chronos-' + x.id, title: 'From your call with Chronos: ' + clip(x.title, 110), body: clip(String(x.text || ''), 400), open: 'productivity/notes', source: 'Chronos', why: 'You worked it out together on a call', proposal: { action: 'save_research_note', input: { topic: clip(String(x.topic || x.title), 80), title: clip(x.title, 120), text: clip(String(x.text || ''), 6000) }, label: 'Save to Research notes' } });
    for (const x of (d.saved || []).filter(x => !x.fact && !x.idea)) this.notices.add({ key: 'john-' + x.id, title: 'You asked High John: ' + clip(x.title, 120), body: [x.date, x.time].filter(Boolean).join(' at ') || 'You asked High John to keep this.', open: 'planner', source: 'High John', why: 'You asked for it by text or on a call', proposal: { action: 'add_task', input: { title: clip(x.title, 200), date: /^\d{4}-\d\d-\d\d$/.test(x.date) && !isNaN(new Date(x.date)) ? x.date : localDate(this.now()), ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) ? { time: x.time, remind: 'at time' } : {}) }, label: 'Add to planner' } });
    if (d.saved?.length) { this.store.flush?.(); await ask({ got: this.book().got, done: d.saved.map(x => x.id) }).catch(() => {}); }
    // A reminder that did not go out is said here, so it is not lost without a word.
    for (const m of d.log.filter(m => m.rem && m.failed)) this.notices.add({ key: 'unsent-' + m.n, title: 'A reminder could not be texted to you', body: clip(`${String(m.text || '').replace(/^Reminder: /, '')} ${m.failed}`, 300), open: 'settings/texts', source: 'High John', important: true });
    // The helper does not renew itself, because Golem does not keep the Cloudflare token. So it is said once for each new one.
    if ((Number(d.version) || 1) < HELPER) this.notices.add({ key: 'helper-' + HELPER, title: 'Texts and calls still run on an older helper', body: 'What is new for calls and texts, such as counting their requests on the Usage page, works there only after you press Set up again, in Systems, Texting and calls. Have a Cloudflare token ready.', open: 'settings/texts', source: 'High John' }); return true;
  }

  // The map of Golem goes by itself, because it is long: only to a helper that knows it, and only when it changed. null takes it away again.
  async guide(s, on, version) {
    const map = on ? this.know.copy() : null, mark = map?.mark || ''; if (version < 9 || mark === (this.book().guide || '')) return; try { await this.pc(s, { got: Number.MAX_SAFE_INTEGER, guide: map ? { rows: map.rows } : null }); if (this.on) this.save({ guide: mark }); } catch { /* the next look sends it again */ }
  }

  // ---- questions from a text that need Golem itself ----
  // Golem always goes to the helper, never the other way round. One quiet line stays open, and the word "ask" on it only means: come and look.
  listen(s, want) {
    const l = this.line; if (l && (!want || l.url !== s.url || l.token !== s.token || l.ws.readyState > 1 || +this.now() - l.heard > SILENT)) this.hush(); if (!want) return; if (this.line) { if (this.line.ws.readyState === 1) try { this.line.ws.send('ping'); } catch { /* the next look makes a new one */ } return; }
    let ws; try { ws = this.socket((this.base.bell || s.url).replace(/^http/, 'ws') + '/pc/bell', { Authorization: 'Bearer ' + s.token }); } catch { return; } const mine = this.line = { ws, url: s.url, token: s.token, heard: +this.now() };
    ws.onmessage = e => { mine.heard = +this.now(); if (e.data === 'ask' && this.line === mine) this.soon(); }; ws.onclose = ws.onerror = () => { if (this.line === mine) this.line = null; };
  }
  hush() { const l = this.line; this.line = null; try { l?.ws.close(); } catch { /* closed already */ } }
  // Once more after the look that is under way, which may have started before there was something new.
  async soon() { if (this.busy) await this.busy.catch(() => {}); return this.sync().catch(() => {}); }
  async look({ id, q, mail = false } = {}) {
    if (!/^[\w-]{10,60}$/.test(id || '') || this.looking.has(id)) return; const stop = new AbortController(), timer = setTimeout(() => stop.abort(), LOOKING); timer.unref?.(); this.looking.set(id, stop); let text;
    const b = this.book(), on = this.shown(b); this.audit.add({ actor: 'owner', action: mail ? 'Asked High John by text for an email' : 'Asked High John by text', target: clip(scrub(String(q || '')), 80) });
    try { const r = await (mail ? this.email(id, clip(String(q || '').trim(), 1500), on, stop.signal) : this.answer(clip(String(q || '').trim(), 1500), on, stop.signal)); text = r.text; } catch (e) { text = stop.signal.aborted ? 'That took too long in Golem, so I stopped. Ask me again, or ask there.' : (mail ? 'I could not email that. ' : 'I could not look that up in Golem. ') + clip(String(e.message || 'Something went wrong.'), 200); } finally { clearTimeout(timer); this.looking.delete(id); }
    this.replies.push({ id, text: scrub(String(text)).slice(0, 1500) }); await this.soon(); if (this.replies.length) await this.soon();
  }

  // A reminder that the owner asked for by text while Golem was open. The helper keeps it, because it also goes out while this PC is off. Gives what the helper said.
  async remind(name, args, said = {}) { const s = this.secret(); if (!s?.sbId) throw new Error('Texting is not set up.'); const d = await this.pc(s, { got: Number.MAX_SAFE_INTEGER, remind: { name, args, had: (this.book().reminders || []).map(r => r.id), own: said.own || [], hinted: !!said.hinted } }); if (!d.reminded) throw new Error('The helper online is from an older Golem. Press Set up again in Systems, Texting and calls.'); await this.soon(); return d.reminded; }

  // Takes one reminder away from here. The helper keeps the list.
  async unremind(id) { const s = this.secret(); if (!s) return this.describe(); await this.pc(s, { got: Number.MAX_SAFE_INTEGER, unremind: id }); this.audit.add({ actor: 'owner', action: 'Reminder by text cancelled' }); await this.sync(); return this.describe(); }

  async pc(s, body) { let r; try { r = await this.fetcher(s.url + '/pc', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000), headers: { Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('High John\'s helper online could not be reached.'); } if (!r.ok) throw new Error(r.status === 403 ? 'High John\'s helper online does not know this PC. Set it up again.' : 'High John\'s helper online does not answer right now.'); return r.json(); }

  // ---- video calls ----
  // A link that works once, for ten minutes. It is never written down.
  async callLink(who) {
    const s = this.secret(); if (!s) throw new Error('Set up video calls first, in Systems, Texting and calls.'); if (this.permissions.settings().paused) throw new Error('Golem is paused.'); await this.sync().catch(() => {}); // so High John knows the newest plans
    const has = this.book().helper || 0; if (who === 'chronos' && has && has < 6) throw new Error('Set it up again first, in Systems, Texting and calls. The helper online is from an older Golem and does not know Chronos yet, so High John would answer.');
    const d = await this.pc(s, { got: Number.MAX_SAFE_INTEGER, link: true }); if (!/^[\w-]{43}$/.test(d.live?.code || '')) throw new Error('Set it up again first, in Systems, Texting and calls. The helper online is from an older Golem and cannot do calls yet.'); this.audit.add({ actor: 'owner', action: 'Link for a video call made', target: CALLED[who] || CALLED.john }); return `${s.url}/live#${d.live.code}.${Object.hasOwn(CALLED, who) ? who : 'john'}`;
  }
  async forget(id) { const s = this.secret(); if (!s) return this.describe(); const d = await this.pc(s, { got: Number.MAX_SAFE_INTEGER, forget: id }); this.save({ live: d.live || null }); this.audit.add({ actor: 'owner', action: 'Device signed out of video calls' }); return this.describe(); }

  // ---- High John writes first ----
  // Straight from this PC, only to the owner's own phone.
  async text(words, { tainted = false } = {}) {
    const s = this.secret(); if (!s?.sbId) throw new Error('Texting is not set up yet. The owner does that in Systems, Texting and calls.'); if (this.permissions.settings().paused) throw new Error('Golem is paused.'); const day = localDate(this.now()), b = this.book(), n = b.day === day ? b.texts || 0 : 0; if (n >= MOST) throw new Error('Golem sent enough texts today. Say it in Golem instead.');
    let t = scrub(String(words)).trim().slice(0, 1500); if (tainted) t = 'This has text from outside Golem in it, so its links are taken out.\n' + t.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]');
    await this.blue('send-message', { method: 'POST', body: { number: s.owner, from_number: s.line, content: t } }); this.save({ day, texts: n + 1, log: [...this.book().log, { t: nowIso(), who: 'john', text: t, id: newId('tx') }].slice(-KEEP) }); this.audit.add({ actor: 'golem', action: 'Text sent to you', target: clip(t, 80), who: 'golem' });
  }
}
module.exports = { Texts, SHARES, VOICES, CALLED, number, helper, dollars };
