'use strict';
const { _electron } = require('playwright-core'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process'), readline = require('node:readline');
const ELECTRON = require('electron'), ROOT = path.join(__dirname, '..', '..'), wait = ms => new Promise(r => setTimeout(r, ms)), set = process.argv[2] || 'covers';
// one PowerShell that reads pixels off the real screen
const ps = spawn('powershell', ['-NoProfile', '-Command', '-'], { stdio: ['pipe', 'pipe', 'inherit'] }), lines = readline.createInterface({ input: ps.stdout }), waiting = []; lines.on('line', l => { if (l.startsWith('>>')) waiting.shift()?.(l.slice(2)); });
const ask = cmd => new Promise(r => { waiting.push(r); ps.stdin.write(cmd + '\n'); });
ps.stdin.write(`Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class P { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h); [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr d); [DllImport("gdi32.dll")] public static extern uint GetPixel(IntPtr d, int x, int y); public static string At(int x, int y) { IntPtr d = GetDC(IntPtr.Zero); uint c = GetPixel(d, x, y); ReleaseDC(IntPtr.Zero, d); return (c & 255) + "," + ((c >> 8) & 255) + "," + ((c >> 16) & 255); } }'; [void][P]::SetProcessDPIAware()\n`);
const pixel = (x, y) => ask(`Write-Output (">>" + [P]::At(${x},${y}))`);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-probe-')), env = { ...process.env, GOLEM_TEST_KEY: 'e2e', GOLEM_TEST_BROWSER: 'http://127.0.0.1:9/' };
  const app = await _electron.launch({ executablePath: ELECTRON, args: [ROOT, `--user-data-dir=${dir}`], env }), cover = await _electron.launch({ executablePath: ELECTRON, args: [path.join(__dirname, 'cover'), `--user-data-dir=${dir}-c`] });
  let page = null; while (!page) { page = app.windows().find(w => w.url() === 'golem://app/shell/index.html'); await wait(100); } await page.waitForSelector('.setup, #app:not([hidden])', { state: 'attached' });
  const main = (fn, a) => app.evaluate(fn, a), call = (c, i) => page.evaluate(([c2, i2]) => window.golem.call(c2, i2), [c, i]);
  await call('app:setup-done'); await call('prefs:set', { startPage: 'planner' }); await page.reload(); await page.waitForSelector('#rail button'); await wait(1500);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'probe'; d.style.cssText = 'position:fixed;left:50%;top:60%;width:60px;height:60px;z-index:99999;background:rgb(0,0,255)'; document.body.append(d); });
  const colors = [[255, 0, 0], [0, 255, 0], [255, 255, 0], [255, 0, 255], [0, 255, 255]]; let n = 0;
  const wins = `BrowserWindow.getAllWindows().find(w => w.webContents.getURL().startsWith('golem://app/shell/index'))`;
  const spot = () => main(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().startsWith('golem://app/shell/index')), c = w.getContentBounds(); return screen.dipToScreenPoint({ x: Math.round(c.x + c.width / 2 + 30), y: Math.round(c.y + c.height * 0.6 + 30) }); });
  const shows = async (nav) => { const c = colors[n++ % colors.length]; await page.evaluate(async ([c2, nav2]) => { document.querySelector('#probe').style.background = `rgb(${c2})`; if (nav2) { const s = await import('/shell/js/state.js'); s.nav.go(nav2); } }, [c, nav]); await wait(900); const p = await spot(), got = await pixel(p.x, p.y); return got === c.join(',') ? 'SHOWS' : `STALE(${got} want ${c})`; };
  const test = async name => {
    const r = await page.evaluate(async () => { let raf = 0; const t = performance.now(), f = () => { raf++; if (performance.now() - t < 800) requestAnimationFrame(f); }; requestAnimationFrame(f); await new Promise(r2 => { setTimeout(r2, 1000); }); return { vis: document.visibilityState, raf, focus: document.hasFocus() }; });
    const a = await shows(''), b = await shows('settings'), c = await shows('planner'); console.log(name.padEnd(52), r.vis.padEnd(8), 'raf', String(r.raf).padStart(3), 'focus', r.focus, '| change:', a, '| after another page:', b, '| back:', c);
  };
  const over = opts => cover.evaluate(async ({ BrowserWindow, screen }, o) => {
    const d = screen.getPrimaryDisplay().bounds, w = new BrowserWindow({ ...d, height: d.height - (o.less || 0), frame: false, show: false, resizable: false, movable: false, skipTaskbar: true, hasShadow: false, ...o.make }); if (o.top) w.setAlwaysOnTop(true, 'screen-saver'); if (o.ignore) w.setIgnoreMouseEvents(true, o.forward ? { forward: true } : undefined); if (o.protect) w.setContentProtection(true); if (o.opacity) w.setOpacity(o.opacity);
    await w.loadURL('data:text/html,<body style="background:' + (o.make?.transparent ? 'transparent' : 'black') + '">'); w.showInactive(); w.setBounds({ ...d, height: d.height - (o.less || 0) }); if (o.later) setTimeout(() => w.setIgnoreMouseEvents(o.later === 'on'), 500);
  }, opts), off = () => cover.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) w.destroy(); });
  await test('baseline'); 
  if (set === 'covers') for (const max of [false, true]) {
    if (max) { await main(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => x.webContents.getURL().startsWith('golem://app/shell/index')).maximize()); await wait(1000); await test('maximized, nothing over it'); }
    const t = { transparent: true }, tag = max ? 'max ' : '';
    for (const [name, o] of [['transparent, takes clicks', { make: t, top: true }], ['transparent, clicks go through', { make: t, top: true, ignore: true }], ['transparent, through, hidden in pictures', { make: t, top: true, ignore: true, protect: true, less: 1 }], ['transparent, through, then takes clicks', { make: t, top: true, ignore: true, later: 'off' }], ['transparent, not focusable, through', { make: { ...t, focusable: false }, top: true, ignore: true }], ['opaque at 1% opacity, through', { make: {}, top: true, ignore: true, opacity: 0.01 }]]) { await over(o); await wait(2500); await test(tag + name); await off(); await wait(2000); await test(tag + '   taken away again'); }
  }
  if (set === 'life') {
    const win = (what) => main(async ({ BrowserWindow, app: a }, w2) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().startsWith('golem://app/shell/index')); if (w2 === 'show') a.emit('second-instance'); else w[w2](); }, what);
    for (const w of ['hide', 'close', 'minimize']) { await win(w); await wait(2500); await win('show'); await wait(1500); await test(w + ', then opened again'); }
    await over({ make: {}, top: true }); await wait(3000); console.log('really covered:', await page.evaluate(() => document.visibilityState)); await off(); await wait(2000); await test('covered by a solid window, then not');
    await over({ make: {}, top: true }); await wait(2500); await win('hide'); await wait(1000); await win('show'); await wait(1000); await off(); await wait(2000); await test('hidden and opened under a solid window, then not');
    await win('maximize'); await wait(1000); await over({ make: {}, top: true }); await wait(2500); await win('minimize'); await wait(1500); await off(); await win('show'); await wait(2000); await test('maximized, covered, minimized, opened');
    await page.evaluate(async () => { (await import('/shell/js/state.js')).nav.go('browser'); }); await wait(4000); await page.evaluate(async () => { (await import('/shell/js/state.js')).nav.go('planner'); }); await wait(2500); await test('after the Browser page');
    await main(({ app: a }) => { const m = a.getAppMetrics().find(x => x.type === 'GPU'); if (m) process.kill(m.pid); }); await wait(4000); await test('graphics process ended once');
    for (let i = 0; i < 4; i++) { await main(({ app: a }) => { const m = a.getAppMetrics().find(x => x.type === 'GPU'); if (m) process.kill(m.pid); }); await wait(2500); } await test('graphics process ended five times');
    console.log(JSON.stringify(await main(({ app: a }) => a.getGPUFeatureStatus())));
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
