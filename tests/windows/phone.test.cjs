'use strict';
// Runs on real Windows: the real phone helper with Windows' own Bluetooth. The test machines have none, so this shows that it starts, asks Windows and says so plainly. The talk with a phone is tested in tests/unit/phone-line.test.cjs.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { Helper } = require('../../src/main/computer/helper.cjs');
test('GolemPhone on Windows', { timeout: 60000 }, async () => {
  const h = new Helper({ file: path.join(__dirname, '../../helper/phone/bin/GolemPhone.exe'), args: [] }); const i = await h.start(); console.log(JSON.stringify(i)); assert.equal(i.version, '1.0.0'); assert.ok(['on', 'off', 'none'].includes(i.bluetooth));
  assert.ok(Array.isArray(await h.call('phones'))); await h.call('ready'); await assert.rejects(h.call('connect', { phone: 'Bluetooth#Bluetooth00:00:00:00:00:00-00:00:00:00:00:01' }, 60000)); await assert.rejects(h.call('list', { folder: 'inbox' }), /not connected/); assert.equal(typeof await h.call('phonelink'), 'boolean'); console.log((await h.call('log')).join('\n'));
  const p = h.proc, gone = new Promise(r => p.once('exit', r)); h.stop(); await gone;
});
