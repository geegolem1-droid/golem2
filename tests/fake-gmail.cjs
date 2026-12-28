'use strict';
// The pretend Gmail behind tests/fake-google.cjs: conversations, labels, Trash, drafts, filters and the away reply, as Google's API answers them.
const b64 = s => Buffer.from(s).toString('base64url'), LABELS = ['INBOX', 'STARRED', 'IMPORTANT', 'SENT', 'DRAFT', 'SPAM', 'TRASH', 'UNREAD', 'CATEGORY_PERSONAL', 'CATEGORY_SOCIAL', 'CATEGORY_PROMOTIONS', 'CATEGORY_UPDATES', 'CATEGORY_FORUMS'];
const headers = text => text.split(/\r\n\r\n/)[0].replace(/\r\n /g, ' ').split('\r\n').map(l => ({ name: l.slice(0, l.indexOf(':')), value: l.slice(l.indexOf(':') + 2) }));
function fakeGmail(S) {
  Object.assign(S, { labels: [{ id: 'L1', name: 'Coaches' }], filters: [], away: { enableAutoReply: false }, signature: '', gmailDrafts: new Map(), boxed: new Map(), changed: new Map(), modified: null });
  const touch = ids => { S.hid++; for (const m of S.messages) if (ids.includes(m.id)) S.changed.set(m.threadId, S.hid); }, value = (m, n) => m.payload.headers.find(h => h.name.toLowerCase() === n)?.value || '';
  // Changes labels and writes it into the history, also when it happens in "Gmail itself" (a test calls S.relabel).
  S.relabel = (ids, add = [], remove = []) => { for (const m of S.messages) if (ids.includes(m.id)) m.labelIds = [...m.labelIds.filter(l => !remove.includes(l) && !add.includes(l)), ...add]; touch(ids); S.history.push({ id: S.hid, ...(add.length ? { labelsAdded: ids.map(id => ({ message: { id }, labelIds: add })) } : {}), ...(remove.length ? { labelsRemoved: ids.map(id => ({ message: { id }, labelIds: remove })) } : {}) }); };
  const fits = (m, q) => { for (const [, not, key, a, b] of q.matchAll(/(-?)(?:(\w+):)?(?:\(([^)]*)\)|(\S+))/g)) { const v = String(a ?? b).toLowerCase(); let ok = true; if (key === 'from') ok = value(m, 'from').toLowerCase().includes(v); else if (key === 'to') ok = value(m, 'to').toLowerCase().includes(v); else if (key === 'subject') ok = value(m, 'subject').toLowerCase().includes(v); else if (key === 'in') ok = m.labelIds.includes({ drafts: 'DRAFT' }[v] || v.toUpperCase()); else if (key === 'is') ok = m.labelIds.includes({ unread: 'UNREAD', starred: 'STARRED' }[v]); else if (key === 'has') ok = !!m.payload.parts?.some(p => p.filename); else if (key === 'category') ok = m.labelIds.includes('CATEGORY_' + v.toUpperCase()); else if (key) ok = true; else ok = `${value(m, 'from')} ${value(m, 'subject')} ${m.snippet}`.toLowerCase().includes(v); if (not ? ok && key !== 'newer_than' : !ok) return false; } return true; };
  const picked = u => { const q = u.searchParams.get('q') || '', want = u.searchParams.getAll('labelIds'), held = u.searchParams.get('includeSpamTrash') === 'true' || /in:(spam|trash|anywhere)/.test(q); return S.messages.filter(m => want.every(l => m.labelIds.includes(l)) && (held || !m.labelIds.some(l => ['SPAM', 'TRASH'].includes(l))) && fits(m, q)); };
  const small = m => ({ id: m.id, threadId: m.threadId, labelIds: m.labelIds, historyId: String(S.changed.get(m.threadId) || 100) }), rawOf = m => m.text || [...m.payload.headers.map(h => `${h.name}: ${h.value}`), '', Buffer.from(m.payload.body?.data || '', 'base64url').toString()].join('\r\n');
  const show = (m, format) => format === 'minimal' ? small(m) : format === 'raw' ? { ...small(m), raw: b64(rawOf(m)) } : m, thread = (tid, format) => { const list = S.messages.filter(x => x.threadId === tid).reverse(); return list.length ? { id: tid, historyId: String(S.changed.get(tid) || 100), messages: list.map(m => show(m, format)) } : null; };
  const store = (text, threadId, labels) => { const h = headers(text), id = `own${++S.hid}`, m = { id, threadId: threadId || 't' + id, labelIds: labels, internalDate: String(Date.now()), snippet: '', text, payload: words(text, 'html') ? { mimeType: 'multipart/alternative', headers: h, body: {}, parts: ['plain', 'html'].map((k, i) => ({ partId: String(i), mimeType: 'text/' + k, headers: [], body: { data: b64(words(text, k)) } })) } : { mimeType: 'text/plain', headers: h, body: { data: b64(words(text)) } } }; m.snippet = words(text).slice(0, 120); S.messages.unshift(m); S.changed.set(m.threadId, S.hid); return m; };
  const words = (text, kind = 'plain') => { const m = new RegExp(`Content-Type: text/${kind}[^\\r]*\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([\\s\\S]*?)(?:\\r\\n--|$)`).exec(text); return m ? Buffer.from(m[1], 'base64').toString() : ''; };
  // A big email comes in two parts: what it belongs to, and the message itself.
  const got = (raw, up) => { if (!up) { const j = JSON.parse(raw), m = j.message || j; return { id: j.id, threadId: m.threadId, text: Buffer.from(m.raw || '', 'base64url').toString() }; } const [, meta, text] = /\r\n\r\n(\{[\s\S]*?\})\r\n--[\s\S]*?message\/rfc822\r\n\r\n([\s\S]*)\r\n--/.exec(raw), j = JSON.parse(meta); S.uploads = (S.uploads || 0) + 1; return { id: j.id, threadId: (j.message || j).threadId, text }; };
  return (req, u, raw, send) => {
    const up = u.pathname.startsWith('/upload/'), p = u.pathname.replace('/upload', '').replace('/gmail', ''), [, kind, id, what] = p.split('/').map(decodeURIComponent), get = req.method === 'GET', json = () => JSON.parse(raw || '{}'), format = u.searchParams.get('format') || 'full', none = () => send({ error: { code: 404, message: 'Not Found' } }, 404); if (S.gmailFail?.(req.method, p)) return send({ error: { code: 500, message: 'broken' } }, 400);
    if (kind === 'profile') return send({ emailAddress: S.email, historyId: String(S.hid) });
    if (kind === 'history') { const from = +u.searchParams.get('startHistoryId'); if (from < 50) return send({ error: { message: 'old' } }, 404); return send({ historyId: String(S.hid), history: S.history.filter(h => h.id > from) }); }
    if (kind === 'labels') {
      const all = [...LABELS.map(l => ({ id: l, name: l, type: 'system' })), ...S.labels.map(l => ({ type: 'user', ...l }))], l = all.find(x => x.id === id), unread = x => new Set(S.messages.filter(m => m.labelIds.includes(x) && m.labelIds.includes('UNREAD') && !m.labelIds.includes('TRASH')).map(m => m.threadId)).size;
      if (get) return id ? l ? send({ ...l, threadsUnread: unread(id), threadsTotal: new Set(S.messages.filter(m => m.labelIds.includes(id)).map(m => m.threadId)).size }) : none() : send({ labels: all });
      if (req.method === 'POST') { const j = json(); if (all.some(x => x.name.toLowerCase() === j.name.toLowerCase())) return send({ error: { code: 409, message: 'Label name exists or conflicts' } }, 409); const n = { id: 'L' + (S.labels.length + 1) + '_' + S.hid, ...j }; S.labels.push(n); return send(n); }
      const own = S.labels.find(x => x.id === id); if (!own) return none(); if (req.method === 'PATCH') return send(Object.assign(own, json())); S.labels = S.labels.filter(x => x !== own); for (const m of S.messages) m.labelIds = m.labelIds.filter(x => x !== id); return send({}, 200);
    }
    if (kind === 'threads') {
      if (!id) { const seen = new Map(); for (const m of picked(u).sort((a, b) => b.internalDate - a.internalDate)) if (!seen.has(m.threadId)) seen.set(m.threadId, { id: m.threadId, snippet: m.snippet, historyId: String(S.changed.get(m.threadId) || 100) }); const at = +u.searchParams.get('pageToken') || 0, n = +u.searchParams.get('maxResults') || 100, all = [...seen.values()]; return send({ threads: all.slice(at, at + n), ...(at + n < all.length ? { nextPageToken: String(at + n) } : {}) }); }
      const ids = S.messages.filter(m => m.threadId === id).map(m => m.id); if (!ids.length) return none(); if (get) return send(thread(id, format));
      if (what === 'trash') S.relabel(ids, ['TRASH'], ['INBOX']); else if (what === 'untrash') S.relabel(ids, [], ['TRASH']); else { const j = json(); S.relabel(ids, j.addLabelIds, j.removeLabelIds); } return send({ id });
    }
    if (kind === 'messages') {
      if (!id) { const all = picked(u); return send({ messages: all.slice(0, +u.searchParams.get('maxResults') || 100).map(m => ({ id: m.id, threadId: m.threadId })) }); }
      if (id === 'send') { const m = got(raw, up), row = store(m.text, m.threadId, ['SENT']); S.sent.push(m.text); return send({ id: row.id, threadId: row.threadId, labelIds: ['SENT'] }); }
      if (id === 'batchModify') { const j = json(); S.modified = j; S.relabel(j.ids, j.addLabelIds || [], j.removeLabelIds || []); return send({}, 200); }
      if (what === 'attachments') { const d = S.files.get(p.split('/').slice(4).map(decodeURIComponent).join('/')); return d ? send({ size: d.length, data: d.toString('base64url') }) : none(); }
      const m = S.messages.find(x => x.id === id); if (!m) return none(); if (get) return send(show(m, format));
      if (what === 'modify') { const j = json(); S.modified = j; S.relabel([id], j.addLabelIds || [], j.removeLabelIds || []); } else if (what === 'trash') S.relabel([id], ['TRASH'], ['INBOX']); else if (what === 'untrash') S.relabel([id], [], ['TRASH']); return send(small(m));
    }
    if (kind === 'drafts') {
      if (id === 'send') { const m = got(raw, up); if (!S.gmailDrafts.has(m.id)) return none(); const old = S.gmailDrafts.get(m.id); S.gmailDrafts.delete(m.id); S.messages = S.messages.filter(x => x !== old); S.sent.push(m.text); const row = store(m.text, m.threadId, ['SENT']); return send({ id: row.id, threadId: row.threadId, labelIds: ['SENT'] }); }
      if (!id && get) return send({ drafts: [...S.gmailDrafts].map(([d, m]) => ({ id: d, message: { id: m.id, threadId: m.threadId } })) });
      if (!id || req.method === 'PUT') { if (id && !S.gmailDrafts.has(id)) return none(); const m = got(raw, up), d = id || 'd' + (S.drafts.length + 1); S.drafts.push(m.text); S.messages = S.messages.filter(x => x !== S.gmailDrafts.get(d)); S.gmailDrafts.set(d, store(m.text, m.threadId, ['DRAFT'])); return send({ id: d }); }
      const m = S.gmailDrafts.get(id); if (!m) return none(); if (get) return send({ id, message: show(m, format) }); S.gmailDrafts.delete(id); S.messages = S.messages.filter(x => x !== m); return send({}, 200);
    }
    if (kind === 'settings') {
      if (id === 'vacation') { if (!get) S.away = json(); return send(S.away); } if (id === 'sendAs') return send({ sendAs: [{ sendAsEmail: S.email, isPrimary: true, isDefault: true, signature: S.signature }] });
      if (id === 'filters') { if (get) return send({ filter: S.filters }); if (req.method === 'POST') { const f = { id: 'f' + (S.filters.length + 1), ...json() }; S.filters.push(f); return send(f); } S.filters = S.filters.filter(f => f.id !== what); return send({}, 200); }
    }
    return none();
  };
}
module.exports = { fakeGmail, headers };
