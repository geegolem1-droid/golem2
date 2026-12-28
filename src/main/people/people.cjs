'use strict';
// The people the owner can write to, for the suggestions under an address. They come from email that is there already, and from Google Contacts,
// the directory of a school or company, a file or by hand, when the owner wants that.
// Many of them are classmates. So their names stay sealed on this PC: no agent and no AI has a tool for them, nothing here writes a name or an address
// into the activity log, they are in no backup, and they never go to the texting service.
const { nowIso, clip } = require('../core/util.cjs'), { addressOf, nameOf } = require('../integrations/mail.cjs'), { contacts, ADDRESS } = require('./lists.cjs'), { ready, score, twins, plain, apart, may } = require('./names.cjs');
const WEEK = 7 * 864e5, MOST = 20000, BACK = 2500, ROBOT = /no-?reply|do-?not-?reply|notifications?@|mailer-daemon|postmaster@|bounces?[@+-]|unsubscribe|@(?:.*\.)?(?:calendar\.google|docs\.google|resource\.calendar\.google)\.com$/i;
const OPEN = new Set('gmail.com googlemail.com outlook.com hotmail.com live.com msn.com icloud.com me.com mac.com yahoo.com ymail.com aol.com proton.me protonmail.com gmx.com gmx.net mail.com agentmail.to'.split(' '));
const hostOf = e => String(e || '').split('@')[1] || '', own = e => { const h = hostOf(e); return h && !OPEN.has(h) ? h : ''; };
const FROM = { mail: 'In your email', contact: 'Google Contacts', school: 'School directory', file: 'From your file', hand: 'Added by you' };
class People {
  constructor({ store, mail, google, audit, seen = () => [], now = Date.now }) { Object.assign(this, { store, mail, google, audit, seen, now }); this.listeners = new Set(); this.jobs = new Map(); this.list = null; mail?.listeners?.add?.(() => { this.list = null; }); }
  emit() { this.list = null; for (const fn of this.listeners) fn(); }
  // One collection for each account, so that it goes when the account goes.
  key(id) { return 'people-' + String(id).toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 60); }
  page(id) { return this.store.get(this.key(id), { mail: {}, book: [], at: '', back: '', school: '' }); }
  mine() { return this.store.get('people', { rows: [], hidden: [] }); }
  accounts() { return this.mail.accounts().filter(a => a.kind !== 'agentmail' || a.status === 'ok'); }

  // ---- from email ----
  // Who the owner wrote to counts most, then who wrote to them, then who was on the same email.
  learn(id, rows) {
    const me = this.mail.accounts().map(a => a.email.toLowerCase()), page = this.page(id); let changed = false;
    for (const r of [...rows].sort((a, b) => a.date < b.date ? -1 : 1)) {
      if (r.labels.some(l => ['SPAM', 'TRASH', 'DRAFT'].includes(l)) || this.mail.isPrivate(r)) continue; const sent = r.labels.includes('SENT'), list = v => String(v || '').match(/(?:"[^"]*"|[^,"])+/g) || [];
      for (const [x, n] of [...list(r.from).map(x => [x, r.bulk ? 0 : 3]), ...list(r.to).map(x => [x, sent ? 9 : 1]), ...list(r.cc).map(x => [x, sent ? 6 : 1])]) {
        const e = addressOf(x); if (!n || !ADDRESS.test(e) || ROBOT.test(e) || me.includes(e)) continue; const p = page.mail[e] || { n: 0, last: '' }, name = nameOf(x); if (p.last >= r.date && p.name) continue;
        if (name && name.toLowerCase() !== e && !name.includes('@')) p.name = clip(name.includes(',') && /^[^,]+,\s*[^,]+$/.test(name) ? name.split(',').reverse().join(' ').trim() : name, 80); p.n = Math.min(500, p.n + n); if (r.date > p.last) p.last = r.date; page.mail[e] = p; changed = true;
      }
    }
    if (!changed) return 0; const all = Object.entries(page.mail); if (all.length > MOST) page.mail = Object.fromEntries(all.sort((a, b) => b[1].n - a[1].n).slice(0, MOST)); this.store.set(this.key(id), page); this.list = null; return all.length;
  }
  fresh() { for (const a of this.mail.boxes()) this.learn(a.id, this.mail.saved(a.id).rows); for (const [id, rows] of this.seen()) this.learn(id, rows); }
  // Older email: only the lines From, To, Cc and Date, never the text.
  lookBack(id) {
    const a = this.mail.account(id); if (!a.caps.includes('mail.read') || a.kind === 'agentmail') throw new Error('Golem may not read the email of this account.'); return this.job(id, 'back', async job => {
      const ids = new Set(), page = async (q, most) => { let next = ''; do { const l = await this.google.api(id, 'gmail', '/messages', { query: { q, maxResults: 500, pageToken: next } }); for (const m of l.messages || []) if (ids.size < most) ids.add(m.id); next = l.nextPageToken || ''; } while (next && ids.size < most); }; await page('in:sent', 1000); await page('-in:spam -in:trash -in:drafts -category:promotions -category:social', BACK);
      const all = [...ids]; job.of = all.length; for (let i = 0; i < all.length && !job.stop; i += 50) { const got = []; for (let k = i; k < Math.min(i + 50, all.length); k += 10) got.push(...await Promise.all(all.slice(k, k + 10).map(m => this.google.api(id, 'gmail', '/messages/' + encodeURIComponent(m), { query: { format: 'metadata', metadataHeaders: ['From', 'To', 'Cc', 'Date', 'List-Unsubscribe'] } }).catch(e => { if (e.code === '404') return null; throw e; })))); this.learn(id, got.filter(Boolean).map(m => this.mail.row(m))); job.done = Math.min(all.length, i + 50); this.emit(); }
      const p = this.page(id); p.back = nowIso(); this.store.set(this.key(id), p); this.audit.add({ actor: 'owner', action: 'Older email was looked through for addresses', target: a.email, detail: `${job.done} emails` });
    });
  }
  async job(id, what, fn) { const k = what + ' ' + id; if (this.jobs.has(k)) return this.jobs.get(k).run; const job = { what, id, done: 0, of: 0, stop: false }; this.jobs.set(k, job); this.emit(); job.run = fn(job).finally(() => { this.jobs.delete(k); this.emit(); }); return job.run; }
  stop(id) { for (const j of this.jobs.values()) if (j.id === id) j.stop = true; }

  // ---- from Google, with the owner's own sign-in ----
  async all(id, path, query, field) { const out = []; let next = ''; for (let n = 0; n < 20; n++) { const r = await this.google.api(id, 'people', path, { query: { ...query, pageSize: 1000, pageToken: next } }); out.push(...r[field] || []); next = r.nextPageToken; if (!next) break; } return out; }
  sync(id) {
    const a = this.google.account(id); return this.job(id, 'google', async () => {
      const book = [], add = (list, from) => { for (const p of list) for (const e of p.emailAddresses || []) { const email = String(e.value || '').trim().toLowerCase(); if (ADDRESS.test(email) && email !== a.email) book.push({ email, name: clip((p.names?.find(n => n.metadata?.primary) || p.names?.[0])?.displayName || '', 80), from }); } }; let school = '';
      if (a.caps.includes('people.contacts')) add(await this.all(id, '/people/me/connections', { personFields: 'names,emailAddresses' }, 'connections'), 'contact');
      // The admin of the school decides what an app gets. Either answer is final: Golem says so and looks for no other way in.
      if (a.caps.includes('people.school')) try { const before = book.length; add(await this.all(id, '/people:listDirectoryPeople', { readMask: 'names,emailAddresses', sources: ['DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE', 'DIRECTORY_SOURCE_TYPE_DOMAIN_CONTACT'] }, 'people'), 'school'); school = book.length > before ? 'ok' : 'closed'; } catch (e) { if (!['400', '403'].includes(String(e.code))) throw e; school = own(a.email) ? 'closed' : 'none'; }
      const page = this.page(id); Object.assign(page, { book: book.slice(0, MOST), at: nowIso(), school }); this.store.set(this.key(id), page); this.audit.add({ actor: 'golem', action: 'Contacts were read for the suggestions', target: a.email, detail: `${book.length} addresses${school === 'closed' ? '. The directory is closed to apps' : ''}` });
    });
  }
  // Once a week, and soon after the permission was given.
  async tick() { for (const a of this.google.accounts()) if (a.caps.some(c => c.startsWith('people.')) && !a.paused && a.status !== 'reconnect' && !(this.now() - Date.parse(this.page(a.id).at || 0) < WEEK)) await this.sync(a.id); for (const name of this.store.names()) if (name.startsWith('people-') && !this.mail.accounts().some(a => this.key(a.id) === name)) this.store.delete(name); }

  // ---- by hand ----
  take(text) { const rows = contacts(text); if (!rows.length) throw new Error('No email addresses were found in this file.'); let fresh = 0; const m = this.mine(), had = new Map(m.rows.map(r => [r.email, r])); for (const r of rows.slice(0, MOST)) { if (!had.has(r.email)) fresh++; else if (had.get(r.email).from === 'hand') continue; had.set(r.email, { ...r, from: 'file' }); } m.rows = [...had.values()].slice(0, MOST); this.store.set('people', m); this.emit(); this.audit.add({ actor: 'owner', action: 'A file with contacts was added', detail: `${rows.length} addresses` }); return { found: rows.length, fresh }; }
  save({ email, name }) { const e = email.trim().toLowerCase(); if (!ADDRESS.test(e)) throw new Error('That is not an email address.'); const m = this.mine(); m.rows = [...m.rows.filter(r => r.email !== e), { email: e, name: clip(name.replace(/\s+/g, ' ').trim(), 80), from: 'hand' }]; m.hidden = m.hidden.filter(x => x !== e); this.store.set('people', m); this.emit(); }
  hide(email) { const e = email.toLowerCase(), m = this.mine(); m.rows = m.rows.filter(r => r.email !== e); if (!m.hidden.includes(e)) m.hidden.push(e); this.store.set('people', m); this.emit(); }
  forget(what) { if (what === 'mine') this.store.set('people', { rows: [], hidden: [] }); else { this.stop(what); this.store.delete(this.key(what)); } this.audit.add({ actor: 'owner', action: 'People for the suggestions were removed' }); this.emit(); }

  // ---- looking ----
  everyone() {
    if (this.list && this.now() - this.list.at < 60e3) return this.list.rows; this.fresh(); const { rows: byHand, hidden } = this.mine(), off = new Set([...hidden, ...this.mail.accounts().map(a => a.email.toLowerCase())]), by = new Map();
    const add = (email, name, from, account, n, last = '') => { if (off.has(email)) return; const p = by.get(email) || { email, name: '', n: 0, last: '', from: new Set(), of: new Set(), sure: 0 }; const sure = { hand: 5, contact: 4, school: 4, file: 3, mail: 1 }[from]; if (name && (sure > p.sure || !p.name)) { p.name = name; p.sure = sure; } p.n += n; if (last > p.last) p.last = last; p.from.add(from); if (account) p.of.add(account); by.set(email, p); };
    for (const a of this.accounts()) { const page = this.page(a.id); for (const [e, p] of Object.entries(page.mail)) add(e, p.name || '', 'mail', a.email, p.n, p.last); for (const r of page.book) add(r.email, r.name, r.from, a.email, r.from === 'contact' ? 4 : 0); } for (const r of byHand) add(r.email, r.name, r.from, '', 6);
    const rows = [...by.values()].map(p => ({ ...p, r: ready(p) })); this.list = { at: this.now(), rows }; return rows;
  }
  // The best few for what was typed. `account` is the one the email goes out from: the people of that school or company come first.
  find({ text, account = '', skip = [], most = 7 }) {
    const at = own(account), had = new Set(skip.map(x => x.toLowerCase())), hits = []; if (!plain(text).trim()) return { rows: [], pick: false };
    for (const p of this.everyone()) { if (had.has(p.email)) continue; const s = score(text, p.r); if (!s) continue; const used = Math.min(9, Math.log2(1 + p.n) * 1.6), place = at && hostOf(p.email) === at ? 12 : account && p.of.has(account) ? 5 : 0; hits.push({ p, how: s.how, points: s.points, rank: s.points + used + place }); }
    hits.sort((a, b) => b.rank - a.rank || a.p.name.localeCompare(b.p.name) || a.p.email.localeCompare(b.p.email)); const top = hits.slice(0, most), rows = top.map(({ p, how }) => ({ name: p.name, email: p.email, how, from: [...p.from].map(f => f === 'school' && !/\.edu$/.test(hostOf(p.email)) ? 'Directory' : FROM[f]).slice(0, 2), of: [...p.of], twin: hits.some(x => x.p !== p && twins(x.p, p)) }));
    // Enter takes the first one only when nobody else could be meant.
    return { rows, pick: top[0]?.how === 'exact' && !rows[0].twin && !(top[1]?.how === 'exact' && top[1].points >= top[0].points - 12) };
  }
  // Somebody the owner may have meant, when an address was typed by hand and nobody has it. Never changed by itself.
  meant(email) {
    const e = email.trim().toLowerCase(), [box, host] = e.split('@'); if (!host || this.everyone().some(p => p.email === e)) return null; const near = this.everyone().map(p => { const [b, h] = p.email.split('@'), x = apart(box, b).full, y = h === host ? 0 : apart(host, h).full; return { p, x, y }; }).filter(({ x, y }) => x + y > 0 && x <= Math.max(1, may(box.length) - 1) && y <= 2 && (box.length > 4 || x === 0)).sort((a, b) => a.x + a.y - b.x - b.y || b.p.n - a.p.n); if (!near.length || (near[1] && near[1].x + near[1].y === near[0].x + near[0].y)) return null; return { name: near[0].p.name, email: near[0].p.email };
  }
  // For the page in Systems: counts, no names.
  state() {
    const all = this.everyone(), { rows, hidden } = this.mine(); return { total: all.length, named: all.filter(p => p.name).length, byHand: rows.length, hidden: hidden.length, accounts: this.accounts().map(a => { const p = this.page(a.id), jobs = [...this.jobs.values()].filter(j => j.id === a.id).map(({ what, done, of }) => ({ what, done, of })); return { id: a.id, email: a.email, google: a.kind !== 'agentmail', mail: a.caps.includes('mail.read'), contacts: a.caps.includes('people.contacts'), directory: a.caps.includes('people.school'), school: p.school, place: own(a.email), at: p.at, back: p.back, off: !!a.off?.includes('people'), again: a.status === 'reconnect', inMail: Object.keys(p.mail).length, inBook: p.book.filter(r => r.from === 'contact').length, inSchool: p.book.filter(r => r.from === 'school').length, jobs }; }) };
  }
}
module.exports = { People, own };
