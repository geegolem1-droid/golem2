'use strict';
const { putAside, onlyFirstSeconds } = require('./core/aside.cjs');
const { app, BrowserWindow, clipboard, ClipboardItem, WebContentsView, Menu, Notification, Tray, dialog, globalShortcut, ipcMain, nativeImage, nativeTheme, powerMonitor, protocol, safeStorage, session, shell, webFrameMain } = require('electron');
const fs = require('node:fs'), path = require('node:path'), tls = require('node:tls');
const { createCore } = require('./core/core.cjs'), { Ipc } = require('./core/ipc.cjs'), { register } = require('./channels.cjs');
const { handler, PRIVILEGES } = require('./protocol.cjs'), { importOld, removeOld, finishRemoval } = require('./import-old.cjs');
const { guard: guardFrozen, holdWeb } = require('./core/frozen.cjs'), { redact } = require('./core/redact.cjs'), { watchFrames } = require('./creations/frames.cjs');
const { GolemBrowser } = require('./browser.cjs');
const HOME = 'golem://app/shell/index.html', ICON = path.join(__dirname, '..', 'renderer', 'assets', 'icon.png');
protocol.registerSchemesAsPrivileged(PRIVILEGES);
app.setName('golem-desktop'); // same data folder as 2.2
app.setAppUserModelId('com.golem.commandcenter');
if (process.platform === 'win32') app.enableSandbox();
let win = null, tray = null, core = null, quitting = false, frames = null;

// Windows DPAPI through Electron. The stand-in only exists in a source checkout, for automated tests on Linux.
function protector() {
  if (!app.isPackaged && process.env.GOLEM_TEST_KEY) return require('../../tests/protector.cjs')(process.env.GOLEM_TEST_KEY);
  const weak = process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text';
  return { available: () => safeStorage.isEncryptionAvailable() && !weak, label: process.platform === 'win32' ? 'windows-dpapi' : 'os-keychain', wrap: t => safeStorage.encryptString(t), unwrap: b => safeStorage.decryptString(b) };
}
const send = (type, data) => { if (win && !win.isDestroyed() && !core?.sentry.locked) win.webContents.send('golem:event', type, data); };
const webs = () => [core?.browser].filter(Boolean); // the places in the window where a web page is drawn
const signal = type => { if (type === 'locked') webs().forEach(w => w.hide()); if (win && !win.isDestroyed()) win.webContents.send('golem:event', type); };
function openLink(url) { let u; try { u = new URL(url); } catch { return; } if (u.protocol === 'https:') { if (core?.browser) try { core.browser.start(u.href, { reveal: true }); } catch (e) { send('toast', e.message); } else shell.openExternal(u.href); } }
// Frozen: the window stays and can be read, but only the PIN makes it do things again. Work that runs already goes on; a call and the microphone end.
function freezeNow() { const s = core.sentry.describe(); if (!s.set || s.frozen) { show(); send('browser-key', 'freeze'); return; } freeze(); }
function freeze() { core.sentry.freeze(); webs().forEach(w => w.leaveFull()); send('sentry', core.sentry.describe()); try { core.talk?.end('Golem is frozen.'); core.voice?.stop(); } catch (e) { core.audit.add({ action: 'The microphone did not stop when Golem was frozen', outcome: 'failed', detail: redact(e.message) }); } }
function lockNow() { if (core.sentry.describe().set) core.lockNow(); else { show(); send('browser-key', 'lock'); } }
function show(view) { if (!win) createWindow(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (core?.sentry.locked) signal('locked'); if (view) send('open', view); else if (closed) send('opened'); closed = false; } // whoever opens a locked Golem gets the lock screen, also if the window missed it before
let touched = 0;
// A password on the clipboard: Windows is told to keep it out of its history and off other devices, and it goes again if it is still there.
const APART = 'electron application/osclipboard;format="ExcludeClipboardContentFromMonitorProcessing"';
const secretClip = { put: text => clipboard.write([new ClipboardItem({ 'text/plain': text, ...(process.platform === 'win32' ? { [APART]: new Blob([new Uint8Array(4)]) } : {}) })]), async clear(text) { if (await clipboard.readText() === text) clipboard.clear(); } };
let closed = false; // closed to the tray, so opening it again starts on the start page

function guard(contents) {
  contents.setWindowOpenHandler(({ url }) => { if (url.startsWith('golem://app/_blob/')) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: undefined } } }; openLink(url); return { action: 'deny' }; });
  // A creation runs in a frame of its own. It can never open the browser or leave its page.
  contents.on('will-frame-navigate', e => { if (!e.isMainFrame) { if (!/^golem:\/\/(creation|viewer|app\/_letter)\//.test(e.url)) e.preventDefault(); return; } if (e.url !== HOME) { e.preventDefault(); openLink(e.url); } });
  contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); // the one way out that a page's own rules do not cover
  contents.on('will-attach-webview', e => e.preventDefault());
  // Ctrl+L locks from everywhere in Golem's own windows, also while a page inside a creation has the keyboard or a dialog is open.
  const lockKey = c => c.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.control || k.meta) && !k.alt && k.key.toLowerCase() === 'l' && core?.prefs.get().setupDone && !core.sentry.locked) { e.preventDefault(); if (!k.isAutoRepeat) (k.shift ? freezeNow : lockNow)(); } }); lockKey(contents); contents.on('did-create-window', w => lockKey(w.webContents));
}
function lockSession() {
  session.defaultSession.setSpellCheckerEnabled(false); // its word lists would be downloaded from the internet
  const ses = session.defaultSession, mine = new Set(['golem:', 'devtools:', 'blob:', 'data:']);
  ses.webRequest.onBeforeRequest((d, cb) => { let p = ''; try { p = new URL(d.url).protocol; } catch { /* blocked below */ } cb({ cancel: !(mine.has(p) || (p === 'file:' && d.url.endsWith('/old-storage.html'))) }); }); // pages never reach the internet; the main process does
  // Golem's own page may put text on the clipboard (the Copy buttons), a page inside a creation may not. Nobody may read it.
  const allowed = (contents, kind, details) => kind === 'clipboard-sanitized-write' ? contents === win?.webContents && details?.isMainFrame !== false : kind === 'media' && contents === win?.webContents && details?.isMainFrame !== false && !core?.sentry.locked && !core?.sentry.frozen;
  ses.setPermissionRequestHandler((c, kind, cb, details) => cb(allowed(c, kind, details)));
  ses.setPermissionCheckHandler((c, kind, _o, details) => allowed(c, kind, details));
}
// The bar at the top always shows the dark sky through it, in the light theme too, so the window buttons are always light.
const titleBar = { color: '#00000000', symbolColor: '#d6d3ca', height: 56 };
function createWindow() {
  const saved = core.store.get('window', {});
  win = new BrowserWindow({ width: saved.width || 1440, height: saved.height || 920, minWidth: 760, minHeight: 560, title: 'Golem', icon: ICON, show: false, backgroundColor: '#0b0a0a', autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: titleBar,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, spellcheck: false, devTools: !app.isPackaged || core.prefs.get().developer } });
  if (saved.maximized) win.maximize();
  // When the owner last used the real mouse or keyboard here. Passwords are only filled in right after that (logins/filler.cjs).
  win.webContents.on('before-mouse-event', (_e, m) => { if (m.type === 'mouseDown') touched = Date.now(); }); win.webContents.on('before-input-event', (_e, k) => { if (k.type === 'keyDown') touched = Date.now(); });
  guard(win.webContents); frames = watchFrames(win.webContents, { fromId: webFrameMain.fromId, metrics: () => app.getAppMetrics(), kill: pid => process.kill(pid), again: urls => send('made-again', urls) });
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) win.show(); });
  win.on('close', e => {
    webs().forEach(w => w.leaveFull()); // first, so that the window is remembered the way it was before the video
    if (!win.isMinimized()) core.store.set('window', { ...win.getNormalBounds(), maximized: win.isMaximized() });
    if (!quitting && core.prefs.get().keepInTray && tray) { e.preventDefault(); win.hide(); closed = true; }
  });
  win.on('focus', () => core.mind?.breakpoint('You opened Golem')); win.on('closed', () => { win = null; webs().forEach(w => w.dispose()); core?.desks?.closeAll(); core?.canvasWeb?.stop('Golem closed.'); core?.canvasWeb?.closeAll(); });
  // When Golem's own page loads again, for example after the lock, the browser waits until its page is back.
  win.webContents.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) { webs().forEach(w => w.hide()); core.endVoiceCall?.(); } });
  win.webContents.once('did-finish-load', () => { core.opened = true; });
  win.webContents.on('render-process-gone', (_e, d) => { core.audit.add({ action: 'The window stopped working and was reopened', outcome: 'failed', detail: d.reason }); if (!quitting && d.reason !== 'clean-exit') setTimeout(() => win?.reload(), 500); });
  win.loadURL(HOME);
}
function showNotice(n) {
  if (!Notification.isSupported()) return;
  const locked = core?.sentry.locked, toast = new Notification({ title: locked ? 'Golem' : n.title, body: locked ? 'Unlock Golem to read this.' : n.body, icon: ICON, silent: false });
  toast.on('click', () => show(n.open || 'notices')); toast.show();
}
const ui = {
  about: () => ({ version: app.getVersion(), platform: process.platform, packaged: app.isPackaged, electron: process.versions.electron, folder: core.dir }),
  secretClip, unseen: on => { if (win && !win.isDestroyed()) win.setContentProtection(on); }, pressed: () => Date.now() - touched < 3000, openLink, send, freeze, reload: () => { if (win) win.webContents.reload(); },
  // Only pages from the fixed list in core/windows-pages.cjs get here.
  ...(process.platform === 'win32' || (!app.isPackaged && process.env.GOLEM_TEST_KEY) ? { windowsPages: id => shell.openExternal('ms-settings:' + id) } : {}),
  // The page of a video call opens in the PC's own browser. Golem's browser never gets the camera or the microphone.
  callPage: url => { if (/^https:\/\/golem-john-\w+\.[\w-]+\.workers\.dev\/live#[\w-]{43}\.(john|tutor|chronos)$/.test(url)) shell.openExternal(url); },
  // Links in calendar events: a page in Golem's browser, or in the PC's own one. Both only get http and https.
  page: (url, { email = '' } = {}) => { if (/^https?:\/\//i.test(url)) core.browser.start(url, { reveal: true, email }); }, outside: url => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); },
  openFolder: () => shell.openPath(core.dir),
  async chooseAnansi() { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Athena application', extensions: ['exe'] }] }); return r.canceled ? '' : r.filePaths[0]; },
  launchAnansi: executable => shell.openPath(executable),
  async save(name, data) { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), path.basename(name)) }); if (r.canceled || !r.filePath) return false; await fs.promises.writeFile(r.filePath, data); return true; },
  // A file too big to hold: it goes to the disk piece by piece. When it breaks off, the half file goes again.
  // Prints a page that holds one email. Its window is never seen, runs no script and goes nowhere else.
  async print(url) {
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false } }); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-frame-navigate', e => e.preventDefault());
    try { await w.loadURL(url); if (!app.isPackaged && process.env.GOLEM_TEST_KEY) return (await w.webContents.printToPDF({})).length > 1000; return await new Promise((ok, no) => w.webContents.print({ silent: false, printBackground: true }, (done, why) => done || /cancel/i.test(why || '') ? ok(done) : no(new Error('Windows did not print it' + (why ? `: ${why}` : '.'))))); } finally { w.destroy(); }
  },
  async saveParts(name, size, piece) {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), path.basename(name)) }); if (r.canceled || !r.filePath) return false; const out = r.filePath + '.part', file = await fs.promises.open(out, 'w');
    try { for (let at = 0; at < size;) { const got = Buffer.from(await new Response(await piece(at, Math.min(size, at + 16 * 1048576) - 1)).arrayBuffer()); if (!got.length) throw new Error('The file broke off. Try again.'); await file.write(got); at += got.length; } await file.close(); await fs.promises.rename(out, r.filePath); return true; }
    catch (e) { await file.close().catch(() => {}); await fs.promises.rm(out, { force: true }); throw e; }
  },
  async pick(filters) { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters }); if (r.canceled || !r.filePaths[0]) return null; return { name: path.basename(r.filePaths[0]), data: await fs.promises.readFile(r.filePaths[0]) }; },
  // A small copy of one of Golem's own pictures, for a strip or a card.
  thumb: (file, width) => { try { const p = nativeImage.createFromPath(file); return p.isEmpty() ? '' : 'data:image/jpeg;base64,' + p.resize({ width }).toJPEG(74).toString('base64'); } catch { return ''; } },
  jpeg: data => { try { return nativeImage.createFromBuffer(data).toJPEG(94); } catch { return null; } },
  // Only the paths, so that many large files are read one at a time. Opens where downloads land.
  async pickPaths({ folder = false, filters }) { const r = await dialog.showOpenDialog(win, { defaultPath: app.getPath('downloads'), properties: folder ? ['openDirectory'] : ['openFile', 'multiSelections'], ...(folder ? {} : { filters }) }); return r.canceled ? [] : r.filePaths; },
  removeOldCopies: () => removeOld(core)
};
function applyPrefs(p) {
  nativeTheme.themeSource = p.theme;
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: p.startWithWindows, args: ['--hidden'] });
  globalShortcut.unregisterAll();
  const bind = (keys, fn) => { if (!keys) return; try { if (!globalShortcut.register(keys, fn)) send('toast', `Another app already uses ${keys}.`); } catch { send('toast', `${keys} is not a valid shortcut.`); } };
  bind(p.hotkey, () => { if (win?.isVisible() && win.isFocused()) win.hide(); else show(); });
  core.extraShortcuts?.(bind, p);
}
function makeTray() {
  try { tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 })); } catch { return; }
  tray.setToolTip('Golem');
  const menu = () => tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Golem', click: () => show() }, { label: core.permissions.settings().paused ? 'Resume Golem' : 'Pause Golem', click: () => { const paused = !core.permissions.settings().paused; core.permissions.setPaused(paused); if (paused) core.stopEverything('Golem was paused'); send('permissions', core.permissions.describe()); menu(); } }, { type: 'separator' }, { label: 'Quit Golem', click: () => { quitting = true; app.quit(); } }]));
  menu(); tray.on('click', () => show()); core.trayMenu = menu;
}
function openCore() {
  const dir = app.getPath('userData');
  for (;;) {
    try { return createCore({ dir, protector: protector(), showNotice }); }
    catch (e) {
      if (e.name !== 'KeyringError') throw e;
      const canReset = e.code !== 'no-protection';
      if (canReset && e.code !== 'missing' && onlyFirstSeconds(dir)) { putAside(dir); continue; }
      const pick = dialog.showMessageBoxSync({ type: 'warning', title: 'Golem', message: 'Golem cannot unlock its data', detail: e.message + (canReset ? '\n\nYou can put the locked data aside and start fresh. Nothing is deleted, and you can then restore an exported backup in Systems.' : ''), buttons: canReset ? ['Quit', 'Put it aside and start fresh'] : ['Quit'], defaultId: 0, cancelId: 0 });
      if (pick !== 1) return null;
      putAside(dir);
    }
  }
}
function wireEvents() {
  core.chats.listeners.add(e => { if (e.type === 'list' || e.type === 'end') send('chats', core.chats.list()); if (e.type !== 'list') send('chat', e); });
  core.permissions.listeners.add(list => { send('approvals', list); const top = list[0]; if (top && !core.gidbot?.handles(top.id) && !win?.isFocused()) showNotice({ title: 'Golem needs your OK', body: top.title + ': ' + top.summary, open: 'approvals' }); });
  core.audit.listeners.add(row => send('audit', row));
  core.notices.listeners.add(() => send('notices', core.notices.list().slice(0, 100)));
  core.records.listeners.add(() => send('records'));
  core.prefs.listeners.add((p, patch) => { applyPrefs(p); send('prefs', p); void patch; });
  core.store.on('change', name => { if (name === 'memory') send('memory', core.memory.list({ status: 'pending' }).length); else if (name === 'ext') send('records'); else if (name === 'meta') send('meta', core.store.get('meta', {})); });
  core.store.on('problem', e => send('toast', 'Golem could not save to disk: ' + redact(e.message)));
}
async function start() {
  try { tls.setDefaultCACertificates([...tls.getCACertificates('bundled'), ...tls.getCACertificates('system')]); } catch { /* managed school PCs may add their own certificates to Windows */ }
  lockSession();
  core = openCore(); if (!core) { quitting = true; return app.quit(); }
  if (!core.store.get('legacy-browser-sign-in-cleared', false)) {
    try {
      const legacySession = session.fromPartition('persist:golem-x');
      await legacySession.clearStorageData(); await legacySession.clearCache(); await legacySession.clearAuthCache?.();
      core.store.set('legacy-browser-sign-in-cleared', true);
    } catch (e) { core.audit.add({ action: 'Could not clear old browser sign-in data', outcome: 'failed', detail: redact(e.message) }); }
  }
  protocol.handle('golem', handler({ letter: (...a) => { if (core.sentry.locked) throw new Error('locked'); return core.letters.answer(...a); }, blobs: id => { if (core.sentry.locked) throw new Error('locked'); const apart = core.studio?.blob(id); if (apart) return { type: apart.type, name: apart.name, show: core.files.canShow(apart.type), data: apart.data }; const f = core.files.info(id); return { type: f.type, name: f.name, show: core.files.canShow(f.type), data: core.files.read(id) }; }, creation: (id, n) => { if (core.sentry.locked) throw new Error('locked'); return core.shownCreation(id, n); }, opened: (token, range) => { if (core.sentry.locked) throw new Error('locked'); return core.shelf.answer(token, range); } }));
  try { await importOld(core); } catch (e) { core.audit.add({ action: 'Moving Golem 2.2 data failed', outcome: 'failed', detail: e.message }); core.store.set('meta', { ...core.store.get('meta', {}), importError: redact(e.message) }); }
  const ipc = new Ipc(ipcMain); ipc.guard = guardFrozen(core.sentry); ipc.saving = fn => core.store.saving(fn); core.ui = ui; core.show = show; core.showLock = () => signal('locked');
  const pretendWeb = !app.isPackaged && process.env.GOLEM_TEST_BROWSER; // tests use a small web server of their own in place of Google
  core.browser = ui.browser = new GolemBrowser({ ...(pretendWeb ? { home: pretendWeb + 'home', signInAt: pretendWeb } : {}), WebContentsView, session, store: core.store, getWindow: () => win, send, show, openOutside: url => shell.openExternal(url), isLocked: () => core.sentry.locked, isFrozen: () => core.sentry.frozen, hasPin: () => core.sentry.describe().set });
  core.windows = { BrowserWindow, session }; core.chats.tryOut = require('./creations/tryout.cjs').makeTryOut({ BrowserWindow, session }); core.showNotice = n => { if (!win?.isFocused() && core.prefs.get().notifications) showNotice(n); }; register(ipc, core, ui); require('./features.cjs').install({ core, ipc, ui, app, getWindow: () => win });
  require('./anansi/install.cjs').install({ core, ui, app, shell });
  try {
    core.anansi.updateGuide();
    if (core.supermemory.on && core.supermemory.state().send.library) core.supermemory.sync().catch(error => core.audit.add({ action: 'Athena knowledge sync failed', outcome: 'failed', detail: redact(error.message) }));
  } catch (error) {
    core.audit.add({ action: 'Could not update Athena knowledge guide', outcome: 'failed', detail: redact(error.message) });
  }
  wireEvents(); makeTray(); createWindow(); applyPrefs(core.prefs.get());
  setInterval(() => { core.tick(); const s = core.sentry.describe(); if (s.set && !s.locked && s.autoMinutes && core.browser.quietFor(powerMonitor.getSystemIdleTime()) >= s.autoMinutes * 60) core.lockNow(); }, 15000);
  let timeAt = Date.now();
  const timeTimer = setInterval(() => {
    const now = Date.now(), seconds = Math.max(0, Math.round((now - timeAt) / 1000)); timeAt = now;
    if (!seconds) return;
    core.store.update('time-tracking', { appSeconds: 0, agentSeconds: 0 }, time => {
      time.appSeconds = (Number(time.appSeconds) || 0) + seconds;
      if (core.team?.running.size) time.agentSeconds = (Number(time.agentSeconds) || 0) + seconds;
      return time;
    });
    send('time', core.store.get('time-tracking'));
  }, 30000);
  timeTimer.unref?.();
  setTimeout(() => core.tick(), 1500);
  powerMonitor.on('unlock-screen', () => core.mind?.breakpoint('You unlocked this computer'));
  powerMonitor.on('lock-screen', () => { if (core.sentry.describe().autoMinutes && !core.sentry.locked) core.lockNow(); });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  try { finishRemoval(app.getPath('userData')); } catch { /* tried again next start */ }
  app.on('web-contents-created', (_e, c) => { setImmediate(() => { try { if (!c.isDestroyed() && c.session !== session.defaultSession) holdWeb(c, () => !!core?.sentry.frozen); } catch { /* gone already */ } }); });
  app.on('second-instance', () => core && show());
  app.on('before-quit', () => { quitting = true; frames?.stopAll(); });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); core?.talk?.end(''); core?.computer?.dispose?.(); core?.phone?.tidy(); webs().forEach(w => w.dispose()); core?.desks?.closeAll(); core?.canvasWeb?.stop(); core?.canvasWeb?.closeAll(); core?.anansi?.end?.(); core?.copilot?.end(); core?.store.flush(); });
  app.on('window-all-closed', () => { if (!core?.prefs.get().keepInTray || quitting) app.quit(); });
  process.on('uncaughtException', e => { try { core?.audit.add({ action: 'Unexpected problem', outcome: 'failed', detail: redact(e.stack || e.message) }); } catch { /* nothing left to do */ } });
  process.on('unhandledRejection', e => { try { core?.audit.add({ action: 'Unexpected problem', outcome: 'failed', detail: redact(e?.stack || String(e)) }); } catch { /* nothing left to do */ } });
  app.whenReady().then(start).catch(e => { dialog.showErrorBox('Golem could not start', redact(e.message)); quitting = true; app.quit(); });
}
