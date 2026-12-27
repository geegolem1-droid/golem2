// The controls of the Drive tab, apart from how it looks. A page of the tab, or a look of the owner's own, only has to draw: everything it can do is here.
//   drive.list, drive.about, drive.path, drive.make, drive.upload, drive.change, drive.copy, drive.save, drive.page, drive.doc..., drive.sheet..., drive.deck...
// When Google first wants another permission, press() asks the owner for it and then goes on with what was pressed.
import { h, fill, icon, call, run, toast, dialog, confirmBox, promptBox, menu, clock, day, ymd, size } from './lib.js';
import { nav, state } from './state.js';
import { connectGoogle } from './accounts.js';
import { openDrive } from './viewer.js';
export const APPS = [['files', 'All files', 'drive'], ['docs', 'Docs', 'gdoc'], ['sheets', 'Sheets', 'gsheet'], ['slides', 'Slides', 'gslide']];
export const PLACES = [['recent', 'Recent', 'clock'], ['mine', 'My Drive', 'projects'], ['shared', 'Shared with me', 'team'], ['starred', 'Starred', 'star'], ['bin', 'Bin', 'trash']];
export const MAKES = [['doc', 'Doc', 'gdoc', 'docs'], ['sheet', 'Sheet', 'gsheet', 'sheets'], ['slide', 'Slides', 'gslide', 'slides'], ['folder', 'Folder', 'projects', 'files']];
const KIND = { doc: ['Google Doc', 'gdoc'], sheet: ['Google Sheet', 'gsheet'], slide: ['Google Slides', 'gslide'], folder: ['Folder', 'projects'], form: ['Google Form', 'planner'], drawing: ['Google Drawing', 'image'], site: ['Google Site', 'research'], map: ['Google map', 'place'], script: ['Apps Script', 'automations'], shortcut: ['Shortcut', 'link'] };
const FILE = [[/^image\//, 'Picture', 'image'], [/^video\//, 'Video', 'film'], [/^audio\//, 'Sound', 'speaker'], [/pdf$/, 'PDF', 'file'], [/wordprocessingml|msword/, 'Word file', 'gdoc'], [/spreadsheetml|ms-excel/, 'Excel file', 'gsheet'], [/csv$/, 'Table', 'gsheet'], [/presentationml|ms-powerpoint/, 'PowerPoint file', 'gslide'], [/zip|compressed|rar/, 'Packed files', 'archive']];
export const kindOf = f => KIND[f.kind] || (([, a, b]) => [a, b])(FILE.find(([rx]) => rx.test(f.type)) || [0, 'File', 'file']), tone = f => ({ gdoc: 'doc', gsheet: 'sheet', gslide: 'slide' }[kindOf(f)[1]] || 'other');
export const when = t => { if (!t) return ''; const d = new Date(t), now = new Date(); return ymd(d) === ymd(now) ? clock(d) : day(ymd(d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }); };

// Colors come from the file, and Golem can be dark or light. A color that could not be read on this ground is left to the theme.
const light = c => { const n = parseInt(c.slice(1), 16), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
export const ink = (color, ground = '') => { if (ground) return light(ground) > 0.4 ? '#17181b' : '#f4f5f7'; const l = light(color), dark = document.documentElement.dataset.theme !== 'light'; return dark ? l < 0.16 ? '' : color : l > 0.4 ? '' : color; };

// ---- permissions ----
const WHY = {
  read: ['Let Golem see this Drive?', a => `Golem may then see all files in the Google Drive of ${a}, and what others shared with it. It cannot change any of them with this.`],
  write: ['Let Golem change Docs, Sheets and Slides?', a => `Golem may only look at the files of ${a} now. With this it can also change what is inside Docs, Sheets and Slides, make new files and put files in Drive. It happens only when you type or press it here. An agent still has to ask you every time.`],
  tidy: ['One more permission for this file', a => `Golem did not make this file, and Google has no small permission for renaming, starring, moving, copying or the bin. The only one covers everything in the Drive of ${a}, deleting too. Golem uses it for those five presses, asks before the bin, and never deletes for good. You can also do this one on Google's own page, without giving it.`]
};
const CAP = { read: 'files.read', write: 'files.write', tidy: 'files.tidy' };
// Asks the owner once, in plain words, and then opens Google's page. True when Google said yes.
export async function allow(need, account = '', file = null) {
  const g = await call('google:state'), old = g.accounts.find(a => a.id === account); if (!g.client) { nav.go('settings/accounts'); toast('Set up Google once first. It takes a few minutes.'); return false; }
  const [title, text] = WHY[need], way = await dialog({ title, body: [h('p', text(old?.email || 'the account you sign in with')), h('p.muted.small', 'Your browser opens Google\'s own page. Leave the boxes there ticked. A school can block this for its accounts. Then use that account on Google\'s own page in Golem\'s Browser.')], actions: [{ label: 'Not now', value: null }, need === 'tidy' && file && { label: 'Do it on Google\'s page', value: 'page' }, { label: 'Open Google', value: 'yes', primary: true }].filter(Boolean) });
  if (way === 'page') { await drive.page({ account, id: file.id }); return false; } if (way !== 'yes') return false; if (!await connectGoogle(g.caps, old?.role || 'personal', old, need === 'tidy' ? [CAP.read, CAP.write, CAP.tidy] : need === 'write' ? [CAP.read, CAP.write] : [CAP.read], { asked: true })) return false;
  const now = (await call('google:state')).accounts, has = old ? now.find(a => a.id === old.id)?.caps.includes(CAP[need]) : now.some(a => a.caps.includes(CAP[need])); if (!has) toast('That box was not ticked on Google\'s page.', { bad: true }); return !!has;
}
export async function press(what, input, file = null) { const r = await call(what, input); if (!r?.need) return r; return await allow(r.need, r.account, file) ? press(what, input, file) : null; }

// ---- everything the tab can do ----
export const drive = {
  state: () => call('drive:state'), look: v => call('drive:look', v), list: v => call('drive:list', v), about: (account, id, key = '') => call('drive:about', { account, id, ...(key ? { key } : {}) }), path: (account, id) => call('drive:path', { account, id }),
  make: v => press('drive:make', v), upload: v => press('drive:upload', v), change: (f, what, more = {}) => press('drive:change', { account: f.account, id: f.id, do: what, ...more }, f), copy: f => press('drive:copy', { account: f.account, id: f.id }, f), save: (f, as = '') => call('drive:save', { account: f.account, id: f.id, as }),
  page: (v = {}) => call('drive:page', v),
  doc: (account, id, tab = '') => call('drive:doc', { account, id, tab }), docWrite: v => press('drive:doc-write', v), sheet: (account, id) => call('drive:sheet', { account, id }), cells: v => call('drive:cells', v), cellsWrite: v => press('drive:cells-write', v), cellsLook: v => press('drive:cells-look', v), sheetShape: v => press('drive:sheet-shape', v),
  deck: (account, id) => call('drive:deck', { account, id }), slideWords: v => press('drive:slide-words', v), slideChange: v => press('drive:slide-change', v)
};
// Pictures come as bytes and are let go when the page is left.
export function pictures() {
  const urls = new Set(), had = new Map(); let over = false; const get = async (what, input) => { const k = what + JSON.stringify(input); if (had.has(k)) return had.get(k); const p = await call(what, input).catch(() => null); if (!p || over) return ''; const u = URL.createObjectURL(new Blob([p.data], { type: p.type })); urls.add(u); had.set(k, u); return u; };
  const eye = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { eye.unobserve(e.target); e.target.wanted?.(); } }, { rootMargin: '300px' });
  // Loads a picture once it comes into sight. nothing(): there is none.
  const lazy = (img, what, input, nothing = () => {}) => { img.wanted = async () => { const u = await get(what, input); if (u) { img.src = u; img.classList.add('here'); } else if (!over) nothing(); }; const u = had.get(what + JSON.stringify(input)); if (u) { img.src = u; img.classList.add('here'); } else eye.observe(img); return img; };
  return { get, lazy, end() { over = true; eye.disconnect(); for (const u of urls) URL.revokeObjectURL(u); urls.clear(); } };
}

// ---- what a press on a file does ----
const INSIDE = ['doc', 'sheet', 'slide'];
export const routeOf = f => f.kind === 'folder' ? `drive/f/${f.account}/${f.target}${f.key ? '/' + f.key : ''}` : INSIDE.includes(f.kind) ? `drive/o/${f.account}/${f.kind}/${f.target}` : '';
export function openFile(f) { const to = routeOf(f); if (to) { nav.go(to); return; } if (['form', 'site', 'map', 'script'].includes(f.kind)) { run(() => drive.page({ account: f.account, id: f.id }))(); return; } openDrive(f.url, { account: f.account }); }
const SAVES = { doc: [['docx', 'Word (.docx)'], ['pdf', 'PDF'], ['odt', 'OpenDocument (.odt)'], ['txt', 'Plain text']], sheet: [['xlsx', 'Excel (.xlsx)'], ['pdf', 'PDF'], ['csv', 'CSV, the first page only']], slide: [['pptx', 'PowerPoint (.pptx)'], ['pdf', 'PDF'], ['txt', 'Plain text']], drawing: [['png', 'Picture (.png)'], ['pdf', 'PDF']] };
export const saveFile = (f, anchor) => { const go = as => run(async () => { toast('Getting it from Google'); if (await drive.save(f, as)) toast('Saved.'); })(), ways = SAVES[f.kind]; if (ways) menu(anchor, ways.map(([as, label]) => ({ label, icon: 'download', run: () => go(as) }))); else go(''); };
export const rename = async f => { const name = (await promptBox('Rename', { value: f.name, label: 'Rename' }))?.trim(); if (!name || name === f.name) return null; const r = await drive.change(f, 'rename', { name: name.slice(0, 250) }); if (r?.row) toast('Renamed.'); return r?.row || null; };
export const bin = async f => { if (!await confirmBox(`Move "${f.name}" to the bin?`, `${f.kind === 'folder' ? 'Everything in this folder goes along. ' : ''}${f.shared ? 'Others who use it cannot find it any more either. ' : ''}You can bring it back from the bin for 30 days. Then Google deletes it.`, 'Move to the bin', true)) return null; const r = await drive.change(f, 'bin'); if (r?.row) toast('Moved to the bin.', { action: 'Undo', onaction: run(async () => { if (await drive.change(f, 'back')) toast('Back in its place.'); dispatchEvent(new Event('drive-again')); }) }); return r?.row || null; };
export const copyFile = async f => { const r = await drive.copy(f); if (r?.row) toast(`Made "${r.row.name}".`); return r?.row || null; };
// Picks a folder by walking through the Drive, and moves the file there.
export async function move(f) {
  const list = h('div.folder-pick'), where = h('div.crumbs'); let at = { id: 'root', name: 'My Drive' }; const way = [at];
  const draw = run(async () => { fill(where, way.map((x, i) => [i > 0 && icon('chevron', 14), h('button.link', { onclick: () => { way.length = i + 1; at = x; void draw(); } }, x.name)])); fill(list, h('span.spin')); const mine = at, r = await drive.list({ account: f.account, folder: at.id, only: 'folder' }); if (mine !== at) return; const rows = r.rows.filter(x => x.id !== f.id); fill(list, r.bad[0] ? h('p.badtext', r.bad[0].error) : rows.length ? rows.map(x => h('button.item', { onclick: () => { at = { id: x.target, name: x.name }; way.push(at); void draw(); } }, icon('projects', 17), h('span.grow', x.name), icon('chevron', 15))) : h('p.none', 'No folders in here.')); });
  void draw(); if (!await dialog({ title: `Move "${f.name}"`, body: [where, list], actions: [{ label: 'Cancel', value: false }, { label: 'Move here', value: true, primary: true }] })) return null;
  const r = await drive.change(f, 'move', { to: at.id }); if (r?.row) toast(`Moved to ${at.name}.`); return r?.row || null;
}
// The menu of a file. done(row, what) says what became of it.
export function fileMenu(anchor, f, done = () => {}, { open = true } = {}) {
  const then = (what, fn) => run(async () => { const row = await fn(f); if (row) done(row, what); }), star = () => then('star', async () => (await drive.change(f, f.star ? 'unstar' : 'star'))?.row)();
  if (f.bin) return menu(anchor, [{ label: 'Bring it back', icon: 'retry', run: then('back', async () => { const r = await drive.change(f, 'back'); if (r?.row) toast('Back in its place.'); return r?.row; }) }, { label: 'Open Google\'s page', icon: 'research', run: run(() => drive.page({ account: f.account })) }]);
  return menu(anchor, [open && { label: 'Open', icon: kindOf(f)[1], run: () => openFile(f) }, { label: 'Open Google\'s page', icon: 'research', run: run(() => drive.page({ account: f.account, id: f.id })) }, { label: 'Open in my usual browser', icon: 'external', run: run(async () => { await drive.page({ account: f.account, id: f.id, outside: true }); toast('Opened in your usual browser.'); }) }, { label: 'Copy the link', icon: 'copy', run: () => { navigator.clipboard.writeText(f.url); toast('Copied. Only people it is shared with can open it.'); } }, '-',
    { label: f.star ? 'Remove star' : 'Star', icon: 'star', run: star }, f.can.rename && { label: 'Rename', icon: 'edit', run: then('rename', rename) }, f.can.move && { label: 'Move to', icon: 'projects', run: then('move', move) }, f.can.copy && { label: 'Make a copy', icon: 'copy', run: then('copy', copyFile) }, f.can.save && { label: 'Save on this PC', icon: 'download', run: () => saveFile(f, anchor) }, f.can.bin && '-', f.can.bin && { label: 'Move to the bin', icon: 'trash', danger: true, run: then('bin', bin) }].filter(Boolean));
}

// ---- making and putting in ----
export async function whichAccount(account) { const list = (await drive.state()).accounts.filter(a => !a.paused && !a.reconnect); if (account) return account; if (list.length < 2) return list[0]?.id || ''; const kept = list.find(a => a.id === state.driveAccount) || list.find(a => a.role === 'personal') || list[0], pick = h('select.input', { 'aria-label': 'Account' }, list.map(a => h('option', { value: a.id, selected: a.id === kept.id }, a.email))); if (!await dialog({ title: 'In which Drive?', body: pick, actions: [{ label: 'Cancel', value: false }, { label: 'Here', value: true, primary: true }] })) return ''; state.driveAccount = pick.value; return pick.value; }
export async function make(kind, { account = '', folder = '' } = {}) {
  const a = await whichAccount(account); if (!a) return null; const [, label] = MAKES.find(m => m[0] === kind), name = (await promptBox(kind === 'folder' ? 'New folder' : kind === 'slide' ? 'New Slides' : `New ${label}`, { placeholder: 'Give it a name', label: 'Make it' }))?.trim(); if (!name) return null;
  const r = await drive.make({ account: a, kind, name: name.slice(0, 250), ...(folder ? { folder } : {}) }); if (!r?.row) return null; if (r.fell) toast('Google did not let Golem into that folder, so it is in My Drive.'); if (kind === 'folder') { if (!r.fell) toast('Folder made.'); return r.row; } nav.go(routeOf(r.row) + '/edit'); return r.row;
}
export async function putIn(files, { account = '', folder = '' } = {}) {
  const a = await whichAccount(account); if (!a) return []; const out = []; let fell = false; for (const f of files) { if (f.size > 200e6) throw new Error(`"${f.name}" is too big. Golem puts files up to 200 MB in Drive.`); toast(`Putting ${f.name} in Drive (${size(f.size)})`, { sound: '' }); const r = await drive.upload({ account: a, name: f.name.slice(0, 250), type: f.type || '', data: await f.arrayBuffer(), ...(folder ? { folder } : {}) }); if (!r?.row) return out; fell ||= r.fell; out.push(r.row); }
  if (out.length) toast(fell ? 'In Drive. Google did not let Golem into that folder, so look in My Drive.' : out.length === 1 ? `"${out[0].name}" is in Drive.` : `${out.length} files are in Drive.`); return out;
}
export function newMenu(anchor, where = {}, after = () => {}) { const box = h('input', { type: 'file', multiple: true, onchange: run(async () => { if ((await putIn([...box.files], where)).length) after(); }) }); menu(anchor, [...MAKES.map(([kind, label, ic]) => ({ label: kind === 'folder' ? 'New folder' : `New ${label}`, icon: ic, run: run(async () => { if (await make(kind, where) && kind === 'folder') after(); }) })), '-', { label: 'Put a file in Drive', icon: 'up', run: () => box.click() }]); }
// A service that is still off in the owner's Google project: the way to its switch.
export const switchCard = (service, account, again) => h('div.drive-stop', icon('link', 30), h('h2', `${{ drive: 'Drive', docs: 'Docs', sheets: 'Sheets', slides: 'Slides' }[service]} is still switched off in your Google project`), h('p.muted', 'Open the page, press Enable, wait a minute and try again. It is free.'), h('div.row', h('button.btn.primary', { onclick: run(async () => { const s = (await call('google:switches', { id: account })).find(x => x.service === service); if (s) await call('app:open', { url: s.url }); }) }, 'Open that page'), h('button.btn', { onclick: run(async () => { await call('google:check', { id: account }); again(); }) }, icon('retry', 16), 'Try again')));
// Why something did not open, with what the owner can do about it.
export const stopCard = (e, { account = '', id = '', service = '', again }) => e.code === 'api-off' ? switchCard(service, account, again) : h('div.drive-stop', icon('warning', 30), h('h2', e.code === 'offline' ? 'No internet' : 'It did not open'), h('p.muted', e.message), h('div.row', h('button.btn', { onclick: again }, icon('retry', 16), 'Try again'), e.code !== 'offline' && h('button.btn', { onclick: run(() => drive.page({ ...(account ? { account } : {}), ...(id ? { id } : {}) })) }, icon('research', 16), 'Open Google\'s page'), e.code === 'reconnect' && h('button.btn.primary', { onclick: () => nav.go('settings/accounts') }, 'Connect again')));
