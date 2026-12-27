'use strict';
// Writing an email: the text the way the owner formed it, what is quoted below it, and the message in the shape mailboxes exchange.
const crypto = require('node:crypto'), { parseHTML } = require('linkedom'), { clip } = require('../core/util.cjs'), { link } = require('./event-text.cjs');
const ADDRESS = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const KEEP = new Set('a b strong i em u s strike del br p div span font blockquote ul ol li h1 h2 h3 h4 pre code hr sub sup'.split(' ')), DROP = new Set('script style noscript template iframe object embed svg math form input button select textarea title head meta link base'.split(' '));
const LOOK = { color: /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|[a-z]{3,20})$/i, 'background-color': /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|[a-z]{3,20})$/i, 'font-weight': /^(bold|normal|[1-9]00)$/, 'font-style': /^(italic|normal)$/, 'text-decoration': /^[a-z -]{4,30}$/, 'text-decoration-line': /^[a-z -]{4,30}$/, 'text-align': /^(left|right|center|justify)$/, 'font-size': /^([\d.]{1,5}(px|pt|em|rem|%)|x-small|small|medium|large|x-large|xx-large)$/, 'font-family': /^[\w\s,"'-]{2,120}$/, 'margin-left': /^\d{1,3}px$/ };
const looks = css => String(css || '').split(';').map(p => { const i = p.indexOf(':'), k = p.slice(0, i).trim().toLowerCase(), v = p.slice(i + 1).trim(); return i > 0 && Object.hasOwn(LOOK, k) && LOOK[k].test(v) ? `${k}:${v.replace(/"/g, '\'')}` : ''; }).filter(Boolean).join(';');
const bodyOf = html => parseHTML(`<html><head></head><body>${String(html || '').replace(/<!doctype[^>]*>|<!--[\s\S]*?-->|<\/?(?:html|body)\b[^>]*>/gi, '')}</body></html>`).document.body;
// What leaves this PC as designed text: only letters, lists, links and colors.
function soft(html) {
  const body = bodyOf(html); for (const el of [...body.querySelectorAll('*')]) {
    const tag = el.localName; if (DROP.has(tag)) { el.remove(); continue; } if (!KEEP.has(tag)) { el.replaceWith(...el.childNodes); continue; }
    const css = looks(el.getAttribute('style')), href = tag === 'a' ? String(el.getAttribute('href') || '').trim() : '', url = /^mailto:[^\s<>"]{3,300}$/i.test(href) ? href : link(href), font = tag === 'font' ? ['color', 'size', 'face'].map(n => [n, el.getAttribute(n)]).filter(([, v]) => v && /^[#\w\s,'-]{1,80}$/.test(v)) : [], align = /^(left|right|center|justify)$/i.exec(el.getAttribute('align') || '')?.[0];
    for (const a of [...el.attributes]) el.removeAttribute(a.name); if (css) el.setAttribute('style', css); if (url) el.setAttribute('href', url); for (const [n, v] of font) el.setAttribute(n, v); if (align) el.setAttribute('align', align);
  } return body.innerHTML.trim();
}
const BREAK = new Set('div p li blockquote h1 h2 h3 h4 pre tr table ul ol hr'.split(' '));
// The same email as plain words, for programs that do not show design.
function wordsOf(html) {
  let out = ''; const line = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const walk = (n, list) => {
    if (n.nodeType === 3) { out += n.textContent.replace(/[ \t\r\n]+/g, ' ').replace(/\u00a0/g, ' '); return; } if (n.nodeType !== 1 || DROP.has(n.localName)) return; const tag = n.localName; if (tag === 'br') { out += '\n'; return; }
    if (tag === 'hr') { line(); out += '----------\n'; return; } if (BREAK.has(tag)) line(); if (tag === 'li') out += list?.ol ? `${++list.n}. ` : '- ';
    if (tag === 'blockquote') { const before = out; out = ''; for (const c of n.childNodes) walk(c); out = before + out.trim().split('\n').map(l => '> ' + l).join('\n') + '\n'; return; }
    const from = out.length, own = tag === 'ul' || tag === 'ol' ? { ol: tag === 'ol', n: 0 } : list; for (const c of n.childNodes) walk(c, own); if (tag === 'a') { const url = link(n.getAttribute('href')), said = out.slice(from).trim(); if (url && link(said) !== url && !url.includes(said)) out += ` (${url})`; } if (tag === 'p') { line(); out += '\n'; } else if (BREAK.has(tag)) line();
  };
  for (const c of bodyOf(html).childNodes) walk(c); return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), asHtml = t => esc(t).replace(/\r?\n/g, '<br>');
const styled = html => /<(b|strong|i|em|u|s|strike|del|a|font|blockquote|ul|ol|h[1-4]|pre|code|hr|sub|sup)\b|style=/i.test(html);
const when = d => new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
// What stands below an answer or a forward. m: the opened message; html: its designed version, already cleaned, if it has one.
function quote(m, kind, html = '') {
  if (kind === 'forward') { const head = [['From', m.from], ['Date', when(m.date)], ['Subject', m.subject], ['To', m.to], ...(m.cc ? [['Cc', m.cc]] : [])]; return { text: `---------- Forwarded message ---------\n${head.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${m.text}`, html: `<div class="gmail_quote"><div dir="ltr">---------- Forwarded message ---------<br>${head.map(([k, v]) => `${k}: ${esc(v)}`).join('<br>')}</div><br><br>${html || asHtml(m.text)}</div>` }; }
  const head = `On ${when(m.date)}, ${m.from} wrote:`; return { text: `${head}\n\n${m.text.split('\n').map(l => l.startsWith('>') ? '>' + l : '> ' + l).join('\n')}`, html: `<div class="gmail_quote"><div dir="ltr" class="gmail_attr">${esc(head)}<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">${html || asHtml(m.text)}</blockquote></div>` };
}

const line = s => String(s || '').replace(/[\r\n]+/g, ' ').trim(), word = s => /^[\x20-\x7e]*$/.test(s) ? s : (s.match(/[\s\S]{1,18}/gu) || []).map(x => `=?UTF-8?B?${Buffer.from(x).toString('base64')}?=`).join('\r\n ');
const lines76 = b => (b.toString('base64').match(/.{1,76}/g) || []).join('\r\n'), named = s => `filename*=UTF-8''${encodeURIComponent(line(s)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`;
// The message itself, as bytes. cid on a file: a picture that belongs into the text.
function build({ from, to, cc = [], bcc = [], subject, text, html = '', replyId, refs, files: add = [] }) {
  for (const a of [...to, ...cc, ...bcc]) if (!ADDRESS.test(a)) throw new Error(`"${clip(a, 80)}" is not an email address.`); if (!to.length && !cc.length && !bcc.length) throw new Error('Add who it goes to.');
  const edge = () => 'golem-' + crypto.randomUUID(), part = (type, s) => [`Content-Type: ${type}; charset=UTF-8`, 'Content-Transfer-Encoding: base64', '', lines76(Buffer.from(s.replace(/\r?\n/g, '\r\n')))], many = (kind, parts) => { const e = edge(); return [`Content-Type: multipart/${kind}; boundary="${e}"`, '', ...parts.flatMap(p => ['--' + e, ...p]), `--${e}--`, '']; };
  const file = f => [`Content-Type: ${/^[\w.+-]+\/[\w.+-]+$/.test(f.type) ? f.type : 'application/octet-stream'}`, `Content-Disposition: ${f.cid ? 'inline' : 'attachment'}; ${named(f.name)}`, ...(f.cid ? [`Content-ID: <${line(f.cid).replace(/[<>\s]/g, '')}>`] : []), 'Content-Transfer-Encoding: base64', '', lines76(f.data)], inside = add.filter(f => f.cid && html), beside = add.filter(f => !inside.includes(f));
  let body = part('text/plain', text); if (html) body = many('alternative', [body, part('text/html', html)]); if (inside.length) body = many('related', [body, ...inside.map(file)]); if (beside.length) body = many('mixed', [body, ...beside.map(file)]);
  return Buffer.from([`From: ${from}`, `To: ${to.join(', ')}`, ...(cc.length ? [`Cc: ${cc.join(', ')}`] : []), ...(bcc.length ? [`Bcc: ${bcc.join(', ')}`] : []), `Subject: ${word(line(subject))}`, ...(replyId ? [`In-Reply-To: ${line(replyId)}`, `References: ${line(`${refs || ''} ${replyId}`)}`] : []), 'MIME-Version: 1.0', ...body].join('\r\n'));
}
const compose = d => build(d).toString('base64url');
module.exports = { soft, wordsOf, styled, quote, build, compose, asHtml, esc, ADDRESS };
