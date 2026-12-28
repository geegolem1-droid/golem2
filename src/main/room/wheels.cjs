'use strict';
// Python packages for the sealed room, such as numpy or openpyxl. Pyodide's own list and wheels.json name each file with its fingerprint. A file is
// fetched once, only for a run the owner said yes to, and used only when it is exactly that file. Nothing else can be installed in there.
const fs = require('node:fs'), path = require('node:path'), { sha256 } = require('../core/util.cjs'), MORE = require('./wheels.json');
const same = n => String(n).toLowerCase().replace(/[_.]+/g, '-'), BUILT_IN = new Set([...MORE.builtIn, '__future__', '__main__', 'js', 'pyodide', 'pyodide_js', '_pyodide']), MOST = 60_000_000;
class Wheels {
  // pretend: the address of a small server on this PC, automated tests only.
  constructor({ dir, fetch, pretend = '' }) { Object.assign(this, { dir: path.join(dir, 'room-packages'), fetch, pretend }); this.book = null; }
  load() {
    if (this.book) return this.book; const root = path.dirname(require.resolve('pyodide/package.json')), lock = JSON.parse(fs.readFileSync(path.join(root, 'pyodide-lock.json'), 'utf8')), { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), all = new Map(), byImport = new Map();
    for (const p of Object.values(lock.packages)) all.set(same(p.name), { ...p, url: `https://cdn.jsdelivr.net/pyodide/v${version}/full/${p.file_name}` }); for (const p of Object.values(MORE.packages)) all.set(same(p.name), p);
    for (const [k, p] of all) for (const i of p.imports || []) if (!byImport.has(i)) byImport.set(i, k); return this.book = { info: lock.info, all, byImport };
  }
  // Which packages a script needs, by what it imports. unknown: names nobody here has.
  find(imports) {
    const { all, byImport } = this.load(), need = new Set(), unknown = [], add = k => { if (need.has(k)) return; need.add(k); for (const d of all.get(k)?.depends || []) if (all.has(same(d))) add(same(d)); };
    for (const name of imports) { const top = name.split('.')[0]; if (BUILT_IN.has(top)) continue; const k = byImport.get(name) || byImport.get(top) || (all.has(same(top)) && same(top)); if (k) add(k); else unknown.push(top); } return { names: [...need], unknown: [...new Set(unknown)] };
  }
  at(p) { return path.join(this.dir, p.sha256 + '.whl'); }
  missing(names) { const { all } = this.load(); return names.filter(n => !fs.existsSync(this.at(all.get(n)))); }
  // The files, by name. Fetches what is not here yet.
  async get(names, { signal, onStep } = {}) {
    const { all } = this.load(), out = new Map();
    for (const n of names) {
      const p = all.get(n), file = this.at(p); let data = null; try { data = await fs.promises.readFile(file); } catch { /* fetched now */ }
      if (!data || sha256(data) !== p.sha256) {
        onStep?.(`Getting the Python package ${p.name}`); signal?.throwIfAborted(); const r = await this.fetch(this.pretend ? `${this.pretend}/${p.file_name}` : p.url, { signal: AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])]) }).catch(() => null); signal?.throwIfAborted();
        if (!r?.ok) throw new Error(`The Python package ${p.name} could not be fetched. Is this PC online?`); if (+r.headers.get('content-length') > MOST) throw new Error(`The Python package ${p.name} is too large.`); data = Buffer.from(await r.arrayBuffer()); if (sha256(data) !== p.sha256) throw new Error(`The Python package ${p.name} is not the file it should be, so Golem did not use it.`);
        await fs.promises.mkdir(this.dir, { recursive: true }); await fs.promises.writeFile(file + '.part', data); await fs.promises.rename(file + '.part', file);
      } out.set(p.file_name, data);
    } return out;
  }
  lock() { const { info, all } = this.load(); return this.text ||= JSON.stringify({ info, packages: Object.fromEntries([...all].map(([k, { url, size, ...p }]) => [k, p])) }); }
}
// The names a Python text imports from outside itself.
const imports = text => [...String(text).matchAll(/^[ \t]*(?:from[ \t]+([A-Za-z_][\w.]*)[ \t]+import\b|import[ \t]+([^\n#;]+))/gm)].flatMap(m => m[1] ? [m[1]] : m[2].split(',').map(x => x.trim().split(/\s+/)[0]).filter(x => /^[A-Za-z_][\w.]*$/.test(x)));
module.exports = { Wheels, imports, BUILT_IN };
