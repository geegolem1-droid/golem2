'use strict';
// The skills Claude Code keeps on this PC. Golem looks there only when the owner presses the button, reads them, and changes nothing.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { front, line } = require('../plugins/front.cjs'), { nice } = require('../plugins/package.cjs'), { clip } = require('../core/util.cjs');
const places = home => [path.join(home, '.claude', 'skills'), path.join(home, '.agents', 'skills')];
// home: another folder in place of the owner's, for automated tests only. Some installers put a link there, so each skill's own folder may be one.
function list(home = os.homedir()) {
  const seen = new Set(), out = [];
  for (const place of places(home)) { let names = []; try { names = fs.readdirSync(place); } catch { /* not there */ } for (const n of names.sort()) try { const dir = fs.realpathSync(path.join(place, n)), text = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'); if (seen.has(dir) || out.length >= 300) continue; seen.add(dir); const { meta } = front(text); out.push({ name: n, dir, title: clip(nice(line(meta.name) || n), 80), about: clip(line(meta.description), 300) }); } catch { /* no skill */ } }
  return out;
}
module.exports = { list, places };
