'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { assignmentLine, formatReport, install } = require('../../src/main/proactive/assignment-report.cjs');
const at = new Date(2026, 4, 4, 15, 0);
const row = { assignment: { id: 'a1', title: 'Research essay', course: 'English', due: '2026-05-05T23:59', done: true, turned: { state: 'open', by: 'Canvas', read: at.toISOString() } }, progress: {}, grade: {} };

test('reports Canvas submission separately from local completion and unknown state', () => {
  const line = assignmentLine(row.assignment, row.progress, row.grade, true);
  assert.match(line, /Canvas shows not submitted/);
  assert.match(line, /progress could not be measured/);
  assert.doesNotMatch(line, /finished|100%/);
  assert.match(assignmentLine({ ...row.assignment, turned: { state: 'open' } }, {}, {}, true), /submission state is not known/);
  assert.match(assignmentLine(row.assignment, {}, {}, false), /status could not be verified/);
});
test('shows each available progress source with its confidence clearly labeled', () => {
  const line = assignmentLine(row.assignment, { doc: { id: 'doc' }, words: 410, far: { n: 65 } }, { state: 'open', open: ['Evidence'] }, true);
  assert.match(line, /410 words/);
  assert.match(line, /owner-reported progress: 65% \(not independently verified\)/);
  assert.match(line, /GradeBot review: not yet on Evidence/);
});
test('empty list distinguishes a successful check from a Canvas failure', () => {
  assert.match(formatReport([], { verified: true, at }), /no unsubmitted assignments/);
  assert.match(formatReport([], { verified: false, at }), /could not be checked/);
});
test('installs an idempotent local 3 PM job and does not run it early', async () => {
  const jobs = [], notices = [], values = new Map();
  const core = { now: () => new Date(2026, 4, 4, 14, 59), addJob: (...x) => jobs.push(x), store: { get: (k, d) => values.get(k) ?? d, set: (k, v) => values.set(k, v) }, notices: { add: x => notices.push(x) }, canvas: { sync: async () => {} }, school: { assignments: () => [] }, audit: { add() {} }, progress: {}, grader: {} };
  install(core); assert.equal(jobs.length, 1); assert.equal(jobs[0][0], '3 PM Canvas assignment report');
  await jobs[0][2](); assert.equal(notices.length, 0);
  core.now = () => new Date(2026, 4, 4, 15, 0); await jobs[0][2](); await jobs[0][2]();
  assert.equal(notices.length, 1); assert.equal(values.get('canvas-assignment-report'), '2026-05-04');
});
