'use strict';
// Speaks like GolemPhone.exe, with a made-up iPhone behind it, for tests of the page and of what Golem makes of the texts. Everybody in it is invented, and the numbers are the ones kept for films.
// What the pretend phone does can be changed while it runs: it reads the file in GOLEM_FAKE_PHONE, when there is one, before every answer.
const fs = require('node:fs'), readline = require('node:readline'), FILE = process.env.GOLEM_FAKE_PHONE || '';
const p2 = n => String(n).padStart(2, '0'), stamp = t => { const d = new Date(t); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`; };
const out = o => process.stdout.write(JSON.stringify(o) + '\n'); let world = { bluetooth: 'on', phones: [{ id: 'one', name: 'Test iPhone', connected: true, phone: true }], messages: [], notes: [] }, open = false, told = 0, asked = false; const did = [];
const load = () => { if (FILE) try { world = { ...world, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { /* the test is writing it */ } }, note = r => { did.push(r); if (FILE) fs.writeFileSync(FILE + '.did', JSON.stringify(did)); };
const cut = t => { const b = Buffer.from(t.replace(/\n/g, ' ')); return b.length <= 127 ? b.toString() : b.subarray(0, 127).toString('latin1') === '' ? '' : b.subarray(0, 127).toString().replace(/\ufffd+$/, ''); };
const fail = (error, code = 0) => { throw Object.assign(new Error(error), { code }); }, need = () => { if (!open || world.away) { open = false; fail('The iPhone is not connected.'); } };
// The way of the real guide (helper/phone/Guide.cs), as short as world.guide has it. A step that waits for a press waits for guide_next, any other until the test writes its name into world.done.
let press = null, halted = false; const PRESSED = ['forget', 'pin', 'phonelink'];
async function guide() {
  halted = false; if (world.bluetooth === 'none') { out({ event: 'guide', step: 'nobt', more: '' }); out({ event: 'guide', step: 'end', more: '' }); return; }
  for (const step of [...world.phonelink ? ['phonelink'] : [], ...world.guide || []]) { out({ event: 'guide', step, more: step === 'pin' ? '123456' : 'TEST-PC' }); if (PRESSED.includes(step)) await new Promise(r => { press = r; }); else while (!halted && !(world.done || []).includes(step)) { await new Promise(r => setTimeout(r, 60)); load(); } if (halted) { out({ event: 'guide', step: 'end', more: '' }); return; } if (step === 'phonelink') DO.phonelink_close(); }
  out({ event: 'guide', step: 'ready', more: 'one', name: 'Test iPhone' });
}
const DO = {
  hello: () => ({ version: '1.0.0', bluetooth: world.bluetooth }), guide: () => { guide(); return true; }, guide_next: a => { note({ next: a.yes !== false }); press?.(); return true; }, guide_afresh: () => true, guide_stop: () => { halted = true; press?.(); return true; }, log: () => ['12:00:00.0  A pretend iPhone'], phonelink: () => !!world.phonelink, phonelink_close: () => { note({ closed: 1 }); if (FILE) fs.writeFileSync(FILE, JSON.stringify({ ...world, phonelink: false, away: false })); return 1; },
  connect: a => { if (world.refuse) fail('The iPhone said: forbidden', 0x43); if (world.away || world.phonelink) fail('The device is not reachable.'); if (!world.phones.some(p => p.id === a.phone)) fail('This phone is not paired.'); open = true; out({ event: 'news', on: true }); return { folders: ['inbox', 'sent'], asked: true }; },
  disconnect: () => { open = false; return true; }, notes: () => { if (world.nonotes) fail('No notifications.'); asked = true; out({ event: 'notes', on: true }); return true; },
  list: a => { need(); return world.messages.slice().sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(a.skip, a.skip + a.max).map(m => ({ handle: m.handle, at: stamp(m.at), name: m.name || '', address: m.from, to: '', text: cut(m.text), type: 'SMS_GSM', read: !!m.read, sent: false })); },
  read: a => { need(); const m = world.messages.find(x => x.handle === a.handle); if (!m) fail('The iPhone said: not found', 0x44); return { text: m.text, type: 'SMS_GSM', read: !!m.read, from: { name: m.name || '', tel: m.from.includes('@') ? '' : m.from, email: m.from.includes('@') ? m.from : '' }, to: [] }; },
  seen: a => { need(); note({ seen: a.handle }); return true; }, send: a => { need(); if (world.mute) return new Promise(() => {}); if (world.nosend) fail('The iPhone said: forbidden', 0x43); note({ to: a.to, text: a.text }); return { handle: 'S' + did.length }; },
  contacts: a => { if (world.nocontacts) fail('The iPhone said: forbidden', 0x43); if (world.away || world.phonelink) fail('The device is not reachable.'); if (!world.phones.some(p => p.id === a.phone)) fail('This phone is not paired.'); return world.contacts || []; }
};
readline.createInterface({ input: process.stdin }).on('line', async l => { let m; try { m = JSON.parse(l); } catch { return; } load(); try { if (!DO[m.cmd]) fail('Unknown command.'); out({ id: m.id, ok: true, value: await DO[m.cmd](m.args || {}) }); } catch (e) { out({ id: m.id, ok: false, error: e.message, code: e.code || 0, open }); } }).on('close', () => process.exit(0));
setInterval(() => { load(); if (asked) while (told < world.notes.length) { const n = world.notes[told++]; out({ event: 'note', title: n.title, subtitle: n.subtitle || '', text: n.text, at: stamp(n.at), old: !!n.old }); } }, 60).unref();
