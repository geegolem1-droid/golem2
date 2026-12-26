// Reminders that go out as a text, also while the PC is off. Part of the helper in the owner's own Cloudflare account, beside john-worker.js.
// The AI only says what and when. This file works the moment out on the owner's own clock, keeps it, and writes the line that says it is set,
// so nobody hears "it is set" when nothing was kept. A reminder goes to the owner's own number, like every text from here.
const REMINDERS = 50, FARTHEST = 400 * 864e5, REPEAT = { none: '', daily: 'every day', weekdays: 'every weekday', weekly: 'every week' };
const WHEN = { what: { type: 'string', description: 'What to remind them of, said to them, such as "charge your GoPro"' }, in_minutes: { type: 'integer', description: 'Only for "in 20 minutes" or "in two hours": how many minutes from now. Leave date and time out then' }, date: { type: 'string', description: 'The day, as YYYY-MM-DD. Leave it out when they name no day: the next time their clock shows that time is taken' }, time: { type: 'string', description: 'The time on their clock, as HH:MM in 24 hours' }, repeat: { type: 'string', enum: Object.keys(REPEAT), description: 'Only when they ask for it' } };
const REMIND = [
  { name: 'set_reminder', description: 'Set a reminder that is texted to them at a time. Use it whenever they ask to be reminded of something. It works while their computer is off. When they say an hour without AM or PM, take the one that comes next, but nothing between 11 PM and 6 AM unless they say so. When you cannot tell the time or the day they mean, do not guess: ask one short question instead.', parameters: { type: 'object', properties: WHEN, required: ['what'] } },
  { name: 'change_reminder', description: 'Change what a reminder says, when it comes or how it repeats. Give only what changes.', parameters: { type: 'object', properties: { number: { type: 'integer', description: 'Its number in the list you were given' }, ...WHEN }, required: ['number'] } },
  { name: 'cancel_reminder', description: 'Cancel one or more reminders.', parameters: { type: 'object', properties: { numbers: { type: 'array', items: { type: 'integer' }, description: 'Their numbers in the list you were given' } }, required: ['numbers'] } }];
// ---- the owner's clock ----
const zone = tz => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz || ''; } catch { return ''; } }, DAY = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function wall(t, tz) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; }
const asUtc = w => Date.parse(`${w.date}T${w.time}:00Z`), plusDays = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), weekend = date => [0, 6].includes(new Date(date + 'T12:00:00Z').getUTCDay());
// The moment at which their clock shows this. An hour that the clocks skip in spring is moved on by one, and of the one that comes twice in fall the first counts.
function moment(date, time, tz) {
  const want = DAY.test(date || '') && TIME.test(time || '') ? asUtc({ date, time }) : NaN; if (!(want > 0) || new Date(want).toISOString().slice(0, 10) !== date) return NaN;
  const tries = [-864e5, 864e5].map(d => want - (asUtc(wall(want + d, tz)) - Math.floor((want + d) / 6e4) * 6e4)); return tries.find(t => asUtc(wall(t, tz)) === want) ?? Math.max(...tries);
}
function saidWhen(at, tz, now = Date.now()) {
  const f = o => new Date(at).toLocaleString('en-US', { timeZone: tz, ...o }).replace(/\s/g, ' '), day = wall(at, tz).date, today = wall(now, tz).date, far = Math.abs(at - now) > 300 * 864e5; const name = f({ weekday: 'long', month: 'long', day: 'numeric', ...(far ? { year: 'numeric' } : {}) });
  return `${day === today ? 'today, ' : day === plusDays(today, 1) ? 'tomorrow, ' : ''}${name}, at ${f({ hour: 'numeric', minute: '2-digit' })}`;
}
// When it comes again, counted on their clock, so 7:00 stays 7:00 when the clocks change.
function again(r, tz, now) { let { date } = r; for (let i = 0; i < 800; i++) { date = plusDays(date, r.repeat === 'weekly' ? 7 : 1); if (r.repeat === 'weekdays' && weekend(date)) continue; const at = moment(date, r.time, tz); if (at > now) return { ...r, date, at, due: at }; } return null; }
const flatText = t => String(t || '').replace(/\s+/g, ' ').trim(), same = t => flatText(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

class Reminders {
  constructor(john) { this.john = john; }
  get db() { return this.john.db; }
  async all() { return (await this.db.get('rem') || []).sort((a, b) => a.at - b.at); }
  async tz() { return zone((await this.db.get('state'))?.tz); }
  list(fn) { return this.john.list('rem', fn); }
  line(r, tz) { return `${r.what} (${[r.repeat && REPEAT[r.repeat], (r.repeat ? 'next one ' : '') + saidWhen(r.at, tz)].filter(Boolean).join(', ')})`; }
  // For the AI, with a number for each.
  async brief(had) {
    const tz = await this.tz(), rows = tz ? had : [], lost = await this.db.get('lost') || [];
    return `Reminders by text: with set_reminder you text them at the time they ask for, also while their computer is off. Never use save_for_golem for a reminder at a time. The line that says when it is set, changed or cancelled is written for you, so never say it yourself and never say that a reminder is set when you used no tool for it. ${rows.length ? `These are all the reminders that are set:\n${rows.map((r, i) => `${i + 1}. ${JSON.stringify(r.what)}, ${this.line({ ...r, what: '' }, tz).replace(/^ \(|\)$/g, '')}`).join('\n')}\nWhen they ask what is set, name all of these with their day and time.` : 'No reminder is set right now.'}${lost.length ? `\nThese could not be texted. Tell them now: ${lost.map(x => JSON.stringify(x)).join('; ')}.` : ''}`;
  }
  // Works out the moment. Gives { at, date, time } or, in `no`, why it cannot be.
  async when(a, tz, old = null) {
    const now = Date.now(), n = Number(a.in_minutes); if (n > 0) { const at = now + Math.round(n) * 6e4; return n > 400 * 1440 ? { no: 'That is too far away. More than a year ahead is not possible.' } : { at, ...wall(at, tz) }; }
    const time = a.time || old?.time || ''; if (!TIME.test(time)) return { no: 'The time is missing. Ask them for it.' }; let date = a.date || (old && !a.time ? old.date : ''); if (date && !DAY.test(date)) return { no: 'The day is not clear. Ask them which day.' };
    if (!date) { date = old && moment(old.date, time, tz) > now ? old.date : wall(now, tz).date; if (!(moment(date, time, tz) > now)) date = plusDays(wall(now, tz).date, moment(wall(now, tz).date, time, tz) > now ? 0 : 1); }
    if (a.repeat === 'weekdays' || (!a.repeat && old?.repeat === 'weekdays')) while (weekend(date)) date = plusDays(date, 1);
    const at = moment(date, time, tz); if (Number.isNaN(at)) return { no: 'There is no such day. Ask them which day they mean.' }; if (at <= now) return { no: `That time is already past: ${saidWhen(at, tz)}. Ask them which day or time they mean.` }; if (at - now > FARTHEST) return { no: 'That is too far away. More than a year ahead is not possible.' }; return { at, date, time };
  }
  // One tool call. line: what the owner is told by this file. note: what the AI is told. had: the list the AI was shown, because its numbers count in that one.
  async run(name, a = {}, had = []) {
    const no = why => ({ note: `NOT DONE. ${why}` }), tz = await this.tz(); if (!tz) return no('Their time zone is not known yet, because Golem on their computer has not been open since this was set up. Tell them to open Golem once and ask again.');
    const rows = await this.all(), pick = n => { const x = had[Math.round(Number(n)) - 1]; return x && rows.find(r => r.id === x.id); }, done = line => ({ line, note: `DONE. This is added above your answer by itself: "${line}" Do not say it again. When they asked for nothing else, answer only with a dash.` });
    if (name === 'cancel_reminder') { const gone = [...new Set((Array.isArray(a.numbers) ? a.numbers : [a.numbers ?? a.number]).map(pick).filter(Boolean))]; if (!gone.length) return no('That reminder is not there, or it went out just now. Ask which one they mean.'); await this.list(list => list.filter(r => !gone.some(g => g.id === r.id))); return done(`Cancelled: ${gone.map(r => this.line(r, tz)).join('; ')}.`); }
    const what = flatText(a.what).slice(0, 300), repeat = Object.hasOwn(REPEAT, a.repeat || '') ? a.repeat === 'none' ? '' : a.repeat : null;
    if (name === 'change_reminder') {
      const old = pick(a.number); if (!old) return no('That reminder is not there, or it went out just now. Ask which one they mean.'); const move = a.time || a.date || a.in_minutes > 0 || repeat === 'weekdays', w = move ? await this.when({ ...a, repeat: repeat ?? '' }, tz, old) : { at: old.at, date: old.date, time: old.time }; if (w.no) return no(w.no);
      const row = { ...old, ...w, what: what || old.what, repeat: repeat ?? old.repeat, due: w.at, tries: 0, state: '' }; let there = false; await this.list(list => list.map(r => { if (r.id !== old.id) return r; there = true; return row; })); return there ? done(`Changed: ${this.line(row, tz)}.`) : no('That reminder went out just now.');
    }
    if (!what) return no('What to remind them of is missing. Ask them.'); if (rows.length >= REMINDERS) return no(`${REMINDERS} reminders are set, and that is the most. Ask which one to cancel.`); const w = await this.when(a, tz); if (w.no) return no(w.no);
    // The same thing at the same time is one reminder, also when a text is thought about twice.
    const row = { id: crypto.randomUUID(), what, ...w, repeat: repeat || '', due: w.at, tries: 0, state: '' }; let kept = row; await this.list(list => { const twin = list.find(r => same(r.what) === same(what) && Math.abs(r.at - row.at) < 3 * 6e4 && r.repeat === row.repeat); if (twin) { kept = twin; return list; } return [...list, row]; });
    return done(`I'll text you ${kept.repeat ? `${REPEAT[kept.repeat]}, starting ` : ''}${saidWhen(kept.at, tz)}: ${kept.what}.`.replace(/([.!?])\.$/, '$1'));
  }
  async drop(id) { await this.list(list => list.some(r => r.id === id) ? list.filter(r => r.id !== id) : list); }

  // ---- sending ----
  // What comes next, for the alarm.
  async next() { const rows = await this.db.get('rem') || []; return rows.length ? Math.min(...rows.map(r => r.due)) : 0; }
  set(id, v) { return this.list(list => list.map(r => r.id === id ? { ...r, ...v } : r)); }
  // First written down that it is being sent, then sent. When no answer came, Sendblue is asked whether it has it, and only when it has not does it go once more.
  async send() { for (const r of (await this.all()).filter(x => x.due <= Date.now())) await this.one(r); }
  async one(r) {
    const now = Date.now(), late = now - r.at > 10 * 6e4, tz = await this.tz(), text = r.text || `Reminder: ${r.what}${late ? `\n(This was for ${saidWhen(r.at, tz || 'UTC')}.)` : ''}`;
    if (r.state === 'sending') { const there = await this.there(r); if (there) return this.over(r, text); if (there === null) return r.looks >= 4 ? this.over(r, text, 'Sendblue did not say whether it went out.') : this.set(r.id, { looks: (r.looks || 0) + 1, due: now + 60e3 }); if (r.tries >= 2) return this.over(r, text, r.why || 'Sendblue could not be reached.'); }
    await this.set(r.id, { state: 'sending', text, since: now, looks: 0, tries: r.tries + 1 }); if (!(await this.all()).some(x => x.id === r.id)) return undefined; // cancelled a moment ago
    try { await this.john.blue('send-message', { content: text }); return this.over(r, text); }
    catch (e) { const why = String(e.message).slice(0, 200); if (!e.answered) return this.set(r.id, { why, due: Date.now() + 20e3 }); return r.tries + 1 >= 2 ? this.over(r, text, why) : this.set(r.id, { state: '', why, due: Date.now() + 30e3 }); }
  }
  // Whether Sendblue has this text. null: it did not say.
  async there(r) {
    const e = this.john.env, q = new URLSearchParams({ is_outbound: 'true', number: e.OWNER, created_at_gte: new Date(r.since - 5000).toISOString(), order_by: 'createdAt', order_direction: 'desc', limit: '50' });
    try { const x = await fetch(`${e.SENDBLUE}/api/v2/messages?${q}`, { signal: AbortSignal.timeout(15000), headers: { 'sb-api-key-id': e.SB_ID, 'sb-api-secret-key': e.SB_SECRET } }), d = await x.json(); if (!x.ok || !Array.isArray(d.data)) return null; return d.data.some(m => flatText(m.content) === flatText(r.text) && !['ERROR', 'DECLINED'].includes(m.status)); } catch { return null; }
  }
  async over(r, text, failed = '') {
    const tz = await this.tz(); await this.list(list => list.flatMap(x => { if (x.id !== r.id) return [x]; const n = x.repeat && tz ? again(x, tz, Date.now()) : null; return n ? [{ id: n.id, what: n.what, at: n.at, date: n.date, time: n.time, repeat: n.repeat, due: n.due, tries: 0, state: '' }] : []; }));
    if (failed) await this.john.list('lost', rows => [...rows, `${r.what}, ${saidWhen(r.at, tz || 'UTC')}`].slice(-5)); await this.john.log({ who: 'john', text, rem: true, ...(failed ? { failed } : {}) });
  }
  async show() { const tz = await this.tz(); return tz ? (await this.all()).map(r => ({ id: r.id, what: r.what, at: r.at, when: saidWhen(r.at, tz), repeat: REPEAT[r.repeat] || '' })) : []; }
}
// Whether an answer says that a reminder was set, changed or cancelled, or that an email went out.
const CLAIM = /\b(?:i'?ll|i will|i'?m going to|i'?ve|i have|going to) (?:\w+ ){0,3}?(?:remind|text you|ping|set|cancel|chang|mov)|\breminders?\b[^.?!]{0,40}\b(?:set|saved|scheduled|cancel+ed|changed|moved|deleted|removed|all set)\b|\b(?:set|saved|scheduled|cancel+ed|changed|moved|deleted|removed)\b[^.?!]{0,30}\breminders?\b/i, MAILED = /\b(?:i'?ll|i will|i'?ve|i have|i|just|going to) (?:\w+ ){0,2}?e-?mail(?:ed)?\b|\b(?:sent|send|on its way)\b[^.?!]{0,30}\b(?:e-?mail|inbox)\b/i, NOPE = /\b(?:can'?t|cannot|could not|couldn'?t|not|no|don'?t|didn'?t)\b/i;
