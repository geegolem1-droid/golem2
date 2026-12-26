'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn, spawnSync, execFileSync } = require('node:child_process'), { chromium } = require('playwright-core');
const home = path.join(os.tmpdir(), 'golem-look'), exe = path.join(home, 'Golem.exe'), wait = ms => new Promise(r => setTimeout(r, ms)), setup = d => path.resolve(d, fs.readdirSync(d)[0]);
const install = d => { const r = spawnSync(setup(d), ['/S', '/currentuser', '/D=' + home], { timeout: 180000, windowsVerbatimArguments: true }); console.log('installed', d, r.status); };
const screen = name => { try { execFileSync('powershell', ['-NoProfile', '-C', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; $g=[Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${path.resolve('shots', name + '.png')}')`], { timeout: 30000 }); } catch (e) { console.log('no picture', e.message.slice(0, 100)); } };
async function open(dir) {
  const port = 9300 + Math.floor(Math.random() * 500), p = spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${dir}`], { stdio: 'ignore' }); let b = null; for (let i = 0; i < 60 && !b; i++) try { b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5000 }); } catch { await wait(300); }
  let page = null; for (let i = 0; i < 80 && !page; i++) { page = b.contexts()[0].pages().find(x => x.url() === 'golem://app/shell/index.html'); if (!page) await wait(150); } page.setDefaultTimeout(15000); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text())); await page.waitForSelector('#app:not([hidden]), .setup, #lock:not([hidden])', { state: 'attached' });
  const call = (c, i) => page.evaluate(async ([c2, i2]) => { const r = await window.golem.call(c2, i2); if (!r.ok) throw new Error(r.error); return r.value; }, [c, i]);
  return { page, errors, call, kill: async () => { try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} await wait(1200); } };
}
async function browse(g, name, sites = ['']) {
  await g.page.click('#rail >> text=Browser');
  for (const [n, url] of sites.entries()) {
    if (url) await g.call('browser:navigate', { url }); const t = Date.now(); let st, done = 0; for (let i = 0; i < 80; i++) { await wait(250); st = await g.call('browser:state'); const x = st.tabs.find(y => y.id === st.active); if (x && !x.loading) { done = Date.now() - t; if (i > 3) break; } }
    const x = st.tabs.find(y => y.id === st.active); console.log(name, JSON.stringify([x.url, x.title, 'loading', x.loading, x.error, 'after', done])); console.log('   body', await g.page.evaluate(() => [...document.body.children].filter(e => !e.hidden).map(e => e.tagName + '#' + e.id + '.' + (e.getAttribute('class') || '')).join(' ') + ' shown=' + JSON.stringify(document.querySelector('.bx-area').getBoundingClientRect()))); await wait(700); screen(`${name}-${n}`);
  }
}

const http = require('node:http');
// The colour in the middle of the place for web pages, as Windows shows it on the screen.
const pixel = async g => { const r = await g.page.evaluate(() => { const b = document.querySelector('.bx-area')?.getBoundingClientRect(); return b && { x: b.x + b.width * 0.6, y: b.y + b.height * 0.7, sx: screenX, sy: screenY, d: devicePixelRatio, ox: (outerWidth - innerWidth) / 2 }; }); if (!r) return 'no area'; const x = Math.round((r.sx + r.ox + r.x) * r.d), y = Math.round((r.sy + r.y) * r.d); try { return execFileSync('powershell', ['-NoProfile', '-C', `Add-Type -AssemblyName System.Drawing; $i=New-Object Drawing.Bitmap 1,1; $g=[Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(${x},${y},0,0,$i.Size); $c=$i.GetPixel(0,0); "$($c.R),$($c.G),$($c.B)"`], { encoding: 'utf8', timeout: 30000 }).trim(); } catch { return '?'; } };
const go = (g, p) => g.page.click(`#rail >> text=${p}`), unlock = async g => { await g.page.fill('#lock input', '7391'); await g.page.click('#lock >> text=Unlock'); await g.page.waitForSelector('#rail button'); };
(async () => {
  const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>Green</title><body style="background:#00c853">'); }); await new Promise(r => server.listen(47999, '127.0.0.1', r)); const GREEN = 'http://127.0.0.1:47999/x';
  const see = async (g, name) => { await go(g, 'Browser'); await wait(600); await g.call('browser:navigate', { url: GREEN }); await wait(1500); const st = await g.call('browser:state'), x = st.tabs.find(y => y.id === st.active); console.log(name, 'loading', x.loading, x.title, 'pixel', await pixel(g)); };
  const lock = async (g, from, how) => { await go(g, from); await wait(1500); const t = Date.now(); if (how === 'key') await g.page.keyboard.press('Control+Shift+L'); let ok = true; try { await g.page.waitForSelector('#lock form', { timeout: 8000 }); } catch { ok = false; } console.log('lock from', from, ok ? `lock screen after ${Date.now() - t} ms` : 'NO LOCK SCREEN', JSON.stringify(g.errors.splice(0)).slice(0, 300)); if (ok) await unlock(g); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-data-')); install('old'); let g = await open(dir); await g.call('app:setup-done'); await g.page.reload(); await g.page.waitForSelector('#rail button'); await g.call('sentry:pin', { pin: '7391' }); await see(g, '6.4.7'); await g.page.reload(); await g.page.waitForSelector('#rail button');
  // the update comes while the old one still runs, with a page open
  await see(g, '6.4.7 again'); install('new'); await wait(1500); console.log('Golem still running after the update:', execFileSync('powershell', ['-NoProfile', '-C', '@(Get-Process Golem -ErrorAction SilentlyContinue).Count'], { encoding: 'utf8' }).trim()); await g.kill();
  g = await open(dir); console.log('version', (await g.call('app:state')).app.version); await g.page.reload(); await g.page.waitForSelector('#rail button'); await wait(20000); await see(g, '6.6.0 after 20 s on Home');
  for (const p of ['Home', 'Chats', 'School', 'Browser', 'Home']) await lock(g, p, 'key');
  await see(g, '6.6.0 after locking five times'); for (let i = 0; i < 6; i++) { await go(g, 'Home'); await wait(700); await go(g, 'Browser'); await wait(300); } await see(g, '6.6.0 after going back and forth'); await lock(g, 'Home', 'key'); await see(g, '6.6.0 once more'); console.log('audit', JSON.stringify((await g.call('audit:list', {}).catch(e => [e.message])).filter?.(r => r.outcome === 'failed').slice(0, 5)));
  await g.kill(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
