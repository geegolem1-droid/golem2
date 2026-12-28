'use strict';
// The window can be drawn before Golem's data has arrived, on a slow PC or right after unlocking. What the menu reads then has to be there, even if it is empty.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), JS = path.join(__dirname, '../../src/renderer/shell/js');
test('the menu can be drawn before the data has arrived', async () => {
  const text = fs.readFileSync(path.join(JS, 'state.js'), 'utf8'), { state } = await import('data:text/javascript,' + encodeURIComponent(text)), app = fs.readFileSync(path.join(JS, 'app.js'), 'utf8'), used = [...new Set([...app.matchAll(/\bstate\.(\w+)\.(\w+)\.(?:find|filter|map|some|length|slice)\b/g)].map(m => m[1] + '.' + m[2]))];
  assert.ok(used.includes('team.staff')); for (const u of used) { const [a, b] = u.split('.'); assert.ok(state[a]?.[b] !== undefined, `state.${u} is not there at the start`); }
});
