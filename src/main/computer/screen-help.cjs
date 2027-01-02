'use strict';
function key(value) { return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
// Only exact assignment matches are safe for a rubric or work review. Fuzzy matches could select another class or repeated assignment.
function matchAssignment(items, title, course = '') {
  const wanted = key(title), cls = key(course); if (!wanted) return null;
  const matches = (items || []).filter(a => key(a.title) === wanted && (!cls || key(a.course) === cls));
  return matches.length === 1 ? matches[0] : null;
}
function reviewText(row) {
  if (!row) return 'GradeBot could not review this work.';
  const lines = row.criteria.map(c => {
    const result = c.verdict === 'meets' ? 'meets' : c.verdict === 'not_yet' ? 'not yet' : 'cannot tell from what is visible';
    return `- ${c.name}: ${result}.${c.why ? ' ' + c.why : ''}${c.quote ? ` Evidence: “${c.quote}”` : ''}${c.next ? ` Improve: ${c.next}` : ''}`;
  });
  if (row.counts?.length) lines.push(...row.counts.map(c => `- ${c.name}: ${c.why} ${c.ok ? 'Meets the stated requirement.' : 'Needs more work.'}`));
  return [row.first && `First focus: ${row.first}`, ...lines].filter(Boolean).join('\n');
}
module.exports = { key, matchAssignment, reviewText };
