'use strict';
// Joins the iPhone's messages to Golem.
const path = require('node:path'), fs = require('node:fs'), { s } = require('../core/schema.cjs'), { Helper } = require('../computer/helper.cjs'), { Messages } = require('./messages.cjs');
const none = s.none(), key = s.obj({ key: s.str({ min: 3, max: 300 }) });
const SAYS = { off: 'Messages from your iPhone need Windows.', idle: 'The part of Golem that talks to your iPhone is not running.', slow: 'Your iPhone did not answer in time.', gone: 'The part of Golem that talks to your iPhone stopped.' };
function command({ packaged, resources, env = process.env }) {
  if (!packaged && env.GOLEM_PHONE_HELPER) return { file: env.GOLEM_NODE || 'node', args: [env.GOLEM_PHONE_HELPER] };
  const file = packaged ? path.join(resources, 'helper', 'GolemPhone.exe') : path.join(__dirname, '../../../helper/phone/bin/GolemPhone.exe'); return process.platform === 'win32' && fs.existsSync(file) ? { file, args: [] } : null;
}
// No action, automation or agent is registered here on purpose: what other people write to the owner is not for an AI, and only the owner answers.
function install({ core, on, ui, app }) {
  const { store, audit, permissions } = core, every = !app?.isPackaged && process.env.GOLEM_PHONE_FAST ? { news: 400, quiet: 400, pause: 200, back: 400, asks: 400, busy: 400, none: 400, alert: 200 } : {};
  const m = core.messages = new Messages({ helper: new Helper(command({ packaged: !!app?.isPackaged, resources: process.resourcesPath }), SAYS), store, audit, notify: n => core.showNotice?.(n), held: () => !!permissions.settings().paused, every });
  // The window only hears that something changed. What it is, it asks for, and a locked Golem does not answer.
  let last = 0, timer = null; m.on('change', () => { if (timer) return; timer = setTimeout(() => { timer = null; last = Date.now(); ui.send('messages', { status: m.status, unread: core.sentry.locked ? 0 : m.unread() }); }, Math.max(0, 150 - (Date.now() - last))); });
  on('messages:get', none, () => m.view()); on('messages:thread', key, v => m.thread(v.key)); on('messages:find', s.obj({ words: s.str({ max: 200 }) }), v => m.find(v.words)); on('messages:log', none, () => m.log());
  on('messages:phones', none, () => m.phones()); on('messages:connect', s.obj({ id: s.str({ min: 1, max: 400 }), name: s.str({ max: 200 }) }), v => m.connect(v)); on('messages:switch', s.obj({ on: s.bool() }), v => m.turnOn(v.on)); on('messages:retry', none, () => { m.poke(); });
  on('messages:set', s.obj({ alerts: s.str({ enum: ['off', 'name', 'text'], optional: true }), markRead: s.bool({ optional: true }) }), v => m.change(v)); on('messages:name', s.obj({ key: s.str({ min: 3, max: 300 }), name: s.str({ max: 80 }) }), v => m.name(v.key, v.name)); on('messages:read', key, v => m.read(v.key));
  on('messages:send', s.obj({ key: s.str({ max: 300, optional: true }), to: s.str({ max: 200, optional: true }), text: s.str({ min: 1, max: 4000 }), again: s.str({ max: 60, optional: true }) }), v => m.send(v)); on('messages:drop', s.obj({ id: s.str({ min: 1, max: 60 }) }), v => m.drop(v.id));
  on('messages:close-phone-link', none, () => m.closeLink()); on('messages:forget', none, () => m.forget());
  store.on('change', name => { if (name === 'permissions') m.poke(); }); app?.on?.('will-quit', () => m.end()); setTimeout(() => m.start(), app ? 4000 : 0).unref?.();
}
module.exports = { install, command, SAYS };
