'use strict';
// Joins the iPhone's messages to Golem.
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { s } = require('../core/schema.cjs'), { Helper } = require('../computer/helper.cjs'), { Messages } = require('./messages.cjs');
const none = s.none(), key = s.obj({ key: s.str({ min: 3, max: 300 }) }), KEEP = ['view', '1h', '24h', '7d', '30d', 'forever'];
const SAYS = { off: 'Messages from your iPhone need Windows.', idle: 'The part of Golem that talks to your iPhone is not running.', slow: 'Your iPhone did not answer in time.', gone: 'The part of Golem that talks to your iPhone stopped.' };
function command({ packaged, resources, env = process.env }) {
  if (!packaged && env.GOLEM_PHONE_HELPER) return { file: env.GOLEM_NODE || 'node', args: [env.GOLEM_PHONE_HELPER] };
  const file = packaged ? path.join(resources, 'helper', 'GolemPhone.exe') : path.join(__dirname, '../../../helper/phone/bin/GolemPhone.exe'); return process.platform === 'win32' && fs.existsSync(file) ? { file, args: [] } : null;
}
function windowsContacts() {
  const dir = path.join(os.homedir(), 'Contacts'); if (!fs.existsSync(dir)) return [];
  try { return fs.readdirSync(dir).filter(f => /\.(?:vcf|csv|contact)$/i.test(f)).slice(0, 2000).map(f => { const p = path.join(dir, f); return fs.statSync(p).size <= 8e6 ? fs.readFileSync(p, 'utf8') : ''; }).filter(Boolean); } catch { return []; }
}
// No action, automation or agent is registered here on purpose: what other people write to the owner is not for an AI, and only the owner answers.
function install({ core, on, ui, app }) {
  const { store, audit, permissions } = core, every = !app?.isPackaged && process.env.GOLEM_PHONE_FAST ? { news: 400, quiet: 400, pause: 200, back: 400, asks: 400, busy: 400, none: 400, notes: 400, alert: 200 } : {};
  const m = core.messages = new Messages({ helper: new Helper(command({ packaged: !!app?.isPackaged, resources: process.resourcesPath }), SAYS), store, audit, notify: n => core.showNotice?.(n), held: () => !!permissions.settings().paused, localContacts: windowsContacts, every });
  // The window only hears that something changed. What it is, it asks for, and a locked Golem does not answer.
  let last = 0, timer = null; m.on('change', () => { if (timer) return; timer = setTimeout(() => { timer = null; last = Date.now(); ui.send('messages', { status: m.status, unread: core.sentry.locked ? 0 : m.unread() }); }, Math.max(0, 150 - (Date.now() - last))); });
  on('messages:get', none, () => m.view()); on('messages:thread', key, v => m.thread(v.key)); on('messages:find', s.obj({ words: s.str({ max: 200 }) }), v => m.find(v.words)); on('messages:log', none, () => m.log());
  on('messages:pair', s.obj({ do: s.str({ enum: ['start', 'next', 'no', 'afresh', 'stop'] }) }), v => m.pair(v.do)); on('messages:switch', s.obj({ on: s.bool() }), v => m.turnOn(v.on)); on('messages:retry', none, () => { m.poke(); });
  on('messages:set', s.obj({ alerts: s.str({ enum: ['off', 'name', 'text'], optional: true }), markRead: s.bool({ optional: true }), keepDefault: s.str({ enum: KEEP, optional: true }), syncContacts: s.bool({ optional: true }) }), v => m.change(v)); on('messages:name', s.obj({ key: s.str({ min: 3, max: 300 }), name: s.str({ max: 80 }) }), v => m.name(v.key, v.name)); on('messages:read', key, v => m.read(v.key));
  on('messages:keep', s.obj({ key: s.str({ min: 3, max: 300 }), keep: s.str({ enum: ['default', ...KEEP] }) }), v => m.setKeep(v.key, v.keep));
  on('messages:keep-msg', s.obj({ id: s.str({ min: 1, max: 60 }), kept: s.bool({ optional: true }) }), v => m.keepMessage(v.id, v.kept));
  on('messages:leave', key, v => m.leave(v.key));
  on('messages:contacts-sync', s.obj({ source: s.str({ enum: ['all', 'iphone', 'pc', 'clear'], optional: true }) }), v => m.syncContacts(v));
  on('messages:contacts-file', none, async () => { const f = await ui.pick([{ name: 'Contacts', extensions: ['vcf', 'csv'] }]); if (!f) return null; if (f.data.length > 20e6) throw new Error('That file is too large.'); return m.importContacts(f.data.toString('utf8')); });
  on('messages:send', s.obj({ key: s.str({ max: 300, optional: true }), to: s.str({ max: 200, optional: true }), text: s.str({ min: 1, max: 4000 }), again: s.str({ max: 60, optional: true }) }), v => m.send(v)); on('messages:drop', s.obj({ id: s.str({ min: 1, max: 60 }) }), v => m.drop(v.id));
  on('messages:close-phone-link', none, () => m.closeLink()); on('messages:forget', none, () => m.forget());
  store.on('change', name => { if (name === 'permissions') m.poke(); }); app?.on?.('will-quit', () => { m.leave('*'); m.end(); }); setTimeout(() => m.start(), app ? 4000 : 0).unref?.();
}
module.exports = { install, command, SAYS };
