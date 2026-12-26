'use strict';
// What others wrote in an event, made safe: plain text and links, never HTML.
const TAGS = new Set('a abbr b big blockquote br center code dd div dl dt em font h1 h2 h3 h4 h5 h6 hr html-blob i img li ol p pre s small span strike strong style sub sup table tbody td th thead title tr u ul wbr'.split(' '));
const BREAK = new Set('br p div tr h1 h2 h3 h4 h5 h6 blockquote ul ol table hr'.split(' ')), NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', middot: '·', copy: '©', eacute: 'é' };
const decode = t => t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, e) => { if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all; const n = /x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1); try { return n < 32 && n !== 10 ? ' ' : String.fromCodePoint(n); } catch { return all; } });
// Only http and https. Google wraps links in one of its own; the real one is inside.
function link(value) {
  let u; try { u = new URL(String(value || '').trim()); } catch { return ''; } if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || !u.hostname) return '';
  if (/^(www\.)?google\.com$/.test(u.hostname) && u.pathname === '/url') { const real = u.searchParams.get('q') || u.searchParams.get('url'); if (/^https?:/i.test(real || '')) return link(real); } return u.href.length > 2400 ? '' : u.href;
}
const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const URLS = /\bhttps?:\/\/[^\s<>"'\u201c\u201d]+/gi;
// Where an address in running text ends: not with the full stop of the sentence, and with a bracket only when it was opened inside.
function trimUrl(t) { for (;;) { const last = t.at(-1); if (/[.,;:!?*_|\\]/.test(last) || (last === ')' && !t.includes('(')) || (last === ']' && !t.includes('['))) t = t.slice(0, -1); else return t; } }
// Splits text into pieces: { text } or { text, url }.
function linkify(text) { const out = []; let at = 0; for (const m of String(text).matchAll(URLS)) { const raw = trimUrl(m[0]), url = link(raw); if (!url) continue; if (m.index > at) out.push({ text: text.slice(at, m.index) }); out.push({ text: raw, url }); at = m.index + raw.length; } if (at < text.length) out.push({ text: text.slice(at) }); return out; }
// The description of an event. Google allows a little HTML in it, so tags become line breaks and links, and everything else in < > stays as it was typed.
function pieces(raw, max = 8000) {
  const src = String(raw || '').slice(0, max).replace(/\r\n?/g, '\n'), html = /<\/?(a|b|br|div|i|li|ol|p|span|strong|em|u|ul|html-blob|table|font)(\s[^<>]*)?\/?>/i.test(src); if (!html) return tidy(linkify(/&(amp|lt|gt|quot|nbsp|#\d+);/.test(src) ? decode(src) : src));
  const out = []; let at = 0, open = null, hush = ''; const say = t => { if (hush || !t) return; const text = decode(t.replace(/[ \t]*\n[ \t]*/g, '\n')); if (open) open.text += text; else out.push(...linkify(text)); };
  for (const m of src.matchAll(/<(\/?)([a-z][a-z0-9-]*)((?:\s+[^<>]*)?)\/?>/gi)) {
    const tag = m[2].toLowerCase(); if (!TAGS.has(tag) && tag !== 'script') continue; say(src.slice(at, m.index)); at = m.index + m[0].length;
    if (tag === 'style' || tag === 'script' || tag === 'title') { hush = m[1] ? '' : tag; continue; } if (hush) continue;
    if (tag === 'a') { if (open) { out.push(...shut(open)); open = null; } if (!m[1]) { const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[3]); open = { text: '', url: link(decode(href?.[1] ?? href?.[2] ?? href?.[3] ?? '')) }; } continue; }
    if (tag === 'li' && !m[1]) say('\n• '); else if (BREAK.has(tag) && (tag === 'br' || tag === 'hr' || m[1] || tag === 'p' || tag === 'div')) say('\n');
  }
  say(src.slice(at)); if (open) out.push(...shut(open)); return tidy(out);
}
// A link whose words look like another address than the one it opens says where it really goes.
function shut({ text, url }) { const t = text.trim(); if (!url) return t ? linkify(text) : []; const said = /^(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})(?:[/?#:]|$)/i.exec(t)?.[1].replace(/^www\./, '').toLowerCase(), real = hostOf(url); return [{ text: t || url, url, ...(said && said !== real ? { real } : {}) }]; }
function tidy(list) {
  const out = []; for (const p of list) { const last = out.at(-1); if (!p.url && last && !last.url) last.text += p.text; else out.push({ ...p }); }
  for (const p of out) if (!p.url) p.text = p.text.replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  if (out[0] && !out[0].url) out[0].text = out[0].text.trimStart(); const end = out.at(-1); if (end && !end.url) end.text = end.text.trimEnd(); return out.filter(p => p.text);
}
// The same as text for the box where it is changed. A link behind words keeps its address in brackets.
const plain = raw => pieces(raw).map(p => p.url && link(p.text) !== p.url ? `${p.text} (${p.url})` : p.text).join('');

// Video calls, by the address they live at. Golem's own browser never gets the camera or the microphone, so these open in the PC's usual one.
const CALLS = [[/^meet\.google\.com$/, /^\/(?!$)/, 'Google Meet'], [/(^|\.)zoom\.(us|com)$/, /^\/(j|my|w|s|wc)\//, 'Zoom'], [/(^|\.)zoomgov\.com$/, /^\/(j|my|w)\//, 'Zoom'], [/^teams\.(microsoft|live)\.com$/, /^\/(l\/meetup-join|meet)\//, 'Microsoft Teams'], [/(^|\.)webex\.com$/, /^\/(meet|join|\w+\/j\.php|webappng|wbxmjs)/, 'Webex'], [/^facetime\.apple\.com$/, /^\/join/, 'FaceTime'], [/^whereby\.com$/, /^\/.+/, 'Whereby'], [/^(discord\.gg|discord\.com)$/, /^\/.+/, 'Discord']];
function callName(url) { let u; try { u = new URL(url); } catch { return ''; } return CALLS.find(([host, path]) => host.test(u.hostname) && path.test(u.pathname))?.[2] || ''; }
module.exports = { pieces, plain, link, linkify, hostOf, callName };
