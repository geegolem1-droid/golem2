'use strict';
// Puts a plan right after the AI made it, in the ways a light model gets it wrong: code for somebody who does not write code, and one page cut into
// a script and the page around it, which then never fit together.
const { clip } = require('../core/util.cjs');
const FILM = /\b(3d|blender|autodesk|video|film|movie|animations?|render(ed|ing)?|model(s|ing)?|clip)\b/i, CODE = /\.(html?|js|css)\b|\b(html|javascript|web ?page|web ?site|code|script|game|app)\b/i, FILE = /\.(html?|js|css)\b/i;
function tidy(tasks, goal, { join = false } = {}) {
  for (const t of tasks) { const say = `${t.title} ${t.brief}`; if (['animation', 'operator', 'researcher', 'reviewer', 'writer'].includes(t.agent) && FILE.test(t.title) && CODE.test(say) && !FILM.test(`${say} ${t.agent === 'animation' ? goal : ''}`)) t.agent = 'codebot'; }
  const web = tasks.filter(t => t.agent === 'codebot' && FILE.test(t.title)), page = web.find(t => /\.html?\b/i.test(t.title)); if (!page || web.length < 2 || !(join || web.every(t => t === page || /\.(js|css)\b/i.test(t.title)))) return tasks;
  if (web.filter(t => /\.html?\b/i.test(t.title)).length > 1) return tasks; // really several pages
  page.brief = clip(`Make one complete HTML file with its style and script inside. All of this belongs in it:\n${web.map(t => `- ${t.brief}`).join('\n')}`, 3000); for (const t of web) if (t !== page) tasks.splice(tasks.indexOf(t), 1); return tasks;
}
module.exports = { tidy };
