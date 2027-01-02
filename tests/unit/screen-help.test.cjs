'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { matchAssignment, reviewText } = require('../../src/main/computer/screen-help.cjs');
test('screen assignment matching requires one exact title and class', () => {
  const rows = [{ id: 'cv:1', title: 'Ecosystem project', course: 'Science' }, { id: 'cv:2', title: 'Ecosystem project', course: 'English' }];
  assert.equal(matchAssignment(rows, 'Ecosystem project', 'Science'), rows[0]);
  assert.equal(matchAssignment(rows, 'Ecosystem project'), null, 'same title in two classes is ambiguous');
  assert.equal(matchAssignment(rows, 'The Ecosystem Project', 'Science'), null, 'similar wording is not an exact match');
});
test('screen review reports criteria and improvement directions without inventing examples or a grade', () => {
  const out = reviewText({ first: 'Strengthen your evidence.', criteria: [{ name: 'Evidence', verdict: 'not_yet', why: 'The claim has no cited support.', quote: 'The river changed.', next: 'Add a source that supports this claim.' }], counts: [{ name: 'Length: at least 300 words', why: 'It has 245 words.', ok: false }] });
  assert.match(out, /Evidence: not yet/); assert.match(out, /Improve: Add a source/); assert.match(out, /245 words/);
  assert.doesNotMatch(out, /example|\b[ABCDF][+-]? grade|\d+\/\d+/i);
});
test('a submitted or empty review still has a useful, bounded answer', () => {
  assert.equal(reviewText(null), 'GradeBot could not review this work.');
  assert.match(reviewText({ criteria: [{ name: 'Reasoning', verdict: 'cannot_tell', why: 'Not visible.' }], counts: [] }), /cannot tell from what is visible/);
});
