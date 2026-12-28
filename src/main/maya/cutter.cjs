'use strict';
// Maya draws single pictures and cannot write a film by itself, so Golem does that: in a window nobody sees, with an empty session of its own that
// can load these pictures and Golem's fonts and nothing else. The words of a scene and its glow are laid on there too.
const fs = require('node:fs'), path = require('node:path'), { mp4 } = require('./mp4.cjs'); let count = 0;
const FONTS = path.join(__dirname, '..', '..', 'renderer', 'assets', 'fonts'), PAGE = '<!doctype html><meta charset="utf-8"><title>at 0</title><script type="module" src="page.js"></script>', POLICY = "default-src 'none'; script-src 'self'; connect-src 'self'; font-src 'self'";
function makeCutter({ BrowserWindow, session }) {
  // picture(n): the PNG of a moment. pick: which moments, in order. Gives back an MP4, or the finished pictures.
  return ({ w, h, fps, words = [], glow = 0, pick, film = false, picture, signal, quietFor = 120000 }) => new Promise((ok, no) => {
    signal?.throwIfAborted(); const ses = session.fromPartition('cutter-' + ++count, { cache: false }), fonts = new Set(words.map(t => t.font)), stills = new Map(); let win, timer, over = false, done = null;
    const end = (e, v) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener('abort', stop); try { if (win && !win.isDestroyed()) win.destroy(); } catch { /* gone already */ } try { ses.protocol.unhandle('golem'); } catch { /* gone with it */ } if (e) no(e); else ok(v); }, stop = () => end(Object.assign(new Error('Stopped.'), { name: 'AbortError' })), alive = () => { clearTimeout(timer); timer = setTimeout(() => end(new Error('Putting the film together took too long, so Golem ended it.')), quietFor); };
    const give = (body, type) => new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff' } });
    ses.protocol.handle('golem', async r => {
      const u = new URL(r.url), [, kind, name = ''] = u.pathname.split('/'); alive(); if (u.host !== 'cutter') return new Response('', { status: 403 });
      if (kind === 'page.html') return give(PAGE, 'text/html'); if (kind === 'page.js') return give(fs.readFileSync(path.join(__dirname, 'cutter-page.js')), 'text/javascript'); if (kind === 'job') return give(JSON.stringify({ w, h, fps, words, glow, pick, film }), 'application/json');
      if (kind === 'font' && fonts.has(name)) return give(fs.readFileSync(path.join(FONTS, path.basename(name) + '.woff2')), 'font/woff2'); if (kind === 'picture' && pick.includes(+name)) try { return give(picture(+name), 'image/png'); } catch { return new Response('', { status: 404 }); }
      if (kind === 'out' && r.method === 'POST') { const body = Buffer.from(await r.arrayBuffer()); if (name === 'film' && film) { const n = body.readUInt32BE(0), info = JSON.parse(body.subarray(4, 4 + n)); let at = 4 + n; const take = k => body.subarray(at, at += k); done = () => mp4({ w, h, fps, avcc: take(info.avcc), chunks: info.chunks.map(c => ({ data: take(c.size), key: c.key, at: c.at })) }); } else stills.set(+name.slice(6), body); setImmediate(finish); return give('ok', 'text/plain'); }
      return new Response('', { status: 404 });
    });
    const finish = () => { try { if (film) { if (done) end(null, done()); } else if (pick.every(n => stills.has(n))) end(null, pick.map(n => stills.get(n))); } catch (e) { end(e); } };
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^golem:\/\/cutter\//.test(d.url) })); ses.setPermissionRequestHandler((_c, _k, cb) => cb(false)); ses.setPermissionCheckHandler(() => false);
    win = new BrowserWindow({ width: 200, height: 100, show: false, skipTaskbar: true, focusable: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false, devTools: false, backgroundThrottling: false } }); const c = win.webContents;
    c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-frame-navigate', e => e.preventDefault()); c.on('page-title-updated', alive); c.on('render-process-gone', () => end(new Error('The window that puts the film together stopped working.')));
    c.on('console-message', e => { if (e.level === 'error') end(new Error('The film could not be put together: ' + String(e.message).replace(/^Uncaught (\(in promise\) )?/, '').slice(0, 200))); }); signal?.addEventListener('abort', stop, { once: true }); alive(); c.loadURL('golem://cutter/page.html').catch(e => end(e));
  });
}
module.exports = { makeCutter };
