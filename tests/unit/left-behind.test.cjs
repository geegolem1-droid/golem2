'use strict';
// Erasing what the Classroom left behind: all of it goes, nothing else does, and it can be cut off at any point.
// The stores below have the shape that Golem 9.9.0 wrote.
const test = require('node:test'), assert = require('node:assert/strict'), { protector, tmp } = require('./helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { clear, OLD } = require('../../src/main/core/left-behind.cjs'), { fakeSupermemory } = require('../fake-supermemory.cjs');
const T = '2026-12-20T10:00:00.000Z', L1 = 'le' + 'a1'.repeat(10), L2 = 'le' + 'b2'.repeat(10), RULE = 'When you add fractions, make the bottom numbers equal first.', TITLE = 'Adding fractions: ' + RULE;
function build({ dir = tmp(), cloud = '' } = {}) {
  process.env.GOLEM_TEST_SUPERMEMORY = cloud; const core = createCore({ dir, protector: protector() }), map = new Map(); core.ui = { send() {}, openLink() {}, save: () => true }; require('../../src/main/features.cjs').install({ core, ipc: { on: (c, sch, fn) => map.set(c, async i => fn(sch.check(i))) }, ui: core.ui, app: null, getWindow: () => null }); core.supermemory.wait = async () => {}; return { core, dir, call: async (c, i) => map.get(c)(i) };
}
const lesson = (id, agent, more = {}) => ({ id, agent, topic: 'Adding fractions', rule: RULE, on: true, ok: true, outside: false, waiting: false, chatId: 'class-' + agent, created: T, updated: T, versions: [], proof: null, ...more });
const room = agent => ({ agent, messages: [{ id: 'g' + 'c'.repeat(20), who: 'teacher', text: 'Make the bottoms equal.', t: T }], work: null, unread: false, problem: '' });
function filled(core) {
  core.memory.add('Favorite snack: mango'); core.memory.add('Keep lessons from practice in mind', { kind: 'system' }); core.library.add({ title: 'Lessons from the game', text: 'Adding fractions: my own note about it' });
  const c = core.chats.create({ title: 'Fractions', agent: 'coach' }); c.messages.push({ id: 'g1', role: 'user', text: 'What did the Classroom teach you?', t: T }, { id: 'g2', role: 'assistant', text: 'To make the bottoms equal.', t: T, used: [{ kind: 'lesson', title: TITLE, ref: L1 }, { kind: 'memory', title: 'Favorite snack', ref: 'm1' }] }); core.chats.put(c);
  core.store.set('gt-t1', { id: 't1', steps: [{ used: [{ kind: 'lesson', title: TITLE }, { kind: 'lesson', title: 'Give a new page its own heading' }, { kind: 'memory', title: TITLE }] }] });
  const { groupchat: g } = core, side = g.side(); g.tell(side, { from: 'writer', to: 'you', text: 'A message that stays', key: 'other-1' }); g.tell(side, { from: 'you', to: 'writer', text: 'Make the bottoms equal, said in class', key: 'class-g' + 'c'.repeat(20) });
  core.store.set('lessons', [lesson(L1, 'coach', { versions: [{ topic: 'Old topic', rule: 'When old, be new.', at: T }] }), lesson(L2, 'writer')]); core.store.set('starter-lessons', ['writer']); core.store.set('classroom-teacher', { pick: 'gemini' }); core.store.set('class-coach', room('coach')); core.store.set('class-agb977fcfa99b84d2d9e21', room('agb977fcfa99b84d2d9e21'));
  core.store.set('class-of-2030', { list: ['not a chat of the Classroom'] }); return c.id; // looks alike, and is something else
}
const all = core => Object.fromEntries(core.store.names().map(n => [n, JSON.parse(JSON.stringify(core.store.get(n) ?? null))]));
test('every lesson, class and copy goes, and everything else stays letter for letter', () => {
  const { core } = build(), chat = filled(core), before = all(core); assert.equal(clear(core), 5); const after = all(core), changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(n => JSON.stringify(before[n]) !== JSON.stringify(after[n])).sort(), part = changed.find(n => n.startsWith('gc-'));
  assert.deepEqual(changed, ['audit', 'chat-' + chat, 'class-agb977fcfa99b84d2d9e21', 'class-coach', 'classroom-teacher', part, 'gt-t1', 'lessons', 'starter-lessons'].sort());
  for (const n of ['lessons', 'starter-lessons', 'classroom-teacher', 'class-coach', 'class-agb977fcfa99b84d2d9e21']) assert.ok(!core.store.has(n), n); assert.ok(core.store.has('class-of-2030'));
  const m = core.chats.get(chat).messages; assert.deepEqual(m.map(x => x.text), before['chat-' + chat].messages.map(x => x.text), 'what was said in chats stays'); assert.deepEqual(m[1].used, [{ kind: 'memory', title: 'Favorite snack', ref: 'm1' }]); assert.deepEqual(core.store.get('gt-t1').steps[0].used.map(u => u.kind + ' ' + u.title), ['lesson Give a new page its own heading', 'memory ' + TITLE]);
  const told = core.groupchat.page('other').messages.map(x => x.text); assert.ok(told.includes('A message that stays')); assert.ok(!JSON.stringify(after[part]).includes('said in class')); assert.ok(!JSON.stringify(after).includes('Make the bottoms equal.')); assert.equal(core.store.get('audit')[0].target, '2 lessons');
});
test('cut off in the middle it goes on at the next start, and with nothing left it does nothing', () => {
  const w = build(); filled(w.core); const { store } = w.core, del = store.delete.bind(store); let n = 0; store.delete = name => { if (++n === 3) throw new Error('power cut'); return del(name); }; assert.throws(() => clear(w.core), /power cut/); store.flush(); store.delete = del; assert.ok(store.has('lessons'), 'the lessons go last');
  const v = build({ dir: w.dir }); assert.ok(clear(v.core) > 0); assert.ok(!v.core.store.has('lessons')); v.core.store.flush(); const rows = v.core.store.get('audit').length; assert.equal(clear(v.core), 0); assert.equal(v.core.store.get('audit').length, rows); assert.equal(clear(build().core), 0, 'a new Golem has nothing to erase');
});
test('it waits until the window of the new version has really opened', async () => {
  const { core } = build(); filled(core); const job = core.jobs.find(j => j.name === 'what was left behind'); assert.ok(job, 'the job is there'); await job.run(); assert.ok(core.store.has('lessons')); core.opened = true; await job.run(); assert.ok(!core.store.has('lessons'));
});
test('the copies in Supermemory are deleted too, also when the PC no longer knows it sent them, and nothing else there is', async t => {
  const S = await fakeSupermemory(); t.after(() => S.close()); const { core, call } = build({ cloud: S.url }); core.packs.turn(core.habits.row().id, false); core.supermemory.change({ send: { ...core.supermemory.state().send, build: false } }); core.memory.add('Favorite snack: mango'); await call('supermemory:key', { key: S.key }); await core.supermemory.sync({ force: true }); assert.equal(S.docs.size, 1);
  // One the PC has on its list, and one it does not know of.
  const put = id => S.docs.set('g-' + id, { id: 'g-' + id, task: 'superrag', content: RULE, metadata: { golem: 'lesson', ref: 'g-' + id, v: 'x', agent: 'coach', title: 'Adding fractions' } }); put(L1); put(L2); core.store.update('supermemory-sent', {}, s => { s['g-' + L1] = { h: 'x', k: 'memory' }; }); filled(core); clear(core); await core.supermemory.sync({ force: true }); assert.ok(!S.docs.has('g-' + L1)); assert.ok(S.texts().some(t => /mango/.test(t)));
  await call('supermemory:key', { key: S.key }); await core.supermemory.sync({ force: true }); await core.supermemory.sync({ force: true }); assert.ok(!S.docs.has('g-' + L2), 'found when it connects'); assert.ok(S.texts().some(t => /mango/.test(t)));
});
test('an old backup does not bring lessons back', () => { for (const [n, v] of [['lessons', []], ['starter-lessons', []], ['classroom-teacher', {}], ['class-coach', room('coach')]]) assert.ok(OLD(n, v), n); for (const [n, v] of [['class-of-2030', { list: [] }], ['library', []], ['memory', []], ['chat-1', room('x')]]) assert.ok(!OLD(n, v), n); });
