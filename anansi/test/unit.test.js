const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { EdgePush, BigView, HOLD_MS, LEAVE_MS } = require('../src/edge');
const { Attention, Recent, FIRST_MS, REPLY_MS, LONGEST_MS } = require('../src/call');
const { Standby, wasCalled, nameIn, withoutName, asksForStandby, asksToStop } = require('../src/standby');
const { Triggers, CALM_MS, FLOOD } = require('../src/triggers');
const { drag, grip, freeSpot, travel } = require('../src/drag');
const { OpenMic } = require('../src/open-mic');
const { ScriptLibrary, pageIn } = require('../src/scripts');
const { asksOnlyToMove, Computer } = require('../src/computer');
const tools = require('../src/tools');
const { DEFAULTS } = require('../src/store');
const { findCodes } = require('../ui/qr');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temp = (name) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'anansi-test-')), name);

// ---------- The big view ----------
const tab = { left: 600, right: 728, top: 0, bottom: 22 };
test('only a mouse held against the very top of the screen opens the big view', () => {
  const go = (points) => { const v = new BigView(); let t = 1000; for (const p of points) { t += p.dt ?? 60; if (v.tick({ x: 660, y: 0, pressed: false, busy: false, ...p }, tab, t) === 'open') return true; } return false; };
  const held = (p, n = 20) => Array.from({ length: n }, () => p);
  assert.equal(go(held({})), true);
  assert.equal(go(held({ y: 0.7 })), false, 'one real pixel below on a scaled display');
  assert.equal(go(held({ y: 3 })), false);
  assert.equal(go(held({ x: 500 })), false, 'beside the tab');
  assert.equal(go(held({}, Math.floor(HOLD_MS / 60))), false, 'too short');
  assert.equal(go(held({ pressed: true })), false, 'a window being dragged');
  assert.equal(go([...held({ pressed: true }, 3), ...held({})]), false, 'still there after a drag');
  assert.equal(go(held({ busy: true })), false, 'Athena has the pointer');
  assert.equal(go(Array.from({ length: 30 }, (_, i) => ({ x: 604 + i * 4 }))), false, 'sliding along the edge');
  assert.equal(go([...held({}, 4), { y: 9 }, ...held({}, 4)]), false, 'two short touches');
});
test('it stays while the mouse is on it, and closes soon after it leaves', () => {
  const v = new BigView(); let t = 0;
  const tick = (p, dt = 60) => v.tick({ x: 660, y: 0, pressed: false, busy: false, ...p }, v.open ? { left: 430, right: 900, top: 0, bottom: 200 } : tab, t += dt);
  while (!v.open) tick({});
  for (let i = 0; i < 100; i++) assert.equal(tick({ y: 120, x: 500 }), null);
  assert.equal(tick({ y: 400 }), null, 'a slip');
  assert.equal(tick({ y: 120 }), null);
  tick({ y: 400 });
  assert.equal(tick({ y: 400, pressed: true }, LEAVE_MS + 50), null, 'while something is dragged');
  assert.equal(tick({ y: 400, typedAt: t }, LEAVE_MS + 50), null, 'in the middle of a word');
  tick({ y: 400, typedAt: 1 });
  assert.equal(tick({ y: 400, typedAt: 1 }, LEAVE_MS + 5), 'close');
  assert.equal(v.open, false);
});
test('a push counts once until the mouse has left the edge', () => {
  const e = new EdgePush(); let n = 0;
  for (let t = 0; t < 5000; t += 50) if (e.tick({ x: 660, y: 0 }, tab, t + 1)) n++;
  assert.equal(n, 1);
});

// ---------- Being spoken to ----------
test('it listens while it is spoken to, waits for a reply, and then sleeps', () => {
  let now = 0, talking = false, working = false; const log = [];
  const a = new Attention({ talking: () => talking, working: () => working, followUp: () => follow, onChange: (on, why) => log.push([on, why]), now: () => now });
  let follow = true;
  const pass = (ms) => { for (const end = now + ms; now < end;) { now += 100; a.tick(); } };
  pass(60000); assert.equal(a.on, false);
  a.call('name'); talking = true; pass(9000); assert.equal(a.on, true, 'a long sentence');
  talking = false; working = true; pass(90000); assert.equal(a.on, true, 'a long job');
  working = false; a.answer(); pass(REPLY_MS - 300); assert.equal(a.on, true);
  pass(600); assert.equal(a.on, false);
  assert.deepEqual(log, [[true, 'name'], [false, 'quiet']]);
  a.call('name'); pass(FIRST_MS + 300); assert.equal(a.on, false, 'the name and nothing else');
  follow = false; a.call('name'); a.answer(); pass(1200); assert.equal(a.on, false, 'without follow-ups');
  follow = true; a.call('name'); a.answer(); talking = true; pass(LONGEST_MS + 300); assert.equal(a.on, false, 'a video that goes on and on');
});
test('the last seconds are kept, and no more', () => {
  const r = new Recent(1000);
  for (let i = 0; i < 25; i++) r.push(String(i), i / 100);
  assert.deepEqual(r.last(300), ['22', '23', '24']);
  assert.equal(r.last(99999).length, 10);
  assert.equal(r.loudest(200), 0.24);
  r.clear(); assert.deepEqual(r.last(500), []);
});
test('the name is known however it was written down', () => {
  for (const t of ['Athena, open Chrome', 'Hey Athina what is this', 'a Thena open it', 'Atheena', 'Ethena please', 'open my grades, Athena', 'uh theena stop', 'Athenah, hello', 'ATHENA!', 'the thena what time is it', 'Athena, was there any mail', 'Hey Athena was it raining']) assert.equal(wasCalled(t, true), true, t);
  // The name from before 3.1.0 still works.
  for (const t of ['Anansi, open Chrome', 'Hey Ananzee what is this', 'Unnancy open it', 'Onansi', 'Ananci please', 'open my grades, Anansi', 'uh nansi stop', 'Anantsi, hello', 'ANANSI!']) assert.equal(wasCalled(t, true), true, t);
  for (const t of ['Then a car came', 'The theme is war', 'We fly to Athens', 'Tina is my friend', 'Is there anything else', 'It was in the arena', 'Thin air', 'I think a lot', 'Athletic shoes', 'Ethan and Anna', 'Athenian democracy', 'Christina called', 'a thing or two', 'within a week']) assert.equal(wasCalled(t, true), false, t);
  // History class and Percy Jackson are full of her.
  for (const t of ['Athena was the goddess of wisdom', "Athena's temple is the Parthenon", 'The goddess Athena and Poseidon fought over Athens', 'Athena and Zeus', 'She is a daughter of Athena', 'Athena is the goddess of war']) assert.equal(wasCalled(t, true), false, t);
  assert.equal(wasCalled('Athena was', false), null, 'not settled yet');
  for (const t of ['An answer is what I need', 'And see what happens then', 'I ate a banana', 'Finance is hard', 'There was an announcement', 'Hannah and Nathan are here', 'an ounce of gold', 'on and on', 'another one', 'Nancy is my friend', '']) assert.equal(wasCalled(t, true), false, t);
  for (const t of ['Nancy, open Chrome', 'Tina, open Chrome', 'a theme, open Chrome', 'Athens open Chrome', 'Adina, stop']) assert.equal(wasCalled(t, true, true), true, `Windows was fairly sure: ${t}`);
  for (const t of ['Time to go', 'Athletics is at four', 'Then we left', 'Teams is open']) assert.equal(wasCalled(t, true, true), false, t);
  assert.equal(wasCalled('open the', false), null, 'the name may still come');
  assert.equal(nameIn('nothing here'), false);
});
test('the call is taken off the request', () => {
  assert.equal(withoutName('Hey Athena, open Chrome.'), 'open Chrome.');
  assert.equal(withoutName('Open my grades, Athena.'), 'Open my grades');
  assert.equal(withoutName('Hey Anansi, open Chrome.'), 'open Chrome.');
  assert.equal(withoutName('Open my grades Athena'), 'Open my grades');
  assert.equal(withoutName('Athena, who was the goddess Athena?'), 'who was the goddess Athena?');
  assert.equal(withoutName('Athena, write an essay about Athena'), 'write an essay about Athena');
  assert.equal(withoutName('Athena.'), '');
  assert.equal(withoutName('Use the other window'), 'Use the other window');
});
test('sleep and stop are only taken for what they are', () => {
  for (const t of ['go to sleep', 'Athena, go into standby mode', 'Anansi go to sleep', 'a tina go to sleep', 'stop listening', 'be quiet please']) assert.equal(asksForStandby(t), true, t);
  for (const t of ['put the computer to sleep', 'I will go to sleep at ten']) assert.equal(asksForStandby(t), false, t);
  for (const t of ['stop', 'Athena, stop', 'Anansi stop', 'stop it Athena', 'cancel that', 'never mind', 'okay stop it now']) assert.equal(asksToStop(t), true, t);
  for (const t of ['stop the music', "don't stop", 'cancel my subscription', 'when it stops tell me']) assert.equal(asksToStop(t), false, t);
});
test('the name helper keeps running after it heard the name, and is started again when it ends', async () => {
  const made = [], woke = [], trouble = []; let ready = 0;
  const open = () => { const c = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stdin: new PassThrough(), stderr: new PassThrough(), kill() { this.killed = true; } }); made.push(c); return c; };
  const ear = new Standby({ open, onReady: () => ready++, onWake: (sound, sure, kind) => woke.push([sound.length, sure, kind]), onProblem: (w) => trouble.push(w), retry: [10, 20] });
  ear.start();
  made[0].stdout.write('{"ready":true}\n');
  for (let i = 0; i < 2; i++) made[0].stdout.write(`{"heard":"last","sure":0.71,"rate":16000,"audio":"${Buffer.alloc(3200).toString('base64')}"}\n`);
  await sleep(20);
  assert.deepEqual(woke, [[3200, 0.71, 'last'], [3200, 0.71, 'last']]);
  assert.equal(made[0].killed, undefined);
  made[0].emit('exit'); assert.equal(ear.running, true);
  await sleep(30); assert.equal(made.length, 2);
  made[1].emit('exit'); await sleep(40); assert.equal(made.length, 3);
  made[2].emit('exit'); await sleep(40); assert.equal(made.length, 3); assert.equal(ear.running, false);
  assert.equal(trouble.at(-1), 'unavailable');
  ear.start(); made[3].stdout.write('{"error":"language"}\n'); await sleep(40);
  assert.equal(made.length, 4, 'no use trying again'); assert.equal(trouble.at(-1), 'language');
  ear.stop();
});
test('a breath in the middle of a sentence does not end it', () => {
  const log = []; const m = new OpenMic({ start: () => log.push('start'), sound: () => {}, end: () => log.push('end') });
  const say = (n, level) => { for (let i = 0; i < n; i++) m.hear('x', level); };
  say(20, 0.001); say(10, 0.1); say(12, 0.001); say(10, 0.1); assert.deepEqual(log, ['start']);
  say(20, 0.001); assert.deepEqual(log, ['start', 'end']);
});

// ---------- Watches ----------
function watcher(extra = {}) {
  const w = { now: 1e12, windows: [], text: '', fired: [], told: [], looks: 0, happened: false, moved: true, busy: false };
  w.t = new Triggers(temp('triggers.json'), { now: () => w.now, windows: async () => w.windows, read: async () => w.text, changed: async () => w.moved, judge: async () => { w.looks++; return { happened: w.happened, saw: 'x' }; }, folder: () => w.dir, fire: async (t, d) => { w.fired.push([t.what, d]); await w.job?.(t); }, told: (x) => w.told.push(x), busy: () => w.busy, ...extra });
  w.pass = async (ms, step = 1000) => { for (const end = w.now + ms; w.now < end;) { w.now += step; await w.t.tick(); } };
  w.add = (a) => w.t.add(w.t.check(a).fields);
  return w;
}
test('a window that opens or closes', async () => {
  const w = watcher();
  w.add({ kind: 'window', look_for: 'Discord', what: 'Discord opens', tell: 'hi' });
  await w.pass(5000); assert.equal(w.fired.length, 0);
  w.windows = [{ title: 'General', process: 'Discord' }];
  await w.pass(4000); assert.deepEqual(w.fired, [['Discord opens', 'General']]);
  assert.equal(w.t.list.length, 0, 'once is enough');
  w.add({ kind: 'window', look_for: 'Discord', gone: true, what: 'Discord closes', again: true });
  await w.pass(5000); w.windows = []; await w.pass(4000); assert.equal(w.fired.length, 2);
  await w.pass(60000); assert.equal(w.fired.length, 2, 'it is not news a second time');
  w.windows = [{ title: 'General', process: 'Discord' }]; await w.pass(CALM_MS); w.windows = []; await w.pass(CALM_MS + 5000); assert.equal(w.fired.length, 3);
});
test('what was already so when the watching began is not news', async () => {
  const w = watcher(); w.windows = [{ title: 'x', process: 'chrome' }]; w.text = 'All done';
  w.add({ kind: 'window', look_for: 'chrome', what: 'Chrome opens' }); w.add({ kind: 'text', look_for: 'all done', what: 'It is done' });
  await w.pass(30000); assert.equal(w.fired.length, 0);
  w.text = null; await w.pass(9000); assert.equal(w.fired.length, 0, 'a window that cannot be read says nothing');
  w.text = 'Working'; await w.pass(5000); w.text = 'ALL  DONE!'; await w.pass(5000); assert.deepEqual(w.fired, [['It is done', 'all done']]);
});
test('a new file counts when it is finished', async () => {
  const w = watcher(); w.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anansi-dl-'));
  const put = (n, c = 'abc') => fs.writeFileSync(path.join(w.dir, n), c);
  put('old.pdf'); w.add({ kind: 'file', look_for: '.pdf', what: 'A PDF arrives', again: true });
  await w.pass(7000); put('a.pdf.crdownload'); put('note.txt'); await w.pass(9000); assert.equal(w.fired.length, 0);
  fs.renameSync(path.join(w.dir, 'a.pdf.crdownload'), path.join(w.dir, 'a.pdf')); put('b.pdf'); put('empty.pdf', '');
  await w.pass(20000); assert.deepEqual(w.fired.map((f) => f[1]).sort(), ['a.pdf', 'b.pdf']);
});
test('the AI only looks when the screen has changed and Athena is free', async () => {
  const w = watcher(); w.add({ kind: 'screen', what: 'The game is over', every_seconds: 10 });
  await w.pass(2000); assert.equal(w.looks, 1); w.moved = false; await w.pass(60000); assert.equal(w.looks, 1);
  w.moved = true; w.busy = true; await w.pass(60000); assert.equal(w.looks, 1);
  w.busy = false; w.happened = true; await w.pass(12000); assert.equal(w.fired.length, 1);
});
test('one that goes off too often is paused, and one whose time is up ends', async () => {
  const w = watcher(); w.add({ kind: 'window', look_for: 'popup', what: 'A popup opens', again: true });
  await w.pass(2000);
  for (let i = 0; i < 12; i++) { w.windows = [{ title: 'popup', process: 'x' }]; await w.pass(CALM_MS + 3000); w.windows = []; await w.pass(4000); }
  assert.equal(w.fired.length, FLOOD.times); assert.equal(w.t.list[0].paused, true); assert.match(w.told[0], /paused/);
  w.t.pause(w.t.list[0].id, false); assert.equal(w.t.list[0].paused, false);
  w.add({ kind: 'window', look_for: 'never', what: 'Never opens', for_hours: 0.05 }); await w.pass(200000, 5000);
  assert.ok(w.told.some((t) => /time is up: Never opens/.test(t))); assert.ok(!w.t.list.some((t) => t.what === 'Never opens'));
});
test('its own job does not set off another one', async () => {
  const w = watcher();
  w.add({ kind: 'window', look_for: 'one', what: 'One opens', again: true }); w.add({ kind: 'window', look_for: 'two', what: 'Two opens', again: true });
  await w.pass(3000);
  w.job = async (t) => { if (t.what === 'One opens') { w.windows = [{ title: 'one', process: '' }, { title: 'two', process: '' }]; await sleep(5); } };
  w.windows = [{ title: 'one', process: '' }]; await w.pass(3000); assert.deepEqual(w.fired.map((f) => f[0]), ['One opens', 'Two opens'].slice(0, w.fired.length));
  assert.ok(w.fired.length <= 2);
});
test('watches are checked, survive a restart, and hold no secrets', () => {
  const w = watcher();
  assert.throws(() => w.add({ kind: 'sound', what: 'x' }), /kind must be/);
  assert.throws(() => w.add({ kind: 'window', what: 'x' }), /look_for/);
  assert.throws(() => w.add({ kind: 'text', look_for: 'ok', what: 'x', do: 'type my password hunter2' }), /passwords/);
  const t = w.add({ kind: 'screen', what: 'Build is green', for_hours: 900 }); assert.ok(t.until - w.now <= 24 * 3600000);
  const again = new Triggers(w.t.file, { now: () => w.now }); assert.equal(again.list[0].what, 'Build is green');
  assert.match(again.describe(), /When: Build is green\. Then say "Build is green"/);
});

// ---------- Dragging ----------
const hand = (log) => ({ to: (x, y) => log.push(['to', x, y]), down: (b) => log.push(['down', b]), up: (b, x, y) => log.push(['up', x, y]), key: (n, d) => log.push([d ? 'hold' : 'free', n]), escape: () => log.push(['escape']) });
test('a drag presses, pulls slowly, rests on the target and lets go there', async () => {
  const log = []; let lifted = -1;
  await drag(hand(log), { x: 100, y: 100 }, { x: 900, y: 500 }, { as: 'copy', pause: async () => {}, middle: () => { lifted = log.length; } });
  const names = log.map((l) => l[0]), down = names.indexOf('down');
  assert.deepEqual(log[0], ['to', 100, 100]);
  const first = log.slice(down + 1, down + 6).map(([, x, y]) => Math.hypot(x - 100, y - 100));
  assert.ok(first[0] <= 4 && first.every((d, i) => !i || d > first[i - 1]) && first.at(-1) > 15, first.join());
  assert.ok(names.indexOf('hold') > down && lifted > names.indexOf('hold'));
  assert.deepEqual(log.at(-2), ['up', 900, 500]); assert.deepEqual(log.at(-1), ['free', 'ctrl']);
  assert.ok(travel({ x: 0, y: 0 }, { x: 10, y: 0 }).length >= 8);
});
test('a drag that is stopped presses Escape before it lets go', async () => {
  const log = []; let n = 0;
  await assert.rejects(drag(hand(log), { x: 0, y: 0 }, { x: 500, y: 0 }, { pause: async () => {}, stopped: () => ++n > 12 }), /Stopped/);
  const names = log.map((l) => l[0]); assert.ok(names.indexOf('escape') < names.indexOf('up') && names.includes('escape'));
  assert.ok(log.at(-1)[1] < 500);
});
test('it takes hold of the name of a file, not of the empty part of its row', () => {
  const row = grip({ type: 'ListItem', x: 200, y: 300, w: 900, h: 24 }); assert.deepEqual(row, { x: 236, y: 312 });
  assert.deepEqual(grip({ type: 'ListItem', x: 0, y: 0, w: 100, h: 120 }), { x: 50, y: 48 });
  assert.deepEqual(grip({ type: 'Button', x: 0, y: 0, w: 100, h: 20 }), { x: 50, y: 10 });
});
test('a free place in a folder is away from its files and from the list of places beside it', () => {
  const rect = { x: 0, y: 0, width: 1000, height: 700 };
  const files = Array.from({ length: 8 }, (_, i) => ({ type: 'ListItem', name: `f${i}`, x: 250, y: 150 + i * 26, w: 500, h: 24 })), places = Array.from({ length: 10 }, (_, i) => ({ type: 'TreeItem', name: `p${i}`, x: 10, y: 150 + i * 30, w: 200, h: 26 }));
  const p = freeSpot(rect, [...files, ...places]);
  assert.ok(p.x >= 250 && !files.some((c) => p.x >= c.x && p.x < c.x + c.w && p.y >= c.y && p.y < c.y + c.h), JSON.stringify(p));
  assert.equal(freeSpot(rect, files, () => false), null);
  assert.deepEqual(freeSpot(rect, [{ type: 'Document', x: 0, y: 100, w: 1000, h: 600 }]), { x: 500, y: 400 });
});
test('"drag" is not taken for only moving the mouse', () => {
  assert.equal(asksOnlyToMove('drag the mouse from here to there'), false);
  assert.equal(asksOnlyToMove('drag and drop my essay into the folder'), false);
  assert.equal(asksOnlyToMove('move the mouse over the button'), true);
  assert.equal(asksOnlyToMove("drag the pointer there but don't click"), true);
});
test('dropping on the recycle bin or giving a file to a site is a question first', () => {
  const c = new Computer({ settings: () => true, native: {} });
  assert.match(c.riskOfDrop({ name: 'Recycle Bin' }, { title: '', process: 'explorer' }, true), /deletes/);
  c.said = ['what is this']; assert.match(c.riskOfDrop({ name: '' }, { title: 'Drive', process: 'chrome' }, true), /did not ask/);
  c.said = ['upload my essay to Canvas']; assert.equal(c.riskOfDrop({ name: '' }, { title: 'Canvas', process: 'chrome' }, true), null);
  assert.equal(c.riskOfDrop({ name: '' }, { title: 'Homework', process: 'explorer' }, true), null);
  c.said = ['drag notes to homework', 'what is on this page']; assert.match(c.riskOfDrop({ name: '' }, { title: 'Drive', process: 'chrome' }, true), /did not ask/, 'an older request does not count');
  c.said = ['upload my essay to Canvas', 'yes please']; assert.equal(c.riskOfDrop({ name: '' }, { title: 'Canvas', process: 'chrome' }, true), null);
  c.codes = ['https://example.com/x/'];
  c.said = ['open Spotify', 'scan this code']; assert.match(c.riskOfLink('example.com/x'), /QR code/); assert.equal(c.riskOfLink('https://other.com'), null);
  c.said = ['scan this code', 'yes']; assert.equal(c.riskOfLink('https://example.com/x'), null);
  c.said = ['scan it and open it']; assert.equal(c.riskOfLink('https://example.com/x'), null);
});

// ---------- Codes, tools, words ----------
test('reads several QR codes from one picture', () => {
  const codes = require('./e2e/qr.json'), W = 1280, H = 720, data = new Uint8ClampedArray(W * H * 4).fill(235);
  const put = ({ rows }, x0, y0, s) => { const n = rows.length + 8; for (let y = 0; y < n * s; y++) for (let x = 0; x < n * s; x++) { const v = rows[Math.floor(y / s) - 4]?.[Math.floor(x / s) - 4] === '1' ? 0 : 255, k = ((y0 + y) * W + x0 + x) * 4; data[k] = data[k + 1] = data[k + 2] = v; } };
  put(codes.link, 80, 90, 4); put(codes.wifi, 900, 420, 3);
  assert.deepEqual(findCodes({ data, width: W, height: H }).map((c) => c.text).sort(), [codes.link.text, codes.wifi.text].sort());
  assert.deepEqual(findCodes({ data: new Uint8ClampedArray(200 * 200 * 4).fill(200), width: 200, height: 200 }), []);
});
test('short commands need no AI', () => {
  const l = new ScriptLibrary({ get: () => [] });
  assert.equal(l.parseQuick('scan this QR code').name, 'scan_qr');
  assert.equal(l.parseQuick('Athena, scan the QR code on my screen').name, 'scan_qr');
  assert.equal(l.parseQuick('scan the document and email it'), null);
});
test('the page with your edits is a setting, and an update takes it over from the program before', () => {
  const page = 'https://claude.ai/artifact/AbCdEfGhIjKlMnOp', none = new ScriptLibrary({ get: () => [] }), l = new ScriptLibrary({ get: (n) => n === 'editsPage' ? page : [] });
  assert.equal(pageIn(`var EDITS = { url: "${page}", title: "Project edits" };`), page); assert.equal(pageIn('var EDITS = { url: "https://evil.example/x", title: "Project edits" };'), '');
  assert.equal(l.resolve('todo')[0].args.url, page); assert.equal(l.parseQuick('open my to-do list').name, 'todo'); assert.equal(l.parseQuick('add fix the bar to my golem list').name, 'add_edit');
  assert.equal(none.find('todo'), undefined); assert.equal(none.parseQuick('open my to-do list'), null); assert.equal(none.parseQuick('add fix the bar to my golem list'), null);
  const told = (scripts) => tools.instructions({ unit: 'u', scripts, custom: '', now: 'now' }); assert.match(told(l.all()), /keeps a to-do list of edits/); assert.doesNotMatch(told(none.all()), /keeps a to-do list of edits/);
});
test('while talking it has few tools, and none that touch the screen', () => {
  const names = tools.voiceTools('u', { displays: 2, recall: true }).map((t) => t.name);
  for (const n of ['do_on_screen', 'monitor', 'scan_qr', 'reminders', 'web_answer', 'recall']) assert.ok(names.includes(n), n);
  for (const n of ['click', 'click_control', 'drag', 'type_text', 'press_keys', 'run_command', 'open_url']) assert.ok(!names.includes(n), n);
  const all = tools.toolDefinitions('u').map((t) => t.name);
  assert.ok(all.includes('drag') && all.includes('monitor') && !all.includes('watch_for')); assert.equal(new Set(all).size, all.length);
  assert.ok(tools.groupsFor('when the download finishes tell me').includes('watching')); assert.ok(tools.groupsFor('scan this code').includes('codes'));
  const words = tools.voiceInstructions({ now: 'now', language: 'English', about: { apps: 'Notion' } });
  assert.match(words, /Do only what they ask/); assert.match(words, /Notion/); assert.ok(!/undefined/.test(words));
  assert.ok(!/undefined/.test(tools.instructions({ unit: 'u', scripts: [], now: 'now' })));
});
test('new settings have quiet defaults', () => { assert.equal(DEFAULTS.followUp, true); assert.equal(DEFAULTS.smallModel, false); assert.equal(DEFAULTS.alwaysListen, true); });

// ---------- 2.2.0: scheduled prompts, and passing on the replies of a chat ----------
const { Schedule, nextTime, readDays, often } = require('../src/schedule');
const chat = require('../src/chat');
const local = (y, m, d, h = 0, n = 0) => new Date(y, m - 1, d, h, n).getTime();

test('scheduled prompts come back on the right days and times', () => {
  const mon = local(2026, 12, 28, 7, 15);
  assert.equal(nextTime(mon, 'days', mon, { days: [1, 3] }), local(2026, 12, 30, 7, 15));
  assert.equal(nextTime(mon, 'days', local(2026, 12, 30, 7, 15), { days: [1, 3] }), local(2027, 1, 4, 7, 15));
  assert.equal(nextTime(mon, 'minutes', mon + 95 * 60000, { every: 30 }), mon + 120 * 60000);
  assert.equal(nextTime(mon, 'minutes', mon, { every: 30 }), mon + 30 * 60000);
  assert.equal(nextTime(local(2026, 12, 25, 7), 'weekdays', local(2026, 12, 25, 8)), mon - 15 * 60000);
  assert.equal(nextTime(mon, 'once', mon + 1), null);
  // The clock change does not move the hour.
  assert.equal(new Date(nextTime(local(2027, 3, 13, 7), 'daily', local(2027, 3, 13, 8))).getHours(), 7);
  assert.deepEqual(readDays('mon, Wednesday'), [1, 3]); assert.deepEqual(readDays([5, 1, 1]), [1, 5]);
  assert.throws(() => readDays(''), /days/); assert.throws(() => readDays('someday'), /days/);
  assert.equal(often({ repeat: 'days', days: [1, 5] }), 'every Monday, Friday'); assert.equal(often({ repeat: 'minutes', every: 60 }), 'every hour');
});
test('a missed prompt waits, runs late or is left out, and a locked screen holds it', () => {
  const told = [], file = temp('sched.json'); let locked = false;
  const s = new Schedule(file, (i) => told.push(i), { hold: () => locked });
  const now = local(2026, 12, 28, 6);
  const add = (o) => s.add({ text: 'look', job: true, repeat: 'daily', when: '2026-12-28T07:00', ...o }, now);
  const a = add({}), b = add({ missed: 'run' }), c = add({ missed: 'skip' }), once = add({ repeat: 'once' }), r = add({ job: false, text: 'pack' });
  locked = true; s.tick(local(2026, 12, 28, 7)); assert.deepEqual(told.map((t) => t.id), [r.id], 'a reminder still comes');
  told.length = 0; locked = false; s.tick(local(2026, 12, 28, 9));
  assert.deepEqual(told.map((t) => [t.id, t.late, t.missed]), [[a.id, true, 'ask'], [b.id, true, 'run'], [once.id, true, 'ask']]);
  assert.equal(s.find(c.id).last.how, 'missed'); assert.equal(s.find(a.id).at, local(2026, 12, 29, 7));
  assert.ok(s.find(once.id).paused && /off, asleep or locked/.test(s.find(once.id).why), 'it stays until the person decides');
  assert.equal(s.take(once.id, local(2026, 12, 28, 9)).text, 'look'); assert.throws(() => s.find(once.id));
  told.length = 0; s.pause(a.id, true, now); s.tick(local(2026, 12, 30, 7, 1)); assert.ok(!told.some((t) => t.id === a.id), 'paused');
});
test('frequent prompts end by themselves, failing ones pause, and secrets stay out', () => {
  const s = new Schedule(temp('sched2.json'), () => {}); const now = local(2026, 12, 28, 6);
  const f = s.add({ text: 'check the score', job: true, repeat: 'minutes', every_minutes: 10 }, now);
  assert.equal(f.at, now + 600000); assert.equal(f.until, now + 86400000);
  s.tick(now + 86400000 + 1000); assert.ok(s.find(f.id).paused && /time is up/.test(s.find(f.id).why));
  assert.equal(s.add({ text: 'x', job: true, repeat: 'minutes', every_minutes: 60 }, now).until, undefined);
  assert.throws(() => s.add({ text: 'x', job: true, repeat: 'minutes', every_minutes: 1 }, now), /5 to 1440/);
  assert.throws(() => s.add({ text: 'log in with password: Tiger!2027', job: true, in_minutes: 5 }, now), /passwords/);
  assert.ok(s.add({ text: 'remind me to change my password', in_minutes: 5 }, now));
  const d = s.add({ text: 'try', job: true, repeat: 'daily', when: '2026-12-28T07:00' }, now);
  for (let i = 0; i < 2; i++) s.ran(d.id, { ok: false, text: 'no key' }); assert.ok(!s.find(d.id).paused);
  s.ran(d.id, { ok: false, text: 'no key' }); assert.ok(s.find(d.id).paused);
  s.pause(d.id, false, now); assert.ok(!s.find(d.id).why && !s.find(d.id).fails);
  s.change(d.id, { repeat: 'days', days: ['tue'], text: 'try again', missed: 'run' }, now);
  assert.deepEqual([s.find(d.id).days, s.find(d.id).at, s.find(d.id).text, s.find(d.id).missed], [[2], local(2026, 12, 29, 7), 'try again', 'run']);
  s.change(d.id, { repeat: 'daily' }, now); assert.equal(s.find(d.id).days, undefined);
});
test('knows the newest reply of a chat, whole, and not the question or the buttons', () => {
  const foot = 'Ask anything\nChatGPT can make mistakes.', b = [{ name: 'Copy response' }, { name: 'Good response' }];
  const before = `Algebra help\nYou said:\nHi\nChatGPT said:\nHello!\n${foot}`;
  const now = `New topic\nAlgebra help\nYou said:\nHi\nChatGPT said:\nHello!\nYou said:\nWhat is a slope?\nChatGPT said:\nThe slope is rise over run.\n\nExample: 2.\nCopy response\n3 min ago\n${foot}`;
  const r = chat.newest(before, now, b); assert.ok(r.sure); assert.deepEqual(r.lines, ['The slope is rise over run.', '', 'Example: 2.']);
  assert.ok(chat.newest(before, `${before.replace(foot, '')}You said:\nAnd now?\n${foot}`, b).mine, 'only the question so far');
  // Without names: everything that is new, also when the list of chats above it changed.
  assert.deepEqual(chat.newest('Chats\nA\nSee you at practice today\nWrite a message', 'Chats\nB\nA\nSee you at practice today\nSam\nIt moved to five\n5:12 PM\nWrite a message').lines, ['Sam', 'It moved to five']);
  assert.deepEqual(chat.newest('What can I help with?\nAsk anything', 'Why is the sky blue?\nIt scatters light.\nAsk anything').lines, ['Why is the sky blue?', 'It scatters light.']);
  assert.equal(chat.withoutFields('Hello\nmy half\nquestion\nfoot', ['my half\nquestion']), 'Hello\nfoot');
});
test('knows when a chat is still writing', () => {
  const w = (name, text = 'x') => chat.isWriting({ text, buttons: [{ name: 'Share' }, { name }] });
  for (const n of ['Stop', 'Stop generating', 'Stop streaming', 'Stop response', 'Stop answering', 'Interrupt', 'Stop generating (Esc)']) assert.ok(w(n), n);
  for (const n of ['Stop sharing', 'Stop recording', 'Send', 'Bus stop']) assert.ok(!w(n), n);
  assert.ok(w('Send', 'Hi\nThinking\u2026')); assert.ok(w('Send', 'Hi\nSam is typing...')); assert.ok(!w('Send', 'Thinking about it, yes.'));
});
test('tells the copied reply from a piece of code in it and from the question', () => {
  const lines = ['The slope is rise over run.', 'y = 2x + 1', 'Check it with a second point from the table.'];
  assert.ok(chat.fits('The slope is **rise over run**.\n\n```\ny = 2x + 1\n```\nCheck it with a second [point](https://a.b/c?d=1) from the table.', lines));
  assert.ok(!chat.fits('y = 2x + 1', lines), 'only the code'); assert.ok(!chat.fits('What is a slope?', lines), 'the question'); assert.ok(!chat.fits('', lines));
  assert.ok(chat.fits('Check it with a second point from the table.', ['Please explain slopes to me with a long story about hills', ...lines.slice(2)], false));
});
test('leaves passwords, codes, keys and card numbers out of what it copies, and nothing else', () => {
  const gone = (t, secret) => { const r = chat.withoutSecrets(t); assert.ok(r.found && !r.text.includes(secret), `${t} -> ${r.text}`); };
  gone('The password: Tiger!2027x, then Roster', 'Tiger'); gone('password is hunter2', 'hunter2'); gone('**Password:** `abcD123`', 'abcD123'); gone('Your verification code is 482913', '482913'); gone('482 913 is your login code', '482 913');
  gone('key sk-proj-abcdefghijklmnop1234', 'abcdefghijkl'); gone('card 4111 1111 1111 1111 ok', '4111'); gone('SSN 123-45-6789', '6789'); gone('PIN: 4821', '4821');
  for (const t of ['Use a strong password and change it often.', 'The password is required.', 'password = input("Password: ")', 'const password = process.env.DB_PASSWORD;', 'Room 482913 is on the left', 'Call 206-555-0148 by 5:30', 'In 1492 and 2027', 'Order 1234567890123456 shipped', 'password: string;', 'The code is on page 12']) assert.equal(chat.withoutSecrets(t).text, t);
});
test('tells the same chat from another one by its address', () => {
  assert.equal(chat.samePlace('https://chatgpt.com/c/1?x=2', 'https://chatgpt.com/c/1#a'), true); assert.equal(chat.samePlace('https://chatgpt.com/c/1', 'https://chatgpt.com/c/2'), false);
  assert.equal(chat.samePlace('https://chatgpt.com/', 'https://chatgpt.com/c/9'), true, 'a new chat gets its address'); assert.equal(chat.samePlace('https://claude.ai/new', 'https://claude.ai/chat/9'), true);
  assert.equal(chat.samePlace('https://chatgpt.com/', 'https://claude.ai/chat/9'), false); assert.equal(chat.samePlace('https://docs.google.com/document/d/A/edit', 'https://docs.google.com/document/u/0/d/A/edit?tab=t.0'), true); assert.equal(chat.samePlace('', 'https://a.b/'), null);
});
test('a chat watch says what it will do, and cannot answer itself', () => {
  const t = new Triggers(temp('trig-reply.json'), {}); const place = (hwnd, title) => ({ hwnd, title, process: 'chrome', url: '' });
  const f = t.check({ kind: 'reply', chat: place(1, 'Algebra'), to: place(2, 'Essay'), again: true });
  assert.equal(f.words, 'Every time: Algebra has a new reply\nThen copy the whole reply and paste it at the end in "Essay", without sending it');
  assert.match(t.check({ kind: 'reply', chat: place(1, 'A'), to: place(2, 'B'), send: true }).words, /then press Send$/);
  assert.throws(() => t.check({ kind: 'reply', chat: place(1, 'A'), to: place(1, 'A'), send: true }), /go on forever/); assert.throws(() => t.check({ kind: 'reply' }), /which window/);
  assert.throws(() => t.check({ kind: 'reply', chat: place(1, 'A'), put: 'paste' }), /to_window/);
  assert.equal(t.check({ kind: 'reply', chat: place(1, 'A') }).fields.put, 'clipboard'); assert.equal(t.check({ kind: 'reply', chat: place(1, 'A'), tell: 'It answered.' }).fields.put, '');
});
test('what a job may do without asking stops at sending', async () => {
  const asked = [], c = Object.assign(Object.create(Computer.prototype), { settings: () => 'risky', approve: async (a) => { asked.push(a.action); return true; }, native: { cursor: () => ({}) }, check() {} });
  c.maySend = true;
  assert.equal(await c.approveIfNeeded('Click "Send"', 'The button says "Send"', true), false); assert.equal(await c.approveIfNeeded('Press enter', 'press Enter here, which may send a message', false), false); assert.equal(asked.length, 0);
  for (const [a, why] of [['Click "Delete chat"', 'The button says "Delete chat"'], ['Click "Send payment"', 'The button says "Send payment and pay"'], ['Type "rm"', 'run a command: rm'], ['Click "Buy now"', 'The button says "Buy now"'], ['Press shift+delete', 'permanently delete the selection']]) assert.equal(await c.approveIfNeeded(a, why, false), true, a);
  c.maySend = false; assert.equal(await c.approveIfNeeded('Click "Send"', 'The button says "Send"', true), true);
  await assert.rejects(c.passOn({ reply: {}, what: {} }), /no such tool/, 'the AI cannot call it');
});
test('what the person had copied comes back, with its formatting', async () => {
  const { createBoard } = require('../src/board');
  class ClipboardItem { constructor(p) { this.p = p; } get types() { return Object.keys(this.p); } async getType(t) { return this.p[t] instanceof Blob ? this.p[t] : new Blob([this.p[t]]); } }
  let now = [new ClipboardItem({ 'text/plain': 'mine', 'text/html': '<b>mine</b>', 'image/png': new Blob([new Uint8Array([1, 2, 3])]) })];
  const b = createBoard({ ClipboardItem, clipboard: { read: async () => now, readText: async () => now[0] ? (await now[0].getType('text/plain')).text() : '', writeText: async (t) => { now = [new ClipboardItem({ 'text/plain': t })]; }, write: async (l) => { now = l; }, clear() { now = []; } } });
  const was = await b.save(); await b.writeText('other'); assert.equal(await b.readText(), 'other'); await b.restore(was);
  assert.equal(await b.readText(), 'mine'); assert.deepEqual(now[0].types, ['text/plain', 'text/html', 'image/png']); assert.equal((await now[0].getType('image/png')).size, 3);
  await b.restore({}); assert.equal(now.length, 0);
});
test('a line in a reply that looks like a name does not cut it short', () => {
  const r = (t) => chat.newest('', t, []);
  assert.deepEqual(r('You said:\nTell me a story\nChatGPT said:\nOnce upon a time\nMaria said:\nLet us go.\nThe end.').lines, ['Once upon a time', 'Maria said:', 'Let us go.', 'The end.']);
  assert.deepEqual(r('Robot said:\nHi\nRobot said:\nSam said:\nNo.').lines, ['Sam said:', 'No.']);
  assert.deepEqual(r('You said: What is a slope\nWhat is a slope\nClaude responded: Rise over run\nRise over run. You said: slope.').lines, ['Rise over run. You said: slope.']);
  assert.ok(r('Claude responded: Hi\nHi\nYou said: And now?\nAnd now?').mine);
  assert.ok(!r('Some page\nThe teacher said: open your book').sure);
  assert.ok(chat.fits('The area is $\\pi r^2$ where $r$ is the radius of the circle and it grows fast', ['The area is', 'where', 'is the radius of the circle and it grows fast']));
});
