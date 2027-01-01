'use strict';
// Two parts of Golem watch one session. Neither may switch the other off, whichever comes first or comes again.
const test = require('node:test'), assert = require('node:assert/strict'), { addRule } = require('../../src/main/web-watch.cjs');
const session = () => { const ses = { set: 0, webRequest: { onBeforeRequest(f) { ses.set++; ses.ask = d => new Promise(ok => f(d, r => ok(!r.cancel))); } } }; return ses; };
test('every rule of a session holds, in any order, and adding one again only replaces that one', async () => {
  for (const order of [['a', 'b', 'a'], ['b', 'a', 'a', 'b']]) {
    const ses = session(), rules = { a: d => d.method === 'GET', b: async d => !d.url.includes('bad') }; for (const n of order) addRule(ses, n, rules[n]);
    assert.equal(ses.set, 1, 'Electron keeps only the last watcher, so there is one'); assert.equal(await ses.ask({ method: 'GET', url: 'https://x.example/' }), true);
    assert.equal(await ses.ask({ method: 'POST', url: 'https://x.example/' }), false); assert.equal(await ses.ask({ method: 'GET', url: 'https://bad.example/' }), false);
  }
});
test('a rule that fails stops the request, and another session has its own rules', async () => {
  const one = session(), two = session(); addRule(one, 'a', () => { throw new Error('broken'); }); addRule(two, 'a', () => true); assert.equal(await one.ask({}), false); assert.equal(await two.ask({}), true);
});
