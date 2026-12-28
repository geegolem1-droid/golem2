'use strict';
// Home: the galaxy of agents with what they are doing right now, and the voice call that starts at High John.
const { s } = require('../core/schema.cjs'), { Pulse } = require('./pulse.cjs'), { Talk } = require('./talk.cjs');
const SOUND = { kind: 'bytes', optional: false, json: () => ({}), check(v) { if (!(v instanceof ArrayBuffer) && !ArrayBuffer.isView(v)) throw new Error('sound must be bytes'); if (v.byteLength > 64000 || v.byteLength % 2) throw new Error('That is not a piece of sound.'); return v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength); } };
function install({ core, ipc, on, ui, app }) {
  const test = !app?.isPackaged && process.env.GOLEM_TEST_TEXTS ? JSON.parse(process.env.GOLEM_TEST_TEXTS).gemini : '', send = (type, data) => { if (!core.sentry.locked) ui.send(type, data); };
  const pulse = core.pulse = new Pulse({ core }), talk = core.talk = new Talk({ core, send, ...(test ? { base: test } : {}) }); talk.hold = what => { pulse.hold(what); core.screens?.emit(); }; talk.step = () => core.screens?.emit(); pulse.listeners.add(v => send('pulse', v));
  on('pulse:get', s.none(), () => pulse.view());
  on('john:call', s.none(), () => talk.begin()); on('john:sound', s.obj({ data: SOUND }), ({ data }) => talk.sound(data)); on('john:mute', s.none(), () => talk.mute()); on('john:hang', s.none(), () => talk.end(''));
  // High John's hands: the window answers what he asked it to do, tells where things are, and says when the owner takes over with the mouse or a key.
  const { hands } = talk, before = ipc.guard; ipc.guard = (channel, v) => { before?.(channel, v); hands.guard(channel, v); };
  on('john:done', s.obj({ id: s.str({ min: 1, max: 60 }), r: s.str({ max: 60000 }) }), v => { hands.done(v.id, JSON.parse(v.r)); }); on('john:map', s.obj({ text: s.str({ max: 8000 }) }), v => { hands.learn(v.text); }); on('john:mine', s.none(), () => { hands.mine(); });
  // Pause, the lock and Quit end a call like everything else.
  for (const name of ['stopEverything', 'stopForLock']) { const before = core[name]; core[name] = (...a) => { try { talk.end(name === 'stopForLock' ? 'Golem was locked.' : 'Golem was paused.'); } catch (e) { core.audit.add({ action: 'The call with High John could not be ended cleanly', outcome: 'failed', detail: e.message }); } return before(...a); }; }
}
module.exports = { install };
