'use strict';
// The viewer: files from emails and from Google Drive open inside Golem. Channels for the window.
const { s, id } = require('../core/schema.cjs'), { Shelf } = require('./shelf.cjs'), { Drive, parse } = require('./drive.cjs'), { link: webLink, callName } = require('../integrations/event-text.cjs');
function install({ core, on, ui }) {
  const shelf = core.shelf = new Shelf(), drive = core.drive = new Drive({ google: core.google, shelf }), LINK = s.str({ min: 8, max: 4000 }), TOKEN = s.str({ min: 10, max: 60, pattern: /^[\w-]+$/ });
  on('view:file', s.obj({ account: id(), message: s.str({ min: 1, max: 1000 }), file: s.str({ min: 1, max: 400 }) }), async v => { const f = await core.mail.file(v); return shelf.put({ name: f.name, type: f.type, data: f.data }); });
  on('view:drive', s.obj({ url: LINK, account: id({ optional: true }) }), v => drive.open(v.url, v.account));
  on('view:close', s.obj({ token: { ...TOKEN, optional: true } }), v => shelf.close(v.token));
  on('view:save', s.obj({ token: TOKEN }), async ({ token }) => { const f = shelf.get(token); if (f.data) return ui.save(f.name, f.data); return ui.saveParts(f.name, f.size, f.piece); });
  // A link in an email. A file in Drive opens in the viewer, a call in the PC's own browser, and anything else in Golem's browser.
  on('mail:go', s.obj({ url: LINK, outside: s.bool({ optional: true }), here: s.bool({ optional: true }) }), v => { const url = webLink(v.url); if (!url) throw new Error('Golem only opens http and https links.'); if (!v.outside && !v.here && parse(url)) return { drive: true }; if (v.outside || (!v.here && callName(url))) { ui.outside(url); return { outside: true }; } ui.page(url); return { outside: false }; });
}
module.exports = { install };
