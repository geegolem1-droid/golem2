'use strict';
// The way a team makes a game and gets it repaired, with every mistake it made with the ski game on 28 December 2026.
const test = require('node:test'), assert = require('node:assert/strict'), { build, until, use } = require('./crew-world.cjs'), { basics, target } = require('../../src/main/creations/repair.cjs'), { tidy } = require('../../src/main/agents/plan.cjs'), { shown } = require('../../src/main/creations/creations.cjs');
const page = (fn = 'jmp', n = 100) => `<!doctype html><html><head><title>Ski</title></head><body>\n<button onclick="jump()">Jump</button>\n<script>\n${Array.from({ length: n }, (_, i) => `const v${i} = ${i};`).join('\n')}\nfunction ${fn}() {}\n</script></body></html>`;
const ERR = 'Uncaught ReferenceError: jump is not defined (line 2)', LAY = 'It is 5 pixels too wide', tryOut = async c => ({ errors: /function jump\(/.test(c.text) ? [] : [ERR, LAY], checks: [], pictures: [], pressed: '' });
const tester = talk => /Golem opened the creation/.test(talk.at(-1).content), task = q => /Your task: (.*)/.exec(q)?.[1] || '', offline = w => { w.core.store.set('ai', { privateMode: true }); w.core.store.set('offline', { fast: 'small' }); };
const said = async (w, p) => (await w.call('groupchat:page', { id: w.room(p).id })).messages;

for (const off of [false, true]) test(`a change that does not fit is asked for again with the reason, then as the whole page${off ? ', offline too' : ''}`, async () => {
  const asks = []; const w = await build({ tryOut, agents: ['codebot'], turn: (q, talk, o) => {
    if (tester(talk) && o.tools[0].name === 'run_checks') return { text: '' };
    if (tester(talk)) { asks.push(talk.at(-1).content); return use('change_creation', asks.length < 3 ? { id: 'x', edits: [{ find: 'function hop', replace: 'function jump' }] } : { id: 'x', content: page('jump') }); }
    return talk.at(-1).role === 'user' && task(q) ? use('make_creation', { title: 'index.html', kind: 'page', content: page() }) : { text: 'It works.' };
  } }); if (off) offline(w); const p = await w.project('Ski'), c = w.core.creations.list();
  assert.equal(w.core.team.project(p.id).status, 'done'); assert.equal(c.length, 1); assert.equal(c[0].version, 2); assert.equal(asks.length, 3); assert.ok(!asks[0].includes('NOT saved')); assert.match(asks[1], /NOT saved[\s\S]*not in it, word for word: function hop[\s\S]*letter for letter/); assert.match(asks[2], /complete new text/); w.close();
});
test('when no change fits, the real errors go on to the next one, first and all of them, and nothing is called done', async () => {
  const w = await build({ tryOut, agents: ['animation'], turn: (q, talk) => tester(talk) ? use('change_creation', { id: 'x', edits: [{ find: 'nope', replace: 'x' }] }) : talk.at(-1).role === 'user' && /^Part/.test(task(q)) ? use('make_creation', { title: 'index.html', kind: 'page', content: page() }) : { text: 'Fixed it, all brackets are balanced now.' } }); offline(w);
  const p = await w.project('Ski'), t = w.core.team.project(p.id), fix = t.tasks.at(-1); assert.equal(t.status, 'failed'); assert.equal(fix.title, 'Fix "index.html"'); assert.equal(fix.agent, 'codebot', 'code goes to the one who writes code'); assert.ok(fix.brief.includes(ERR) && fix.brief.includes(LAY)); assert.ok(!/did not fit/.test(fix.brief));
  assert.match(fix.result, /^NOT WORKING YET[\s\S]*jump is not defined[\s\S]*did not confirm:\nFixed it/); assert.match(t.note, /jump is not defined/); const about = w.core.team.about(w.core.chats.get(w.core.team.talk(p.id)))[0].text; assert.match(about.slice(0, 600), /State: failed\. In the way: .*jump is not defined/); w.close();
});
test('an agent that only says it repaired something is tested anyway, and Golem gets the change out of it', async () => {
  const w = await build({ tryOut, turn: (q, talk, o) => tester(talk) && o.tools[0].name === 'change_creation' ? use('change_creation', { id: 'x', edits: [{ find: 'function jmp', replace: 'function jump' }] }) : { text: 'I fixed it.' } }), p = w.core.team.open({ title: 'Ski', goal: 'A ski game', lead: 'titan' }), c = w.core.creations.add({ title: 'index.html', kind: 'page', text: page(), agent: 'reviewer', project: p.id });
  w.core.team.give(p.id, [{ title: 'Fix', agent: 'codebot', brief: `The creation "index.html" (${c.id}) did not pass its test:\n${ERR}` }]); await w.idle(); assert.equal(w.core.creations.at(c.id).version, 2); assert.equal(w.core.team.project(p.id).status, 'done'); w.close();
});
test('a change that changes nothing is not a fix', async () => {
  let n = 0; const w = await build({ tryOut, agents: ['codebot'], turn: (q, talk, o) => tester(talk) ? o.tools[0].name === 'run_checks' ? { text: '' } : (n++, use('change_creation', { id: 'x', edits: [{ find: 'function jmp', replace: 'function jmp' }] })) : talk.at(-1).role === 'user' && /^Part/.test(task(q)) ? use('make_creation', { title: 'Ski', kind: 'page', content: page() }) : { text: 'Done.' } }); offline(w);
  const p = await w.project('Ski'); assert.equal(n, 6, 'three tries each time'); assert.equal(w.core.creations.list()[0].version, 1); assert.equal(w.core.team.project(p.id).status, 'failed'); w.close();
});
test('made again or typed into the answer, it stays one creation, and an old copy with the same name holds nothing up', async () => {
  const typed = 'Here is the file:\n```html\n' + page('jump').replaceAll('const v', 'let w') + '\n```', w = await build({ tryOut, turn: (q, talk) => /^Fix/.test(task(q)) ? { text: typed } : talk.at(-1).role === 'user' && /^Again/.test(task(q)) ? use('make_creation', { title: 'INDEX.html', kind: 'page', content: page('jump', 5) }) : { text: 'OK' } }), { core } = w, p = core.team.open({ title: 'Ski', goal: 'A ski game', lead: 'titan' }), c = core.creations.add({ title: 'index.html', kind: 'page', text: page(), agent: 'codebot', project: p.id });
  core.team.give(p.id, [{ title: 'Fix', agent: 'codebot', brief: `The creation "index.html" (${c.id}) did not pass its test:\n${ERR}` }]); await w.idle(); assert.deepEqual(core.creations.list().map(x => [x.id, x.version]), [[c.id, 2]]);
  core.team.give(p.id, [{ title: 'Again', agent: 'codebot', brief: 'Make it again' }]); await w.idle(); assert.deepEqual(core.creations.list().map(x => [x.id, x.version]), [[c.id, 3]]);
  core.creations.add({ title: 'index.html', kind: 'page', text: page(), agent: 'reviewer', project: p.id, t: '2020-01-01T00:00:00.000Z' }); assert.equal((await core.team.verify(p.id)).ok, true); core.creations.add({ title: 'Other', kind: 'page', text: page(), agent: 'reviewer', project: p.id }); const v = await core.team.verify(p.id); assert.deepEqual(v.again.map(a => [a.title, a.agent]), [['Fix "Other"', 'codebot']], 'the reviewer cannot change anything');
  const other = core.team.open({ title: 'Two', goal: 'x', lead: 'titan' }), chat = core.chats.get(core.team.talk(other.id)); assert.equal(target(core.creations, chat, `Fix this problem in "Other": ${ERR}`), null, 'another project is out of reach'); w.close();
});
test('offline every agent that repairs can read the page, all of it and as it is, and read it again after a change', async () => {
  for (const agent of ['titan', 'orchestrator', 'animation', 'codebot']) {
    const reads = []; let n = 0, tools = null; const w = await build({ tryOut: async () => ({ errors: [], checks: [], pictures: [], pressed: '' }), turn: (q, talk, o) => { if (!task(q) && talk.at(-1).role === 'user') return { text: 'OK' }; tools ||= o.tools.map(t => t.name); const l = talk.at(-1), id = w.core.creations.list()[0].id; if (l.role === 'tool' && l.name === 'read_creation') reads.push(l.content); return [use('read_creation', { id }), use('change_creation', { id, edits: [{ find: 'function jmp', replace: 'function jump' }] }), use('read_creation', { id })][n++] || { text: 'Done.' }; } }); offline(w);
    const p = w.core.team.open({ title: 'Ski', goal: 'I want a simple skiing game, code it for me', lead: 'titan' }), c = w.core.creations.add({ title: 'index.html', kind: 'page', text: page('jmp', 400), project: p.id }); w.core.team.give(p.id, [{ title: 'Fix "index.html"', agent, brief: `The creation "index.html" (${c.id}) did not pass its test:\n${ERR}` }]); await w.idle();
    assert.ok(tools.includes('read_creation') && tools.includes('change_creation'), agent); assert.equal(reads.length, 2, agent); assert.ok(reads[0].includes(page('jmp', 400)), 'whole, and not wrapped in JSON'); assert.ok(reads[1].includes('function jump')); w.close();
  }
});
test('half a page is never saved', async () => {
  const w = await build({ turn: (q, talk) => talk.at(-1).role === 'tool' ? { text: talk.at(-1).content } : { ...use('make_creation', { title: 'Ski', kind: 'page', content: '<html><script>function a() {' }), cut: true } }), r = await w.core.chats.send({ text: 'Make a ski game page' }).done; assert.match(r.text, /cut off/); assert.equal(w.core.creations.list().length, 0); w.close();
});
test('offline a request that makes something gets the room for a whole page, others stay quick', async () => {
  const w = await build(), { AI } = require('../../src/main/ai/service.cjs'), bodies = []; offline(w); const ai = new AI({ store: w.core.store, vault: w.core.vault, audit: w.core.audit, fetcher: async (_u, i) => { bodies.push(JSON.parse(i.body)); return new Response(JSON.stringify({ message: { content: 'Hi' }, done: true, done_reason: 'stop' }) + '\n'); } });
  for (const making of [false, true]) await ai.chat([{ role: 'user', content: 'x' }], { making }); assert.deepEqual(bodies.map(b => [b.options.num_ctx, b.options.num_predict]), [[8192, 1800], [16384, 6000]]);
  const seen = []; w.core.ai.chat = async (_t, o) => { seen.push(!!o.making); return { text: 'All is well here today.', toolCalls: [] }; }; await w.core.chats.send({ text: 'How are you?' }).done; await w.core.chats.send({ text: 'Make a small game' }).done; assert.deepEqual(seen, [false, true]);
  const brief = w.core.chats.system('animation', 'a ski game'); assert.match(brief, /Blender has nothing to do with that/); assert.match(brief, /requestAnimationFrame/); w.close();
});
test('a plan gives code to CodeBot and does not cut one page in two', () => {
  const plan = () => [{ title: 'skiGame.js', agent: 'codebot', brief: 'Write the game' }, { title: 'index.html', agent: 'animation', brief: 'Wrap the JS in a single page' }], one = tidy(plan(), 'a simple skiing game', { join: true }); assert.equal(one.length, 1); assert.equal(one[0].title, 'index.html'); assert.equal(one[0].agent, 'codebot'); assert.match(one[0].brief, /Write the game[\s\S]*Wrap the JS/);
  assert.equal(tidy([{ title: 'game.html', agent: 'animation', brief: 'A 3D game' }], 'ski')[0].agent, 'animation'); assert.equal(tidy([{ title: 'Trailer', agent: 'animation', brief: 'A short film' }], 'a game')[0].agent, 'animation'); assert.equal(tidy([{ title: 'a.html', agent: 'codebot', brief: 'x' }, { title: 'b.html', agent: 'codebot', brief: 'y' }], 'two pages', { join: true }).length, 2);
});
test('checks without an AI, and line numbers that are those of the page', () => {
  assert.deepEqual(basics('<p>Hi</p>'), []); assert.deepEqual(basics(page()).map(c => c.name), ['Every button can be pressed without an error']); const game = '<button>Go</button><canvas></canvas><script>addEventListener("keydown", f); x.getContext("2d"); requestAnimationFrame(f)</script>'; assert.equal(basics(game).length, 3); assert.equal(basics(game + 'webgl').length, 2); for (const c of basics(game)) new Function('$', '$$', 'wait', `return (async () => { ${c.script} })`);
  const p = page(); assert.equal(shown({ kind: 'page', text: p }).split('\n').length, p.split('\n').length);
});
test('a project goes on behind the lock and asks for a yes like before; the owner\'s own chat and the Round Table stop', async () => {
  const go = []; const w = await build({ agents: ['operator'], turn: (q, talk, o) => talk.at(-1).role === 'tool' ? { text: 'Added.' } : task(q) ? new Promise(r => go.push(() => r(use('add_task', { title: 'Pack', date: '2030-01-05' })))) : new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))) }), { core } = w, p = await w.project('Ski', false); await until(() => go.length);
  const mine = core.chats.send({ text: 'Hello there' }); await core.sentry.setPin('1234'); core.lockNow(); assert.equal((await mine.done).stopped, true); assert.equal(core.team.project(p.id).active, true); go[0](); await until(() => core.permissions.pending().length); assert.equal(core.records.list('plan').length, 0, 'nothing is done without the yes'); await assert.rejects(w.call('approvals:answer', { id: core.permissions.pending()[0].id, yes: true }), /locked/);
  await core.sentry.unlock('1234'); await w.call('approvals:answer', { id: core.permissions.pending()[0].id, yes: true }); await w.idle(); assert.equal(core.team.project(p.id).status, 'done'); assert.equal(core.records.list('plan').length, 1);
  const q = await w.project('Two', false); await until(() => go.length > 1); core.team.change(q.id, x => { x.table = true; }); core.stopForLock(); go[1](); await until(() => !core.team.running.size); assert.equal(core.team.settings(q.id).status, 'stopped'); w.close();
});
