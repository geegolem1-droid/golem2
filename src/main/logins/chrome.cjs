'use strict';
// Reads what a Chrome profile on this PC keeps in open files: bookmarks, settings, addresses and what was typed into forms. The owner starts it and
// ticks what to keep. Golem never opens the files with passwords, cookies and sign-ins, and never reads the
// table of cards that lies beside the addresses. Chrome locks those, and that lock stays as it is.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { clip } = require('../core/util.cjs'), { numberish } = require('./logins.cjs');
const FOLDER = /^(Default|Profile \d{1,3})$/, MOST_MARKS = 5000, NONE = () => ({ addresses: [], typed: {}, count: 0, left: 0 });
const root = () => process.env.GOLEM_TEST_CHROME || (process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Google', 'Chrome', 'User Data') : '');
const json = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const web = v => { try { const u = new URL(v); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
function profiles() {
  const at = root(), info = at && json(path.join(at, 'Local State'))?.profile?.info_cache; if (!info) return [];
  return Object.entries(info).filter(([dir]) => FOLDER.test(dir) && fs.existsSync(path.join(at, dir))).map(([dir, p]) => ({ dir, name: clip(p.name || p.gaia_name || dir, 80), email: clip(String(p.user_name || '').toLowerCase(), 200), managed: p.hosted_domain && p.hosted_domain !== 'NO_HOSTED_DOMAIN' ? clip(p.hosted_domain, 100) : '' })).sort((a, b) => a.dir.localeCompare(b.dir, 'en', { numeric: true }));
}
function marks(files) {
  let n = 0; const walk = (list, deep) => (list || []).flatMap(x => { if (n >= MOST_MARKS) return []; if (x.type === 'folder') { const kids = deep < 12 ? walk(x.children, deep + 1) : []; return kids.length ? [{ name: clip(x.name || 'Folder', 120), kids }] : []; } const url = web(x.url); if (!url || url.length > 2400) return []; n++; return [{ name: clip(x.name || url, 200), url }]; });
  const bar = [], other = []; for (const f of files) { const r = json(f)?.roots; if (!r) continue; bar.push(...walk(r.bookmark_bar?.children, 0)); other.push(...walk(r.other?.children, 0)); const phone = walk(r.synced?.children, 0); if (phone.length) other.push({ name: 'From your phone', kids: phone }); } return { bar, other, count: n };
}
// Chrome writes a search engine as a pattern with parts in braces.
function engine(d) {
  if (!d?.url) return null; const url = d.url.replace(/\{google:baseURL\}/g, 'https://www.google.com/').replace(/\{searchTerms\}/g, '%s').replace(/\{inputEncoding\}/g, 'UTF-8').replace(/&[^?&{}=]*=\{[^}]*\}/g, '').replace(/\{[^}]*\}/g, '').replace(/\?&/, '?').replace(/&$/, '');
  return /^https:\/\//.test(url) && url.includes('%s') && web(url.replace('%s', 'x')) ? { name: clip(d.short_name || d.keyword || 'Search', 60), url } : null;
}
const TOKEN = { 7: 'name', 3: 'given-name', 5: 'family-name', 9: 'email', 14: 'tel', 60: 'organization', 30: 'address-line1', 31: 'address-line2', 77: 'street', 33: 'address-level2', 34: 'address-level1', 35: 'postal-code', 36: 'country' };
const SECRET = /pass|pwd|\bpin\b|otp|code|token|secret|cvc|cvv|csc|card|ccnum|cc[-_]|credit|debit|iban|routing|account.?n|ssn|social|licen[cs]e|tax|birth|dob|captcha|answer/i, NUMBER = /phone|tel|mobile|zip|postal/i;
const private_ = (name, value) => (SECRET.test(name) && !/postal.?code|zip.?code/i.test(name)) || numberish(value) || (/^\d{6,}$/.test(value.replace(/[ -]/g, '')) && !NUMBER.test(name)) || value.length > 200;
// Names and values from the file of forms. It is copied first, because Chrome may have it open, and the copy goes at once.
function forms(file) {
  if (!fs.existsSync(file)) return NONE(); const { DatabaseSync } = require('node:sqlite'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golem-look-')), copy = path.join(dir, 'x'); let db = null;
  try {
    for (const end of ['', '-wal', '-journal']) if (fs.existsSync(file + end)) try { fs.copyFileSync(file + end, copy + end); } catch { if (!end) throw Object.assign(new Error('Chrome is using this file right now. Close Chrome and try again.'), { code: 'open' }); }
    db = new DatabaseSync(copy); const has = t => !!db.prepare('SELECT 1 FROM sqlite_master WHERE type=\'table\' AND name=?').get(t), text = v => typeof v === 'string' ? v : '', typed = {}, by = new Map(); let count = 0, left = 0;
    if (has('autofill')) for (const r of db.prepare('SELECT name, value FROM autofill ORDER BY count DESC, date_last_used DESC LIMIT 4000').all()) { const name = text(r.name).trim().slice(0, 80), value = text(r.value).trim(); if (!name || !value) continue; if (private_(name, value)) { left++; continue; } const list = typed[name.toLowerCase()] ||= []; if (list.length < 8) { list.push(value); count++; } }
    for (const [list, tokens] of [['addresses', 'address_type_tokens'], ['local_addresses', 'local_addresses_type_tokens'], ['contact_info', 'contact_info_type_tokens']]) if (has(tokens) && has(list)) for (const r of db.prepare(`SELECT guid, type, value FROM ${tokens} WHERE guid IN (SELECT guid FROM ${list})`).all()) { const k = TOKEN[r.type], v = text(r.value).trim(); if (!k || !v) continue; if (!by.has(r.guid)) by.set(r.guid, {}); by.get(r.guid)[k] ||= clip(v, 200); }
    const addresses = [...by.values()].slice(0, 30).map(({ street = '', ...a }) => { const [one, ...more] = street.split('\n'); if (one) a['address-line1'] ||= one; if (more.length) a['address-line2'] ||= more.join(', '); return a; }).filter(a => Object.keys(a).length > 1 || a.email); return { addresses, typed, count, left };
  } finally { try { db?.close(); } catch { /* it was not open */ } fs.rmSync(dir, { recursive: true, force: true }); }
}
// Everything of one profile, part by part. Nothing is kept here: what is not ticked is forgotten.
function look(dir) {
  const p = profiles().find(x => x.dir === dir); if (!p) throw new Error('That Chrome profile is not there any more.'); const at = path.join(root(), dir), set = json(path.join(at, 'Preferences')) || {}, sealed = json(path.join(at, 'Secure Preferences')) || {}, get = (...keys) => { for (const o of [sealed, set]) { const v = keys.reduce((x, k) => x?.[k], o); if (v !== undefined && v !== null) return v; } return undefined; };
  const home = get('homepage_is_newtabpage') === false ? web(get('homepage')) : '', start = get('session', 'restore_on_startup') === 4 ? (get('session', 'startup_urls') || []).map(web).filter(Boolean).slice(0, 10) : [], langs = String(get('intl', 'selected_languages') || get('intl', 'accept_languages') || '').split(',').map(x => x.trim()).filter(x => /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(x)).slice(0, 10);
  const zoom = {}; for (const group of Object.values(set.partition?.per_host_zoom_levels || {})) for (const [host, v] of Object.entries(group || {})) { const f = 1.2 ** Number(v?.zoom_level ?? v); if (/^[a-z0-9.-]{1,200}$/i.test(host) && f >= 0.25 && f <= 5 && Math.abs(f - 1) > 0.01) zoom[host.toLowerCase()] = Math.round(f * 100) / 100; }
  const font = Number(set.webkit?.webprefs?.default_font_size) || 0; let f = NONE(), trouble = ''; try { f = forms(path.join(at, 'Web Data')); } catch (e) { trouble = e.code === 'open' ? e.message : 'Chrome keeps the addresses and forms of this profile in a way that Golem cannot read.'; }
  return { ...p, trouble, parts: { bookmarks: marks([path.join(at, 'Bookmarks'), path.join(at, 'AccountBookmarks')]), showBar: get('bookmark_bar', 'show_on_all_tabs') === true, search: engine(get('default_search_provider_data', 'template_url_data')), home, start, langs, zoom, font: font >= 9 && font <= 40 && font !== 16 ? font : 0, addresses: f.addresses, typed: f.typed, typedCount: f.count, typedLeft: f.left } };
}
module.exports = { profiles, look, root };
