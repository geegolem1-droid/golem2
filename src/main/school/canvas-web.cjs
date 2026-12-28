'use strict';
// The Apollo agents read the owner's Canvas from its real pages, each in a browser of its own, without a token and without a calendar link.
// The owner signs in by hand, on the school's own page, in a tab of Golem's Browser. The agents' browsers share that sign-in on this PC and
// nothing else: Golem never sees the password, never fills in a page and never presses anything. When the school's site, its sign-in or a check
// for humans says no, the reading stops, says so, and waits for the owner. No AI is asked for any of this.
const { nowIso, clip } = require('../core/util.cjs'), { cleanUrl } = require('../research/web.cjs'), { similarity } = require('../knowledge/search.cjs'), { textOfFile } = require('../knowledge/library.cjs');
const { CanvasDesk, refused, FILE } = require('./canvas-desk.cjs'), { DeskError } = require('../table/desks.cjs'), { partition } = require('../browser.cjs'), { emailDate } = require('../integrations/canvas.cjs'), P = require('../../shared/planner-core.js');
const BOOK = 'canvas-web', DATA = 'canvas-web-pages', MIN = 6e4, HOUR = 36e5, DAY = 24 * HOUR, MOST = 25, ROUND = 12, FIRST = 40, ACCOUNT = 'Canvas', LINKED = /^\/courses\/\d+\/(?:quizzes|discussion_topics)\/\d+\/?$/;
// Who reads what.
const CREW = { orchestrator: { part: 'classes', say: 'Your list of classes' }, 'assignment-bot': { part: 'list', say: 'Assignments and when they open' }, gradebot: { part: 'grades', say: 'Due times, marks and what is turned in' }, 'calendar-bot': { part: 'news', say: 'Announcements' }, 'rubric-chaser': { part: 'work', say: 'Instructions, rubrics and files' }, 'progress-report-bot': { part: 'late', say: 'One more look before work is due' }, coach: { part: '', say: 'Class pages and files, when you ask' } };
const STOPS = new Set(['out', 'human', 'closed', 'busy', 'strange']); // these end the whole round, the others only one page
const PAGES = { front: '', assignments: '/assignments', grades: '/grades', modules: '/modules', announcements: '/announcements', syllabus: '/assignments/syllabus', files: '/files', pages: '/pages' };
const zoneHere = () => P.localZone();
// "Dec 12 by 11:59pm" the way Canvas writes it, in the time zone Canvas uses for the owner.
function when(text, zone, now) { const iso = emailDate(text, now); if (!iso || !zone || zone === zoneHere()) return iso; const d = new Date(iso), two = n => String(n).padStart(2, '0'); try { return new Date(P.zonedToUtc(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, `${two(d.getHours())}:${two(d.getMinutes())}`, zone)).toISOString(); } catch { return iso; } }
// The exact time stands in the data of the page. When the page shows another day or time next to it, such as a date only for the owner's section, what it shows counts.
function shown(exact, text, zone, now) { const t = zone ? when(text, zone, now) : '', off = t && exact ? Math.abs(Date.parse(t) - Date.parse(exact)) : 0; return !exact ? when(text, zone, now) : off >= MIN && off < 300 * DAY ? t : exact; }

class CanvasWeb {
  // web: Golem's rules for websites (robots.txt, one page a second). pretend: the address of a stand-in, automated tests only.
  constructor({ core, pretend = '' }) { Object.assign(this, { core, pretend, store: core.store }); this.desks = new Map(); this.hands = new Map(); this.listeners = new Set(); this.Desk = CanvasDesk; this.ctl = null; this.doing = new Map(); this.arriving = null; this.watched = null; }
  emit(who = '', what = '') { for (const fn of this.listeners) fn(who, what); }
  get can() { return !!(this.core.windows && this.core.browser); }
  // status: '' before the first sign-in, in, out (Canvas wants a sign-in), stopped (why says what stopped it).
  state() { return { on: false, site: '', account: '', status: '', code: '', why: '', who: '', zone: '', checked: '', classes: [], classesAt: '', notes: {}, ...this.store.get(BOOK, {}) }; }
  patch(p) { this.store.set(BOOK, { ...this.state(), ...p }); this.emit(); }
  data() { return { classes: {}, works: {}, marks: {}, ...this.store.get(DATA, {}) }; }
  keep(fn) { this.store.update(DATA, {}, d => { d.classes ||= {}; d.works ||= {}; d.marks ||= {}; fn(d); }); }
  // Tells the rest of Golem whether these pages are a source, and whether they can be seen right now.
  report() { const s = this.state(); this.core.canvas.patch({ web: s.on, webIn: s.on && ['in', 'checking'].includes(s.status), ...(s.on && s.site ? { school: new URL(s.site).hostname } : {}) }); }
  off(who) { const l = this.core.lockers; return !!l && (l.off(who) || l.level(who, 'canvas') < 1); }

  // ---- setting up and signing in ----
  address(text) { const raw = String(text || '').trim(); if (this.pretend && raw.startsWith(this.pretend)) return this.pretend; const u = cleanUrl(/^https?:/i.test(raw) ? raw : 'https://' + raw); if (u.protocol !== 'https:' || !u.hostname.includes('.')) throw new Error('That is not the address of a Canvas. It looks like yourschool.instructure.com.'); return u.origin; }
  // account: an account of Golem's Browser the owner is signed in with already. Without one, Canvas gets an account of its own there.
  setup({ site, account = '' }) {
    if (!this.can) throw new Error('This works only in the app.'); const origin = this.address(site), s = this.state(), b = this.core.browser; if (account) b.account(account); const own = !account, use = account || b.keepAccount(ACCOUNT).id;
    if (origin !== s.site || use !== s.account) { this.stop('The school was changed.'); this.closeAll(); this.forget(); this.store.set(BOOK, { on: true, site: origin, account: use, own, status: '' }); } else this.patch({ on: true }); this.core.canvas.patch({ settle: true, webOff: false }); this.report(); this.core.audit.add({ actor: 'owner', action: 'Canvas is read from its own pages', target: new URL(origin).hostname }); this.emit(); return this.view();
  }
  signIn() { const s = this.state(), b = this.core.browser; if (!s.site) throw new Error('Type the address of your school\'s Canvas first.'); b.account(s.account); b.reveal(); b.addTab(s.site + '/login', { account: s.account }); this.patch({ asked: nowIso() }); return this.view(); }
  openClass(id) { const s = this.state(), c = s.classes.find(x => x.id === id), b = this.core.browser; if (!c) throw new Error('That class is not in the list any more.'); b.reveal(); b.addTab(`${s.site}/courses/${c.id}`, { account: s.account }); }
  // The account of the Browser in which the owner has Canvas open, or else the one that new tabs use. Google knows them there already.
  prefer() { const b = this.core.browser, { school } = this.core.canvas.state(), t = school && (b.tabs || []).find(x => { try { return new URL(x.url).hostname === school; } catch { return false; } }); return t ? t.account : b.book().current; }
  // Is the owner signed in to Canvas in that account already? One quiet look at the list of classes. Then the agents start, and no sign-in page opens.
  async known() { const s = this.state(); if (!s.on || !s.site) return false; try { await this.make('orchestrator', this.desks).visit('/courses', 'classes', { signal: AbortSignal.timeout(20000) }); } catch { return false; } finally { this.desks.get('orchestrator')?.close(); } this.patch({ status: 'checking', code: '', why: '' }); this.report(); this.begin(); return true; }
  begin() { clearTimeout(this.arriving); this.arriving = setTimeout(() => { this.core.proactive?.run('canvas', { byHand: true }).catch(() => {}); }, 1200); this.arriving.unref?.(); }
  // The owner opened Canvas in the Browser, behind its sign-in, and Golem knows the school from the saved link. All agents are to use the browser,
  // so this sign-in counts and nobody signs in twice. Not after the owner stopped using this, or went back to the link.
  adopt(u, account) { const c = this.core.canvas.state(); if (this.state().on || !this.can || c.by === 'link' || c.webOff || !(c.feed || c.token) || u.hostname !== c.school || !(u.protocol === 'https:' || u.origin === this.pretend) || /^\/log(?:in|out)/.test(u.pathname)) return false; this.setup({ site: u.origin, account }); return true; }
  // Called for every page the owner opens in a tab. When it is Canvas behind its sign-in, the agents can start.
  arrived({ url, account, refused: no }) {
    let u; try { u = new URL(url); } catch { return; } const fresh = this.adopt(u, account), s = this.state(); if (!s.on || account !== s.account) return; const waiting = fresh || s.asked && Date.now() - Date.parse(s.asked) < 30 * MIN;
    if (no && waiting && s.status !== 'in') { this.end({ status: 'stopped', code: 'refused', why: 'Google did not let you sign in inside Golem, so the agents cannot read Canvas this way.' }); this.back(); this.no?.(this.core.canvas.state().link); return; }
    // Some schools have two addresses for the same Canvas. The one the sign-in ended on counts.
    if (u.origin !== s.site) { if (waiting && u.searchParams.get('login_success') === '1' && /\.instructure\.com$/.test(u.hostname) && u.protocol === 'https:') { this.patch({ site: u.origin }); this.closeAll(); } else return; }
    if (/^\/(?:login|logout)/.test(u.pathname) || ['in', 'checking'].includes(s.status)) return; this.patch({ status: 'checking', code: '', why: '' }); this.report(); if (waiting) this.core.ui?.send('canvas-in'); this.begin();
  }
  async signOut() { const s = this.state(); this.stop('You signed out.'); this.closeAll(); if (s.own) await this.core.browser.signOut(s.account).catch(() => {}); else if (s.site) await this.core.browser.ses(s.account).clearStorageData({ origin: s.site }); this.patch({ status: 'out', code: '', why: 'You signed out.', who: '' }); this.report(); this.core.audit.add({ actor: 'owner', action: 'Signed out of Canvas in Golem' }); return this.view(); }
  async remove() { const s = this.state(); this.stop('Canvas was removed.'); this.closeAll(); if (s.own) await this.core.browser.removeAccount(s.account).catch(() => {}); this.store.delete(BOOK); this.forget(); this.core.canvas.patch({ webOff: true }); this.report(); this.core.audit.add({ actor: 'owner', action: 'Canvas is no longer read from its pages' }); this.emit(); return this.view(); }
  // Nothing was read from these pages yet, so until then the calendar link or the token counts again.
  forget() { this.store.delete(DATA); this.back(); }
  back() { this.core.canvas.patch({ ways: (this.core.canvas.state().ways || []).filter(w => w !== 'pages') }); }
  choose(id, on) { this.patch({ classes: this.state().classes.map(c => c.id === id ? { ...c, off: !on } : c) }); return this.view(); }
  end(p) { const was = this.state(); this.patch({ ...p, stopped: nowIso() }); this.report(); if (was.status === 'in' && p.status !== 'in') this.lost?.(this.state()); }

  // ---- the browsers ----
  make(who, map) {
    if (!this.can) throw new DeskError('Agents have a browser only in the app.', 'none'); const s = this.state(), old = map.get(who); if (old && old.site === s.site && old.storage === partition(s.account)) return old; old?.close();
    const d = new this.Desk({ who, windows: this.core.windows, web: this.core.web, allow: this.pretend, site: s.site, storage: partition(s.account), change: what => this.emit(who, what || 'state') }); d.look(this.watched === who); map.set(who, d); return d;
  }
  // The one to show for an agent: whichever it used last.
  desk(who) { const a = this.desks.get(who), b = this.hands.get(who); return a && b ? (b.used > a.used ? b : a) : a || b || null; }
  watch(who) { this.watched = who; for (const m of [this.desks, this.hands]) for (const [id, d] of m) d.look(id === who); }
  closeHands() { for (const d of this.hands.values()) d.close(); }
  closeAll() { for (const d of this.desks.values()) d.close(); this.closeHands(); this.desks.clear(); this.hands.clear(); }
  stop(why = 'Stopped.') { this.ctl?.abort(Object.assign(new Error(why), { name: 'AbortError' })); }

  // ---- one round through Canvas ----
  // quick: only what is turned in, right before work is due. dates: that, and what is new, for somebody who asks. Gives what Canvas's own API would give: { courses, work, news, newsFor }.
  async read({ quick = false, dates = false, all = false, signal } = {}) {
    const s = this.state(); if (!s.on || !s.site) throw new Error('Canvas is not set up yet.'); if (!this.can) throw new Error('This works only in the app.'); const ctl = this.ctl = new AbortController(), stop = () => ctl.abort(signal.reason); signal?.addEventListener('abort', stop, { once: true }); const first = !s.checked; let pages = 0, good = 0, bad = null;
    const go = async (who, path, what, o) => { pages++; try { const r = await this.make(who, this.desks).visit(path, what, { signal: ctl.signal, ...o }); if (r.who && r.who !== this.state().who || r.zone !== this.state().zone) this.patch({ who: r.who || this.state().who, zone: r.zone }); good++; return r; } catch (e) { if (ctl.signal.aborted) throw ctl.signal.reason; if (STOPS.has(e.code)) { ctl.abort(e); throw e; } if (['hidden', 'gone'].includes(e.code)) good++; else bad ||= e; return { fault: e }; } };
    const part = async (who, fn) => { if (this.off(who)) return; try { await fn(); } finally { this.doing.delete(who); this.desks.get(who)?.close(); this.emit(); } }, step = (who, n, of, text) => { this.doing.set(who, { n, of, text }); this.emit(); }, old = (t, ms) => all || !t || +this.core.now() - Date.parse(t) >= ms, at = () => this.core.now().toISOString();
    try {
      if (!s.classes.length || (!quick && old(s.classesAt, 12 * HOUR))) await part('orchestrator', async () => {
        step('orchestrator', 1, 1, 'Your classes'); const r = await go('orchestrator', '/courses', 'classes'); if (r.fault) throw r.fault; if (!r.classes.length) { if (!r.ready) throw new DeskError('Golem could not make sense of the list of classes in Canvas.', 'odd'); }
        const had = new Map(this.state().classes.map(c => [c.id, c])); this.patch({ classes: r.classes.slice(0, MOST).map(c => ({ ...c, off: had.get(c.id)?.off || false })), classesAt: at() }); if (first) this.emit();
      });
      const use = this.state().classes.filter(c => !c.off), note = (c, k, text) => { const n = this.state().notes; if ((n[c.id]?.[k] || '') !== text) this.patch({ notes: { ...n, [c.id]: { ...n[c.id], [k]: text } } }); };
      const each = (who, what, path, ms, put) => part(who, async () => { const d = this.data(), todo = use.filter(c => old(d.classes[c.id]?.[what]?.at, ms)); let n = 0; for (const c of todo) { step(who, ++n, todo.length, c.name); const r = await go(who, `/courses/${c.id}${path}`, what); if (r.fault) { note(c, what, r.fault.code === 'hidden' ? 'closed' : clip(r.fault.message, 160)); if (['hidden', 'gone'].includes(r.fault.code)) this.keep(x => { (x.classes[c.id] ||= {})[what] = { at: at(), closed: true, rows: [] }; }); continue; } note(c, what, r.ready ? '' : 'odd'); if (r.ready) this.keep(x => { (x.classes[c.id] ||= {})[what] = { at: at(), rows: r.rows }; put?.(c, r.rows, x); }); } });
      const marks = (c, rows, x) => { for (const r of rows) if (r.score !== null) { const m = x.marks[r.id]; if (!m) x.marks[r.id] = { score: r.score, at: first || x.classes[c.id].seen !== true ? '' : at() }; else if (m.score !== r.score) x.marks[r.id] = { score: r.score, at: at() }; } x.classes[c.id].seen = true; };
      await Promise.all([each('gradebot', 'grades', '/grades', 0, marks), ...(dates ? [each('assignment-bot', 'list', '/assignments', 5 * MIN)] : []), ...(quick ? [] : [each('assignment-bot', 'list', '/assignments', 50 * MIN), each('calendar-bot', 'news', '/announcements', 110 * MIN)])]);
      await Promise.all([part('progress-report-bot', () => this.late(use, go, step, at)), ...(quick ? [] : [part('rubric-chaser', () => this.works(use, go, step, at, all || first ? FIRST : ROUND))])]);
      if (bad && !good) throw bad; // Canvas did not show a single page
      this.patch({ status: 'in', code: '', why: '', checked: at(), pages, stopped: '' }); this.report(); return this.answer(use);
    } catch (e) {
      if (e.name === 'AbortError' || signal?.aborted) throw e; if (STOPS.has(e.code)) { const why = e.host ? `Canvas sent Golem to ${e.host}, so it wants you to sign in, or its address changed.` : { human: 'Canvas wants to know whether a person is there. Golem does not answer that. Open Canvas in the Browser, do it yourself, then press Read now.', out: 'Canvas wants you to sign in again.', closed: e.message + ' Golem leaves it at that.', busy: 'Canvas is slowing Golem down, so it waits a while.' }[e.code] || e.message; if (e.code !== 'busy') this.end({ status: e.code === 'out' ? 'out' : 'stopped', code: e.code, why }); throw Object.assign(new Error(why), { code: 'web-' + e.code }); }
      throw e;
    } finally { signal?.removeEventListener('abort', stop); if (this.ctl === ctl) this.ctl = null; this.doing.clear(); for (const d of this.desks.values()) d.close(); this.emit(); }
  }
  // RubricChaser: the pages of single assignments, the soonest first. One is opened when it is new, and again while it comes closer.
  async works(use, go, step, at, most) {
    const now = +this.core.now(), d = this.data(), todo = []; for (const c of use) for (const a of this.rows(c, d)) { const t = Date.parse(a.due_at) || 0, seen = Date.parse(d.works[a.id]?.at) || 0, age = now - seen; if ((t && t < now - DAY) || (a.submission_types || []).includes('external_tool') || (['submitted', 'graded', 'pending_review'].includes(a.submission?.workflow_state) && seen)) continue; if (!seen || (t && t - now < 2 * DAY && age > 12 * HOUR) || (t && t - now < 14 * DAY && age > 3 * DAY) || age > 14 * DAY) todo.push({ c, a, t: t || now + 400 * DAY }); }
    todo.sort((x, y) => x.t - y.t); const list = todo.slice(0, most); let n = 0; for (const { c, a } of list) { step('rubric-chaser', ++n, list.length, a.name); await this.one('rubric-chaser', c, a, go, at); }
  }
  // Progress report bot: where a class keeps its Grades page closed, the page of the assignment says whether the work is in.
  async late(use, go, step, at) { const now = +this.core.now(), d = this.data(), list = use.filter(c => d.classes[c.id]?.grades?.closed || !d.classes[c.id]?.grades).flatMap(c => this.rows(c, d).filter(a => { const t = Date.parse(a.due_at); return t > now - 12 * HOUR && t < now + 2 * DAY && d.works[a.id]?.handed !== true; }).map(a => ({ c, a }))).slice(0, 10); let n = 0; for (const { c, a } of list) { step('progress-report-bot', ++n, list.length, a.name); await this.one('progress-report-bot', c, a, go, at); } }
  async one(who, c, a, go, at) {
    const path = `/courses/${c.id}/assignments/${a.id}`; let r = await go(who, path, 'work', { moves: LINKED }); if (r.fault) { if (['hidden', 'gone'].includes(r.fault.code)) this.keep(x => { x.works[a.id] = { ...x.works[a.id], at: at() }; }); return; }
    if (r.newer) { const plain = await go(who, path + '?assignments_2=false', 'work', { moves: LINKED }); if (!plain.fault && plain.ready && !plain.newer) r = plain; } if (!r.ready) return; const { site } = this.state(), html = r.html.replace(/(href|src)="\/(?!\/)/g, `$1="${site}/`);
    this.keep(x => { x.works[a.id] = { at: at(), files: r.files, locked: r.locked, ...(typeof r.handed === 'boolean' ? { handed: r.handed, when: r.when } : {}) }; const ids = Object.keys(x.works); if (ids.length > 600) for (const i of ids.sort((p, q) => x.works[p].at.localeCompare(x.works[q].at)).slice(0, ids.length - 600)) delete x.works[i]; });
    this.core.canvas.onwork?.([{ id: a.id, name: r.title || a.name, due_at: r.due || a.due_at, description: html, rubric: r.rubric, points_possible: a.points_possible, unsure: r.newer && !r.rubric.length }], c.name);
  }

  // ---- what the pages said, in the shape Canvas itself uses ----
  rows(c, d = this.data()) {
    const { site, zone } = this.state(), now = this.core.now(), k = d.classes[c.id] || {}, out = new Map(), url = id => `${site}/courses/${c.id}/assignments/${id}`;
    for (const g of k.grades?.rows || []) out.set(g.id, { id: g.id, name: g.title, due_at: shown(g.due, g.dueText, zone, now), html_url: url(g.id), submission_types: g.types, points_possible: g.points, read: k.grades.at, web: true, ...(g.known || g.handed || g.excused ? { submission: { workflow_state: g.state && g.state !== 'none' ? g.state : g.handed ? 'submitted' : 'unsubmitted', submitted_at: g.handed ? when(g.when, zone, now) || k.grades.at : '', excused: g.excused, late: g.late, missing: g.missing, score: g.score, graded_at: d.marks[g.id]?.at || '' } } : {}) });
    for (const l of k.list?.rows || []) { let a = out.get(l.id); if (!a) { const w = d.works[l.id]; out.set(l.id, a = { id: l.id, name: l.title, due_at: when(l.dueText, zone, now), html_url: url(l.id), submission_types: typeof w?.handed === 'boolean' ? ['online_upload'] : null, points_possible: null, read: w?.at || k.list.at, web: true, ...(typeof w?.handed === 'boolean' ? { submission: { workflow_state: w.handed ? 'submitted' : 'unsubmitted', submitted_at: w.handed ? when(w.when, zone, now) || w.at : '' } } : {}) }); } if (l.opensText) a.unlock_at = when(l.opensText, zone, now); }
    return [...out.values()];
  }
  answer(use) {
    const d = this.data(), { site, zone } = this.state(), now = this.core.now(), news = [], newsFor = new Set(); for (const c of use) { const n = d.classes[c.id]?.news; if (!n) continue; newsFor.add(c.name); for (const a of n.rows) news.push({ id: a.id, title: a.title, context_code: 'course_' + c.id, posted_at: when(a.whenText, zone, now), html_url: `${site}/courses/${c.id}/discussion_topics/${a.id}` }); }
    return { courses: use.map(c => ({ id: c.id, name: c.name })), work: id => { const c = use.find(x => x.id === String(id)), k = d.classes[id]; if (!c || !k || (!k.grades && !k.list)) throw new Error('Nothing is known about this class yet.'); return this.rows(c, d); }, news, newsFor };
  }
  // What the teacher wrote on the owner's own work, and the files that belong to an assignment.
  about(id) { const no = /^cv:(\d+)$/.exec(id)?.[1]; if (!no || !this.state().on) return null; const d = this.data(); for (const k of Object.values(d.classes)) { const r = k.grades?.rows?.find(x => x.id === no); if (r?.notes?.length || d.works[no]?.files?.length) return { notes: r?.notes || [], files: d.works[no]?.files || [] }; } return d.works[no]?.files?.length ? { notes: [], files: d.works[no].files } : null; }

  // ---- an agent looks something up in a chat ----
  class_(text) { const s = this.state(), q = String(text || '').trim().toLowerCase(), list = s.classes.filter(c => !c.off); if (!q) return null; const hit = list.map(c => ({ c, n: c.id === q ? 9 : c.name.toLowerCase() === q ? 5 : c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()) ? 3 : similarity(c.name, q) })).sort((a, b) => b.n - a.n)[0]; if (!hit || hit.n < 0.2) throw new Error(`There is no class called "${clip(text, 60)}". The classes: ${list.map(c => c.name).join(', ') || 'none yet'}.`); return hit.c; }
  async lookUp(i, ctx) {
    const s = this.state(); if (!s.on) throw new Error('The owner has not set up Canvas in School, Canvas browsers yet.'); if (s.status !== 'in') throw new Error(`Golem cannot see Canvas right now. ${s.why || 'The owner has to sign in first, in School, Canvas browsers.'}`); const who = ctx.agent, d = this.make(who, this.hands), o = { signal: ctx.signal };
    const show = r => ({ note: r.title, title: r.title, text: r.text, ...(r.more ? { more: r.more } : {}), ...(r.links ? { links: r.links } : {}) }), open = async path => { ctx.onStep?.('Opening Canvas'); try { return show(await d.open_(path, o)); } catch (e) { if (['out', 'human'].includes(e.code)) this.end({ status: e.code === 'out' ? 'out' : 'stopped', code: e.code, why: e.message }); throw e; } };
    if (i.do === 'more') return show(await d.more()); if (i.do === 'back') { d.past.pop(); const u = d.past.pop(); if (!u) throw new Error('There is no page before this one.'); return open(u); }
    if (i.do === 'link') { const l = d.links[(i.link || 0) - 1]; if (!l) throw new Error('The open page has no such link.'); const u = new URL(l.url); if (u.origin !== s.site) throw new Error(`That link leads out of Canvas, to ${u.host}. Name it to the owner, or open it with read_page when it is public.`); if (FILE.test(u.pathname)) return this.file(d, u.href, l.text, o); const no = refused(u); if (no) throw new Error(no); return open(u.href); }
    if (i.assignment) { const data = this.data(), q = i.assignment.trim().toLowerCase(), all = s.classes.filter(c => !c.off).flatMap(c => this.rows(c, data).map(a => ({ c, a, n: a.name.toLowerCase() === q ? 5 : a.name.toLowerCase().includes(q) ? 3 : similarity(`${a.name} ${c.name}`, q) }))).sort((x, y) => y.n - x.n)[0]; if (!all || all.n < 0.2) throw new Error('There is no assignment with that name in Canvas.'); return open(`/courses/${all.c.id}/assignments/${all.a.id}`); }
    const c = this.class_(i.class); if (!c) return { note: `${s.classes.length} classes`, classes: s.classes.filter(x => !x.off).map(x => x.name), pages: Object.keys(PAGES) }; return open(`/courses/${c.id}${PAGES[i.page || 'front']}`);
  }
  async file(d, url, label, o) { const f = await d.fetchFile(url, o), name = f.name || label; let text = ''; try { text = await textOfFile(name, f.data); } catch (e) { throw new Error(`"${clip(name, 80)}" is in Canvas, but Golem cannot read this kind of file. ${e.message}`); } return { note: name, title: name, text: clip(text.trim(), 16000) }; }

  // ---- what the window shows ----
  shots() { return Object.fromEntries(Object.keys(CREW).map(w => [w, this.desk(w)?.shot]).filter(([, x]) => x)); }
  view() {
    const s = this.state(), d = this.data(), now = +this.core.now(); return { can: this.can, on: s.on, site: s.site, account: s.account, own: s.own !== false, status: s.status, code: s.code, why: s.why, who: s.who, checked: s.checked, reading: !!this.ctl, accounts: this.can ? this.core.browser.book().list.map(a => ({ id: a.id, name: a.name })) : [], prefer: this.can ? this.prefer() : '', guess: s.site || (this.core.canvas.state().school ? 'https://' + this.core.canvas.state().school : ''), others: !!(this.core.canvas.state().feed || this.core.canvas.state().token), by: this.core.canvas.state().by, link: this.core.canvas.state().link,
      crew: Object.entries(CREW).map(([id, x]) => { const k = this.desk(id), o = this.doing.get(id); return { id, says: x.say, off: this.off(id), ...(o ? { doing: o } : {}), ...(k?.url ? { open: k.open, title: k.title, used: new Date(k.used).toISOString() } : {}) }; }),
      classes: s.classes.map(c => { const k = d.classes[c.id] || {}, rows = this.rows(c, d), isIn = a => !!a.submission && (!!a.submission.submitted_at || ['submitted', 'pending_review', 'graded'].includes(a.submission.workflow_state)) && !a.submission.missing, open = rows.filter(a => Date.parse(a.due_at) > now && !isIn(a) && !a.submission?.excused), n = s.notes[c.id] || {}; return { id: c.id, name: c.name, term: c.term, off: !!c.off, url: `${s.site}/courses/${c.id}`, all: rows.length, due: open.length, handed: rows.filter(isIn).length, rubrics: rows.filter(a => this.core.rubrics?.get('cv:' + a.id)?.criteria.length).length, news: k.news?.rows.length || 0, notes: { grades: n.grades || '', list: n.list || '', news: n.news || '' }, at: k.grades?.at || k.list?.at || '' }; }) };
  }
}
module.exports = { CanvasWeb, CREW, PAGES, when, shown };
