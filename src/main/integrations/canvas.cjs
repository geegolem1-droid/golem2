'use strict';
// Canvas, read only. Four ways in, because schools differ: the pages of Canvas itself, read by the Apollo agents with the sign-in the owner
// made by hand (see src/main/school/canvas-web.cjs), the personal calendar link Canvas gives every student, an access token where the school
// allows one, and the notification emails Canvas already sends.
const { nowIso, clip, localDate, localTime, nice, newId } = require('../core/util.cjs'), { cleanUrl } = require('../research/web.cjs');
const IGNORE = r => /\bsumer\b/i.test(r.title || '') || String(r.id) === '3344/26729'; // the owner excluded this one for good
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Calendar files: folded lines, escapes, all-day and UTC times.
function parseIcs(text) {
  const out = []; let e = null; for (const l of String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) { if (l === 'BEGIN:VEVENT') { e = {}; continue; } if (l === 'END:VEVENT') { if (e) out.push(e); e = null; continue; } const m = e && /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(l); if (m) e[m[1]] = { params: m[2], value: m[3].replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1') }; } return out;
}
function icsTime(x) { if (!x) return ''; const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(x.value.trim()); if (!m) return ''; const [, y, mo, d, h, mi, s, z] = m; if (h === undefined) return `${y}-${mo}-${d}T23:59:00`; return z ? new Date(Date.UTC(+y, mo - 1, +d, +h, +mi, +s)).toISOString() : `${y}-${mo}-${d}T${h}:${mi}:${s}`; }
function feedItems(text) { return parseIcs(text).map(e => { const sum = e.SUMMARY?.value || '', m = /^([\s\S]*?)\s*\[([^\]]+)\]\s*$/.exec(sum), uid = e.UID?.value || '', a = /event-assignment-(?:override-)?(\d+)/.exec(uid); return { id: a ? a[1] : uid || newId('cv'), kind: a ? 'assignment' : 'event', title: clip((m ? m[1] : sum).trim() || 'Untitled', 200), course: clip(m ? m[2] : '', 120), due: icsTime(e.DTSTART), url: /^https:\/\//.test(e.URL?.value || '') ? e.URL.value : '' }; }).filter(x => x.due && !IGNORE(x)); }
// "Dec 12 at 11:59pm" in a Canvas email has no year, so take the nearest one.
function emailDate(text, now = new Date()) { const m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:,? (\d{4}))?(?:,? (?:at |by )?(\d{1,2})(?::(\d\d))? ?([ap])m)?/i.exec(text || ''); if (!m) return ''; const mo = MONTHS.indexOf(m[1].toLowerCase()); let h = m[4] ? +m[4] % 12 + (/p/i.test(m[6]) ? 12 : 0) : 23, y = m[3] ? +m[3] : now.getFullYear(); if (!m[3]) { const d = new Date(y, mo, +m[2]) - now; if (d < -180 * 864e5) y++; else if (d > 200 * 864e5) y--; } const d = new Date(y, mo, +m[2], h, m[4] ? +(m[5] || 0) : 59); return isNaN(d) ? '' : d.toISOString(); }
function fromEmail({ subject, text, date }) {
  const s = subject.replace(/^(re|fwd?):\s*/i, ''), split = x => { const i = x.lastIndexOf(', '); return i > 0 ? [x.slice(0, i), x.slice(i + 2)] : [x, '']; }, link = /https:\/\/[\w.-]+\/courses\/\d+\/(assignments|discussion_topics|announcements|quizzes)\/(\d+)/.exec(text || ''), base = { url: link?.[0] || '', id: link?.[2] || '', at: date }; let m;
  if ((m = /^assignment created\s*[-:]\s*(.+)$/i.exec(s))) { const [title, course] = split(m[1]); return { ...base, kind: 'assignment', title, course, due: emailDate(/due:?\s*(.{0,60})/i.exec(text || '')?.[1], new Date(date)) }; }
  if ((m = /^assignment due date changed\s*[-:]\s*(.+)$/i.exec(s))) { const [title, course] = split(m[1]); return { ...base, kind: 'due_changed', title, course, due: emailDate(/(?:changed to:?|due:?)\s*(.{0,60})/i.exec(text || '')?.[1], new Date(date)) }; }
  if ((m = /^assignment graded\s*[-:]\s*(.+)$/i.exec(s))) { const [title, course] = split(m[1]), g = /score:\s*([\d.]+) out of ([\d.]+)/i.exec(text || ''); return { ...base, kind: 'grade', title, course, score: g ? +g[1] : null, points: g ? +g[2] : null }; }
  return { ...base, kind: 'announcement', title: s, course: /:\s*([^:]+)$/.exec(s)?.[1] || '' };
}
// How work is handed in. Canvas only knows about what is handed in through Canvas itself.
const ONLINE = /^(online_\w+|media_recording|discussion_topic|student_annotation)$/;
function handIn(types) { const t = Array.isArray(types) ? types.filter(Boolean) : []; return !t.length || t.some(x => ONLINE.test(x)) ? 'online' : t.includes('external_tool') ? 'tool' : t.includes('on_paper') ? 'paper' : 'none'; }
// What Canvas says about the owner's own work. A grade alone does not count when Canvas also says the work is missing,
// and work that was given back to do again is open again. Without a submission in the answer the state stays empty: not known.
function workState(s) {
  if (!s) return ''; if (s.excused) return 'excused'; if (s.redo_request) return 'open'; const graded = s.workflow_state === 'graded';
  if (s.submitted_at || ['submitted', 'pending_review'].includes(s.workflow_state)) return graded ? 'graded' : 'in'; return graded && !s.missing ? 'graded' : 'open';
}
const minute = d => Math.floor(Date.parse(d) / 6e4) || 0; // the link and the token write the same time differently
const DAY = 864e5, TOKEN_DAYS = 30; // how long Canvas lets a student's token live
// Which ways are used right now. by: "browser" is how the owner wants it, "link" is the way it was before. Once the agents have read the pages,
// everything in Golem goes by them, and the link and the token are only kept. Until then they go on, so that no due date is missing.
// pages: the browser counts. own: it has read the pages before. any: there is some way in. sees: one that shows what is turned in.
function ways(s) { const other = !!(s.feed || s.token), pages = !!s.web && !(s.by === 'link' && other), own = pages && !!s.ways?.includes('pages'), token = !!s.token && !own, feed = !!s.feed && !own; return { pages, own, useToken: token, useFeed: feed, link: token || feed, any: pages || token || feed, sees: token || (pages && !!s.webIn) }; }
const WORKED_OUT = new Set(Object.keys(ways({}))); // never stored
// When the dates were read, for whoever passes them on. After a sign-out they are old, and it says so.
function readNote(s, now = new Date()) { const w = ways(s || {}); if (!w.any || !s.checked) return ''; const d = new Date(s.checked), at = nice(localDate(d), localTime(d)); return w.pages && !s.webIn && !w.link ? `Last read in Canvas ${at}. Canvas wants a new sign-in since then, so dates can have changed. Say so when you name one.` : +now - d > 3 * 36e5 ? `Last read in Canvas ${at}, so something can have changed since.` : `Read in Canvas ${at}.`; }
class Canvas {
  constructor({ store, vault, audit, fetcher, events, now = () => new Date(), pretend = '' }) { Object.assign(this, { store, vault, audit, events, now, pretend }); this.fetch = fetcher || ((...a) => fetch(...a)); this.listeners = new Set(); }
  // web: the pages are a way in. webIn: and the owner is signed in there. The rest comes from ways().
  state() { const s = { school: '', feed: false, token: false, tokenEnds: '', tokenGuess: false, web: false, webIn: false, by: 'browser', email: true, checked: '', error: '', paused: false, items: [], announcements: [], ...this.store.get('canvas', {}) }; return { ...s, ...ways(s) }; }
  // What stands between Golem and Canvas right now, in the owner's words.
  trouble() { const s = this.state(); return s.pages && !s.webIn && !s.link ? this.whyPages?.() || 'Canvas is waiting for your sign-in.' : s.error; }
  // Somebody needs a due date now. With the browser the agents look first when the last look is a while ago, see canvas-install.cjs.
  async fresh() {}
  patch(p) { const { items, announcements, ...s } = this.state(), was = Object.fromEntries(Object.entries(s).filter(([k]) => !WORKED_OUT.has(k))); this.store.set('canvas', { ...was, items, announcements, ...p }); for (const fn of this.listeners) fn(); }
  describe() { const { items, announcements, ...s } = this.state(); return { ...s, assignments: items.length, announcements: announcements.slice(0, 20), on: s.any, error: this.trouble() }; }
  url(text, test) { if (this.pretend && text.startsWith(this.pretend)) return new URL(text); const u = cleanUrl(text.trim().replace(/^webcal:/i, 'https:')); if (u.protocol !== 'https:' || !test(u)) throw new Error('That is not a Canvas address.'); return u; }
  async setFeed(text) { if (!text) { this.vault.delete('canvas-feed'); this.patch({ feed: false }); this.audit.add({ actor: 'owner', action: 'Canvas calendar link removed' }); return; } const u = this.url(text, x => /\/feeds\/calendars\/[\w-]+\.ics$/.test(x.pathname)); await this.readFeed(u.href); this.vault.set('canvas-feed', u.href, { label: 'Canvas calendar link' }); this.patch({ feed: true, school: u.hostname, error: '' }); this.audit.add({ actor: 'owner', action: 'Canvas calendar link saved', target: u.hostname }); }
  async setToken({ site, token, ends = '' }) { if (!token) { this.vault.delete('canvas-token'); this.patch({ token: false, tokenEnds: '', tokenGuess: false }); this.audit.add({ actor: 'owner', action: 'Canvas access removed' }); return; } const u = this.url(/^https?:/.test(site) ? site : 'https://' + site, () => true); if (!/^[\w~]{20,200}$/.test(token)) throw new Error('That does not look like a Canvas token.'); const me = await this.api(u.origin, token, '/users/self'); const until = ends || await this.tokenEnd(u.origin, token); this.vault.set('canvas-token', JSON.stringify({ site: u.origin, token }), { label: 'Canvas' }); this.patch({ token: true, tokenEnds: until || localDate(new Date(+this.now() + TOKEN_DAYS * DAY)), tokenGuess: !until, settle: true, school: u.hostname, error: '' }); this.audit.add({ actor: 'owner', action: 'Canvas connected', target: u.hostname }); return { name: clip(me.name || '', 80) }; }
  // Canvas can be asked about a token by the first letters of it. Schools may refuse that, and then the end is a guess.
  async tokenEnd(origin, token) { for (const hint of new Set([token.split('~').at(-1).slice(0, 5), token.slice(0, 5)])) try { const t = Date.parse((await this.api(origin, token, '/users/self/tokens/' + encodeURIComponent(hint))).expires_at || ''); if (t > +this.now()) return localDate(new Date(t)); } catch { /* not allowed at this school */ } return ''; }
  async disconnect() { await this.offPages?.(); this.vault.delete('canvas-feed'); this.vault.delete('canvas-token'); this.store.delete('canvas'); this.store.update('ext', {}, e => { delete e.canvasFeed; delete e.canvasUnlocks; }); this.audit.add({ actor: 'owner', action: 'Canvas disconnected' }); for (const fn of this.listeners) fn(); }
  async get(url, headers = {}) { let u = url; for (let i = 0; i < 4; i++) { const r = await this.fetch(u, { headers, redirect: 'manual', signal: AbortSignal.timeout(25000) }); if (r.status >= 300 && r.status < 400) { const n = new URL(r.headers.get('location') || '', u); if (n.origin !== new URL(u).origin) throw new Error('Canvas sent Golem to a sign-in page. Copy the link again from Canvas.'); u = n.href; continue; } if (r.status === 401 || r.status === 403) throw Object.assign(new Error(r.status === 401 ? 'Canvas no longer accepts this access. Connect it again.' : 'Canvas is limiting requests or your school blocked this. Golem will try later.'), { code: String(r.status) }); if (!r.ok) throw new Error('Canvas answered with a problem (' + r.status + ').'); return r; } throw new Error('Canvas kept redirecting.'); }
  async readFeed(url) { const t = await (await this.get(url)).text(); if (!/^\s*BEGIN:VCALENDAR/.test(t)) throw new Error('That address did not return a calendar.'); return feedItems(t.slice(0, 5_000_000)); }
  async api(origin, token, path) { const out = []; let u = origin + '/api/v1' + path; for (let i = 0; i < 10 && u; i++) { const r = await this.get(u, { Authorization: 'Bearer ' + token, Accept: 'application/json' }), j = await r.json(); if (!Array.isArray(j)) return j; out.push(...j); const n = /<([^>]+)>;\s*rel="next"/.exec(r.headers.get('link') || '')?.[1]; u = n && new URL(n).origin === origin ? n : ''; } return out; }
  // Reads everything, compares it with last time and reports only what changed.
  // Two checks at the same time share one look. quick: only what is turned in, right before work is due.
  // dates: also what is new. A small look that is under way is not enough for somebody who needs a bigger one.
  sync(o = {}) { const size = o.quick ? o.dates ? 1 : 0 : 2; if (this.looking && this.size < size) return this.looking.catch(() => {}).then(() => this.sync(o)); if (this.looking) return this.looking; this.size = size; return this.looking = this.read(o).finally(() => { this.looking = null; }); }
  async read(o = {}) {
    const st = this.state(); if (!st.any) return { changes: [] }; const at = this.now().toISOString(), first = !st.checked || !!st.settle; let got = null, error = '';
    // The browser first. Before its first round, or when the owner went back to them, the access token and then the calendar link are used too.
    if (st.pages && !st.webIn) { error = this.whyPages?.() || ''; if (!st.link) throw new Error(this.trouble()); }
    if (st.pages && st.webIn && this.pages) try { const p = await this.pages(o); got = await this.gather(p.courses, async c => p.work(c.id), at, p); got.source = 'pages'; } catch (e) { if (o.signal?.aborted || e.name === 'AbortError' || !st.link) throw e; error = clip(e.message, 200) + (st.useToken ? ' Golem uses the access token for now.' : ' Golem only sees due dates for now.'); }
    if (!got && st.useToken) try {
      const { site, token } = JSON.parse(this.vault.get('canvas-token')), courses = (await this.api(site, token, '/courses?enrollment_state=active&per_page=50')).filter(c => c.id && c.name); let news = null;
      const all = await this.gather(courses, async c => { const list = await this.api(site, token, `/courses/${c.id}/assignments?include[]=submission&per_page=100&order_by=due_at`); try { this.onwork?.(list.filter(a => a && !IGNORE({ id: a.id, title: a.name })), c.name); } catch { /* the due dates matter more */ } return list; }, at);
      try { news = await this.api(site, token, '/announcements?' + courses.slice(0, 20).map(c => 'context_codes[]=course_' + c.id).join('&') + '&per_page=30'); } catch { /* some schools turn this off */ } got = { ...all, source: 'token', ...(news ? { announcements: this.told(news, courses) } : {}) };
    } catch (e) { if (e.code !== '401' || !st.useFeed) throw e; error = 'Canvas no longer accepts the access token, so Golem only sees due dates. Add a new token in Systems, Accounts.'; }
    if (!got) got = { items: (await this.readFeed(this.vault.get('canvas-feed'))).filter(x => x.kind === 'assignment').map(x => ({ ...x, read: at })), source: 'feed' };
    const { items } = got, now = this.state(), announcements = got.announcements || now.announcements, old = new Map(now.items.map(i => [i.id, i])), had = new Set(now.had), day = localDate(this.now()), changes = [], source = !!st.ways && !st.ways.includes(got.source); // the first look through another way only learns what is there
    if (got.grades) this.store.update('ext', {}, e => { e.canvasUnlocks = { items: got.unlocks.slice(0, 1000), at }; });
    if (!first) for (const i of items) { const o1 = old.get(i.id); if (!o1) { if (!source && !had.has(i.id) && (i.due || '').slice(0, 10) >= day) changes.push({ ...i, kind: 'assignment' }); } else if (minute(o1.due) !== minute(i.due)) changes.push({ ...i, kind: 'due_changed', was: o1.due }); }
    const knownA = new Set(now.announcements.map(a => a.id)); if (!first && !source && got.announcements) for (const a of announcements) if (!knownA.has(a.id)) changes.push({ ...a, kind: 'announcement' });
    if (got.grades) this.saveGrades(got.grades, first || source ? null : changes); this.finish(items); this.patch({ items: items.slice(0, 1000), announcements: announcements.slice(0, 60), checked: at, error, settle: false, source: got.source, had: [...new Set([...items.map(i => i.id), ...(now.had || [])])].slice(0, 2000), /* one way in shows more than another, and work is new only once */ ways: [...new Set([...(st.ways || []), got.source])] }); for (const c of changes) this.events?.emit('canvas', c); return { changes, count: items.length };
  }
  // Every assignment of every class, in Golem's own shape. A class that does not answer keeps what was known about it.
  async gather(courses, listOf, at, web = null) {
    const items = [], unlocks = [], recent = [], missing = [], before = this.store.get('ext', {}).canvasUnlocks?.items || [], now = +this.now();
    for (const c of courses) {
      let list; try { list = await listOf(c); } catch (e) { if (e.code === '401') throw e; for (const old of before) if (old.courseId === String(c.id)) { unlocks.push(old); if (old.due) items.push(old); } continue; }
      for (const a of list) {
        const s = a.submission, state = workState(s), row = { id: String(a.id), kind: 'assignment', title: clip(a.name, 200), course: clip(c.name, 120), due: a.due_at || '', url: /^https:/.test(a.html_url || '') ? a.html_url : '', courseId: String(c.id), done: ['in', 'graded', 'excused'].includes(state), state, how: a.submission_types === null ? '' : handIn(a.submission_types), turnedIn: s?.submitted_at || '', late: !!s?.late, missing: !!s?.missing, score: typeof s?.score === 'number' ? s.score : null, points: a.points_possible ?? null, read: a.read || at, unlock: a.unlock_at || '', assigned: a.unlock_at || a.created_at || '', assignedKind: a.unlock_at ? 'available' : 'posted' };
        if (IGNORE(row)) continue; if (row.due) items.push(row); unlocks.push(row); if (s?.missing && !s.excused) missing.push({ id: row.id, title: row.title, course: row.course, due: row.due, url: row.url });
        if (s?.graded_at && Date.parse(s.graded_at) > now - 21 * DAY) recent.push({ id: row.id, title: row.title, course: row.course, score: s.score, points: a.points_possible, grade: s.grade, gradedAt: s.graded_at, late: !!s.late, excused: !!s.excused, url: row.url });
      }
    }
    // The pages show news class by class. What is not read yet, and what came by email, stays as it was.
    const announcements = web && [...this.told(web.news, courses), ...this.state().announcements.filter(a => !web.newsFor.has(a.course))].sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    return { items, unlocks, grades: { recent, missing, at }, ...(announcements ? { announcements } : {}) };
  }
  told(list, courses) { return list.map(a => ({ id: 'an' + a.id, title: clip(a.title, 200), course: courses.find(c => 'course_' + c.id === a.context_code)?.name || '', at: a.posted_at, url: /^https:/.test(a.html_url || '') ? a.html_url : '' })); }
  finish(items) { this.store.update('ext', {}, e => { e.canvasFeed = { items: items.map(({ id, title, course, due, url, read = '' }) => ({ id, title, course, due, url, read })), at: nowIso() }; }); }
  saveGrades(g, changes) { this.store.update('ext', {}, e => { const old = e.canvasGrades || { classes: [], recent: [], missing: [] }, seen = new Set((old.recent || []).map(r => r.id + r.gradedAt)); if (changes) for (const r of g.recent) if (!seen.has(r.id + r.gradedAt)) changes.push({ ...r, kind: 'grade' }); e.canvasGrades = { ...old, recent: g.recent.map(r => ({ ...r })), missing: g.missing, at: g.at, classesHidden: true }; }); }
  // Notification emails fill the gaps the calendar link leaves: new due dates sooner, scores, announcements.
  email(m) {
    const st = this.state(); if (!st.email || st.paused) return null; const c = fromEmail(m); if (IGNORE(c)) return null; c.source = 'email'; const id = c.id || `${c.title}|${c.course}`.toLowerCase().slice(0, 150);
    if (['assignment', 'due_changed'].includes(c.kind) && st.own && st.webIn) { this.soon?.(); return null; } // the page has the exact date, so the agents look there
    if (['assignment', 'due_changed'].includes(c.kind) && c.due) { const i = st.items.findIndex(x => x.id === id || (x.title === c.title && (!c.course || x.course.startsWith(c.course.slice(0, 12))))), was = i < 0 ? null : st.items[i]; if (was?.due === c.due) return null; const row = { ...(was || {}), id: was?.id || id, kind: 'assignment', title: c.title, course: was?.course || c.course, due: c.due, url: was?.url || c.url, read: this.now().toISOString() }; if (i < 0) st.items.push(row); else st.items[i] = row; this.finish(st.items); this.patch({ items: st.items }); c.was = was?.due; }
    if (c.kind === 'grade') this.store.update('ext', {}, e => { const g = e.canvasGrades || { classes: [], recent: [], missing: [] }; g.recent = [{ id, title: c.title, course: c.course, score: c.score, points: c.points, gradedAt: c.at, url: c.url }, ...(g.recent || []).filter(r => r.id !== id)].slice(0, 80); g.at = nowIso(); e.canvasGrades = g; });
    if (c.kind === 'announcement') this.patch({ announcements: [{ id: 'mail' + id, title: c.title, course: c.course, at: c.at, url: c.url }, ...st.announcements].slice(0, 60) }); this.events?.emit('canvas', { ...c, id }); return c;
  }
}
module.exports = { Canvas, ways, readNote, handIn, workState, parseIcs, feedItems, emailDate, fromEmail };
