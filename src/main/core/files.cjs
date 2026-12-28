'use strict';
// Photos, clips and documents the owner adds. Each one is its own encrypted file; the list of them is in the store.
const fs = require('node:fs'), path = require('node:path');
const { seal, open } = require('./crypto-box.cjs');
const { newId, nowIso, clip } = require('./util.cjs');
const MAX = 200 * 1024 * 1024;
// Types the window may show directly. Everything else is only offered as a download, never opened as a page.
const SHOW = /^(image\/(png|jpeg|gif|webp|avif|bmp)|video\/(mp4|webm|quicktime)|audio\/(mpeg|wav|webm|ogg|mp4)|application\/pdf|text\/plain)$/;
const BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', pdf: 'application/pdf', txt: 'text/plain', md: 'text/plain', csv: 'text/plain' };
class Files {
  constructor({ store, key, dir }) { this.store = store; this.key = key; this.dir = path.join(dir, 'files'); fs.mkdirSync(this.dir, { recursive: true }); }
  at(id) { if (!/^f[a-z0-9]{8,40}$/.test(id)) throw new Error('Unknown file.'); return path.join(this.dir, id + '.gbf'); }
  list() { return this.store.get('files', []); }
  info(id) { const f = this.list().find(x => x.id === id); if (!f) throw new Error('That file is no longer in Golem.'); return f; }
  add({ name, type = '', data, apart = false, last = false }) {
    const body = Buffer.from(data); if (!body.length) throw new Error('That file is empty.'); if (body.length > MAX) throw new Error('Files can be up to 200 MB.');
    const row = { id: newId('f'), name: clip(String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_'), 160), type: BY_EXT[String(name).split('.').pop().toLowerCase()] || (SHOW.test(type) ? type : 'application/octet-stream'), size: body.length, added: nowIso(), ...(apart ? { apart: true } : {}), ...(last ? { last: true } : {}) };
    fs.writeFileSync(this.at(row.id), seal(this.key, 'file:' + row.id, body), { mode: 0o600 });
    this.store.update('files', [], rows => { rows.push(row); }); return row;
  }
  read(id) { this.info(id); return open(this.key, 'file:' + id, fs.readFileSync(this.at(id))); }
  remove(id) { this.info(id); this.store.update('files', [], rows => rows.filter(f => f.id !== id)); fs.rmSync(this.at(id), { force: true }); }
  // Kept out of exports: the owner's songs would fill them.
  apart(id) { this.store.update('files', [], rows => { const f = rows.find(x => x.id === id); if (f) f.apart = true; }); }
  canShow(type) { return SHOW.test(type); }
  // For exports: as much as fits without making the backup unwieldy, the newest first. last: only after all others, because there can be hundreds. left says how many stayed out.
  pack(limit = 150 * 1024 * 1024) {
    const out = {}; let sum = 0; this.left = 0; for (const f of this.list().filter(x => !x.apart).sort((a, b) => !!a.last - !!b.last || b.added.localeCompare(a.added))) { if (sum + f.size > limit) { this.left++; continue; } try { out[f.id] = this.read(f.id).toString('base64'); sum += f.size; } catch { /* a missing file must not stop the backup */ } } return out;
  }
  unpack(files) { for (const [id, body] of Object.entries(files || {})) fs.writeFileSync(this.at(id), seal(this.key, 'file:' + id, Buffer.from(body, 'base64')), { mode: 0o600 }); }
}
module.exports = { Files };
