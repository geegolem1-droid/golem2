'use strict';
// Connects Copilot to Golem: the page in Systems, and which agents use it.
const path = require('node:path'), { s, id } = require('../core/schema.cjs'), { Copilot } = require('./copilot.cjs'), { Pack } = require('./pack.cjs');
// Another Copilot for the tests, only in a source checkout.
const given = app => { const t = process.env.GOLEM_COPILOT; return t && !app?.isPackaged ? require(t) : null; };
function install({ core, on, ui, app }) {
  const dir = path.join(core.dir, 'copilot'), test = given(app), pack = test?.pack || new Pack({ dir, fetcher: core.fetcher });
  const copilot = core.copilot = core.ai.copilot = new Copilot({ dir, store: core.store, audit: core.audit, offline: () => core.ai.settings().privateMode, open: test?.open || (url => ui.outside(url)), pack, ...(test ? { sdk: () => test } : {}) });
  const uses = x => x?.provider === 'copilot', agents = () => core.team.list().filter(a => a.runs !== 'scripts' && core.team.codes({ who: a.id })).sort((a, b) => (b.id === 'codebot') - (a.id === 'codebot')).map(a => { const ai = core.lockers.get(a.id).ai; return { id: a.id, name: a.name, icon: a.icon, role: a.role, on: uses(ai), other: ai && !uses(ai) ? core.boost.label(ai) : '' }; });
  const view = () => ({ ...copilot.view(), agents: agents(), projects: core.team.projects().filter(p => uses(p.ai)).map(p => ({ id: p.id, title: p.title })) });
  let timer = null; const tell = () => { timer ||= setTimeout(() => { timer = null; if (!core.sentry.locked) ui.send('copilot', view()); }, 100); }; copilot.listeners.add(tell); core.lockers.listeners.add(tell);
  on('copilot:get', s.none(), view); on('copilot:connect', s.none(), async () => { await copilot.connect(); return view(); }); on('copilot:check', s.none(), async () => { await copilot.check(); return view(); });
  on('copilot:cancel', s.none(), () => copilot.cancel()); on('copilot:reopen', s.none(), () => copilot.reopen());
  // Whoever used it goes back to what they had, so nobody is left with an AI that is gone.
  on('copilot:disconnect', s.none(), async () => { await copilot.disconnect(); for (const a of agents()) if (a.on) core.lockers.change(a.id, { ai: { provider: '' } }); for (const p of core.team.projects()) if (uses(p.ai)) core.team.setAI(p.id, null); return view(); });
  on('copilot:agent', s.obj({ who: s.str({ min: 1, max: 80 }), on: s.bool() }), v => { core.lockers.change(v.who, { ai: { provider: v.on ? 'copilot' : '' } }); return view(); });
  on('copilot:can', s.obj({ who: s.str({ max: 80, optional: true }), project: id({ optional: true }) }), v => core.team.codes(v));
}
module.exports = { install };
