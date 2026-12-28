'use strict';
// The way to Athena on this PC. Athena opens a named pipe and writes its name and a key, both new at every start, in its own
// folder. Web pages and other PCs cannot reach a pipe, and other Windows accounts cannot read the key. Both sides prove that
// they know the key, and it is never sent. Athena's side is anansi/src/link.js, which also has the list of what may be asked.
const fs = require('node:fs'), net = require('node:net'), path = require('node:path');
const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const FILE = 'link.json', MOST = 200000, AGAIN = 3000, PATIENCE = 6000;
const proofOf = (key, who, ...nonces) => createHmac('sha256', key).update([who, ...nonces].join('|')).digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

class AnansiLink {
  // dir: Athena's own folder. onChange(): it came, went, or its state changed.
  constructor({ dir, onChange = () => {}, onReady = () => {}, again = AGAIN }) { Object.assign(this, { dir, onChange, onReady, again }); this.up = null; this.trying = false; this.timer = null; this.state = null; this.version = ''; }
  get on() { return !!this.up; }
  start() { if (this.timer) return; this.timer = setInterval(() => this.look(), this.again); this.timer.unref?.(); this.look(); }
  stop() { clearInterval(this.timer); this.timer = null; this.up?.socket.destroy(); this.up = null; }
  read() {
    try {
      const v = JSON.parse(fs.readFileSync(path.join(this.dir, FILE), 'utf8')), pipe = process.platform === 'win32' ? /^\\\\\.\\pipe\\anansi-[0-9a-f]{32}$/ : /\/anansi-[0-9a-f]{32}\.sock$/;
      return v?.v === 1 && /^[0-9a-f]{64}$/.test(v.key) && pipe.test(v.at) ? v : null;
    } catch { return null; }
  }
  look() {
    if (this.up || this.trying) return; const at = this.read(); if (!at) return; this.trying = true;
    const socket = net.connect(at.at), mine = randomBytes(24).toString('hex'), waiting = new Map(); let rest = '', theirs = '', known = false, n = 0;
    const late = setTimeout(() => socket.destroy(), PATIENCE); late.unref?.(); socket.setEncoding('utf8'); socket.on('error', () => {});
    socket.on('close', () => { clearTimeout(late); this.trying = false; for (const w of waiting.values()) w.no(new Error('Athena was closed.')); waiting.clear(); if (this.up?.socket === socket) { this.up = null; this.state = null; this.version = ''; this.onChange(); } });
    const ask = (what, values = {}, patience = PATIENCE) => new Promise((ok, no) => {
      const id = ++n, t = setTimeout(() => { waiting.delete(id); no(new Error('Athena did not answer.')); }, patience); t.unref?.();
      waiting.set(id, { ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } }); socket.write(JSON.stringify({ id, do: what, with: values }) + '\n');
    });
    const hear = m => {
      if (!known) {
        if (!theirs) { if (typeof m.nonce !== 'string' || m.nonce.length < 32) return socket.destroy(); theirs = m.nonce; socket.write(JSON.stringify({ nonce: mine, proof: proofOf(at.key, 'golem', theirs, mine) }) + '\n'); return; }
        if (!same(m.proof, proofOf(at.key, 'anansi', theirs, mine))) return socket.destroy();
        known = true; clearTimeout(late); this.trying = false; this.version = String(m.version || '').slice(0, 20); this.up = { socket, ask, pid: Number(m.pid) || 0 }; this.onReady(); this.onChange(); return;
      }
      if (m.event === 'state') { this.state = m.data && typeof m.data === 'object' ? m.data : null; this.onChange(); return; }
      const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); if (m.error) w.no(new Error(String(m.error).slice(0, 300))); else w.ok(m.result);
    };
    socket.on('data', piece => { rest += piece; if (rest.length > MOST) return socket.destroy(); for (let i; (i = rest.indexOf('\n')) >= 0;) { const line = rest.slice(0, i); rest = rest.slice(i + 1); let m; try { m = JSON.parse(line); } catch { return socket.destroy(); } if (!m || typeof m !== 'object') return socket.destroy(); hear(m); } });
  }
  ask(what, values, patience) { return this.up ? this.up.ask(what, values, patience) : Promise.reject(new Error('Athena is not running.')); }
}
module.exports = { AnansiLink, proofOf };
