'use strict';
// An email the way its sender designed it, made safe. It is shown in a frame without scripts, without internet and without a way into Golem.
//  1. Only a list of harmless tags and attributes is kept. Scripts, forms, frames, plugins and styles from elsewhere are taken out.
//  2. Pictures from the internet are not loaded until the owner wants them, because loading one tells the sender that the email was opened.
//     Golem then fetches them itself, without cookies, and never from an address on the home network.
//  3. Its page carries a policy that allows no script and no connection, in case something was missed above.
const crypto = require('node:crypto'), { parseHTML } = require('linkedom'), { link, hostOf } = require('./event-text.cjs');
const KEEP = new Set('a abbr address article aside b bdi bdo big blockquote br caption center cite code col colgroup dd del details dfn div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main mark nav ol p pre q rp rt ruby s samp section small span strike strong sub summary sup table tbody td tfoot th thead time tr tt u ul var wbr'.split(' '));
const GONE = new Set('script noscript template iframe frame frameset object embed applet audio video source track canvas svg math link meta base title head input select textarea datalist'.split(' '));
const ATTR = new Set('align valign width height bgcolor color face size border cellpadding cellspacing colspan rowspan alt title dir lang start type reversed nowrap hspace vspace clear class id style datetime'.split(' '));
const DEEP = 700, MOST = 3e6;
const PICTURE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]+$/i;
// Styles: whatever could load something, cover Golem, or run in an old browser is taken out. pic(address) says what stands there instead.
function style(css, pic) {
  return String(css || '').slice(0, 400000).replace(/\/\*[\s\S]*?\*\//g, '').replace(/<\/?style|<!--|-->/gi, '').replace(/@import[^;]*;?|@charset[^;]*;?|@namespace[^;]*;?/gi, '').replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi, (_, a, b, c) => { const to = pic(String(a ?? b ?? c ?? '').trim().replace(/\\(.)/g, '$1')); return to ? `url("${to}")` : 'none'; }).replace(/image-set\([^;}]*\)?/gi, 'none')
    .replace(/expression\s*\(|behavior\s*:|-moz-binding\s*:/gi, 'x-none:').replace(/position\s*:\s*(fixed|sticky)/gi, 'position:static');
}
// Emails that a person typed have no design of their own. They are shown in Golem's colors, like the rest of the page.
const typed = html => !/<style\b(?![^>]*>\s*<\/style)|<img\b|\bbackground(?:-color|-image)?\s*[:=]|\bbgcolor\s*=|<table\b/i.test(html) && html.length < 200000;
// Returns { html, plain, pictures: [address], remote, spies }. plain: true when it has no design. cid: the files that belong to the text, by their id.
// keep: for a quote that goes out again. Then its pictures keep their addresses.
function clean(raw, { cid = new Map(), at = '', keep = false } = {}) {
  let src = String(raw || '').slice(0, MOST); const own = /<body\b([^>]*)>/i.exec(src)?.[1] || '', plain = typed(src); src = src.replace(/<!doctype[^>]*>|<!--[\s\S]*?-->|<\/?(?:html|body)\b[^>]*>|<!\[[\s\S]*?\]>/gi, '');
  let deep = 0, most = 0; for (const m of src.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi)) if (!/^(br|img|hr|wbr|col|meta|link|input)$/i.test(m[2]) && !m[3]) most = Math.max(most, deep = Math.max(0, deep + (m[1] ? -1 : 1))); if (most > DEEP) return null; // nested thousands deep, only to freeze a reader
  const pictures = [], known = new Map(), used = new Set(); let spies = 0;
  const pic = to => { const v = String(to || '').trim(); if (!v) return ''; if (/^cid:/i.test(v)) { let id = v.slice(4); try { id = decodeURIComponent(id); } catch { /* as it is */ } if (cid.has(id)) used.add(id); return !cid.has(id) ? '' : keep ? 'cid:' + id : `${at}/c${cid.get(id)}`; } if (PICTURE.test(v)) return v.replace(/\s+/g, ''); const url = link(v.startsWith('//') ? 'https:' + v : v); if (!url) return ''; if (keep) return url; if (!known.has(url)) { known.set(url, pictures.length); pictures.push(url); } return `${at}/r${known.get(url)}`; };
  const { document } = parseHTML(`<html><head></head><body>${src}</body></html>`), out = [];
  for (const el of [...document.querySelectorAll('*')]) {
    const tag = el.localName; if (['html', 'head', 'body'].includes(tag)) continue; if (tag === 'style') { const css = plain ? '' : style(el.textContent, pic); el.remove(); if (css.trim()) out.push(css); continue; }
    if (GONE.has(tag) || tag.includes(':')) { el.remove(); continue; } if (!KEEP.has(tag)) { el.replaceWith(...el.childNodes); continue; }
    const wide = el.getAttribute('width'), high = el.getAttribute('height'), css = el.getAttribute('style') || '', href = el.getAttribute('href'), from = el.getAttribute('src'), back = el.getAttribute('background');
    for (const { name } of [...el.attributes]) if (!ATTR.has(name.toLowerCase())) el.removeAttribute(name); for (const n of ['id', 'class']) if (el.hasAttribute(n)) { const v = el.getAttribute(n).replace(/[^\w\s-]/g, '').slice(0, 300); if (v) el.setAttribute(n, v); else el.removeAttribute(n); }
    if (plain) { for (const n of ['color', 'face', 'size', 'bgcolor']) el.removeAttribute(n); if (css) { const keep = [...css.matchAll(/(?:^|;)\s*((?:font-weight|font-style|text-decoration|text-align|margin-left|white-space)\s*:\s*[^;"]+)/gi)].map(m => m[1]).join(';'); if (keep) el.setAttribute('style', style(keep, () => '')); else el.removeAttribute('style'); } }
    else if (css) el.setAttribute('style', style(css, pic)); if (back && !plain) { const to = pic(back); if (to) el.setAttribute('style', `${el.getAttribute('style') || ''};background-image:url("${to}")`); }
    if (tag === 'img') {
      // A picture of one dot is only there to report that the email was opened.
      const dot = [wide, high].some(v => /^[012](px)?$/.test(String(v || '').trim())) || /(?:^|;)\s*(?:max-)?(?:width|height)\s*:\s*[012](?:px)?\s*(?:!important)?\s*(?:;|$)/i.test(css) || /display\s*:\s*none/i.test(css); if (dot && !/^(cid|data):/i.test(from || '')) { if (link(from)) spies++; el.remove(); continue; }
      const to = pic(from); if (!to) { if (el.getAttribute('alt')) el.replaceWith(document.createTextNode(`[${el.getAttribute('alt')}]`)); else el.remove(); continue; } el.setAttribute('src', to); el.setAttribute('loading', 'eager');
    }
    if (tag === 'a' && href) { const mail = /^mailto:/i.test(href) ? href.trim().slice(0, 2000) : /^tel:[\d+().\s-]{3,30}$/i.test(href.trim()) ? href.trim() : '', url = mail || link(href); if (url) { el.setAttribute('href', url); const said = /^(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})(?:[/?#:]|$)/i.exec(el.textContent.trim())?.[1].replace(/^www\./, '').toLowerCase(); if (!mail && said && said !== hostOf(url)) el.setAttribute('data-real', hostOf(url)); } }
  }
  if (!keep) fold(document); const color = /\bbgcolor\s*=\s*["']?(#?\w{3,20})/i.exec(own)?.[1] || '', body = plain ? '' : `${color ? `background:${color};` : ''}${style(/\bstyle\s*=\s*"([^"]*)"|\bstyle\s*=\s*'([^']*)'/i.exec(own)?.slice(1).find(Boolean) || '', pic)}`.replace(/["<>]/g, "'");
  return { html: document.body.innerHTML, css: out.join('\n').replace(/<\//g, '<\\/'), body, plain, pictures, spies, used };
}
// What was quoted from before goes behind three dots, like in Gmail.
function fold(document) {
  const q = document.querySelector('.gmail_quote, .gmail_extra blockquote, blockquote[type=cite], #divRplyFwdMsg, .yahoo_quoted, .moz-cite-prefix, #appendonsend'); if (!q || !document.body.textContent.replace(q.textContent, '').trim()) return;
  const box = document.createElement('details'), dots = document.createElement('summary'), all = [q]; box.className = 'golem-quote'; dots.setAttribute('title', 'Show the quoted text'); dots.textContent = '•••'; if (/^(divRplyFwdMsg|appendonsend)$/.test(q.id) || q.className.includes('moz-cite-prefix')) for (let n = q.nextSibling; n; n = n.nextSibling) all.push(n);
  q.before(box); box.append(dots, ...all);
}
const LOOK = "html{color-scheme:light}body{margin:0;padding:18px 20px;font:14px/1.55 Arial,Helvetica,sans-serif;color:#1f1f1f;background:#fff;overflow-wrap:break-word;overflow:auto hidden}img{max-width:100%}table{max-width:100%}a{color:#1a56c4}pre{white-space:pre-wrap}.golem-quote>summary{display:inline-block;list-style:none;cursor:pointer;margin:10px 0;padding:0 9px;border-radius:7px;background:#8883;color:#555;font-size:11px;line-height:15px;letter-spacing:1px}.golem-quote>summary::-webkit-details-marker{display:none}";
const TYPED = "body{padding:0;background:transparent;font:14px/1.6 Inter,'Segoe UI',system-ui,sans-serif}html.dark{color-scheme:dark}.dark body{color:#f4f5f7}.dark a{color:#e0b95f}html.light a{color:#80600f}.dark .golem-quote>summary{color:#d5d8de}blockquote{margin:0 0 0 2px;padding-left:12px;border-left:2px solid #8886}";
// The whole page of the frame. look: dark or light, for emails that have no design.
const page = (l, look) => `<!doctype html><html class="${look === 'light' ? 'light' : 'dark'}"><head><meta charset="utf-8"><style>${l.made ? '' : LOOK}${l.made ? '' : `img${l.on ? '' : ':not([src*="/r"])'}{height:auto}`}${l.plain ? TYPED : ''}</style>${l.css ? `<style>${l.css}</style>` : ''}</head><body${l.body ? ` style="${l.body}"` : ''}>${l.html}</body></html>`;
const CSP = "default-src 'none'; img-src golem://app/_letter/ data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors golem://app; sandbox allow-same-origin";

// Stands where a picture would be, until it is wanted.
const EMPTY = { type: 'image/svg+xml', csp: "default-src 'none'; sandbox", data: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="100%" height="100%" fill="#8882"/></svg>' };
// The open letters. Each lies under a random name until the conversation closes.
async function some(body, most) { const got = []; let n = 0; for await (const c of body || []) { n += c.length; if (n > most) throw new Error('too big'); got.push(c); } return Buffer.concat(got); }
class Letters {
  // fetcher: Golem's own way to the internet, which refuses private addresses.
  constructor({ fetcher }) { this.fetcher = fetcher; this.open = new Map(); }
  // file(n): brings a picture that came along with the email.
  put({ html, cid, file, pictures = false }) {
    const token = crypto.randomBytes(18).toString('base64url'), l = clean(html, { cid, at: '/_letter/' + token }); if (!l) return null; this.open.set(token, { ...l, file, on: pictures, got: new Map() }); while (this.open.size > 80) this.open.delete(this.open.keys().next().value);
    return { token, plain: l.plain, remote: l.pictures.length, spies: l.spies, on: pictures, used: [...l.used] };
  }
  // A page Golem made itself, such as a Word file: its pictures lie beside it.
  own({ html, css, pictures }) { const token = crypto.randomBytes(18).toString('base64url'), at = `/_letter/${token}/c`; this.open.set(token, { html: html.replace(/\{\{p(\d+)\}\}/g, (_, n) => at + n), css: css.replace(/<\//g, '<\\/'), body: '', plain: false, made: true, pictures: [], spies: 0, on: false, got: new Map(), file: async n => { const p = pictures[n]; if (!p) throw new Error('gone'); return { type: p.type, csp: "default-src 'none'; sandbox", data: p.data }; } }); return token; }
  show(token, on) { const l = this.open.get(token); if (l) { l.on = on; l.got.clear(); } }
  close(token) { this.open.delete(token); }
  async answer(token, part, look) {
    const l = this.open.get(token); if (!l) throw new Error('closed'); if (!part) return { type: 'text/html; charset=utf-8', csp: CSP, data: page(l, look) };
    const m = /^([cr])(\d{1,4})$/.exec(part); if (!m) throw new Error('unknown'); if (m[1] === 'r' && !l.on) return EMPTY; if (!l.got.has(part)) l.got.set(part, (m[1] === 'c' ? l.file(+m[2]) : this.fetch(l.pictures[+m[2]])).catch(e => { l.got.delete(part); throw e; })); return l.got.get(part);
  }
  async fetch(address) {
    let url = address; for (let i = 0; i < 5; i++) {
      const r = await this.fetcher(url.replace(/^http:/i, 'https:'), { headers: { Accept: 'image/*' }, signal: AbortSignal.timeout(20000) }); if ([301, 302, 303, 307, 308].includes(r.status)) { url = new URL(r.headers.get('location') || '', url).href; r.body?.cancel().catch(() => {}); continue; }
      const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(); if (!r.ok || !/^image\/[\w.+-]+$/.test(type)) { r.body?.cancel().catch(() => {}); throw new Error('no picture'); } return { type, csp: "default-src 'none'; style-src 'unsafe-inline'; sandbox", data: await some(r.body, 25e6) };
    } throw new Error('too many turns');
  }
}
module.exports = { clean, page, style, Letters, CSP };
