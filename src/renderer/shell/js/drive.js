// The Drive tab: pick Docs, Sheets, Slides or all files, and find, open and look after them. What it can do is in drive-kit.js, how it looks in drive.css.
import { h, fill, icon, iconBtn, run, toast, ago, size, select } from './lib.js';
import { nav, scope, on, emit } from './state.js';
import { APPS, PLACES, MAKES, allow, drive, fileMenu, kindOf, make, newMenu, openFile, pictures, putIn, stopCard, tone, when } from './drive-kit.js';
import { docPage } from './drive-doc.js';
import { sheetPage } from './drive-sheet.js';
import { deckPage } from './drive-deck.js';
let info = { accounts: [], others: [], look: {}, client: false }, last = { account: 'all', app: 'files', place: 'recent' };
const appOf = id => APPS.find(a => a[0] === id) || APPS[0], placeOf = id => PLACES.find(p => p[0] === id) || PLACES[0], to = v => { const x = { ...last, ...v }; return `drive/l/${x.account}/${x.app}/${x.place}`; }, many = () => info.accounts.length > 1;
const learn = async () => { info = await drive.state(); emit('drive-known'); return info; };

// ---- the drawn sheets on the first page: a page of words, a table, a slide, and a stack of anything ----
const PAPER = { docs: 'M22 12h36l12 12v64H22zM58 12v12h12M31 38h30M31 47h30M31 56h30M31 65h30M31 74h18', sheets: 'M14 18h64v64H14zM14 34h64M14 50h64M14 66h64M35 18v64M57 18v64', slides: 'M8 24h76v48H8zM46 72v11M33 83h26M18 38h34M18 49h22M62 38h12v20H62z', files: 'M12 26h26l7 8h35v46H12zM20 26v-8h22l6 7h24v9' };
const paper = app => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path'); svg.setAttribute('viewBox', '0 0 92 100'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'app-art'); p.setAttribute('d', PAPER[app]); svg.append(p); return svg; };
// Nothing is connected yet, or an account is that may not show its files.
function welcome() {
  const one = info.others[0]; return h('div.drive-welcome', h('div.app-arts', ['docs', 'sheets', 'slides'].map(paper)), h('h1', 'Your Google Drive, in Golem'), h('p.muted', one ? `${one.email} is connected, but Golem may not see its files yet.` : 'Connect your Google account to see and open your Docs, Sheets, Slides and files here.'),
    h('div.row', h('button.btn.primary', { onclick: run(async () => { if (await allow('read', one?.id || '')) await learn(); }) }, one ? 'Let Golem see this Drive' : 'Connect Google Drive'), h('button.btn', { onclick: run(() => drive.page()) }, icon('research', 16), 'Open Google\'s page')), h('p.muted.small', 'If your school blocks apps like Golem, press Open Google\'s page and sign in there. That works in Golem\'s Browser without this permission.'));
}

// ---- one file in a list ----
export function fileRow(f, { pics, grid = false, act, account = false } = {}) {
  const [what, ic] = kindOf(f), menuAt = el => fileMenu(el, f, act), star = !f.bin && h('button.star', { class: f.star ? 'on' : '', title: f.star ? 'Remove star' : 'Star', 'aria-label': `${f.star ? 'Remove the star from' : 'Star'} ${f.name}`, 'aria-pressed': String(f.star), onclick: run(async () => { const r = await drive.change(f, f.star ? 'unstar' : 'star'); if (r?.row) act(r.row, 'star'); }) }, icon('star', 16)), more = iconBtn('more', `More for ${f.name}`, e => menuAt(e.currentTarget));
  const go = () => f.bin ? toast('Bring it back from the bin first.') : openFile(f), right = e => { e.preventDefault(); menuAt({ x: e.clientX, y: e.clientY }); }, box = account && h('span.badge', { title: f.email }, f.email.split('@')[0]), who = f.owner === 'me' ? 'You' : f.owner;
  if (!grid) return h('div.file', { class: 'k-' + tone(f), data: { id: f.account + f.id }, oncontextmenu: right }, h('button.file-main', { 'data-go': '', onclick: go }, h('span.file-ic', icon(ic, 19)), h('b', { title: f.name }, f.name), box, h('span.file-what', what), h('span.file-who', who), h('span.file-size', f.size && f.kind === 'file' ? size(f.size) : ''), h('time', { title: f.changed && new Date(f.changed).toLocaleString('en-US') }, when(f.opened > f.changed ? f.opened : f.changed))), star, more);
  const img = h('img', { alt: '', draggable: false }), face = h('div.file-face', icon(ic, 34)); if (f.picture && pics) { pics.lazy(img, 'drive:picture', { account: f.account, id: f.id }, () => img.remove()); face.append(img); }
  return h('div.file.tile', { class: 'k-' + tone(f), data: { id: f.account + f.id }, oncontextmenu: right }, h('button.file-main', { 'data-go': '', onclick: go }, face, h('span.file-name', h('span.file-ic', icon(ic, 17)), h('b', { title: f.name }, f.name)), h('span.file-under', [when(f.opened > f.changed ? f.opened : f.changed), who !== 'You' && who, account && f.email.split('@')[0]].filter(Boolean).join(' · '))), h('div.tile-do', star, more));
}
// A list that stays right while it is on the screen. where: what is asked for. opts.most: only the first few, without "Show more".
function fileList(sc, where, { most = 0, grid = () => info.look.grid, onrows = () => {}, empty = 'Nothing here yet.' } = {}) {
  const out = h('div.files'), pics = pictures(); let rows = null, more = false, feed = '', bad = [], at = '', turn = 0, busy = false, v = where();
  const act = (row, what) => { if (['bin', 'back', 'move'].includes(what) || (what === 'star' && v.place === 'starred' && !row.star)) rows = rows.filter(x => x.id !== row.id || x.account !== row.account); else if (what === 'copy') rows = [row, ...rows]; else rows = rows.map(x => x.id === row.id && x.account === row.account ? row : x); draw(); };
  const draw = () => {
    if (!out.isConnected && rows === null) return; const g = !most && grid(), focus = out.contains(document.activeElement) && document.activeElement.closest('.file')?.dataset.id, show = most ? (rows || []).slice(0, most) : rows || []; out.className = 'files' + (g ? ' tiles' : ''); onrows({ rows, busy, at });
    const same = new Map(); for (const b of bad) { const k = b.code + b.error; same.set(k, b.code !== 'api-off' && same.has(k) ? { ...b, email: `${same.get(k).email}, ${b.email}` } : b); } fill(out, [...same.values()].map(b => b.code === 'api-off' ? stopCard(b, { account: b.account, service: 'drive', again: () => load() }) : h('div.callout', `${b.email}: ${b.error.replace(/[^.!?]$/, '$&.')} `, rows?.length > 0 && 'You see the list from last time. ', b.code === 'reconnect' ? h('button.link', { onclick: () => nav.go('settings/accounts') }, 'Connect again') : h('button.link', { onclick: () => load() }, 'Try again'))),
      rows === null ? h('div.file-wait', { 'aria-label': 'Loading' }, Array.from({ length: most || 8 }, () => h('i'))) : show.length ? show.map(f => fileRow(f, { pics, grid: g, act, account: many() && !v.account })) : !bad.length && !busy && h('p.none', empty), !most && more && h('div.row.center', h('button.btn', { onclick: run(async e => { const b = e.currentTarget; b.disabled = true; try { const r = await drive.list({ feed }), had = new Set(rows.map(x => x.account + x.id)); rows = [...rows, ...r.rows.filter(x => !had.has(x.account + x.id))]; more = r.more; draw(); } finally { b.disabled = false; } }) }, 'Show more')));
    if (focus) [...out.querySelectorAll('.file')].find(x => x.dataset.id === focus)?.querySelector('.file-main')?.focus({ preventScroll: true });
  };
  // First what this PC remembers, at once. Then Google is asked.
  const load = run(async (fresh = false) => {
    const mine = ++turn; v = where(); busy = true; if (fresh) { rows = null; bad = []; more = false; } if (rows === null) { const q = await drive.list({ ...v, quick: true }).catch(() => null); if (mine !== turn) return; if (q?.rows.length) { rows = q.rows; at = q.at; } } draw();
    try { const r = await drive.list(v); if (mine !== turn) return; const lost = new Set(r.bad.map(b => b.account)); rows = lost.size ? [...r.rows, ...(rows || []).filter(x => lost.has(x.account))] : r.rows; more = r.more; feed = r.feed; bad = r.bad; if (!lost.size) at = ''; } catch (e) { if (mine !== turn) return; bad = [{ account: v.account || '', email: 'Google Drive', error: e.message, code: e.code }]; rows ||= []; } finally { if (mine === turn) { busy = false; draw(); } }
  });
  // The arrows go from file to file.
  out.addEventListener('keydown', e => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; const all = [...out.querySelectorAll('.file-main')], i = all.indexOf(document.activeElement); if (i < 0) return; const across = out.classList.contains('tiles') ? Math.max(1, all.filter(x => x.getBoundingClientRect().top === all[0].getBoundingClientRect().top).length) : 1, next = all[i + (e.key === 'ArrowDown' ? across : -across)]; if (next) { e.preventDefault(); next.focus(); } });
  const again = () => load(); addEventListener('drive-again', again); sc.every(3 * 60e3, () => { if (!document.hidden && !document.querySelector('dialog[open], .popmenu')) load(); }); return { el: out, load, draw, end() { turn++; pics.end(); removeEventListener('drive-again', again); }, get rows() { return rows; } };
}
const finder = go => { const q = h('input.input', { type: 'search', placeholder: 'Search Drive, also inside files', 'aria-label': 'Search Drive', onkeydown: e => { if (e.key === 'Enter') go(q.value.trim()); }, oninput: () => { if (!q.value) go(''); } }); return h('div.finder', icon('search', 16), q); };
// Files dropped on a page go into the folder that is open.
function droppable(page, where, after) { const has = e => [...e.dataTransfer?.types || []].includes('Files'); page.addEventListener('dragover', e => { if (has(e)) { e.preventDefault(); page.classList.add('drop'); } }); page.addEventListener('dragleave', e => { if (!page.contains(e.relatedTarget)) page.classList.remove('drop'); }); page.addEventListener('drop', run(async e => { if (!has(e)) return; e.preventDefault(); page.classList.remove('drop'); if ((await putIn([...e.dataTransfer.files], where())).length) after(); })); }

// ---- the first page: pick an app ----
function homeView(root, sc) {
  let query = ''; const list = fileList(sc, () => ({ app: 'files', place: 'recent', ...(query ? { query } : {}) }), { most: 0, grid: () => false, empty: 'What you open in Drive shows up here.' }), head = h('h2', 'Opened last');
  root.append(h('div.page.drive-home', h('div.drive-head', h('h1', 'Drive'), finder(v => { query = v; head.textContent = v ? `Found for "${v}"` : 'Opened last'; list.load(true); })),
    h('div.apps', ['docs', 'sheets', 'slides', 'files'].map(id => { const [, label] = appOf(id); return h('button.app', { 'data-go': '', class: 'k-' + { docs: 'doc', sheets: 'sheet', slides: 'slide', files: 'other' }[id], onclick: () => nav.go(to({ app: id, place: 'recent' })) }, paper(id), h('b', label)); })), h('div.drive-sub', head), list.el));
  list.load(); return list;
}
// ---- one app, one place ----
function listView(root, sc, account, app, place) {
  last = { account, app, place }; const [, label] = appOf(app), [, spot] = placeOf(place), where = () => ({ ...(account !== 'all' ? { account } : {}), app, place, sort: info.look.sort, ...(query ? { query } : {}) }), own = MAKES.find(m => m[3] === app && m[0] !== 'folder'), state_ = h('span.muted.small'); let query = '';
  const list = fileList(sc, where, { empty: place === 'bin' ? 'The bin is empty.' : place === 'starred' ? 'Star a file to find it here.' : place === 'shared' ? 'Nothing was shared with you.' : own ? `No ${label} yet.` : 'Nothing here yet.', onrows: ({ busy, at }) => { state_.textContent = busy ? 'Looking' : at ? `From ${ago(at)}` : ''; } });
  const sort = select(info.look.sort || 'opened', [['opened', 'Last opened'], ['changed', 'Last changed'], ['name', 'Name']], run(async v => { info.look = await drive.look({ sort: v }); list.load(true); }), 'Order'), free = ['shared', 'bin'].includes(place), looks = h('div.seg'), looked = () => fill(looks, [[false, 'menu', 'List'], [true, 'modules', 'Pictures']].map(([g, ic, name]) => h('button', { 'data-go': '', class: !!info.look.grid === g ? 'on' : '', title: name, 'aria-label': name, 'aria-pressed': String(!!info.look.grid === g), onclick: run(async () => { info.look = await drive.look({ grid: g }); looked(); list.draw(); }) }, icon(ic, 16)))); looked();
  const page = h('div.page.drive-list', h('div.drive-head', h('h1', app === 'files' ? spot : label), app !== 'files' && place !== 'recent' && h('span.muted', spot), finder(v => { query = v; list.load(true); })),
    h('div.drive-bar', h('div.places', PLACES.map(([id, name]) => h('button.chip', { 'data-go': '', class: id === place ? 'on' : '', 'aria-pressed': String(id === place), onclick: () => nav.go(to({ place: id })) }, name))), own && place !== 'bin' && h('button.btn.sm', { onclick: run(() => make(own[0], { account: account === 'all' ? '' : account })) }, icon('plus', 15), `New ${own[1]}`), state_, h('span.grow'), !free && sort, looks), place === 'bin' && h('p.muted.small', 'Google deletes what lies here after 30 days. Golem never deletes a file for good.'), list.el);
  root.append(page); if (place !== 'bin') droppable(page, () => ({ account: account === 'all' ? '' : account }), () => list.load()); list.load(); return list;
}
// ---- a folder ----
function folderView(root, sc, account, id, key = '') {
  const crumbs = h('div.crumbs.big', h('b', 'Folder')), where = { account, folder: id }, list = fileList(sc, () => ({ account, folder: id, ...(key ? { key } : {}), app: 'files', sort: info.look.sort === 'changed' ? 'changed' : 'name' }), { empty: 'This folder is empty. Drop a file here to put it in.' });
  const page = h('div.page.drive-list', h('div.drive-head', iconBtn('back', 'Back', () => nav.back()), crumbs, h('span.grow'), h('button.btn.sm', { onclick: e => newMenu(e.currentTarget, where, () => list.load()) }, icon('plus', 15), 'New')), list.el); root.append(page); droppable(page, () => where, () => list.load()); list.load();
  drive.path(account, id).then(way => fill(crumbs, way.map((x, i) => [i > 0 && icon('chevron', 15), i < way.length - 1 ? h('button.link', { 'data-go': '', onclick: () => nav.go(x.name === 'My Drive' && i === 0 ? to({ account, app: 'files', place: 'mine' }) : `drive/f/${account}/${x.id}`) }, x.name) : h('b', x.name)]))).catch(() => {}); return list;
}
const INSIDE = { doc: docPage, sheet: sheetPage, slide: deckPage };
export function driveView(root, rest = '') {
  const sc = scope(), [kind, a, b, c, d] = rest.split('/'); let part = null, over = false;
  if (kind === 'o' && INSIDE[b]) { part = INSIDE[b](root, { account: a, id: c, sc, edit: d === 'edit' }); return () => { part?.end?.(); sc.end(); }; }
  const draw = () => { part?.end?.(); part = null; fill(root); if (!info.accounts.length) { root.append(welcome()); return; } const account = info.accounts.some(x => x.id === a) ? a : 'all'; part = kind === 'l' ? listView(root, sc, account, appOf(b)[0], placeOf(c)[0]) : kind === 'f' && account !== 'all' ? folderView(root, sc, a, b, c || '') : homeView(root, sc); };
  const key = () => info.accounts.map(x => x.id + x.reconnect + x.paused + x.off).join() + info.others.map(x => x.id).join(); let was = ''; const look = run(async () => { await learn(); if (over || !root.isConnected || (was === key() && part)) return; was = key(); draw(); }); void look(); sc.on('connections', look); return () => { over = true; part?.end?.(); sc.end(); };
}

// ---- the list on the left ----
export function driveSide(route, link, heading) {
  const [, kind, a, b, c] = route.split('/'), at = kind === 'l' ? { account: a, app: b, place: c } : kind === 'f' ? { account: a, app: '', place: '' } : { account: 'all', app: '', place: '' }, folder = kind === 'f' ? b : '', here = { account: at.account === 'all' ? '' : at.account, folder };
  if (!info.accounts.length) return [link('drive', 'Drive', 'drive', { on: true })];
  return [h('div.makers', h('button.maker', { onclick: e => newMenu(e.currentTarget, here, () => dispatchEvent(new Event('drive-again'))) }, icon('plus', 20), 'New')), h('div.links', link('drive', 'Pick an app', 'modules', { on: route === 'drive' }), APPS.slice(1).concat([APPS[0]]).map(([id, label, ic]) => link(to({ app: id }), label, ic, { key: 'drive:' + id, on: at.app === id, go: () => nav.go(to({ app: id, place: at.place || 'recent' })) }))),
    heading('Where'), PLACES.map(([id, label, ic]) => link(to({ place: id }), label, ic, { key: 'drive:in-' + id, on: at.place === id, go: () => nav.go(to({ app: at.app || 'files', place: id })) })),
    heading('Accounts', iconBtn('plus', 'Connect an account', () => nav.go('settings/accounts'))), info.accounts.length > 1 && link('drive/all', 'All accounts', 'drive', { key: 'drive:account', many: 'A Drive account', on: kind === 'l' && at.account === 'all', go: () => nav.go(to({ account: 'all', app: at.app || 'files', place: at.place || 'recent' })) }), info.accounts.map(x => link('drive/' + x.id, x.email, 'user', { key: 'drive:account', many: 'A Drive account', on: info.accounts.length > 1 && at.account === x.id, go: () => nav.go(to({ account: x.id, app: at.app || 'files', place: at.place || 'recent' })) })),
    info.others.map(x => h('button.nav.quiet', { title: `Let Golem see the Drive of ${x.email}`, onclick: run(async () => { if (await allow('read', x.id)) await learn(); }) }, icon('lock', 18), h('span', x.email)))];
}
export function installDrive(addView) { addView('drive', driveView); const know = () => learn().catch(() => {}); on('connections', know); know(); }
