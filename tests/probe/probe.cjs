'use strict';
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process'), readline = require('node:readline');
const ELECTRON = require('electron'), ROOT = path.join(__dirname, '..', '..'), HOOK = path.join(__dirname, 'hook.cjs'), wait = ms => new Promise(r => setTimeout(r, ms)), set = process.argv[2] || 'covers', WIN = process.platform === 'win32';
let pixel = async () => 'none';
if (WIN) {
  const ps = spawn('powershell', ['-NoProfile', '-Command', '-'], { stdio: ['pipe', 'pipe', 'inherit'] }), lines = readline.createInterface({ input: ps.stdout }), waiting = []; lines.on('line', l => { if (l.startsWith('>>')) waiting.shift()?.(l.slice(2)); });
  ps.stdin.write(`Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class P { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h); [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr d); [DllImport("gdi32.dll")] public static extern uint GetPixel(IntPtr d, int x, int y); public static string At(int x, int y) { IntPtr d = GetDC(IntPtr.Zero); uint c = GetPixel(d, x, y); ReleaseDC(IntPtr.Zero, d); return (c & 255) + "," + ((c >> 8) & 255) + "," + ((c >> 16) & 255); } }'; [void][P]::SetProcessDPIAware()\n`);
  pixel = (x, y) => new Promise(r => { waiting.push(r); ps.stdin.write(`Write-Output (">>" + [P]::At(${x},${y}))\n`); });
}
const start = (what, port, dir) => { const p = spawn(ELECTRON, [...(WIN ? [] : ['--no-sandbox']), '-r', HOOK, what, `--user-data-dir=${dir}`], { env: { ...process.env, GOLEM_TEST_KEY: 'e2e', GOLEM_TEST_BROWSER: 'http://127.0.0.1:9/', PROBE_PORT: String(port) }, stdio: 'ignore' }), ask = async body => { for (let i = 0; ; i++) try { const r = await (await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: JSON.stringify(body) })).json(); if (r.e) throw Object.assign(new Error(r.e), { mine: true }); return r.v; } catch (e) { if (e.mine || i > 60) throw e; await wait(250); } }; return { p, js: js => ask({ js }), main: main => ask({ main }) }; };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-probe-')), g = start(ROOT, 9611, dir), cover = start(path.join(__dirname, 'cover'), 9612, dir + '-c');
  const until = async js => { for (let i = 0; i < 120; i++) { try { if (await g.js(js)) return; } catch { /* not yet */ } await wait(250); } throw new Error('waited too long for ' + js); };
  await until(`!!document.querySelector('.setup, #app:not([hidden]) #rail button')`); await g.js(`window.golem.call('app:setup-done').then(() => window.golem.call('prefs:set', { startPage: 'planner' })).then(() => { setTimeout(() => location.reload(), 50); return true; })`); await wait(1500); await until(`!!document.querySelector('#rail button')`); await wait(1500);
  await g.js(`(() => { const d = document.createElement('div'); d.id = 'probe'; d.style.cssText = 'position:fixed;left:50%;top:60%;width:60px;height:60px;z-index:99999;background:rgb(0,0,255)'; document.body.append(d); return true; })()`);
  const colors = [[255, 0, 0], [0, 255, 0], [255, 255, 0], [255, 0, 255], [0, 255, 255]]; let n = 0;
  const go = to => g.js(`import('/shell/js/state.js').then(s => { s.nav.go('${to}'); return true; })`);
  const shows = async nav => { const c = colors[n++ % colors.length]; await g.js(`document.querySelector('#probe').style.background = 'rgb(${c})'; true`); if (nav) await go(nav); await wait(700); const p = await g.main(`const w = win(), c = w.getContentBounds(); return electron.screen.dipToScreenPoint?.({ x: Math.round(c.x + c.width / 2 + 30), y: Math.round(c.y + c.height * 0.6 + 30) }) || {}`), got = await pixel(p.x, p.y), near = got.split(',').every((v, i) => Math.abs(v - c[i]) < 9); return near ? 'SHOWS' : `STALE(${got} want ${c})`; };
  const test = async name => {
    const r = await g.js(`(async () => { let raf = 0; const t = performance.now(), f = () => { raf++; if (performance.now() - t < 600) requestAnimationFrame(f); }; requestAnimationFrame(f); await new Promise(r2 => { setTimeout(r2, 800); }); return { vis: document.visibilityState, raf, focus: document.hasFocus() }; })()`);
    console.log(name.padEnd(48), String(r.vis).padEnd(8), 'raf', String(r.raf).padStart(3), 'focus', r.focus, '| change:', await shows(''), '| other page:', await shows('settings'), '| back:', await shows('planner'));
  };
  const over = o => cover.main(`const o = ${JSON.stringify(o)}, d = electron.screen.getPrimaryDisplay().bounds, w = new electron.BrowserWindow({ ...d, height: d.height - (o.less || 0), frame: false, show: false, resizable: false, movable: false, skipTaskbar: true, hasShadow: false, ...o.make }); if (o.top) w.setAlwaysOnTop(true, 'screen-saver'); if (o.ignore) w.setIgnoreMouseEvents(true); if (o.protect) w.setContentProtection(true); if (o.opacity) w.setOpacity(o.opacity); await w.loadURL('data:text/html,<body style="background:' + (o.make?.transparent ? 'transparent' : 'black') + '">'); w.showInactive(); w.setBounds({ ...d, height: d.height - (o.less || 0) }); if (o.later) setTimeout(() => w.setIgnoreMouseEvents(false), 300); return true`), off = () => cover.main(`for (const w of electron.BrowserWindow.getAllWindows()) w.destroy(); return true`);
  await test('baseline'); const t = { transparent: true }, solid = { make: {}, top: true };
  if (set === 'covers' || set === 'max') {
    if (set === 'max') { await g.main('win().maximize(); return true'); await wait(1000); await test('maximized, nothing over it'); }
    for (const [name, o] of [['SOLID (for comparison)', solid], ['transparent, takes clicks', { make: t, top: true }], ['transparent, clicks go through', { make: t, top: true, ignore: true }], ['transparent, through, hidden in pictures', { make: t, top: true, ignore: true, protect: true, less: 1 }], ['transparent, through, then takes clicks', { make: t, top: true, ignore: true, later: 'off' }], ['transparent, not focusable, through', { make: { ...t, focusable: false }, top: true, ignore: true }], ['solid at 1% opacity, through', { make: {}, top: true, ignore: true, opacity: 0.01 }]]) { await over(o); await wait(1800); await test(name); await off(); await wait(1500); await test('   taken away again'); }
  }
  if (set === 'life') {
    const vis = () => g.js('document.visibilityState'), w = what => g.main(`${what}; return true`), show = () => w(`electron.app.emit('second-instance')`);
    for (const x of ['hide', 'close', 'minimize']) { await w(`win().${x}()`); await wait(2000); console.log('raf', x, await vis()); await show(); await wait(1500); await test(x + ', then opened again'); }
    await over(solid); await wait(2500); await w('win().hide()'); await wait(800); await show(); await wait(800); await off(); await wait(1500); await test('hidden, opened under a solid window, then not');
    await w('win().maximize()'); await wait(800); await over(solid); await wait(2000); await w('win().minimize()'); await wait(1200); await off(); await show(); await wait(1500); await test('maximized, covered, minimized, opened');
    await go('browser'); await wait(3000); await test('stays on Browser, then leaves'); await go('planner'); await wait(1500); await test('after the Browser page');
    await go('browser'); await wait(2000); await over(solid); await wait(2000); await go('planner'); await wait(2500); await off(); await wait(1500); await test('left the Browser page while covered');
    await w(`const m = electron.app.getAppMetrics().find(x => x.type === 'GPU'); if (m) process.kill(m.pid)`); await wait(3000); await test('graphics process ended');
  }
  process.exit(0);
})().catch(e => { console.error('ERROR', e); process.exit(1); });
