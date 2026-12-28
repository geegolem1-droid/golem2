'use strict';
// The channels for passwords, for what comes from Chrome, and for bookmarks. All of them are only for the owner's own hands in Golem's window.
const { s, id } = require('../core/schema.cjs'), chrome = require('./chrome.cjs');
function install({ core, on, ui }) {
  const { store, audit, sentry } = core, browser = ui.browser || {}, own = core.own = browser.own = new (require('./own.cjs').Own)({ store });
  const busy = () => core.computer?.s && core.computer.s.state !== 'ended' ? 'Computer control is on, so Golem keeps your passwords closed. End that session first.' : '';
  const logins = core.logins = browser.logins = new (require('./logins.cjs').Logins)({ store, protector: core.vault.protector, audit, sentry, copier: ui.secretClip, busy, now: () => Date.now() }), filler = new (require('./filler.cjs').Filler)({ browser, logins, own, isLocked: () => sentry.locked, isFrozen: () => sentry.frozen, pressed: ui.pressed });
  own.listeners.add(() => browser.emit()); browser.gone_ = account => { logins.dropAccount(account); own.drop(account); }; const stop = core.stopForLock; core.stopForLock = () => { logins.locked(); stop(); };
  const by = (channel, schema, fn) => on(channel, schema, async v => { filler.press(); return fn(v); }), known = a => browser.account(a).id, PIN = s.str({ max: 24, optional: true }), WORD = s.str({ max: 1000, trim: false, optional: true }), NAME = s.str({ max: 200, optional: true });
  const state = () => ({ ...logins.state(), accounts: browser.book().list.map(({ id: i, name, email }) => ({ id: i, name, email })), chrome: !!chrome.root() });
  on('logins:state', s.none(), state); on('logins:list', s.none(), () => logins.list()); on('logins:look', s.none(), () => filler.look());
  on('logins:fill', s.obj({ id: id(), pin: PIN, plain: s.bool({ optional: true }) }), ({ id: i, ...v }) => filler.login(i, v)); on('logins:details', s.obj({ n: s.num({ int: true, min: 0, max: 50 }) }), v => filler.details(v.n)); on('logins:put', s.obj({ text: s.str({ min: 1, max: 300 }) }), v => filler.put(v.text));
  // While a password shows, Windows keeps Golem's window out of every screenshot and recording, also those of Anansi and of computer control.
  let veil = null; const bare = () => { clearTimeout(veil); veil = null; ui.unseen?.(false); };
  by('logins:show', s.obj({ id: id(), pin: PIN }), async v => { const r = await logins.reveal(v.id, v.pin); ui.unseen?.(true); clearTimeout(veil); veil = setTimeout(bare, r.ms + 2000); veil.unref?.(); return r; }); on('logins:hidden', s.none(), bare); by('logins:copy', s.obj({ id: id(), pin: PIN }), v => logins.copy(v.id, v.pin));
  by('logins:save', s.obj({ id: id({ optional: true }), account: id(), site: s.str({ min: 3, max: 2500 }), user: NAME, password: WORD }), v => { known(v.account); return logins.save(v); }); by('logins:remove', s.obj({ ids: s.arr(id(), { min: 1, max: 5000 }) }), v => logins.remove(v.ids)); by('logins:every', s.obj({ on: s.bool(), pin: PIN }), async v => { if (!v.on) await logins.prove(v.pin); logins.setEvery(v.on); return state(); });
  by('logins:file', s.obj({ account: id() }), async v => { known(v.account); logins.needPin(); const [file] = await ui.pickPaths({ filters: [{ name: 'Passwords from Chrome', extensions: ['csv'] }] }); return file ? logins.read(file, v.account) : null; });
  by('logins:bring', s.obj({ token: id(), picks: s.arr(s.num({ int: true, min: 0, max: 5000 }), { max: 5000 }) }), v => { const r = logins.bring(v.token, v.picks); browser.emit(); return r; }); on('logins:drop', s.obj({ token: id() }), v => logins.drop(v.token)); by('logins:file-delete', s.none(), () => { logins.deleteFile(); return state(); }); by('logins:file-keep', s.none(), () => { logins.forgetFile(); return state(); });

  // ---- a Chrome profile ----
  let seen = null; const tell = p => { const { bookmarks: b, typed, ...rest } = p.parts; return { ...p, parts: { ...rest, bookmarks: b.count, folders: b.bar.slice(0, 12).map(x => x.name), typedNames: Object.keys(typed).length } }; };
  on('chrome:profiles', s.none(), () => ({ here: !!chrome.root(), list: chrome.profiles() }));
  by('chrome:look', s.obj({ dir: s.str({ pattern: /^(Default|Profile \d{1,3})$/, max: 20 }) }), v => { seen = { at: Date.now(), ...chrome.look(v.dir) }; const { at, ...p } = seen; void at; return tell(p); });
  by('chrome:bring', s.obj({ dir: s.str({ max: 20 }), account: id({ optional: true }), want: s.arr(s.str({ enum: ['bookmarks', 'search', 'home', 'start', 'langs', 'zoom', 'font', 'addresses', 'typed'] }), { max: 9 }) }), async v => {
    if (!seen || seen.dir !== v.dir || Date.now() - seen.at > 30 * 60e3) throw new Error('Look at this profile once more.'); let account = v.account && known(v.account); if (!account) account = (await browser.addAccount(seen.email || seen.name)).current; own.bring(account, seen.parts, v.want); browser.settle?.(account); audit.add({ actor: 'owner', action: 'Settings were brought over from Chrome', detail: v.want.join(', ') }); seen = null; return { account };
  });

  // ---- bookmarks and what an account likes ----
  const HERE = s.obj({ account: id() }), short = ({ bar, other, showBar, search, home, start, langs, zoom, font, addresses, typed }) => ({ bar, other, showBar, search, home, start, langs, zooms: Object.keys(zoom).length, font, addresses: addresses.map(a => [a.name || [a['given-name'], a['family-name']].filter(Boolean).join(' '), a['address-line1'], a['address-level2'], a.email].filter(Boolean).join(', ')), typed: Object.values(typed).reduce((n, l) => n + l.length, 0) });
  on('browser:own', HERE, v => short(own.get(known(v.account)))); on('browser:star', s.obj({ on: s.bool() }), v => { const t = browser.tab(); if (v.on) own.star(t.account, { name: t.title, url: t.url }); else own.unstar(t.account, { url: t.url }); return browser.state(); });
  on('browser:mark-remove', s.obj({ account: id(), id: id() }), v => own.unstar(known(v.account), { id: v.id })); on('browser:mark-rename', s.obj({ account: id(), id: id(), name: s.str({ min: 1, max: 200 }) }), v => own.rename(known(v.account), v));
  on('browser:own-set', s.obj({ account: id(), showBar: s.bool({ optional: true }), home: s.str({ max: 2500, optional: true }), noSearch: s.bool({ optional: true }), noAddress: s.num({ int: true, min: 0, max: 50, optional: true }), noTyped: s.bool({ optional: true }), noStart: s.bool({ optional: true }) }), ({ account, ...v }) => { own.settings(known(account), v); browser.settle?.(account); return short(own.get(account)); });
}
module.exports = { install };
