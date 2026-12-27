'use strict';
// On real Windows with the real Ollama: what a person sees after pressing the switch to offline mode, and after how long.
// node tests/live/offline-switch.cjs none|running|stopped. Test branch only.
const H = require('../e2e/harness.cjs'), { execFileSync } = require('node:child_process'), way = process.argv[2], wait = ms => new Promise(r => setTimeout(r, ms));
const kill = () => { for (const n of ['ollama app.exe', 'ollama.exe', 'llama-server.exe']) try { execFileSync('taskkill', ['/F', '/T', '/IM', n], { stdio: 'ignore' }); } catch { /* not there */ } };
(async () => {
  const g = await H.launch(), { page } = g; await H.ready(g); await g.call('ai:save', { provider: 'gemini' }); await H.open(g, 'chat');
  const see = () => page.evaluate(() => ({ top: [...document.querySelectorAll('#top .status')].map(x => x.textContent).join(' + '), under: document.querySelector('.composer ~ * .model, .model')?.textContent || '', note: document.querySelector('.net-note')?.textContent || '', toast: [...document.querySelectorAll('#toasts .toast')].map(x => x.textContent).join(' / '), page: document.querySelector('#main h1')?.textContent || '' }));
  const press = async (label, max = 150) => { console.log('\n== ' + label); const t = Date.now(); let last = ''; await page.click('#top .status.net'); while (Date.now() - t < max * 1000) { const s = JSON.stringify(await see()); if (s !== last) { console.log(((Date.now() - t) / 1000).toFixed(1) + 's', s); last = s; } const st = await g.call('app:state'); if (/note":"(Still online|Online\.|Offline\.)/.test(s)) break; await wait(200); void st; } const d = (await g.call('offline:get')); console.log('after', ((Date.now() - t) / 1000).toFixed(1) + 's', JSON.stringify({ on: d.on, ready: d.ready, running: d.running, fast: d.fast, program: d.program })); };
  if (way === 'none') { await press('Ollama is not installed'); }
  if (way === 'running') {
    await press('installed and running, no model yet'); console.log('getting the model'); const t = Date.now(); await g.call('offline:load', { model: 'lfm3:1.7b' }); for (;;) { const d = await g.call('offline:get'); if (!d.job) break; if (d.job.error) { console.log(d.job.error); break; } await wait(2000); } console.log('model there after', (Date.now() - t) / 1000);
    await wait(8000); await press('model there, Ollama running'); await H.open(g, 'chat'); const q = Date.now(); await page.fill('.composer textarea', 'What is 2 + 2?'); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelectorAll('.msg').length >= 2 && !document.querySelector('.thinking'), null, { timeout: 120000 }).catch(() => console.log('no answer')); console.log('answer after', (Date.now() - q) / 1000, await page.evaluate(() => [...document.querySelectorAll('.msg')].at(-1)?.textContent.slice(0, 200)));
    await wait(8000); await press('back online'); kill(); await wait(8000); await press('model there, Ollama closed'); await wait(8000); await press('back online again'); kill(); await wait(3000);
    // The program is there but does not come up: another program sits on its address.
    const blocker = require('node:net').createServer(() => {}).listen(11434, '127.0.0.1'); await wait(500); await press('something else on its address', 240); blocker.close();
  }
  console.log(g.errors); process.exit(0);
})().catch(e => { console.log(e); process.exit(1); });
