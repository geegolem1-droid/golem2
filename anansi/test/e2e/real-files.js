// The same drag that Anansi uses, between two windows of a real file manager (pcmanfm), with real files.
// Run it on a virtual screen: xvfb-run sh -c "openbox & sleep 1; node test/e2e/real-files.js"
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { drag } = require('../../src/drag');
const x = (...a) => execFileSync('xdotool', a.map(String), { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hand = { to: (a, b) => x('mousemove', a, b), down: () => x('mousedown', 1), up: (b, a, c) => x('mousemove', a, c, 'mouseup', 1), key: (n, d) => x(d ? 'keydown' : 'keyup', n), escape: () => x('key', 'Escape') };
(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'anansi-files-'));
  const [one, two] = ['Downloads', 'Homework'].map((n) => path.join(home, n));
  for (const d of [one, two]) fs.mkdirSync(d);
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') };
  fs.mkdirSync(path.join(home, '.config/libfm'), { recursive: true });
  fs.writeFileSync(path.join(home, '.config/libfm/libfm.conf'), '[config]\nquick_exec=0\n[ui]\nshow_thumbnail=0\n');
  fs.writeFileSync(path.join(one, 'essay.txt'), 'My essay');
  const child = spawn('pcmanfm', ['--no-desktop', one], { env, stdio: 'ignore' });
  const find = async (name) => { for (let i = 0; i < 60; i++) { try { const id = x('search', '--onlyvisible', '--name', name).split('\n').pop(); if (id) return id; } catch { /* not yet */ } await sleep(100); } throw new Error(`no window ${name}`); };
  const place = (id, a) => { x('windowsize', '--sync', id, 560, 420); x('windowmove', '--sync', id, a, 120); };
  let bad = 0;
  const check = (what, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
  try {
    const a = await find('Downloads'); place(a, 20);
    spawn('pcmanfm', ['--no-desktop', '-n', two], { env, stdio: 'ignore' });
    const b = await find('Homework'); place(b, 700); await sleep(900);
    const shot = (n) => process.env.ANANSI_OUT && execFileSync('import', ['-window', 'root', path.join(process.env.ANANSI_OUT, `${n}.png`)]);
    shot('files-before');
    const icon = { x: 20 + Number(process.env.ICON_X || 215), y: 120 + Number(process.env.ICON_Y || 110) }, there = { x: 1080, y: 420 };
    x('windowactivate', a); await sleep(200);
    await drag(hand, icon, there, { rest: 420 }); await sleep(1200);
    shot('files-after');
    check('a dragged file is moved into the other folder', !fs.existsSync(path.join(one, 'essay.txt')) && fs.readFileSync(path.join(two, 'essay.txt'), 'utf8') === 'My essay');
    // Back again, but as a copy.
    if (fs.existsSync(path.join(two, 'essay.txt'))) {
      x('windowactivate', b); await sleep(200);
      await drag(hand, { x: 700 + 215, y: icon.y }, { x: 400, y: 420 }, { rest: 420, as: 'copy' }); await sleep(1200);
      check('with Ctrl it is copied, and stays where it was', fs.existsSync(path.join(one, 'essay.txt')) && fs.existsSync(path.join(two, 'essay.txt')));
      fs.rmSync(path.join(one, 'essay.txt')); await sleep(600);
      let n = 0;
      await drag(hand, { x: 700 + 215, y: icon.y }, { x: 400, y: 420 }, { rest: 420, stopped: () => ++n > 20 }).catch(() => {}); await sleep(900);
      check('stopped on the way, the file stays where it was', !fs.existsSync(path.join(one, 'essay.txt')) && fs.existsSync(path.join(two, 'essay.txt')));
    }
  } finally { child.kill(); try { execFileSync('pkill', ['-f', `pcmanfm.*${home}`]); } catch { /* gone */ } fs.rmSync(home, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
