'use strict';
// The sealed room: where a script that came with a skill runs. It is a window nobody sees, with an empty session of its own. Inside there is
// a small disk in memory, Python (Pyodide) or a small stand-in for Node, and nothing else: no internet, no file of this PC, no Golem page, no
// key, no other program. A script gets the files of its own skill and what the agent hands it. What it makes comes back as data.
const fs = require('node:fs'), path = require('node:path'); const { ready, part, isNew } = require('./node-code.cjs');
const HERE = path.join(__dirname, '../../room'), PYODIDE = () => path.dirname(require.resolve('pyodide/package.json')), FFLATE = () => path.join(path.dirname(require.resolve('fflate')), '../esm/browser.js'), PARTS = new Set(['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json' };
// unsafe-eval: Python and old Node code are read as text. What they could reach with it is this room, which is all they have anyway.
const CSP = "default-src 'none'; script-src golem://room 'unsafe-eval' 'wasm-unsafe-eval'; connect-src golem://room; worker-src golem://room; base-uri 'none'; form-action 'none'";
const LONGEST = 120000, MOST = 25e6, MANY = 60, ALL = 60e6, CWD = '/skill', IN = '/mnt/user-data/uploads', OUT = '/mnt/user-data/outputs', FOLDERS = [CWD, IN, OUT, '/home/claude', '/tmp'];
const frame = (job, files) => { const list = Buffer.from(JSON.stringify({ ...job, files: files.map(f => [f.path, f.data.length]) })), n = Buffer.alloc(4); n.writeUInt32BE(list.length); return Buffer.concat([n, list, ...files.map(f => f.data)]); };
function unframe(b) { const n = b.readUInt32BE(0), r = JSON.parse(b.subarray(4, 4 + n).toString('utf8')); let at = 4 + n; r.files = (Array.isArray(r.files) ? r.files : []).slice(0, MANY).map(([p, size]) => { const data = Buffer.from(b.subarray(at, at + size)); at += size; return { path: String(p), data }; }); return r; }
let count = 0;

function makeRoom({ BrowserWindow, session }) {
  // files: [{ path, data }]. main: which of them to run. packages and wheels: Python packages by name, and their files, see wheels.cjs.
  return async ({ kind, main, args = [], stdin = '', files, packages = [], wheels = new Map(), lock = '{}', signal, longest = LONGEST }) => {
    const ses = session.fromPartition('sealed-room-' + ++count, { cache: false }), code = new Map(files.map(f => [f.path, f.data])), up = p => code.get(path.posix.join(path.posix.dirname(p), 'package.json'))?.toString('utf8') || (path.posix.dirname(p) === '/' ? '' : up(path.posix.dirname(p))), job = frame({ kind, main, args, stdin, packages, cwd: CWD, folders: FOLDERS, most: MOST, many: MANY, ...(kind === 'script' ? { isNew: isNew(code.get(main).toString('utf8'), main, up(main)) } : {}) }, files); let given = false, tell;
    const answer = (status, body = '', type = 'text/plain') => new Response(body, { status, headers: { 'Content-Type': type, 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'X-DNS-Prefetch-Control': 'off' } }), result = new Promise(ok => { tell = ok; });
    ses.protocol.handle('golem', async r => {
      const u = new URL(r.url), name = decodeURIComponent(u.pathname.slice(1)); if (u.host !== 'room') return answer(403);
      if (r.method === 'POST' && name === 'done') { const b = Buffer.from(await r.arrayBuffer()); tell(b.length > ALL ? { out: '', err: 'What it made is too large to keep.', code: 1, files: [] } : unframe(b)); return answer(200); } if (r.method !== 'GET') return answer(405);
      if (name === 'job') { if (given) return answer(404); given = true; return answer(200, job, 'application/octet-stream'); }
      if (name === 'wheels/lock.json') return answer(200, lock, TYPES['.json']); if (name.startsWith('wheels/')) { const w = wheels.get(name.slice(7)); return w ? answer(200, w, 'application/zip') : answer(404); }
      if (name.startsWith('disk/')) { const b = code.get(name.slice(4)); return b ? answer(200, ready(b.toString('utf8'), name.slice(4)), name.endsWith('.json') ? TYPES['.json'] : TYPES['.mjs']) : answer(404); }
      if (name.startsWith('node/') && name.endsWith('.mjs')) return answer(200, part(name.slice(5, -4), u.searchParams.get('n') || ''), TYPES['.mjs']); if (name === 'fflate.mjs') return answer(200, await fs.promises.readFile(FFLATE()), TYPES['.mjs']);
      const own = /^(room|python|script|node)\.(html|mjs)$/.test(name) ? path.join(HERE, name) : name.startsWith('pyodide/') && PARTS.has(name.slice(8)) ? path.join(PYODIDE(), name.slice(8)) : ''; if (!own) return answer(404);
      return answer(200, await fs.promises.readFile(own), TYPES[path.extname(own)] || 'application/octet-stream');
    });
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !d.url.startsWith('golem://room/') })); ses.setPermissionRequestHandler((_c, _k, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', e => e.preventDefault());
    const win = new BrowserWindow({ width: 200, height: 100, show: false, skipTaskbar: true, focusable: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false, devTools: false, disableDialogs: true, backgroundThrottling: false } }), c = win.webContents; let timer, over = false;
    c.setAudioMuted(true); c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-frame-navigate', e => e.preventDefault()); c.on('will-attach-webview', e => e.preventDefault()); c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    const stopped = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`It was still not finished after ${Math.round(longest / 1000)} seconds, so Golem ended it.`)), longest); const stop = () => no(signal.reason instanceof Error ? signal.reason : Object.assign(new Error('Stopped.'), { name: 'AbortError' })); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true }); c.on('render-process-gone', () => { if (!over) no(new Error('It used more memory than there is, or broke down, so Golem ended it.')); }); });
    try { await Promise.race([c.loadURL('golem://room/room.html'), stopped]); const r = await Promise.race([result, stopped]); return { out: String(r.out || ''), err: String(r.err || ''), code: Number.isInteger(r.code) ? r.code : 1, files: r.files }; }
    finally { over = true; clearTimeout(timer); stopped.catch(() => {}); try { if (!c.isDestroyed()) c.forcefullyCrashRenderer(); } catch { /* already gone */ } if (!win.isDestroyed()) win.destroy(); try { ses.protocol.unhandle('golem'); } catch { /* gone with it */ } }
  };
}
module.exports = { makeRoom, CWD, IN, OUT, FOLDERS };
