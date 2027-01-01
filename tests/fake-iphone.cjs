'use strict';
// A pretend iPhone for tests: its texts and notifications the way a real one gives them over Bluetooth, on two ports of this machine. Everybody in it is made up, and the numbers are from the range kept for films (555-01xx).
const net = require('node:net');
const MAS = 'bb582b40420c11dbb0de0800200c9a66', MNS = 'bb582b41420c11dbb0de0800200c9a66', PBAP = '796135f0f0c511d809660800200c9a66';
const u16 = n => Buffer.from([n >> 8, n & 255]), head = (id, v) => Buffer.concat(id >> 6 < 2 ? [Buffer.from([id]), u16(v.length + 3), v] : [Buffer.from([id]), v]);
const packet = (code, extra = Buffer.alloc(0), ...heads) => { const b = Buffer.concat([extra, ...heads]); return Buffer.concat([Buffer.from([code]), u16(b.length + 3), b]); };
const wide = s => Buffer.from(s + '\0', 'utf16le').swap16(), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
const cut = (s, n) => { const b = Buffer.from(s); return b.length <= n ? s : b.subarray(0, n).toString('latin1'); }; // cuts in the middle of a letter, as the real one does
function parse(b, extra) { const h = []; let i = 3 + extra; while (i < b.length) { const id = b[i], k = id >> 6, n = k === 2 ? 1 : k === 3 ? 4 : b.readUInt16BE(i + 1) - 3, from = k < 2 ? i + 3 : i + 1; h.push([id, b.subarray(from, from + n)]); i = from + n; } return { code: b[0], get: id => h.find(x => x[0] === id)?.[1], body: () => Buffer.concat(h.filter(x => x[0] === 0x48 || x[0] === 0x49).map(x => x[1])), extra: b.subarray(3, 3 + extra) }; }
const params = b => { const o = {}; for (let i = 0; b && i < b.length; i += 2 + b[i + 1]) o[b[i]] = b.subarray(i + 2, i + 2 + b[i + 1]); return o; };
const stamp = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
class FakeIphone {
  constructor({ max = 400, refuse = 0, refuseBook = 0, news = true, messages = [], contacts = [] } = {}) { Object.assign(this, { max, refuse, refuseBook, news, contacts, inbox: [], sent: [], seen: [], got: [], asked: [], newsSocket: null, notes: new Map(), uid: 1, forget: false, tap: null, slow: 0, lines: 0 }); for (const m of messages) this.put(m); }
  put({ name = '', tel = '', email = '', text, at = new Date(), read = false }) { const m = { handle: (0x1000 + this.inbox.length).toString(16).toUpperCase(), name, tel, email, text, at, read }; this.inbox.unshift(m); return m; }
  async open() {
    const listen = fn => new Promise(ok => { const s = net.createServer(c => { c.on('error', () => {}); fn(c); }); s.listen(0, '127.0.0.1', () => ok(s)); }); this.mas = await listen(c => this.serve(c)); this.ble = await listen(c => this.notify(c)); this.pbap = await listen(c => this.serveBook(c)); this.args = [String(this.mas.address().port), String(this.ble.address().port), String(this.pbap.address().port)]; return this;
  }
  close() { this.drop(); this.mas.close(); this.ble.close(); this.pbap?.close(); }
  drop() { this.line?.destroy(); this.newsSocket?.destroy(); this.newsSocket = null; this.tap?.destroy(); this.tap = null; }
  // Only one computer gets the messages at a time.
  serve(c) {
    this.lines++; if (this.line && !this.line.destroyed) { c.destroy(); return; } this.line = c; let buf = Buffer.alloc(0), port = 0, path = [], conn = null, job = null;
    const say = b => setTimeout(() => { if (!c.destroyed) c.write(b); }, this.slow), ok = (...h) => say(packet(0xA0, undefined, ...h)), no = code => { job = null; say(packet(code)); };
    const give = (body, extra) => { job = { body, at: 0, extra }; more(); }, more = () => { const n = this.max - 60, part = job.body.subarray(job.at, job.at + n); job.at += n; const last = job.at >= job.body.length, h = [...(job.extra ? [head(0x4C, job.extra)] : []), head(last ? 0x49 : 0x48, part)]; job.extra = null; if (last) job = null; say(packet(last ? 0xA0 : 0x90, undefined, ...h)); };
    const one = b => {
      const p = parse(b, b[0] === 0x80 ? 4 : b[0] === 0x85 ? 2 : 0), type = p.get(0x42)?.toString().replace(/\0$/, ''), name = p.get(0x01) ? Buffer.from(p.get(0x01)).swap16().toString('utf16le').replace(/\0$/, '') : null, a = params(p.get(0x4C));
      if (p.code === 0x80) { if (this.refuse) return no(this.refuse); if (p.get(0x46)?.toString('hex') !== MAS) return no(0xC3); conn = Buffer.from([0, 0, 0, 7]); this.asked.push('connect ' + (a[0x29] ? 'features' : 'plain')); return say(packet(0xA0, Buffer.from([0x10, 0, this.max >> 8, this.max & 255]), head(0xCB, conn), head(0x4A, Buffer.from(MAS, 'hex')))); }
      if (!conn || (!job && !this.sending && !p.get(0xCB)?.equals(conn))) return no(0xC3); if (b.length > this.max) return no(0xCD);
      if (p.code === 0x85) { if (!name) path = []; else path.push(name); return ['', 'telecom', 'telecom/msg'].includes(path.join('/')) ? ok() : no(0xC4); }
      if (p.code === 0x83 && job && !type) return more();
      if (p.code === 0x83) {
        if (path.join('/') !== 'telecom/msg') return no(0xC4);
        if (type === 'x-obex/folder-listing') return give(Buffer.from('<?xml version="1.0"?>\r\n<!DOCTYPE folder-listing SYSTEM "obex-folder-listing.dtd">\r\n<folder-listing version="1.0">' + ['inbox', 'outbox', 'sent', 'deleted'].map(f => `<folder name="${f}"/>`).join('') + '</folder-listing>'));
        if (type === 'x-bt/MAP-msg-listing') { const all = this.forget || name !== 'inbox' ? [] : this.inbox, from = a[2]?.readUInt16BE(0) || 0, rows = all.slice(from, from + (a[1]?.readUInt16BE(0) ?? 1024)); const xml = rows.map(m => Buffer.concat([Buffer.from(`<msg handle="${m.handle}" subject="`), Buffer.from(esc(cut(m.text, 127)), Buffer.byteLength(m.text) > 127 ? 'latin1' : 'utf8'), Buffer.from(`" datetime="${stamp(m.at)}" sender_name="${esc(m.name)}" sender_addressing="${esc(m.tel || m.email)}" recipient_addressing="" type="SMS_GSM" size="${Buffer.byteLength(m.text)}" text="yes" reception_status="complete" attachment_size="0" priority="no" read="${m.read ? 'yes' : 'no'}" sent="no" protected="no"/>\r\n`)])); return give(Buffer.concat([Buffer.from('<?xml version="1.0" encoding="UTF-8"?>\r\n<MAP-msg-listing version="1.0">'), ...xml, Buffer.from('</MAP-msg-listing>')]), Buffer.from([0x12, 2, ...u16(all.length)])); }
        if (type === 'x-bt/message') { const m = this.inbox.find(x => x.handle === name); if (!m) return no(0xC4); const text = m.text.replace(/\n/g, '\r\n').replace(/^(\/*(?:BEGIN|END):)/gm, '/$1'), msg = `BEGIN:MSG\r\n${text}\r\nEND:MSG\r\n`; return give(Buffer.from(`BEGIN:BMSG\r\nVERSION:1.0\r\nSTATUS:${m.read ? 'READ' : 'UNREAD'}\r\nTYPE:SMS_GSM\r\nFOLDER:telecom/msg/INBOX\r\nBEGIN:VCARD\r\nVERSION:3.0\r\nFN:${m.name}\r\nN:${m.name.split(' ').reverse().join(';')}\r\n${m.tel ? 'TEL:' + m.tel : 'EMAIL:' + m.email}\r\nEND:VCARD\r\nBEGIN:BENV\r\nBEGIN:BBODY\r\nCHARSET:UTF-8\r\nLENGTH:${Buffer.byteLength(msg)}\r\n${msg}END:BBODY\r\nEND:BENV\r\nEND:BMSG\r\n`)); }
        return no(0xC4);
      }
      if (p.code === 0x02 || p.code === 0x82) {
        this.sending ||= { type, name, a, body: [] }; this.sending.body.push(p.body()); if (p.code === 0x02) return say(packet(0x90)); const s = this.sending; this.sending = null; const body = Buffer.concat(s.body);
        if (s.type === 'x-bt/MAP-NotificationRegistration') { this.asked.push('news ' + s.a[0x0E][0]); ok(); if (this.news && s.a[0x0E][0] === 1) this.call(port); return; }
        if (s.type === 'x-bt/messageStatus') { const m = this.inbox.find(x => x.handle === s.name); if (!m) return no(0xC4); if (s.a[0x17][0] === 0) { m.read = s.a[0x18][0] === 1; this.seen.push(m.handle); } return ok(); }
        if (s.type === 'x-bt/message' && s.name === 'outbox') { const t = body.toString(), env = t.slice(t.indexOf('BEGIN:BENV')), to = [...env.slice(0, env.indexOf('BEGIN:BBODY')).matchAll(/^(?:TEL|EMAIL):(.*)\r$/gm)].map(x => x[1]), at = t.indexOf('BEGIN:MSG\r\n'), len = +/^LENGTH:(\d+)/m.exec(t)[1], msg = Buffer.from(t.slice(at)).subarray(0, len).toString(); if (!msg.endsWith('\r\nEND:MSG\r\n')) return no(0xC0); this.sent.push({ to, text: msg.slice(11, -11).replace(/\r\n/g, '\n').replace(/^\/(\/*(?:BEGIN|END):)/gm, '$1') }); return ok(head(0x01, wide('A' + this.sent.length))); }
        return no(0xCF);
      }
      no(0xD1);
    };
    c.on('data', d => { buf = Buffer.concat([buf, d]); if (!port) { if (buf.length < 2) return; port = buf.readUInt16BE(0); buf = buf.subarray(2); } while (buf.length >= 3 && buf.length >= buf.readUInt16BE(1)) { const n = buf.readUInt16BE(1), b = buf.subarray(0, n); buf = buf.subarray(n); one(b); } });
  }
  // Contacts over Bluetooth PBAP: telecom/pb.vcf as a vCard stream.
  serveBook(c) {
    let buf = Buffer.alloc(0), conn = null, job = null;
    const say = b => setTimeout(() => { if (!c.destroyed) c.write(b); }, this.slow), no = code => { job = null; say(packet(code)); };
    const more = () => { const n = this.max - 60, part = job.subarray(0, n); job = job.subarray(n); const last = !job.length; if (last) job = null; say(packet(last ? 0xA0 : 0x90, undefined, head(last ? 0x49 : 0x48, part))); };
    const one = b => {
      const p = parse(b, b[0] === 0x80 ? 4 : 0), type = p.get(0x42)?.toString().replace(/\0$/, ''), name = p.get(0x01) ? Buffer.from(p.get(0x01)).swap16().toString('utf16le').replace(/\0$/, '') : null;
      if (p.code === 0x80) { if (this.refuseBook) return no(this.refuseBook); if (p.get(0x46)?.toString('hex') !== PBAP) return no(0xC3); conn = Buffer.from([0, 0, 0, 9]); return say(packet(0xA0, Buffer.from([0x10, 0, this.max >> 8, this.max & 255]), head(0xCB, conn), head(0x4A, Buffer.from(PBAP, 'hex')))); }
      if (!conn || (!job && !p.get(0xCB)?.equals(conn))) return no(0xC3);
      if (p.code === 0x83 && job && !type) return more();
      if (p.code === 0x83 && type === 'x-bt/phonebook' && name === 'telecom/pb.vcf') {
        const vcf = this.contacts.map(x => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${x.name}`, ...(x.tels || (x.tel ? [x.tel] : [])).map(t => `TEL;TYPE=CELL:${t}`), ...(x.emails || (x.email ? [x.email] : [])).map(e => `EMAIL:${e}`), 'END:VCARD'].join('\r\n')).join('\r\n');
        job = Buffer.from(vcf, 'utf8'); return more();
      }
      no(0xC4);
    };
    c.on('data', d => { buf = Buffer.concat([buf, d]); while (buf.length >= 3 && buf.length >= buf.readUInt16BE(1)) { const n = buf.readUInt16BE(1), b = buf.subarray(0, n); buf = buf.subarray(n); one(b); } });
  }
  // The phone opens its own line to bring its news.
  call(port) { const c = this.newsSocket = net.connect(port, '127.0.0.1', () => c.write(packet(0x80, Buffer.from([0x10, 0, 0x04, 0]), head(0x46, Buffer.from(MNS, 'hex'))))); c.on('error', () => {}); this.answers = []; c.on('data', d => this.answers.push(d[0])); }
  report(m, kind = 'NewMessage') { const xml = Buffer.from(`<MAP-event-report version="1.0"><event type="${kind}" handle="${m.handle}" folder="telecom/msg/INBOX" msg_type="SMS_GSM"/></MAP-event-report>`), id = head(0xCB, Buffer.from([0, 0, 0, 1])); this.newsSocket?.write(packet(0x02, undefined, id, head(0x42, Buffer.from('x-bt/MAP-event-report\0')), head(0x4C, Buffer.from([0x0F, 1, 0])), head(0x48, xml.subarray(0, 40)))); setTimeout(() => this.newsSocket?.write(packet(0x82, undefined, head(0x49, xml.subarray(40)))), 20); }
  // Notifications: 1 is the source, 2 the data. Answers come in pieces of 20.
  notify(c) {
    this.tap = c; let buf = Buffer.alloc(0); c.on('data', d => { buf = Buffer.concat([buf, d]); while (buf.length && buf.length > buf[0]) { const q = buf.subarray(1, 1 + buf[0]); buf = buf.subarray(1 + buf[0]); const uid = q.readUInt32LE(1), n = this.notes.get(uid); let i = 5; const out = [q.subarray(0, 5)], ids = []; while (i < q.length) { const id = q[i++]; let max = 1e9; if (id >= 1 && id <= 3) { max = q.readUInt16LE(i); i += 2; } ids.push(id); const v = Buffer.from(String(n?.[id] ?? '')).subarray(0, max); out.push(Buffer.from([id, v.length & 255, v.length >> 8]), v); } this.got.push({ app: n?.[0], ids }); if (!n) continue; const a = Buffer.concat(out); for (let k = 0; k < a.length; k += 20) { const s = a.subarray(k, k + 20); c.write(Buffer.concat([Buffer.from([2, s.length]), s])); } } });
  }
  note({ app = 'com.apple.MobileSMS', title, subtitle = '', text, at = new Date(), old = false, category = 4 }) { const uid = this.uid++, b = Buffer.alloc(8); this.notes.set(uid, { 0: app, 1: title, 2: subtitle, 3: text, 5: stamp(at) }); b[1] = old ? 4 : 0; b[2] = category; b[3] = 1; b.writeUInt32LE(uid, 4); this.tap?.write(Buffer.concat([Buffer.from([1, 8]), b])); }
  // A text that arrives now: message, news, and the notification that goes with it.
  arrive(m, { group = '' } = {}) { const x = this.put(m); this.report(x); this.note({ title: m.name || m.tel || m.email, subtitle: group, text: m.text, at: x.at }); return x; }
}
module.exports = { FakeIphone };
