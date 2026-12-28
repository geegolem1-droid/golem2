'use strict';
const { _electron, chromium } = require('playwright-core'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process'), readline = require('node:readline');
const ELECTRON = require('electron'), ROOT = path.join(__dirname, '..', '..'), wait = ms => new Promise(r => setTimeout(r, ms)), set = process.argv[2] || 'covers';
// one PowerShell that reads pixels off the real screen
const ps = spawn('powershell', ['-NoProfile', '-Command', '-'], { stdio: ['pipe', 'pipe', 'inherit'] }), lines = readline.createInterface({ input: ps.stdout }), waiting = []; lines.on('line', l => { if (l.startsWith('>>')) waiting.shift()?.(l.slice(2)); });
const ask = cmd => new Promise(r => { waiting.push(r); ps.stdin.write(cmd + '\n'); });
ps.stdin.write(`Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class P { [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int p); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h); [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr d); [DllImport("gdi32.dll")] public static extern uint GetPixel(IntPtr d, int x, int y); public static string At(int x, int y) { IntPtr d = GetDC(IntPtr.Zero); uint c = GetPixel(d, x, y); ReleaseDC(IntPtr.Zero, d); return (c & 255) + "," + ((c >> 8) & 255) + "," + ((c >> 16) & 255); } }'; [void][P]::SetProcessDPIAware()\n`);
const pixel = (x, y) => ask(`Write-Output (">>" + [P]::At(${x},${y}))`);
const show = n => ask(`$h = [P]::FindWindow([NullString]::Value, 'Golem'); [void][P]::ShowWindow($h, ${n}); Write-Output (">>" + $h)`);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-probe-')), env = { ...process.env, GOLEM_TEST_KEY: 'e2e', GOLEM_TEST_BROWSER: 'http://127.0.0.1:9/' };
  // Started the way Windows starts it, because Playwright adds switches that keep covered windows drawing.
  const port = 9400 + Math.floor(Math.random() * 400), child = spawn(ELECTRON, [ROOT, `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`], { env, stdio: 'ignore' }), cover = await _electron.launch({ executablePath: ELECTRON, args: [path.join(__dirname, 'cover'), `--user-data-dir=${dir}-c`] });
  let b = null; while (!b) try { b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch { await wait(300); }
  const app = { windows: () => b.contexts()[0].pages() };
  let page = null; while (!page) { page = app.windows().find(w => w.url() === 'golem://app/shell/index.html'); await wait(100); } await page.waitForSelector('.setup, #app:not([hidden])', { state: 'attached' });
  const call = (c, i) => page.evaluate(([c2, i2]) => window.golem.call(c2, i2), [c, i]);
  await call('app:setup-done'); await call('prefs:set', { startPage: 'planner' }); await page.reload(); await page.waitForSelector('#rail button'); await wait(1500);
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'probe'; d.style.cssText = 'position:fixed;left:50%;top:60%;width:60px;height:60px;z-index:99999;background:rgb(0,0,255)'; document.body.append(d); });
  const colors = [[255, 0, 0], [0, 255, 0], [255, 255, 0], [255, 0, 255], [0, 255, 255]]; let n = 0;
  const spot = () => page.evaluate(() => { const k = devicePixelRatio, r = document.querySelector('#probe').getBoundingClientRect(); return { x: Math.round((screenX + (outerWidth - innerWidth) / 2 + r.left + 30) * k), y: Math.round((screenY + r.top + 30) * k) }; });
  const shows = async (nav) => { const c = colors[n++ % colors.length]; await page.evaluate(async ([c2, nav2]) => { document.querySelector('#probe').style.background = `rgb(${c2})`; if (nav2) { const s = await import('/shell/js/state.js'); s.nav.go(nav2); } }, [c, nav]); await wait(900); const p = await spot(), got = await pixel(p.x, p.y); return got === c.join(',') ? 'SHOWS' : `STALE(${got} want ${c})`; };
  const test = async name => {
    const r = await page.evaluate(async () => { let raf = 0; const t = performance.now(), f = () => { raf++; if (performance.now() - t < 800) requestAnimationFrame(f); }; requestAnimationFrame(f); await new Promise(r2 => { setTimeout(r2, 1000); }); return { vis: document.visibilityState, raf, focus: document.hasFocus() }; });
    const a = await shows(''), b = await shows('settings'), c = await shows('planner'); console.log((name + ("")).padEnd(52), r.vis.padEnd(8), 'raf', String(r.raf).padStart(3), 'focus', r.focus, '| change:', a, '| after another page:', b, '| back:', c);
  };
  const over = opts => cover.evaluate(async ({ BrowserWindow, screen }, o) => {
    const d = screen.getPrimaryDisplay().bounds, w = new BrowserWindow({ ...d, height: d.height - (o.less || 0), frame: false, show: false, resizable: false, movable: false, skipTaskbar: true, hasShadow: false, ...o.make }); if (o.top) w.setAlwaysOnTop(true, 'screen-saver'); if (o.ignore) w.setIgnoreMouseEvents(true, o.forward ? { forward: true } : undefined); if (o.protect) w.setContentProtection(true); if (o.opacity) w.setOpacity(o.opacity);
    await w.loadURL('data:text/html,<body style="background:' + (o.make?.transparent ? 'transparent' : 'black') + '">'); w.showInactive(); w.setBounds({ ...d, height: d.height - (o.less || 0) }); if (o.later) setTimeout(() => w.setIgnoreMouseEvents(o.later === 'on'), 500);
  }, opts), off = () => cover.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) w.destroy(); });
  await test('baseline'); 
  if (set === 'covers') for (const max of [false, true]) {
    if (max) { console.log('window', await show(3)); await wait(1000); await test('maximized, nothing over it'); }
    const t = { transparent: true }, tag = max ? 'max ' : '';
    for (const [name, o] of [['transparent, takes clicks', { make: t, top: true }], ['transparent, clicks go through', { make: t, top: true, ignore: true }], ['transparent, through, hidden in pictures', { make: t, top: true, ignore: true, protect: true, less: 1 }], ['transparent, through, then takes clicks', { make: t, top: true, ignore: true, later: 'off' }], ['transparent, not focusable, through', { make: { ...t, focusable: false }, top: true, ignore: true }], ['opaque at 1% opacity, through', { make: {}, top: true, ignore: true, opacity: 0.01 }]]) { await over(o); await wait(2500); await test(tag + name); await off(); await wait(2000); await test(tag + '   taken away again'); }
  }
  if (set === 'life') {
    const vis = () => page.evaluate(() => document.visibilityState), solid = { make: {}, top: true };
    await show(6); await wait(2500); console.log('minimized raf:', await vis()); await show(9); await wait(1500); await test('minimized, then opened again');
    await over(solid); await wait(3000); console.log('raf covered:', await vis()); await off(); await wait(2000); await test('covered by a solid window, then not');
    await over(solid); await wait(3000); await test('UNDER a solid window'); await off(); await wait(2000); await test('   taken away again');
    await over(solid); await wait(2500); await show(6); await wait(1500); await show(9); await wait(1000); await off(); await wait(2000); await test('covered, minimized, opened under it, then not');
    await show(3); await wait(1000); await over(solid); await wait(2500); await show(0); await wait(1000); await show(5); await wait(1000); await off(); await wait(2000); await test('maximized, covered, hidden, shown, then not');
    await over(solid); await wait(2500); await page.evaluate(async () => { (await import('/shell/js/state.js')).nav.go('browser'); }); await wait(3000); await off(); await wait(1500); await page.evaluate(async () => { (await import('/shell/js/state.js')).nav.go('planner'); }); await wait(2500); await test('Browser page opened while covered');
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
