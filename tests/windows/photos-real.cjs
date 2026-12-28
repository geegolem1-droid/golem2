'use strict';
// A one-time try with the real Blender on Windows, as its official Python module: measured, a test picture, a photo with words, and one caught in a movement.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { tmp, protector } = require('../unit/helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { EXAMPLES } = require('../../src/main/blender/guide.cjs');
process.env.GOLEM_BLENDER = path.join(__dirname, 'module.cjs'); const size = process.argv[2];
const map = new Map(), core = createCore({ dir: tmp(), protector: protector() }), t0 = Date.now(), out = path.resolve('real'), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a); fs.mkdirSync(out, { recursive: true }); core.ui = { send() {}, openLink() {}, pickPaths: async () => [], save: async (n, d) => { fs.writeFileSync(path.join(out, n), d); return true; } };
require('../../src/main/features.cjs').install({ core, ipc: { on: (c, s, f) => map.set(c, i => f(s.check(i))) }, ui: core.ui, app: null, getWindow: () => null });
(async () => {
  const st = core.studio, call = (c, i) => map.get(c)(i), v = await call('studio:connect'); log(v.version, v.lost, JSON.stringify(v.speed), v.engine, JSON.stringify(v.photos), require('node:os').cpus().length, 'processors'); assert.ok(v.on, v.lost);
  for (const [title, text] of size === 'huge' ? [['Trophy', fs.readFileSync(path.join(__dirname, 'trophy.json'), 'utf8')]] : [['Trophy', fs.readFileSync(path.join(__dirname, 'trophy.json'), 'utf8')], ['Shot', EXAMPLES.photo]]) {
    const c = core.creations.add({ title, kind: 'photo', text }), s = await st.stills(core.creations.at(c.id)); log('test picture', s.still, s.facts, s.wrong); const at = Date.now(), job = await call('studio:make', { id: c.id, size }); log(title, 'expected', job.left, 's'); let last = -1;
    while (st.jobs().length) { const j = st.view().jobs[0]; if (j) { if (j.state === 'failed') throw new Error(j.why); if (j.done >= last + 20) { last = j.done; log(j.done, '%', j.step, j.leftText); } } await new Promise(r => setTimeout(r, 300)); }
    const f = core.creations.at(c.id).file; log(title, 'took', Math.round((Date.now() - at) / 1000), 's', JSON.stringify(f)); assert.ok(f.photo); await call('studio:photo', { id: c.id, as: 'png' });
  }
  assert.deepEqual(fs.readdirSync(path.join(core.dir, 'blender')), []); log('ALL GOOD'); process.exit(0);
})().catch(e => { console.error(e, e.notes || ''); process.exit(1); });
