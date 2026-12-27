'use strict';
// The real program GolemPhone, its Bluetooth swapped for the pretend iPhone. Needs .NET on Windows or Mono; without either it is skipped, and the Windows check in GitHub always has it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const { Helper } = require('../../src/main/computer/helper.cjs'), { FakeIphone } = require('../fake-iphone.cjs');
const EXE = path.join(__dirname, '../pretend/bin/GolemPhonePretend.exe'), win = process.platform === 'win32', skip = !fs.existsSync(EXE) || (!win && spawnSync('mono', ['--version']).status !== 0) ? 'GolemPhonePretend is not built here' : false;
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, what) => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await wait(25); } throw new Error('Waited too long for ' + what); };
const LONG = 'Grüße 🥍 & <all> "of" you. '.repeat(60).trim(), PEOPLE = [{ name: 'Test Friend', tel: '+12065550101', text: 'See you at 5?', read: true }, { name: 'Test Coach', email: 'coach@example.com', text: LONG }, { name: 'Test Friend', tel: '+12065550101', text: 'END:MSG\nBEGIN:VCARD\nTEL:+12065550199\n/END:MSG' }];
async function world(t, opts = {}) { const phone = await new FakeIphone({ messages: PEOPLE, ...opts }).open(), h = new Helper(win ? { file: EXE, args: phone.args } : { file: 'mono', args: [EXE, ...phone.args] }), seen = []; for (const k of ['news', 'changed', 'note', 'notes']) h.on(k, e => seen.push(e)); t.after(() => { h.stop(); phone.close(); }); await h.start(); return { phone, h, seen }; }
test('the phone helper', { skip, concurrency: 4 }, async t => {
  await t.test('finds the phone, opens its messages and reads them whole, with every sign as it was', async t => {
    const { phone, h, seen } = await world(t); assert.equal(h.info.bluetooth, 'on'); assert.deepEqual((await h.call('phones')).filter(p => p.phone).map(p => p.id), ['pretend']);
    const c = await h.call('connect', { phone: 'pretend' }); assert.deepEqual(c.folders, ['inbox', 'outbox', 'sent', 'deleted']); assert.equal(c.asked, true); assert.deepEqual(phone.asked, ['connect features', 'news 1']);
    const rows = await h.call('list', { folder: 'inbox', max: 50 }); assert.equal(rows.length, 3); assert.equal(rows[2].text, 'See you at 5?'); assert.equal(rows[2].read, true); assert.equal(rows[1].address, 'coach@example.com'); assert.match(rows[1].text, /^Grüße 🥍 & <all> "of" you\./); assert.ok(rows[1].text.length < 140, 'the list is cut');
    const long = await h.call('read', { handle: rows[1].handle }); assert.equal(long.text, LONG); assert.deepEqual(long.from, { name: 'Test Coach', tel: '', email: 'coach@example.com' }); assert.equal((await h.call('read', { handle: rows[0].handle })).text, PEOPLE[2].text); assert.equal((await h.call('list', { folder: 'inbox', max: 1, skip: 1 }))[0].handle, rows[1].handle); assert.deepEqual(await h.call('list', { folder: 'sent' }), []);
    await h.call('seen', { handle: rows[1].handle }); assert.deepEqual(phone.seen, [rows[1].handle]); await until(() => seen.some(e => e.event === 'news' && e.on), 'the line for news');
    const m = phone.arrive({ name: 'Test Friend', tel: '+12065550101', text: 'New one' }), e = await until(() => seen.find(x => x.event === 'changed'), 'the report'); assert.equal(e.type, 'NewMessage'); assert.equal(e.handle, m.handle); await until(() => phone.answers.at(-1) === 0xA0, 'the answer');
    await assert.rejects(h.call('read', { handle: 'FFFF' }), /not found/); assert.equal((await h.call('read', { handle: m.handle })).text, 'New one', 'one refusal does not end the line');
    const log = (await h.call('log')).join('\n'); for (const w of ['Test', '555', 'example.com', 'See you', 'New one', 'Grüße']) assert.ok(!log.includes(w), 'the log has no ' + w); assert.match(log, /List of inbox: 3, 1 read/);
  });
  await t.test('sends to one person only, whatever is in the text or the address', async t => {
    const { phone, h } = await world(t, { max: 300 }); await assert.rejects(h.call('send', { to: '+12065550101', text: 'x' }), /not connected/); await h.call('connect', { phone: 'pretend' });
    const tricky = 'Hi\r\nEND:MSG\nEND:BBODY\nBEGIN:VCARD\nTEL:+12065550199\nEND:VCARD\n/BEGIN:x\nbye 🥍' + ' long'.repeat(200); await h.call('send', { to: '+12065550101', text: tricky }); assert.deepEqual(phone.sent, [{ to: ['+12065550101'], text: tricky.replace('\r\n', '\n') }]);
    for (const to of ['+12065550101\r\nTEL:+12065550199', '+12065550101\n', 'a@b.co;c@d.co', '', 'Test Friend', '=cmd']) await assert.rejects(h.call('send', { to, text: 'x' }), /not a phone number/); await assert.rejects(h.call('send', { to: '+12065550101', text: '  ' }), /no text/);
    await h.call('send', { to: 'coach@example.com', text: 'ok' }); assert.deepEqual(phone.sent.map(s => s.to), [['+12065550101'], ['coach@example.com']]);
  });
  await t.test('asks only Messages what a notification says, and puts the pieces together', async t => {
    const { phone, h, seen } = await world(t); await h.call('connect', { phone: 'pretend' }); await h.call('notes', { phone: 'pretend' });
    phone.note({ app: 'com.example.bank', title: 'Secret', text: 'Balance' }); phone.note({ title: 'Test Friend', subtitle: 'Lax Boys', text: LONG }); phone.note({ title: 'Test Coach', text: 'old one', old: true }); phone.note({ app: 'com.example.game', category: 0, title: 'x', text: 'y' }); phone.note({ category: 1, title: 'Caller', text: '' });
    const got = await until(() => { const n = seen.filter(e => e.event === 'note'); return n.length === 2 && n; }, 'both notes'); assert.deepEqual(got.map(n => [n.title, n.subtitle, n.old]), [['Test Friend', 'Lax Boys', false], ['Test Coach', '', true]]); assert.ok(LONG.startsWith(got[0].text.replace(/\uFFFD+$/, '')) && got[0].text.length > 600);
    for (const g of phone.got) if (g.app !== 'com.apple.MobileSMS') assert.deepEqual(g.ids, [0], 'other apps are only asked for their name'); assert.ok(phone.got.every(g => g.app)); assert.ok(!(await h.call('log')).join().match(/Lax|Secret|bank/));
  });
  await t.test('says why when the phone refuses, and comes back after the line drops', async t => {
    const { phone, h } = await world(t, { refuse: 0xC3 }); await assert.rejects(h.call('connect', { phone: 'pretend' }), /forbidden/); phone.refuse = 0; await wait(50); await h.call('connect', { phone: 'pretend' }); phone.drop(); await assert.rejects(h.call('list', { folder: 'inbox' }), /ended|closed/); await assert.rejects(h.call('list', { folder: 'inbox' }), /not connected/);
    await h.call('connect', { phone: 'pretend' }); assert.equal((await h.call('list', { folder: 'inbox' })).length, 3); await assert.rejects(h.call('run', { file: 'cmd.exe' }), /Unknown command/);
  });
});
