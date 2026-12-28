'use strict';
// How agents write to the owner: the answer in italics, the next steps in bold, and no signs where nobody can see them.
const test = require('node:test'), assert = require('node:assert/strict'), { form, plain, dress, SHOWN, SMALL, PLAIN } = require('../../src/main/ai/style.cjs'), { build, use } = require('./crew-world.cjs');
const { parseHTML } = require('linkedom'), path = require('node:path'), { pathToFileURL } = require('node:url');
const lib = () => { const w = parseHTML('<html><body></body></html>'); globalThis.document = w.document; globalThis.Node = w.Node; return import(pathToFileURL(path.join(__dirname, '../../src/renderer/shell/js/lib.js')).href); };
const which = q => ['shown', 'plain'].find(k => q.includes(form(k))) || (q.includes(form('')) ? '' : 'none');

test('the rule is short, and there is one of it', () => { assert.ok(SHOWN.length < 1100, String(SHOWN.length)); assert.ok(SMALL.length < 420, String(SMALL.length)); assert.equal(form('shown', true), SMALL); assert.equal(form('', true), ''); assert.equal(form('plain', true), PLAIN); });

test('plain text has no signs left, and keeps the stars and lines that mean something', () => {
  for (const [from, to] of [
    ['*It is due Friday.* **Hand it in today.**', 'It is due Friday. Hand it in today.'], ['***Both***', 'Both'], ['*The answer is **42***', 'The answer is 42'], ['*Over\ntwo lines*', 'Over\ntwo lines'], ['## Today\n* Math\n* *Poem*\n- **French**', 'Today\n- Math\n- Poem\n- French'],
    ['2 * 3 * 4 = 24', '2 * 3 * 4 = 24'], ['2*3*4', '2*3*4'], ['my_file_name and _yes_', 'my_file_name and yes'], ['Open https://example.com/a_b_c_d now', 'Open https://example.com/a_b_c_d now'], ['*See https://example.com/x*', 'See https://example.com/x'], ['Type `**x**` there', 'Type **x** there'], ['```js\nlet a = b * c * d;\n```', 'let a = b * c * d;'], ['', ''], [undefined, '']
  ]) assert.equal(plain(from), to);
});

test('for the small models on this PC, Golem sets the signs itself', async () => {
  const LAPTOP = 'My laptop is out of space. What do I have to do now?';
  for (const [asked, from, to] of [
    ['When is my dentist appointment?', 'Your dentist appointment is on **2026-12-31 at 15:15** (3:15 p.m.). *Found in your tasks list.*', '*Your dentist appointment is on 2026-12-31 at 15:15 (3:15 p.m.).* Found in your tasks list.'],
    ['What is due this week?', 'From your overview:\n\n- **Algebra packet**, due 2026-12-29\n- **Poetry portfolio**, due 2027-01-01\n\nThe **packet** comes first.', 'From your overview:\n\n- *Algebra packet, due 2026-12-29*\n- *Poetry portfolio, due 2027-01-01*\n\nThe packet comes first.'],
    ['What is my coach called?', "*Golem, that's Coach Rivera.* **Next step:** Want me to write an email?", "*That's Coach Rivera.* Next step: Want me to write an email?"], ['What grade did I get?', "Let me see. I don't have any record of that grade.", "Let me see. *I don't have any record of that grade.*"],
    ['Hey, how are you?', "Not much, *just* running. **What's up?**", "Not much, just running. What's up?"], ['Thanks!', 'Glad to help. Let me know if you need anything else.', 'Glad to help. Let me know if you need anything else.'],
    [LAPTOP, 'Your laptop is full. You need to empty the Recycle Bin. Let me know if you want help.', '*Your laptop is full.* **You need to empty the Recycle Bin.** Let me know if you want help.'], [LAPTOP, 'You need to free up space:\n1. Empty the Recycle Bin.\n2. Uninstall apps you do not use.\n3. The Downloads folder is often big.', 'You need to free up space:\n1. **Empty the Recycle Bin.**\n2. **Uninstall apps you do not use.**\n3. The Downloads folder is often big.'],
    ['What is due tomorrow?', 'The algebra packet is due. You need to hand it in on Canvas.', '*The algebra packet is due.* **You need to hand it in on Canvas.**'], ['Is 5 * 3 more than 12?', 'Yes, 5 * 3 = 15.', 'Yes, 5 * 3 = 15.'], ['What is 2+2', '4', '*4*'], ['Write a function', '```js\na**b;\n```', '```js\na**b;\n```'], ['Write an essay', '# Sleep\n\n**Sleep** matters.', '# Sleep\n\n**Sleep** matters.'], ['Hi', '', '']
  ]) assert.equal(dress(from, asked), to, from);
  const t = Date.now(); for (const x of ['a. '.repeat(499), '*'.repeat(1500), '- '.repeat(700), ' '.repeat(1499) + 'x', 'hey '.repeat(300)]) dress(x, x.repeat(5)); assert.ok(Date.now() - t < 1500, 'odd text does not hold Golem up');
  // Only offline, only where the owner reads it, and not when the owner wants it another way.
  const w = await build({ agents: ['writer'], turn: async () => ({ text: 'The **capital** is Paris.' }) }), { core } = w, ask = async more => (await core.chats.send({ text: 'What is the capital of France?', ...more }).done).text; assert.equal(await ask(), 'The **capital** is Paris.');
  Object.defineProperty(core.ai, 'offline', { value: true, configurable: true }); assert.equal(await ask(), '*The capital is Paris.*'); assert.equal(await ask({ kept: true, isPrivate: true }), 'The capital is Paris.');
  core.memory.add('Never use italics', { kind: 'system' }); assert.equal(await ask(), 'The **capital** is Paris.');
});

test('italics and bold show in every place an answer can have them', async () => {
  const { markdown } = await lib(), html = (t, live) => markdown(t, live).innerHTML.replace(/ (title|rel|target)="[^"]*"/g, '');
  for (const [from, to] of [
    ['*Yes.* Then **do this**.', '<p><em>Yes.</em> Then <strong>do this</strong>.</p>'], ['*The answer is **42***', '<p><em>The answer is <strong>42</strong></em></p>'], ['**Do *this***', '<p><strong>Do <em>this</em></strong></p>'], ['***Both***', '<p><em><strong>Both</strong></em></p>'],
    ['*It is due\non Friday.*', '<p><em>It is due<br>on Friday.</em></p>'], ['- *Math*, Friday\n- **Hand in the poem**', '<ul><li><em>Math</em>, Friday</li><li><strong>Hand in the poem</strong></li></ul>'], ['1. **Open Canvas.**\n   *Then* wait', '<ol><li><strong>Open Canvas.</strong><br><em>Then</em> wait</li></ol>'],
    ['*Use `a*b` here*', '<p><em>Use <code>a*b</code> here</em></p>'], ['*See [the page](https://example.com/a_b_c)*', '<p><em>See <a href="https://example.com/a_b_c">the page</a></em></p>'], ['**Go to https://example.com/x**', '<p><strong>Go to <a href="https://example.com/x">example.com</a></strong></p>'],
    ['**Note: **text', '<p><strong>Note:</strong> text</p>'], ['*so**', '<p><em>so</em></p>'], ['**so*', '<p><em>so</em></p>'], ['> *q*', '<blockquote><em>q</em></blockquote>'], ['~~old~~', '<p><s>old</s></p>'],
    ['2*3*4 and 5 * 6 * 7', '<p>2*3*4 and 5 * 6 * 7</p>'], ['x**2 + y**2', '<p>x**2 + y**2</p>'], ['a_file_name, __init__', '<p>a_file_name, __init__</p>'], ['one *star', '<p>one *star</p>'], ['*<b>x</b>*', '<p><em>&lt;b&gt;x&lt;/b&gt;</em></p>']
  ]) assert.equal(html(from), to, from);
  // While it is written, no star is ever seen, and what has begun looks right at once.
  const all = '*It is due Friday, 80% done.* **Open the packet** and finish `a` first.\n\n- *One*\n- **Two **\n\n***Three***'; for (let i = 1; i <= all.length; i++) assert.ok(!markdown(all.slice(0, i), true).textContent.replace(/^- ?$/m, '').includes('*'), JSON.stringify(all.slice(0, i)));
  assert.equal(html('*It is du', true), '<p><em>It is du</em></p>'); assert.equal(html('*Due.* **Open th', true), '<p><em>Due.</em> <strong>Open th</strong></p>'); assert.equal(html('*Loose\n\nThe end', true), '<p>*Loose</p><p>The end</p>');
  const t = Date.now(); markdown('*a '.repeat(20000) + 'b* '.repeat(20000)); assert.ok(Date.now() - t < 3000, 'odd text does not hold the window up');
});

test('the owner gets the rule everywhere in Golem, and what agents hand to each other stays as it was', async () => {
  const seen = [], w = await build({ agents: ['writer', 'planner'], turn: async (q, talk) => { seen.push([q, which(talk[0].content), talk[0].content.match(/In this conversation you are "([^"]+)"/)?.[1] || 'High John']); return /ask Titan/.test(q) && talk.at(-1).role === 'user' ? use('ask_lead', { team: 'development', question: 'How is the app going?' }) : { text: '*Fine.* Read `a*b`.' }; } }), { core } = w, last = () => seen.at(-1).slice(1);
  await core.chats.send({ text: 'How is my week?' }).done; assert.deepEqual(last(), ['shown', 'High John']); await core.chats.send({ text: 'Hello', isPrivate: true }).done; assert.deepEqual(last(), ['shown', 'High John']); await core.chats.send({ text: 'Hello', agent: 'coach' }).done; assert.deepEqual(last(), ['shown', 'Tutor bot']);
  const { id } = await w.call('groupchat:new'); for (const [to, name] of [['', 'Chronos'], ['orchestrator', 'Apollo'], ['titan', 'Titan'], ['golem', 'High John']]) { await w.call('groupchat:say', { id, text: 'What is possible?', ...(to ? { to } : {}) }); await w.idle(); assert.deepEqual(last(), ['shown', name]); }
  // A lead that High John asks tells him, and he tells the owner.
  await core.chats.send({ text: 'Please ask Titan' }).done; assert.deepEqual(seen.slice(-3).map(x => x.slice(1)), [['shown', 'High John'], ['plain', 'Titan'], ['shown', 'High John']]);
  // Two parts go to the lead, whose summary the owner reads. A single part is what the owner reads.
  const p = await w.project(); const parts = seen.slice(-3).map(x => x.slice(1)); assert.deepEqual(parts, [['', 'Writer'], ['', 'Planner'], ['shown', 'Apollo']]); assert.equal(core.team.project(p.id).result, '*Fine.* Read `a*b`.');
  core.ai.json = async () => ({ tasks: [{ title: 'Only one', agent: 'writer', brief: 'Do it' }] }); await w.project('Small'); assert.deepEqual(last(), ['shown', 'Writer']);
  // Texts, email and calls: another rule, and no sign gets through whatever the AI writes.
  for (const more of [{ kept: true, isPrivate: true }, { mail: true }, { kept: true, isPrivate: true, texted: { school: true } }]) { const r = await core.chats.send({ text: 'Hello', ...more }).done; assert.equal(last()[0], 'plain'); assert.equal(r.text, 'Fine. Read a*b.'); }
  // The owner's own instructions come after the rule, so they win.
  core.memory.add('Never use italics', { kind: 'system' }); let all = ''; core.ai.chat = async talk => { all = talk[0].content; return { text: 'ok', toolCalls: [] }; }; await core.chats.send({ text: 'Hello' }).done; assert.ok(all.indexOf(SHOWN) > 0 && all.indexOf('Never use italics') > all.indexOf(SHOWN)); assert.ok(!core.chats.system().includes(SHOWN), 'a draft or a plan of tasks does not get it');
});
