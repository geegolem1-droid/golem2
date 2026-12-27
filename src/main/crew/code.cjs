'use strict';
// Lets Chronos look at the code of the Golem that is running. It only reads, and only files inside the app's own src folder.
const fs = require('node:fs'), path = require('node:path'), { describe } = require('../workshop/map.cjs'), { clip } = require('../core/util.cjs');
const ROOT = path.join(__dirname, '../../..'), OK = /\.(cjs|js|css|html|cs)$/, SKIP = new Set(['vendor', 'skills', 'assets', 'node_modules']), PIECE = 24000, MOST = 29500;
let all = null;
const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(dir + '/' + e.name) : e.isFile() && OK.test(e.name) ? [dir + '/' + e.name] : []);
const files = () => all ||= walk('src').sort(), text = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function look({ file, find, from = 0 }) {
  if (file) { const f = file.replace(/\\/g, '/').replace(/^\.?\//, ''); if (!files().includes(f)) throw new Error('Golem has no such file. Leave the file out to get the list.'); const t = text(f); return { file: f, text: t.slice(from, from + PIECE), ...(t.length > from + PIECE ? { more: `${t.length - from - PIECE} more characters. Ask again with from: ${from + PIECE}` } : {}) }; }
  if (find) { const w = find.toLowerCase(), hits = []; for (const f of files()) { const t = text(f), low = t.toLowerCase(); let n = 0; for (let i = low.indexOf(w); i >= 0 && n < 3 && hits.length < 40; i = low.indexOf(w, i + w.length + 200), n++) hits.push({ file: f, at: i, text: t.slice(Math.max(0, i - 160), i + 240) }); } return { find, hits }; }
  // The list has to fit into one answer, so with every file that Golem gets, each line says a little less.
  const rows = files().map(f => { const d = describe(f, text(f)); return [f, d.about || d.names.join(', ')]; }); for (let most = 80; ; most -= 2) { const list = rows.map(([f, about]) => `${f}: ${clip(about, most)}`).join('\n'); if (list.length < MOST || most <= 30) return { files: list }; }
}
module.exports = { look, files };
