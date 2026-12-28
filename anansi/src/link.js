// The door between Athena and Golem on this computer. It is a named pipe of Windows, which no web page and no other computer
// can reach. Its name and a key are new every time Athena starts, and they are kept in Athena's own folder, which other
// Windows accounts cannot read. Both sides prove that they know the key before anything else is said, and neither sends it.
// What comes in can never click, type, send or approve anything: see DOES in src/main.js for the whole list.
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');

const FILE = 'link.json';
const MOST = 600000; // One message. The guide to Golem is the longest.
const HELLO_MS = 4000;
const proofOf = (key, who, ...nonces) => createHmac('sha256', key).update([who, ...nonces].join('|')).digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Reads whole lines of JSON from a socket. bad(): something else came in.
function lines(socket, onMessage, bad) {
  let rest = '';
  socket.setEncoding('utf8');
  socket.on('data', (piece) => {
    rest += piece;
    if (rest.length > MOST) { rest = ''; bad(); return; }
    for (let at; (at = rest.indexOf('\n')) >= 0;) {
      const line = rest.slice(0, at); rest = rest.slice(at + 1);
      if (!line) continue;
      let m; try { m = JSON.parse(line); } catch { bad(); return; }
      if (!m || typeof m !== 'object' || Array.isArray(m)) { bad(); return; }
      onMessage(m);
    }
  });
}

class Link {
  // dir: Athena's own folder. does: { name: (values) => result }. onGolem(on): Golem came or went.
  constructor({ dir, version, does, onGolem = () => {} }) { Object.assign(this, { dir, version, does, onGolem }); this.golem = null; this.sockets = new Set(); }
  async start() {
    this.key = randomBytes(32).toString('hex');
    const name = `anansi-${randomBytes(16).toString('hex')}`;
    this.at = process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : path.join(os.tmpdir(), `${name}.sock`);
    this.server = net.createServer((s) => this.greet(s));
    this.server.maxConnections = 8;
    await new Promise((ok, no) => { this.server.once('error', no); this.server.listen(this.at, () => { this.server.off('error', no); this.server.on('error', () => {}); ok(); }); });
    const file = path.join(this.dir, FILE);
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify({ v: 1, at: this.at, key: this.key, pid: process.pid, version: this.version }), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
  }
  greet(socket) {
    this.sockets.add(socket);
    const nonce = randomBytes(24).toString('hex');
    let known = false;
    const end = () => socket.destroy();
    const late = setTimeout(() => { if (!known) end(); }, HELLO_MS);
    const say = (m) => { if (!socket.destroyed) socket.write(JSON.stringify(m) + '\n'); };
    socket.on('error', () => {});
    socket.on('close', () => { clearTimeout(late); this.sockets.delete(socket); if (this.golem?.socket === socket) { this.golem = null; this.onGolem(false); } });
    lines(socket, async (m) => {
      if (!known) {
        if (typeof m.nonce !== 'string' || m.nonce.length < 32 || m.nonce.length > 128 || !same(m.proof, proofOf(this.key, 'golem', nonce, m.nonce))) { end(); return; }
        known = true; clearTimeout(late);
        say({ v: 1, proof: proofOf(this.key, 'anansi', nonce, m.nonce), version: this.version, pid: process.pid });
        const before = this.golem;
        this.golem = { socket, say };
        before?.socket.destroy();
        this.onGolem(true);
        return;
      }
      const work = Object.hasOwn(this.does, m.do) ? this.does[m.do] : null;
      let reply;
      try { if (!work) throw new Error('Athena does not do that for Golem.'); reply = { id: m.id, ok: true, result: await work(m.with && typeof m.with === 'object' ? m.with : {}) ?? null }; } catch (e) { reply = { id: m.id, error: String(e?.message || e).split('\n')[0].slice(0, 300) }; }
      say(reply);
    }, end);
    say({ v: 1, nonce });
  }
  // Tells Golem something, when it is there.
  tell(event, data) { this.golem?.say({ event, data }); }
  stop() {
    for (const s of this.sockets) s.destroy();
    this.server?.close();
    try { const f = path.join(this.dir, FILE); if (JSON.parse(fs.readFileSync(f, 'utf8')).key === this.key) fs.rmSync(f); } catch { /* not there any more */ }
  }
}
module.exports = { Link, proofOf, same, lines, FILE, MOST };
