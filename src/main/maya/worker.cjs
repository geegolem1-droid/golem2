'use strict';
// Works a set out beside everything else, because a large scene takes some seconds and Golem's windows must not stand still meanwhile.
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const work = ({ plan, size, look = [], fast = false }) => { const b = require('./set.cjs').build({ ...plan, fast }, size); return { set: b.set, files: b.files, glow: b.glow, seen: look.map(b.facts) }; };
if (!isMainThread && workerData?.golemSet) { try { parentPort.postMessage({ ok: work(workerData.golemSet) }); } catch (e) { parentPort.postMessage({ bad: e.message }); } }
// look: the pictures to say something about. Without a worker, which a locked down PC may not allow, it is worked out here.
function setOf(job) {
  return new Promise((ok, no) => {
    let w, over = false; const here = () => { if (over) return; over = true; try { ok(work(job)); } catch (e) { no(e); } }; try { w = new Worker(__filename, { workerData: { golemSet: job } }); } catch { here(); return; }
    w.once('message', m => { over = true; w.terminate(); if (m.bad) no(new Error(m.bad)); else ok({ ...m.ok, files: Object.fromEntries(Object.entries(m.ok.files).map(([k, v]) => [k, Buffer.from(v)])) }); }); w.once('error', here); w.once('exit', () => here());
  });
}
module.exports = { setOf };
