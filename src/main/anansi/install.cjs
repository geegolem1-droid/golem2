'use strict';
// Joins Golem to Anansi: finds the Anansi that came with this Golem, its folders on this PC, and the door to it.
const fs = require('node:fs'), path = require('node:path');
const { AnansiBridge } = require('../anansi.cjs'), { AnansiLink } = require('./link.cjs'), { AnansiPlace } = require('./place.cjs');
// The list of Anansi's files is made when Golem is built (npm run anansi) and sits inside Golem's own sealed code.
const listOf = () => { try { return require('./pack.json'); } catch (e) { if (e.code === 'MODULE_NOT_FOUND') return null; throw e; } };
function install({ core, ui, app, shell }) {
  const test = !app.isPackaged && process.env.GOLEM_TEST_ANANSI ? require(process.env.GOLEM_TEST_ANANSI) : null, windows = process.platform === 'win32', at = (...p) => path.join(...p);
  const roaming = test?.roaming || app.getPath('appData'), link = windows || test ? new AnansiLink({ dir: at(roaming, 'Anansi') }) : null; let bridge = null;
  const list = test ? test.list : app.isPackaged ? listOf() : null, pack = test ? test.pack : at(process.resourcesPath || '', 'anansi');
  const place = link && (windows || test) ? new AnansiPlace({ pack, list, link, where: () => path.dirname(bridge.own()), chosen: () => core.store.get('anansi-executable', ''), moved: () => core.store.set('anansi-executable', ''), data: at(roaming, 'Anansi'), copies: at(roaming, 'Anansi copies'), temp: at(core.dir, 'anansi'), store: core.store, audit: core.audit, fetcher: core.fetcher,
    tools: test ? test.tools : require('./windows.cjs')({ shell, folders: { programs: at(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), desktop: app.getPath('desktop') } }), ...(test?.options || {}) }) : null;
  // Frozen counts as locked: nothing is sent then. call: who the owner is talking to in Golem, so that Anansi does not answer into it.
  const state = () => { const s = core.sentry.describe(), frozen = !!s.frozen; return { locked: s.locked || frozen, pin: s.set, call: core.talk?.on ? 'High John' : '', frozen }; };
  bridge = core.anansi = new AnansiBridge({ store: core.store, library: core.library, supermemory: core.supermemory, actions: core.actions, fs, platform: test ? 'win32' : process.platform, home: app.getPath('home'), localAppData: test ? test.local : process.env.LOCALAPPDATA, selectPath: () => ui.chooseAnansi(), launch: exe => test ? test.tools.start(exe) : ui.launchAnansi(exe), link, place, state, notices: core.notices, audit: core.audit, send: ui.send });
  bridge.begin(test?.begin); return bridge;
}
module.exports = { install };
