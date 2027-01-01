'use strict';
// The owner's iPhone messages, over Bluetooth.
// GolemPhone.exe (helper/phone) speaks to the iPhone itself, the way a car does.
//  - They stay on this PC, sealed like everything Golem keeps. No AI gets them: this file knows no AI, and no action, memory or search of Golem reads it.
//  - What stands in them was written by other people, so it is only ever shown as text.
//  - Only the owner sends, with their own press. Nothing else in Golem calls send(), and it writes to one person, never to a group.
// The iPhone gives two halves. Its message list has the sender and every word, but not which group a text belongs to. Its notifications have the group's name.
// settle() puts the halves together, and where it cannot be sure, the page says so.
const crypto = require('node:crypto'), { EventEmitter } = require('node:events'), { newId } = require('../core/util.cjs');
const BOOK = 'imessage', MOST = 5000, NEAR = 180000, WAIT = 20000, FRESH = 600000, PAGE = 40, FIRST = 1000, ASK = 100000, SEND = 60000, TEXT = 4000, GONE = 2500, CONTACTS = 25000;
const KEEP_MS = { view: 0, '1h': 3600000, '24h': 86400000, '7d': 7 * 86400000, '30d': 30 * 86400000, forever: Infinity }, KEEP_KEYS = new Set(Object.keys(KEEP_MS));
const sealPrint = p => crypto.createHash('sha256').update(String(p)).digest('base64url').slice(0, 22);
// A notification that hides what it says, as Show Previews in the iPhone's settings can make it.
const HIDDEN = /^(?:imessage|text message|new message|message|notification)s?$/i, PICTURE = /^(?:attachment|\d+ (?:photo|image|video|attachment)|sent (?:a|an|you)\b|photo|video|image)/i;
const CLOSED = 0x43; // the iPhone's answer while Show Message Notifications is off
// One way to write an address, so that a text and an answer always end up with the same person. A bare ten-digit number is an American one.
function reach(a) {
  const t = String(a || '').trim(); if (t.includes('@')) return /^[^\s@,;:<>"]{1,64}@[^\s@,;:<>"]{1,190}$/.test(t) ? t.toLowerCase() : ''; if (!t || /[^\d\s()+.\-\u00a0\u2010-\u2015\u202a-\u202e]/.test(t)) return ''; const d = t.replace(/\D/g, '');
  if (d.length < 3 || d.length > 20) return ''; return /^[^\d]*\+/.test(t) ? '+' + d : d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : d;
}
const pretty = a => { const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(a || ''); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : a || ''; };
const line = (t, n) => String(t || '').replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const words = t => String(t || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffc]/g, '').trim().slice(0, 20000);
const plain = t => String(t || '').replace(/[\ufffc\ufffd…]/g, '').replace(/\s+/g, ' ').trim();
// The iPhone writes its own local time, such as 20261227T153000. Some add their distance from Greenwich.
function when(t) { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z|[+-]\d{4})?/.exec(String(t || '')); if (!m) return 0; const [y, mo, d, h, mi, s] = m.slice(1, 7).map(x => Number(x || 0)); if (!m[7]) return new Date(y, mo - 1, d, h, mi, s).getTime(); const z = m[7] === 'Z' ? 0 : (m[7][0] === '-' ? -1 : 1) * (Number(m[7].slice(1, 3)) * 60 + Number(m[7].slice(3))); return Date.UTC(y, mo - 1, d, h, mi, s) - z * 60000; }
// Both may be cut, so the shorter one has to be the start of the longer one. Very short texts have to be the same.
const same = (a, b) => { const x = plain(a), y = plain(b); if (x === y) return true; const [s, l] = x.length < y.length ? [x, y] : [y, x]; return s.length >= 20 && l.startsWith(s); };
// A group's name comes with the notification. One without a name says "To you & Maya", which names everybody but the sender.
function groupOf(sub, title) {
  const t = line(sub, 160); if (!t) return null; const m = /^to you\s*(?:&|and|,)\s*(.+)$/i.exec(t); if (!m) return { key: 'g:' + t.normalize('NFC'), name: t };
  const all = [...new Set([title, ...m[1].split(/\s*(?:,|&)\s*/)].map(x => line(x, 80)).filter(Boolean))].sort((a, b) => a.localeCompare(b)); return { key: 'g:' + all.join(', ').normalize('NFC'), name: all.join(', ') };
}
// Decodes vCard quoted-printable UTF-8 lines, CSV exports and Windows .contact cards into { address, name } pairs for phone numbers and emails.
function unquotePrintable(v) {
  const s = String(v || '').replace(/=\r?\n/g, ''), bytes = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...Buffer.from(s[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}
function csvRows(text, most = CONTACTS) {
  const t = String(text || '').replace(/^\uFEFF/, ''), head = t.slice(0, t.search(/[\r\n]|$/)), mark = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0], out = [];
  let row = [], cell = '', open = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]; if (open) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else open = false; continue; }
    if (c === '"' && !cell) open = true; else if (c === mark) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x !== '')) out.push(row); row = []; if (out.length > most) return out; }
    else cell += c;
  }
  row.push(cell); if (row.some(x => x !== '')) out.push(row); return out;
}
const unxml = s => String(s || '').replace(/&(amp|lt|gt|quot|apos|#(\d+));/g, (_, k, n) => n ? String.fromCharCode(Number(n)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }[k] || ''));
function parseContacts(raw) {
  const text = String(raw || ''), by = new Map(), add = (name, value) => {
    const a = reach(value), n = line(name, 80); if (a && n && reach(n) !== a && !by.has(a)) by.set(a, { address: a, name: n });
  };
  if (/BEGIN:VCARD/i.test(text)) {
    for (const card of text.replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1, CONTACTS + 1)) {
      const body = card.split(/END:VCARD/i)[0] || '', vals = []; let fn = '', structured = '';
      for (const m of body.matchAll(/^(?:[\w-]+\.)?([A-Za-z-]+)((?:;[^:\r\n]*)?):([^\r\n]*)/gm)) {
        const k = m[1].toUpperCase(), params = m[2].toUpperCase(); let v = m[3].trim();
        if (params.includes('QUOTED-PRINTABLE')) v = unquotePrintable(v);
        const clean = v.replace(/\\([,;\\nN])/g, (_, c) => c.toLowerCase() === 'n' ? ' ' : c).trim();
        if (k === 'FN' && !fn) fn = clean;
        else if (k === 'N' && !structured) { const p = v.split(/(?<!\\);/).map(x => x.replace(/\\(.)/g, '$1').trim()); structured = [p[1], p[2], p[0]].filter(Boolean).join(' '); }
        else if ((k === 'TEL' || k === 'EMAIL') && clean) vals.push(clean);
      }
      const name = fn || structured; for (const v of vals) add(name, v);
    }
    return [...by.values()];
  }
  if (/<(?:c:)?contact\b/i.test(text)) {
    const name = unxml(/<(?:c:)?FormattedName>([^<]+)</i.exec(text)?.[1] || '');
    for (const m of text.matchAll(/<(?:c:)?(?:Number|Address)>([^<]+)</gi)) add(name, unxml(m[1]));
    return [...by.values()];
  }
  const [head, ...rest] = csvRows(text); if (!head) return [];
  const at = rx => head.findIndex(x => rx.test(x.trim()));
  const cols = head.map((x, i) => /(?:phone|mobile|cell|tel|number|e-?mail)/i.test(x) && !/(?:label|type|rel|primary|note|company|org)/i.test(x) ? i : -1).filter(i => i >= 0);
  const full = at(/^(?:full |display )?name$/i), first = at(/^(?:first|given)\s*name$/i), mid = at(/^(?:middle|additional)\s*name$/i), last = at(/^(?:last|family)\s*name$|^surname$/i);
  if (!cols.length) throw new Error('This file has no phone number or email columns. Export a vCard (.vcf) or Contacts CSV file.');
  for (const r of rest) {
    const name = (full >= 0 && r[full]) || [first, mid, last].filter(i => i >= 0).map(i => r[i]).filter(Boolean).join(' ');
    for (const i of cols) for (const part of String(r[i] || '').split(/ ::: |[,;]\s*/)) add(name, part);
  }
  return [...by.values()];
}

class Messages extends EventEmitter {
  constructor({ helper, store, audit, notify = () => {}, held = () => false, localContacts = () => [], now = () => Date.now(), every = {} }) {
    super(); Object.assign(this, { helper, store, audit, notify, held, localContacts, now }); this.every = { news: 20000, quiet: 8000, pause: 5000, back: 10000, asks: 15000, busy: 30000, none: 60000, notes: 20000, alert: 3000, ...every };
    this.status = 'off'; this.turn = 0; this.news = false; this.noted = false; this.notes = []; this.handles = new Map(); this.alerts = []; this.trace = []; this.wake = null; this.again = false; this.book = null; this.step = null; this.contactsAsked = false;
    helper.on('news', e => { this.news = !!e.on; if (e.on) this.poke(); }); helper.on('notes', e => { this.noted = !!e.on; this.tell(); }); helper.on('changed', () => this.poke()); helper.on('note', e => this.heard(e)); helper.on('guide', e => this.guided(e)); helper.on('gone', () => { this.news = this.noted = false; if (this.step) { this.step = null; this.tell(); } this.poke(); });
  }
  // ---- what is kept ----
  get doc() {
    if (this.book) return this.book; const b = this.store.get(BOOK, null) || {};
    this.book = {
      on: false, phone: null, alerts: 'name', markRead: false, syncContacts: true, keepDefault: 'forever', imported: false, contactsAt: '',
      names: {}, given: {}, contacts: {}, keep: {}, seen: {}, gone: [], ...b,
      messages: Array.isArray(b.messages) ? b.messages : []
    };
    if (!KEEP_KEYS.has(this.book.keepDefault)) this.book.keepDefault = 'forever';
    if (!Array.isArray(this.book.gone)) this.book.gone = [];
    for (const m of this.book.messages) if (m.state === 'sending') m.state = 'unsure';
    this.prints = new Set(this.book.messages.map(m => m.print).filter(Boolean));
    this.gone = new Set(this.book.gone);
    return this.book;
  }
  save() {
    const d = this.doc;
    if (d.messages.length > MOST) { d.messages.sort((a, b) => a.at - b.at); d.messages.splice(0, d.messages.length - MOST); }
    if (d.gone.length > GONE) { d.gone.splice(0, d.gone.length - GONE); this.gone = new Set(d.gone); }
    const seenKeys = Object.keys(d.seen); if (seenKeys.length > 400) { for (const [k] of Object.entries(d.seen).sort((a, b) => (a[1]?.at || 0) - (b[1]?.at || 0)).slice(0, seenKeys.length - 400)) delete d.seen[k]; }
    this.store.set(BOOK, d);
  }
  rememberGone(print) { if (!print) return; const h = sealPrint(print); if (!this.gone.has(h)) { this.gone.add(h); this.doc.gone.push(h); } }
  keepOf(key) { const d = this.doc, own = d.keep[key]; return KEEP_KEYS.has(own) ? own : KEEP_KEYS.has(d.keepDefault) ? d.keepDefault : 'forever'; }
  // Removes messages whose chat timer has run out, or viewed messages in an "after viewing" chat when the owner leaves it.
  sweep(closedKey = '') {
    const d = this.doc, now = this.now(); let changed = false;
    d.messages = d.messages.filter(m => {
      if (m.kept || m.state === 'sending') return true;
      const mode = this.keepOf(m.key); if (mode === 'forever') return true;
      const drop = mode === 'view' ? (closedKey === '*' || closedKey === m.key) && (m.mine || m.read) : now - m.at >= KEEP_MS[mode];
      if (!drop) return true;
      if (m.print) { this.prints.delete(m.print); this.rememberGone(m.print); }
      const prev = d.seen[m.key]; if (!prev || m.at >= prev.at) d.seen[m.key] = { at: m.at, mine: !!m.mine, ...(m.group ? { group: m.group } : {}) };
      changed = true; return false;
    });
    return changed;
  }
  tell() { this.emit('change', { status: this.status, unread: this.unread() }); }
  set(status) { if (status !== this.status) { this.status = status; this.tell(); } }
  unread() { let n = 0; for (const m of this.doc.messages) if (!m.mine && !m.read) n++; return n; }
  settings() { const { on, phone, alerts, markRead, keepDefault, syncContacts } = this.doc; return { on, phone: phone?.name || '', alerts, markRead, keepDefault, syncContacts: syncContacts !== false }; }

  // ---- the connection ----
  start() { if (!this.doc.on || !this.doc.phone || !this.helper.available) { this.set(this.helper.available ? 'off' : 'windows'); return; } if (this.running) return; const turn = ++this.turn; this.running = this.loop(turn).catch(() => {}).finally(() => { if (this.turn === turn) this.running = null; }); }
  stop(status = 'off') { this.turn++; this.running = null; this.news = this.noted = false; this.poke(); clearTimeout(this.bell); this.keepLog().finally(() => { if (!this.running) this.helper.stop(); }); this.set(status); }
  // For the moment when Golem itself closes.
  end() { this.turn++; this.running = null; this.poke(); clearTimeout(this.bell); this.helper.stop(); }
  poke() { if (this.wake) this.wake(); else this.again = true; }
  nap(ms) { if (this.again) { this.again = false; ms = Math.min(ms, 300); } return new Promise(ok => { const t = setTimeout(done, ms), self = this; function done() { clearTimeout(t); self.wake = null; ok(); } this.wake = done; }); }
  async loop(turn) {
    let fails = 0; const mine = () => this.turn === turn;
    while (mine()) {
      let wait = 0;
      if (this.held()) { if (this.status !== 'paused') { this.set('paused'); await this.keepLog(); if (mine()) this.helper.stop(); } wait = this.every.pause; }
      else try { this.set(this.status === 'on' || this.status === 'off' || this.status === 'paused' ? 'connecting' : this.status); await this.join(); if (!mine()) return; fails = 0; this.set('on'); await this.listen(mine); } catch (e) { if (!mine()) return; await this.keepLog(); wait = await this.why(e, ++fails); if (!mine()) return; }
      if (mine() && wait) await this.nap(wait);
    }
  }
  async join() {
    const h = this.helper; await h.start(); const { bluetooth } = await h.call('hello'); if (bluetooth !== 'on') throw Object.assign(new Error('Bluetooth'), { state: bluetooth === 'none' ? 'nobt' : 'btoff' });
    this.news = false; await h.call('connect', { phone: this.doc.phone.id }, ASK); this.handles.clear(); this.linked = false; this.contactsAsked = false; this.askNotes();
  }
  // The group names. The texts come without them too. A real iPhone is often not to be reached for them at first, and is a moment later, so Golem asks again until it answers.
  askNotes() { this.askedAt = this.now(); this.helper.call('notes', { phone: this.doc.phone.id }, ASK).then(() => { this.linked = true; }, () => {}); }
  askContacts() {
    this.contactsAsked = true; if (this.doc.syncContacts === false || !this.doc.phone) return;
    this.helper.call('contacts', { phone: this.doc.phone.id }, 45000).then(rows => { if (Array.isArray(rows) && rows.length) this.takePhoneContacts(rows); }, () => {});
  }
  async listen(mine) {
    while (mine() && !this.held()) {
      await this.pull(mine); if (!mine()) return;
      if (this.sweep()) { this.save(); this.tell(); }
      if (!this.linked && this.now() - this.askedAt >= this.every.notes) this.askNotes();
      if (!this.contactsAsked) this.askContacts();
      await this.nap(this.news ? this.every.news : this.every.quiet);
    }
  }
  // What stands in the way, and how long to wait before the next try.
  async why(e, fails) {
    if (e.state) { this.set(e.state); return e.state === 'nobt' ? this.every.none : this.every.back; } if ((e.code & 0x7f) === CLOSED) { this.set('asks'); return this.every.asks; }
    const link = await this.helper.call('phonelink').catch(() => false); if (link) { this.set('busy'); return this.every.busy; } this.set('away'); return Math.min(120000, this.every.back * 2 ** Math.min(4, fails - 1));
  }
  async keepLog() { try { if (this.helper.proc) this.trace = await this.helper.call('log', {}, 1500); } catch { /* the last one stays */ } }
  async log() { await this.keepLog(); return [`Golem's line to the iPhone: ${this.status}, news ${this.news ? 'on' : 'off'}, notifications ${this.noted ? 'on' : 'off'}`, ...this.trace].join('\n'); }

  // ---- pairing, one thing to do at a time ----
  // The helper knows the way (helper/phone/Guide.cs): it finds the iPhone, sees whether both halves of Bluetooth are paired, and waits for the switches. Here is only what it asks for now, for the page.
  async pair(what) {
    const h = this.helper; if (!h.available) throw new Error(h.says.off); if (what !== 'start') { if (!this.step || !h.proc) return this.view(); await h.call({ next: 'guide_next', no: 'guide_next', afresh: 'guide_afresh', stop: 'guide_stop' }[what], { yes: what === 'next' }); return this.view(); }
    if (this.held()) throw new Error('Golem is paused. Resume it first.'); if (this.step) return this.view(); this.halt(); this.step = { step: 'look', more: '' }; this.tell(); try { await h.start(); await h.call('guide'); } catch (e) { this.step = null; this.tell(); throw e; } return this.view();
  }
  guided(e) {
    if (!this.step) return; if (e.step === 'ready') { this.step = null; this.connect({ id: String(e.more), name: e.name }); return; }
    if (e.step !== 'end') { this.step = { step: String(e.step), more: line(e.more, 80) }; this.tell(); return; } const last = this.step.step; this.step = null; if (last === 'nobt') this.status = 'nobt'; if (!this.running) { if (this.doc.on && this.doc.phone) this.start(); else this.keepLog().finally(() => { if (!this.running && !this.step) this.helper.stop(); }); } this.tell();
  }
  halt() { if (this.running) { this.turn++; this.running = null; this.poke(); this.helper.stop(); } }
  connect({ id, name }) {
    const d = this.doc; this.halt(); d.phone = { id, name: line(name, 80) || 'iPhone' }; d.on = true; this.save(); this.audit.add({ actor: 'owner', action: 'iPhone messages switched on' }); this.status = 'off'; this.start(); this.tell(); return this.view();
  }
  turnOn(on) { this.doc.on = !!on; this.save(); this.audit.add({ actor: 'owner', action: `iPhone messages switched ${on ? 'on' : 'off'}` }); if (on) this.start(); else this.stop(); this.tell(); return this.view(); }
  change(v) {
    for (const k of ['alerts', 'markRead', 'keepDefault', 'syncContacts']) if (v[k] !== undefined) this.doc[k] = v[k];
    this.sweep(); this.save(); if (v.syncContacts && this.status === 'on') this.askContacts(); this.tell(); return this.view();
  }
  forget() { this.step = null; this.stop(); this.book = null; this.prints = null; this.gone = null; this.notes = []; this.alerts = []; this.handles.clear(); this.trace = []; this.store.delete(BOOK); this.audit.add({ actor: 'owner', action: 'iPhone messages forgotten' }); this.tell(); return this.view(); }
  async closeLink() { const n = await this.helper.call('phonelink_close', {}, 30000); this.audit.add({ actor: 'owner', action: 'Phone Link closed' }); this.poke(); return n; }

  // ---- reading ----
  // New rows stand at the top of the iPhone's list, so it is read only as far as there is something new. The first time it is read to its end.
  async pull(mine = () => true) {
    const d = this.doc, deep = !d.imported, turns = new Map(); let skip = 0, came = 0, changed = false;
    for (;;) {
      const rows = await this.helper.call('list', { folder: 'inbox', max: PAGE, skip }, 40000); let fresh = 0; if (!mine()) return;
      for (const r of rows) {
        const base = [reach(r.address) || line(r.address || r.name, 80), r.at, plain(r.text).slice(0, 48)].join('|'), n = turns.get(base) || 0; turns.set(base, n + 1); const print = n ? base + '#' + n : base; this.handles.set(print, r.handle);
        if (this.gone.has(sealPrint(print))) continue;
        if (this.prints.has(print)) { if (r.read) { const m = d.messages.find(x => x.print === print); if (m && !m.read) { m.read = true; changed = true; } } continue; }
        const m = await this.take(r, print, mine); if (!m) return; if (m.expired) { changed = true; continue; }
        fresh++; came++; if (!m.read && m.at > this.now() - FRESH) this.ring(m); if (came % 20 === 0) { this.settle(); this.save(); this.tell(); }
      }
      skip += rows.length; if (rows.length < PAGE || (!deep && !fresh) || skip >= FIRST) break;
    }
    if (deep && skip) { d.imported = true; changed = true; } const joined = this.settle(); if (came || changed || joined) { this.save(); this.tell(); }
  }
  // The list cuts a long text, so every new one is read in full.
  async take(r, print, mine = () => true) {
    let full = null; try { full = await this.helper.call('read', { handle: r.handle }, 40000); } catch (e) { if (!e.said || !e.code) throw e; /* it was deleted a moment ago, or cannot be opened: the list's words stay */ } if (!mine()) return null;
    const from = reach(r.address) || reach(full?.from?.tel) || reach(full?.from?.email), said = [r.name, full?.from?.name].map(x => line(x, 80)).find(x => x && reach(x) !== from) || '', raw = String(full ? full.text : r.text || ''), text = words(raw), at = when(r.at) || this.now(), other = line(r.address, 80);
    const d = this.doc, m = { id: newId('im'), print, key: from ? 'a:' + from : 'n:' + (said || other || 'Unknown sender'), from: from || '', name: said || (from ? '' : other), text, at, mine: false, read: !!r.read }; if (raw.includes('\ufffc') || !text) m.photo = true;
    if (said && from) d.names[from] = said;
    const mode = this.keepOf(m.key); if (mode !== 'forever' && mode !== 'view' && this.now() - at >= KEEP_MS[mode]) { this.rememberGone(print); return { expired: true, read: true, at }; }
    // A notification that came first already stands there as a message. This is the same one, now with its sender's number.
    const early = d.messages.filter(x => x.note && Math.abs(x.at - at) <= NEAR && this.alike(x, m)); this.prints.add(print);
    if (early.length === 1) { const x = early[0], group = x.key.startsWith('g:') && x.key; Object.assign(x, { ...m, id: x.id, key: group || m.key, read: x.read || m.read, noted: true }); delete x.note; this.learn(x.from, x.title); return x; }
    // The iPhone's clock and the PC's differ a little. An answer never stands above what it answers.
    const mine2 = d.messages.filter(x => x.mine && x.key === m.key).at(-1); if (mine2 && mine2.at >= at && mine2.at - at < 5000) m.at = mine2.at + 1;
    d.messages.push(m); if (said && from) d.names[from] = said; return m;
  }
  alike(m, n) { return same(m.text, n.text) || (!!m.photo && !m.text && PICTURE.test(plain(n.text))) || (!!n.photo && !n.text && PICTURE.test(plain(m.text))); }
  learn(from, name) { if (from && name && reach(name) !== from && !this.doc.names[from]) this.doc.names[from] = name; }

  // ---- notifications ----
  heard(e) {
    if (!this.running || this.held()) return; const title = line(e.title, 80), text = words(e.text); if (!title) return; this.poke(); if (HIDDEN.test(plain(text))) return;
    this.notes.push({ title, sub: line(e.subtitle, 160), text, at: when(e.at) || this.now(), old: !!e.old, came: this.now() }); if (this.notes.length > 200) this.notes.shift(); if (this.settle()) { this.save(); this.tell(); }
    clearTimeout(this.bell); this.bell = setTimeout(() => { if (this.settle()) { this.save(); this.tell(); } }, WAIT + 1000); this.bell.unref?.();
  }
  // Gives each notification to the text it belongs to. True when something changed.
  settle() {
    const d = this.doc; let changed = false; if (!this.notes.length) return false;
    this.notes = this.notes.filter(n => {
      const hits = d.messages.filter(m => !m.mine && Math.abs(m.at - n.at) <= NEAR && this.alike(m, n)); if (hits.some(m => (m.noted || m.note) && m.title === n.title && (m.sub || '') === n.sub)) return false; // the iPhone tells old ones again after every connection
      let open = hits.filter(m => !m.noted && !m.note); const known = open.filter(m => (d.names[m.from] || m.name) === n.title || reach(n.title) === m.from); if (open.length > 1 && known.length) open = known; if (open.length > 1 && new Set(open.map(m => m.key)).size === 1) open = [open.sort((a, b) => Math.abs(a.at - n.at) - Math.abs(b.at - n.at))[0]];
      if (open.length === 1) { const m = open[0], g = groupOf(n.sub, n.title); Object.assign(m, { noted: true, title: n.title, ...(n.sub ? { sub: n.sub } : {}), ...(g ? { key: g.key, group: g.name } : {}) }); this.learn(m.from, n.title); changed = true; return false; }
      if (this.now() - n.came < WAIT) return true; if (open.length) return false; // two people wrote the same at the same time: better no group than a wrong one
      this.alone(n); changed = true; return false;
    }); return changed;
  }
  // The iPhone's list can miss a text that its notification has. Then the notification is all there is, and it is shown as such.
  alone(n) {
    const d = this.doc, g = groupOf(n.sub, n.title), direct = reach(n.title), who = direct ? [direct] : Object.keys(d.contacts).filter(a => d.contacts[a] === n.title).concat(Object.keys(d.names).filter(a => d.names[a] === n.title)), uniq = [...new Set(who)], from = uniq.length === 1 ? uniq[0] : '';
    const key = g ? g.key : from ? 'a:' + from : 'n:' + n.title, mode = this.keepOf(key);
    if (mode !== 'forever' && mode !== 'view' && this.now() - n.at >= KEEP_MS[mode]) return;
    const m = { id: newId('im'), key, from, name: n.title, text: PICTURE.test(plain(n.text)) && n.text.length < 40 ? '' : n.text, at: n.at, mine: false, read: false, note: true, title: n.title, ...(n.sub ? { sub: n.sub } : {}), ...(g ? { group: g.name } : {}) }; if (!m.text) m.photo = true; d.messages.push(m); if (n.at > this.now() - FRESH) this.ring(m);
  }
  // A moment later, so that the notification can say which group it is.
  ring(m) {
    this.alerts.push(m.id); if (this.alarm) return; this.alarm = setTimeout(() => {
      this.alarm = null; const all = this.alerts.splice(0).map(id => this.doc.messages.find(x => x.id === id)).filter(x => x && !x.read), how = this.doc.alerts; if (!all.length || how === 'off') return; const last = all.at(-1), who = this.who(last), place = last.group ? ` in ${last.group}` : '';
      this.notify({ title: all.length > 1 ? `${all.length} new messages` : who, body: all.length > 1 ? `The last one is from ${who}.` : how === 'text' ? (last.group ? last.group + ': ' : '') + (last.text ? line(last.text, 140) : 'A photo or an attachment') : `Sent you a message${place}.`, open: 'messages/' + encodeURIComponent(last.key) });
    }, this.every.alert); this.alarm.unref?.();
  }

  // ---- contact names & retention ----
  mergeContacts(entries) {
    const d = this.doc; let fresh = 0, found = 0;
    for (const { address, name } of entries) {
      const a = reach(address), n = line(name, 80); if (!a || !n || reach(n) === a) continue;
      found++; if (d.contacts[a] !== n) { if (!d.contacts[a]) fresh++; d.contacts[a] = n; }
      if (Object.keys(d.contacts).length >= CONTACTS) break;
    }
    if (found) { d.contactsAt = new Date(this.now()).toISOString(); this.save(); this.tell(); }
    return { found, fresh, total: Object.keys(d.contacts).length };
  }
  takePhoneContacts(rows) {
    const flat = [];
    for (const r of rows || []) if (r?.name && Array.isArray(r.values)) for (const v of r.values) flat.push({ address: v, name: r.name });
    return this.mergeContacts(flat);
  }
  importContacts(text) {
    const rows = parseContacts(text); if (!rows.length) throw new Error('No contacts with phone numbers or emails were found in that file.');
    const r = this.mergeContacts(rows); this.audit.add({ actor: 'owner', action: 'Contact names imported for messages' }); return r;
  }
  async syncContacts({ source = 'all' } = {}) {
    if (this.held()) throw new Error('Golem is paused. Resume it first.');
    const d = this.doc;
    if (source === 'clear') { d.contacts = {}; d.contactsAt = ''; this.save(); this.audit.add({ actor: 'owner', action: 'Synced contact names cleared in messages' }); this.tell(); return { found: 0, fresh: 0, total: 0, source: 'clear' }; }
    let found = 0, fresh = 0, phoneError = ''; const from = [];
    if ((source === 'all' || source === 'pc') && this.localContacts) {
      const local = this.localContacts().flatMap(t => parseContacts(t));
      if (local.length) { const r = this.mergeContacts(local); found += r.found; fresh += r.fresh; if (r.found) from.push('Windows Contacts'); }
    }
    if ((source === 'all' || source === 'iphone') && d.phone && this.helper.available) {
      const started = !!this.helper.proc;
      try {
        if (!started) await this.helper.start();
        const rows = await this.helper.call('contacts', { phone: d.phone.id }, 45000);
        const r = this.takePhoneContacts(rows); found += r.found; fresh += r.fresh; if (r.found) from.push(d.phone.name || 'iPhone');
      } catch (e) { phoneError = e.message; if (source === 'iphone') throw new Error((e.code & 0x7f) === CLOSED || /not share its contacts|forbidden/i.test(e.message) ? 'Turn on Sync Contacts on your iPhone first: Settings, Bluetooth, press (i) beside this PC, and switch on Sync Contacts.' : e.message); }
      finally { if (!started && !this.running && !this.step) this.helper.stop(); }
    } else if (source === 'iphone' && !d.phone) throw new Error('Pair your iPhone first, or import a Contacts (.vcf or .csv) file.');
    this.audit.add({ actor: 'owner', action: 'Contact names synced for messages' });
    return { found, fresh, total: Object.keys(d.contacts).length, from, phoneError };
  }
  setKeep(key, keep) {
    const d = this.doc; if (keep === 'default') delete d.keep[key]; else if (KEEP_KEYS.has(keep)) d.keep[key] = keep; else throw new Error('Unknown retention time.');
    this.sweep(); this.save(); this.tell(); return this.thread(key);
  }
  keepMessage(id, kept) {
    const m = this.doc.messages.find(x => x.id === id); if (!m) return null;
    if (kept === undefined ? !m.kept : !!kept) m.kept = true; else delete m.kept;
    this.save(); this.tell(); return !!m.kept;
  }
  leave(key) { if (key && this.sweep(key)) { this.save(); this.tell(); } }

  // ---- what the page shows ----
  who(m) { const d = this.doc; return d.given[m.from] || d.contacts[m.from] || d.names[m.from] || m.name || pretty(m.from) || 'Unknown sender'; }
  title(key, last) {
    const d = this.doc;
    if (key.startsWith('a:')) { const a = key.slice(2); return d.given[a] || d.contacts[a] || d.names[a] || last?.name || pretty(a); }
    if (key.startsWith('g:')) {
      if (d.given[key]) return d.given[key];
      const raw = last?.group || d.seen[key]?.group || key.slice(2);
      return raw.split(', ').map(p => { const a = reach(p); return (a && (d.given[a] || d.contacts[a] || d.names[a])) || p; }).join(', ');
    }
    return d.given[key] || key.slice(2);
  }
  view() {
    if (this.sweep()) this.save();
    const d = this.doc, threads = new Map();
    for (const m of d.messages) { const t = threads.get(m.key) || { key: m.key, n: 0, unread: 0, last: null }; t.n++; if (!m.mine && !m.read) t.unread++; if (!t.last || m.at >= t.last.at) t.last = m; threads.set(m.key, t); }
    for (const [k, s] of Object.entries(d.seen)) if (!threads.has(k) && s?.at) threads.set(k, { key: k, n: 0, unread: 0, last: null, seen: s });
    const list = [...threads.values()].sort((a, b) => (b.last?.at ?? b.seen.at) - (a.last?.at ?? a.seen.at)).slice(0, 400).map(t => ({
      key: t.key, title: this.title(t.key, t.last), group: t.key.startsWith('g:'), unread: t.unread, keep: this.keepOf(t.key), ownKeep: d.keep[t.key] || '',
      at: new Date(t.last?.at ?? t.seen.at).toISOString(),
      last: t.last
        ? { mine: t.last.mine, state: t.last.state || '', photo: !!t.last.photo && !t.last.text, who: t.key.startsWith('g:') && !t.last.mine ? this.who(t.last) : '', text: line(t.last.text, 160), read: !!t.last.read }
        : { mine: !!t.seen.mine, state: 'opened', photo: false, who: '', text: '', read: true, expired: true }
    }));
    const directory = Object.entries(d.contacts).slice(0, 1500).map(([address, name]) => ({ address, pretty: pretty(address), name: d.given[address] || name })).sort((a, b) => a.name.localeCompare(b.name));
    return { available: this.helper.available, status: this.status, guide: this.step, news: this.news, notes: this.noted, settings: this.settings(), imported: d.imported, total: d.messages.length, unread: this.unread(), contactsCount: Object.keys(d.contacts).length, contactsAt: d.contactsAt || '', contacts: directory, threads: list };
  }
  thread(key) {
    if (this.sweep()) this.save();
    const d = this.doc, all = d.messages.filter(m => m.key === key).sort((a, b) => a.at - b.at), last = all.filter(m => !m.mine).at(-1), to = key.startsWith('a:') ? key.slice(2) : ''; if (!all.length && !to && !d.seen[key]) return null;
    return { key, title: this.title(key, all.at(-1)), group: key.startsWith('g:'), to, address: pretty(to), given: d.given[to || key] || '', syncedName: to ? d.contacts[to] || '' : '', keep: this.keepOf(key), ownKeep: d.keep[key] || '', earlier: Math.max(0, all.length - 400), // whether the last text came to the owner alone is only known from its notification
      sure: !last || !!last.noted || !!last.note, messages: all.slice(-400).map(m => ({ id: m.id, mine: m.mine, at: new Date(m.at).toISOString(), text: m.text, photo: !!m.photo, note: !!m.note, kept: !!m.kept, state: m.state || '', error: m.error || '', who: m.mine ? '' : this.who(m) })) };
  }
  find(q) { if (this.sweep()) this.save(); const w = plain(q).toLowerCase(); if (w.length < 2) return []; return this.doc.messages.filter(m => m.text.toLowerCase().includes(w)).sort((a, b) => b.at - a.at).slice(0, 60).map(m => { const i = m.text.toLowerCase().indexOf(w), from = Math.max(0, i - 40); return { id: m.id, key: m.key, title: this.title(m.key, m), at: new Date(m.at).toISOString(), text: (from ? '…' : '') + line(m.text.slice(from, from + 160), 160), mine: m.mine }; }); }
  name(key, name) { const d = this.doc, k = key.startsWith('a:') ? key.slice(2) : key, n = line(name, 80); if (n) d.given[k] = n; else delete d.given[k]; this.save(); this.tell(); }
  async read(key) {
    const rows = this.doc.messages.filter(m => m.key === key && !m.mine && !m.read); if (!rows.length) return; for (const m of rows) m.read = true; this.save(); this.tell(); if (!this.doc.markRead || this.status !== 'on') return;
    for (const m of rows.slice(-50)) { const handle = this.handles.get(m.print); if (handle) try { await this.helper.call('seen', { handle, read: true }); } catch { return; } }
  }

  // ---- sending: by the owner's press only ----
  async send({ key = '', to = '', text, again = '' }) {
    if (this.held()) throw new Error('Golem is paused. Resume it first.'); if (key && !key.startsWith('a:')) throw new Error('Golem can answer one person, not a group. Answer this one on your iPhone.');
    const address = reach(key ? key.slice(2) : to), body = words(text); if (!address) throw new Error('That is not a phone number or an email address.'); if (!body) throw new Error('Write something first.'); if (body.length > TEXT) throw new Error('That is too long for one message.');
    if (this.status !== 'on') throw new Error('Your iPhone is not connected right now, so nothing was sent.'); const d = this.doc;
    if (again) { const old = d.messages.findIndex(m => m.id === again && m.mine && m.state === 'failed'); if (old < 0) throw new Error('That message was sent already.'); d.messages.splice(old, 1); }
    const m = { id: newId('im'), key: 'a:' + address, from: address, name: '', text: body, at: this.now(), mine: true, read: true, state: 'sending' }; d.messages.push(m); this.save(); this.tell();
    try { await this.helper.call('send', { to: address, text: body }, SEND); m.state = 'sent'; }
    // Only a clear no from the iPhone, or a line that was closed before, means that nothing went out. Otherwise Golem does not know, and says so instead of sending it twice.
    catch (e) { const no = e.said && (e.code > 0 || /not connected/.test(e.message)); m.state = no ? 'failed' : 'unsure'; if (no) m.error = (e.code & 0x7f) === CLOSED ? 'The iPhone did not allow it.' : 'The iPhone did not take it.'; this.poke(); }
    this.save(); this.tell(); this.audit.add({ actor: 'owner', action: m.state === 'unsure' ? 'A message to your iPhone: Golem could not see whether it went out' : 'A message sent from your iPhone', outcome: m.state === 'sent' ? 'done' : 'failed' }); return { key: m.key, state: m.state };
  }
  drop(id) { const d = this.doc, i = d.messages.findIndex(m => m.id === id && m.mine && m.state !== 'sending'); if (i < 0) return; d.messages.splice(i, 1); this.save(); this.tell(); }
}
module.exports = { Messages, reach, pretty, when, same, groupOf, parseContacts, KEEP_MS, BOOK };
