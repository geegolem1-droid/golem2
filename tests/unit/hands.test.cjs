'use strict';
// High John's hands on a voice call: what he may do by himself, what waits for a spoken yes, and what is never his.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url'), { Hands, TOOLS, FREE, NEVER, GRAVE, rule, clear, look, sections } = require('../../src/main/home/hands.cjs'), { READ } = require('../../src/main/core/frozen.cjs');
const ROOT = path.join(__dirname, '../..'), find = () => import(pathToFileURL(path.join(ROOT, 'src/renderer/shell/js/john-find.js')));
// A window that answers at once. controls: what find-control says for each name.
function world(controls = {}, more = {}) {
  let t = 1000; const sent = [], told = [], hands = new Hands({ core: { audit: { add() {} } }, now: () => t, late: 20, wait: 300, tell: (c, x) => told.push(x), send: (type, m) => { sent.push(m); if (!m.id) return; const r = m.do === 'find-control' ? { ...controls[m.what] } : more[m.do] ? more[m.do](m) : { text: 'Page: Test.' }; queueMicrotask(() => hands.done(m.id, r)); } });
  const c = {}, run = (name, a) => hands.run(c, name, a, () => {}), asks = q => { hands.spoke(c, q); hands.turned(c); }, pressed = () => sent.filter(m => m.do === 'press' || m.do === 'fill').length; return { hands, c, run, asks, sent, told, pressed, says: x => hands.heard(c, x), pass: ms => { t += ms; } };
}
const del = { key: 'k1', label: 'Delete', near: 'History essay', at: 'creations', danger: true }, save = { key: 'k2', label: 'Save', near: 'Eshu', at: 'group/agents/eshu' };

test('hands: a delete waits for a yes that was said after the question, and the yes counts once', async () => {
  const w = world({ Delete: del }); w.says('Delete it, yes please.'); let r = await w.run('press', { what: 'Delete' }); assert.match(r, /NOT DONE YET.*"Delete", at "History essay"/); assert.equal(w.pressed(), 0); assert.ok(w.sent.some(m => m.do === 'wait'));
  w.says(' yes'); r = await w.run('press', { what: 'Delete' }); assert.match(r, /NOT DONE/, 'said before he asked'); assert.equal(w.pressed(), 0);
  w.asks('Should I delete your history essay?'); r = await w.run('press', { what: 'Delete' }); assert.match(r, /NOT DONE/, 'nobody answered'); w.asks('Should I delete your history essay?'); w.says('Yeah,'); w.says(' go ahead.'); r = await w.run('press', { what: 'Delete' }); assert.match(r, /Done/); assert.equal(w.pressed(), 1);
  r = await w.run('press', { what: 'Delete' }); assert.match(r, /NOT DONE/, 'the next one asks again'); assert.equal(w.pressed(), 1);
});
test('hands: a no, a question back and a yes for something else do not count', async () => {
  for (const no of ['No.', 'Wait, no', 'yes, but not that one', 'okay, what does that do?', 'hmm', 'not sure']) { const w = world({ Delete: del }); await w.run('press', { what: 'Delete' }); w.asks('Delete the history essay?'); w.says(no); assert.match(await w.run('press', { what: 'Delete' }), /NOT DONE/, no); assert.equal(w.pressed(), 0, no); }
  const w = world({ Delete: del, Other: { ...del, key: 'k3', near: 'Lab report' } }); await w.run('press', { what: 'Delete' }); w.asks('Delete the history essay?'); w.says('Yes'); assert.match(await w.run('press', { what: 'Other' }), /NOT DONE.*Lab report/); assert.equal(w.pressed(), 0);
  const l = world({ Delete: del }); await l.run('press', { what: 'Delete' }); l.asks('Delete it?'); l.pass(100000); l.says('yes'); assert.match(await l.run('press', { what: 'Delete' }), /NOT DONE/, 'too long ago');
});
test('hands: a yes that arrives a moment late counts, and so does one to a question he put before he used the button', async () => {
  const w = world({ Delete: del }); await w.run('press', { what: 'Delete' }); w.asks('Delete the history essay?'); const r = w.run('press', { what: 'Delete' }); setTimeout(() => w.says('Yes'), 5); assert.match(await r, /Done/);
  const v = world({ Delete: del }); v.asks('Should I delete the history essay?'); v.says('yes'); assert.match(await v.run('press', { what: 'Delete' }), /Done/);
  const x = world({ Delete: del }); x.asks('Should I refresh the page?'); x.says('yes'); assert.match(await x.run('press', { what: 'Delete' }), /NOT DONE/, 'he asked about something else');
});
test('hands: one yes covers the small window that asks the same again, and nothing else', async () => {
  const w = world({ Delete: del, sure: { ...del, key: 'k4', near: '', dialog: true }, Send: { key: 'k5', label: 'Send', at: 'creations', dialog: true } }); await w.run('press', { what: 'Delete' }); w.asks('Delete the history essay?'); w.says('yes'); await w.run('press', { what: 'Delete' }); assert.match(await w.run('press', { what: 'Send' }), /NOT DONE/); assert.match(await w.run('press', { what: 'sure' }), /Done/); assert.match(await w.run('press', { what: 'sure' }), /NOT DONE/);
});
test('hands: what a button really does is checked again at every channel, and an unknown one asks', async () => {
  let w; const held = {}; const during = channel => ({ press: () => { try { w.hands.guard(channel, {}); held[channel] = false; } catch { held[channel] = true; } return { text: 'x' }; } });
  w = world({ Save: save }, during('lockers:set')); assert.match(await w.run('press', { what: 'Save' }), /NOT DONE.*"Save"/); assert.ok(held['lockers:set']); w.asks('Should I save that for Eshu?'); w.says('Yes.'); assert.match(await w.run('press', { what: 'Save' }), /Done/); assert.equal(held['lockers:set'], false);
  w = world({ Save: save }, during('something:new')); assert.match(await w.run('press', { what: 'Save' }), /NOT DONE/); w = world({ Save: save }, during('school:tick')); assert.match(await w.run('press', { what: 'Save' }), /Done/); w = world({ Save: save }, during('ai:key')); assert.match(await w.run('press', { what: 'Save' }), /by hand/); w.asks('Should I save it?'); w.says('yes'); assert.match(await w.run('press', { what: 'Save' }), /by hand/, 'no yes opens it');
  w = world({ Save: save }); await w.run('press', { what: 'Save' }); assert.throws(() => w.hands.guard('chats:delete', {}), /asks you/, 'also a moment later'); assert.match(w.told[0], /held that back/); w.hands.guard('john:sound'); w.hands.mine(); w.hands.guard('chats:delete', {});
  w = world({ Save: save }); await w.run('press', { what: 'Save' }); w.pass(4100); w.hands.guard('chats:delete', {});
});
test('hands: what waits, what is free and what is never his', () => {
  const c = { mine: 'can you open youtube for me' }, dirty = { ...c, tainted: true }; for (const x of ['approvals:answer', 'sentry:unlock', 'sentry:pin', 'ai:key', 'texts:setup', 'computer:start', 'windows:open']) assert.equal(rule(c, x), 'never', x); for (const x of ['mail:send-draft', 'chats:send', 'chats:delete', 'packs:install', 'updates:restart', 'permissions:level', 'browser:end', 'anansi:open', 'undo:run', 'memory:add', 'john-memory:set', 'groupchat:say']) assert.equal(rule(c, x), 'ask', x); for (const x of ['school:get', 'school:tick', 'computer:stop']) assert.equal(rule(c, x), 'free', x);
  assert.equal(rule(c, 'prefs:set', { theme: 'light' }), 'free'); assert.equal(rule(c, 'prefs:set', { theme: 'light', keepRunning: false }), 'ask'); assert.equal(rule(c, 'mail:mark', { do: 'star' }), 'free'); assert.equal(rule(c, 'mail:mark', { do: 'trash' }), 'ask'); assert.equal(rule(c, 'planner:do', { do: 'cancel' }), 'ask');
  assert.equal(rule(c, 'browser:navigate', { url: 'https://evil.example/x' }), 'free'); assert.equal(rule(dirty, 'browser:navigate', { url: 'https://evil.example/?q=secret' }), 'ask'); assert.equal(rule(dirty, 'browser:navigate', { url: 'https://www.youtube.com/' }), 'free'); assert.equal(rule(dirty, 'browser:navigate', { url: 'https://www.google.com/search?q=youtube' }), 'free'); assert.equal(rule(dirty, 'browser:navigate', { url: 'https://www.google.com/search?q=her+address' }), 'ask');
  assert.equal(rule(c, 'app:open', {}, 'school'), 'free'); assert.equal(rule(c, 'app:open', {}, 'email/open/a/b'), 'ask');
  for (const t of ['Delete', 'Send', 'Yes, delete', 'Remove plugin', 'Publish', 'Always allow', 'Install', 'Update now', 'Pay now', 'Sign out', 'Start Athena', 'Start Anansi', 'Pause Golem']) assert.ok(GRAVE.test(t), t); for (const t of ['Add assignment', 'Open', 'Planner', 'Reply', 'Cancel', 'Sending', 'Postcards', 'Allowed sites', 'Save']) assert.ok(!GRAVE.test(t), t);
  for (const [t, v] of [['Yes.', 'yes'], ['Oui, vas-y', 'yes'], ['Sí', 'yes'], ['Don’t', 'no'], ['nope', 'no'], ['yes, actually wait', 'no'], ['mm', ''], ['okay why', '']]) assert.equal(clear(t), v, t);
});
test('hands: the lists name channels that exist, and every key or password channel is out of his reach', () => {
  const known = [.../CHANNELS = new Set\(\[([\s\S]*?)\]\)/.exec(fs.readFileSync(path.join(ROOT, 'src/main/preload.cjs'), 'utf8'))[1].matchAll(/'([\w:-]+)'/g)].map(m => m[1]); for (const c of [...FREE, ...NEVER]) assert.ok(known.includes(c), c);
  for (const c of known) { if (/key$|token$|password$|sentry:pin$|unlock$/.test(c)) assert.equal(rule({}, c), 'never', c); if (/(send|delete|remove|install|wipe|forget|clear|restore|start|run|restart|revoke|disconnect|drop)(-|$)|send-/.test(c.split(':')[1]) && !READ.has(c)) assert.notEqual(rule({}, c, {}), 'free', c); }
});
test('hands: private fields, approval cards and a window that does not answer', async () => {
  const w = world({ PIN: { key: 'k', label: 'PIN', private: true }, Allow: { key: 'k', label: 'Allow', hand: true }, Homework: { key: 'k7', label: 'Homework', at: 'email/open/a/b', link: 'evil.example' }, 'Chat box': { key: 'k6', label: 'Message', at: 'chat', long: true } }); assert.match(await w.run('fill', { what: 'PIN', text: '1234' }), /type it themselves/); assert.match(await w.run('press', { what: 'Allow' }), /by hand/); assert.match(await w.run('press', { what: 'Nothing' }), /no such control/); assert.match(await w.run('press', { what: 'Homework' }), /NOT DONE.*evil\.example/, 'a link in an email'); assert.equal(w.pressed(), 0);
  assert.match(await w.run('fill', { what: 'Chat box', text: 'hello', enter: true }), /NOT DONE/); assert.match(await w.run('fill', { what: 'Chat box', text: 'hello' }), /Done/); const q = new Hands({ core: {}, send() {}, wait: 10 }); assert.match(await q.run({}, 'look_at_screen', {}, () => {}), /did not answer/);
});
test('hands: the guide that ships is the user guide, and he finds the right part of it', () => {
  assert.equal(fs.readFileSync(path.join(ROOT, 'src/main/home/user-guide.txt'), 'utf8'), fs.readFileSync(path.join(ROOT, 'docs/USER_GUIDE.md'), 'utf8'), 'copy docs/USER_GUIDE.md to src/main/home/user-guide.txt'); assert.ok(sections().length > 30);
  for (const [q, title] of [['how do I freeze Golem', 'Lock or freeze'], ['connect my canvas', 'Connect Canvas'], ['how do I make an automation', 'Automations'], ['what are lockers', 'Lockers'], ['is my homework turned in', 'Is it turned in?'], ['check my essay with the rubric', 'Check your work against the rubric'], ['make a backup', 'Backups']]) assert.ok(look(q).split('\n\n').some(p => p.startsWith(title)) || look(q).includes(title + '\n'), `${q}: ${look(q).slice(0, 80)}`); assert.equal(look('xyzzy'), ''); for (const s of sections()) assert.ok(look(s.title).length < 9000, s.title);
  assert.equal(new Set(TOOLS.map(t => t.name)).size, TOOLS.length);
});
test('hands: a name finds its one thing, and two that fit alike are asked about', async () => {
  const { pick } = await find(), rows = [['Page', 'School', 'school', 6], ['Page', 'Browser', 'browser', 6], ['Settings page', 'Browser', 'settings/browser', 5], ['Setting', 'Text size', '', 3, 'font bigger letters'], ['Settings page', 'Texting and calls', 'settings/texts', 5], ['Assignment', 'History essay draft', 'school/1', 1, 'History'], ['Assignment', 'History essay final', 'school/2', 1, 'History'], ['Assignment', 'Unit 4 review packet', 'school/3', 1, 'Algebra'], ['Project', 'Science fair', 'projects/1', 0], ['Chat', 'Science fair ideas', 'chat/1', 0], ['Agent', 'Apollo', '', 0], ['Locker', 'Apollo\'s locker', 'group/agents/apollo', -2]].map(([kind, label, to, lift, words = '']) => ({ kind, label, to, lift, words })), one = (n, k) => pick(rows, n, k).one?.label;
  assert.equal(pick(rows, 'the browser').one.kind, 'Page'); assert.equal(pick(rows, 'browser', 'setting').one.kind, 'Settings page'); assert.equal(one('text size'), 'Text size'); assert.equal(one('School page'), 'School'); assert.equal(one('unit four review packet'.replace('four', '4')), 'Unit 4 review packet'); assert.equal(one('review packet'), 'Unit 4 review packet'); assert.equal(one('histroy essay final'), undefined); assert.equal(one('scince fair', 'project'), 'Science fair'); assert.equal(one('Apollo'), 'Apollo'); assert.equal(one('apollos locker'), 'Apollo\'s locker'); assert.equal(one('make letters bigger'), 'Text size');
  const many = pick(rows, 'history essay').many; assert.deepEqual(many.map(x => x.label), ['History essay draft', 'History essay final']); assert.equal(one('history essay final'), 'History essay final'); assert.equal(one('science fair'), 'Science fair'); assert.deepEqual(pick(rows, 'zebra'), { near: [] }); assert.deepEqual(pick(rows, ''), { near: [] });
});
// His own voice comes back from the loudspeakers when Windows does not cancel it. mic() is one tenth of a second from the microphone; it says whether any of it was passed on.
const noise = new Uint8Array(new Int16Array(1600).map((_, i) => 4000 * Math.sin(i / 5)).buffer), hush = new Uint8Array(3200), SECOND = 48000;
const mic = (w, ms, u = noise) => { let out = 0; for (let i = 0; i < ms; i += 100) { if (w.hands.sound(w.c, u).some(x => x)) out++; w.pass(100); } return out; };
test('hands: while he puts his question the microphone sends nothing, so his own voice cannot answer it', async () => {
  const w = world({ Delete: del }); await w.run('press', { what: 'Delete' }); assert.equal(mic(w, 500), 0, 'from the moment he is told to ask');
  w.hands.playing(w.c, 2 * SECOND); w.hands.spoke(w.c, 'Okay, should I delete your history essay?'); assert.equal(mic(w, 1000), 0); w.hands.turned(w.c); assert.equal(mic(w, 1400), 0, 'also when his words are all there and the sound still plays');
  assert.equal(mic(w, 500), 5, 'then he listens'); w.says('yes'); assert.match(await w.run('press', { what: 'Delete' }), /Done/);
  // With a yes in his last words the room gets longer to fall silent.
  const v = world({ Delete: del }); await v.run('press', { what: 'Delete' }); v.hands.playing(v.c, SECOND); v.asks('I would delete the history essay, okay?'); assert.equal(mic(v, 1900), 0); mic(v, 100); assert.equal(mic(v, 500), 5);
});
test('hands: a microphone never stays closed when he says nothing or breaks off', async () => {
  const w = world({ Delete: del }); await w.run('press', { what: 'Delete' }); mic(w, 8000); assert.equal(mic(w, 300), 3); w.says('yes'); assert.match(await w.run('press', { what: 'Delete' }), /NOT DONE/, 'and nothing counts that he did not ask for');
  const v = world({ Delete: del }); await v.run('press', { what: 'Delete' }); v.hands.playing(v.c, SECOND); v.hands.spoke(v.c, 'Should I'); mic(v, 6400); assert.equal(mic(v, 300), 3); v.says('okay'); assert.match(await v.run('press', { what: 'Delete' }), /NOT DONE/);
});
test('hands: a yes to a question he put by himself counts only when the microphone heard nothing of him', async () => {
  const one = async (u, more) => { const w = world({ Delete: del }); w.hands.playing(w.c, 2 * SECOND); w.hands.spoke(w.c, 'Okay, should I delete the history essay?'); mic(w, 1500, u); w.hands.turned(w.c); mic(w, 1000, u); w.says('Okay'); more?.(w); return [await w.run('press', { what: 'Delete' }), w.pressed()]; };
  let [r, n] = await one(noise); assert.match(r, /NOT DONE/); assert.equal(n, 0, 'his own okay'); [r, n] = await one(noise, w => w.hands.playing(w.c, SECOND)); assert.equal(n, 0, 'also when he is already talking again'); [r, n] = await one(hush); assert.match(r, /Done/); assert.equal(n, 1);
});
