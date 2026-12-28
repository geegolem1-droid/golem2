'use strict';
// What the owner adds or changes is on the disk before they hear it is done: Golem is forced shut right after, with no wait at all.
const assert = require('node:assert/strict'), H = require('./harness.cjs');
const THINGS = [
  ['a task', g => g.call('command:add-task', { title: 'Newest task', date: '2030-01-06' }), async g => JSON.stringify(await g.call('planner:get', {})).includes('Newest task')],
  ['a planner entry', g => g.call('planner:save', { title: 'Newest entry', date: '2030-01-07', time: '16:00', repeat: 'none', remind: 'none', priority: 'high' }), async g => JSON.stringify(await g.call('planner:get', {})).includes('Newest entry')],
  ['a note to remember', g => g.call('memory:add', { text: 'Newest thing to remember' }), async g => JSON.stringify(await g.call('memory:list')).includes('Newest thing')],
  ['a setting', g => g.call('prefs:set', { startPage: 'planner' }), async g => JSON.stringify(await g.call('app:state')).includes('"startPage":"planner"')],
  ['a chat message, while its answer is still coming', g => g.call('chats:send', { text: 'Newest message' }), async g => JSON.stringify(await g.call('chats:search', { query: 'Newest message' })).includes('Newest message')],
];
module.exports = {
  async 'forced shut: what was just added is still there'() {
    const dir = H.folder(), ai = await H.fakeAI(() => ({ text: 'A long answer that never gets to its end. '.repeat(40), delay: 60 }));
    try {
      let g = await H.launch({ dir }); await H.ready(g, ai);
      for (const [what, add, there] of THINGS) {
        await H.step(what); await add(g); const p = g.app.process(), gone = new Promise(r => p.once('exit', r)); H.endAll(p); if (process.platform !== 'win32') p.kill('SIGKILL'); await gone;
        g = await H.launch({ dir }); assert.ok(await there(g), what + ' was lost');
      }
      await g.close();
    } finally { ai.close(); }
  },
};
