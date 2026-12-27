'use strict';
// The way to the AI model on this PC.
const http = require('node:http'), { Readable } = require('node:stream');
// Node's own fetch gives up when the first word takes longer than five minutes, and a slow PC may need that. This one waits.
// It only ever talks to this computer.
function localFetch(url, { method = 'GET', headers = {}, body, signal } = {}) {
  const u = new URL(url); if (u.protocol !== 'http:' || !/^(localhost|127(\.\d{1,3}){3}|\[::1\])$/.test(u.hostname)) return Promise.reject(new Error('Offline mode only talks to this computer.'));
  return new Promise((ok, no) => {
    const req = http.request(u, { method, headers: { ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) }, signal, agent: false }, res => {
      const empty = [204, 304].includes(res.statusCode); if (empty) res.resume(); if (res.statusCode >= 300 && res.statusCode < 400) { res.destroy(); no(new Error('Ollama sent an answer Golem does not follow.')); return; }
      ok(new Response(empty ? null : Readable.toWeb(res), { status: Math.min(Math.max(res.statusCode, 200), 599), headers: { 'Content-Type': res.headers['content-type'] || '' } }));
    }); req.on('error', no); req.end(body);
  });
}
// One request at a time, because two at once would both take twice as long. What the owner waits for goes before work in the background.
class Line {
  constructor() { this.waiting = []; this.busy = false; }
  async turn(front, signal) {
    signal?.throwIfAborted(); if (!this.busy) { this.busy = true; return; }
    await new Promise((ok, no) => { const w = { front: !!front, go: () => { signal?.removeEventListener('abort', off); ok(); } }, off = () => { this.waiting = this.waiting.filter(x => x !== w); no(signal.reason); }; signal?.addEventListener('abort', off, { once: true }); const i = w.front ? this.waiting.findIndex(x => !x.front) : -1; if (i < 0) this.waiting.push(w); else this.waiting.splice(i, 0, w); });
  }
  done() { const n = this.waiting.shift(); if (n) n.go(); else this.busy = false; }
}
module.exports = { localFetch, Line };
