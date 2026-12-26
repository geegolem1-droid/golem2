'use strict';
// The browser shows its page on the screen, not only in the list of tabs, and the lock screen comes whatever else goes wrong.
const assert = require('node:assert/strict'), http = require('node:http'), H = require('./harness.cjs'), { fakeTexts } = require('../fake-texts.cjs');
const PIN = '7391', unlock = async page => { await page.fill('#lock input', PIN); await page.click('#lock >> text=Unlock'); await page.waitForSelector('#rail button'); };
const home = async g => { await g.page.waitForSelector('#rail button'); await H.open(g, 'home'); await g.page.waitForSelector('.galaxy.on', { state: 'attached' }); };
const site = async () => { const server = http.createServer((_q, r) => { r.setHeader('Content-Type', 'text/html'); r.end('<!doctype html><title>Green</title><body style="background:#00c853">'); }); await new Promise(r => server.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } }; };
// The colour that really stands on the screen, in the middle of the place for web pages. The window comes to the front for it, because several tests share one screen.
const colour = async g => {
  const at = await g.page.evaluate(() => { const b = document.querySelector('.bx-area').getBoundingClientRect(); return { x: b.x + b.width * 0.6, y: b.y + b.height * 0.7 }; });
  return g.app.evaluate(async ({ BrowserWindow, desktopCapturer, screen }, p) => {
    const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().endsWith('/shell/index.html')), c = w.getContentBounds(), d = screen.getDisplayMatching(c); w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); await new Promise(r => setTimeout(r, 250));
    const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: d.size }), pic = (all.find(s => s.display_id === String(d.id)) || all[0]).thumbnail, size = pic.getSize(), x = Math.round((c.x + p.x - d.bounds.x) * size.width / d.size.width), y = Math.round((c.y + p.y - d.bounds.y) * size.height / d.size.height), i = (y * size.width + x) * 4, b = pic.toBitmap(); w.setAlwaysOnTop(false); return [b[i + 2], b[i + 1], b[i]];
  }, at);
};
const green = async (g, when) => { let c; for (let i = 0; i < 20; i++) { c = await colour(g); if (Math.abs(c[0]) < 12 && Math.abs(c[1] - 200) < 12 && Math.abs(c[2] - 83) < 12) return; await new Promise(r => setTimeout(r, 300)); } throw new Error(`The page is not on the screen ${when}: ${c}`); };
// A call with High John, with a microphone of the test, and the line to him as Gemini sees it.
const calling = async () => {
  const S = await fakeTexts(), g = await H.launch({ env: { GOLEM_TEST_TEXTS: JSON.stringify(S.config) } }), { page } = g; await H.ready(g); await g.call('ai:key', { provider: 'gemini', key: S.ai }); await home(g);
  await page.evaluate(() => { window.__mics = []; navigator.mediaDevices.getUserMedia = async () => { const s = new AudioContext().createMediaStreamDestination().stream; window.__mics.push(...s.getTracks()); return s; }; });
  await page.click('[aria-label="Call High John"]'); await page.waitForSelector('#voice >> text="High John is listening"'); const line = { ended: false }; S.lives.at(-1).ws.on('close', () => { line.ended = true; });
  const ended = async why => { for (let i = 0; i < 30 && !line.ended; i++) await new Promise(r => setTimeout(r, 100)); assert.ok(line.ended, 'the line to High John is still open after ' + why); }; assert.equal(line.ended, false); return { S, g, page, ended };
};
module.exports = {
  async 'browser: the page is on the screen, from Home, after a menu, after unlocking and back again'() {
    const s = await site(), g = await H.launch({ env: { GOLEM_TEST_BROWSER: s.url } }), { page } = g; await H.ready(g); await g.call('sentry:pin', { pin: PIN }); await page.reload(); await home(g); await page.click('#rail >> text=Browser'); await page.waitForSelector('.bx-tab.on >> text=Green'); await green(g, 'after Home');
    await page.click('[aria-label="More of the browser"]'); await page.waitForSelector('.popmenu'); await page.keyboard.press('Escape'); await page.waitForSelector('.popmenu', { state: 'detached' }); await green(g, 'after a menu'); await home(g); await page.click('#rail >> text=Browser'); await green(g, 'after going back and forth');
    await page.keyboard.press('Control+Shift+L'); await page.waitForSelector('#lock form'); assert.equal(await page.locator('.bx').count(), 0); await unlock(page); await page.click('#rail >> text=Browser'); await green(g, 'after unlocking'); await page.waitForSelector('.bx-tab .spin', { state: 'detached' }); assert.deepEqual(g.errors, []); await g.close(); s.close();
  },
  async 'lock: the lock screen comes at once, without loading anything, and also when the window was never told'() {
    const g = await H.launch(), { page } = g; await H.ready(g); await g.call('sentry:pin', { pin: PIN }); await page.reload(); await home(g);
    // Nothing can load any more, as when the window hangs. The lock screen has to be there all the same.
    await g.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().endsWith('/shell/index.html')).webContents; w.reload = () => {}; }); await page.keyboard.press('Control+Shift+L'); await page.waitForSelector('#lock form', { timeout: 2000 });
    assert.deepEqual(await page.evaluate(() => [...document.body.children].filter(e => !e.hidden && !e.matches('script, .lenses, #frost')).map(e => e.id)), ['sky', 'lock', 'toasts'], 'nothing of the page is left'); assert.equal(await page.evaluate(() => document.querySelector('#main').textContent + document.querySelector('#sidebar').textContent + document.querySelector('#top').textContent), ''); await unlock(page);
    await H.step('the message that Golem is locked gets lost'); await H.open(g, 'school'); await g.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().endsWith('/shell/index.html')).webContents, send = w.send; let lost = 0; w.send = (c, type, ...a) => type === 'locked' && !lost++ ? undefined : send.call(w, c, type, ...a); });
    await g.call('sentry:lock'); assert.equal(await page.locator('#lock form').count(), 0); await page.click('#rail >> text=Browser'); await page.waitForSelector('#lock form', { timeout: 3000 }); await unlock(page);
    await H.step('opening Golem again'); await H.open(g, 'school'); await g.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().endsWith('/shell/index.html')).webContents, send = w.send; let lost = 0; w.send = (c, type, ...a) => type === 'locked' && !lost++ ? undefined : send.call(w, c, type, ...a); }); await g.call('sentry:lock'); assert.equal(await page.locator('#lock form').count(), 0); await g.app.evaluate(({ app }) => { app.emit('second-instance'); }); await page.waitForSelector('#lock form', { timeout: 3000 }); await g.close();
  },
  async 'quit: every process ends, also while Golem is locked, with a web page open and in the middle of a call'() {
    const S = await fakeTexts(), s = await site(); try {
      for (const how of ['a web page open', 'locked', 'a call']) {
        const g = await H.launch({ env: { GOLEM_TEST_TEXTS: JSON.stringify(S.config), GOLEM_TEST_BROWSER: s.url } }), { page } = g; await H.ready(g); await g.call('ai:key', { provider: 'gemini', key: S.ai }); await g.call('sentry:pin', { pin: PIN }); await page.reload(); await home(g); await page.click('#rail >> text=Browser'); await page.waitForSelector('.bx-tab.on >> text=Green');
        if (how === 'locked') { await g.call('sentry:lock'); await page.waitForSelector('#lock form'); } if (how === 'a call') { await home(g); await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; }); await page.click('[aria-label="Call High John"]'); await page.waitForSelector('.john-call'); await page.waitForTimeout(500); }
        const pids = await g.app.evaluate(({ app }) => [process.pid, ...app.getAppMetrics().map(m => m.pid)]); assert.ok(pids.length > 3); await g.app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); }).catch(() => {});
        const left = () => pids.filter(p => { try { process.kill(p, 0); return true; } catch (e) { return e.code === 'EPERM'; } }); for (let i = 0; i < 80 && left().length; i++) await new Promise(r => setTimeout(r, 100)); assert.deepEqual(left(), [], 'still there after quitting with ' + how);
      }
    } finally { S.close(); s.close(); }
  },
  async 'lock: a call with High John ends, and the microphone is let go'() {
    const S = await fakeTexts(), g = await H.launch({ env: { GOLEM_TEST_TEXTS: JSON.stringify(S.config) } }), { page } = g; await H.ready(g); await g.call('ai:key', { provider: 'gemini', key: S.ai }); await g.call('sentry:pin', { pin: PIN }); await g.call('sentry:auto', { minutes: 5 }); await page.reload(); await home(g);
    await page.evaluate(() => { const md = navigator.mediaDevices; window.__mics = []; md.getUserMedia = async () => { const c = new AudioContext(), s = c.createMediaStreamDestination().stream; window.__mics.push(...s.getTracks()); return s; }; }); await page.click('[aria-label="Call High John"]'); await page.waitForSelector('.john-call'); await page.waitForFunction(() => window.__mics.length === 1 && window.__mics[0].readyState === 'live');
    await g.app.evaluate(({ powerMonitor }) => { powerMonitor.emit('lock-screen'); }); await page.waitForSelector('#lock form'); await page.waitForFunction(() => window.__mics[0].readyState === 'ended'); assert.equal(await page.locator('.galaxy, #voice').count(), 0, 'nothing moves behind the lock'); assert.equal(await page.evaluate(async () => (await import('/shell/js/john-call.js')).live.on), false); await unlock(page); await g.close(); S.close();
  },
  async 'call: Escape hangs up, and the microphone is let go'() {
    const { S, g, page, ended } = await calling(); await page.keyboard.press('Escape'); await ended('Escape'); await page.waitForSelector('.john-call', { state: 'detached' }); await page.waitForFunction(() => window.__mics.length === 1 && window.__mics[0].readyState === 'ended'); assert.deepEqual(g.errors, []); await g.close(); S.close();
  },
  async 'call: closing the window ends it at once'() {
    // Golem itself stays on here, so it is the closing window that ends the call and not the end of the whole program.
    const { S, g, ended } = await calling(); await g.call('prefs:set', { keepInTray: false }); await g.app.evaluate(({ app, BrowserWindow }) => { app.removeAllListeners('window-all-closed'); app.on('window-all-closed', () => {}); BrowserWindow.getAllWindows().find(x => x.webContents.getURL().endsWith('/shell/index.html')).close(); });
    await ended('closing the window'); assert.ok(await g.app.evaluate(({ app }) => app.isReady())); await g.close(); S.close();
  }
};
