// Runs one script written for Node inside the sealed room. What it needs of Node comes from node.mjs, with a disk in memory.
import { setUp, Exit } from './node.mjs';
onmessage = async ({ data: job }) => {
  const world = setUp(job), finish = code => postMessage({ out: world.said.out, err: world.said.err, code, files: world.made() }); let over = false;
  const end = e => { if (over) return; over = true; let code = world.process.exitCode || 0; if (e instanceof Exit) code = e.code; else if (e) { code = 1; world.say('err', (e?.stack && !String(e.stack).startsWith('Error\n') ? String(e.stack).replace(/golem:\/\/room\/disk/g, '') : String(e?.message || e)) + '\n'); } finish(code); };
  addEventListener('unhandledrejection', e => { e.preventDefault(); end(e.reason || new Error('Something in it failed.')); }); addEventListener('error', e => { e.preventDefault(); end(e.error || new Error(e.message)); });
  try {
    if (job.isNew) await import('golem://room/disk' + job.main); else world.require(job.main);
    // Node ends when nothing is left to do. Here that is: no timer open, and nothing new for a moment.
    for (let calm = 0, last = -1; calm < 4;) { await new Promise(r => world.later(r, 15)); const now = world.moves(); calm = world.timers() || now !== last ? 0 : calm + 1; last = now; if (over) return; } end();
  } catch (e) { end(e); }
};
