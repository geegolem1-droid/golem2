const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { Link, proofOf, lines } = require('../src/link');
const { Golem } = require('../src/golem');
const { plainly, judge } = require('../src/meant');
const { inUse } = require('../src/mics');
const { opensTalk, endsTalk } = require('../src/standby');
const { Attention } = require('../src/call');
const { pickTools, voiceTools } = require('../src/tools');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'anansi-link-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The side of Golem, as short as it can be. key: null keeps the real one.
function golem(dir, { key, onEvent = () => {} } = {}) {
  const at = JSON.parse(fs.readFileSync(path.join(dir, 'link.json'), 'utf8')), s = net.connect(at.at), k = key || at.key, open = new Map(); let n = 0;
  const ready = new Promise((ok, no) => {
    s.on('error', no); s.on('close', () => no(new Error('closed')));
    let mine, theirs;
    lines(s, (m) => {
      if (m.nonce) { theirs = m.nonce; mine = randomBytes(24).toString('hex'); s.write(JSON.stringify({ nonce: mine, proof: proofOf(k, 'golem', theirs, mine) }) + '\n'); } else if (m.proof) { assert.equal(m.proof, proofOf(k, 'anansi', theirs, mine)); ok(m); } else if (m.event) onEvent(m); else open.get(m.id)?.(m);
    }, () => s.destroy());
  });
  return { ready, s, ask: (what, values) => new Promise((ok) => { open.set(++n, ok); s.write(JSON.stringify({ id: n, do: what, with: values }) + '\n'); }) };
}
test('only somebody with the key gets in, and only to what is on the list', async () => {
  const dir = temp(), came = [], link = new Link({ dir, version: '3.0.0', does: { state: () => ({ mode: 'asleep' }), bad: () => { throw new Error('no\nsecret'); } }, onGolem: (on) => came.push(on) });
  await link.start();
  const file = JSON.parse(fs.readFileSync(path.join(dir, 'link.json'), 'utf8'));
  assert.equal(file.version, '3.0.0'); if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'link.json')).mode & 0o77, 0);
  await assert.rejects(golem(dir, { key: 'f'.repeat(64) }).ready, /closed/); assert.deepEqual(came, []);
  const events = [], a = golem(dir, { onEvent: (m) => events.push(m) }); assert.equal((await a.ready).version, '3.0.0'); assert.deepEqual(came, [true]);
  assert.deepEqual(await a.ask('state'), { id: 1, ok: true, result: { mode: 'asleep' } });
  for (const what of ['click', 'approve', 'constructor', '__proto__', 'toString']) assert.match((await a.ask(what)).error, /does not do that/);
  assert.equal((await a.ask('bad')).error, 'no');
  link.tell('state', { mode: 'working' }); await wait(40); assert.deepEqual(events, [{ event: 'state', data: { mode: 'working' } }]);
  a.s.on('error', () => {}); a.s.destroy(); await wait(40); assert.deepEqual(came, [true, false]);
  link.stop(); assert.ok(!fs.existsSync(path.join(dir, 'link.json')));
});
test('nonsense, a flood and somebody who says nothing are thrown out', async () => {
  const dir = temp(), link = new Link({ dir, version: '3.0.0', does: {} }); await link.start(); const { at } = JSON.parse(fs.readFileSync(path.join(dir, 'link.json'), 'utf8'));
  for (const send of ['GET / HTTP/1.1\r\n\r\n', '{"do":"state"}\n', 'x'.repeat(700000), '[]\n']) { const s = net.connect(at); s.on('error', () => {}); s.resume(); s.write(send); await new Promise((ok) => s.on('close', ok)); }
  const quiet = net.connect(at), t = Date.now(); quiet.on('error', () => {}); quiet.resume(); await new Promise((ok) => quiet.on('close', ok)); assert.ok(Date.now() - t > 3000 && Date.now() - t < 6000);
  link.stop();
});
test('notes about projects are only used while Golem is open and unlocked', () => {
  const g = new Golem(path.join(temp(), 'golem.json')); g.setGuide('- Browser: web pages in tabs inside the Golem window.\n- School: Planner, Grades and Classroom.\n  Input schema: {"x":1}');
  g.add({ id: 'p1', title: 'Faceoff timer', text: 'A small app that beeps. password: Tiger2027x' }); assert.ok(!g.data.notes[0].text.includes('Tiger'));
  assert.equal(g.closed, true, 'nothing heard from Golem yet'); assert.ok(!g.summary().includes('Faceoff')); assert.match(g.look('faceoff timer app'), /locked or closed/); assert.ok(!g.look('faceoff timer app').includes('beeps')); assert.match(g.look('where are my grades'), /School: Planner/);
  g.came(true); assert.equal(g.closed, true); g.state({ locked: false, pin: true, call: 'High John' }); assert.equal(g.closed, false); assert.match(g.look('faceoff timer app'), /beeps/); assert.match(g.summary(), /Faceoff timer/); assert.equal(g.call, 'High John');
  g.state({ locked: true, pin: true }); assert.equal(g.closed, true); g.came(false); assert.equal(g.closed, true); g.came(true); g.state({ locked: false, pin: false }); g.came(false); assert.equal(g.closed, false, 'without a PIN there is nothing to lock');
  assert.throws(() => g.add({ id: 'x', title: '', text: 'y' })); for (let i = 0; i < 40; i++) g.add({ id: `n${i}`, title: `T${i}`, text: 'x' }); assert.equal(g.data.notes.length, 30);
});
test('what is clear without AI: the name, a call and another app on the microphone', () => {
  assert.equal(plainly({ named: true, call: 'High John' }).yes, true); assert.match(plainly({ call: 'High John' }).why, /High John/); assert.equal(plainly({ others: ['Discord'] }).yes, false); assert.equal(plainly({ others: [] }), null);
});
test('the judge gets the sound, the picture and what was said, and an unsure yes is a no', async () => {
  let asked, reply = { words: 'open my grades', to_athena: true, sure: 0.9 };
  const http = require('node:http').createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { asked = { url: q.url, ...JSON.parse(b) }; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(reply) }] } }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 20 } })); }); });
  await new Promise((ok) => http.listen(0, '127.0.0.1', ok));
  const { client } = require('../src/engines/client'), ai = client({ apiKey: 'x', baseUrl: `http://127.0.0.1:${http.address().port}` }), ask = () => judge({ ai, model: 'gemini-3.5-flash-lite', pcm: Buffer.alloc(32 * 20000), picture: 'QUJD', said: ['Athena: Which class?'], window: 'Canvas' });
  const r = await ask(); assert.equal(r.yes, true); assert.equal(r.words, 'open my grades'); assert.equal(r.usage.input, 900);
  const parts = asked.contents[0].parts; assert.equal(parts[0].inlineData.data, 'QUJD'); assert.equal(Buffer.from(parts[1].inlineData.data, 'base64').length, 44 + 32 * 14000, 'only the end of a long one'); assert.match(parts[2].text, /Which class\?[\s\S]*Canvas/); assert.match(asked.url, /flash-lite/);
  reply = { words: 'hm', to_athena: true, sure: 0.3 }; assert.equal((await ask()).yes, false); reply = { oops: 1 }; await assert.rejects(ask()); http.closeAllConnections(); http.close();
});
test('which apps use the microphone, from what Windows writes', () => {
  const k = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone', out = `\r\n${k}\\Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe\r\n    LastUsedTimeStop    REG_QWORD    0x1db2f0a7c3f1b2a\r\n\r\n${k}\\NonPackaged\\C:#Users#x#AppData#Local#Discord#app-1.0#Discord.exe\r\n    LastUsedTimeStop    REG_QWORD    0x0\r\n\r\n${k}\\5319275A.WhatsAppDesktop_cv1g1gvanyjgm\r\n    LastUsedTimeStop    REG_QWORD    0x0\r\n`;
  assert.deepEqual(inUse(out), [{ exe: 'Discord.exe' }, { store: '5319275A.WhatsAppDesktop' }]); assert.deepEqual(inUse(''), []);
});
test('a conversation opens, stays without the name, and ends', () => {
  let t = 0, talking = false; const seen = [], a = new Attention({ now: () => t, talking: () => talking, onChange: (on, why) => seen.push([on, why]) });
  a.call('name'); a.call('name', { stay: true }); assert.equal(seen.length, 2, 'it tells that it stays now'); assert.equal(a.staying, true); a.answer(); t = 100000; a.tick(); assert.equal(a.on, true); talking = true; t = 179000; a.tick(); t = 181000; a.tick(); assert.equal(a.on, false, 'other talk does not keep it open'); assert.equal(a.staying, false);
  a.call('button', { stay: true }); t += 170000; a.touch(); t += 170000; a.tick(); assert.equal(a.on, true); a.sleep('escape'); a.call('name'); assert.equal(a.staying, false); a.answer(); t += 9000; talking = false; a.tick(); assert.equal(a.on, false);
  for (const s of ["Let's talk", 'Athena, let’s have a conversation', 'stay with me']) assert.ok(opensTalk(s), s); for (const s of ['the talk is at five', 'open the conversation with Sam']) assert.ok(!opensTalk(s), s);
  for (const s of ["That's all, thanks", "Okay, that's it for now.", 'Goodbye, Athena', "we're done", 'End the conversation']) assert.ok(endsTalk(s), s); for (const s of ["That's all the homework I have, open it", 'say goodbye to Sam', 'what is that']) assert.ok(!endsTalk(s), s);
});
test('the tool for Golem is there only when Golem said something', () => {
  const names = (o) => pickTools('x', o).map((t) => t.name); assert.ok(!names({}).includes('golem_info')); assert.ok(names({ golem: true }).includes('golem_info')); assert.ok(voiceTools('x', { golem: true }).some((t) => t.name === 'golem_info'));
  const more = (o) => pickTools('x', { groups: [], ...o }).find((t) => t.name === 'more_tools').parameters.properties.group.enum; assert.ok(!more({}).includes('golem')); assert.ok(more({ golem: true }).includes('golem'));
});
