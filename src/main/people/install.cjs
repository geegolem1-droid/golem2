'use strict';
// The channels for people. Only Golem's window can ask, and there is no tool for agents here on purpose.
const { s, id } = require('../core/schema.cjs');
function install({ core, on, ui }) {
  const { store, mail, google, audit } = core, people = core.people = new (require('./people.cjs').People)({ store, mail, google, audit, now: () => +core.now(), seen: () => [...core.mailDesk?.known || []].map(([k, v]) => [k.split(' ')[0], v.rows]).filter(([a]) => mail.boxes().some(b => b.id === a)) });
  let told = 0; people.listeners.add(() => { if (Date.now() - told > 300) { told = Date.now(); ui.send('people'); } else { clearTimeout(people.soon); people.soon = setTimeout(() => ui.send('people'), 350); people.soon.unref?.(); } }); core.addJob('people', 60, () => people.tick());
  const EMAIL = s.str({ min: 3, max: 254 }), who = s.obj({ id: id() }), begin = p => { p.catch(e => { audit.add({ action: 'People could not be read', outcome: 'failed', detail: e.message }); ui.send('toast', e.message); }); };
  on('people:find', s.obj({ text: s.str({ max: 200 }), account: s.str({ max: 254, optional: true }), skip: s.arr(EMAIL, { max: 100, optional: true }), most: s.num({ int: true, min: 1, max: 12, optional: true }) }), v => people.find(v));
  on('people:meant', s.obj({ email: EMAIL }), v => people.meant(v.email)); on('people:state', s.none(), () => people.state());
  on('people:back', who, v => { begin(people.lookBack(v.id)); return people.state(); }); on('people:stop', who, v => people.stop(v.id)); on('people:sync', who, async v => { await people.sync(v.id); return people.state(); });
  on('people:save', s.obj({ email: EMAIL, name: s.str({ min: 1, max: 80 }) }), v => people.save(v)); on('people:hide', s.obj({ email: EMAIL }), v => people.hide(v.email)); on('people:forget', who, v => people.forget(v.id));
  on('people:file', s.none(), async () => { const f = await ui.pick([{ name: 'Contacts', extensions: ['csv', 'vcf'] }]); if (!f) return null; if (f.data.length > 20e6) throw new Error('That file is too large.'); return people.take(f.data.toString('utf8')); });
}
module.exports = { install };
