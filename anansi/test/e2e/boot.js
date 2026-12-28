// Runs inside the real app. Everything is the shipped code; only Windows and Google are played by stand-ins.
const { app, BrowserWindow, screen } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('./server');
const OUT = process.env.ANANSI_OUT;
const only = process.env.ANANSI_ONLY ? new RegExp(process.env.ANANSI_ONLY, 'i') : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const x = (...a) => execFileSync('xdotool', a.map(String)).toString();
const results = [];
const need = (ok, why) => { if (!ok) throw new Error(why); };
async function until(what, test, ms = 6000) { for (const end = Date.now() + ms; ; await sleep(40)) { const v = await test(); if (v) return v; if (Date.now() > end) throw new Error(`Waited too long for: ${what}`); } }
async function step(name, run) {
  if (only && !only.test(name)) return;
  const t = Date.now();
  try { const note = await run(); results.push({ name, ok: true, ms: Date.now() - t, note }); console.log(`ok   ${name}${note ? `: ${note}` : ''}`); } catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`FAIL ${name}: ${e.stack.split('\n').slice(0, 4).join('\n')}`); await shot(`fail-${results.length}`).catch(() => {}); }
}
const shot = async (name, region) => { execFileSync('import', ['-window', 'root', ...(region ? ['-crop', region, '+repage'] : []), path.join(OUT, `${name}.png`)]); };
process.on('unhandledRejection', (e) => { console.log('UNHANDLED', e?.stack || e); results.push({ name: 'nothing is left unhandled', ok: false, error: String(e?.message || e) }); });

(async () => {
  const google = await start();
  process.env.ANANSI_GEMINI_URL = google.url;
  process.env.ANANSI_TEST_NATIVE = path.join(__dirname, 'native-linux.js');
  process.env.ANANSI_TEST_HOME = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'athena-home-')), 'me');
  for (const d of ['Desktop', 'Downloads', 'Documents', 'Pictures', 'Music', 'Videos']) fs.mkdirSync(path.join(process.env.ANANSI_TEST_HOME, d), { recursive: true });
  const data = app.getPath('userData');
  if (process.env.ANANSI_LIVE_GLASS) delete process.env.ANANSI_TEST_GLASS;
  require('../../dist/main.js');
  await app.whenReady();
  const win = (title) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === title);
  const panel = await until('the panel', () => win('Athena'), 15000);
  const senses = await until('the senses', () => win('Athena senses'), 15000);
  await sleep(2500);
  const js = (w, code) => w.webContents.executeJavaScript(code);
  const P = (code) => js(panel, code);
  // A microphone that is silent, because the test sends the sound itself, and a camera that sees whatever is drawn on fakeView.
  await js(senses, `window.fakeView = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }); fakeView.getContext('2d').fillRect(0, 0, 640, 480);
    navigator.mediaDevices.getUserMedia = async (c) => { if (c.video) return fakeView.captureStream(15); return new AudioContext().createMediaStreamDestination().stream; }; 1`);
  await P("anansi.call('set-key', 'gemini', 'test-key')");
  for (const w of BrowserWindow.getAllWindows()) if (w.getTitle() === 'Athena settings') w.close();
  const native = globalThis.practice, { state } = native;
  const W = screen.getPrimaryDisplay().bounds.width, mid = Math.round(W / 2);
  const mode = () => P("big ? 'big' : island || 'flat'");
  const mouse = (a, b) => x('mousemove', a, b);
  const away = async () => { mouse(300, 600); await until('the big view to close', async () => (await mode()) !== 'big'); };
  const text = () => P("[$('said').textContent, $('answer').innerText].join(' / ')");
  // Speech: pieces of a tenth of a second from the microphone, as the real one sends them.
  const speech = async (tenths, level = 0.08, mark = 1) => { for (let i = 0; i < tenths; i++) { await js(senses, `anansi.send('sense-audio', { data: ${JSON.stringify(Buffer.alloc(3200, mark).toString('base64'))}, level: ${level} })`); await sleep(20); } };
  const silence = (tenths = 18) => speech(tenths, 0.0005, 0);
  const asleep = () => until('sleep', async () => !(await P('state.called')) && (await mode()) === 'flat', 14000);
  const sentAudio = () => google.heard.filter((m) => m.realtimeInput?.audio).length;
  const page = async (title, body, { x: a = 100, y: b = 200, w = 500, h = 360, process: p } = {}) => {
    const o = new BrowserWindow({ x: a, y: b, width: w, height: h, title: `Athena practice ${title}`, frame: false, webPreferences: { backgroundThrottling: false } });
    if (p) o.anansiProcess = p;
    await o.loadURL(`data:text/html,${encodeURIComponent(`<title>Athena practice ${title}</title><style>body{margin:0;font:15px sans-serif;background:#f4f4f4}</style>${body}`)}`);
    native.focus(o.id); await sleep(250);
    return o;
  };
  const ctx = { app, BrowserWindow, google, native, state, panel, senses, P, js, win, page, mouse, away, mode, text, speech, silence, asleep, sentAudio, sleep, until, need, step, shot, x, mid, W, data, results };
  // ANANSI_FILES=14 runs only 1-quiet.js and 4-watch.js, so that several can run side by side.
  for (const f of fs.readdirSync(path.join(__dirname, 'steps')).sort().filter((f) => !process.env.ANANSI_FILES || process.env.ANANSI_FILES.includes(f[0]))) await require(path.join(__dirname, 'steps', f))(ctx);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${results.length - bad} of ${results.length} passed`);
  google.stop();
  app.quitting = true;
  app.exit(bad ? 1 : 0);
})().catch((e) => { console.log('BOOT', e.stack); app.exit(2); });
