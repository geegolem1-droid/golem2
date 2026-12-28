'use strict';
// The Drive tab: the owner's files in every connected Google Drive, and what the owner changes about them. Nothing here runs by itself.
// Docs, Sheets and Slides have a file of their own for what is inside them: doc.cjs, sheet.cjs and deck.cjs.
const { clip, newId, nowIso } = require('../core/util.cjs'), { page } = require('../viewer/drive.cjs');
const G = 'application/vnd.google-apps.', OFFICE = 'application/vnd.openxmlformats-officedocument.', PAGE = 50, EMPTY = { lists: {} };
// What the tab calls each kind, and Google's name for it.
const KINDS = { [G + 'document']: 'doc', [G + 'spreadsheet']: 'sheet', [G + 'presentation']: 'slide', [G + 'folder']: 'folder', [G + 'form']: 'form', [G + 'drawing']: 'drawing', [G + 'site']: 'site', [G + 'map']: 'map', [G + 'script']: 'script', [G + 'shortcut']: 'shortcut' };
const TYPE = { doc: G + 'document', sheet: G + 'spreadsheet', slide: G + 'presentation', folder: G + 'folder' };
// The apps of the tab. Files made in Word, Excel and PowerPoint stand beside Google's own, as they do at Google.
const APPS = { files: null, docs: [TYPE.doc, OFFICE + 'wordprocessingml.document', 'application/msword'], sheets: [TYPE.sheet, OFFICE + 'spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv'], slides: [TYPE.slide, OFFICE + 'presentationml.presentation', 'application/vnd.ms-powerpoint'] };
const PLACES = ['recent', 'mine', 'shared', 'starred', 'bin'], SORTS = { opened: 'viewedByMeTime desc,modifiedTime desc', changed: 'modifiedTime desc', name: 'folder,name_natural' };
const FIELDS = 'id,name,mimeType,size,createdTime,modifiedTime,viewedByMeTime,starred,trashed,ownedByMe,shared,parents,webViewLink,resourceKey,isAppAuthorized,hasThumbnail,thumbnailLink,owners(displayName,emailAddress),lastModifyingUser(displayName,me),sharingUser(displayName),capabilities(canEdit,canRename,canTrash,canUntrash,canCopy,canDownload,canMoveItemWithinDrive,canAddChildren),shortcutDetails(targetId,targetMimeType,targetResourceKey)';
// What a Google file can be saved as on the PC.
const SAVE = {
  doc: { docx: [OFFICE + 'wordprocessingml.document', 'Word'], pdf: ['application/pdf', 'PDF'], odt: ['application/vnd.oasis.opendocument.text', 'OpenDocument'], txt: ['text/plain', 'Plain text'] },
  sheet: { xlsx: [OFFICE + 'spreadsheetml.sheet', 'Excel'], pdf: ['application/pdf', 'PDF'], csv: ['text/csv', 'CSV, first page only'] },
  slide: { pptx: [OFFICE + 'presentationml.presentation', 'PowerPoint'], pdf: ['application/pdf', 'PDF'], txt: ['text/plain', 'Plain text'] }, drawing: { png: ['image/png', 'PNG'], pdf: ['application/pdf', 'PDF'] }
};
const quote = s => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, '\\\'')}'`, https = u => /^https:\/\/(drive|docs)\.google\.com\//.test(u || '') ? u : '';
const NEED = { write: 'files.write', tidy: 'files.tidy', read: 'files.read' };

class DriveDesk {
  constructor({ google, store, audit, drive }) { Object.assign(this, { google, store, audit, drive }); this.feeds = new Map(); this.links = new Map(); this.pictures = new Map(); this.names = new Map(); }
  // ---- accounts ----
  all() { return this.google.accounts(); }
  open() { return this.all().filter(a => a.caps.includes('files.read')); }
  state() {
    const mine = this.open(), row = a => ({ id: a.id, email: a.email, role: a.role, paused: !!a.paused, reconnect: a.status === 'reconnect', off: (a.off || []).filter(x => ['drive', 'docs', 'sheets', 'slides'].includes(x)), write: a.caps.includes('files.write'), tidy: a.caps.includes('files.tidy') });
    return { client: !!this.google.client(), accounts: mine.map(row), others: this.all().filter(a => !a.caps.includes('files.read')).map(a => ({ id: a.id, email: a.email })), look: this.look() };
  }
  look() { return { grid: false, sort: 'opened', ...this.store.get('drive-look', {}) }; }
  setLook(v) { this.store.set('drive-look', { ...this.look(), ...v }); return this.look(); }
  account(id) { const a = this.google.account(id); if (!a.caps.includes('files.read')) throw new Error(`Golem may not see the Drive of ${a.email} yet.`); return a; }
  // What stands in the way of a change, in a form the window can act on: { need, account, email }.
  lacks(a, f, what) {
    if (what === 'write') return a.caps.includes('files.write') || a.caps.includes('files.tidy') ? null : { need: 'write', account: a.id, email: a.email };
    if (a.caps.includes('files.tidy') || (f?.app && a.caps.includes('files.write'))) return null; return { need: 'tidy', account: a.id, email: a.email };
  }

  // ---- lists ----
  row(f, a) {
    const cut = f.shortcutDetails, type = cut?.targetMimeType || f.mimeType || '', kind = KINDS[type] || 'file', id = cut?.targetId || f.id, c = f.capabilities || {}; if (f.thumbnailLink) this.links.set(a.id + '/' + f.id, f.thumbnailLink); if (this.links.size > 3000) this.links.delete(this.links.keys().next().value);
    return { id: f.id, target: id, key: cut?.targetResourceKey || f.resourceKey || '', account: a.id, email: a.email, name: clip(f.name || 'Untitled', 300), kind, type, size: Number(f.size) || 0, changed: f.modifiedTime || '', opened: f.viewedByMeTime || '', made: f.createdTime || '', star: !!f.starred, bin: !!f.trashed, mine: !!f.ownedByMe, shared: !!f.shared, owner: f.ownedByMe ? 'me' : f.owners?.[0]?.displayName || f.owners?.[0]?.emailAddress || f.sharingUser?.displayName || '', by: f.lastModifyingUser?.me ? 'you' : f.lastModifyingUser?.displayName || '', in: f.parents?.[0] || '', cut: !!cut, app: !!f.isAppAuthorized, picture: !!f.thumbnailLink, url: https(f.webViewLink) || page(id, f.resourceKey || ''),
      can: { edit: !!c.canEdit, rename: !!c.canRename, bin: !!c.canTrash, back: !!c.canUntrash, copy: !!c.canCopy && !['folder', 'shortcut'].includes(kind), move: !!c.canMoveItemWithinDrive, save: c.canDownload !== false && (!type.startsWith(G) || !!SAVE[kind]), add: !!c.canAddChildren } };
  }
  ask({ app = 'files', place = 'recent', folder = '', query = '', only = '' }) {
    const q = [`trashed = ${place === 'bin' && !folder}`]; if (only === 'folder') q.push(`mimeType = ${quote(TYPE.folder)}`); else if (APPS[app]) q.push(`(${APPS[app].map(t => `mimeType = ${quote(t)}`).join(' or ')})`);
    if (query) q.push(`(name contains ${quote(query)} or fullText contains ${quote(query)})`); else if (folder) q.push(`${quote(folder)} in parents`); else if (place === 'mine') q.push(app === 'files' ? '\'root\' in parents' : '\'me\' in owners'); else if (place === 'recent' && app === 'files') q.push(`mimeType != ${quote(TYPE.folder)}`);
    if (place === 'shared' && !folder) q.push('sharedWithMe = true'); if (place === 'starred' && !folder) q.push('starred = true'); return q.join(' and ');
  }
  // The order a list has at Google, so that "Show more" goes on where the last page ended. A search has Google's own order.
  order({ app = 'files', place = 'recent', folder = '', query = '', sort = '' }) { if (query) return ''; if (folder || (place === 'mine' && app === 'files')) return sort === 'changed' ? 'folder,modifiedTime desc' : SORTS.name; if (place === 'shared') return 'sharedWithMeTime desc'; if (place === 'bin') return SORTS.changed; return SORTS[sort] || SORTS.opened; }
  sorted(rows, v) { const by = this.order(v), t = f => (/^viewed/.test(by) ? f.opened : '') || f.changed; if (!by || /^shared/.test(by)) return rows; if (/folder/.test(by)) return rows.sort((x, y) => (y.kind === 'folder') - (x.kind === 'folder') || (/name/.test(by) ? x.name.localeCompare(y.name, undefined, { numeric: true, sensitivity: 'base' }) : y.changed.localeCompare(x.changed))); return rows.sort((x, y) => t(y).localeCompare(t(x))); }
  slot(v) { return [v.app || 'files', v.folder || v.place || 'recent', v.sort || ''].join('/'); }
  saved(id) { return this.store.get('drive-' + id, EMPTY); }
  keep(id, slot, rows) { this.store.update('drive-' + id, EMPTY, s => { s.lists[slot] = { at: nowIso(), rows: rows.slice(0, 60) }; const all = Object.entries(s.lists); if (all.length > 24) for (const [k] of all.sort((x, y) => x[1].at.localeCompare(y[1].at)).slice(0, all.length - 24)) delete s.lists[k]; }); }
  // One page of a list, out of one account or all of them. quick: what this PC remembers from last time, at once.
  async list(v, signal) {
    if (v.feed) { const f = this.feeds.get(v.feed); if (!f) throw new Error('That list is too old. Open it again.'); return this.pages(f, signal); }
    const boxes = v.account ? [this.account(v.account)] : this.open(), slot = this.slot(v);
    if (v.quick) { const had = v.query ? [] : boxes.map(a => this.saved(a.id).lists[slot]).filter(Boolean); return { rows: this.sorted(had.flatMap(x => x.rows), v), more: false, feed: '', bad: [], at: had.map(x => x.at).sort()[0] || '' }; }
    const f = { id: newId('df'), v, slot, next: new Map(boxes.filter(a => !a.paused && a.status !== 'reconnect').map(a => [a.id, ''])), first: true }; this.feeds.set(f.id, f); if (this.feeds.size > 30) this.feeds.delete(this.feeds.keys().next().value); return this.pages(f, signal);
  }
  async pages(f, signal) {
    const bad = [], got = await Promise.all([...f.next].map(async ([id, token]) => {
      const a = this.all().find(x => x.id === id); if (!a) { f.next.delete(id); return []; }
      try {
        const r = await this.google.api(id, 'drive', '/files', { query: { q: this.ask(f.v), orderBy: this.order(f.v), pageSize: PAGE, pageToken: token, fields: `nextPageToken,files(${FIELDS})`, supportsAllDrives: true, includeItemsFromAllDrives: true }, headers: f.v.key && f.v.folder ? { 'X-Goog-Drive-Resource-Keys': `${f.v.folder}/${f.v.key}` } : {}, signal }), rows = (r.files || []).map(x => this.row(x, a)); if (r.nextPageToken) f.next.set(id, r.nextPageToken); else f.next.delete(id);
        if (f.first && !f.v.query && !f.v.only) this.keep(id, f.slot, rows); return rows;
      } catch (e) { if (signal?.aborted) throw e; bad.push({ account: id, email: a.email, error: e.message, code: e.code || '' }); return []; }
    })); f.first = false; return { rows: this.sorted(got.flat(), f.v), more: f.next.size > 0 && got.flat().length > 0, feed: f.id, bad };
  }
  async about(account, id, key = '') { const a = this.account(account), row = this.row(await this.google.api(a.id, 'drive', '/files/' + encodeURIComponent(id), { query: { fields: FIELDS, supportsAllDrives: true }, headers: key ? { 'X-Goog-Drive-Resource-Keys': `${id}/${key}` } : {} }), a); this.names.set(a.id + '/' + id, { id, name: row.name, in: row.in }); return row; }
  // The folders above one, from My Drive down. What cannot be seen ends the way.
  async path(account, id) { const out = []; for (let at = id, n = 0; at && n < 12; n++) { let x = this.names.get(account + '/' + at); if (!x) try { await this.about(account, at); x = this.names.get(account + '/' + at); } catch (e) { if (!n) throw e; break; } out.unshift({ id: x.id, name: x.name }); at = x.in; } return out; }

  // ---- small pictures ----
  // Only for files a list has shown. They stay in memory and are gone when Golem closes.
  async picture(account, id) {
    const k = account + '/' + id; if (this.pictures.has(k)) return this.pictures.get(k); const link = this.links.get(k); if (!link) return null; this.account(account); const p = await this.google.picture(account, link, { most: 3e6 }); if (!p) return null;
    this.pictures.set(k, p); if (this.pictures.size > 300) this.pictures.delete(this.pictures.keys().next().value); return p;
  }

  // ---- the owner's own changes ----
  note(action, f, detail = '') { this.audit.add({ actor: 'owner', action, target: clip(f.name, 200), detail: [f.email, detail].filter(Boolean).join(', '), level: 4, outcome: 'done' }); }
  // Google's reasons, in words that say what to do.
  said(e, f, a, need = 'tidy') {
    if (e.code === '403' && /insufficientPermissions|ACCESS_TOKEN_SCOPE|appNotAuthorized/i.test(e.why || '')) return { need, account: a.id, email: a.email }; const t = e.code === '404' ? 'That file is gone, or it is not shared with you any more.' : e.code === '403' ? /quota/i.test(e.why + e.says) ? 'That Drive is full.' : `Google does not let ${a.email} do that with "${clip(f?.name || 'this file', 60)}". Its owner decides who may.` : ''; throw t ? Object.assign(new Error(t), { code: e.code }) : e;
  }
  patch(a, id, body, query = {}) { return this.google.api(a.id, 'drive', '/files/' + encodeURIComponent(id), { method: 'PATCH', query: { fields: FIELDS, supportsAllDrives: true, ...query }, body }); }
  // do: rename, star, unstar, bin, back or move. Each one is a press of the owner.
  async change({ account, id, do: what, name = '', to = '' }) {
    const a = this.account(account), f = await this.about(account, id); if (what === 'rename' && !name) throw new Error('Give it a name.');
    const may = { rename: f.can.rename, bin: f.can.bin, back: f.can.back || f.bin, move: f.can.move }[what]; if (may === false) throw new Error(`Google does not let ${a.email} do that with "${clip(f.name, 60)}". Its owner decides who may.`);
    // The name of a Sheet can be changed with the smaller permission too.
    if (what === 'rename' && f.kind === 'sheet' && !f.cut && this.lacks(a, f, 'tidy') && a.caps.includes('files.write')) { await this.google.api(a.id, 'sheets', `/${encodeURIComponent(id)}:batchUpdate`, { method: 'POST', body: { requests: [{ updateSpreadsheetProperties: { properties: { title: name }, fields: 'title' } }] } }); this.note('Drive file renamed', f, 'now ' + name); return { row: { ...f, name } }; }
    const no = this.lacks(a, f, 'tidy'); if (no) return no; const body = { rename: { name }, star: { starred: true }, unstar: { starred: false }, bin: { trashed: true }, back: { trashed: false }, move: {} }[what]; let r;
    try { r = await this.patch(a, id, body, what === 'move' ? { addParents: to, removeParents: f.in } : {}); } catch (e) { return this.said(e, f, a); }
    this.names.delete(account + '/' + id); this.note({ rename: 'Drive file renamed', star: 'Drive file starred', unstar: 'Star taken off a Drive file', bin: 'Drive file moved to the bin', back: 'Drive file brought back from the bin', move: 'Drive file moved' }[what], f, what === 'rename' ? 'now ' + name : ''); this.forget(account, id, what); return { row: this.row(r, a) };
  }
  // The remembered lists do not bring back what was just put in the bin or taken elsewhere.
  forget(account, id, what) { if (['bin', 'back', 'move'].includes(what)) this.store.update('drive-' + account, EMPTY, s => { for (const l of Object.values(s.lists)) l.rows = l.rows.filter(r => r.id !== id); }); }
  async copy({ account, id }) { const a = this.account(account), f = await this.about(account, id), no = this.lacks(a, f, 'tidy'); if (no) return no; if (!f.can.copy) throw new Error('Its owner switched off copies of this file.'); try { const r = await this.google.api(a.id, 'drive', `/files/${encodeURIComponent(id)}/copy`, { method: 'POST', query: { fields: FIELDS, supportsAllDrives: true }, body: { name: 'Copy of ' + f.name } }); this.note('Drive file copied', f); return { row: this.row(r, a) }; } catch (e) { return this.said(e, f, a); } }
  // Tries the folder that is open first. Google may keep Golem out of a folder that Golem did not make, and then it goes to My Drive.
  async into(folder, run) { if (!folder) return { r: await run(undefined), fell: false }; try { return { r: await run([folder]), fell: false }; } catch (e) { if (!['403', '404'].includes(e.code) || /quota/i.test((e.why || '') + (e.says || ''))) throw e; return { r: await run(undefined), fell: true }; } }
  async make({ account, kind, name, folder = '' }) {
    const a = this.account(account), no = this.lacks(a, null, 'write'); if (no) return no;
    try { const { r, fell } = await this.into(folder, parents => this.google.api(a.id, 'drive', '/files', { method: 'POST', query: { fields: FIELDS, supportsAllDrives: true }, body: { name, mimeType: TYPE[kind], ...(parents ? { parents } : {}) } })); if (!r.id) throw new Error('Google did not confirm the new file.'); const row = this.row(r, a); this.note({ doc: 'Google Doc made', sheet: 'Google Sheet made', slide: 'Google Slides made', folder: 'Drive folder made' }[kind], row); return { row, fell }; } catch (e) { return this.said(e, { name }, a, 'write'); }
  }
  async upload({ account, name, type, data, folder = '' }) {
    const a = this.account(account), no = this.lacks(a, null, 'write'); if (no) return no; const body = Buffer.from(data); if (!body.length) throw new Error('That file is empty.');
    try { const { r, fell } = await this.into(folder, parents => this.google.upload(a.id, { name, type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream', data: body, parents })), row = await this.about(a.id, r.id); this.note('File put in Drive', row); return { row, fell }; } catch (e) { return this.said(e, { name }, a, 'write'); }
  }
  // Brings a file to the PC. Google hands over its own kinds up to 10 MB.
  async take({ account, id, as = '' }) {
    const f = await this.about(account, id), way = SAVE[f.kind]?.[as]; if (!f.can.save) throw new Error('Its owner switched off downloads of this file.'); if (!way) return { file: f };
    try { const r = await this.google.api(account, 'drive', `/files/${encodeURIComponent(f.target)}/export`, { query: { mimeType: way[0] }, raw: true }); return { name: clip(f.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_'), 150) + '.' + as, data: Buffer.from(await r.arrayBuffer()) }; } catch (e) { if (e.code === '403') throw new Error('Google only hands over files up to 10 MB this way. Save it from Google\'s own page.'); throw e; }
  }
  // Google's own page of a file, an app or the whole Drive, signed in as the right account where Golem's browser knows it.
  place(account, { app = 'files', file = null }) { const a = this.all().find(x => x.id === account), at = file ? file.url : { files: 'https://drive.google.com/drive/my-drive', docs: 'https://docs.google.com/document/', sheets: 'https://docs.google.com/spreadsheets/', slides: 'https://docs.google.com/presentation/' }[app], u = new URL(at); if (a) u.searchParams.set('authuser', a.email); return { url: u.href, email: a?.email || '' }; }
}
module.exports = { DriveDesk, KINDS, TYPE, APPS, PLACES, SORTS, SAVE, NEED, FIELDS };
