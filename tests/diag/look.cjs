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
const SITES = ['', 'https://en.wikipedia.org/wiki/Lacrosse', 'https://www.youtube.com/'];
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-data-')); install('old'); let g = await open(dir); await g.call('app:setup-done'); await g.page.reload(); await g.page.waitForSelector('#rail button'); await browse(g, 'a-647', SITES); console.log('errors', g.errors); await g.kill();
  install('new'); g = await open(dir); console.log('version', (await g.call('app:state')).app.version, 'opens on', (await g.call('app:state')).prefs.startPage); await wait(4000); screen('b-660-start'); await browse(g, 'c-660', SITES);
  await g.page.click('#rail >> text=Home'); await wait(2500); await browse(g, 'd-660-after-home'); await g.page.click('.bx-stay'); await browse(g, 'e-660-stay-on', ['https://www.google.com/search?q=lacrosse']);
  await g.call('sentry:pin', { pin: '7391' }); await g.call('sentry:lock').catch(() => {}); await g.page.waitForSelector('#lock form'); await g.page.fill('#lock input', '7391'); await g.page.click('#lock >> text=Unlock'); await g.page.waitForSelector('#rail button'); await browse(g, 'f-660-right-after-unlock', ['', 'https://en.wikipedia.org/wiki/Seattle']); console.log('errors', g.errors); await g.kill();
  g = await open(dir); await g.page.waitForSelector('#rail button, #lock form'); if (await g.page.locator('#lock form').count()) { await g.page.fill('#lock input', '7391'); await g.page.click('#lock >> text=Unlock'); await g.page.waitForSelector('#rail button'); } await browse(g, 'g-660-restarted'); await g.kill(); process.exit(0);
})().catch(e => { console.error(e); screen('z-failed'); process.exit(1); });
