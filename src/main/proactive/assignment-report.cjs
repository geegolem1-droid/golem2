'use strict';
const { clip } = require('../core/util.cjs');
const DONE = new Set(['in', 'graded', 'excused']);
function when(value) {
  const d = new Date(value); return Number.isNaN(+d) ? 'due time unknown' : `due ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}
function assignmentLine(a, progress, grade, verified) {
  const state = a.turned || {}, id = a.same || a.id, name = clip(a.title, 100), cls = clip(a.course || 'class', 60);
  const submission = DONE.has(state.state) ? 'Canvas shows submitted' : verified && state.by === 'Canvas' ? `Canvas shows not submitted (checked ${state.read ? new Date(state.read).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'during this report'})` : verified ? 'Canvas submission state is not known' : 'Canvas status could not be verified';
  const work = [];
  if (progress?.doc) work.push(`linked Google Doc: ${Number(progress.words || 0).toLocaleString('en-US')} words`);
  if (progress?.far) work.push(`owner-reported progress: ${progress.far.n}% (not independently verified)`);
  if (grade?.state === 'open') work.push(`GradeBot review: not yet on ${(grade.open || []).join(', ') || 'some rubric criteria'}`);
  else if (grade?.state === 'ready') work.push(`GradeBot review: all visible rubric criteria met as of ${new Date(grade.at).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' })}`);
  if (!work.length) work.push('progress could not be measured from linked work or a recent GradeBot review');
  return `• ${name} — ${cls}; ${when(a.due)}; ${submission}. Work evidence: ${work.join('; ')}.`;
}
function formatReport(rows, { verified = true, at = new Date() } = {}) {
  const head = `Assignments still to do — ${at.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, 3 PM`;
  if (!rows.length) return verified ? `${head}\nCanvas shows no unsubmitted assignments in the current assignment list.` : `${head}\nCanvas could not be checked. No assignment or progress status is guessed.`;
  return clip([head, ...rows.map(r => assignmentLine(r.assignment, r.progress, r.grade, verified))].join('\n'), 12000);
}
async function collect(core, signal) {
  let verified = false;
  try {
    await core.canvas.sync({ quick: true, dates: true, signal }); verified = true;
    if (core.canvasWeb?.state().on && core.canvasWeb.state().status === 'in') await core.canvasWeb.read({ quick: false, dates: true, all: true, signal });
  } catch { verified = false; }
  const rows = core.school.assignments().filter(a => !DONE.has(a.turned?.state)).slice(0, 100), out = [];
  for (const a of rows) {
    signal?.throwIfAborted(); const id = a.same || a.id; let progress = null;
    try { progress = await core.progress.look(id, { signal }); } catch { /* not measurable is safer than an inferred percentage */ }
    const p = core.progress.get(id), grade = core.grader.state(id);
    out.push({ assignment: a, progress: { ...p, ...progress }, grade });
  }
  return { rows: out, verified };
}
function install(core) {
  const key = 'canvas-assignment-report';
  core.addJob('3 PM Canvas assignment report', 1, async () => {
    const now = core.now(), day = now.toLocaleDateString('en-CA'); if (now.getHours() < 15 || core.store.get(key, '') === day) return;
    const ctl = new AbortController();
    try {
      const { rows, verified } = await collect(core, ctl.signal), body = formatReport(rows, { verified, at: now });
      core.notices.add({ key: `canvas-progress-${day}`, title: '3 PM assignment progress', body, open: 'school', source: 'Canvas progress report', why: verified ? 'Canvas, linked work and saved rubric checks were read for this report.' : 'Canvas could not be verified; this report labels missing evidence instead of guessing.' });
      core.store.set(key, day);
    } catch (e) { if (e.name !== 'AbortError') core.audit.add({ actor: 'golem', action: '3 PM assignment report failed', outcome: 'failed', detail: clip(e.message, 200) }); }
  });
}
module.exports = { install, collect, assignmentLine, formatReport };
