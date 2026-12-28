'use strict';
const { s } = require('../core/schema.cjs'), { Usage } = require('./usage.cjs'), { anansiFile, crewFile } = require('./counts.cjs'), { Crew, guesses } = require('./crew.cjs'), { MenuUse, ITEMS } = require('./menu-use.cjs');
function install({ core, on, app, ui }) {
  // Automated tests bring their own folders.
  const test = !app?.isPackaged && process.env.GOLEM_TEST_APPS ? JSON.parse(process.env.GOLEM_TEST_APPS) : null, at = name => { try { return app?.getPath?.(name) || ''; } catch { return ''; } }, data = test ? test.data : process.platform === 'win32' ? at('appData') : '';
  const crewApp = new Crew({ store: core.store, audit: core.audit, guesses: test ? test.guesses : process.platform === 'win32' ? guesses({ downloads: at('downloads'), desktop: at('desktop'), documents: at('documents'), home: at('home') }) : [] });
  const usage = core.usage = new Usage({ store: core.store, vault: core.vault, audit: core.audit, fetcher: core.fetcher, now: core.now, ai: core.ai, anansi: () => anansiFile(data), crewFile: crewFile(data), crewApp });
  core.ai.used = (provider, u) => { usage.count(provider, u); if (u.from === 'Voice') core.calls?.spent(u); }; core.search.used = (provider, u) => usage.count(provider, u); core.supermemory.used = u => usage.count('supermemory', u);
  on('usage:get', s.none(), () => usage.view()); on('usage:refresh', s.obj({ force: s.bool({ optional: true }) }), ({ force }) => usage.refresh(!!force));
  // Crew's count goes in and out only by the owner's own press. choose: they point at the folder themselves.
  on('usage:crew', s.obj({ do: s.str({ enum: ['add', 'choose', 'remove'] }) }), async v => { if (v.do === 'remove') crewApp.remove(); else { const dir = v.do === 'choose' ? (test?.pick ? [test.pick] : await ui.pickPaths({ folder: true }))[0] : ''; if (v.do === 'choose' && !dir) return null; crewApp.add(dir); } return usage.view(); });
  on('usage:key', s.obj({ service: s.str({ enum: ['crew', 'tavily', 'steel'] }), key: s.str({ max: 400 }) }), v => usage.setKey(v.service, v.key));
  const menu = new MenuUse({ store: core.store, now: core.now }); on('menu-use:add', s.obj({ items: ITEMS }), v => { menu.add(v.items); return true; }); on('menu-use:get', s.none(), () => menu.get());
}
module.exports = { install };
