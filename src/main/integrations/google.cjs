'use strict';
// Google sign-in the official way: the owner's own OAuth client, their normal browser, PKCE and a one-time address on
// this PC. Golem never sees a password. Refresh tokens stay in the vault; access tokens only ever live in memory.
const http = require('node:http'), crypto = require('node:crypto'), { newId, nowIso, clip } = require('../core/util.cjs');
const S = 'https://www.googleapis.com/auth/';
// What the owner can switch on, and the narrowest Google scope that allows it.
const CAPS = {
  'mail.read': { label: 'Read email', scope: S + 'gmail.readonly', about: 'Search and read messages. Golem cannot change anything with this.' },
  'mail.draft': { label: 'Save drafts', scope: S + 'gmail.compose', about: 'Put drafts in Gmail. Google has no draft-only permission, so this one also covers sending. Golem still asks every time before sending.' },
  'mail.label': { label: 'Labels and read marks', scope: S + 'gmail.modify', about: 'Archive, delete to Trash, star, report spam and change labels when you press it. An agent always asks first and cannot delete. Nothing is deleted for good.' },
  'mail.rules': { label: 'Email rules and away reply', scope: S + 'gmail.settings.basic', about: 'Make and remove filters, block a sender, and set the away reply of this mailbox. Only when you press it.' },
  'calendar.read': { label: 'Read calendars', scope: S + 'calendar.readonly', about: 'See events on calendars this account can see.' },
  'calendar.write': { label: 'Change events', scope: S + 'calendar.events', about: 'Add, move or remove events. Golem always asks first.' },
  'files.read': { label: 'Read files', scope: S + 'drive.readonly', about: 'See all files in this Google Drive and what others shared with it, also Docs, Sheets and Slides. Golem cannot change them with this.' },
  'files.write': { label: 'Change files', scope: [S + 'drive.file', S + 'documents', S + 'spreadsheets', S + 'presentations'], about: 'Make new files and change Docs, Sheets and Slides. Only when you press it, and an agent always asks first.' },
  'files.tidy': { label: 'Rename, star, move and bin files', scope: S + 'drive', about: 'Google has no smaller permission for this, so it covers everything in this Drive. Golem uses it only when you press one of these four or Copy, asks before the bin, and never deletes for good.' },
  'tasks': { label: 'Google Tasks', scope: S + 'tasks', about: 'See your to-do lists, and change them after asking.' },
  // Read only, and only names and addresses are asked for. Whether an app may see a school's directory is the choice of its admin.
  'people.contacts': { label: 'Google Contacts', scope: S + 'contacts.readonly', about: 'Names and addresses of your saved contacts, for suggestions while you write an email. Golem cannot change them.' },
  'people.school': { label: 'School or work directory', scope: S + 'directory.readonly', about: 'Names and addresses that your school or company lists for you, so that you find somebody whose name is hard to spell. Your school decides whether apps may see it.' }
};
const REAL = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', gmail: 'https://gmail.googleapis.com/gmail/v1/users/me', gmailUp: 'https://gmail.googleapis.com/upload/gmail/v1/users/me', calendar: 'https://www.googleapis.com/calendar/v3', drive: 'https://www.googleapis.com/drive/v3', driveUp: 'https://www.googleapis.com/upload/drive/v3', docs: 'https://docs.googleapis.com/v1/documents', sheets: 'https://sheets.googleapis.com/v4/spreadsheets', slides: 'https://slides.googleapis.com/v1/presentations', people: 'https://people.googleapis.com/v1', who: 'https://openidconnect.googleapis.com/v1/userinfo' }, scopes = c => [].concat(CAPS[c].scope);
const b64 = b => Buffer.from(b).toString('base64url'), problem = (message, code, more = {}) => Object.assign(new Error(message), { code, ...more });
// The services that have a switch of their own in the owner's Google project: what Google calls each, and its page there.
const SWITCH = { gmail: ['Gmail API', 'gmail'], calendar: ['Google Calendar API', 'calendar-json'], drive: ['Google Drive API', 'drive'], docs: ['Google Docs API', 'docs'], sheets: ['Google Sheets API', 'sheets'], slides: ['Google Slides API', 'slides'], people: ['People API', 'people'] }, PROBE = 'golem-looks-if-this-is-on';
const PAGE = (title, text) => `<!doctype html><meta charset="utf-8"><title>Golem</title><body style="font:16px system-ui;background:#1f1e1c;color:#eee;display:grid;place-items:center;height:95vh"><main style="text-align:center"><h1 style="font-weight:500">${title}</h1><p>${text}</p></main>`;

class Google {
  constructor({ store, vault, audit, fetcher, openLink, base }) { Object.assign(this, { store, vault, audit, openLink }); this.fetch = fetcher || ((...a) => fetch(...a)); this.at = base ? { auth: base + '/auth', token: base + '/token', revoke: base + '/revoke', gmail: base + '/gmail', gmailUp: base + '/upload/gmail', calendar: base + '/calendar', drive: base + '/drive', driveUp: base + '/upload/drive', docs: base + '/docs', sheets: base + '/sheets', slides: base + '/slides', people: base + '/people-api', who: base + '/userinfo' } : REAL; this.tokens = new Map(); this.refreshing = new Map(); this.flow = null; this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  accounts() { return this.store.get('google', []); }
  account(id) { const a = this.accounts().find(x => x.id === id); if (!a) throw new Error('That account is not connected.'); return a; }
  find(cap, id) { const list = this.accounts().filter(a => a.caps.includes(cap) && !a.paused && a.status !== 'reconnect'); return id ? list.find(a => a.id === id || a.email === id) : list.find(a => a.role === 'golem') || list[0]; }
  patch(id, p) { this.store.update('google', [], rows => { const a = rows.find(x => x.id === id); if (a) Object.assign(a, p); }); this.emit(); }
  // The app details an account signed in with stay with that account, because Google ties the two together.
  client(id) { for (const name of [...(id ? ['google-app-' + id] : []), 'google-client']) try { const c = JSON.parse(this.vault.get(name) || 'null'); if (c) return c; } catch { /* try the next */ } return null; }
  describe() { return { client: !!this.client(), clientHint: this.client()?.id.replace(/^(.{6}).*(.{4})\.apps\.googleusercontent\.com$/, '$1…$2') || '', signingIn: !!this.flow, caps: Object.entries(CAPS).map(([id, c]) => ({ id, label: c.label, about: c.about })), accounts: this.accounts() }; }
  // Accepts the JSON file Google lets you download, or the two values.
  setClient(text) {
    const t = String(text || '').trim(); if (!t) { this.vault.delete('google-client'); this.audit.add({ actor: 'owner', action: 'Google app details removed' }); return; }
    let id = '', secret = ''; try { const j = JSON.parse(t), c = j.installed || j; if (j.web) throw problem('That is a "Web application" client. Make one of the type "Desktop app".', 'web'); id = c.client_id || ''; secret = c.client_secret || ''; } catch (e) { if (e.code === 'web') throw e; [id = '', secret = ''] = t.split(/\s+/); }
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id) || !/^[\w-]{10,120}$/.test(secret)) throw new Error('That does not look like Google\'s client file. Copy the Client ID and the Client secret again, or choose the JSON file.');
    this.vault.set('google-client', JSON.stringify({ id, secret }), { label: 'Google app details' }); this.audit.add({ actor: 'owner', action: 'Google app details saved' });
  }
  cancel() { this.flow?.stop(problem('Sign-in was cancelled.', 'cancelled')); }
  async connect({ role, caps, accountId }) {
    const client = this.client(); if (!client) throw new Error('Add your Google app details first.'); if (this.flow) throw new Error('A sign-in is already open in your browser.');
    if (!caps.length || caps.some(c => !CAPS[c])) throw new Error('Choose at least one permission.');
    const verifier = b64(crypto.randomBytes(48)), state = b64(crypto.randomBytes(24)); let server, stop; const wait = new Promise((_, no) => { stop = no; }); wait.catch(() => {}); this.flow = { stop };
    try {
      const code = new Promise(resolve => { server = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1'); res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Connection', 'close');
        if (u.pathname !== '/done' || u.searchParams.get('state') !== state) { res.statusCode = 404; res.end(PAGE('Nothing here', 'You can close this tab.')); return; }
        if (u.searchParams.get('error')) { res.end(PAGE('Not connected', 'You can close this tab and go back to Golem.')); stop(problem('Google said no, or you pressed Cancel.', 'denied')); return; }
        res.end(PAGE('Connected', 'You can close this tab and go back to Golem.')); resolve(u.searchParams.get('code') || '');
      }); });
      await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
      const redirect = `http://127.0.0.1:${server.address().port}/done`, q = new URLSearchParams({ client_id: client.id, redirect_uri: redirect, response_type: 'code', scope: ['openid', 'email', ...caps.flatMap(scopes)].join(' '), code_challenge: b64(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent select_account' });
      const timer = setTimeout(() => stop(problem('The sign-in took too long. Try again.', 'timeout')), 5 * 60e3); this.openLink(this.at.auth + '?' + q); let got; try { got = await Promise.race([code, wait]); } finally { clearTimeout(timer); }
      const t = await this.post(this.at.token, { client_id: client.id, client_secret: client.secret, code: got, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect });
      if (!t.refresh_token) throw new Error('Google did not give Golem lasting access. Remove Golem under your Google account\'s third-party access, then connect again.');
      // Google lets people untick permissions, so only count what was really given.
      const given = new Set(String(t.scope || '').split(' ')), real = Object.keys(CAPS).filter(c => scopes(c).every(x => given.has(x))); if (!real.length) throw new Error('No permission was ticked on Google\'s page, so nothing was connected.');
      const email = await this.whoIs(t.access_token, real); const old = this.accounts().find(a => a.email === email); if (accountId && old?.id !== accountId) { await this.drop(t.refresh_token); throw new Error(`You signed in as ${email}, which is a different account. Nothing was changed.`); }
      const row = { id: old?.id || newId('ga'), email, role: old && accountId ? old.role : role, caps: real, status: 'ok', paused: false, connected: nowIso(), checked: '', error: '', off: [] };
      this.vault.set('google-' + row.id, t.refresh_token, { label: email }); this.vault.set('google-app-' + row.id, JSON.stringify(client), { label: email }); this.tokens.set(row.id, { token: t.access_token, until: Date.now() + (t.expires_in - 90) * 1000 });
      this.store.update('google', [], rows => { const i = rows.findIndex(a => a.id === row.id); if (i < 0) rows.push(row); else rows[i] = { ...rows[i], ...row }; });
      this.audit.add({ actor: 'owner', action: 'Google account connected', target: email, detail: real.map(c => CAPS[c].label).join(', ') }); this.emit(); await this.check(row.id); return this.account(row.id);
    } finally { server?.close(); this.flow = null; this.emit(); }
  }
  // The sign-in itself says who it is. Gmail and Calendar are only asked when Google leaves that out.
  async whoIs(token, caps) {
    const ask = async u => { const r = await this.fetch(u, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(20000) }).catch(() => null), j = await r?.json().catch(() => null); return r?.ok ? j : null; };
    const email = String((await ask(this.at.who))?.email || (caps.some(c => c.startsWith('mail.')) && (await ask(this.at.gmail + '/profile'))?.emailAddress) || (caps.includes('calendar.read') && (await ask(this.at.calendar + '/calendars/primary'))?.id) || '').toLowerCase();
    if (!email.includes('@')) throw new Error('Golem could not see which account this is. Check your internet and connect again, and leave every box on Google\'s page ticked.'); return email;
  }
  // A Google project has a switch for each service. Finds the ones that are still off; api() notes them on the account.
  async check(id) {
    const caps = this.account(id).caps; for (const [service, need, path] of [['gmail', c => c.startsWith('mail.'), '/profile'], ['calendar', c => c === 'calendar.read', '/users/me/calendarList?maxResults=1'], ['drive', c => c === 'files.read', '/about?fields=user'], ['people', c => c.startsWith('people.'), '/people/me?personFields=metadata']]) if (caps.some(need)) await this.api(id, service, path).catch(() => {});
    // Docs, Sheets and Slides only count once one of them was opened. "Not found" is the answer of a service that is on.
    for (const service of ['docs', 'sheets', 'slides']) if (this.account(id).off?.includes(service)) await this.api(id, service, '/' + PROBE).catch(e => { if (['404', '400', '403'].includes(e.code)) this.patch(id, { off: (this.account(id).off || []).filter(x => x !== service) }); });
    return this.switches(id);
  }
  switches(id) { const project = /^\d+/.exec(this.client(id)?.id || '')?.[0]; return (this.account(id).off || []).filter(x => SWITCH[x]).map(service => ({ service, label: SWITCH[service][0], url: `https://console.cloud.google.com/apis/library/${SWITCH[service][1]}.googleapis.com${project ? '?project=' + project : ''}` })); }
  // A small picture that Google itself points to: of a file, a slide, or inside a Doc. Only from Google's own picture servers, and only pictures.
  async picture(id, link, { signed = true, most = 12e6 } = {}) {
    let u; try { u = new URL(link); } catch { return null; } const own = this.at !== REAL && u.origin === new URL(this.at.drive).origin; if (!own && (u.protocol !== 'https:' || u.port || u.username || !/(^|\.)googleusercontent\.com$|^(docs|drive)\.google\.com$/.test(u.hostname))) return null;
    const r = await this.fetch(u.href, { headers: signed ? { Authorization: 'Bearer ' + await this.token(id) } : {}, signal: AbortSignal.timeout(20000) }).catch(() => null); if (!r?.ok || !/^image\/(png|jpeg|gif|webp)\b/.test(r.headers.get('content-type') || '') || +r.headers.get('content-length') > most) return null; const data = Buffer.from(await r.arrayBuffer()); return data.length && data.length <= most ? { type: r.headers.get('content-type').split(';')[0], data } : null;
  }
  // Sends a file up. Google first says where it goes, so a big one is no problem.
  async upload(id, { name, type, data, parents }) {
    const r = await this.api(id, 'driveUp', '/files', { method: 'POST', query: { uploadType: 'resumable', supportsAllDrives: true, fields: 'id' }, body: { name, ...(parents ? { parents } : {}) }, headers: { 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(data.length) }, raw: true }), to = r.headers.get('location') || ''; if (new URL(to || 'x:').origin !== new URL(this.at.driveUp).origin) throw new Error('Google did not say where the file goes. Try again.');
    let s; try { s = await this.fetch(to, { method: 'PUT', headers: { 'Content-Type': type }, body: data, signal: AbortSignal.timeout(15 * 60e3) }); } catch { throw problem('The connection dropped. Look in Drive whether the file is there before you try again.', 'offline'); } const j = await s.json().catch(() => ({})); if (!s.ok || !j.id) throw new Error(s.status === 403 ? 'Google did not take the file. That Drive may be full.' : `Google did not take the file (${s.status}).`); return j;
  }
  async drop(token) { try { await this.fetch(this.at.revoke, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) }); return true; } catch { return false; } }
  async disconnect(id) { const a = this.account(id), token = this.vault.get('google-' + id), told = token ? await this.drop(token) : false; this.vault.delete('google-' + id); this.vault.delete('google-app-' + id); this.tokens.delete(id); this.store.update('google', [], rows => rows.filter(x => x.id !== id)); this.store.delete('mail-' + id); this.store.delete('drive-' + id); this.audit.add({ actor: 'owner', action: 'Google account disconnected', target: a.email, detail: told ? 'Access was also withdrawn at Google' : 'Google could not be reached, so also remove Golem in your Google account' }); this.emit(); return { told }; }
  async post(url, form) {
    const r = await this.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form), signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw problem(j.error === 'invalid_grant' ? 'The sign-in ran out.' : j.error === 'client_user_mismatch' ? 'These app details only work with the Google account that made them. Make new ones while signed in to this account.' : j.error === 'invalid_client' ? 'Google does not accept the app details you saved. Add them again.' : 'Google refused the sign-in: ' + clip(j.error_description || j.error || r.status, 160), j.error || 'http'); return j;
  }
  async token(id) {
    const have = this.tokens.get(id); if (have && have.until > Date.now()) return have.token; if (this.refreshing.has(id)) return this.refreshing.get(id);
    const job = (async () => {
      const client = this.client(id), refresh = this.vault.get('google-' + id); if (!client || !refresh) { this.patch(id, { status: 'reconnect', error: 'Sign in again' }); throw problem('Sign in to this Google account again.', 'reconnect'); }
      try { const t = await this.post(this.at.token, { client_id: client.id, client_secret: client.secret, refresh_token: refresh, grant_type: 'refresh_token' }); this.tokens.set(id, { token: t.access_token, until: Date.now() + (t.expires_in - 90) * 1000 }); return t.access_token; }
      catch (e) { if (e.code === 'invalid_grant') { this.patch(id, { status: 'reconnect', error: 'Google ended the sign-in. If this happens every week, press Replace under Google app details to make new ones.' }); throw problem('Google ended this sign-in. Connect the account again in Systems.', 'reconnect'); } throw e; }
    })().finally(() => this.refreshing.delete(id)); this.refreshing.set(id, job); return job;
  }
  // raw: the answer itself, for a file. Then only the wait for its start has a limit, because a long video takes as long as it plays.
  // service: one of SWITCH, or gmailUp and driveUp for what is sent up. Tries again when Google is busy, but never repeats something that writes.
  async api(id, service, path, { method = 'GET', query, body, signal, text = false, raw = false, headers = {}, data } = {}) {
    const a = this.account(id); if (a.paused) throw new Error(a.email + ' is paused.'); const url = this.at[service] + path + (query ? '?' + new URLSearchParams(Object.entries(query).flatMap(([k, v]) => v === undefined || v === '' ? [] : Array.isArray(v) ? v.map(x => [k, x]) : [[k, String(v)]])) : ''); let fresh = false;
    for (let i = 0; ; i++) {
      const token = await this.token(id), late = raw && new AbortController(), limit = late ? late.signal : AbortSignal.timeout(data ? 300000 : 30000), clock = late && setTimeout(() => late.abort(new Error('Google took too long.')), 30000); let r;
      try { r = await this.fetch(url, { method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: data || (body ? JSON.stringify(body) : undefined), signal: signal ? AbortSignal.any([signal, limit]) : limit }); }
      catch (e) { if (signal?.aborted) throw e; if (method === 'GET' && i < 2) { await new Promise(k => setTimeout(k, 600 * 2 ** i)); continue; } throw problem(method === 'GET' ? 'Google could not be reached. Check your internet.' : 'The connection dropped, so check in Google whether it went through before trying again.', 'offline'); } finally { clearTimeout(clock); }
      if (r.ok && a.off?.includes(service)) this.patch(id, { off: (this.account(id).off || []).filter(x => x !== service) });
      if (r.ok) return raw ? r : r.status === 204 ? {} : text ? r.text() : r.json().catch(() => ({})); const j = await r.json().catch(() => ({})), why = j.error?.errors?.[0]?.reason || j.error?.status || '';
      if (r.status === 401 && !fresh) { fresh = true; this.tokens.delete(id); continue; }
      if ((r.status === 429 || r.status >= 500 || /rateLimit/i.test(why)) && method === 'GET' && i < 3) { await new Promise(k => setTimeout(k, 800 * 2 ** i)); continue; }
      if (r.status === 403 && /accessNotConfigured|SERVICE_DISABLED/i.test(why + JSON.stringify(j))) { const off = this.account(id).off || [], which = service.replace(/Up$/, ''); if (!off.includes(which)) this.patch(id, { off: [...off, which] }); throw problem(`The ${SWITCH[which][0]} is still switched off in your Google project. Systems, Accounts shows the way there.`, 'api-off'); }
      throw problem(r.status === 403 ? 'Golem does not have permission for that. Connect the account again and tick it.' : r.status === 404 ? 'Google could not find that.' : `Google answered with a problem (${r.status}): ${clip(j.error?.message || '', 160)}`, String(r.status), { why: String(why), says: clip(j.error?.message || '', 300) });
    }
  }
}
module.exports = { Google, CAPS };
