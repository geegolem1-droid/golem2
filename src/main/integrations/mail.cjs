'use strict';
// Connected mailboxes: reading, sorting, drafts, and sending after a yes. Email text is always outside content.
const { nowIso, clip } = require('../core/util.cjs'), { textOf } = require('../research/read.cjs'), { parseHTML } = require('linkedom'), { compose, build, quote, asHtml, ADDRESS } = require('./mail-write.cjs'), { clean } = require('./letter.cjs'), { link, linkify, hostOf } = require('./event-text.cjs'), { MARKS: AGENT_MARKS, CONSOLE, SEALED } = require('./agentmail.cjs');
const addressOf = s => (/<([^<>\s]+@[^<>\s]+)>/.exec(s || '') || /([^\s<>"']+@[^\s<>"']+)/.exec(s || '') || [])[1]?.toLowerCase() || '', nameOf = s => String(s || '').replace(/<[^>]*>/, '').replace(/^["'\s]+|["'\s]+$/g, '') || addressOf(s);
const dec = s => Buffer.from(String(s || ''), 'base64url').toString('utf8'), entities = s => String(s || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const header = (m, n) => (m.payload?.headers || []).find(h => h.name.toLowerCase() === n)?.value || '';
// Sorting happens on this PC with plain rules. Order matters.
function sort({ from, subject, snippet, labels, bulk }) {
  const f = addressOf(from), t = `${subject} ${snippet}`;
  if (/(verification|security|sign-?in|login|one-?time|passcode|2-step|confirmation) (code|alert|link)|reset your password|password (reset|was changed)|new sign-?in|\bOTP\b|\bcode is:? ?\d{4,8}\b/i.test(t)) return 'security';
  if (/(^|[@.])instructure\.com$/.test(f)) return 'canvas'; if (/\b(coach|recruit|recruiting|prospect day|roster|lacrosse)\b/i.test(t + ' ' + from) && !/unsubscribe/i.test(snippet) && !labels.includes('CATEGORY_PROMOTIONS')) return 'recruiting';
  if (/\b(receipt|your order|invoice|shipped|delivered|payment)\b/i.test(subject)) return 'receipt'; if (bulk || labels.some(l => /CATEGORY_(PROMOTIONS|SOCIAL|FORUMS)/.test(l))) return 'newsletter';
  if (/\b(homework|assignment|class|teacher|advisory|quiz|field trip|permission slip)\b/i.test(t)) return 'school'; return 'personal';
}
const ASK = /[^.!?\n]*\b(please (reply|send|bring|sign|confirm|fill|register|let|complete|submit)|can you|could you|rsvp|reply by|register by|sign up by|due (by|on)|deadline|action required)\b[^.!?\n]*[.!?]?/i;
const request = m => ['newsletter', 'security', 'receipt', 'canvas'].includes(m.kind) ? '' : clip((ASK.exec(`${m.subject}. ${m.snippet}`)?.[0] || '').trim(), 200);
// The words of an email that only has an HTML version. The parser needs exactly one html and body around it.
const readable = html => {
  const inner = String(html).slice(0, 400000).replace(/<!doctype[^>]*>|<\/?(?:html|body)\b[^>]*>|<head\b[\s\S]*?<\/head>/gi, '');
  let deep = 0, most = 0; for (const m of inner.matchAll(/<(\/?)(?:div|span|table|tbody|tr|td|p|a|b|i|font|center|section|blockquote|ul|li)\b/gi)) most = Math.max(most, deep += m[1] ? -1 : 1); // hostile email nests thousands deep to freeze a reader
  if (most < 1500) try { return textOf(parseHTML(`<html><body>${inner}</body></html>`).document.body).trim(); } catch { /* read it the plain way below */ }
  return inner.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
};
// The links of an email that its plain words do not show: what each one says, and where it goes. "real" when it says another address.
function linksIn(html, text = '') {
  if (!html) return []; const out = new Map(), had = new Set(linkify(text).filter(p => p.url).map(p => p.url));
  for (const m of String(html).slice(0, 400000).matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]{0,3000}?)<\/a>/gi)) {
    const url = link(entities(m[1] ?? m[2])); if (!url || had.has(url)) continue; const alt = /\balt\s*=\s*"([^"]+)"/i.exec(m[3])?.[1] || '', words = clip(entities(m[3].replace(/<[^>]*>/g, ' ')).replace(/&(nbsp|zwnj|#\d+);/g, ' ').replace(/\s+/g, ' ').trim() || entities(alt), 90), said = /^(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})(?:[/?#:]|$)/i.exec(words)?.[1].replace(/^www\./, '').toLowerCase();
    if (!out.has(url) || (!out.get(url).text && words)) out.set(url, { text: words, url, ...(said && said !== hostOf(url) ? { real: hostOf(url) } : {}) }); if (out.size >= 40) break;
  }
  return [...out.values()];
}
const htmlOf = payload => { let found = ''; const walk = p => { if (!p || found) return; if (p.parts) p.parts.forEach(walk); else if (/^text\/html/.test(p.mimeType || '') && p.body?.data && !p.filename) found = dec(p.body.data); }; walk(payload); return found; };
function body(payload) { const parts = []; const walk = p => { if (!p) return; if (p.parts) p.parts.forEach(walk); else if (p.body?.data && /^text\/(plain|html)/.test(p.mimeType || '')) parts.push([p.mimeType, dec(p.body.data)]); }; walk(payload); const plain = parts.filter(p => p[0].startsWith('text/plain')).map(p => p[1]).join('\n').trim(); if (plain) return plain; const html = parts.map(p => p[1]).join('\n'); return html ? readable(html) : ''; }
const files = payload => { const out = []; const walk = p => { if (!p) return; if (p.filename || (p.body?.attachmentId && /^image\//.test(p.mimeType || ''))) out.push({ id: p.body?.attachmentId ? 'p' + p.partId : '', cid: (p.headers || []).find(h => /^content-id$/i.test(h.name))?.value.replace(/^\s*<|>\s*$/g, '') || '', name: clip(p.filename || 'picture.' + (p.mimeType.split('/')[1] || 'png').replace(/\W.*/, ''), 120), type: p.mimeType || '', size: p.body?.size || 0 }); p.parts?.forEach(walk); }; walk(payload); return out; };
const MARKS = { read: [[], ['UNREAD']], unread: [['UNREAD'], []], star: [['STARRED'], []], unstar: [[], ['STARRED']], archive: [[], ['INBOX']], 'move to inbox': [['INBOX'], []] };
const GONE = ['TRASH', 'SPAM'];
// Email with Gid Bot can hold the owner's password for approvals, also the copy under Sent in the owner's own mailbox. Golem does not list, open, search or keep it.
const private_ = r => [r.from, r.to, r.cc].some(x => String(x || '').toLowerCase().includes(SEALED));
class Mail {
  constructor({ store, google, agent, events, now = () => new Date() }) { Object.assign(this, { store, google, agent, events, now }); this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  isPrivate(r) { return private_(r); }
  // Google accounts and AgentMail inboxes, side by side. An AgentMail id starts with "am".
  accounts() { return [...this.google.accounts(), ...(this.agent?.accounts() || [])]; }
  guard(id) { if (this.agent?.sealed(id)) throw new Error('Only Gid Bot reads this inbox.'); }
  account(id) { this.guard(id); return this.agent?.has(id) ? this.agent.account(id) : this.google.account(id); }
  boxes() { return this.accounts().filter(a => a.caps.includes('mail.read')); }
  find(cap, id) { const mine = (this.agent?.accounts() || []).filter(a => a.caps.includes(cap) && !a.paused && a.status === 'ok'); return this.google.find(cap, id) || (id ? mine.find(a => a.id === id || a.email === String(id).toLowerCase()) : mine[0]); }
  patch(id, p) { return this.agent?.has(id) ? this.agent.patch(id, p) : this.google.patch(id, p); }
  saved(id) { const v = this.store.get('mail-' + id, { history: '', rows: [], checked: '' }); return v.rows.some(private_) ? { ...v, rows: v.rows.filter(r => !private_(r)) } : v; }
  // Sorts a message and decides what of it may be kept.
  finish(r) { r.kind = sort(r); if (r.kind === 'security') r.snippet = 'Hidden, because it can hold a sign-in code. Open it and press Show it.'; r.request = request(r); r.important = (r.kind === 'recruiting' || !!r.request || r.labels.includes('IMPORTANT')) && !['newsletter', 'receipt', 'security', 'canvas'].includes(r.kind) && !r.labels.some(l => GONE.includes(l)); return r; }
  row(m) { return this.finish({ id: m.id, threadId: m.threadId, from: header(m, 'from'), to: header(m, 'to'), cc: header(m, 'cc'), subject: header(m, 'subject') || '(no subject)', date: new Date(+m.internalDate || Date.parse(header(m, 'date')) || Date.now()).toISOString(), snippet: entities(m.snippet), labels: m.labelIds || [], bulk: !!header(m, 'list-unsubscribe') }); }
  fetch(id, mid, format = 'metadata', signal) { return this.google.api(id, 'gmail', '/messages/' + encodeURIComponent(mid), { query: { format, ...(format === 'metadata' ? { metadataHeaders: ['From', 'To', 'Cc', 'Subject', 'Date', 'List-Unsubscribe', 'Message-ID'] } : {}) }, signal }); }
  async many(id, ids, signal, format) { const out = []; for (let i = 0; i < ids.length; i += 5) out.push(...await Promise.all(ids.slice(i, i + 5).map(x => this.fetch(id, x, format, signal).catch(e => { if (e.code === '404') return null; throw e; })))); return out.filter(Boolean); }
  // Looks at what changed since last time. The first look only fills the list and sets off nothing.
  async check(id, signal) { return this.agent?.has(id) ? this.checkAgent(id, signal) : this.checkGoogle(id, signal); }
  // AgentMail has no list of changes, so the newest messages are read again and compared.
  async checkAgent(id, signal) {
    const a = this.account(id), old = this.saved(id), first = !old.checked, known = new Map(old.rows.map(r => [r.id, r])), { rows: got, whole } = await this.agent.recent(id, first ? 3 : 1, signal), seen = got.filter(r => !private_(r)).map(r => this.finish(r)), ids = new Set(seen.map(r => r.id)), edge = whole || !seen.length ? '' : seen.at(-1).date;
    const rows = [...seen, ...(whole ? [] : old.rows.filter(r => !ids.has(r.id) && r.date <= edge))].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 400);
    if (!this.agent.has(id)) return { fresh: [], first, total: 0 }; this.store.set('mail-' + id, { history: '', checked: nowIso(), rows }); this.agent.patch(id, { checked: nowIso(), error: '' }); this.emit();
    const fresh = first ? [] : seen.filter(r => !known.has(r.id) && !r.labels.includes('SENT') && !r.labels.some(l => GONE.includes(l)) && (!old.rows.length || r.date >= old.rows.at(-1).date)); for (const r of fresh) this.events?.emit('mail', { ...r, account: id, accountEmail: a.email });
    if (!first) for (const r of seen) { const was = known.get(r.id); if (was) for (const label of r.own.filter(l => !(was.own || []).includes(l))) this.events?.emit('mail-label', { ...r, account: id, accountEmail: a.email, label }); } return { fresh, first, total: rows.length };
  }
  async checkGoogle(id, signal) {
    const a = this.google.account(id), old = this.saved(id), fresh = [], labelled = []; let history = old.history, first = !history;
    if (!first) try {
      const added = new Set(), marks = new Map(), gone = new Set(); let page = ''; for (let n = 0; n < 5; n++) { const h = await this.google.api(id, 'gmail', '/history', { query: { startHistoryId: old.history, historyTypes: ['messageAdded', 'messageDeleted', 'labelAdded', 'labelRemoved'], pageToken: page, maxResults: 100 }, signal }); for (const x of h.history || []) { for (const m of x.messagesAdded || []) added.add(m.message.id); for (const m of x.labelsAdded || []) marks.set(m.message.id, [...(marks.get(m.message.id) || []), ...m.labelIds]); for (const m of x.labelsRemoved || []) if (!marks.has(m.message.id)) marks.set(m.message.id, []); for (const m of x.messagesDeleted || []) gone.add(m.message.id); } history = h.historyId || history; page = h.nextPageToken; if (!page) break; }
      const known = new Set(old.rows.map(r => r.id)); fresh.push(...(await this.many(id, [...added].filter(x => !known.has(x)).slice(0, 100), signal)).map(m => this.row(m)));
      for (const m of await this.many(id, [...marks.keys()].filter(mid => !added.has(mid) && !gone.has(mid)).slice(0, 200), signal)) labelled.push([this.row(m), marks.get(m.id)]); old.rows = old.rows.filter(r => !gone.has(r.id));
    } catch (e) { if (e.code !== '404') throw e; first = true; } // Google forgets changes after about a week
    if (first) { history = String((await this.google.api(id, 'gmail', '/profile', { signal })).historyId); const l = await this.google.api(id, 'gmail', '/messages', { query: { q: 'newer_than:21d -in:spam -in:trash -in:drafts', maxResults: 60 }, signal }), known = new Set(old.rows.map(r => r.id)); fresh.push(...(await this.many(id, (l.messages || []).map(m => m.id).filter(x => !known.has(x)), signal)).map(m => this.row(m))); }
    const keep = r => !private_(r) && !r.labels.some(l => ['SPAM', 'TRASH', 'DRAFT'].includes(l)), good = fresh.filter(keep), rows = new Map(old.rows.map(r => [r.id, r])); for (const r of good) rows.set(r.id, r); for (const [r] of labelled) { if (keep(r)) rows.set(r.id, r); else rows.delete(r.id); }
    this.store.set('mail-' + id, { history, checked: nowIso(), rows: [...rows.values()].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 400) }); this.google.patch(id, { checked: nowIso(), error: '' }); this.emit();
    const incoming = first ? [] : good.filter(r => !r.labels.includes('SENT')); for (const r of incoming) this.events?.emit('mail', { ...r, account: id, accountEmail: a.email }); const names = labelled.length ? await this.labels(id).catch(() => []) : []; for (const [r, ls] of labelled) for (const l of ls) this.events?.emit('mail-label', { ...r, account: id, accountEmail: a.email, label: names.find(x => x.id === l)?.name || l });
    return { fresh: incoming, first, total: rows.size };
  }
  async labels(id) { return ((await this.google.api(id, 'gmail', '/labels')).labels || []).map(l => ({ id: l.id, name: l.name })); }
  // folder: inbox, starred, sent, all, or spam and trash of AgentMail. Without one it is everything that came in.
  list({ account, folder = '', kind, query = '', limit = 100 } = {}) { const q = query.toLowerCase(), fits = r => ['spam', 'trash'].includes(folder) ? r.labels.includes(folder.toUpperCase()) : r.labels.some(l => GONE.includes(l)) ? false : folder === 'all' ? true : folder === 'sent' ? r.labels.includes('SENT') : !(r.labels.includes('SENT') && !r.labels.includes('INBOX')) && (folder === 'starred' ? r.labels.includes('STARRED') : folder === 'inbox' ? r.labels.includes('INBOX') : !r.labels.includes('SENT')); return this.boxes().filter(a => !account || a.id === account).flatMap(a => this.saved(a.id).rows.map(r => ({ ...r, account: a.id, accountEmail: a.email }))).filter(r => fits(r) && (!kind || r.kind === kind || (kind === 'important' && r.important)) && (!q || `${r.from} ${r.subject} ${r.snippet}`.toLowerCase().includes(q))).sort((x, y) => y.date.localeCompare(x.date)).slice(0, limit); }
  unread() { return Object.fromEntries(this.boxes().map(a => [a.id, this.saved(a.id).rows.filter(r => r.labels.includes('UNREAD') && r.labels.includes('INBOX')).length])); }
  // Without internet, what was read before is still here to look through.
  async search(query, account, signal) { if (this.away?.()) { const words = query.replace(/\b(from|to|subject|newer_than|older_than|after|before|in|is|label|category):("[^"]*"|\S+)/gi, (_, k, v) => /^(from|to|subject)$/i.test(k) ? v.replace(/"/g, '') : '').trim(); const parts = words.toLowerCase().split(/\s+/).filter(Boolean), box = account && this.find('mail.read', account); return this.list({ folder: 'all', limit: 2000, ...(box ? { account: box.id } : {}) }).filter(r => { const t = `${r.from} ${r.to} ${r.subject} ${r.snippet}`.toLowerCase(); return parts.every(p => t.includes(p)); }).slice(0, 15); } return (await this.searchAll(query, account, signal)).filter(r => !private_(r)); }
  async searchAll(query, account, signal) { const boxes = account ? [this.find('mail.read', account)].filter(Boolean) : this.boxes().filter(a => !a.paused && a.status === 'ok'); if (!boxes.length) throw new Error('No mailbox is connected. The owner can connect one in Systems, Accounts.'); const out = []; for (const a of boxes) { if (a.kind === 'agentmail') { out.push(...(await this.agent.search(a.id, query, signal)).map(m => ({ ...this.finish(m), account: a.id, accountEmail: a.email }))); continue; } const l = await this.google.api(a.id, 'gmail', '/messages', { query: { q: query, maxResults: 15 }, signal }); out.push(...(await this.many(a.id, (l.messages || []).map(m => m.id), signal)).map(m => ({ ...this.row(m), account: a.id, accountEmail: a.email }))); } return out; }
  // design: also hand over the designed version of each message, for the letters of the window.
  async open(account, threadId, signal, design = false) { const t = await this.openAll(account, threadId, signal, design); if (t.messages.some(private_)) throw new Error('This is email with Gid Bot. It can hold your password, so Golem does not open it. Look in the mailbox itself.'); return t; }
  async openAll(account, threadId, signal, design) {
    const reveal = design?.reveal || ''; // the one sign-in email whose owner pressed Show it
    this.guard(account);
    if (this.agent?.has(account)) return { threadId, account, messages: (await this.agent.thread(account, threadId, signal)).map(m => { const r = this.finish(this.agent.plain(m)), secret = r.kind === 'security' && r.id !== reveal, html = m.html ? readable(m.html) : ''; return this.linked({ ...r, replyTo: [].concat(m.reply_to || []).join(', '), messageId: r.mid, text: secret ? 'This looks like a sign-in or security email, so Golem does not use it. Only its owner can look at it, with Show it.' : clip(String(m.text || '').trim() || html || r.snippet, 40000), files: secret ? [] : this.agent.files(m), secret }, secret ? '' : m.html, design); }) };
    const t = await this.google.api(account, 'gmail', '/threads/' + encodeURIComponent(threadId), { query: { format: 'full' }, signal });
    return { threadId, account, messages: (t.messages || []).map(m => { const r = this.row(m), secret = r.kind === 'security' && r.id !== reveal; return this.linked({ ...r, replyTo: header(m, 'reply-to'), messageId: header(m, 'message-id'), text: secret ? 'This looks like a sign-in or security email, so Golem does not use it. Only its owner can look at it, with Show it.' : clip(body(m.payload) || r.snippet, 40000), files: secret ? [] : files(m.payload), secret, leaves: !!header(m, 'list-unsubscribe') }, secret ? '' : htmlOf(m.payload), design); }) };
  }
  linked(m, html, design) { return { ...m, pieces: linkify(m.text), links: linksIn(html, m.text), ...(design && html ? { html } : {}) }; }
  link(account, threadId) { if (this.agent?.has(account)) return CONSOLE; return `https://mail.google.com/mail/?authuser=${encodeURIComponent(this.google.account(account).email)}#all/${encodeURIComponent(threadId)}`; }
  // The finished message of a Gmail account: the text, what is quoted below it, and the files.
  async raw(input, cap) {
    const a = this.google.find(cap, input.account); if (!a) throw new Error(cap === 'mail.draft' ? 'No connected mailbox allows drafts. Tick "Save drafts" when connecting it.' : 'That mailbox does not allow this.'); let replyId, refs, { text, html = '', files: add = [] } = input;
    if (input.threadId) { const t = await this.google.api(a.id, 'gmail', '/threads/' + encodeURIComponent(input.threadId), { query: { format: 'metadata', metadataHeaders: ['Message-ID', 'References'] } }), sent = (t.messages || []).filter(m => !(m.labelIds || []).includes('DRAFT')), last = sent.find(m => m.id === input.quote?.message) || sent.at(-1); if (last) { replyId = header(last, 'message-id'); refs = header(last, 'references'); } }
    if (input.quote) { const q = await this.below(a.id, input.quote); text = text + '\n\n' + q.text; if (html || q.designed) html = `<div dir="ltr">${html || asHtml(input.text)}</div><br>${q.html}`; add = [...add, ...q.files]; }
    const bytes = build({ from: a.email, to: input.to, cc: input.cc, bcc: input.bcc, subject: input.subject, text, html, replyId, refs, files: add }); if (bytes.length > 35e6) throw new Error('This email is too big. Gmail takes 25 MB of files.'); return { a, bytes, threadId: input.threadId || '' };
  }
  // What stands below an answer or a forward, brought fresh from the mailbox. A forward takes the files along.
  async below(account, { threadId, message, kind }) {
    const t = await this.open(account, threadId, undefined, true), m = t.messages.find(x => x.id === message); if (!m || m.secret) throw new Error('Golem cannot quote that email.'); const got = m.html ? clean(m.html, { cid: new Map(m.files.filter(f => f.cid).map(f => [f.cid, f.id])), at: 'cid', keep: true }) : null, files = [], take = f => kind === 'forward' || (f.cid && got?.html.includes('cid:' + f.cid));
    for (const f of m.files.filter(x => x.id && take(x))) { const d = await this.file({ account, message, file: f.id }); files.push({ name: d.name || f.name, type: d.type, data: d.data, ...(f.cid && got?.html.includes('cid:' + f.cid) ? { cid: f.cid } : {}) }); } return { ...quote(m, kind, got?.html), files, designed: !!got };
  }
  static lost(e) { return e.code === '404' ? new Error('That draft is gone from Gmail, so it may already be sent. Look in Sent first.') : e; }
  // Small ones go as JSON, big ones the way Google wants files.
  hand(a, path, { bytes, threadId }, { draft = false, id = '', method = 'POST' } = {}) {
    const inner = { ...(threadId ? { threadId } : {}) }, meta = draft ? { ...(id ? { id } : {}), message: inner } : inner; if (bytes.length < 3e6) return this.google.api(a.id, 'gmail', path, { method, body: draft ? { ...meta, message: { ...inner, raw: bytes.toString('base64url') } } : { ...inner, raw: bytes.toString('base64url') } });
    const edge = 'golem-up-' + Date.now(); return this.google.api(a.id, 'gmailUp', path, { method, query: { uploadType: 'multipart' }, headers: { 'Content-Type': `multipart/related; boundary="${edge}"` }, data: Buffer.concat([Buffer.from(`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${edge}\r\nContent-Type: message/rfc822\r\n\r\n`), bytes, Buffer.from(`\r\n--${edge}--`)]) });
  }
  async draft(input) { const box = this.find('mail.draft', input.account); if (box?.kind === 'agentmail') return { ...await this.agent.saveDraft(box.id, input), account: box.email, where: 'AgentMail' }; const w = await this.raw(input, 'mail.draft'), a = w.a, old = input.remote?.draftId || '', r = await this.hand(a, '/drafts' + (old ? '/' + encodeURIComponent(old) : ''), w, { draft: true, method: old ? 'PUT' : 'POST' }).catch(e => { throw old ? Mail.lost(e) : e; }); if (!r.id) throw new Error('Gmail did not confirm the draft.'); return { draftId: r.id, account: a.email, where: 'Gmail' }; }
  // A file somebody sent. It only goes where the owner saves it.
  async file({ account, message, file }) {
    this.guard(account);
    if (this.agent?.has(account)) { const r = this.saved(account).rows.find(x => x.id === message), mid = r?.mid || this.agent.mids.get(message); if (!mid) throw new Error('Open the email again first.'); return this.agent.file(account, mid, file); }
    const m = await this.fetch(account, message, 'full'); let part = null; const walk = p => { if (p?.body?.attachmentId && 'p' + p.partId === file) part = p; p?.parts?.forEach(walk); }; walk(m.payload); if (!part) throw new Error('That file is gone.');
    const d = await this.google.api(account, 'gmail', `/messages/${encodeURIComponent(message)}/attachments/${encodeURIComponent(part.body.attachmentId)}`); return { name: part.filename, type: part.mimeType || '', data: Buffer.from(String(d.data || ''), 'base64url') };
  }
  // Says it was sent only after Gmail itself shows the message under Sent.
  async send(input) {
    const box = this.find('mail.draft', input.account); if (box?.kind !== 'agentmail') { if (input.sendAt) throw new Error('Only AgentMail inboxes can send later.'); if (input.forwardOf) throw new Error('Only AgentMail inboxes can forward the original.'); return this.sendGmail(input); }
    for (const a of [...input.to, ...(input.cc || []), ...(input.bcc || [])]) if (!ADDRESS.test(a)) throw new Error(`"${clip(a, 80)}" is not an email address.`); if (!input.to.length) throw new Error('Add who it goes to.');
    const r = await this.agent.send(box.id, input); setTimeout(() => this.check(box.id).catch(() => {}), 1500).unref?.(); return { ...r, account: box.email, note: r.scheduled ? `Goes out from ${box.email} at the time you chose.` : r.sent ? `Sent from ${box.email}` : 'AgentMail accepted it, but Golem could not confirm it is in Sent' };
  }
  async sendGmail(input) { const w = await this.raw(input, 'mail.draft'), a = w.a, old = input.remote?.draftId || '', r = await this.hand(a, old ? '/drafts/send' : '/messages/send', w, { draft: !!old, id: old }).catch(e => { throw old ? Mail.lost(e) : e; }); if (!r.id) throw new Error('Gmail did not confirm that it was sent. Check your Sent folder before trying again.'); let sure = (r.labelIds || []).includes('SENT'); if (!sure) try { sure = ((await this.fetch(a.id, r.id, 'minimal')).labelIds || []).includes('SENT'); } catch { /* reported below */ } return { id: r.id, threadId: r.threadId, account: a.email, sent: sure, note: sure ? `Sent from ${a.email}` : 'Gmail accepted it, but Golem could not confirm it is in Sent' }; }
  async label({ account, id, add = [], remove = [] }) {
    const box = this.find('mail.label', account); if (!box) throw new Error('That mailbox does not allow label changes.'); if (box.kind !== 'agentmail') return this.labelGmail({ account: box.id, id, add, remove });
    const turn = { STARRED: 'starred', UNREAD: 'unread', TRASH: 'trash', SPAM: 'spam' }, plus = [], minus = []; for (const l of add) l.toUpperCase() === 'INBOX' ? minus.push('archived') : plus.push(turn[l.toUpperCase()] || l); for (const l of remove) l.toUpperCase() === 'INBOX' ? plus.push('archived') : minus.push(turn[l.toUpperCase()] || l);
    if ([...plus, ...minus].some(l => ['trash', 'spam'].includes(l.toLowerCase()))) throw new Error('Golem does not delete email.'); await this.markAgent(box.id, id, plus, minus); return { note: 'Labels changed' };
  }
  async markAgent(account, id, add, remove) { this.guard(account); const mid = this.saved(account).rows.find(x => x.id === id)?.mid || this.agent.mids.get(id); if (!mid) throw new Error('Golem does not have that message any more. Press Refresh.'); const now = await this.agent.label(account, mid, add, remove), v = this.saved(account), r = v.rows.find(x => x.id === id); if (r && now) { const p = this.agent.plain({ message_id: mid, labels: now }); Object.assign(r, { labels: p.labels, own: p.own }); this.store.set('mail-' + account, v); } else if (!r || !now) await this.check(account).catch(() => {}); this.emit(); }
  async labelGmail({ account, id, add = [], remove = [] }) { const a = this.google.find('mail.label', account); if (!a) throw new Error('That mailbox does not allow label changes.'); const all = await this.labels(a.id), pick = n => { const l = all.find(x => x.name.toLowerCase() === n.toLowerCase()); if (!l) throw new Error(`There is no label called "${n}".`); if (['TRASH', 'SPAM'].includes(l.id)) throw new Error('Golem does not delete email.'); return l.id; }; await this.google.api(a.id, 'gmail', `/messages/${encodeURIComponent(id)}/modify`, { method: 'POST', body: { addLabelIds: add.map(pick), removeLabelIds: remove.map(pick) } }); return { note: 'Labels changed' }; }
  // The owner pressed Archive, Star or Mark as read. The saved copy follows once Google agreed.
  async mark({ account, id, do: what }) { if (this.agent?.has(account)) return this.markAgent(account, id, ...AGENT_MARKS[what]); if (!MARKS[what]) throw new Error('Golem does not delete email in Gmail.'); const [add, remove] = MARKS[what]; await this.label({ account: this.google.account(account).email, id, add, remove }); const v = this.saved(account), r = v.rows.find(x => x.id === id); if (r) { r.labels = [...r.labels.filter(l => !remove.includes(l) && !add.includes(l)), ...add]; this.store.set('mail-' + account, v); } this.emit(); }
  // Waiting for the owner: the last message is from someone else, asks for something and is a few days old.
  waiting(days = 2) { const threads = new Map(); for (const a of this.boxes()) for (const r of this.saved(a.id).rows.filter(x => !x.labels.some(l => GONE.includes(l)))) { const t = threads.get(a.id + r.threadId); if (!t || t.date < r.date) threads.set(a.id + r.threadId, { ...r, account: a.id, accountEmail: a.email }); } const t = +this.now(); return [...threads.values()].filter(r => !r.labels.includes('SENT') && r.request && !/no-?reply|notifications?@/i.test(r.from) && t - Date.parse(r.date) > days * 864e5 && t - Date.parse(r.date) < 21 * 864e5); }
}
module.exports = { header, files, htmlOf, readable, Mail, MARKS, compose, sort, addressOf, nameOf, body, ADDRESS };
