// Reminders that go out as a text, also while the PC is off. Part of the helper in the owner's own Cloudflare account, beside john-worker.js.
// The AI only says what and when. This file works the moment out on the owner's own clock, keeps it, and writes the line that says it is set,
// so nobody hears "it is set" when nothing was kept. A reminder goes to the owner's own number, like every text from here.
const REMINDERS = 50, WORDS = 1000, FARTHEST = 400 * 864e5, REPEAT = { none: '', daily: 'every day', weekdays: 'every weekday', weekly: 'every week' };
const WHEN = { what: { type: 'string', description: 'What to remind them of, said to them, such as "charge your GoPro"' }, words: { type: 'string', description: 'Only when they give the words that the text itself should say, such as "at 7 PM text me: grab your stick" or "text me \'you got this\' at 6". Copy those words letter by letter from their text, all of them and nothing else, without the time and without quotation marks. The text then says exactly that. Never for "remind me to ..."' }, in_minutes: { type: 'integer', description: 'Only for "in 20 minutes" or "in two hours": how many minutes from now. Leave date and time out then' }, date: { type: 'string', description: 'The day, as YYYY-MM-DD. Leave it out when they name no day: the next time their clock shows that time is taken' }, time: { type: 'string', description: 'The time on their clock, as HH:MM in 24 hours' }, repeat: { type: 'string', enum: Object.keys(REPEAT), description: 'Only when they ask for it' } };
const REMIND = [
  { name: 'set_reminder', description: 'Set a reminder that is texted to them at a time. Use it whenever they ask to be reminded of something, or to be texted something at a time. It works while their computer is off. When they say an hour without AM or PM, take the one that comes next, but nothing between 11 PM and 6 AM unless they say so. When you cannot tell the time or the day they mean, do not guess: ask one short question instead.', parameters: { type: 'object', properties: WHEN, required: ['what'] } },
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
// The owner's own words, as they stand in one of their texts, the newest first. The AI only points at them: what is kept is cut out of the text itself,
// so nothing is reworded and nothing from anywhere else can go out that way. Capital letters, kinds of quotes and spaces may differ in what the AI says.
const LETTER = /[\p{L}\p{N}]/u, fold = t => { let s = ''; const at = []; for (let i = 0; i < t.length; i++) { const c = /\s/.test(t[i]) ? ' ' : /[“”„]/.test(t[i]) ? '"' : /[‘’]/.test(t[i]) ? "'" : t[i].toLowerCase().slice(0, 1) || t[i]; if (c === ' ' && s.endsWith(' ')) continue; s += c; at.push(i); } return { s, at }; };
function theirs(words, texts) {
  const want = fold(String(words || '').trim().replace(/^["“](.*)["”]$/s, '$1').trim()).s; if (!want) return '';
  for (const t of [...texts].reverse()) {
    const { s, at } = fold(t); for (let i = s.lastIndexOf(want); i >= 0; i = i ? s.lastIndexOf(want, i - 1) : -1) {
      if (LETTER.test(want[0]) && LETTER.test(s[i - 1] || '') || LETTER.test(want.at(-1)) && LETTER.test(s[i + want.length] || '')) continue; // in the middle of a word
      let from = at[i], to = at[i + want.length - 1] + 1; const quote = [...t.matchAll(/"([^"]+)"|“([^”]+)”/g)].find(m => m.index < from && m.index + m[0].length > to);
      // What stands in quotes counts whole. Else a full stop or an emoji at the very end belongs to it too.
      if (quote) { from = quote.index + 1; to = quote.index + quote[0].length - 1; } else if (!LETTER.test(t.slice(to)) && !/["“”'’)\]]/.test(t.slice(to))) to = t.length; else to += /^[.!?…]*/.exec(t.slice(to))[0].length; return t.slice(from, to).trim();
    }
  }
  return '';
}
// "Text me at 7: ..." gives the words. "Remind me ..." does not.
const GAVE = /\b(?:text|txt|message|msg|send|tell)\s+me\b[^\n]*?(?::\s+\S|["“]\S)/i;
const flatText = t => String(t || '').replace(/\s+/g, ' ').trim(), same = t => flatText(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

class Reminders {
  constructor(john) { this.john = john; }
  get db() { return this.john.db; }
  async all() { return (await this.db.get('rem') || []).sort((a, b) => a.at - b.at); }
  async tz() { return zone((await this.db.get('state'))?.tz); }
  list(fn) { return this.john.list('rem', fn); }
  line(r, tz) { return `${r.exact ? `"${r.what}"` : r.what} (${[r.repeat && REPEAT[r.repeat], (r.repeat ? 'next one ' : '') + saidWhen(r.at, tz)].filter(Boolean).join(', ')})`; }
  // For the AI, with a number for each.
  async brief(had) {
    const tz = await this.tz(), rows = tz ? had : [], lost = await this.db.get('lost') || [];
    return `Reminders by text: with set_reminder you text them at the time they ask for, also while their computer is off. Never use save_for_golem for a reminder at a time. The line that says when it is set, changed or cancelled is written for you, so never say it yourself and never say that a reminder is set when you used no tool for it. When they give the words the text should say, as in "at 7 PM text me: grab your stick", use set_reminder with words. ${rows.length ? `These are all the reminders that are set:\n${rows.map((r, i) => `${i + 1}. ${JSON.stringify(r.what)}${r.exact ? ', in exactly these words' : ''}, ${this.line({ ...r, what: '', exact: false }, tz).replace(/^ \(|\)$/g, '')}`).join('\n')}\nWhen they ask what is set, name all of these with their day and time.` : 'No reminder is set right now.'}${lost.length ? `\nThese could not be texted. Tell them now: ${lost.map(x => JSON.stringify(x)).join('; ')}.` : ''}`;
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
  // said: the owner's last texts, and whether the AI was already asked if they gave the words themselves.
  async run(name, a = {}, had = [], said = { texts: [] }) {
    const no = why => ({ note: `NOT DONE. ${why}` }), tz = await this.tz(); if (!tz) return no('Their time zone is not known yet, because Golem on their computer has not been open since this was set up. Tell them to open Golem once and ask again.');
    const rows = await this.all(), pick = n => { const x = had[Math.round(Number(n)) - 1]; return x && rows.find(r => r.id === x.id); }, done = line => ({ line, note: `DONE. This is added above your answer by itself: "${line}" Do not say it again. When they asked for nothing else, answer only with a dash.` });
    if (name === 'cancel_reminder') { const gone = [...new Set((Array.isArray(a.numbers) ? a.numbers : [a.numbers ?? a.number]).map(pick).filter(Boolean))]; if (!gone.length) return no('That reminder is not there, or it went out just now. Ask which one they mean.'); await this.list(list => list.filter(r => !gone.some(g => g.id === r.id))); return done(`Cancelled: ${gone.map(r => this.line(r, tz)).join('; ')}.`); }
    let what = flatText(a.what).slice(0, 300), exact = false; const repeat = Object.hasOwn(REPEAT, a.repeat || '') ? a.repeat === 'none' ? '' : a.repeat : null;
    const old = name === 'change_reminder' ? pick(a.number) : null; if (name === 'change_reminder' && !old) return no('That reminder is not there, or it went out just now. Ask which one they mean.');
    // One in their own words stays in their own words. The same words again, beside a new time, change nothing.
    const give = flatText(a.words) ? a.words : old?.exact ? flatText(a.what) : '';
    if (give) { exact = true; what = theirs(give, said.texts) || (old?.exact && flatText(give).toLowerCase() === flatText(old.what).toLowerCase() ? old.what : ''); if (!what) return no('Those words do not stand like that in their own text. Copy them letter by letter from what they wrote. If they gave no words of their own, leave words out and use what.'); if (what.length > WORDS) return no(`That is too long. A text in their own words can have up to ${WORDS} letters. Tell them.`);
      // "Text me: grab your stick, and water": when the text goes on after the words, the AI looks once more whether that belongs to them.
      const t = String(said.texts.at(-1) || ''), i = t.indexOf(what), rest = i < 0 || /["“'‘]/.test(t[i - 1] || '') ? '' : t.slice(i + what.length); if (!said.hinted && GAVE.test(t) && LETTER.test(rest)) { said.hinted = true; return no(`After those words their text goes on with ${JSON.stringify(rest.trim().slice(0, 300))}. If that belongs to the words they want, use the tool again with all of them. If it only says when, use it again as it was.`); }
    }
    else if (!old && !said.hinted && GAVE.test(said.texts.at(-1) || '')) { said.hinted = true; return no('It looks as if they gave the words that the text should say. If so, use the tool again with those as words, copied letter by letter. If they only want to be reminded, use it again as it was.'); }
    if (name === 'change_reminder') {
       const move = a.time || a.date || a.in_minutes > 0 || repeat === 'weekdays', w = move ? await this.when({ ...a, repeat: repeat ?? '' }, tz, old) : { at: old.at, date: old.date, time: old.time }; if (w.no) return no(w.no);
      const row = { ...old, ...w, what: what || old.what, exact: what ? exact : !!old.exact, repeat: repeat ?? old.repeat, due: w.at, tries: 0, state: '' }; let there = false; await this.list(list => list.map(r => { if (r.id !== old.id) return r; there = true; return row; })); return there ? done(`Changed: ${this.line(row, tz)}.`) : no('That reminder went out just now.');
    }
    if (!what) return no('What to remind them of is missing. Ask them.'); if (rows.length >= REMINDERS) return no(`${REMINDERS} reminders are set, and that is the most. Ask which one to cancel.`); const w = await this.when(a, tz); if (w.no) return no(w.no);
    // The same thing at the same time is one reminder, also when a text is thought about twice.
    const row = { id: crypto.randomUUID(), what, exact, ...w, repeat: repeat || '', due: w.at, tries: 0, state: '' }; let kept = row; await this.list(list => { const twin = list.find(r => !!r.exact === exact && (exact ? r.what === what : same(r.what) === same(what)) && Math.abs(r.at - row.at) < 3 * 6e4 && r.repeat === row.repeat); if (twin) { kept = twin; return list; } return [...list, row]; });
    return done(`I'll text you ${kept.repeat ? `${REPEAT[kept.repeat]}, starting ` : ''}${saidWhen(kept.at, tz)}: ${kept.exact ? `"${kept.what}"` : `${kept.what}.`.replace(/([.!?])\.$/, '$1')}`);
  }
  async drop(id) { await this.list(list => list.some(r => r.id === id) ? list.filter(r => r.id !== id) : list); }

  // ---- sending ----
  // What comes next, for the alarm.
  async next() { const rows = await this.db.get('rem') || []; return rows.length ? Math.min(...rows.map(r => r.due)) : 0; }
  set(id, v) { return this.list(list => list.map(r => r.id === id ? { ...r, ...v } : r)); }
  // First written down that it is being sent, then sent. When no answer came, Sendblue is asked whether it has it, and only when it has not does it go once more.
  async send() { for (const r of (await this.all()).filter(x => x.due <= Date.now())) await this.one(r); }
  // The owner's own words go out as they are, without "Reminder:" and also when they come late.
  async one(r) {
    const now = Date.now(), late = now - r.at > 10 * 6e4, tz = await this.tz(), text = r.text || (r.exact ? r.what : '') || `Reminder: ${r.what}${late ? `\n(This was for ${saidWhen(r.at, tz || 'UTC')}.)` : ''}`;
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
    const tz = await this.tz(); await this.list(list => list.flatMap(x => { if (x.id !== r.id) return [x]; const n = x.repeat && tz ? again(x, tz, Date.now()) : null; return n ? [{ id: n.id, what: n.what, exact: !!n.exact, at: n.at, date: n.date, time: n.time, repeat: n.repeat, due: n.due, tries: 0, state: '' }] : []; }));
    if (failed) await this.john.list('lost', rows => [...rows, `${r.what}, ${saidWhen(r.at, tz || 'UTC')}`].slice(-5)); await this.john.log({ who: 'john', text, rem: true, ...(failed ? { failed } : {}) });
  }
  async show() { const tz = await this.tz(); return tz ? (await this.all()).map(r => ({ id: r.id, what: r.what, exact: !!r.exact, at: r.at, when: saidWhen(r.at, tz), repeat: REPEAT[r.repeat] || '' })) : []; }
}
// Whether an answer says that a reminder was set, changed or cancelled, or that an email went out.
const CLAIM = /\b(?:i'?ll|i will|i'?m going to|i'?ve|i have|going to) (?:\w+ ){0,3}?(?:remind|text you|ping|set|cancel|chang|mov)|\breminders?\b[^.?!]{0,40}\b(?:set|saved|scheduled|cancel+ed|changed|moved|deleted|removed|all set)\b|\b(?:set|saved|scheduled|cancel+ed|changed|moved|deleted|removed)\b[^.?!]{0,30}\breminders?\b/i, MAILED = /\b(?:i'?ll|i will|i'?ve|i have|i|just|going to) (?:\w+ ){0,2}?e-?mail(?:ed)?\b|\b(?:sent|send|on its way)\b[^.?!]{0,30}\b(?:e-?mail|inbox)\b/i, NOPE = /\b(?:can'?t|cannot|could not|couldn'?t|not|no|don'?t|didn'?t)\b/i;
