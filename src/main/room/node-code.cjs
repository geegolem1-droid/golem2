'use strict';
// A script written for Node, made ready for the sealed room. A browser knows neither "node:fs" nor import.meta.dirname, so those places are
// pointed at the stand-in in src/room/node.mjs. Nothing else about the script changes.
const path = require('node:path').posix;
const BUILT_IN = new Set(['assert', 'assert/strict', 'buffer', 'child_process', 'cluster', 'crypto', 'dgram', 'dns', 'dns/promises', 'events', 'fs', 'fs/promises', 'http', 'http2', 'https', 'inspector', 'module', 'net', 'os', 'path', 'path/posix', 'perf_hooks', 'process', 'readline', 'readline/promises', 'repl', 'stream', 'stream/promises', 'string_decoder', 'timers', 'timers/promises', 'tls', 'tty', 'url', 'util', 'v8', 'vm', 'worker_threads', 'zlib']);
// What the stand-in really has. The others are known by name and say what they cannot do.
const HAS = new Set(['assert', 'assert/strict', 'buffer', 'crypto', 'events', 'fs', 'fs/promises', 'module', 'os', 'path', 'path/posix', 'perf_hooks', 'process', 'timers', 'timers/promises', 'url', 'util', 'zlib']);
const bare = s => s.replace(/^node:/, ''), names = clause => (/\{([^}]*)\}/.exec(clause || '')?.[1] || '').split(',').map(x => x.trim().split(/\s+as\s+/)[0]).filter(x => /^[\w$]+$/.test(x) && x !== 'default');
const STATIC = /(^|[\n;}])(\s*(?:import|export)\s+)([\w$*{}\s,]*?)(\s*from\s*)(['"])([^'"\n]+)\5/g, ALONE = /(^|[\n;}])(\s*import\s*)(['"])([^'"\n]+)\3/g;
const to = (spec, wanted) => /^\.{1,2}\//.test(spec) ? spec : spec.startsWith('/') ? 'golem://room/disk' + spec : spec.startsWith('file://') ? 'golem://room/disk' + spec.slice(7) : `golem://room/node/${encodeURIComponent(bare(spec))}.mjs${wanted.length ? '?n=' + wanted.join(',') : ''}`;
function ready(text, file) {
  if (/\.json$/i.test(file)) return text; const url = JSON.stringify('file://' + file);
  return text.replace(/^\uFEFF/, '').replace(/^#!.*/, '')
    .replace(STATIC, (_, a, b, clause, from, q, spec) => { const all = /^\s*\*\s*as\s+([\w$]+)\s*$/.exec(clause), dest = to(spec, names(clause)); return `${a}${b}${all && dest.startsWith('golem://room/node/') ? all[1] : clause}${from}${q}${dest}${q}`; })
    .replace(ALONE, (_, a, b, q, spec) => `${a}${b}${q}${to(spec, [])}${q}`)
    .replace(/(^|[^.\w$])import\s*\(/g, (_, a) => `${a}globalThis.__import(${JSON.stringify(file)},`)
    .replace(/\bimport\.meta\.url\b/g, url).replace(/\bimport\.meta\.filename\b/g, JSON.stringify(file)).replace(/\bimport\.meta\.dirname\b/g, JSON.stringify(path.dirname(file)));
}
// One of Node's own modules as a module of its own, with the names somebody asked for.
function part(name, wanted) {
  const id = JSON.stringify(name); const asked = wanted.split(',').filter(x => /^[\w$]+$/.test(x)); if (!BUILT_IN.has(name)) return `export default null;${asked.map(x => ` export let ${x};`).join('')}\nthrow new Error('This script needs the Node package ' + ${id} + ', which is not in the sealed room.');`;
  return `const m = globalThis.__node(${id}); export default m;\n` + asked.map(x => `export const ${x} = globalThis.__pick(m, ${id}, '${x}');`).join('\n');
}
// Written the old way, with require, or the new one, with import.
const isNew = (text, file, packed = '') => /\.mjs$/.test(file) || (!/\.cjs$/.test(file) && (/"type"\s*:\s*"module"/.test(packed) || /(^|\n)\s*(import\s+[\w$*{'"]|export\s+(default|const|function|class|async|\{))/.test(text)));
module.exports = { ready, part, isNew, BUILT_IN, HAS, bare };
