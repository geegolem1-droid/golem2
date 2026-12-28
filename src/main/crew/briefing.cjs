'use strict';
// What Chronos tells Athena, the owner's screen assistant, about a finished project: what was made, what it is for and how to use it. Written by a script, never with code in it.
const { clip } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs');
const HOW = { page: 'Open Golem, then Agents, Creations, and press it. It runs right there.', picture: 'Open Golem, then Agents, Creations, and press it. It can be saved as a file.', document: 'Open Golem, then Agents, Creations, and press it to read, change or download it.', code: 'Open Golem, then Agents, Creations, and press it to copy or download it. Golem cannot run it.' }, KIND = { page: 'a small app or page', picture: 'a picture', document: 'a document', code: 'a piece of code' };
const plain = t => String(t || '').replace(/(`{3,}|~{3,})[\s\S]*?(\1|$)/g, '[the code is in Golem]').replace(/<(script|style|svg|html)\b[\s\S]*?(<\/\1>|$)/gi, '[the code is in Golem]').replace(/\n{3,}/g, '\n\n').trim();
function briefing({ title, goal, result, proof, made }) {
  return scrub([`Project: ${title}`, `What it is for:\n${clip(plain(goal), 800)}`, `What was made:\n${made.length ? made.map(c => `- "${c.title}", ${KIND[c.kind] || 'something'}`).join('\n') : clip(plain(result), 1500) || 'Nothing that is kept as a file.'}`, `How to use it:\n${made.length ? [...new Set(made.map(c => c.kind))].map(k => '- ' + HOW[k]).join('\n') : 'The result is in Golem, in the Group Chat of this project.'}`, made.length && result && `The team's own words:\n${clip(plain(result), 1200)}`, proof && plain(proof)].filter(Boolean).join('\n\n'));
}
module.exports = { briefing };
