'use strict';
// Passwords for websites, a list of its own for each account of the Browser. The owner brings them in with Chrome's own export, or types one in.
//  - Each password is wrapped by Windows, like Golem's keys, and lies in a store that is sealed again. It is in no backup.
//  - Golem needs a PIN before it keeps any. Seeing or copying one asks for the PIN every time.
//  - There is no tool for them: no agent, AI, automation, text or call can list, see or use one. The window gets the names, never a password,
//    except the one that the owner uncovers with the PIN.
//  - No name, address or password is written into the activity log, only the website.
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), { newId, nowIso, clip } = require('../core/util.cjs'), { rows: csv } = require('../people/lists.cjs');
const PROVEN = 12 * 3600e3, MOST = 5000, CLEAR = 45e3, SHOWN = 20e3;
const problem = (message, code) => Object.assign(new Error(message), { code });
// Only the website itself counts: the same scheme, name and port.
const siteOf = v => { try { const u = new URL(String(v || '').trim()); return ['https:', 'http:'].includes(u.protocol) && u.hostname ? u.origin : ''; } catch { return ''; } };
const hostOf = o => { try { return new URL(o).host; } catch { return ''; } };
// A password saved for the unencrypted page also fits the encrypted page of exactly the same name. Never the other way round.
const fits = (row, url) => { const at = siteOf(url); return !!at && (row.site === at || (row.site.startsWith('http://') && at === 'https://' + row.site.slice(7) && !/:\d+$/.test(at))); };
const luhn = t => { let n = 0; [...t].reverse().forEach((c, i) => { let d = +c; if (i % 2 && (d *= 2) > 9) d -= 9; n += d; }); return n % 10 === 0; };
// Card numbers and social security numbers. Golem does not keep them, whatever field they stand in.
const numberish = t => { const s = String(t || '').trim(), d = s.replace(/[ -]/g, ''); return (/^\d{13,19}$/.test(d) && luhn(d)) || /^\d{3}-\d{2}-\d{4}$/.test(s); };
const print = data => crypto.createHash('sha256').update(data).digest('hex');

class Logins {
  constructor({ store, protector, audit, sentry, copier = null, busy = () => '', now = Date.now }) { Object.assign(this, { store, protector, audit, sentry, copier, busy, now }); this.found = new Map(); this.wipe = null; }
  book() { return { rows: [], every: false, left: [], ...this.store.get('logins', {}) }; }
  keep(patch) { this.store.set('logins', { ...this.book(), ...patch }); this.store.flush(); this.store.write('logins'); } // twice, so that the copy before loses what was removed
  // ---- the PIN ----
  hasPin() { return this.sentry.describe().set; }
  needPin() { if (!this.hasPin()) throw problem('Set a PIN for Golem first. Your passwords stay behind it.', 'no-pin'); }
  async prove(pin) { this.needPin(); if (!pin) throw problem('Type your PIN.', 'pin'); if (!await this.sentry.check(pin)) throw problem('That is not your PIN.', 'pin'); }
  proven() { return this.now() - (this.sentry.provenAt || 0) < PROVEN; }
  quiet() { const why = this.busy(); if (why) throw problem(why, 'busy'); }
  // Filling is one press while the PIN was given since Golem was locked last. The owner can have it asked every time.
  async mayFill(pin) { this.needPin(); this.quiet(); if (pin) return this.prove(pin); if (this.book().every || !this.proven()) throw problem('Type your PIN.', 'pin'); return undefined; }

  // ---- the list, without passwords ----
  show({ id, account, site, user, added, changed, used }) { return { id, account, site, host: hostOf(site), user, added, changed, used: used || '' }; }
  list() { return this.book().rows.map(r => this.show(r)).sort((a, b) => a.host.replace(/^www\./, '').localeCompare(b.host.replace(/^www\./, '')) || a.user.localeCompare(b.user)); }
  state() { const { rows, every } = this.book(), left = this.waiting()[0]; return { pin: this.hasPin(), every, total: rows.length, left: left ? { name: path.basename(left.file), folder: path.basename(path.dirname(left.file)), cloud: /onedrive|google drive|my drive|dropbox|icloud/i.test(left.file) } : null }; }
  setEvery(on) { this.keep({ every: !!on }); }
  row(id) { const r = this.book().rows.find(x => x.id === id); if (!r) throw new Error('That password is not in the list any more.'); return r; }
  // For the button beside the address: what fits this page, in this account.
  forPage(account, url) { return this.hasPin() ? this.book().rows.filter(r => r.account === account && fits(r, url)).sort((a, b) => (b.used || '').localeCompare(a.used || '')).map(r => ({ id: r.id, user: r.user, host: hostOf(r.site) })) : []; }
  word(r) { try { return this.protector.unwrap(Buffer.from(r.box, 'base64')); } catch { throw new Error('Windows could not open this password. Bring it in again.'); } }
  same(r, word) { try { return this.word(r) === word; } catch { return false; } } // one that Windows cannot open any more can be brought in again
  box(word) { return this.protector.wrap(word).toString('base64'); }
  save({ id, account, site, user = '', password }) {
    this.needPin(); const at = siteOf(/^[a-z]+:\/\//i.test(site) ? site : 'https://' + site); if (!at) throw new Error('Type the address of the website, like example.com.'); if (numberish(user) || numberish(password)) throw new Error('This looks like a card or ID number. Golem does not keep those.');
    const { rows } = this.book(), old = id && rows.find(r => r.id === id); if (id && !old) throw new Error('That password is not in the list any more.'); if (!old && !password) throw new Error('Type the password.'); if (rows.some(r => r !== old && r.account === account && r.site === at && r.user === user)) throw new Error('There is a password for this name on this website already.'); if (!old && rows.length >= MOST) throw new Error('That is more than Golem keeps.');
    // A password never moves to another website by a change of the address alone.
    if (old && old.site !== at && !password) throw new Error('Type the password again when you change the website.');
    const row = { ...(old || { id: newId('lg'), added: nowIso() }), account, site: at, user, ...(password ? { box: this.box(password), changed: nowIso() } : {}) }; this.keep({ rows: old ? rows.map(r => r === old ? row : r) : [...rows, row] }); this.audit.add({ actor: 'owner', action: old ? 'A password was changed in Golem' : 'A password was added', target: hostOf(at) }); return this.show(row);
  }
  remove(ids) { const gone = new Set(ids), { rows } = this.book(), stay = rows.filter(r => !gone.has(r.id)); this.keep({ rows: stay }); this.audit.add({ actor: 'owner', action: 'Passwords were removed from Golem', detail: `${rows.length - stay.length}` }); return rows.length - stay.length; }
  dropAccount(account) { const { rows } = this.book(), stay = rows.filter(r => r.account !== account); if (stay.length !== rows.length) this.keep({ rows: stay }); }

  // ---- one password, for the owner ----
  async reveal(id, pin) { this.quiet(); await this.prove(pin); const r = this.row(id); this.audit.add({ actor: 'owner', action: 'A password was shown', target: hostOf(r.site) }); return { password: this.word(r), ms: SHOWN }; }
  // The clipboard history of Windows is told to leave it out, and it is taken off again soon.
  async copy(id, pin) { this.quiet(); await this.prove(pin); const r = this.row(id), word = this.word(r); this.unclip(); await this.copier.put(word); const timer = setTimeout(() => this.unclip(), CLEAR); timer.unref?.(); this.wipe = () => { clearTimeout(timer); Promise.resolve(this.copier.clear(word)).catch(() => {}); }; this.audit.add({ actor: 'owner', action: 'A password was copied', target: hostOf(r.site) }); return { ms: CLEAR }; }
  unclip() { const w = this.wipe; this.wipe = null; w?.(); }
  // Hands the password to the one function that puts it into the page, and to nobody else.
  async use(id, account, url, put) { const r = this.row(id); if (r.account !== account) throw new Error('This password belongs to another account of the Browser.'); if (!fits(r, url)) throw new Error('This password is for another website.'); const done = await put({ user: r.user, password: this.word(r), site: siteOf(url) }); if (done) { this.store.set('logins', { ...this.book(), rows: this.book().rows.map(x => x.id === id ? { ...x, used: nowIso() } : x) }); this.audit.add({ actor: 'owner', action: 'A sign-in was filled in', target: hostOf(r.site) }); } return done; }

  // ---- Chrome's own export ----
  // The file stays where the owner saved it. What is in it waits in memory until they ticked what to keep, ten minutes at most.
  read(file, account) {
    this.needPin(); const size = fs.statSync(file).size; if (size > 8e6) throw new Error('That file is too large for a list of passwords.'); const data = fs.readFileSync(file), [head, ...rest] = csv(data.toString('utf8'), 20000), at = n => (head || []).findIndex(x => x.trim().toLowerCase() === n), url = at('url'), user = at('username'), word = at('password');
    if (url < 0 || user < 0 || word < 0) throw new Error('This is not a password file from Chrome. It needs the columns url, username and password.');
    const have = this.book().rows.filter(r => r.account === account), by = new Map(), left = { apps: 0, empty: 0, numbers: 0 };
    for (const r of rest) { const site = siteOf(r[url]); if (!site) { left.apps++; continue; } if (!r[word]) { left.empty++; continue; } if (numberish(r[user]) || numberish(r[word])) { left.numbers++; continue; } const u = clip(String(r[user] || '').trim(), 200); if (String(r[word]).length <= 1000) by.set(site + '\n' + u, { site, user: u, password: String(r[word]) }); }
    const list = [...by.values()].slice(0, MOST).map((r, n) => { const old = have.find(x => x.site === r.site && x.user === r.user); return { n, ...r, state: !old ? 'new' : this.same(old, r.password) ? 'same' : 'changed' }; }); if (!list.length) throw new Error('There is no password for a website in this file.');
    this.found.clear(); const token = newId('csv'), timer = setTimeout(() => this.found.delete(token), 10 * 60e3); timer.unref?.(); this.found.set(token, { list, account }); this.keep({ left: [{ file, print: print(data) }, ...this.waiting().filter(x => x.file !== file)] });
    return { token, left, list: list.map(({ n, site, user: u, state }) => ({ n, host: hostOf(site), plain: site.startsWith('http://'), user: u, state })) };
  }
  bring(token, picks) {
    const f = this.found.get(token); if (!f) throw new Error('That took a while, so Golem forgot the file again. Choose it once more.'); const want = new Set(picks), take = f.list.filter(r => want.has(r.n)); let { rows } = this.book(), fresh = 0, changed = 0;
    for (const r of take) { const old = rows.find(x => x.account === f.account && x.site === r.site && x.user === r.user); if (old && r.state === 'same') continue; const row = { ...(old || { id: newId('lg'), account: f.account, site: r.site, user: r.user, added: nowIso() }), box: this.box(r.password), changed: nowIso() }; if (old) { changed++; rows = rows.map(x => x === old ? row : x); } else { fresh++; rows.push(row); } if (rows.length > MOST) throw new Error('That is more than Golem keeps.'); }
    this.keep({ rows }); this.found.delete(token); this.audit.add({ actor: 'owner', action: 'Passwords were brought in from a file', detail: `${fresh} new, ${changed} changed` }); return { fresh, changed, same: take.length - fresh - changed };
  }
  drop(token) { this.found.delete(token); }
  there(left) { try { return fs.statSync(left.file).isFile(); } catch { return false; } }
  waiting() { return this.book().left.filter(x => this.there(x)); } // one file for each profile can still be lying around, the newest first
  // Deletes the file with the passwords, after the owner said so. Only while it still is that file.
  deleteFile() { const [left, ...rest] = this.waiting(); if (!left) throw new Error('This file is not there any more.'); if (print(fs.readFileSync(left.file)) !== left.print) throw new Error('This file was changed since. Look at it and delete it yourself.'); fs.rmSync(left.file); this.keep({ left: rest }); this.audit.add({ actor: 'owner', action: 'The file with the passwords was deleted' }); }
  forgetFile() { this.keep({ left: this.waiting().slice(1) }); }
  // Locking takes a copied password off the clipboard and forgets a file that was being looked at.
  locked() { this.unclip(); this.found.clear(); }
}
module.exports = { Logins, siteOf, fits, numberish };
