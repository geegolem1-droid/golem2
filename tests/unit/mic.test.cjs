'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { micFacts, BASE } = require('../../src/main/voice/mic.cjs'), { Voice } = require('../../src/main/voice/voice.cjs');
// reason() is plain code without a window, so it is taken out of the page's file and tried here.
const page = fs.readFileSync(path.join(__dirname, '../../src/renderer/shell/js/mic.js'), 'utf8'), reason = new Function(page.slice(page.indexOf('const SWITCH'), page.indexOf('export async function explain')).replace('export ', '') + ';return reason;')();
const err = (name, message = '') => ({ name, message });
test('the reason: only what is known, and the switch that Windows really has off', () => {
  assert.match(reason(err('NotReadableError', 'Could not start audio source')).text, /does not say why/);
  assert.match(reason(err('NotReadableError', 'Device in use')).text, /Another program is using/);
  assert.match(reason(err('NotFoundError')).text, /finds no microphone/);
  assert.match(reason(err('NotAllowedError', 'Permission denied')).text, /Golem's own permission check/);
  assert.equal(reason(err('NotAllowedError', 'Permission denied by system')).page, 'privacy-microphone');
  assert.match(reason(err('NotReadableError'), { desktop: 'deny' }).text, /"Let desktop apps access your microphone" is off/);
  assert.match(reason(err('NotReadableError'), { golem: 'deny', desktop: 'allow' }).text, /the switch for Golem is off/);
  // GolemControl's switch only matters when GolemControl was the one that tried.
  assert.doesNotMatch(reason(err('NotReadableError'), { control: 'deny' }).text, /GolemControl/); assert.match(reason({ ...err('Error'), helper: true }, { control: 'deny' }).text, /GolemControl is off/);
  assert.match(reason(err('NotAllowedError', 'Permission denied'), {}, { frozen: true }).text, /frozen/); assert.match(reason(err('NotAllowedError'), { desktop: 'deny' }, { locked: true }).text, /locked/);
});
test('Windows\' switches are read by Golem\'s own path, and nothing is asked on other systems', async () => {
  const asked = [], look = async k => { asked.push(k); return k.endsWith('Golem.exe') ? 'deny' : 'allow'; };
  const f = await micFacts({ windows: true, exe: 'C:\\Apps\\Golem\\Golem.exe', control: 'C:\\Apps\\Golem\\GolemControl.exe', look, status: () => 'granted' });
  assert.deepEqual(f, { windows: 'granted', pc: 'allow', apps: 'allow', desktop: 'allow', golem: 'deny', control: 'allow' }); assert.ok(asked.includes(`HKCU\\${BASE}\\NonPackaged\\C:#Apps#Golem#Golem.exe`)); assert.equal(asked.length, 5);
  assert.deepEqual(await micFacts({ windows: false, look: () => assert.fail('not asked') }), {});
});
test('Windows\' speech: its microphone error keeps its words, and a recording is worked out on this PC', async () => {
  const calls = [], helper = { available: true, on() {}, rest() {}, use: fn => fn({ speech: true }), call: async (cmd, a) => { calls.push([cmd, a]); if (cmd === 'listen') throw new Error('MIC InvalidOperationException: No device (0x80131509)'); return ' plan my day '; } };
  const v = new Voice({ helper, ai: { describe: () => ({ providers: [] }), hears: () => false, from: () => assert.fail('no AI is asked') }, prefs: { get: () => ({ voiceEngine: 'auto' }) }, send() {} });
  await assert.rejects(v.start('talk'), e => e.code === 'mic' && e.message === 'InvalidOperationException: No device (0x80131509)'); assert.equal(v.mode, '');
  assert.equal(await v.transcribe(Buffer.alloc(5000)), 'plan my day'); assert.equal(calls.at(-1)[0], 'hear'); assert.equal(await v.transcribe(Buffer.alloc(100)), '');
});
