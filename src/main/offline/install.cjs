'use strict';
const { s } = require('../core/schema.cjs'), { Offline } = require('./offline.cjs');
function install({ core, on, ui, app }) {
  const test = !app?.isPackaged && process.env.GOLEM_TEST_OFFLINE ? JSON.parse(process.env.GOLEM_TEST_OFFLINE) : null; let net = null; try { net = app ? require('electron').net : null; } catch { /* unit tests run without a window */ }
  const off = core.offline = new Offline({ store: core.store, ai: core.ai, audit: core.audit, online: () => test?.online ?? (net ? net.isOnline() : true), ...(core.fetcher && !app ? { fetcher: core.fetcher } : {}), ...(test ? { memory: () => ({ total: test.total, free: test.free }) } : {}) }), model = () => s.str({ min: 1, max: 120, pattern: /^[\w.:/-]+$/ });
  off.listeners.add(v => { if (!core.sentry.locked) ui.send('offline', v); }); core.chats.online = () => off.online();
  // A live call and a sample voice run on the internet, so they end here. Texts are told by their own check.
  off.turned = v => { if (v) core.talk?.end('Offline mode is on.'); if (!core.sentry.locked) ui.send('ai', core.ai.describe()); if (!v && core.supermemory?.on) core.supermemory.sync().catch(() => {}); };
  on('offline:get', s.none(), () => off.look()); on('offline:turn', s.obj({ on: s.bool() }), v => off.turn(v.on)); on('offline:start', s.none(), async () => { await off.start(); return off.describe(); });
  on('offline:load', s.obj({ model: model() }), v => off.get(v.model)); on('offline:cancel', s.none(), () => off.cancel()); on('offline:remove', s.obj({ model: model() }), v => off.remove(v.model));
  on('offline:choose', s.obj({ fast: s.str({ max: 120, optional: true }), deep: s.str({ max: 120, optional: true }) }), v => off.choose(v));
  if (core.ai.offline) off.look().catch(() => {}); app?.on?.('will-quit', () => off.end());
}
module.exports = { install };
