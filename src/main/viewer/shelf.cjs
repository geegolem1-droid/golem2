'use strict';
// Files that are open in the viewer. They only lie in memory, under a random name, and are gone when the viewer closes.
const crypto = require('node:crypto'), { clip } = require('../core/util.cjs'), { kindOf, truly } = require('./kinds.cjs');
const MOST = 400e6, PIECE = 8 * 1024 * 1024; // a long video comes in pieces, so that skipping ahead does not wait for the rest
class Shelf {
  constructor() { this.files = new Map(); }
  // data: the whole file. Or piece(from, to): brings that part of a big one, for a video that plays while it loads.
  put({ name, type = '', data = null, size = 0, piece = null, more = {} }) {
    const kind = data ? truly(kindOf(name, type), data) : kindOf(name, type), token = crypto.randomBytes(18).toString('base64url'), f = { token, name: clip(String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_'), 160) || 'file', ...kind, size: data ? data.length : size, data, piece, ...more };
    this.files.set(token, f); let all = 0; for (const [k, v] of [...this.files].reverse()) { all += v.data?.length || 0; if (all > MOST && k !== token) this.files.delete(k); } return this.row(f);
  }
  row({ token, name, type, show, risky, size, data, piece, ...more }) { return { token, name, type, show, risky, size, ...more }; }
  get(token) { const f = this.files.get(token); if (!f) throw new Error('That file is closed. Open it again.'); return f; }
  close(token) { if (token) this.files.delete(token); else this.files.clear(); }
  // Answers what the window asks for at golem://app/_open/<token>, whole or in part. Only kinds that cannot run anything keep their type.
  async answer(token, range) {
    const f = this.get(token), head = { 'Content-Type': f.show && f.show !== 'text' ? f.type : 'application/octet-stream', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'Accept-Ranges': 'bytes' }, m = /^bytes=(\d+)-(\d*)$/.exec(range || '');
    if (!m && f.data) return { status: 200, body: f.data, head: { ...head, 'Content-Length': String(f.size) } };
    const from = m ? +m[1] : 0, to = Math.min(m?.[2] ? +m[2] : Infinity, f.size - 1, from + PIECE - 1); if (from > to) return { status: 416, body: '', head: { 'Content-Range': `bytes */${f.size}` } };
    return { status: 206, body: f.data ? f.data.subarray(from, to + 1) : await f.piece(from, to), head: { ...head, 'Content-Range': `bytes ${from}-${to}/${f.size}`, 'Content-Length': String(to - from + 1) } };
  }
}
module.exports = { Shelf, PIECE };
