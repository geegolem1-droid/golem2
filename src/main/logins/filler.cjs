'use strict';
// Fills in the page of the open tab, after a press of the owner. What it checks each time, in this order: Golem is open and not frozen, no program
// works the mouse, the PIN, the account of the tab, the website, and then the page itself says that it is that website and that the field can be seen.
const { WORLD, LOOK, fill, details } = require('./page.cjs'), { siteOf } = require('./logins.cjs');
const problem = (message, code) => Object.assign(new Error(message), { code }), WAIT = 5000;
class Filler {
  constructor({ browser, logins, own, isLocked, isFrozen, pressed }) { Object.assign(this, { browser, logins, own, isLocked, isFrozen, pressed }); }
  // The real mouse or keyboard was used on Golem's window a moment ago. A script or an agent that calls this has no such press.
  press() { if (this.isLocked() || this.isFrozen()) throw problem('Golem is locked.', 'locked'); if (!this.pressed()) throw problem('Golem only does this when you press the button yourself.', 'press'); }
  tab() { const t = this.browser.tabs.find(x => x.id === this.browser.active); if (!t?.view || t.error || !this.browser.sessionRow) throw new Error('Open a page first.'); return t; }
  async run(t, code) {
    let timer; try { const r = await Promise.race([t.view.webContents.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]), new Promise(ok => { timer = setTimeout(ok, WAIT, null); })]); if (!r) throw 0; return r; } catch { throw new Error('This page does not let Golem fill anything in.'); } finally { clearTimeout(timer); } // what went wrong is never passed on, because the script holds the password
  }
  at(t) { return t.view.webContents.getURL(); }
  // For the small window under the key: what fits this page, and what could be filled in.
  async look() {
    const t = this.tab(), url = this.at(t), o = this.own.get(t.account), seen = siteOf(url) ? await this.run(t, LOOK).catch(() => null) : null, account = this.browser.book().list.find(a => a.id === t.account), logins = this.logins.forPage(t.account, url), typed = seen?.field && o.typed[seen.field.name.toLowerCase()] || [];
    const emails = [...new Set([account?.email, ...o.addresses.map(a => a.email), ...this.logins.list().filter(r => r.account === t.account && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.user)).map(r => r.user)].filter(Boolean).map(x => x.toLowerCase()))].slice(0, 5);
    return { host: new URL(url).host, account: account?.name || '', accountId: t.account, pin: this.logins.hasPin(), page: seen, logins, emails, typed, addresses: o.addresses.map((a, n) => ({ n, label: [a.name || [a['given-name'], a['family-name']].filter(Boolean).join(' '), a['address-line1'], a['address-level2'], !a['address-line1'] && a.email].filter(Boolean).join(', ') })) };
  }
  async login(id, { pin, plain = false } = {}) {
    this.press(); await this.logins.mayFill(pin); const t = this.tab(), url = this.at(t); if (!this.logins.forPage(t.account, url).some(r => r.id === id)) throw new Error('This password is for another website or another account.');
    const seen = await this.run(t, LOOK); if (seen.several) throw new Error('This page asks for a new password, so Golem leaves it to you.'); if (!seen.password && !seen.name) throw new Error('Golem sees no field for a name or password here. Open the sign-in first.'); if (seen.plain && !plain) throw problem('This page is not encrypted.', 'plain');
    if (this.at(t) !== url || this.browser.active !== t.id || this.isLocked() || this.isFrozen()) throw new Error('The page changed. Try again.'); t.filled = true; // from here on no agent gets a picture of this page
    const r = await this.logins.use(id, t.account, url, async v => { const x = await this.run(t, fill(v)); return x.user || x.password ? x : null; }); if (!r) throw new Error('The page changed, so nothing was filled in.'); this.browser.getWindow()?.webContents && t.view.webContents.focus(); return { user: r.user, password: r.password };
  }
  async details(n) { this.press(); const t = this.tab(), url = this.at(t), a = this.own.get(t.account).addresses[n]; if (!a) throw new Error('That address is not in the list any more.'); const name = a.name || [a['given-name'], a['family-name']].filter(Boolean).join(' '), [first, ...rest] = name.split(' '); if (!url.startsWith('https://')) throw problem('This page is not encrypted.', 'plain'); const r = await this.run(t, details({ site: siteOf(url), values: { ...a, name, 'given-name': a['given-name'] || first || '', 'family-name': a['family-name'] || rest.join(' ') } })); if (r.moved) throw new Error('The page changed. Try again.'); if (!r.done) throw new Error('Golem sees no empty field for your address here.'); t.view.webContents.focus(); return r; }
  // One email address or one thing typed before, at the place where the owner's cursor is.
  async put(text) { this.press(); const t = this.tab(), seen = await this.run(t, LOOK); if (!seen.typing) throw problem('Click into a field on the page first.', 'field'); const page = t.view.webContents; page.focus(); await page.insertText(text); return { host: new URL(this.at(t)).host }; }
}
module.exports = { Filler };
