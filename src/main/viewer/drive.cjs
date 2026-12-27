'use strict';
// Files that somebody shared from Google Drive, opened inside Golem with the owner's own Google sign-in. Golem only reads them.
const { clip } = require('../core/util.cjs'), { kindOf } = require('./kinds.cjs');
const DOC = 'application/vnd.google-apps.', FIELDS = 'id,name,mimeType,size,webViewLink,modifiedTime,owners(displayName,emailAddress),capabilities(canDownload),videoMediaMetadata(durationMillis),shortcutDetails(targetId,targetMimeType,targetResourceKey)', WHOLE = 60e6, ID = /^[\w-]{10,200}$/;
// Google's own documents, and what each one is called.
const GOOGLE = { document: 'Google Doc', spreadsheet: 'Google Sheet', presentation: 'Google Slides', drawing: 'Google Drawing' };
// Says which file a link means, or null when it is no link to a file or folder in Drive.
function parse(link) {
  let u; try { u = new URL(String(link || '').trim()); } catch { return null; }
  if (/^(www\.)?google\.com$/.test(u.hostname) && u.pathname === '/url') return parse(u.searchParams.get('q') || u.searchParams.get('url'));
  if (!/^https?:$/.test(u.protocol) || u.username || u.port) return null; let m = null;
  if (u.hostname === 'drive.google.com') m = /^\/(?:a\/[^/]+\/)?(?:u\/\d+\/)?file\/(?:u\/\d+\/)?d\/([^/]+)/.exec(u.pathname) || (/^\/(?:a\/[^/]+\/)?(?:u\/\d+\/)?(?:open|uc)$/.test(u.pathname) && [0, u.searchParams.get('id')]) || (/^\/(?:a\/[^/]+\/)?drive\/(?:u\/\d+\/)?(?:mobile\/)?folders\/([^/]+)/.exec(u.pathname));
  else if (u.hostname === 'docs.google.com') m = /^\/(?:a\/[^/]+\/)?(?:document|spreadsheets|presentation|drawings|file)\/(?:u\/\d+\/)?d\/([^/]+)/.exec(u.pathname);
  if (!m || !ID.test(m[1] || '') || m[1] === 'e') return null; // "/d/e/" is a page published to the web
  const key = u.searchParams.get('resourcekey') || ''; return { id: m[1], key: /^[\w-]{1,100}$/.test(key) ? key : '', folder: /folders\//.test(u.pathname) };
}
const page = (id, key) => `https://drive.google.com/file/d/${id}/view${key ? '?resourcekey=' + key : ''}`;
class Drive {
  constructor({ google, shelf }) { Object.assign(this, { google, shelf }); }
  // The account the email came to goes first, then the others that may read files.
  accounts(first) { const list = this.google.accounts().filter(a => a.caps.includes('files.read') && !a.paused && a.status !== 'reconnect'); return list.sort((a, b) => (b.id === first) - (a.id === first)); }
  head({ id, key }) { return key ? { 'X-Goog-Drive-Resource-Keys': `${id}/${key}` } : {}; }
  about(account, ref) { return this.google.api(account, 'drive', '/files/' + encodeURIComponent(ref.id), { query: { fields: FIELDS, supportsAllDrives: true }, headers: this.head(ref) }); }
  // Finds the file and puts it on the shelf. Says plainly when it cannot: { need: 'allow' | 'switch' | 'share' | 'page' }.
  async open(link, account = '') {
    let ref = parse(link); if (!ref) throw new Error('That is not a link to a file in Google Drive.'); const url = ref.folder ? 'https://drive.google.com/drive/folders/' + ref.id + (ref.key ? '?resourcekey=' + ref.key : '') : page(ref.id, ref.key), all = this.google.accounts(), mine = this.accounts(account);
    if (!mine.length) return { need: 'allow', url, account: (all.find(a => a.id === account) || all[0])?.id || '', email: (all.find(a => a.id === account) || all[0])?.email || '' };
    let f = null, by = null, off = ''; for (const a of mine) try { f = await this.about(a.id, ref); by = a; break; } catch (e) { if (e.code === 'api-off') off ||= a.id; else if (!['404', '403', 'reconnect'].includes(e.code)) throw e; }
    if (!f) return off ? { need: 'switch', url, account: off } : { need: 'share', url, email: mine.map(a => a.email).join(' or ') };
    const to = f.shortcutDetails; if (to?.targetId) { ref = { id: to.targetId, key: to.targetResourceKey || '' }; try { f = await this.about(by.id, ref); } catch (e) { if (['404', '403'].includes(e.code)) return { need: 'share', url, email: by.email }; throw e; } }
    return this.show(f, ref, by);
  }
  more(f, ref, by) { return { url: f.webViewLink && /^https:\/\/(drive|docs)\.google\.com\//.test(f.webViewLink) ? f.webViewLink : page(ref.id, ref.key), owner: f.owners?.[0]?.displayName || f.owners?.[0]?.emailAddress || '', changed: f.modifiedTime || '', email: by.email, drive: true }; }
  async show(f, ref, by) {
    const more = this.more(f, ref, by), google = f.mimeType?.startsWith(DOC) ? f.mimeType.slice(DOC.length) : '', name = f.name || 'file';
    if (google === 'folder') { const list = await this.google.api(by.id, 'drive', '/files', { query: { q: `'${ref.id.replace(/['\\]/g, '')}' in parents and trashed = false`, fields: 'files(id,name,mimeType,size,resourceKey)', orderBy: 'folder,name', pageSize: 200, supportsAllDrives: true, includeItemsFromAllDrives: true }, headers: this.head(ref) }); return { ...more, name, folder: true, items: (list.files || []).map(x => ({ name: clip(x.name || '', 200), size: Number(x.size) || 0, folder: x.mimeType === DOC + 'folder', what: x.mimeType?.startsWith(DOC) ? GOOGLE[x.mimeType.slice(DOC.length)] || '' : '', url: x.mimeType === DOC + 'folder' ? 'https://drive.google.com/drive/folders/' + x.id + (x.resourceKey ? '?resourcekey=' + x.resourceKey : '') : page(x.id, x.resourceKey || '') })) }; }
    if (google && !GOOGLE[google]) return { ...more, need: 'page', name };
    if (f.capabilities?.canDownload === false) return { ...more, need: 'page', name, why: 'Its owner switched off downloads, and then Google only shows it on its own page.' };
    // Docs, Sheets and Slides come as pages, the way Google prints them. Google does that up to 10 MB.
    if (google) try { const r = await this.google.api(by.id, 'drive', `/files/${encodeURIComponent(ref.id)}/export`, { query: { mimeType: 'application/pdf' }, headers: this.head(ref), raw: true }); return this.shelf.put({ name: name + '.pdf', type: 'application/pdf', data: Buffer.from(await r.arrayBuffer()), more: { ...more, what: GOOGLE[google] } }); } catch (e) { if (e.code === '403') return { ...more, need: 'page', name, why: 'It is too big for Google to hand over in one piece.' }; throw e; }
    const size = Number(f.size) || 0, kind = kindOf(name, f.mimeType), at = '/files/' + encodeURIComponent(ref.id), get = headers => this.google.api(by.id, 'drive', at, { query: { alt: 'media', supportsAllDrives: true }, headers: { ...this.head(ref), ...headers }, raw: true });
    if (['video', 'sound'].includes(kind.show) || size > WHOLE) return this.shelf.put({ name, type: f.mimeType, size, more: { ...more, long: Math.round((f.videoMediaMetadata?.durationMillis || 0) / 1000) }, piece: async (from, to) => (await get({ Range: `bytes=${from}-${to}` })).body });
    return this.shelf.put({ name, type: f.mimeType, data: Buffer.from(await (await get()).arrayBuffer()), more });
  }
}
module.exports = { Drive, parse, page };
