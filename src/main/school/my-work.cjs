'use strict';
// What is not turned in yet, and whether the owner's work for it is done. One tool, so that an agent does not have to know which of five to use:
// it asks Canvas what is open, finds the Google Doc that belongs to it, reads that with the sign-in the owner made by hand in Golem's Browser,
// and lets GradeBot hold it against the rubric when the owner asked for that. It only reads. It never names a grade, and it never signs in.
const { s } = require('../core/schema.cjs'), { clip } = require('../core/util.cjs'), { similarity } = require('../knowledge/search.cjs'), { words } = require('./grader.cjs'), { DOC } = require('./progress.cjs'), { CREW } = require('./canvas-web.cjs');
const DONE = ['in', 'graded', 'excused'], MOST = 12, SEARCHES = 6, CHECKS = 3, SHOWN = 8000, FRESH = 3600000, SURE = 0.5, MAYBE = 0.25;
const LINKS = /https:\/\/docs\.google\.com\/document\/[^\s<>"')\]]+/g, NOISE = /\s*[-–|·]\s*Google (Docs|Drive).*$/i, key = a => a.same || a.id;
const VERDICT = { meets: 'meets', not_yet: 'not yet', cannot_tell: 'cannot tell' };
// How well the name of a document fits an assignment, from 0 to 1.
function fits(title, a) { const t = String(title || '').replace(NOISE, '').trim(), name = String(a.title || '').trim(); if (!t || !name) return 0; if (name.length > 5 && t.toLowerCase().includes(name.toLowerCase())) return 1; return Math.max(similarity(t, name), similarity(t, `${name} ${a.course || ''}`)); }

class MyWork {
  constructor(core) { this.core = core; }
  // Ticked off in Golem while Canvas has nothing yet: finished, but not handed in. That is what the owner most wants to hear.
  forgot(a) { return a.turned.state === 'said' && a.turned.read !== undefined && !['paper', 'none', 'tool'].includes(a.turned.how); }
  // A look in Canvas that is hours old says nothing about now.
  stale(a) { return +this.core.now() - Date.parse(a.turned.read) > FRESH; }
  open() { const have = new Set(); return this.core.school.assignments().filter(a => (!a.done || this.forgot(a)) && !DONE.includes(a.turned.state) && !have.has(key(a)) && have.add(key(a))); }
  // Documents that are open in a tab of the Browser.
  tabs() { return (this.core.browser?.tabs || []).map(t => ({ id: DOC.exec(t.url || '')?.[1], title: String(t.title || '').replace(NOISE, '').trim(), from: 'open in the Browser' })).filter(d => d.id); }
  // The owner's own documents with that name, where a Google account is connected. Without one there is nothing to search.
  async drive(a) { const d = this.core.driveDesk; if (!d?.open().length) return []; try { return (await d.list({ app: 'docs', place: 'recent', query: a.title })).rows.filter(r => r.mine && r.kind === 'doc').map(r => ({ id: r.target || r.id, title: r.name, from: 'found in Google Drive' })); } catch { return []; } }
  // { doc } when it is clear which document it is, or { maybe } with names to ask about.
  async find(a, { search = true } = {}) {
    const linked = this.core.progress.get(key(a)).doc; if (linked) return { doc: { ...linked, from: 'linked to this assignment' }, maybe: [] };
    const pick = list => list.map(d => ({ d, n: fits(d.title, a) })).sort((x, y) => y.n - x.n), tabs = pick(this.tabs()); if (tabs[0]?.n >= SURE) return { doc: tabs[0].d, maybe: [] };
    const all = search ? [...tabs, ...pick(await this.drive(a))].sort((x, y) => y.n - x.n) : tabs; if (all[0]?.n >= SURE) return { doc: all[0].d, maybe: [] }; return { doc: null, maybe: [...new Set(all.filter(x => x.n >= MAYBE).map(x => x.d.title))].slice(0, 3) };
  }
  // A link counts only when the owner typed it in this chat. In a project, a call or an email others write the words too, so there it never counts.
  given(link, chatId) {
    const id = DOC.exec(String(link).trim())?.[1]; if (!id) throw new Error('That is not the address of a Google Doc.'); let c = null; try { c = chatId && this.core.chats.get(chatId); } catch { /* gone */ }
    const typed = m => m.role === 'user' && !m.mail && !m.via && !m.texted && !m.told && (String(m.text).match(LINKS) || []).some(l => DOC.exec(l.replace(/[.,;:!?*]+$/, ''))?.[1] === id);
    if (!c || c.project || c.asked || c.kept || !c.messages.some(typed)) throw new Error('Golem opens a document by its link only when the owner wrote that link in this chat. It can also be linked on the page of the assignment in School.'); return { id, title: '', from: 'the link from the owner' };
  }
  async one(a, { doc = null, search = true, check = false, full = false, signal, step }) {
    const { core } = this, t = a.turned, out = { title: a.title, course: a.course, due: a.due, turned_in: this.forgot(a) ? this.stale(a) ? 'the owner ticked it off in Golem. Canvas showed nothing at the last look, which is a while ago' : 'no, the owner ticked it off in Golem, but Canvas shows nothing' : t.state === 'said' ? 'the owner says so, Canvas has not confirmed it' : t.by === 'Canvas' ? 'no, Canvas shows nothing' : 'not known, Canvas did not say' };
    if (['paper', 'none'].includes(t.how)) out.how = t.how === 'paper' ? 'on paper' : 'nothing to hand in online'; const rub = core.rubrics.get(key(a)), has = !!rub && (rub.criteria.length > 0 || !!rub.instructions); out.rubric = rub?.criteria.length ? 'kept' : rub?.instructions ? 'only the instructions of the teacher' : 'none';
    const said = core.progress.get(key(a)).far; if (said) out.owner_said = `${said.n}% done`; const got = doc ? { doc, maybe: [] } : await this.find(a, { search }); if (!got.doc) { out.document = 'none found'; if (got.maybe.length) out.maybe = got.maybe; return out; }
    let d; try { step?.('Opening your Google Doc'); d = await core.progress.read(got.doc.id, signal); } catch (e) { if (signal?.aborted) throw e; out.document = `"${got.doc.title || 'Google Doc'}" could not be opened. ${clip(e.message, 300)}`; return out; }
    const n = words(d.text); out.document = { title: d.title || got.doc.title, found: got.doc.from, words: n, ...(d.account ? { opened_with: d.account } : {}) }; if (n < 3) { out.document.empty = true; return out; }
    if (full) { out.text = d.text.slice(0, SHOWN); if (d.text.length > SHOWN) out.cut = 'Only the beginning is here.'; }
    if (check) if (!has) out.gradebot = 'There is no rubric and no instructions, so GradeBot cannot check it.'; else try { step?.('GradeBot is checking it'); const r = await core.checkWork(key(a), { text: d.text, from: d.title || 'Google Doc', signal }); out.gradebot = { parts: r.criteria.map(c => ({ part: c.name, verdict: VERDICT[c.verdict], why: c.why, ...(c.next ? { next: c.next } : {}) })), counted: r.counts.map(c => `${c.name}: ${c.ok ? 'yes' : 'no'}. ${c.why}`), ...(r.first ? { fix_first: r.first } : {}) }; } catch (e) { if (signal?.aborted) throw e; out.gradebot = 'Could not check it: ' + clip(e.message, 200); }
    return out;
  }
  // Which sign-ins these answers rest on, so that an agent does not have to guess.
  signIns() {
    const { core } = this, w = core.canvasWeb?.state(), name = id => { try { const a = core.browser.account(id); return a.email || a.name; } catch { return ''; } };
    return { canvas: w?.on ? w.status === 'in' ? `signed in${w.who ? ' as ' + w.who : ''}` : `not signed in. ${w.why || 'The owner signs in once, in School, Canvas browsers.'}` : core.canvas.describe().sees ? 'read with an access token' : 'The browser for Canvas is not set up. The owner does that in School, Canvas browsers.', google_docs: `opened with the sign-ins in Golem's Browser${w?.on && name(w.account) ? `, first the account "${name(w.account)}" that is used for Canvas` : ''}` };
  }
  async look({ assignment = '', link = '', check = false }, ctx) {
    const { core } = this; if (link && !assignment) throw new Error('Say which assignment the document is for.'); await core.canvas.fresh?.(ctx); const { signal } = ctx, step = t => ctx.onStep?.(t), base = { signed_in: this.signIns(), note_on_grades: 'Golem says what meets the rubric and what does not. It never names or guesses a grade.' };
    if (assignment) {
      const hit = core.namedWork(assignment)[0], a = hit && core.school.assignments().find(x => key(x) === hit.id); if (!a) throw new Error('There is no assignment with that name on the list. Leave the name out to see all that are open.');
      const row = await this.one(a, { doc: link ? this.given(link, ctx.ref?.chatId) : null, check, full: true, signal, step }); if (DONE.includes(a.turned.state)) row.turned_in = 'yes'; return { note: a.title, open: 'school/' + encodeURIComponent(key(a)), ...base, found: [row] };
    }
    const all = this.open(), rows = all.slice(0, MOST), found = []; let checks = 0, i = 0; for (const a of rows) { signal?.throwIfAborted(); const may = check && checks < CHECKS, r = await this.one(a, { search: i++ < SEARCHES, check: may, signal, step }); if (may && r.gradebot?.parts) checks++; found.push(r); }
    const old = core.school.grades().missing || []; return { note: `${all.length} not turned in`, open: 'school', ...base, found, ...(all.length > rows.length ? { more: `${all.length - rows.length} more are due later: ${clip(all.slice(MOST).map(a => a.title).join('; '), 600)}` } : {}), ...(old.length ? { marked_missing: old.slice(0, 15).map(m => m.title) } : {}) };
  }
}
function install({ core }) {
  const work = core.myWork = new MyWork(core);
  core.actions.add({ id: 'look_at_my_work', title: 'Look at your work', about: 'Use this first when the owner asks what is not turned in, whether their work is done, or how good it is. It lists what Canvas has not got yet, finds the owner\'s Google Doc for it, opens that with the owner\'s own sign-in in Golem\'s Browser (the school account too), and says how long it is. Name one assignment to also get the text. check true: GradeBot holds the work against the rubric; use it when the owner asks if it is done or what it would get. link: only a Google Doc link the owner wrote in this chat. It only reads, and never names a grade. signed_in says which accounts were used.', scope: 'canvas', level: 1, untrusted: true, only: Object.keys(CREW), use: ['chat'],
    input: s.obj({ assignment: s.str({ max: 200, optional: true, description: 'Leave it out for everything that is not turned in' }), check: s.bool({ optional: true }), link: s.str({ max: 600, optional: true }) }), summary: i => [i.assignment || 'Everything not turned in', i.check && 'with GradeBot'].filter(Boolean).join(', '), run: (i, ctx) => work.look(i, ctx) });
}
module.exports = { MyWork, install, fits };
