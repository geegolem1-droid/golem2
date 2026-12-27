'use strict';
// What the Email page can do in the owner's real mailbox: every folder and label as it is there now, whole conversations, and each
// change with a way back. Only the owner's own presses get here. An agent has the few steps in install.cjs, and each of those asks.
const crypto = require('node:crypto'), { newId, clip } = require('../core/util.cjs'), { link, hostOf } = require('./event-text.cjs'), { addressOf, nameOf, header } = require('./mail.cjs');
const PAGE = 30, AT_ONCE = 8, NOT_THERE = new Set(['404', '400']), CATEGORY = { primary: 'CATEGORY_PERSONAL', social: 'CATEGORY_SOCIAL', promotions: 'CATEGORY_PROMOTIONS', updates: 'CATEGORY_UPDATES', forums: 'CATEGORY_FORUMS' };
const PLACE = { inbox: 'INBOX', starred: 'STARRED', important: 'IMPORTANT', sent: 'SENT', spam: 'SPAM', trash: 'TRASH', ...CATEGORY }, SYSTEM = /^(INBOX|STARRED|IMPORTANT|SENT|SPAM|TRASH|UNREAD|DRAFT|CHAT|CATEGORY_\w+)$/;
// What each press adds and takes away. Trash has a way of its own at Google.
const DO = { archive: [[], ['INBOX']], inbox: [['INBOX'], []], spam: [['SPAM'], ['INBOX']], notspam: [['INBOX'], ['SPAM']], read: [[], ['UNREAD']], unread: [['UNREAD'], []], star: [['STARRED'], []], unstar: [[], ['STARRED']], important: [['IMPORTANT'], []], unimportant: [[], ['IMPORTANT']] };
const SAID = { archive: 'Archived', inbox: 'Moved to the inbox', trash: 'Moved to Trash', restore: 'Taken out of Trash', spam: 'Reported as spam', notspam: 'Not spam. Back in the inbox', read: 'Marked as read', unread: 'Marked as unread', star: 'Starred', unstar: 'Star removed', important: 'Marked as important', unimportant: 'Marked as not important' };
const AGENT = { archive: 'archive', inbox: 'move to inbox', trash: 'trash', restore: 'restore', read: 'read', unread: 'unread', star: 'star', unstar: 'unstar' };
// Runs a few at a time and keeps the order.
async function pool(list, fn, n = AT_ONCE) { const out = Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } })); return out; }
class MailDesk {
  constructor({ mail, google, agent, store, audit, notices, now = () => new Date() }) { Object.assign(this, { mail, google, agent, store, audit, notices, now }); this.known = new Map(); this.feeds = new Map(); this.backs = new Map(); this.lists = new Map(); }
  isAgent(id) { return !!this.agent?.has(id); }
  may(id, cap = 'mail.label') { this.mail.guard(id); const a = this.mail.account(id); if (a.caps && !a.caps.includes(cap)) throw Object.assign(new Error(cap === 'mail.rules' ? 'Golem may not change the settings of this mailbox yet.' : 'Golem may only read this mailbox. Allow "Labels and read marks" for it in Systems, Accounts.'), { code: 'allow' }); return a; }
  api(id, path, o) { return this.google.api(id, 'gmail', path, o); }

  // ---- lists ----
  // One line for a whole conversation, made from its messages.
  conversation(account, rows, names = new Map()) {
    const live = rows.filter(r => !r.labels.includes('DRAFT')), all = live.length ? live : rows, last = all.at(-1), me = account.email.toLowerCase(), labels = [...new Set(rows.flatMap(r => r.labels))], came = [...all].reverse().find(r => !r.labels.includes('SENT')) || last, who = [];
    for (const r of all) { const a = addressOf(r.from), x = who.find(w => w.a === a); if (x) x.unread ||= r.labels.includes('UNREAD'); else who.push({ a, name: a === me ? 'me' : nameOf(r.from), unread: r.labels.includes('UNREAD') }); }
    return { ...last, kind: came.kind, request: came.request, important: labels.includes('IMPORTANT') || came.important, subject: all[0].subject, labels, ids: rows.map(r => r.id), count: all.length, who: who.map(({ name, unread }) => ({ name, unread })), draft: rows.some(r => r.labels.includes('DRAFT')), own: this.isAgent(account.id) ? [...new Set(rows.flatMap(r => r.own || []))] : labels.filter(l => !SYSTEM.test(l)).map(l => names.get(l)?.name).filter(Boolean), account: account.id, accountEmail: account.email };
  }
  // Conversations that did not change since last time are not fetched again. Google says so with a number.
  async conversations(account, list, signal) {
    const names = new Map((await this.labels(account.id, { counts: false }).catch(() => [])).map(l => [l.id, l]));
    return (await pool(list, async t => {
      const key = account.id + ' ' + t.id, had = this.known.get(key); if (had && t.historyId && had.history === t.historyId) return this.conversation(account, had.rows, names);
      let got; try { got = await this.api(account.id, '/threads/' + encodeURIComponent(t.id), { query: { format: 'metadata', metadataHeaders: ['From', 'To', 'Cc', 'Subject', 'Date', 'List-Unsubscribe', 'Message-ID'] }, signal }); } catch (e) { if (NOT_THERE.has(e.code)) return null; throw e; }
      const rows = (got.messages || []).map(m => this.mail.row(m)); if (!rows.length || rows.some(r => this.mail.isPrivate(r))) return null; if (this.known.size > 1500) this.known.clear(); this.known.set(key, { history: got.historyId || t.historyId, rows }); return this.conversation(account, rows, names);
    })).filter(Boolean);
  }
  grouped(account, rows, names) { const by = new Map(); for (const r of rows) by.set(r.threadId, [...(by.get(r.threadId) || []), r]); return [...by.values()].map(l => this.conversation(account, l.sort((a, b) => a.date.localeCompare(b.date)), names)).sort((a, b) => b.date.localeCompare(a.date)); }
  // One mailbox as a source: it brings its conversations page by page, newest first.
  source(account, { folder, label, query }) {
    const s = { account, buf: [], done: false, token: '' };
    if (this.isAgent(account.id)) s.pull = async signal => {
      s.done = true; let rows; if (query) rows = (await this.agent.search(account.id, query, signal)).map(r => this.mail.finish(r)); else { rows = this.mail.list({ account: account.id, folder: ['spam', 'trash', 'starred', 'sent', 'inbox'].includes(folder) ? folder : 'all', limit: 400 }); if (folder === 'important') rows = rows.filter(r => r.important); else if (CATEGORY[folder]) rows = []; else if (label) rows = rows.filter(r => (r.own || []).includes(label)); }
      const ids = new Set(rows.map(r => r.threadId)), whole = this.mail.saved(account.id).rows.filter(r => ids.has(r.threadId) && (['spam', 'trash'].includes(folder) || !r.labels.some(l => ['SPAM', 'TRASH'].includes(l)))); s.buf.push(...this.grouped(account, query ? rows.filter(r => !this.mail.isPrivate(r)) : whole.length ? whole : rows));
    };
    else s.pull = async signal => { const l = await this.api(account.id, '/threads', { query: { labelIds: label || PLACE[folder] || '', q: query || '', includeSpamTrash: ['spam', 'trash'].includes(folder) ? true : '', maxResults: PAGE, pageToken: s.token }, signal }); s.token = l.nextPageToken || ''; s.done = !s.token; s.buf.push(...await this.conversations(account, l.threads || [], signal)); s.buf.sort((a, b) => b.date.localeCompare(a.date)); };
    return s;
  }
  // The same folder from the copy on this PC, which is there at once and also without internet.
  quick({ account, folder = 'inbox', label = '' }) { const out = []; for (const a of account ? [this.mail.account(account)] : this.mail.boxes()) { const all = this.mail.saved(a.id).rows, names = this.isAgent(a.id) ? new Map() : new Map((this.lists.get(a.id + ' names')?.list || []).map(l => [l.id, l])), rows = label ? all.filter(r => this.isAgent(a.id) ? (r.own || []).includes(label) : r.labels.includes(label)) : CATEGORY[folder] ? all.filter(r => r.labels.includes(CATEGORY[folder])) : folder === 'important' ? all.filter(r => r.labels.includes('IMPORTANT')) : ['inbox', 'starred', 'sent', 'all', 'spam', 'trash'].includes(folder) ? this.mail.list({ account: a.id, folder, limit: 200 }) : [], ids = new Set(rows.map(r => r.threadId)), held = ['spam', 'trash'].includes(folder); out.push(...this.grouped(a, all.filter(r => ids.has(r.threadId) && (held || !r.labels.some(l => ['SPAM', 'TRASH'].includes(l)))), names)); } return out.sort((x, y) => y.date.localeCompare(x.date)).slice(0, 200); }
  // A search in that copy, for when the mailbox does not answer.
  copied(a, query) { const ids = new Set(this.mail.list({ account: a.id, folder: 'all', query, limit: 200 }).map(r => r.threadId)); return this.grouped(a, this.mail.saved(a.id).rows.filter(r => ids.has(r.threadId) && !r.labels.some(l => ['SPAM', 'TRASH'].includes(l))), new Map((this.lists.get(a.id + ' names')?.list || []).map(l => [l.id, l]))); }
  // A folder, a label or a search, over one mailbox or all of them. feed: goes on where that list ended.
  async feed({ account, folder = 'inbox', label = '', query = '', feed = '', signal } = {}) {
    let f = feed ? this.feeds.get(feed) : null; if (feed && !f) throw new Error('That list is from a while ago. Open it again.');
    if (folder === 'snoozed') return { feed: '', more: false, bad: [], rows: await this.snoozedRows(account) };
    if (!f) { const boxes = account ? [this.mail.account(account)] : this.mail.boxes().filter(a => !a.paused && a.status !== 'reconnect'); if (account && !boxes[0].caps.includes('mail.read')) throw new Error('Golem may not read this mailbox.'); f = { id: newId('mf'), sources: boxes.map(a => this.source(a, { folder, label, query })), bad: [] }; this.feeds.set(f.id, f); while (this.feeds.size > 12) this.feeds.delete(this.feeds.keys().next().value); }
    const rows = []; while (rows.length < PAGE) {
      await Promise.all(f.sources.filter(s => !s.buf.length && !s.done).map(async s => { try { for (let n = 0; n < 4 && !s.buf.length && !s.done; n++) await s.pull(signal); } catch (e) { s.done = true; if (query && !feed) s.buf.push(...this.copied(s.account, query)); f.bad.push({ account: s.account.id, email: s.account.email, error: e.message, code: e.code || '' }); } }));
      const best = f.sources.filter(s => s.buf.length).sort((a, b) => b.buf[0].date.localeCompare(a.buf[0].date))[0]; if (!best) break; rows.push(best.buf.shift());
    }
    return { feed: f.id, rows, bad: f.bad, more: f.sources.some(s => s.buf.length || !s.done) };
  }

  // ---- changes, each with a way back ----
  note(items, what) { return `${what}${items.length > 1 ? `: ${items.length} conversations` : ''}.`; }
  // items: [{ account, threadId, ids? }]. With ids only those messages, else the whole conversation.
  async act({ items, do: what, label = '', from = '' }) {
    const back = [], by = new Map(); for (const i of items) by.set(i.account, [...(by.get(i.account) || []), i]); for (const id of by.keys()) this.may(id);
    for (const [id, list] of by) { if (this.isAgent(id)) await this.actAgent(id, list, { what, label, back }); else await this.actGmail(id, list, { what, label, from, back }); this.forget(id, list); }
    const token = crypto.randomUUID(); this.backs.set(token, back); while (this.backs.size > 40) this.backs.delete(this.backs.keys().next().value); this.audit.add({ actor: 'owner', action: 'Email: ' + (SAID[what] || what), detail: this.note(items, label || '') }); this.mail.emit();
    return { undo: back.length ? token : '', note: this.note(items, SAID[what] || { label: `Label "${label}" added`, unlabel: `Label "${label}" removed`, move: `Moved to "${label}"` }[what]) };
  }
  forget(id, list) { for (const i of list) this.known.delete(id + ' ' + i.threadId); for (const k of [...this.lists.keys()]) if (k.startsWith(id)) this.lists.delete(k); }
  async actGmail(id, list, { what, label, from, back }) {
    const names = label || from ? await this.labels(id, { counts: false }) : [], find = n => { const l = names.find(x => x.name.toLowerCase() === n.toLowerCase()); if (!l) throw new Error(`There is no label called "${n}" in this mailbox.`); return l.id; };
    const [add, remove] = what === 'label' ? [[find(label)], []] : what === 'unlabel' ? [[], [find(label)]] : what === 'move' ? [[find(label)], ['INBOX', 'SPAM', ...(from && from.toLowerCase() !== label.toLowerCase() ? [find(from)] : [])]] : DO[what] || [[], []];
    const now = (await pool(list, async i => { const t = await this.api(id, '/threads/' + encodeURIComponent(i.threadId), { query: { format: 'minimal' } }), all = (t.messages || []).filter(m => !(m.labelIds || []).includes('DRAFT')); let ms = i.ids ? all.filter(m => i.ids.includes(m.id)) : all; if (!i.ids && ['unread', 'star'].includes(what)) ms = ms.slice(-1); return { ...i, ms, whole: !i.ids }; })).filter(i => i.ms.length);
    if (what === 'trash' || what === 'restore') {
      const verb = what === 'trash' ? 'trash' : 'untrash', other = what === 'trash' ? 'untrash' : 'trash', hadInbox = now.flatMap(i => i.ms.filter(m => (m.labelIds || []).includes('INBOX')).map(m => m.id)), at = i => i.whole ? [`/threads/${encodeURIComponent(i.threadId)}/`] : i.ms.map(m => `/messages/${encodeURIComponent(m.id)}/`);
      await pool(now.flatMap(at), p => this.api(id, p + verb, { method: 'POST', body: {} }), 5); if (what === 'restore') await this.modify(id, now.flatMap(i => i.ms.map(m => m.id)), ['INBOX'], []);
      back.push({ id, list, paths: now.flatMap(at).map(p => p + other), inbox: what === 'trash' ? hadInbox : [] }); for (const i of now) this.keep(id, i.ms, what === 'trash' ? ['TRASH'] : ['INBOX'], what === 'trash' ? ['INBOX'] : ['TRASH']); return;
    }
    const ms = now.flatMap(i => i.ms); await this.modify(id, ms.map(m => m.id), add, remove);
    // The way back gives each message exactly what it had, not what most of them had.
    const undo = new Map(); for (const m of ms) { const had = new Set(m.labelIds || []), plus = remove.filter(l => had.has(l)), minus = add.filter(l => !had.has(l)); if (plus.length || minus.length) { const k = JSON.stringify([plus, minus]); undo.set(k, [...(undo.get(k) || []), m.id]); } }
    if (undo.size) back.push({ id, list, sets: [...undo].map(([k, ids]) => ({ ids, add: JSON.parse(k)[0], remove: JSON.parse(k)[1] })) }); this.keep(id, ms, add, remove);
  }
  async modify(id, ids, add, remove) { for (let i = 0; i < ids.length; i += 900) await this.api(id, '/messages/batchModify', { method: 'POST', body: { ids: ids.slice(i, i + 900), addLabelIds: add, removeLabelIds: remove } }); }
  // The copy on this PC follows at once, so that the list and the counts are right before the next look at Google.
  keep(id, ms, add, remove) { const v = this.mail.saved(id), ids = new Set(ms.map(m => m.id)); let hit = false; for (const r of v.rows) if (ids.has(r.id)) { hit = true; r.labels = [...r.labels.filter(l => !remove.includes(l) && !add.includes(l)), ...add]; } if (hit) { v.rows = v.rows.filter(r => !r.labels.some(l => ['TRASH', 'SPAM'].includes(l))); this.store.set('mail-' + id, v); } }
  async actAgent(id, list, { what, label, back }) {
    const mark = AGENT[what]; if (!mark && !['label', 'unlabel'].includes(what)) throw new Error('AgentMail does not offer that. It sets spam by itself.');
    for (const i of list) { const rows = this.mail.saved(id).rows.filter(r => r.threadId === i.threadId && (!i.ids || i.ids.includes(r.id))), use = !i.ids && ['unread', 'star'].includes(what) ? rows.slice(0, 1) : rows; for (const r of use) { const had = r.labels; if (mark) await this.mail.mark({ account: id, id: r.id, do: mark }); else await this.mail.markAgent(id, r.id, what === 'label' ? [label] : [], what === 'label' ? [] : [label]); back.push({ id, list, agent: r.id, do: mark ? { archive: had.includes('INBOX') && 'inbox', inbox: !had.includes('INBOX') && 'archive', trash: 'restore', restore: 'trash', read: had.includes('UNREAD') && 'unread', unread: !had.includes('UNREAD') && 'read', star: !had.includes('STARRED') && 'unstar', unstar: had.includes('STARRED') && 'star' }[what] : what === 'label' ? 'unlabel' : 'label', label }); } }
  }
  async undo(token) {
    const back = this.backs.get(token); if (!back) throw new Error('That cannot be taken back any more.'); this.backs.delete(token);
    for (const b of back) {
      if (b.wake) { this.store.update('mail-snoozed', [], l => { const n = l.filter(x => !b.wake.includes(x.id)); l.splice(0, l.length, ...n); }); continue; }
      if (b.agent) { if (b.do === 'label' || b.do === 'unlabel') await this.mail.markAgent(b.id, b.agent, b.do === 'label' ? [b.label] : [], b.do === 'label' ? [] : [b.label]); else if (b.do) await this.mail.mark({ account: b.id, id: b.agent, do: AGENT[b.do] }); continue; }
      if (b.paths) { await pool(b.paths, p => this.api(b.id, p, { method: 'POST', body: {} }), 5); if (b.inbox.length) await this.modify(b.id, b.inbox, ['INBOX'], []); } for (const x of b.sets || []) { await this.modify(b.id, x.ids, x.add, x.remove); this.keep(b.id, x.ids.map(id => ({ id })), x.add, x.remove); } this.forget(b.id, b.list); if (b.paths) await this.mail.check(b.id).catch(() => {});
    }
    this.mail.emit(); return { note: 'Taken back.' };
  }

  // ---- labels ----
  async labels(id, { counts = true } = {}) {
    if (this.isAgent(id)) return [...new Set(this.mail.saved(id).rows.flatMap(r => r.own || []))].sort().map(n => ({ id: n, name: n, own: true, unread: 0 })); const key = id + (counts ? ' counts' : ' names'), had = this.lists.get(key); if (had && Date.now() - had.at < 60e3) return had.list;
    const all = ((await this.api(id, '/labels')).labels || []).map(l => ({ id: l.id, name: l.name, own: l.type ? l.type === 'user' : !SYSTEM.test(l.id), color: /^#[0-9a-f]{6}$/i.test(l.color?.backgroundColor || '') ? l.color.backgroundColor : '', hidden: l.labelListVisibility === 'labelHide', unread: 0 }));
    if (counts) await pool(all.filter(l => l.own ? !l.hidden : ['INBOX', 'SPAM', 'DRAFT', ...Object.values(CATEGORY)].includes(l.id)).slice(0, 60), async l => { const x = await this.api(id, '/labels/' + encodeURIComponent(l.id)).catch(() => null); if (x) { l.unread = x.threadsUnread || 0; l.total = x.threadsTotal || 0; l.color ||= /^#[0-9a-f]{6}$/i.test(x.color?.backgroundColor || '') ? x.color.backgroundColor : ''; } });
    this.lists.set(key, { at: Date.now(), list: all }); return all;
  }
  async labelSave(id, { label = '', name, color = '' }) {
    this.may(id); if (this.isAgent(id)) throw new Error('In AgentMail a label is made by putting it on an email.'); const body = { name, ...(color ? { color: { backgroundColor: color, textColor: color === '#ffffff' ? '#000000' : ink(color) } } : {}), ...(label ? {} : { labelListVisibility: 'labelShow', messageListVisibility: 'show' }) };
    let r; try { r = await this.api(id, '/labels' + (label ? '/' + encodeURIComponent(label) : ''), { method: label ? 'PATCH' : 'POST', body }); } catch (e) { throw ['409', '400'].includes(e.code) ? new Error('Gmail does not take that name. It may be there already.') : e; } this.lists.clear(); this.audit.add({ actor: 'owner', action: label ? 'Email label changed' : 'Email label made', target: name }); this.mail.emit(); return { id: r.id, name: r.name };
  }
  // Removes the label itself. The emails under it stay.
  async labelRemove(id, label) { this.may(id); if (SYSTEM.test(label)) throw new Error('Gmail needs that one.'); await this.api(id, '/labels/' + encodeURIComponent(label), { method: 'DELETE' }); this.lists.clear(); this.known.clear(); this.audit.add({ actor: 'owner', action: 'Email label removed', target: label }); this.mail.emit(); }

  // ---- snooze ----
  // Google does not let other apps snooze. So Golem archives the conversation and brings it back itself, when it is open at that time or at its next start.
  snoozed() { return this.store.get('mail-snoozed', []); }
  async snooze({ items, until }) {
    if (!(Date.parse(until) > +this.now())) throw new Error('Pick a time that is still to come.'); const r = await this.act({ items, do: 'archive' }), rows = items.map(i => ({ id: newId('sz'), account: i.account, threadId: i.threadId, until: new Date(until).toISOString(), subject: clip(i.subject || '', 200) }));
    this.store.update('mail-snoozed', [], l => { const n = l.filter(x => !items.some(i => i.threadId === x.threadId && i.account === x.account)); l.splice(0, l.length, ...n, ...rows); l.splice(0, Math.max(0, l.length - 300)); }); if (r.undo) this.backs.get(r.undo).push({ wake: rows.map(x => x.id) }); this.mail.emit(); return { undo: r.undo, note: this.note(items, 'Snoozed') };
  }
  async wake() {
    const due = this.snoozed().filter(x => Date.parse(x.until) <= +this.now()); for (const x of due) {
      try { await this.act({ items: [x], do: 'inbox' }); await this.act({ items: [x], do: 'unread' }); } catch (e) { if (!NOT_THERE.has(e.code) && !/not connected/.test(e.message)) continue; } // without internet it stays for the next look
      this.store.update('mail-snoozed', [], l => { const i = l.findIndex(y => y.id === x.id); if (i >= 0) l.splice(i, 1); }); this.notices?.add({ kind: 'mail', source: 'Snoozed email', title: x.subject || 'A snoozed email is back', body: 'Back in your inbox', open: `email/open/${x.account}/${x.threadId}` });
    } if (due.length) this.mail.emit();
  }
  async snoozedRows(account) { const list = this.snoozed().filter(x => !account || x.account === account), out = []; for (const id of new Set(list.map(x => x.account))) { let a; try { a = this.mail.account(id); } catch { continue; } const mine = list.filter(x => x.account === id), rows = this.isAgent(id) ? this.grouped(a, this.mail.saved(id).rows.filter(r => mine.some(x => x.threadId === r.threadId))) : await this.conversations(a, mine.map(x => ({ id: x.threadId }))); out.push(...rows.map(r => ({ ...r, until: mine.find(x => x.threadId === r.threadId)?.until }))); } return out.sort((a, b) => String(a.until).localeCompare(String(b.until))); }

  // ---- who sent it ----
  async headers(id, mid) { const m = await this.api(id, '/messages/' + encodeURIComponent(mid), { query: { format: 'metadata' } }); return m; }
  // Who really sent it, as Google checked it on arrival. The name in an email can be anything.
  async sender({ account, message }) {
    if (this.isAgent(account)) { const r = this.mail.saved(account).rows.find(x => x.id === message); if (!r) throw new Error('Press Refresh first.'); return { ...this.about(account, r.from), checked: r.unsure ? 'no' : '' }; }
    const m = await this.headers(account, message), from = header(m, 'from'), all = (m.payload?.headers || []).filter(h => h.name.toLowerCase() === 'authentication-results').map(h => h.value).find(v => /^\s*mx\.google\.com/i.test(v)) || '', dom = addressOf(from).split('@')[1] || '', pass = k => new RegExp(`\\b${k}=pass\\b`, 'i').test(all), signed = [...all.matchAll(/dkim=pass[^;]*?header\.(?:i=@|d=)([\w.-]+)/gi)].map(x => x[1].toLowerCase()), mailed = pass('spf') ? /smtp\.mailfrom=(?:[^\s;@]*@)?([\w.-]+)/i.exec(all)?.[1]?.toLowerCase() || '' : '', same = d => d && (d === dom || dom.endsWith('.' + d) || d.endsWith('.' + dom));
    const before = await this.api(account, '/messages', { query: { q: `from:${addressOf(from)}`, maxResults: 10 } }).then(l => (l.messages || []).length, () => 0), un = this.leaving(m);
    return { ...this.about(account, from), replyTo: header(m, 'reply-to'), mailed, signed: signed.find(same) || signed[0] || '', checked: !all ? '' : pass('dmarc') || signed.some(same) ? 'yes' : /dmarc=fail/i.test(all) || !(mailed || signed.length) ? 'no' : 'part', before, leave: un ? un.way : '', list: header(m, 'list-id').replace(/[<>]/g, '').slice(0, 120) };
  }
  about(account, from) { const email = addressOf(from); return { name: nameOf(from), email, pictures: this.pictures(email), rules: this.isAgent(account) ? false : this.mail.account(account).caps.includes('mail.rules') }; }
  // Leaving a mailing list the way its sender offers it.
  leaving(m) { const v = header(m, 'list-unsubscribe'), web = link((/<(https:[^>]+)>/i.exec(v) || [])[1]), mail = (/<(mailto:[^>]+)>/i.exec(v) || [])[1]; if (web && /one-click/i.test(header(m, 'list-unsubscribe-post'))) return { way: 'press', url: web }; if (mail) { try { const u = new URL(mail), to = decodeURIComponent(u.pathname); if (/^[^\s@<>,;]+@[^\s@<>,;]+$/.test(to)) return { way: 'mail', to, subject: clip(u.searchParams.get('subject') || 'Unsubscribe', 300), text: clip(u.searchParams.get('body') || 'Please take me off this list.', 1000) }; } catch { /* not a usable address */ } } return web ? { way: 'page', url: web } : null; }
  async leave({ account, message, go = false }, fetcher) {
    const l = this.leaving(await this.headers(account, message)); if (!l) throw new Error('This email does not say how to leave its list.'); if (!go || l.way !== 'press') return { ...l, host: l.url ? hostOf(l.url) : '' };
    let r; try { r = await fetcher(l.url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click', signal: AbortSignal.timeout(20000) }); } catch { throw new Error(`${hostOf(l.url)} did not answer. Try again later.`); } r.body?.cancel().catch(() => {}); this.audit.add({ actor: 'owner', action: 'Left a mailing list', target: hostOf(l.url), outcome: r.ok || r.status < 400 ? 'done' : 'failed' }); if (r.status >= 400) throw new Error(`${hostOf(l.url)} did not take it (error ${r.status}). Open its page instead.`); return { way: 'done', host: hostOf(l.url) };
  }

  // People the owner wrote with, the most frequent first. For the address fields.
  // Also from what the page just showed, because right after an account is connected the copy on this PC is still empty.
  people() { const by = new Map(), boxes = this.mail.boxes(), rows = new Map([...boxes.flatMap(a => this.mail.saved(a.id).rows), ...[...this.known].filter(([k]) => boxes.some(a => k.startsWith(a.id + ' '))).flatMap(([, v]) => v.rows)].map(r => [r.id, r])); for (const r of rows.values()) { if (r.labels.includes('SPAM')) continue; const mine = r.labels.includes('SENT'); for (const x of (mine ? `${r.to},${r.cc}` : r.from).match(/(?:"[^"]*"|[^,"])+/g) || []) { const e = addressOf(x); if (!e.includes('@') || /no-?reply|notifications?@|mailer-daemon/i.test(e)) continue; const p = by.get(e) || { email: e, name: '', n: 0 }; p.n += mine ? 5 : 1; const n = nameOf(x); if (!p.name && n !== e) p.name = clip(n, 80); by.set(e, p); } } return [...by.values()].sort((a, b) => b.n - a.n).slice(0, 400).map(({ email, name }) => ({ email, name })); }

  // ---- pictures from the internet, and how the page works ----
  options() { return { always: false, from: [], keys: false, hold: 5, ...this.store.get('mail-options', {}) }; }
  pictures(email) { const p = this.options(); return p.always || p.from.includes(String(email).toLowerCase()); }
  setOptions({ always, from, on, keys, hold }) { const p = this.options(); if (always !== undefined) p.always = always; if (keys !== undefined) p.keys = keys; if (hold !== undefined) p.hold = hold; if (from) { const e = from.toLowerCase(); p.from = p.from.filter(x => x !== e); if (on) p.from.push(e); p.from = p.from.slice(-500); } this.store.set('mail-options', p); return p; }

  // ---- the message itself ----
  async raw(id, mid) { if (this.isAgent(id)) throw new Error('AgentMail keeps the original in its console.'); const row = this.mail.row(await this.headers(id, mid)); if (this.mail.isPrivate(row)) throw new Error('This is email with Gid Bot. Golem does not open it.'); return { row, data: Buffer.from(String((await this.mail.fetch(id, mid, 'raw')).raw || ''), 'base64url') }; }

  // ---- rules, blocking, the away reply and the signature: the settings of the mailbox ----
  async rules(id) {
    const names = new Map((await this.labels(id, { counts: false })).map(l => [l.id, l.name])), list = (await this.api(id, '/settings/filters')).filter || [];
    return list.map(f => { const c = f.criteria || {}, a = f.action || {}, add = a.addLabelIds || [], rem = a.removeLabelIds || []; return { id: f.id, when: [c.from && ['From', c.from], c.to && ['To', c.to], c.subject && ['Subject', c.subject], c.query && ['Has', c.query], c.negatedQuery && ['Has not', c.negatedQuery], c.hasAttachment && ['Has', 'a file'], c.size && ['Size', `${c.sizeComparison === 'smaller' ? 'under' : 'over'} ${Math.round(c.size / 1048576) || 1} MB`]].filter(Boolean), then: [add.includes('TRASH') && 'Move to Trash', rem.includes('INBOX') && 'Skip the inbox', rem.includes('UNREAD') && 'Mark as read', add.includes('STARRED') && 'Star it', add.includes('IMPORTANT') && 'Mark as important', rem.includes('IMPORTANT') && 'Never mark as important', rem.includes('SPAM') && 'Never send to spam', ...add.filter(l => !SYSTEM.test(l)).map(l => `Label "${names.get(l) || l}"`), ...add.filter(l => /^CATEGORY_/.test(l)).map(l => 'Put under ' + l.slice(9).toLowerCase()), a.forward && 'Forward to ' + a.forward].filter(Boolean), block: !!c.from && Object.keys(c).filter(k => k !== 'excludeChats').length === 1 && add.includes('TRASH') }; });
  }
  async ruleAdd(id, { from, to, subject, has, hasnt, file, skip, read, star, label, trash, safe, important, also }) {
    this.may(id, 'mail.rules'); const criteria = { ...(from ? { from } : {}), ...(to ? { to } : {}), ...(subject ? { subject } : {}), ...(has ? { query: has } : {}), ...(hasnt ? { negatedQuery: hasnt } : {}), ...(file ? { hasAttachment: true } : {}) }; if (!Object.keys(criteria).length) throw new Error('Say which emails the rule is for.');
    const lid = label ? (await this.labels(id, { counts: false })).find(l => l.name.toLowerCase() === label.toLowerCase())?.id : ''; if (label && !lid) throw new Error(`There is no label called "${label}".`); const add = [trash && 'TRASH', star && 'STARRED', important && 'IMPORTANT', lid].filter(Boolean), rem = [(skip || trash) && 'INBOX', read && 'UNREAD', safe && 'SPAM'].filter(Boolean); if (!add.length && !rem.length) throw new Error('Say what should happen with them.');
    const r = await this.api(id, '/settings/filters', { method: 'POST', body: { criteria, action: { addLabelIds: add, removeLabelIds: trash ? rem.filter(x => x !== 'INBOX') : rem } } }); if (!r.id) throw new Error('Gmail did not confirm the rule.'); this.audit.add({ actor: 'owner', action: 'Email rule made', target: Object.values(criteria).join(', ').slice(0, 200) }); let moved = 0;
    if (also) { const q = [from && `from:(${from})`, to && `to:(${to})`, subject && `subject:(${subject})`, has, hasnt && `-(${hasnt})`, file && 'has:attachment'].filter(Boolean).join(' '), found = []; let page = ''; do { const l = await this.api(id, '/messages', { query: { q, maxResults: 500, pageToken: page } }); found.push(...(l.messages || [])); page = l.nextPageToken || ''; } while (page && found.length < 5000); if (trash) await pool([...new Set(found.map(m => m.threadId))].slice(0, 1000), t => this.api(id, `/threads/${encodeURIComponent(t)}/trash`, { method: 'POST', body: {} }), 5); else if (found.length) await this.modify(id, found.map(m => m.id), add, rem); moved = found.length; this.known.clear(); this.lists.clear(); await this.mail.check(id).catch(() => {}); }
    this.mail.emit(); return { id: r.id, moved };
  }
  async ruleRemove(id, rule) { this.may(id, 'mail.rules'); await this.api(id, '/settings/filters/' + encodeURIComponent(rule), { method: 'DELETE' }); this.audit.add({ actor: 'owner', action: 'Email rule removed' }); }
  async away(id) { const v = await this.api(id, '/settings/vacation'); return { on: !!v.enableAutoReply, subject: v.responseSubject || '', text: v.responseBodyPlainText || String(v.responseBodyHtml || '').replace(/<br\s*\/?>|<\/(p|div)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim(), known: !!v.restrictToContacts, from: v.startTime ? new Date(+v.startTime).toISOString() : '', to: v.endTime ? new Date(+v.endTime).toISOString() : '' }; }
  async setAway(id, { on, subject = '', text = '', known = false, from = '', to = '' }) { this.may(id, 'mail.rules'); if (on && !text.trim() && !subject.trim()) throw new Error('Write what the reply should say.'); if (from && to && !(Date.parse(to) > Date.parse(from))) throw new Error('The last day has to be after the first.'); await this.api(id, '/settings/vacation', { method: 'PUT', body: { enableAutoReply: on, responseSubject: subject, responseBodyPlainText: text, restrictToContacts: known, ...(from ? { startTime: String(Date.parse(from)) } : {}), ...(to ? { endTime: String(Date.parse(to)) } : {}) } }); this.audit.add({ actor: 'owner', action: on ? 'Away reply switched on' : 'Away reply switched off', target: this.mail.account(id).email }); return this.away(id); }
  // The signature that is set in Gmail, for a new email. Gmail does not add it by itself when an app sends.
  async signature(id) { if (this.isAgent(id)) return ''; const l = (await this.api(id, '/settings/sendAs').catch(() => ({}))).sendAs || []; return String((l.find(x => x.isDefault) || l.find(x => x.isPrimary) || l[0])?.signature || '').slice(0, 20000); }

  // ---- drafts that lie in Gmail ----
  async drafts() { const out = [], bad = []; for (const a of this.google.accounts().filter(x => x.caps.includes('mail.draft') && !x.paused && x.status !== 'reconnect')) try { const l = (await this.api(a.id, '/drafts', { query: { maxResults: 50 } })).drafts || []; out.push(...(await pool(l, async d => { const x = await this.api(a.id, '/drafts/' + encodeURIComponent(d.id), { query: { format: 'metadata' } }).catch(() => null); if (!x?.message) return null; const m = x.message; return { draftId: d.id, message: m.id, account: a.id, accountEmail: a.email, to: header(m, 'to').split(',').map(addressOf).filter(Boolean), subject: header(m, 'subject'), snippet: clip(m.snippet || '', 200), updated: new Date(+m.internalDate || Date.now()).toISOString() }; })).filter(Boolean)); } catch (e) { bad.push(`${a.email}: ${e.message}`); } return { items: out.sort((a, b) => b.updated.localeCompare(a.updated)), error: bad[0] || '' }; }
  draftDrop(id, draftId) { this.may(id, 'mail.draft'); return this.api(id, '/drafts/' + encodeURIComponent(draftId), { method: 'DELETE' }); }
}
// Black or white, whichever can be read on that color.
const ink = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * 299 + g * 587 + b * 114 > 150000 ? '#000000' : '#ffffff'; };
module.exports = { MailDesk, DO, PLACE, CATEGORY };
