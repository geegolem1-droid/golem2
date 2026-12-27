'use strict';
// GitHub's own Copilot program. Golem does not carry it, because it would make every update many times bigger. It is downloaded from
// npm, where Microsoft puts it for GitHub, when the owner presses Connect, and only used when it is exactly the file this version of Golem knows.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { createHash } = require('node:crypto'), { Readable } = require('node:stream');
// The version belongs to @microsoft/copilot-sdk in package.json: change both together. A test compares them.
const FILE = { version: '2.0.16', url: 'https://registry.npmjs.org/@microsoft/copilot-sdk-win32-x64/-/copilot-sdk-win32-x64-2.0.16.tgz', size: 97117897, sha512: 'ulFSaRYoaG9iyr80msxvPCkKej4k70KT1eIhuwKYMxiX9RDHI4RaK/M4Wb+JGJVAXOiSZItGe01/+1qYnMevsw==', folder: 'win32-x64', exe: 'copilot-runtime.exe' };
const NEEDS = 300e6, clean = b => b.toString('latin1').replace(/\0.*$/s, '');

// Takes the wanted files out of a .tgz, piece by piece, because one of them is 180 MB. want(name) gives the new file name, or nothing.
async function* files(source) {
  let have = [], size = 0, left = 0, pad = 0, head = null; const take = n => { const all = have.length === 1 ? have[0] : Buffer.concat(have), out = all.subarray(0, n); have = all.length > n ? [all.subarray(n)] : []; size -= n; return out; };
  for await (const piece of source) {
    have.push(piece); size += piece.length;
    for (;;) {
      if (left) { if (!size) break; const b = take(Math.min(left, size)); left -= b.length; yield { ...head, data: b, end: !left }; continue; }
      if (pad) { if (size < pad) break; take(pad); pad = 0; continue; }
      if (size < 512) break; const h = take(512); if (!h.some(Boolean)) continue;
      const long = parseInt(clean(h.subarray(124, 136)).trim() || '0', 8), name = [clean(h.subarray(345, 500)), clean(h.subarray(0, 100))].filter(Boolean).join('/'); if (!Number.isInteger(long) || long < 0) throw new Error('The download could not be unpacked.');
      head = { name, kind: String.fromCharCode(h[156] || 48) }; left = long; pad = (512 - long % 512) % 512; if (!long) yield { ...head, data: Buffer.alloc(0), end: true };
    }
  }
  if (left) throw new Error('The download was cut off.');
}
async function unpack(tgz, folder, want) {
  const gz = zlib.createGunzip(), src = fs.createReadStream(tgz); src.on('error', e => gz.destroy(e)); let out = null, count = 0; src.pipe(gz);
  try { for await (const f of files(gz)) { const to = f.kind === '0' ? want(f.name) : ''; if (to) { out ||= await fs.promises.open(path.join(folder, to), 'w', 0o755); await out.write(f.data); if (f.end) { await out.close(); out = null; count++; } } } } finally { await out?.close(); src.destroy(); }
  return count;
}

class Pack {
  constructor({ dir, fetcher, file = FILE }) { Object.assign(this, { dir, file, fetcher: fetcher || ((...a) => fetch(...a)) }); this.folder = path.join(dir, 'program-' + file.version); }
  get size() { return this.file.size; }
  exe() { return path.join(this.folder, this.file.exe); }
  // The mark is written last, so a folder without it is only half there.
  have() { try { return fs.readFileSync(path.join(this.folder, 'golem.txt'), 'utf8') === this.file.sha512 && fs.existsSync(this.exe()); } catch { return false; } }
  async get(tell = () => {}, signal) {
    if (this.have()) return; const f = this.file, part = path.join(this.dir, 'download.tgz'), work = this.folder + '.new'; this.remove(); fs.mkdirSync(work, { recursive: true });
    try {
      try { const s = fs.statfsSync(this.dir); if (s.bavail * s.bsize < NEEDS) throw Object.assign(new Error(), { code: 'ENOSPC' }); } catch (e) { if (e.code === 'ENOSPC') throw e; }
      let r; try { r = await this.fetcher(f.url, { signal, redirect: 'error' }); } catch (e) { if (signal?.aborted) throw e; throw new Error('Golem could not reach the place where the Copilot program is kept. Check your internet and try again.'); }
      if (!r.ok || !r.body) throw new Error(`The Copilot program could not be downloaded (error ${r.status}). Try again later.`);
      const hash = createHash('sha512'), out = await fs.promises.open(part, 'w'); let got = 0, shown = -1;
      // The file is closed before anything is taken away again: Windows does not remove an open one.
      try { for await (const b of Readable.fromWeb(r.body)) { signal?.throwIfAborted(); got += b.length; if (got > f.size) break; hash.update(b); await out.write(b); const p = Math.floor(got / f.size * 100); if (p > shown) tell(shown = p); } }
      catch (e) { if (signal?.aborted || e.code === 'ENOSPC') throw e; throw new Error('The download was cut off. Try again.'); } finally { await out.close(); }
      if (got !== f.size || hash.digest('base64') !== f.sha512) throw new Error('The download was not the file Golem expected, so it was thrown away.');
      const inside = `package/prebuilds/${f.folder}/`, n = await unpack(part, work, name => { const x = name.startsWith(inside) ? name.slice(inside.length) : ''; return /^[\w][\w.-]*$/.test(x) ? x : ''; }); if (!n || !fs.existsSync(path.join(work, f.exe))) throw new Error('The download could not be unpacked.');
      fs.writeFileSync(path.join(work, 'golem.txt'), f.sha512); fs.renameSync(work, this.folder);
    } catch (e) { if (e.code === 'ENOSPC') throw new Error('There is not enough space on this PC. Copilot needs about 300 MB.'); throw e; }
    finally { fs.rmSync(part, { force: true }); fs.rmSync(work, { recursive: true, force: true }); }
  }
  // Also takes away what an older Golem downloaded.
  remove() { let all = []; try { all = fs.readdirSync(this.dir); } catch { return; } for (const n of all) if (n === 'download.tgz' || n.startsWith('program-')) fs.rmSync(path.join(this.dir, n), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
module.exports = { Pack, FILE };
