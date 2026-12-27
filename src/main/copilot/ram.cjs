'use strict';
// Copilot's program wants to write every conversation down in plain files. Golem keeps nothing unencrypted, so it gets a small
// disk that only exists in memory and is gone with the conversation.
const { posix } = require('node:path');
function ram() {
  const files = new Map(), dirs = new Set(['/']), at = p => posix.resolve('/', String(p).replace(/\\/g, '/')), none = p => Object.assign(new Error('ENOENT: no such file or directory, ' + p), { code: 'ENOENT' });
  const parents = p => { for (let d = posix.dirname(p); ; d = posix.dirname(d)) { dirs.add(d); if (d === '/') return; } }, below = p => p === '/' ? '/' : p + '/', get = p => { const f = files.get(at(p)); if (!f) throw none(p); return f; };
  const put = (p, data) => { const k = at(p), old = files.get(k); parents(k); files.set(k, { data: Buffer.from(data), born: old?.born || new Date().toISOString(), changed: new Date().toISOString() }); };
  const list = p => { const k = at(p); if (!dirs.has(k)) throw none(p); const out = new Map(); for (const d of dirs) if (d !== k && d.startsWith(below(k))) out.set(d.slice(below(k).length).split('/')[0], 'directory'); for (const f of files.keys()) if (f.startsWith(below(k))) { const [n, ...more] = f.slice(below(k).length).split('/'); out.set(n, more.length ? 'directory' : 'file'); } return [...out].map(([name, type]) => ({ name, type })); };
  return {
    readFile: async p => get(p).data.toString('utf8'), readFileBytes: async p => get(p).data, readFileRange: async (p, from, n) => { const d = get(p).data; return { content: d.subarray(from, n === undefined ? undefined : from + n), byteLength: d.length }; },
    writeFile: async (p, t) => put(p, Buffer.from(t, 'utf8')), writeFileBytes: async (p, b) => put(p, b), appendFile: async (p, t) => put(p, Buffer.concat([files.get(at(p))?.data || Buffer.alloc(0), Buffer.from(t, 'utf8')])),
    exists: async p => files.has(at(p)) || dirs.has(at(p)),
    stat: async p => { const f = files.get(at(p)); if (!f && !dirs.has(at(p))) throw none(p); const t = new Date().toISOString(); return { isFile: !!f, isDirectory: !f, size: f?.data.length || 0, mtime: f?.changed || t, birthtime: f?.born || t }; },
    mkdir: async (p, deep) => { const k = at(p); if (!deep && !dirs.has(posix.dirname(k))) throw none(p); parents(k); dirs.add(k); },
    readdir: async p => list(p).map(x => x.name), readdirWithTypes: async p => list(p),
    rm: async (p, deep, force) => { const k = at(p); if (!files.has(k) && !dirs.has(k)) { if (force) return; throw none(p); } files.delete(k); if (dirs.has(k)) { for (const f of [...files.keys()]) if (f.startsWith(below(k))) files.delete(f); for (const d of [...dirs]) if (d !== '/' && (d === k || d.startsWith(below(k)))) dirs.delete(d); } },
    rename: async (a, b) => { const from = at(a), to = at(b); parents(to); if (files.has(from)) { files.set(to, files.get(from)); files.delete(from); return; } if (!dirs.has(from)) throw none(a); for (const [f, v] of [...files]) if (f.startsWith(below(from))) { files.set(to + f.slice(from.length), v); files.delete(f); } for (const d of [...dirs]) if (d === from || d.startsWith(below(from))) { dirs.delete(d); dirs.add(to + d.slice(from.length)); } }
  };
}
module.exports = { ram };
