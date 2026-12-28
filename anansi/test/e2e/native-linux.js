// Stands in for Windows in the tests. The mouse is a real one, moved with xdotool on a virtual screen, and the windows are
// real windows. What only Windows has (reading controls, hearing the name) is played by the pages and the test itself.
const { execFileSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { BrowserWindow, screen } = require('electron');
const { drag } = require('../../src/drag');
const x = (...a) => execFileSync('xdotool', a.map(String), { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BUTTON = { left: 1, middle: 2, right: 3 };
const state = { down: new Set(), front: null, order: [], log: [], ears: [], extra: [] };
const practice = () => BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible());
const isApp = (w) => w.getTitle().startsWith('Athena practice');
const describe = (w) => ({ hwnd: w.id, title: w.getTitle(), pid: isApp(w) ? 100000 + w.id : process.pid, process: w.anansiProcess || (isApp(w) ? 'explorer' : 'Athena') });
const byId = (id) => practice().find((w) => w.id === Number(id));
const stack = () => { // Front to back, as far as the test knows.
  const all = practice();
  return [...state.order.map((id) => all.find((w) => w.id === id)).filter(Boolean), ...all.filter((w) => !state.order.includes(w.id))];
};
const lift = (id) => { state.order = [Number(id), ...state.order.filter((n) => n !== Number(id))]; };
const hand = {
  to: (a, b) => { x('mousemove', Math.round(a), Math.round(b)); state.log.push(['to', Math.round(a), Math.round(b)]); },
  down: (b) => { x('mousedown', BUTTON[b]); state.log.push(['down', b]); },
  up: (b, a, c) => { x('mousemove', Math.round(a), Math.round(c), 'mouseup', BUTTON[b]); state.log.push(['up', b, Math.round(a), Math.round(c)]); },
  key: (name, down) => { x(down ? 'keydown' : 'keyup', name === 'ctrl' ? 'ctrl' : name); state.log.push([down ? 'keydown' : 'keyup', name]); },
  escape: () => { x('key', 'Escape'); state.log.push(['escape']); },
};
const borrow = async (work) => { const p = screen.getCursorScreenPoint(); try { return await work(); } finally { x('mousemove', p.x, p.y); } };
function createNative() {
  const native = {
    state,
    cursor: () => screen.getCursorScreenPoint(),
    moveTo: (a, b) => hand.to(a, b),
    buttonDown: hand.down,
    buttonUp: (b) => x('mouseup', BUTTON[b]),
    wheel: (dy) => x('click', dy > 0 ? 4 : 5),
    wheelAt: async (a, b, dy) => borrow(async () => { hand.to(a, b); x('click', dy > 0 ? 4 : 5); }),
    pressCombo: (c) => { x('key', String(c).replace('enter', 'Return').replace('escape', 'Escape').replace(/\bend$/, 'End')); state.log.push(['keys', c]); },
    personIdle: () => Infinity,
    micUsers: async () => state.mics || [],
    sinceSent: () => 1000,
    info: (id) => { const w = byId(id); return w ? describe(w) : { hwnd: id, title: '', pid: 0, process: '' }; },
    tap: (a, b, button = 'left', count = 1) => borrow(async () => { hand.to(a, b); await sleep(30); x('click', '--repeat', count, BUTTON[button]); state.log.push(['tap', Math.round(a), Math.round(b)]); await sleep(30); }),
    tapWith: (a, b, keys) => borrow(async () => { hand.to(a, b); await sleep(30); x('keydown', keys, 'click', 1, 'keyup', keys); state.log.push(['tapWith', keys]); await sleep(30); }),
    dragAt: (p, q, o) => borrow(() => drag(hand, p, q, o)),
    drag: (p, q, o) => drag(hand, p, q, o),
    lift: (id) => { state.log.push(['lift', Number(id)]); lift(id); byId(id)?.moveTop(); },
    minimized: () => false,
    desktop: () => null,
    isDesktop: () => false,
    typeAtOnce: async (t) => { x('type', '--delay', 1, t); },
    typeText: async (t) => { x('type', '--delay', 1, t); },
    isKeyDown: (vk) => state.down.has(vk),
    foreground: () => { const w = byId(state.front); return w ? describe(w) : null; },
    windows: () => [...stack().map(describe).filter((w) => w.title), ...state.extra],
    windowAt: (a, b) => { const w = stack().find((o) => { const r = o.getBounds(); return (isApp(o) || (o.getTitle() === 'Athena' && state.solid)) && a >= r.x && b >= r.y && a < r.x + r.width && b < r.y + r.height; }); return w ? describe(w) : null; },
    rect: (id) => { const w = byId(id); if (!w) return null; const b = w.getBounds(); return { x: b.x, y: b.y, width: b.width, height: b.height }; },
    layout: () => stack().map((w) => { const b = w.getBounds(); return { ...describe(w), rect: { x: b.x, y: b.y, width: b.width, height: b.height }, seeThrough: false }; }),
    keepInFront: () => false,
    raise() {},
    trash: async (file) => { const fs = require('node:fs'), path = require('node:path'), bin = path.join(path.dirname(process.env.ANANSI_TEST_HOME), 'bin'); fs.mkdirSync(bin, { recursive: true }); fs.renameSync(file, path.join(bin, path.basename(file))); state.log.push(['trash', path.basename(file)]); },
    askToClose: (id) => byId(id)?.close(),
    taskbar: () => null,
    focus: (id) => { const w = byId(id); if (!w) return false; state.front = w.id; lift(w.id); w.moveTop(); w.focus(); return true; },
  };
  // The controls of a practice page: everything in it with a data-type.
  const read = async (id) => {
    const w = byId(id);
    if (!w || !isApp(w)) return { controls: [], text: '' };
    const c = w.getContentBounds();
    const found = await w.webContents.executeJavaScript(`({ text: document.body.innerText, controls: [...document.querySelectorAll('[data-type],textarea,[contenteditable],button')].map((e) => { const r = e.getBoundingClientRect(); return { name: e.dataset.name || e.getAttribute('aria-label') || e.textContent.trim(), id: e.id, type: e.dataset.type || (e.tagName === 'BUTTON' ? 'Button' : 'Edit'), enabled: true, x: r.x, y: r.y, w: r.width, h: r.height }; }) })`);
    return { text: found.text, controls: found.controls.map((k) => ({ ...k, x: Math.round(k.x + c.x), y: Math.round(k.y + c.y), w: Math.round(k.w), h: Math.round(k.h) })) };
  };
  // A page as a chat: its text, what is being typed in it, and its buttons, the way src/uia.ps1 gives them.
  const page = async (id, code, gesture = false) => { const w = byId(id); if (!w || !isApp(w)) throw new Error('no window'); return w.webContents.executeJavaScript(`(() => { const name = (e) => (e.getAttribute('aria-label') || e.textContent).trim(), box = (e) => e.value ?? e.innerText; ${code} })()`, gesture); };
  const FOCUSED = `const e = document.activeElement; if (!e || e === document.body) return { name: document.title, type: 'Document', password: false, value: 'https://practice' }; const t = e.isContentEditable || /^(TEXTAREA|INPUT)$/.test(e.tagName); return { name: name(e), type: t ? 'Edit' : 'Button', password: e.type === 'password', value: e.type === 'password' ? null : t ? box(e) : null };`;
  native.finder = {
    chat: async (id, max = 60000) => { const w = byId(id); if (w?.anansiBlind) return null; const r = await page(id, `return { text: document.body.innerText, fields: [...document.querySelectorAll('textarea,[contenteditable]')].map(box).filter((t) => t.trim()), buttons: [...document.querySelectorAll('button')].map((b) => ({ name: name(b), enabled: !b.disabled })).filter((b) => b.name) }`); state.reads = (state.reads || 0) + 1; return { title: w.getTitle(), url: w.anansiUrl || null, ...r, text: r.text.slice(-max) }; },
    pressLast: async (id, want) => { state.log.push(['pressLast', want]); return { done: await page(id, `const b = [...document.querySelectorAll('button')].filter((x) => name(x) === ${JSON.stringify(want)}).at(-1); if (!b || !document.hasFocus()) return false; b.click(); return true;`, true) }; },
    press: async (id, c) => ({ done: await page(id, `const b = [...document.querySelectorAll('button')].filter((x) => name(x) === ${JSON.stringify(c.name)}).at(-1); if (!b) return false; b.click(); return true;`, true) }),
    snapshot: async (id) => ({ title: byId(id)?.getTitle() || '', ...(await read(id)), focused: null }),
    controls: async (id) => (await read(id)).controls,
    at: async () => ({ names: [] }),
    spot: async (_id, c) => ({ ok: true, x: c.x + c.w / 2, y: c.y + c.h / 2 }),
    focused: async () => { const w = byId(state.front); return w && isApp(w) ? page(w.id, FOCUSED).catch(() => null) : null; },
    folder: async () => state.folder || null,
    apps: async () => [],
    launch: async () => {},
  };
  // The name helper. The test says what it hears with hearName().
  native.listener = () => {
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill() { state.ears = state.ears.filter((c) => c !== child); } });
    state.ears.push(child);
    setTimeout(() => child.stdout.write(state.deaf ? `{"error":"${state.deaf}"}\n` : '{"ready":true}\n'), 50);
    return child;
  };
  state.hearName = (sure, pcm = Buffer.alloc(32000), name = 'athena') => { for (const c of state.ears) c.stdout.write(JSON.stringify({ heard: 'request', name, sure, rate: 16000, audio: pcm.toString('base64') }) + '\n'); };
  globalThis.practice = native;
  return native;
}
module.exports = { createNative };
