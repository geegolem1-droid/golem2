'use strict';
// Messages from the owner's iPhone: what Golem makes of the two halves the iPhone gives, who may send, and that no AI ever gets them.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { EventEmitter } = require('node:events');
const { Messages, reach, when, same, groupOf, parseContacts } = require('../../src/main/messages/messages.cjs'), { rule } = require('../../src/main/home/hands.cjs'), ROOT = path.join(__dirname, '../..');
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, what) => { for (let i = 0; i < 300; i++) { const v = f(); if (v) return v; await wait(10); } throw new Error('Waited too long for ' + what); };
const T = Date.parse('2026-12-27T20:00:00Z'), p2 = n => String(n).padStart(2, '0'), stamp = t => { const d = new Date(t); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`; };
const MAYA = '+12065550101', SAM = '+12065550102';
class Fake extends EventEmitter {
  constructor(rows = []) { super(); Object.assign(this, { rows, sent: [], seen: [], calls: [], says: {}, available: true, proc: null, fail: {}, n: 0 }); }
  put(from, text, ago = 60, more = {}) { const r = { handle: 'H' + ++this.n, from, text, t: T - ago * 1000, ...more }; this.rows.unshift(r); this.rows.sort((a, b) => b.t - a.t); return r; }
  async start() { this.proc = {}; } stop() { this.proc = null; this.calls.push('stop'); }
  async call(cmd, a = {}) {
    this.calls.push(cmd); const f = this.fail[cmd]; if (f) { const e = typeof f === 'function' ? f(a) : f; if (e instanceof Error) throw e; if (e) return e; }
    if (cmd === 'hello') return { bluetooth: 'on' }; if (cmd === 'phones') return [{ id: 'one', name: 'Test iPhone', phone: true, connected: true }]; if (cmd === 'phonelink') return false; if (cmd === 'log') return ['a line'];
    if (cmd === 'list') return this.rows.slice(a.skip, a.skip + a.max).map(r => ({ handle: r.handle, at: stamp(r.t), name: r.name || '', address: r.from, text: r.text.slice(0, 60), read: !!r.read })); if (cmd === 'read') { const r = this.rows.find(x => x.handle === a.handle); return { text: r.text, from: { name: r.name || '', tel: r.from, email: '' }, to: [] }; }
    if (cmd === 'send') this.sent.push(a); if (cmd === 'seen') this.seen.push(a.handle); return {};
  }
  note(title, text, { sub = '', ago = 60, old = false } = {}) { this.emit('note', { title, subtitle: sub, text, at: stamp(T - ago * 1000), old }); }
}
function world(t, { held = () => false, doc = {} } = {}) {
  const kept = new Map([['imessage', { on: true, phone: { id: 'one', name: 'Test iPhone' }, ...doc }]]), store = { get: (k, d) => kept.has(k) ? kept.get(k) : d, set: (k, v) => kept.set(k, v), delete: k => kept.delete(k) }, h = new Fake(), told = [], log = [], clock = { at: T };
  const m = new Messages({ helper: h, store, audit: { add: x => log.push(x) }, notify: n => told.push(n), held, now: () => clock.at, every: { news: 15, quiet: 15, pause: 15, back: 15, asks: 15, busy: 15, none: 15, notes: 0, alert: 15 } }); t.after(() => m.end()); return { m, h, kept, told, log, clock, on: () => until(() => m.status === 'on' && h.calls.includes('list'), 'the line') };
}
const said = (code, text = 'no') => Object.assign(new Error(text), { said: true, code });

test('messages: one person has one address, however the iPhone writes it', () => {
  for (const a of ['(206) 555-0101', '206-555-0101', '+1 206 555 0101', '12065550101', '\u202a+1 (206) 555‑0101\u202c']) assert.equal(reach(a), MAYA, a); assert.equal(reach('Coach@Example.com'), 'coach@example.com'); assert.equal(reach('262966'), '262966'); assert.equal(reach('+44 20 7946 0101'), '+442079460101');
  for (const a of ['', 'Maya', 'a@b.co;c@d.co', '+1206555\r\nTEL:1', 'urn:biz:1234', '12']) assert.equal(reach(a), '', a); assert.equal(when('20261227T200000Z'), T); assert.equal(when('20261227T120000-0800'), T); assert.equal(when(stamp(T)), T); assert.equal(when('soon'), 0);
  assert.ok(same('See you at five by the field', 'See you at five by the field, bring water')); assert.ok(!same('ok', 'okay')); assert.equal(groupOf('', 'Maya'), null); assert.deepEqual(groupOf('Lax', 'Maya'), { key: 'g:Lax', name: 'Lax' }); assert.deepEqual(groupOf('To you & Sam', 'Maya'), groupOf('To you & Maya', 'Sam'), 'a group without a name is the same one, whoever writes');
});
test('messages: every text is kept once and in full, also when the iPhone gives them new numbers', async t => {
  const w = world(t), long = 'Practice moved to the upper field. '.repeat(20).trim(); w.h.put(MAYA, 'See you at 5?', 4000, { name: 'Maya Test', read: true }); w.h.put('(206) 555-0101', long, 3000, { name: 'Maya Test' }); w.h.put(SAM, 'ok', 2000); w.h.put(SAM, 'ok', 2000); w.h.put(SAM, '\ufffc', 1500);
  w.m.start(); await w.on(); await until(() => w.m.doc.imported, 'the first look'); const v = w.m.view(); assert.equal(v.total, 5); assert.deepEqual(v.threads.map(x => [x.title, x.unread, x.last.photo]), [['(206) 555-0102', 3, true], ['Maya Test', 1, false]]); const th = w.m.thread('a:' + MAYA); assert.deepEqual(th.messages.map(x => x.text), ['See you at 5?', long]); assert.equal(th.to, MAYA);
  for (const r of w.h.rows) r.handle = 'N' + r.handle; await wait(60); assert.equal(w.m.view().total, 5); w.h.rows.find(r => r.text === long).read = true; await until(() => !w.m.thread('a:' + MAYA) || w.m.view().threads.find(x => x.title === 'Maya Test').unread === 0, 'read on the iPhone'); assert.equal(w.told.length, 0, 'old ones make no noise');
  assert.equal(w.m.find('UPPER field')[0].key, 'a:' + MAYA); assert.deepEqual(w.m.find('x'), []);
});
test('messages: the notification says which group a text belongs to, and a doubtful one stays where it is', async t => {
  const w = world(t); w.m.start(); await w.on(); w.h.put(MAYA, 'Who has the balls today?', 50); await until(() => w.m.view().total === 1, 'the text'); assert.equal(w.m.thread('a:' + MAYA).sure, false, 'without its notification nobody can tell');
  w.h.note('Maya Test', 'Who has the balls today?', { sub: 'Lax Test', ago: 49 }); let v = w.m.view(); assert.deepEqual(v.threads.map(x => [x.key, x.group, x.last.who]), [['g:Lax Test', true, 'Maya Test']]); w.h.note('Maya Test', 'Who has the balls today?', { sub: 'Lax Test', ago: 49, old: true }); assert.equal(w.m.view().total, 1, 'told again after a new connection');
  w.h.put(MAYA, 'Just you and me: 6?', 40); await until(() => w.m.view().total === 2, 'the second'); w.h.note('Maya Test', 'Just you and me: 6?', { ago: 40 }); assert.equal(w.m.thread('a:' + MAYA).sure, true); assert.equal(w.m.thread('a:' + MAYA).title, 'Maya Test');
  w.h.put('+12065550103', 'yes', 30); w.h.put('+12065550104', 'yes', 31); await until(() => w.m.view().total === 4, 'two at once'); w.h.note('Somebody', 'yes', { sub: 'Lax Test', ago: 30 }); w.clock.at += 60000; w.m.settle(); v = w.m.view(); assert.equal(v.total, 4); assert.equal(v.threads.find(x => x.key === 'g:Lax Test').last.text, 'Who has the balls today?', 'two people wrote the same, so it is not guessed');
  await assert.rejects(w.m.send({ key: 'g:Lax Test', text: 'me' }), /not a group/); assert.equal(w.h.sent.length, 0);
});
test('messages: a text that only came as a notification is shown, and becomes whole when the iPhone lists it', async t => {
  const w = world(t); w.m.start(); await w.on(); w.h.note('Sam Test', 'Can you send me the notes from class?', { ago: 20 }); assert.equal(w.m.view().total, 0); w.clock.at += 30000; w.m.settle(); let v = w.m.view(); assert.deepEqual(v.threads.map(x => x.key), ['n:Sam Test']); assert.equal(w.m.thread('n:Sam Test').to, '', 'no number, so no answer from here'); await assert.rejects(w.m.send({ key: 'n:Sam Test', text: 'x' }), /not a group/);
  w.h.put(SAM, 'Can you send me the notes from class?', 20); await until(() => w.m.thread('a:' + SAM)?.messages.length, 'the whole one'); v = w.m.view(); assert.equal(v.total, 1); assert.equal(v.threads[0].title, 'Sam Test'); w.h.note('Sam Test', 'iMessage', { ago: 5 }); w.clock.at += 30000; w.m.settle(); assert.equal(w.m.view().total, 1, 'a notification that hides its words adds nothing');
});
test('messages: sends once, to one person, and never says sent when it does not know', async t => {
  const w = world(t); await assert.rejects(w.m.send({ to: MAYA, text: 'x' }), /not connected/); w.m.start(); await w.on(); assert.deepEqual(await w.m.send({ to: '(206) 555-0101', text: ' On my way ' }), { key: 'a:' + MAYA, state: 'sent' }); assert.deepEqual(w.h.sent, [{ to: MAYA, text: 'On my way' }]);
  w.h.put(MAYA, 'ok!', 2); await until(() => w.m.view().total === 2, 'the answer'); assert.deepEqual(w.m.thread('a:' + MAYA).messages.map(x => x.text), ['On my way', 'ok!'], 'two clocks that differ do not turn a talk around'); w.m.doc.messages.pop();
  for (const to of ['Maya', 'a@b.co, c@d.co', '']) await assert.rejects(w.m.send({ to, text: 'x' }), /not a phone number/); await assert.rejects(w.m.send({ to: MAYA, text: ' \n ' }), /Write something/);
  w.h.fail.send = said(0x43); assert.equal((await w.m.send({ key: 'a:' + MAYA, text: 'two' })).state, 'failed'); w.h.fail.send = Object.assign(new Error('late'), { late: true }); assert.equal((await w.m.send({ key: 'a:' + MAYA, text: 'three' })).state, 'unsure'); w.h.fail.send = null; const rows = () => w.m.thread('a:' + MAYA).messages.map(x => [x.text, x.state]); assert.deepEqual(rows(), [['On my way', 'sent'], ['two', 'failed'], ['three', 'unsure']]);
  const id = s => w.m.thread('a:' + MAYA).messages.find(x => x.text === s).id; await assert.rejects(w.m.send({ key: 'a:' + MAYA, text: 'three', again: id('three') }), /sent already/, 'one that may have gone out is not sent again by a button'); await w.m.send({ key: 'a:' + MAYA, text: 'two', again: id('two') }); assert.equal(w.h.sent.length, 2); assert.deepEqual(rows().map(x => x[0]).sort(), ['On my way', 'three', 'two']);
  assert.ok(!JSON.stringify(w.log).match(/206|555|On my way|three/), 'the record of what Golem did has no words and no numbers'); const again = new Messages({ helper: w.h, store: { get: () => ({ messages: [{ id: '1', key: 'a:' + MAYA, mine: true, state: 'sending', at: 1, text: 'x' }] }), set() {} }, audit: { add() {} } }); assert.equal(again.doc.messages[0].state, 'unsure', 'Golem was closed in the middle');
});
test('messages: says what stands in the way and comes back by itself', async t => {
  let held = false; const w = world(t, { held: () => held }); w.h.fail.connect = said(0x43); w.m.start(); await until(() => w.m.status === 'asks', 'the switch on the iPhone'); w.h.fail.connect = new Error('unreachable'); await until(() => w.m.status === 'away', 'away'); w.h.fail.phonelink = () => 1; await until(() => w.m.status === 'busy', 'Phone Link'); w.h.fail.hello = () => ({ bluetooth: 'off' }); await until(() => w.m.status === 'btoff', 'Bluetooth off'); w.h.fail.hello = () => ({ bluetooth: 'none' }); await until(() => w.m.status === 'nobt', 'no Bluetooth');
  w.h.fail = {}; await until(() => w.m.status === 'on', 'on'); w.h.fail.list = new Error('ended'); await until(() => w.m.status === 'away', 'a dropped line'); w.h.fail = {}; await until(() => w.m.status === 'on', 'on again'); held = true; await until(() => w.m.status === 'paused', 'paused'); assert.equal(w.h.proc, null, 'a paused Golem lets the iPhone go'); await assert.rejects(w.m.send({ to: MAYA, text: 'x' }), /paused/); held = false; await until(() => w.m.status === 'on', 'resumed');
  w.m.turnOn(false); await until(() => w.h.proc === null, 'off'); assert.equal(w.m.status, 'off'); const n = w.h.calls.filter(c => c === 'connect').length; await wait(60); assert.equal(w.h.calls.filter(c => c === 'connect').length, n);
});
test('messages: the way a real iPhone did it: no at first, then its messages, and the group names only after some asking', async t => {
  const w = world(t); let notes = 0; w.h.fail.connect = said(0x43); w.h.fail.notes = () => { if (++notes < 3) throw said(0, 'The phone does not share its notifications with this PC (Unreachable).'); return {}; }; w.h.put(MAYA, 'hello', 9000, { read: true }); w.m.start(); await until(() => w.m.status === 'asks', 'the switch'); assert.equal(notes, 0); w.h.fail.connect = null; await until(() => w.m.status === 'on' && w.m.doc.imported, 'the messages'); await until(() => notes === 3, 'asking again'); await wait(80); assert.equal(notes, 3, 'and no more once it answers'); assert.equal(w.m.status, 'on');
});
test('messages: tells about a new one as much as the owner chose, and forgets everything', async t => {
  const w = world(t); w.m.start(); await w.on(); w.h.put(MAYA, 'secret plan', 5, { name: 'Maya Test' }); const n = await until(() => w.told[0], 'the alert'); assert.equal(n.title, 'Maya Test'); assert.ok(!JSON.stringify(n).includes('secret')); assert.equal(n.open, 'messages/' + encodeURIComponent('a:' + MAYA)); w.m.change({ alerts: 'text' }); w.h.put(MAYA, 'second one', 4); assert.match((await until(() => w.told[1], 'the second')).body, /second one/); w.m.change({ alerts: 'off' }); w.h.put(MAYA, 'third', 3); await until(() => w.m.view().total === 3, 'the third'); await wait(50); assert.equal(w.told.length, 2);
  await w.m.read('a:' + MAYA); assert.equal(w.m.unread(), 0); assert.equal(w.h.seen.length, 0, 'the iPhone hears nothing about it'); w.m.change({ markRead: true }); w.h.put(MAYA, 'fourth', 2); await until(() => w.m.unread() === 1, 'the fourth'); await w.m.read('a:' + MAYA); assert.equal(w.h.seen.length, 1);
  w.m.name('a:' + MAYA, 'Best friend'); assert.equal(w.m.view().threads[0].title, 'Best friend'); w.m.forget(); assert.equal(w.kept.has('imessage'), false); await wait(60); assert.equal(w.m.view().total, 0); assert.equal(w.m.view().settings.on, false);
});
test('messages: pairing goes one step at a time, survives a no, and ends in a working line', async t => {
  const w = world(t, { doc: { on: false, phone: null } }); w.m.start(); assert.equal(w.m.status, 'off'); assert.equal(w.m.view().guide, null); await w.m.pair('start'); assert.deepEqual(w.m.view().guide, { step: 'look', more: '' }); w.h.emit('guide', { step: 'pin', more: '123456' }); assert.deepEqual(w.m.view().guide, { step: 'pin', more: '123456' }); const asked = []; w.h.fail.guide_next = a => { asked.push(a.yes); return {}; }; await w.m.pair('no'); await w.m.pair('next'); assert.deepEqual(asked, [false, true]);
  w.h.emit('guide', { step: 'end', more: '' }); assert.equal(w.m.view().guide, null); await until(() => w.h.proc === null, 'a stopped helper'); await w.m.pair('start'); w.h.emit('guide', { step: 'ready', more: 'one', name: 'Test iPhone' }); assert.equal(w.m.view().settings.phone, 'Test iPhone'); await w.on(); await w.m.pair('start'); assert.equal(w.h.proc !== null, true); w.h.emit('guide', { step: 'end', more: '' }); await until(() => w.m.status === 'on', 'back to the old line after a stop'); w.h.emit('gone'); assert.equal(w.m.view().guide, null);
});
test('messages: per-chat retention timers, after-viewing expiry, and saved-in-chat pins', async t => {
  const w = world(t); w.h.put(MAYA, 'Two days ago', 48 * 3600, { read: true }); w.h.put(MAYA, 'Keep this address', 47 * 3600, { read: true }); w.h.put(MAYA, 'Ten minutes ago', 600, { read: true });
  w.h.put(SAM, 'Read once and vanish', 120, { read: false });
  w.m.start(); await w.on(); await until(() => w.m.doc.imported, 'imported');
  assert.equal(w.m.thread('a:' + MAYA).messages.length, 3);
  const pinnedId = w.m.thread('a:' + MAYA).messages.find(x => x.text === 'Keep this address').id;
  assert.equal(w.m.keepMessage(pinnedId), true);
  // Switching Maya's chat to 24h removes the unpinned 48h message, keeps the pinned one and the 10m one, and pull() never re-imports the expired one.
  const th = w.m.setKeep('a:' + MAYA, '24h');
  assert.equal(th.keep, '24h');
  assert.deepEqual(th.messages.map(x => [x.text, x.kept]), [['Keep this address', true], ['Ten minutes ago', false]]);
  await wait(60);
  assert.deepEqual(w.m.thread('a:' + MAYA).messages.map(x => x.text), ['Keep this address', 'Ten minutes ago'], 'expired text is not pulled back from the iPhone');
  // Sam's chat is set to "after viewing": visible while open and read, cleared once the owner leaves the chat.
  w.m.setKeep('a:' + SAM, 'view');
  await w.m.read('a:' + SAM);
  assert.equal(w.m.thread('a:' + SAM).messages.length, 1, 'still shown while viewing');
  w.m.leave('a:' + SAM);
  assert.deepEqual(w.m.thread('a:' + SAM).messages, [], 'gone after leaving');
  assert.equal(w.m.view().threads.find(x => x.key === 'a:' + SAM).last.expired, true, 'chat row remains as Opened in the feed');
});
test('messages: contact names sync from Bluetooth PBAP, vCard, CSV and Windows Contacts without leaking to the log', async t => {
  assert.deepEqual(parseContacts('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Maya Okafor\r\nitem1.TEL;type=CELL:(206) 555-0101\r\nEMAIL:Maya@Example.com\r\nEND:VCARD\r\n'), [
    { address: MAYA, name: 'Maya Okafor' }, { address: 'maya@example.com', name: 'Maya Okafor' }
  ]);
  assert.deepEqual(parseContacts('First Name,Last Name,Mobile Phone,E-mail Address\r\nSam,Rivera,206-555-0102,sam@example.com\r\n'), [
    { address: SAM, name: 'Sam Rivera' }, { address: 'sam@example.com', name: 'Sam Rivera' }
  ]);
  assert.deepEqual(parseContacts('<c:contact><c:FormattedName>Jo &amp; Co</c:FormattedName><c:Number>+1 206 555 0104</c:Number></c:contact>'), [
    { address: '+12065550104', name: 'Jo & Co' }
  ]);
  const w = world(t); w.h.put(MAYA, 'Hey!', 30); w.h.put(SAM, 'Ready?', 20);
  w.h.fail.contacts = () => [{ name: 'Maya Okafor', values: ['(206) 555-0101'] }];
  w.m.start(); await w.on(); await until(() => w.m.contactsAsked && w.m.view().contactsCount === 1, 'auto Bluetooth contact sync');
  assert.equal(w.m.view().threads.find(x => x.key === 'a:' + MAYA).title, 'Maya Okafor');
  const imp = w.m.importContacts('Name,Phone\nSam Rivera,206-555-0102\n');
  assert.deepEqual([imp.found, imp.total], [1, 2]);
  assert.equal(w.m.view().threads.find(x => x.key === 'a:' + SAM).title, 'Sam Rivera');
  // A nickname set by hand in Golem overrides the synced contact name, and clearing it falls back to the synced contact name.
  w.m.name('a:' + MAYA, 'Captain Maya');
  assert.equal(w.m.thread('a:' + MAYA).title, 'Captain Maya');
  w.m.name('a:' + MAYA, '');
  assert.equal(w.m.thread('a:' + MAYA).title, 'Maya Okafor');
  assert.ok(!JSON.stringify(w.log).match(/Maya|Sam|206|555/), 'no contact name or number in the activity log');
  await w.m.syncContacts({ source: 'clear' });
  assert.equal(w.m.view().contactsCount, 0);
});
test('messages: no AI gets them, and nobody but the owner sends', () => {
  const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.(cjs|js)$/.test(f)) files.push(f); } })(path.join(ROOT, 'src'));
  // The book and the object are named in these places only. A new one has to be looked at by a person first.
  const at = rx => files.filter(f => rx.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(path.join(ROOT, 'src'), f).replace(/\\/g, '/')).sort(); assert.deepEqual(at(/['"`]imessage['"`]/), ['main/core/backup.cjs', 'main/messages/messages.cjs']); assert.deepEqual(at(/core\.messages\b/), ['main/messages/install.cjs']); assert.deepEqual(at(/messages:(get|thread|find|send|log)/), ['main/core/frozen.cjs', 'main/home/hands.cjs', 'main/messages/install.cjs', 'main/preload.cjs', 'renderer/shell/js/messages.js']);
  const own = fs.readFileSync(path.join(ROOT, 'src/main/messages/install.cjs'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/main/messages/messages.cjs'), 'utf8'); assert.doesNotMatch(own.replace(/^\s*\/\/.*$/gm, ''), /actions\.add|core\.ai|fetch\(|notices|memory|https?:/);
  const known = [.../CHANNELS = new Set\(\[([\s\S]*?)\]\)/.exec(fs.readFileSync(path.join(ROOT, 'src/main/preload.cjs'), 'utf8'))[1].matchAll(/'(messages:[\w-]+)'/g)].map(m => m[1]); assert.ok(known.length > 10); for (const c of known) assert.equal(rule({ yes: true }, c, {}), /:(get|thread|find)$/.test(c) ? 'free' : 'never', c);
});
