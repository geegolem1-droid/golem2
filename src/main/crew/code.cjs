'use strict';
// Lets High John and Chronos look at the code of the Golem that is running. It only reads, and only files inside the app's own src folder and in Athena, which comes with it.
const fs = require('node:fs'), path = require('node:path'), { describe } = require('../workshop/map.cjs'), { clip } = require('../core/util.cjs');
const ROOT = path.join(__dirname, '../../..'), OK = /\.(cjs|js|css|html|cs)$/, SKIP = new Set(['vendor', 'skills', 'assets', 'node_modules']), PIECE = 24000, MOST = 29500, ROUND = 1500, FEW = [[/^src\/main\/texts\/live\/figure\/acts\//, 'one action each: '], [/^src\/main\/texts\/live\/[^/]+$/, 'the page for video calls: '], [/^src\/renderer\/shell\/js\/bridge/, 'a game of bridge: '], [/^src\/renderer\/shell\/js\/drive/, 'the Drive tab: ']];
let all = null;
const at = f => path.join(ROOT, f), there = dir => fs.existsSync(at(dir)) ? walk(dir) : []; // Athena's own code comes along only to be read; it runs from its own package
const walk = dir => fs.readdirSync(at(dir), { withFileTypes: true }).flatMap(e => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(dir + '/' + e.name) : e.isFile() && OK.test(e.name) ? [dir + '/' + e.name] : []);
const files = () => all ||= [...walk('src'), ...there('anansi/src'), ...there('anansi/ui')].sort(), text = f => fs.readFileSync(at(f), 'utf8').replace(/\r\n/g, '\n');
const line = (t, i) => t.slice(0, i).split('\n').length;
// The parts of one file round a word, which is far less to read than the whole file.
function round(f, t, find) { const low = t.toLowerCase(), w = find.toLowerCase(), parts = []; for (let i = low.indexOf(w); i >= 0 && parts.length < 5;) { const from = Math.max(t.lastIndexOf('\n', i) + 1, i - ROUND / 2), to = Math.min(t.length, i + ROUND); parts.push({ line: line(t, i), text: t.slice(from, to) }); i = low.indexOf(w, to); } return { file: f, find, parts, ...(parts.length ? {} : { note: 'That word is not in this file.' }) }; }
function look({ file, find, from = 0 }) {
  if (file) { const f = file.replace(/\\/g, '/').replace(/^\.?\//, ''); if (!files().includes(f)) throw new Error('Golem has no such file. Leave the file out to get the list.'); const t = text(f); if (find) return round(f, t, find); return { file: f, text: t.slice(from, from + PIECE), ...(t.length > from + PIECE ? { more: `${t.length - from - PIECE} more characters. Ask again with from: ${from + PIECE}` } : {}) }; }
  if (find) { const w = find.toLowerCase(), hits = []; for (const f of files()) { const t = text(f), low = t.toLowerCase(); let n = 0; for (let i = low.indexOf(w); i >= 0 && n < 3 && hits.length < 40; i = low.indexOf(w, i + w.length + 200), n++) hits.push({ file: f, line: line(t, i), at: i, text: t.slice(Math.max(0, i - 160), i + 240) }); } return { find, hits }; }
  // The list has to fit into one answer, so with every file that Golem gets, each line says a little less. Files that belong together (FEW) share one line.
  const rows = files().filter(f => !FEW.some(([dir]) => dir.test(f))).map(f => { const d = describe(f, text(f)); return [f, d.about || d.names.join(', ')]; }); for (const [dir, about] of FEW) { const same = files().filter(f => dir.test(f)); if (same.length) rows.push([path.posix.dirname(same[0]) + '/', about + same.map(f => path.posix.basename(f, '.js')).join(' ')]); }
  for (let most = 80; ; most -= 2) { const list = rows.map(([f, about]) => `${f}: ${f.endsWith('/') ? about : clip(about, most)}`).join('\n'); if (list.length < MOST || most <= 30) return { files: list }; }
}
module.exports = { look, files, text };
