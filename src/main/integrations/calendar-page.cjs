'use strict';
// The Calendar page: every event for any week, with its details, links and changes by hand.
// The other parts of Golem keep using the short list in calendar.cjs. What was seen last stays here, sealed like everything else, for when there is no internet.
const P = require('../../shared/planner-core.js'), { localDate, localTime, addDays, nowIso, clip } = require('../core/util.cjs'), { pieces, plain, link, hostOf, callName } = require('./event-text.cjs');
const DAY = 864e5, MOST = 2500, PAST = 400, AHEAD = 800, EMPTY = { events: [], ranges: [], calendars: [] };
const dayAt = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d); }, plus = P.addDaysYmd, between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const gone = () => Object.assign(new Error('This event is not in Google Calendar any more.'), { code: 'gone' });
const REPEATS = { daily: 'RRULE:FREQ=DAILY', weekdays: 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'RRULE:FREQ=WEEKLY', monthly: 'RRULE:FREQ=MONTHLY', yearly: 'RRULE:FREQ=YEARLY' };
const DAYS = { SU: 'Sunday', MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday', FR: 'Friday', SA: 'Saturday' };
// "Every 2 weeks on Monday and Wednesday, until Mar 5, 2027". Rules with more in them only say that the event repeats.
function repeatText(rules) {
  const r = (rules || []).find(x => /^RRULE:/i.test(x)); if (!r) return (rules || []).length ? 'Repeats' : ''; const p = Object.fromEntries(r.slice(6).toUpperCase().split(';').map(x => x.split('='))), n = +p.INTERVAL || 1, unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[p.FREQ]; if (!unit || p.BYSETPOS) return 'Repeats';
  const days = (p.BYDAY || '').split(',').filter(Boolean), names = days.map(d => DAYS[d]), every = n === 1 ? 'Every ' + unit : `Every ${n} ${unit}s`, and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1); let text = every;
  if (p.FREQ === 'WEEKLY' && days.length) { if (names.some(x => !x)) return 'Repeats'; text = days.length === 5 && n === 1 && !days.includes('SA') && !days.includes('SU') ? 'Every weekday' : `${every} on ${and(names)}`; } else if (days.length) { const m = /^(-?\d)([A-Z]{2})$/.exec(days[0]); if (days.length > 1 || !m || p.FREQ !== 'MONTHLY' || !DAYS[m[2]]) return 'Repeats'; text = `${every} on the ${{ 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', '-1': 'last' }[m[1]] || m[1]} ${DAYS[m[2]]}`; }
  const u = /^(\d{4})(\d\d)(\d\d)/.exec(p.UNTIL || ''); return text + (u ? ', until ' + new Date(+u[1], u[2] - 1, +u[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : p.COUNT ? `, ${p.COUNT} times` : '');
}

class CalendarPage {
  constructor({ store, audit, google, links, canvas, calendar, now = () => new Date() }) { Object.assign(this, { store, audit, google, links, canvas, calendar, now }); this.turn = 0; const tidy = () => this.tidy(); google.listeners.add(tidy); links.listeners.add(tidy); }
  look() { return { view: 'month', off: [], ...this.store.get('calendar-look', {}) }; }
  setLook({ view, id, on }) { const l = this.look(); if (view) l.view = view; if (id) l.off = [...l.off.filter(x => x !== id), ...(on ? [] : [id])].slice(-200); this.store.set('calendar-look', l); return l; }
  saved() { return this.store.get('calendar-page', EMPTY); }
  accounts() { return this.google.accounts().filter(a => a.caps.includes('calendar.read')); }
  here(c) { return c.account === 'link' ? !!this.links.find(c.id) : this.accounts().some(a => a.id === c.account); }
  // A calendar that was disconnected takes its events along at once.
  tidy() { const v = this.saved(), bad = v.calendars.filter(c => !this.here(c)); if (!bad.length) return; const key = c => c.account + '|' + c.id, out = new Set(bad.map(key)); this.store.set('calendar-page', { ...v, calendars: v.calendars.filter(c => !out.has(key(c))), events: v.events.filter(e => !out.has(e.account + '|' + e.calendarId)) }); }

  // ---- reading ----
  async calendarsOf(a) { const out = []; let page = ''; for (let i = 0; i < 4; i++) { const r = await this.google.api(a.id, 'calendar', '/users/me/calendarList', { query: { maxResults: 250, pageToken: page } }); out.push(...(r.items || [])); page = r.nextPageToken; if (!page) break; } return out.filter(c => !c.deleted).map(c => ({ id: c.id, account: a.id, email: a.email, name: clip(c.summaryOverride || c.summary || c.id, 60), main: !!c.primary, writable: /^(owner|writer)/.test(c.accessRole), busyOnly: c.accessRole === 'freeBusyReader', kind: /#(holiday|contacts|weather)@/.test(c.id) ? 'extra' : 'google' })); }
  async eventsOf(c, from, to) {
    const out = []; let page = ''; for (let i = 0; i < 8; i++) { const r = await this.google.api(c.account, 'calendar', `/calendars/${encodeURIComponent(c.id)}/events`, { query: { singleEvents: true, orderBy: 'startTime', timeMin: from.toISOString(), timeMax: to.toISOString(), maxResults: 250, pageToken: page } }); out.push(...(r.items || [])); page = r.nextPageToken; if (!page) break; } return out.map(e => this.row(e, c)).filter(Boolean);
  }
  // One event as this page keeps it. Times are kept as moments, days as dates, so nothing moves when the PC changes its time zone.
  row(e, c) {
    const st = e.start?.dateTime || e.start?.date; if (!st || e.status === 'cancelled') return null; const allDay = !e.start.dateTime, en = e.end?.dateTime || e.end?.date || st, me = e.attendees?.find(x => x.self), people = (e.guests || e.attendees || []).filter(x => !x.resource);
    const call = (e.conferenceData?.entryPoints || []).find(x => x.entryPointType === 'video')?.uri || e.hangoutLink || '', phone = (e.conferenceData?.entryPoints || []).find(x => x.entryPointType === 'phone');
    return { id: e.id, calendarId: c.id, account: c.account, uid: e.iCalUID || '', title: clip(e.summary || '(No title)', 300), allDay, start: allDay ? st : new Date(st).toISOString(), end: allDay ? (en > st ? en : plus(st, 1)) : new Date(Math.max(Date.parse(en), Date.parse(st))).toISOString(), zone: e.start.timeZone || e.zone || '',
      place: clip(e.location || '', 500), about: clip(e.description || '', 8000), call: link(call), callName: clip(e.conferenceData?.conferenceSolution?.name || '', 40), phone: phone ? clip(phone.label || String(phone.uri || '').replace(/^tel:/, ''), 60) + (phone.pin ? ', PIN ' + clip(phone.pin, 20) : '') : '',
      files: (e.attachments || []).slice(0, 25).map(f => ({ title: clip(f.title || 'File', 150), url: link(f.fileUrl) })).filter(f => f.url), source: link(e.source?.url) ? { title: clip(e.source.title || '', 150), url: link(e.source.url) } : null, web: link(e.htmlLink),
      guests: people.slice(0, 60).map(x => ({ email: clip(x.email || '', 200), name: clip(x.displayName || '', 100), answer: x.responseStatus || '', me: !!x.self, organizer: !!x.organizer })), organizer: e.organizer && !e.organizer.self ? clip(e.organizer.displayName || e.organizer.email || '', 200) : '', open: !!e.guestsCanModify, series: e.recurringEventId || '', maybe: e.status === 'tentative' || me?.responseStatus === 'tentative', declined: me?.responseStatus === 'declined', special: e.eventType && e.eventType !== 'default' ? e.eventType : '', locked: !!e.locked, etag: e.etag || '' };
  }
  // Reads the days again from Google and the links. A calendar that cannot be read right now keeps the events it had.
  async refresh(from, to) {
    const a = dayAt(from), b = dayAt(to), old = this.saved(), cals = [], got = new Map(), bad = [], key = c => c.account + '|' + c.id; let offline = false;
    const read = async (c, get) => { try { got.set(key(c), await get()); cals.push(c); } catch (e) { offline ||= e.code === 'offline'; cals.push({ ...c, error: clip(e.message, 200) }); bad.push(`${c.name}: ${clip(e.message, 200)}`); } };
    await Promise.all(this.accounts().filter(x => !x.paused && x.status === 'ok').map(async acc => { let list; try { list = await this.calendarsOf(acc); } catch (e) { offline ||= e.code === 'offline'; bad.push(`${acc.email}: ${clip(e.message, 200)}`); cals.push(...old.calendars.filter(c => c.account === acc.id)); return; } await Promise.all(list.filter(c => !c.busyOnly).map(c => read(c, () => this.eventsOf(c, a, b)))); }));
    for (const x of this.accounts().filter(x => x.paused || x.status !== 'ok')) cals.push(...old.calendars.filter(c => c.account === x.id));
    // The same calendar through a connected account wins, because that one can also be changed.
    for (const l of this.links.list()) if (!cals.some(c => c.id === l.ref && c.account !== 'link')) { const c = { id: l.ref, account: 'link', email: '', name: l.name, main: false, writable: false, kind: 'link' }; await read(c, async () => (await this.links.events(l, a, b, { full: true })).map(e => this.row(e, c)).filter(Boolean)); }
    const order = new Map(old.calendars.map((c, i) => [key(c), i])); cals.sort((x, y) => (order.get(key(x)) ?? 999) - (order.get(key(y)) ?? 999) || y.main - x.main || (x.kind === 'extra') - (y.kind === 'extra'));
    const now = this.now(), low = localDate(addDays(now, -PAST)), high = localDate(addDays(now, AHEAD)), names = new Set(cals.map(key)), fresh = this.saved(); // read again: another look may have ended meanwhile
    let events = [...fresh.events.filter(e => names.has(key({ account: e.account, id: e.calendarId })) && !(got.has(e.account + '|' + e.calendarId) && this.within(e, from, to))), ...[...got.values()].flat()];
    const far = e => Math.abs(Date.parse(e.start) - now), keep = e => this.within(e, from, to) || (this.last(e) >= low && this.first(e) <= high); events = events.filter(keep); if (events.length > MOST) events = events.sort((x, y) => this.within(y, from, to) - this.within(x, from, to) || far(x) - far(y)).slice(0, MOST);
    const ranges = got.size || !cals.length ? [{ from, to, at: nowIso() }, ...fresh.ranges.filter(r => !(r.from >= from && r.to <= to))].slice(0, 24) : fresh.ranges; this.store.set('calendar-page', { events, ranges, calendars: cals }); return { bad, offline };
  }
  first(e) { return e.allDay ? e.start : localDate(new Date(e.start)); }
  // The last day an event touches. One that ends at midnight does not touch the next day.
  last(e) { if (e.allDay) return plus(e.end, -1); const s = Date.parse(e.start), n = Date.parse(e.end); return localDate(new Date(n > s ? n - 1 : s)); }
  within(e, from, to) { return this.first(e) < to && this.last(e) >= from; }
  // Whether the owner can change it here, and if not, why.
  rights(e, c = {}) {
    const a = this.google.accounts().find(x => x.id === e.account), no = why => ({ can: false, why }); if (e.account === 'link') return no('This calendar comes in by its link, so Golem can only read it. To change it, connect the Google account it belongs to.');
    if (!c.writable) return no('This calendar is shared with you to look at. Only its owner can change it.'); if (!a?.caps.includes('calendar.write')) return { can: false, need: 'write', why: `Golem may only look at the calendars of ${a?.email || 'this account'}.` }; if (e.special) return no('Google made this kind of event. It can only be changed in Google Calendar.');
    if (e.locked || (e.organizer && !e.open)) return no(`Only ${e.organizer || 'the organizer'} can change this event.`); return { can: true, why: '' };
  }
  // What a list needs of an event. The rest comes when it is opened.
  short(e, c) { const s = e.allDay ? null : new Date(e.start), n = e.allDay ? null : new Date(e.end); return { id: e.id, calendarId: e.calendarId, account: e.account, title: e.title, allDay: e.allDay, day: this.first(e), last: this.last(e), time: s ? localTime(s) : '', end: n && +n > +s ? localTime(n) : '', endDay: n ? localDate(n) : '', start: e.start, place: e.place, cal: c.name, tone: c.tone, maybe: e.maybe, declined: e.declined, series: !!e.series, call: !!(e.call || callName(e.place)), can: this.rights(e, c).can }; }
  // Canvas gives due dates, not events. Work due at the very end of a day belongs to the day as a whole.
  canvasRows() { const st = this.canvas.state(); if (!st.any) return []; return st.items.filter(i => i.due && i.title && !isNaN(Date.parse(i.due))).map(i => { const d = new Date(i.due), t = localTime(d), all = t === '23:59', day = localDate(d); return { id: 'cv-' + i.id, calendarId: 'canvas', account: 'canvas', uid: '', title: i.title, allDay: all, start: all ? day : d.toISOString(), end: all ? plus(day, 1) : d.toISOString(), zone: '', place: '', about: '', call: '', callName: '', phone: '', files: [], source: link(i.url) ? { title: 'Open in Canvas', url: link(i.url) } : null, web: '', guests: [], organizer: '', series: '', maybe: false, declined: false, special: '', etag: '', course: i.course || '', done: !!i.done, read: i.read || st.checked }; }); }
  // Google's copy of a Canvas calendar comes from the calendar link. Once the browser reads Canvas, its due dates are left out, and Canvas's other events stay.
  copies() { const st = this.canvas.state(); if (!st.own) return null; const name = t => String(t || '').toLowerCase().replace(/\s*\[[^\]]+\]\s*$/, '').replace(/[^a-z0-9]+/g, ''), have = new Set(st.items.map(i => name(i.title))), cal = new Set(this.saved().calendars.filter(c => /canvas/i.test(c.name) && !c.writable).map(c => c.account + '|' + c.id)); return e => cal.has(e.account + '|' + e.calendarId) && (/event-assignment-/.test(e.uid) || have.has(name(e.title))); }
  calendars() {
    const v = this.saved(), off = new Set(this.look().off), list = v.calendars.filter(c => this.here(c)), st = this.canvas.state(); if (st.any && (st.own || !list.some(c => /canvas/i.test(c.name)))) list.push({ id: 'canvas', account: 'canvas', email: '', name: 'Canvas', writable: false, kind: 'canvas', error: this.canvas.trouble() || '' });
    return list.map((c, i) => { const key = c.account + '|' + c.id, a = this.google.accounts().find(x => x.id === c.account); return { ...c, key, tone: i % 8, on: !off.has(key), can: c.kind !== 'canvas' && c.writable && !!a?.caps.includes('calendar.write') && !a.paused && a.status === 'ok' }; });
  }
  // The days from `from` up to, not including, `to`, out of what was read last.
  view(from, to) {
    const v = this.saved(), cals = this.calendars(), by = new Map(cals.map(c => [c.key, c])), copy = this.copies(), rows = [...(copy ? v.events.filter(e => !copy(e)) : v.events), ...(by.has('canvas|canvas') ? this.canvasRows() : [])].filter(e => by.get(e.account + '|' + e.calendarId)?.on && this.within(e, from, to)), best = new Map();
    // The same event in two of the calendars shows once, in the one where it can be changed.
    const rank = e => (this.rights(e, by.get(e.account + '|' + e.calendarId)).can ? 4 : 0) + (e.declined ? 0 : 2) + (e.account === 'link' ? 0 : 1); for (const e of rows) { const k = e.uid ? e.uid + '|' + e.start : `${e.account}|${e.calendarId}|${e.id}`, had = best.get(k); if (!had || rank(e) > rank(had)) best.set(k, e); }
    const sort = (x, y) => x.day.localeCompare(y.day) || (y.allDay - x.allDay) || (y.last.localeCompare(x.last) * (x.allDay ? 1 : 0)) || x.time.localeCompare(y.time) || x.title.localeCompare(y.title), seen = v.ranges.find(r => r.from <= from && r.to >= to), notes = [], mine = this.google.accounts();
    for (const a of mine) { const has = a.caps.includes('calendar.read'); if (!has || a.paused) continue; if (a.status === 'reconnect') notes.push({ kind: 'reconnect', account: a.id, text: `Google ended the sign-in for ${a.email}, so its events can be old.` }); else if (a.off?.includes('calendar')) notes.push({ kind: 'off', account: a.id, text: `Google Calendar is still switched off in the Google project of ${a.email}.` }); else if (!a.caps.includes('calendar.write')) notes.push({ kind: 'write', account: a.id, text: `Golem may look at the calendars of ${a.email}, but not change them.` }); }
    return { from, to, events: rows.length ? [...best.values()].map(e => this.short(e, by.get(e.account + '|' + e.calendarId))).sort(sort) : [], calendars: cals.map(({ id, account, key, email, name, on, tone, can, kind, main, error = '' }) => ({ id, account, key, email, name, on, tone, can, kind, main: !!main, error })), checked: seen?.at || '', any: cals.length > 0 || this.accounts().length > 0, notes, others: mine.filter(a => !a.caps.includes('calendar.read')).map(a => ({ id: a.id, email: a.email })), view: this.look().view };
  }

  // ---- one event ----
  find({ account, calendarId, id }) { return (account === 'canvas' ? this.canvasRows() : this.saved().events).find(e => e.id === id && e.calendarId === calendarId && e.account === account); }
  path(calendarId, id = '') { return `/calendars/${encodeURIComponent(calendarId)}/events${id ? '/' + encodeURIComponent(id) : ''}`; }
  keep(row) { this.store.update('calendar-page', EMPTY, v => { const i = v.events.findIndex(e => e.id === row.id && e.calendarId === row.calendarId && e.account === row.account); if (i >= 0) v.events[i] = row; else v.events.push(row); }); }
  forget(match) { this.store.update('calendar-page', EMPTY, v => { v.events = v.events.filter(e => !match(e)); }); }
  // fresh: asks Google for the newest state. Without internet the saved one comes back and says so.
  async event({ account, calendarId, id, fresh = false }) {
    let e = this.find({ account, calendarId, id }), repeats = '', stale = false; const c = this.calendars().find(x => x.account === account && x.id === calendarId) || { name: '', tone: 0, writable: false };
    if (fresh && account !== 'link' && account !== 'canvas') try {
      const raw = await this.google.api(account, 'calendar', this.path(calendarId, id)); if (raw.status === 'cancelled') throw Object.assign(new Error(''), { code: '404' }); const row = this.row(raw, c.id ? c : { id: calendarId, account }); if (row) { e = row; if (this.find({ account, calendarId, id })) this.keep(row); }
      if (e?.series) repeats = repeatText((await this.google.api(account, 'calendar', this.path(calendarId, e.series)).catch(() => ({}))).recurrence) || 'Repeats';
    } catch (x) { if (['404', '410'].includes(x.code)) { this.forget(r => r.id === id && r.account === account && r.calendarId === calendarId); throw gone(); } if (!e) throw x; stale = true; }
    if (!e) throw gone(); return this.whole(e, c, { repeats: repeats || (e.series ? 'Repeats' : ''), stale });
  }
  whole(e, c, { repeats = '', stale = false } = {}) {
    const about = pieces(e.about), place = pieces(e.place, 500), text = place.filter(p => !p.url).map(p => p.text).join(' ').replace(/^[\s,;|-]+|[\s,;|-]+$/g, '').replace(/\s+/g, ' '), all = [], seen = new Set(), add = (kind, url, title = '') => { if (!url || seen.has(url)) return; seen.add(url); const name = callName(url); all.push({ kind: name ? 'call' : kind, url, title: name ? name : title && link(title) !== url ? clip(title, 150) : '', host: hostOf(url) }); };
    add('call', e.call, e.callName || 'Video call'); if (all[0] && !callName(all[0].url)) all[0].title = e.callName || 'Video call'; for (const f of e.files) add('file', f.url, f.title); if (e.source) add('source', e.source.url, e.source.title); for (const p of [...place, ...about]) if (p.url) add('link', p.url, p.text);
    const calls = all.filter(l => l.kind === 'call'), r = this.rights(e, c), z = e.zone && !e.allDay && P.validZone(e.zone) && e.zone !== P.localZone() ? e.zone : ''; let there = '';
    if (z) try { const f = (t, o) => new Date(t).toLocaleTimeString('en-US', { timeZone: z, hour: 'numeric', minute: '2-digit', ...o }), w = P.utcToZoned(Date.parse(e.start), z), same = w.date === this.first(e) && w.time === localTime(new Date(e.start)); there = same ? '' : `${f(e.start)} to ${f(e.end)} in ${z.split('/').at(-1).replace(/_/g, ' ')}`; } catch { /* a zone this PC does not know */ }
    const guests = e.guests.filter(g => !g.me).map(g => ({ name: g.name || g.email || 'Guest', email: g.email, answer: { accepted: 'Going', declined: 'Not going', tentative: 'Maybe' }[g.answer] || 'No answer yet', organizer: g.organizer }));
    return { ...this.short(e, c), about, aboutText: plain(e.about), placeText: text, placeUrl: place.find(p => p.url)?.url || '', map: text && !/^(online|virtual|remote|zoom|google meet|tbd|tba|n\/a|home)$/i.test(text) ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(text) : '', join: calls[0] || null, links: all.filter(l => l !== calls[0]).slice(0, 30), phone: e.phone, guests, organizer: e.organizer, web: e.web, email: c.email || '', repeats, there, stale, course: e.course || '', done: !!e.done, ...(e.read ? { read: e.read } : {}), kind: c.kind || 'google', etag: e.etag, ...r, need: r.need || '' };
  }

  // ---- the owner's own changes ----
  // Start and end the way Google wants them. Switching between a whole day and a time has to clear the other one.
  when({ allDay, date, time, endDate, endTime }, zone) {
    if (allDay) { const last = endDate || date; if (last < date) throw new Error('It has to end after it starts.'); return { start: { date, dateTime: null, timeZone: null }, end: { date: plus(last, 1), dateTime: null, timeZone: null } }; }
    if (!time) throw new Error('Fill in when it starts.'); const at = (d, t) => { const x = dayAt(d); x.setHours(+t.slice(0, 2), +t.slice(3), 0, 0); return x; }, s = at(date, time), e = endTime ? at(endDate || date, endTime) : new Date(+s + 36e5); if (e < s) throw new Error('It has to end after it starts.'); if (e - s > 60 * DAY) throw new Error('That is too long for one event. Choose All day.'); return { start: { dateTime: s.toISOString(), timeZone: zone, date: null }, end: { dateTime: e.toISOString(), timeZone: zone, date: null } };
  }
  door(account, calendarId) { const c = this.calendars().find(x => x.account === account && x.id === calendarId); if (!c?.can) throw new Error(account === 'link' || account === 'canvas' ? 'Golem can only read this calendar.' : 'Golem may not change this calendar. Connect the account again and tick "Change events".'); return c; }
  said(e) { const t = { 403: 'Google did not allow this change. Only the organizer, or somebody with the right to edit this calendar, can make it.', 404: gone().message, 410: gone().message, 412: 'This event was changed somewhere else in the meantime. Look at it again, then make your change.' }[e.code]; return t ? Object.assign(new Error(t), { code: e.code }) : e; }
  // notify: Google emails the guests. Only when the owner ticked it on the box that names them.
  async save(i) {
    const c = this.door(i.account, i.calendarId), zone = P.localZone(), query = { sendUpdates: i.notify ? 'all' : 'none' }, body = {}; if (i.title !== undefined) { if (!i.title) throw new Error('Give the event a name.'); body.summary = i.title; } if (i.place !== undefined) body.location = i.place; if (i.about !== undefined) body.description = i.about;
    if (!i.id) { if (!i.title) throw new Error('Give the event a name.'); if (!i.date) throw new Error('Choose the day.'); const w = this.when(i, zone), bare = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null)); let r; try { r = await this.google.api(c.account, 'calendar', this.path(c.id), { method: 'POST', query, body: { ...body, start: bare(w.start), end: bare(w.end), ...(REPEATS[i.repeat] ? { recurrence: [REPEATS[i.repeat]] } : {}) } }); } catch (e) { throw this.said(e); } if (!r.id) throw new Error('Google did not confirm the event.'); this.calendar.own.add(r.id); if (!r.recurrence) { const row = this.row(r, c); if (row) this.keep(row); } this.note('Calendar event added', i.title, c, i); return { id: r.id }; }
    const had = this.find(i), may = had && this.rights(had, c); if (may && !may.can) throw new Error(may.why); if (i.scope === 'all' && !had) throw gone(); let target = i.id, etag = i.etag;
    if (i.scope === 'all' && had?.series) {
      target = had.series; const master = await this.google.api(c.account, 'calendar', this.path(c.id, target)).catch(e => { throw this.said(e); }); etag = master.etag;
      if (i.date) {
        if (!!i.allDay !== had.allDay) throw new Error('Changing between a time and a whole day only works for one event at a time here. Open it in Google Calendar to change them all.'); const w = this.when(i, zone);
        if (had.allDay) { if (i.date !== had.start) throw this.oneDay(); const long = between(w.start.date, w.end.date), st = master.start.date; body.start = { date: st }; body.end = { date: plus(st, long) }; }
        // The clock time where the series lives, so that it stays right when the clocks change.
        else { const z = master.start.timeZone || had.zone || zone, was = P.utcToZoned(Date.parse(had.start), z), is = P.utcToZoned(Date.parse(w.start.dateTime), z), end = P.utcToZoned(Date.parse(w.end.dateTime), z); if (is.date !== was.date) throw this.oneDay(); const first = P.utcToZoned(Date.parse(master.start.dateTime), z).date; body.start = { dateTime: `${first}T${is.time}:00`, timeZone: z }; body.end = { dateTime: `${plus(first, between(is.date, end.date))}T${end.time}:00`, timeZone: z }; }
      }
    } else if (i.date) Object.assign(body, this.when(i, had?.zone && !had.allDay ? had.zone : zone));
    if (!Object.keys(body).length) return { id: i.id }; let r; this.calendar.own.add(target); try { r = await this.google.api(c.account, 'calendar', this.path(c.id, target), { method: 'PATCH', query, body, headers: etag ? { 'If-Match': etag } : {} }); } catch (e) { throw this.said(e); }
    if (target === i.id) { const row = this.row(r, c); if (row) this.keep(row); } else this.forget(e => e.series === target && e.account === c.account && e.calendarId === c.id); this.note(target === i.id ? 'Calendar event changed' : 'All events of a series changed', i.title || had?.title || '', c, i); return { id: r.id };
  }
  oneDay() { return new Error('All events of a series can get another time here, but not another day. Move only this one, or open it in Google Calendar to move them all.'); }
  async remove(i) {
    const c = this.door(i.account, i.calendarId), had = this.find(i), all = i.scope === 'all' && had?.series, may = had && this.rights(had, c), target = all ? had.series : i.id; if (may && !may.can) throw new Error(may.why); if (i.scope === 'all' && !had) throw gone(); this.calendar.own.add(target); try { await this.google.api(c.account, 'calendar', this.path(c.id, target), { method: 'DELETE', query: { sendUpdates: i.notify ? 'all' : 'none' }, headers: !all && i.etag ? { 'If-Match': i.etag } : {} }); } catch (e) { if (!['404', '410'].includes(e.code)) throw this.said(e); }
    this.forget(e => e.account === c.account && e.calendarId === c.id && (all ? e.series === target : e.id === target)); this.note(all ? 'All events of a series removed' : 'Calendar event removed', had?.title || '', c, i); return { note: 'Removed. Google keeps it in the calendar\'s bin for 30 days.' };
  }
  note(action, title, c, i) { this.audit.add({ actor: 'owner', action, target: clip(title, 200), detail: c.name + (i.notify ? ', the guests were emailed' : ''), level: 4, outcome: 'done' }); }
}
module.exports = { CalendarPage, repeatText };
