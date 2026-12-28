// The Calendar: every event by month, week or list, one event with its links, and changing it by hand.
// What stands in an event was often written by somebody else, so it is only ever shown as text, and its links open like those in an email.
import { h, fill, icon, iconBtn, call, run, toast, dialog, select, hhmm, ymd, day, daysTo, dayName, plural, menu, ago, clock } from './lib.js';
import { nav, scope, emit, on } from './state.js';
import { connectGoogle, setClient, calendarWay } from './accounts.js';

const plus = (d, n) => { const x = day(d); x.setDate(x.getDate() + n); return ymd(x); }, sunday = d => plus(d, -day(d).getDay()), between = (a, b) => Math.round((day(b) - day(a)) / 864e5), say = (d, o) => day(d).toLocaleDateString('en-US', o);
const FULL = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, LISTED = 30, HOUR = 46;
const brief = t => hhmm(t).replace(':00', '').replace(' AM', 'a').replace(' PM', 'p'), ref = e => ({ account: e.account, calendarId: e.calendarId, id: e.id });
let at = '', mode = '', shown = null; // where the owner was stays while Golem runs. shown: what the page shows now, for the list on the left

// ---- links ----
// Calls open in the PC's own browser, everything else in Golem's.
const visit = (url, outside = false) => run(async () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const r = await call('calendar:go', { url, outside }); if (r.outside) toast('Opened in your usual browser.'); })();
const linkMenu = (el, url) => menu(el, [{ label: 'Open in Golem\'s browser', icon: 'research', run: () => visit(url) }, { label: 'Open in my usual browser', icon: 'external', run: () => visit(url, true) }, { label: 'Copy the link', icon: 'copy', run: () => { navigator.clipboard.writeText(url); toast('Copied.'); } }]);
const text = parts => parts.map(p => p.url ? [h('button.link', { title: p.url, onclick: () => visit(p.url) }, p.text), p.real && h('span.muted.small', ` (goes to ${p.real})`)] : p.text);

// ---- one event ----
export function whenText(e) {
  const same = e.allDay ? e.day === e.last : e.day === e.endDay || !e.endDay; if (e.allDay) return same ? say(e.day, FULL) : `${say(e.day, { weekday: 'short', month: 'short', day: 'numeric' })} to ${say(e.last, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}`;
  return same ? `${say(e.day, FULL)}, ${hhmm(e.time)}${e.end ? ' to ' + hhmm(e.end) : ''}` : `${say(e.day, { weekday: 'short', month: 'short', day: 'numeric' })}, ${hhmm(e.time)} to ${say(e.endDay, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}, ${hhmm(e.end)}`;
}
const ICON = { call: 'video', file: 'file', source: 'external', link: 'link' }, fact = (ic, ...kids) => h('div.ev-fact', icon(ic, 17), h('div.grow', kids));
function details(e, close) {
  const linkRow = l => h('div.ev-link', h('button.grow', { title: l.url, onclick: () => visit(l.url) }, icon(ICON[l.kind], 16), h('span', h('b', l.title || l.host), l.title && h('span.muted.small', ' ' + l.host))), iconBtn('more', `More for ${l.title || l.host}`, x => linkMenu(x.currentTarget, l.url)));
  return [e.join && h('div.row', h('button.btn.primary', { onclick: () => visit(e.join.url, true) }, icon('video', 16), 'Join ' + (e.join.title === 'Video call' ? 'the call' : e.join.title)), iconBtn('more', 'More for this call', x => linkMenu(x.currentTarget, e.join.url)), e.phone && h('span.muted.small', 'Or call ' + e.phone)),
    fact('clock', h('div', e.kind === 'canvas' ? 'Due ' + (e.allDay ? say(e.day, FULL) : `${say(e.day, FULL)}, ${hhmm(e.time)}`) : whenText(e)), (e.there || e.repeats || e.read) && h('div.muted.small', [e.there, e.repeats, e.read && 'Read in Canvas ' + ago(e.read)].filter(Boolean).join(' · '))),
    (e.placeText || e.placeUrl) && fact('place', h('div', e.placeText || h('button.link', { onclick: () => visit(e.placeUrl) }, 'Link in the place field')), e.map && h('button.link.small', { onclick: () => visit(e.map) }, 'Show on a map')),
    e.links.length > 0 && h('section.ev-part', h('h3', 'Links'), e.links.map(linkRow)),
    e.about.length > 0 && h('section.ev-part', h('h3', 'Details'), h('div.plain.ev-about', text(e.about))),
    e.guests.length > 0 && h('section.ev-part', h('h3', plural(e.guests.length, 'guest')), h('ul.ev-guests', e.guests.map(g => h('li', { title: g.email }, h('span', g.name, g.organizer && h('span.muted.small', ' organizer')), h('span.muted.small', g.answer))))),
    h('div.ev-foot.muted.small', h('i.tone.t' + e.tone), h('span', [e.cal, e.email && e.email !== e.cal && e.email, e.course, e.done && 'Done', e.maybe && 'Not certain yet', e.declined && 'You said no'].filter(Boolean).join(' · '))),
    !e.can && h('div.callout.small', e.why, e.need === 'write' && [' ', h('button.link', { onclick: () => { close(); allow(e.account); } }, 'Allow changes')]), e.stale && h('div.warnline', icon('warning', 15), 'Google could not be reached, so this is how the event looked last time.')];
}
// Opens an event: first as Golem knows it, a moment later as Google has it now.
export async function openEvent(at2, again = () => {}) {
  let e = await call('calendar:event', at2), d = null; const body = h('div.ev'), close = () => d?.close(), extra = h('button.btn.ev-web', { onclick: x => linkMenu(x.currentTarget, e.web) }, 'In Google'), change = h('button.btn.primary', { onclick: () => pick('change') }, 'Change'), drop = h('button.btn.danger', { onclick: () => pick('remove') }, 'Remove'); let answer = '';
  const pick = v => { answer = v; close(); }, draw = () => { fill(body, details(e, close)); change.hidden = drop.hidden = !e.can; const t = d?.querySelector('h2'); if (t) { t.className = 'ev-title t' + e.tone; t.textContent = e.title; } extra.hidden = !e.web; };
  const done = dialog({ title: e.title, body, actions: [{ label: 'Close', value: null }], onopen: x => { d = x; d.classList.add('event'); const a = d.querySelector('.modal-actions'); a.prepend(extra); a.append(drop, change); draw(); } });
  if (!['link', 'canvas'].includes(e.account)) call('calendar:event', { ...at2, fresh: true }).then(x => { e = x; if (d.open) draw(); }).catch(x => { if (!d.open) return; close(); toast(x.message, { bad: true }); again(); });
  await done; if (answer === 'change') { if (await editEvent(e)) again(); } else if (answer === 'remove' && await removeEvent(e)) again();
}
const names = e => { const n = e.guests.map(g => g.name); return n.slice(0, 3).join(', ') + (n.length > 3 ? ` and ${n.length - 3} more` : ''); };
// The people this reaches, by name, before anything is saved. Nothing is sent unless it is ticked.
function guestBox(e, change) { if (!e.guests?.length) return { el: null, on: () => false }; const box = h('input', { type: 'checkbox', onchange: () => change(box.checked) }); return { el: h('div.callout.ev-invited', h('div', `${plural(e.guests.length, 'guest sees', 'guests see')} this change in their calendar: ${names(e)}.`), h('label.check', box, h('span', 'Also email them about it'))), on: () => box.checked }; }
const SCOPE = [['one', 'Only this event'], ['all', 'All events of the series']];
export async function editEvent(e = {}) {
  const fresh = !e.id, cals = fresh ? (await call('calendar:view', { from: ymd(), to: plus(ymd(), 1) })).calendars.filter(c => c.can) : []; if (fresh && !cals.length) { toast('No connected calendar can be changed yet.', { bad: true, action: 'Accounts', onaction: () => nav.go('settings/accounts') }); return false; }
  const next = new Date(); next.setHours(next.getHours() + 1, 0, 0, 0); const start = e.time || (fresh ? `${String(next.getHours()).padStart(2, '0')}:00` : '09:00'), hour = t => `${String((+t.slice(0, 2) + 1) % 24).padStart(2, '0')}:${t.slice(3)}`, night = !e.end && !e.allDay && !(e.id && e.time) && +start.slice(0, 2) === 23; // an hour from 11 PM ends the next day
  let where = (cals.find(c => c.main) || cals[0])?.key, reach = 'one', repeat = 'none', guests = null, d = null;
  const title = h('input.input', { value: e.title === '(No title)' ? '' : e.title || '', maxLength: 300 }), whole = h('input', { type: 'checkbox', checked: !!e.allDay }), from = h('input.input', { type: 'date', value: e.day || ymd() }), t1 = h('input.input', { type: 'time', value: start }), to = h('input.input', { type: 'date', value: night ? plus(e.day || ymd(), 1) : (e.allDay ? e.last : e.endDay) || e.day || ymd() }), t2 = h('input.input', { type: 'time', value: e.end || (e.id && e.time ? e.time : hour(start)) }), place = h('input.input', { value: e.place || '', maxLength: 500 }), about = h('textarea.input', { rows: 5, value: e.aboutText || '', maxLength: 8000 }), was = { title: title.value, place: place.value, about: about.value, when: '' };
  const field = (label, el, cls = '') => h('label.field' + cls, label, el), f1 = field('Starts at', t1), f2 = field('Ends at', t2), dayFrom = field('Starts on', from), dayTo = field('Ends on', to), allBox = h('label.check', whole, h('span', 'All day')), note = h('p.muted.small', { hidden: true }, 'Every event of the series keeps its own day. With a new time, days you once moved or removed by themselves can come back. To move them all to another day, open one in Google.');
  const when = () => JSON.stringify([whole.checked, from.value, to.value, whole.checked ? '' : t1.value, whole.checked ? '' : t2.value]), minutes = () => (day(to.value) - day(from.value)) / 6e4 + (+t2.value.slice(0, 2) * 60 + +t2.value.slice(3)) - (+t1.value.slice(0, 2) * 60 + +t1.value.slice(3)); let long = minutes();
  const show = () => { f1.hidden = f2.hidden = whole.checked; const all = reach === 'all'; for (const x of [from, to, whole]) x.disabled = all; note.hidden = !all; };
  // Moving the start takes the end along, so the event stays as long as it is.
  const follow = () => { if (!from.value || !t1.value) return; if (whole.checked) { to.value = plus(from.value, days); return; } const x = day(from.value); x.setHours(+t1.value.slice(0, 2), +t1.value.slice(3) + Math.max(0, long)); to.value = ymd(x); t2.value = `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; }; let days = Math.max(0, between(from.value, to.value));
  from.addEventListener('change', follow); t1.addEventListener('change', follow); to.addEventListener('change', () => { days = Math.max(0, between(from.value, to.value)); long = minutes(); }); t2.addEventListener('change', () => { if (to.value === from.value && t2.value && t2.value < t1.value) to.value = plus(from.value, 1); else if (to.value === plus(from.value, 1) && t2.value > t1.value && long < 1440) to.value = from.value; long = minutes(); }); whole.addEventListener('change', show); was.when = when(); show();
  const invited = guestBox(e, yes => { const b = d?.querySelector('.modal-actions .primary'); if (b) b.textContent = yes ? `Save and email ${plural(e.guests.length, 'guest')}` : 'Save'; }); guests = invited;
  const save = async () => { try {
    if (!title.value.trim() && (fresh || title.value !== was.title)) throw new Error('Give the event a name.'); if (!from.value || !to.value) throw new Error('Choose the day.'); const time = { allDay: whole.checked, date: from.value, endDate: to.value, ...(whole.checked ? {} : { time: t1.value, endTime: t2.value }) }; if (!whole.checked && (!t1.value || !t2.value)) throw new Error('Fill in when it starts and ends.');
    if (fresh) { const c = cals.find(x => x.key === where); await call('calendar:save', { account: c.account, calendarId: c.id, title: title.value.trim(), ...time, ...(place.value.trim() ? { place: place.value.trim() } : {}), ...(about.value.trim() ? { about: about.value } : {}), repeat }); toast('Added to Google Calendar.'); return true; }
    const p = { ...(title.value !== was.title ? { title: title.value.trim() } : {}), ...(place.value !== was.place ? { place: place.value.trim() } : {}), ...(about.value !== was.about ? { about: about.value } : {}), ...(when() !== was.when ? time : {}) }; if (!Object.keys(p).length) return true;
    await call('calendar:save', { ...ref(e), etag: e.etag, scope: reach, notify: guests.on(), ...p }); toast(reach === 'all' ? 'The whole series is changed in Google Calendar.' : 'Saved in Google Calendar.'); return true;
  } catch (x) { toast(x.message, { bad: true }); return undefined; } };
  return !!await dialog({ title: fresh ? 'New event' : 'Change event', wide: true, body: [e.series && field('Change', select(reach, SCOPE, v => { reach = v; show(); }, 'Change')), field('Name', title), h('div.ev-when', dayFrom, f1, dayTo, f2, allBox), note, fresh && h('div.grid3', field('Repeat', select(repeat, [['none', 'Does not repeat'], ['daily', 'Every day'], ['weekdays', 'Every weekday'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']], v => { repeat = v; }, 'Repeat')), cals.length > 1 && field('Calendar', select(where, cals.map(c => [c.key, c.name + (cals.some(x => x !== c && x.name === c.name) ? ` (${c.email})` : '')]), v => { where = v; }, 'Calendar'))), field('Place or link', place), field('Details', about), invited.el, !fresh && h('p.muted.small', `Saves in ${e.cal}${e.email && e.email !== e.cal ? ', ' + e.email : ''}.`)],
    actions: [{ label: 'Cancel', value: null }, { label: fresh ? 'Add' : 'Save', primary: true, value: save }], onopen: x => { d = x; if (fresh) title.focus(); } });
}
export async function removeEvent(e) {
  let reach = 'one', d = null; const invited = guestBox(e, yes => { const b = d?.querySelector('.modal-actions .danger'); if (b) b.textContent = yes ? `Remove and email ${plural(e.guests.length, 'guest')}` : 'Remove'; });
  const go = async () => { try { await call('calendar:remove', { ...ref(e), etag: e.etag, scope: reach, notify: invited.on() }); toast('Removed. Google keeps it in the calendar\'s bin for 30 days.'); return true; } catch (x) { toast(x.message, { bad: true }); return undefined; } };
  return !!await dialog({ title: `Remove "${e.title}"?`, body: [h('p.muted', whenText(e)), e.series && h('label.field', 'Remove', select(reach, SCOPE, v => { reach = v; }, 'Remove')), invited.el], actions: [{ label: 'Keep it', value: null }, { label: 'Remove', danger: true, value: go }], onopen: x => { d = x; d.classList.add('over-days'); } });
}

// ---- connecting ----
const NEED = ['calendar.read', 'calendar.write'];
async function google(id, want) { const g = await call('google:state'), a = g.accounts.find(x => x.id === id); return connectGoogle(g.caps, a?.role || 'personal', a, want); }
const reload = () => { emit('calendar-again'); }, allow = id => run(async () => { if (await google(id, ['calendar.write'])) reload(); })();
const connect = run(async () => { const way = await calendarWay(); if (!way) return; if (way === 'zapier') { nav.go('plugins'); return; } if (way === 'sign') { if (!(await call('google:state')).client && !await setClient()) return; if (!await google('', NEED)) return; } reload(); });
const welcome = others => h('div.empty.cal-empty', icon('calendar', 34), h('p', 'Connect your calendar and see every event here: open it, use its links, and change it.'), others.map(a => h('button.btn.primary', { onclick: run(async () => { if (await google(a.id, NEED)) reload(); }) }, `Show the calendar of ${a.email}`)), h('button.btn', { class: others.length ? '' : 'primary', onclick: connect }, 'Connect a calendar'));
const noteRow = n => h('div.callout', n.text + ' ', h('button.link', { onclick: () => n.kind === 'write' ? allow(n.account) : n.kind === 'off' ? nav.go('settings/accounts') : run(async () => { if (await google(n.account, [])) reload(); })() }, { write: 'Allow changes', reconnect: 'Connect again', off: 'See how' }[n.kind]));

// ---- the page ----
const tag = (e, d) => { const starts = e.day === d, t = !e.allDay && starts ? brief(e.time) : ''; return h('button.ev-tag.t' + e.tone, { class: [(e.allDay || e.day !== e.last) && 'bar', e.declined && 'no', e.maybe && 'maybe'].filter(Boolean).join(' '), title: `${e.title}\n${whenText(e)}${e.place ? '\n' + e.place : ''}\n${e.cal}`, 'data-id': e.id }, t && h('time', t), h('span', e.title), e.call && icon('video', 12)); };
// Puts events in rows so that none lies over another. Returns the row of each, by its place in the list.
export function lanes(events, from, days) { const taken = [], free = (row, a, b) => { for (let i = a; i <= b; i++) if (taken[row]?.[i]) return false; return true; }; return events.map(e => { const a = Math.max(0, between(from, e.day)), b = Math.min(days - 1, between(from, e.last)); let row = 0; while (!free(row, a, b)) row++; taken[row] ||= []; for (let i = a; i <= b; i++) taken[row][i] = true; return { e, a, b, row }; }); }
const order = list => [...list].sort((x, y) => (between(y.day, y.last) - between(x.day, x.last)) || (y.allDay - x.allDay) || x.time.localeCompare(y.time) || x.title.localeCompare(y.title));

function calendarView(root, rest = '') {
  const sc = scope(), today = () => ymd(); let data = null, from = '', to = '', busy = 0, problem = '', far = LISTED, open = '', gone = false; at ||= today();
  if (/^\d{4}-\d\d-\d\d$/.test(rest)) at = rest; else if (['month', 'week', 'list'].includes(rest)) mode = rest; else if (rest.startsWith('event/')) open = rest.slice(6);
  const title = h('h1'), out = h('div.cal-body'), notes = h('div.cal-notes'), upTo = h('span.muted.small.cal-when', { 'aria-live': 'polite' }), add = h('button.btn.primary.sm.cal-add', { onclick: () => create() }, icon('plus', 15), 'New event'), views = h('div.seg', { role: 'group', 'aria-label': 'View' }), go = (el, ...x) => { el.dataset.go = ''; return el; };
  const again = iconBtn('retry', 'Get the newest events', () => load(true));
  root.append(h('div.mailpage.cal', h('div.mail-head.cal-head', title, h('div.row.cal-move', go(iconBtn('back', 'Earlier', () => step(-1))), go(h('button.btn.sm', { onclick: () => { at = today(); far = LISTED; load(); } }, 'Today')), go(iconBtn('forward', 'Later', () => step(1)))), h('span.grow'), upTo, again, views, add), notes, out));
  const wide = () => out.clientWidth >= 640 || !out.clientWidth, span = () => mode === 'month' ? [sunday(at.slice(0, 8) + '01'), 42] : mode === 'week' ? wide() ? [sunday(at), 7] : [at, 3] : [at, far];
  const step = n => { if (mode === 'month') { const d = day(at.slice(0, 8) + '01'); d.setMonth(d.getMonth() + n); at = ymd(d); } else at = plus(at, n * (mode === 'week' ? wide() ? 7 : 3 : 14)); far = LISTED; load(); };
  const create = run(async (d, time) => { if (data && !data.calendars.some(c => c.can)) { const n = data.notes.find(x => x.kind === 'write'); if (n) allow(n.account); else toast('Golem can only read these calendars.', { bad: true, action: 'Connect one to change', onaction: connect }); return; } if (await editEvent({ day: d || (at > today() && mode !== 'month' ? at : today()), ...(time ? { time } : {}) })) await load(true); });
  const show = e => run(() => openEvent(ref(e), () => load(true)))();

  function month() {
    const first = from, weeks = between(first, plus(at.slice(0, 8) + '28', 4).slice(0, 8) + '01') > 35 ? 6 : 5, high = Math.max(64, (out.clientHeight - 26) / weeks), most = Math.max(1, Math.floor((high - 29) / 22)), now = today(), mine = at.slice(0, 7);
    const grid = h('div.cal-month', { style: { gridTemplateRows: `24px repeat(${weeks},minmax(64px,1fr))` } }, h('div.cal-names', Array.from({ length: 7 }, (_, i) => h('span', say(plus(first, i), { weekday: 'short' })))));
    for (let w = 0; w < weeks; w++) {
      const start = plus(first, w * 7), list = lanes(order(data.events.filter(e => e.day <= plus(start, 6) && e.last >= start)), start, 7), week = h('div.cal-week'), room = Array.from({ length: 7 }, (_, i) => { const top = Math.max(0, ...list.filter(x => x.a <= i && x.b >= i).map(x => x.row + 1)); return top > most ? most - 1 : most; });
      for (let i = 0; i < 7; i++) { const d = plus(start, i), n = day(d).getDate(), label = say(d, FULL); week.append(h('div.cal-cell', { class: [d.slice(0, 7) !== mine && 'other', d === now && 'today'].filter(Boolean).join(' '), style: { gridColumn: i + 1 }, onclick: e => { if (e.target === e.currentTarget) create(d); } }), go(h('button.cal-day', { class: [d.slice(0, 7) !== mine && 'other', d === now && 'today'].filter(Boolean).join(' '), style: { gridColumn: i + 1 }, 'aria-label': `${label}, ${plural(data.events.filter(e => e.day <= d && e.last >= d).length, 'event')}`, title: 'Show this day', onclick: () => { at = d; far = LISTED; choose('list'); } }, n === 1 ? say(d, { month: 'short', day: 'numeric' }) : String(n)))); }
      const fits = x => { for (let i = x.a; i <= x.b; i++) if (x.row >= room[i]) return false; return true; }, seen = list.filter(fits); for (const x of seen) { const el = tag(x.e, plus(start, x.a)); el.style.gridColumn = `${x.a + 1} / ${x.b + 2}`; el.style.gridRow = x.row + 2; if (x.e.day < start) el.classList.add('from'); if (x.e.last > plus(start, 6)) el.classList.add('on'); el.onclick = () => show(x.e); week.append(el); }
      for (let i = 0; i < 7; i++) { const more = list.filter(x => x.a <= i && x.b >= i && !seen.includes(x)).length, d = plus(start, i); if (more) week.append(go(h('button.cal-more', { style: { gridColumn: i + 1, gridRow: most + 1 }, 'aria-label': `${more} more on ${say(d, FULL)}`, onclick: () => { at = d; far = LISTED; choose('list'); } }, seen.some(x => x.a <= i && x.b >= i) ? `${more} more` : plural(more, 'event')))); }
      grid.append(week);
    }
    fill(out, grid);
  }
  function week() {
    const n = wide() ? 7 : 3, days = Array.from({ length: n }, (_, i) => plus(from, i)), now = today(), long = e => e.allDay || between(e.day, e.last) > 1, top = lanes(order(data.events.filter(long)), from, n), cols = { gridTemplateColumns: `52px repeat(${n},minmax(0,1fr))` };
    const strip = h('div.cal-all', { style: cols }, h('span.muted.small', top.length ? 'All day' : ''), top.map(x => { const el = tag(x.e, plus(from, x.a)); el.style.gridColumn = `${x.a + 2} / ${x.b + 3}`; el.style.gridRow = x.row + 1; el.onclick = () => show(x.e); return el; }));
    const column = d => {
      const min = t => +t.slice(0, 2) * 60 + +t.slice(3), list = data.events.filter(e => !long(e) && e.day <= d && e.last >= d).map(e => { const a = e.day < d ? 0 : min(e.time), b = e.last > d ? 1440 : e.end ? min(e.end) || 1440 : a; return { e, a, b: Math.max(b, a + 24) }; }).sort((x, y) => x.a - y.a || y.b - x.b), el = h('div.cal-col', { class: d === now ? 'today' : '', onclick: x => { if (x.target !== el) return; const t = Math.floor(x.offsetY / HOUR * 2) / 2; create(d, `${String(Math.floor(t)).padStart(2, '0')}:${t % 1 ? '30' : '00'}`); } });
      // Events at the same time share the width.
      let group = [], end = -1; const put = () => { const ends = []; for (const x of group) { let c = 0; while (ends[c] > x.a) c++; ends[c] = x.b; x.c = c; } for (const x of group) { const b = tag(x.e, d); b.classList.add('block'); if (x.b - x.a < 45) b.classList.add('low'); Object.assign(b.style, { top: x.a / 60 * HOUR + 'px', height: Math.max(20, (x.b - x.a) / 60 * HOUR - 2) + 'px', left: `calc(${x.c / ends.length * 100}% + 1px)`, width: `calc(${100 / ends.length}% - 4px)` }); b.onclick = () => show(x.e); el.append(b); } group = []; end = -1; };
      for (const x of list) { if (group.length && x.a >= end) put(); group.push(x); end = Math.max(end, x.b); } put(); if (d === now) { const t = new Date(); el.append(h('i.cal-now', { style: { top: (t.getHours() + t.getMinutes() / 60) * HOUR + 'px' } })); } return el;
    };
    const old = out.querySelector('.cal-hours'), keep = old && old.dataset.from === from ? old.scrollTop : null, early = Math.min(7, ...data.events.filter(e => !long(e) && e.time).map(e => +e.time.slice(0, 2)));
    const hours = h('div.cal-hours', { data: { from }, tabindex: '0', 'aria-label': 'Hours of the day' }, h('div.cal-cols', { style: { ...cols, height: 24 * HOUR + 'px' } }, h('div.cal-times', Array.from({ length: 23 }, (_, i) => h('span', { style: { top: (i + 1) * HOUR + 'px' } }, clock(new Date(2000, 0, 1, i + 1)).replace(':00', '')))), days.map(column)));
    fill(out, h('div.cal-weekview', h('div.cal-heads', { style: cols }, h('span'), days.map(d => go(h('button', { class: d === now ? 'today' : '', 'aria-label': say(d, FULL), onclick: () => { at = d; far = LISTED; choose('list'); } }, h('small', say(d, { weekday: 'short' })), h('b', String(day(d).getDate())))))), strip, hours)); hours.scrollTop = keep ?? Math.max(0, early * HOUR - 8);
  }
  function list() {
    const days = Array.from({ length: far }, (_, i) => plus(from, i)), line = (e, d) => { const el = h('button.cal-line', { class: [e.declined && 'no', e.maybe && 'maybe'].filter(Boolean).join(' '), onclick: () => show(e) }, h('i.tone.t' + e.tone), h('time', e.allDay || (e.day < d && e.last > d) ? 'All day' : e.day < d ? 'Until ' + hhmm(e.end) : hhmm(e.time) + (e.end && e.last === e.day ? ' to ' + hhmm(e.end) : '')), h('span.what', h('b', e.title), e.place && h('span.snip', ' - ' + e.place)), e.call && icon('video', 15), h('span.cal-of', e.cal)); return el; };
    const parts = days.map(d => { const rows = data.events.filter(e => e.day <= d && e.last >= d); return rows.length || d === from ? h('section', h('h2', { class: d === today() ? 'today' : '' }, daysTo(d) >= -1 && daysTo(d) <= 1 ? dayName(d) + ', ' : '', say(d, { weekday: daysTo(d) >= -1 && daysTo(d) <= 1 ? undefined : 'long', month: 'long', day: 'numeric', ...(d.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) })), rows.length ? rows.map(e => line(e, d)) : h('p.muted', 'Nothing planned.')) : null; });
    const top = out.querySelector('.cal-list')?.scrollTop || 0, el = h('div.cal-list', parts, h('div.row.pad', go(h('button.btn', { disabled: far >= 90, onclick: () => { far += LISTED; load(); } }, far >= 90 ? 'Press the arrow at the top for later days' : `Show ${LISTED} more days`)))); fill(out, el); if (far > LISTED) el.scrollTop = top;
  }
  const NAME = () => mode === 'month' ? say(at.slice(0, 8) + '01', { month: 'long', year: 'numeric' }) : mode === 'list' ? 'From ' + say(at, { month: 'long', day: 'numeric' }) : (a => { const b = plus(from, wide() ? 6 : 2); return a.slice(0, 7) === b.slice(0, 7) ? say(a, { month: 'long', year: 'numeric' }) : `${say(a, { month: 'short' })} to ${say(b, { month: 'short', year: 'numeric' })}`; })(from);
  function draw() {
    if (gone || !out.isConnected || !data) return; shown = data; emit('calendar-shown', data); title.textContent = NAME(); add.hidden = !data.any;
    fill(views, [['month', 'Month'], ['week', 'Week'], ['list', 'List']].map(([id, label]) => go(h('button', { class: mode === id ? 'on' : '', 'aria-pressed': String(mode === id), onclick: () => choose(id) }, label))));
    upTo.textContent = busy ? 'Looking' : problem ? 'No connection' : data.checked ? 'Checked ' + ago(data.checked) : ''; again.classList.toggle('spinning', !!busy);
    const broken = data.calendars.filter(c => c.error); fill(notes, data.notes.map(noteRow), problem && h('div.callout', problem), broken.length > 0 && !problem && h('div.callout', `Golem could not read ${broken.map(c => c.name).join(', ')} just now, so ${broken.length === 1 ? 'its' : 'their'} events can be old.`));
    if (!data.any) { fill(out, welcome(data.others)); title.textContent = 'Calendar'; return; } ({ month, week, list })[mode]();
  }
  const choose = v => { mode = v; far = LISTED; call('calendar:look', { view: v }).catch(() => {}); load(); };
  // First what Golem knows, at once. Then Google and the links are asked, unless that was done in the last minute.
  let turn = 0; const read = async () => { const n = span(); from = n[0]; to = plus(n[0], n[1]); data = await call('calendar:view', { from, to }); if (!mode) { mode = data.view; return read(); } return data; };
  const load = run(async hard => {
    const mine = ++turn; await read(); if (gone || mine !== turn) return; draw(); if (open) { const [account, calendarId, id] = open.split('/').map(decodeURIComponent); open = ''; void run(() => openEvent({ account, calendarId, id }, () => load(true)))(); }
    if (!data.any || (hard !== true && data.checked && Date.now() - Date.parse(data.checked) < 60e3)) return; busy++; draw(); let r = null, bad = null; try { r = await call('calendar:refresh', { from, to }); } catch (e) { bad = e; } finally { busy--; } if (gone) return; if (bad && bad.code !== 'frozen') throw bad; if (r) problem = r.offline ? 'Google could not be reached, so you see what Golem saw last. Your changes need a connection.' : ''; if (mine === turn) { await read(); draw(); } else draw();
  });
  let size = ''; const watch = new ResizeObserver(() => { const now = `${Math.round(out.clientHeight / 8)}x${wide()}`; if (now === size) return; const first = !size; size = now; if (first || !data?.any) return; if (mode === 'week') load(); else if (mode === 'month') draw(); }); watch.observe(out);
  load(); sc.on('calendar-again', () => load(true)); sc.on('calendar-toggled', () => load()); sc.on('connections', () => { if (!busy) load(); }); sc.every(5 * 60e3, () => { if (!document.hidden && !document.querySelector('dialog[open]')) load(); }); return () => { gone = true; watch.disconnect(); sc.end(); };
}

// ---- the list on the left ----
const toggle = c => run(async () => { await call('calendar:look', { id: c.key, on: !c.on }); await count(); emit('calendar-toggled'); })();
export function calendarSide(link, heading) {
  const all = shown?.calendars || [];
  return [h('div.makers', h('button.maker', { onclick: run(async () => { if (await editEvent({})) reload(); }) }, icon('plus', 20), 'New event')), all.length > 0 && [heading('Calendars', iconBtn('plus', 'Connect another calendar', connect)), all.map(c => h('button.nav.cal-pick', { role: 'checkbox', 'aria-checked': String(c.on), title: [c.name, c.email, c.kind === 'canvas' ? 'Due dates, read only' : c.can ? '' : 'Read only'].filter(Boolean).join('\n'), onclick: () => toggle(c) }, h('i.tone.box.t' + c.tone, { class: c.on ? 'on' : '' }), h('span', c.name), !c.can && icon('lock', 13)))], !all.length && h('button.nav.quiet', { onclick: connect }, 'Connect a calendar'), h('hr'), link('planner', 'Planner', 'planner')];
}
const count = async () => { const d = await call('calendar:view', { from: ymd(), to: plus(ymd(), 1) }); shown = { ...(shown || d), calendars: d.calendars }; emit('calendar-shown', shown); };
export function installCalendar(addView) { addView('calendar', calendarView); count().catch(() => {}); on('connections', () => { count().catch(() => {}); }); }
