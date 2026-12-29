'use strict';
// Puts the owner's words into the places a skill left open for them, the way Claude Code does, and cuts long instructions into parts.
const split = args => (String(args).match(/"[^"]*"|'[^']*'|\S+/g) || []).map(w => w.replace(/^(["'])([\s\S]*)\1$/, '$2'));
function fillIn(text, args = '', { vals = {}, names = [] } = {}) {
  const words = split(args), first = /(^|[^\\])\$(0|ARGUMENTS\[0\])(?!\d)/.test(text) ? 0 : 1; let used = false; const at = (n, whole) => { used = true; return words[n] ?? whole; };
  // Claude counts from 0. Older commands counted from 1, and those never mention $0.
  let out = String(text).replace(/\$\{user_config\.(\w+)\}/g, (_, k) => vals[k] ?? '').replace(/\$\{CLAUDE_(?:SKILL_DIR|PLUGIN_ROOT|PROJECT_DIR)\}\/?/g, './').replace(/\$\{CLAUDE_EFFORT\}/g, 'medium').replace(/\$\{CLAUDE_\w+\}/g, '')
    .replace(/(\\?)\$ARGUMENTS\[(\d+)\]/g, (w, q, n) => q ? w.slice(1) : at(+n, w)).replace(/(\\?)\$ARGUMENTS\b/g, (w, q) => q ? w.slice(1) : (used = true, args)).replace(/(\\?)\$(\d)(?!\d|[.,]\d)/g, (w, q, n) => q ? w.slice(1) : at(+n - first, w)).replace(/\\\$(?=\d)/g, '$');
  for (const [i, n] of names.entries()) out = out.replace(new RegExp(`(\\\\?)\\$${n}\\b`, 'g'), (w, q) => q ? w.slice(1) : (used = true, words[i] ?? ''));
  out = out.replace(/(^|[\s(])!`([^`\n]+)`/gm, (_, a, c) => `${a}[Golem does not run this command by itself: ${c}]`).replace(/^```!(.*)\n([\s\S]*?)^```/gm, (_, a, c) => `[Golem does not run these commands by itself:\n${c.trim()}]`);
  return args && !used ? `${out}\n\nARGUMENTS: ${args}` : out;
}
// Long instructions come in parts, cut between two paragraphs where that is possible.
function piece(text, n, room) {
  const parts = []; for (let rest = String(text); rest;) { if (rest.length <= room) { parts.push(rest); break; } let at = rest.lastIndexOf('\n\n', room); if (at < room * 0.6) at = rest.lastIndexOf('\n', room); if (at < room * 0.6) at = room; parts.push(rest.slice(0, at)); rest = rest.slice(at).replace(/^\n+/, ''); }
  const i = Math.min(Math.max(1, Math.round(n) || 1), Math.max(1, parts.length)); return { text: parts[i - 1] || '', at: i, of: Math.max(1, parts.length) };
}
module.exports = { fillIn, piece, split };
