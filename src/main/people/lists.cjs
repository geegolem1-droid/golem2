'use strict';
// Lists of people that the owner exported by hand: Google Contacts as CSV, or a vCard file. Only names and addresses are taken.
const { clip } = require('../core/util.cjs');
const ADDRESS = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
// Rows of a CSV file, with quotes, line breaks inside quotes, and commas, semicolons or tabs between the fields.
function rows(text, most = 20000) {
  const t = String(text || '').replace(/^\uFEFF/, ''), head = t.slice(0, t.search(/[\r\n]|$/)), mark = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0], out = []; let row = [], cell = '', open = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]; if (open) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else open = false; continue; }
    if (c === '"' && !cell) open = true; else if (c === mark) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x !== '')) out.push(row); row = []; if (out.length > most) return out; } else cell += c;
  }
  row.push(cell); if (row.some(x => x !== '')) out.push(row); return out;
}
const put = (by, name, email) => { const e = String(email || '').trim().toLowerCase(); if (ADDRESS.test(e) && e.length < 255) { const n = clip(String(name || '').replace(/\s+/g, ' ').trim(), 80); if (!by.get(e)?.name) by.set(e, { email: e, name: n === e ? '' : n }); } };
function contacts(text) {
  const by = new Map();
  if (/^\s*BEGIN:VCARD/i.test(text)) {
    for (const card of String(text).replace(/\r\n[ \t]/g, '').split(/^BEGIN:VCARD/gim).slice(1, 20001)) { const get = k => [...card.matchAll(new RegExp(`^(?:item\\d+\\.)?${k}(?:;[^:\\r\\n]*)?:(.*)$`, 'gim'))].map(m => m[1].trim().replace(/\\([,;\\])/g, '$1')), name = get('FN')[0] || (get('N')[0] || '').split(';').slice(0, 2).reverse().join(' '); for (const e of get('EMAIL')) put(by, name, e); }
    return [...by.values()];
  }
  const [head, ...rest] = rows(text); if (!head) return []; const at = re => head.findIndex(x => re.test(x.trim())), mails = head.map((x, i) => /e-?mail/i.test(x) && !/label|type/i.test(x) ? i : -1).filter(i => i >= 0), full = at(/^(full |display )?name$/i), first = at(/^(first|given) name$/i), mid = at(/^(middle|additional) name$/i), last = at(/^(last|family) name$|^surname$/i);
  if (!mails.length) throw new Error('This file has no column with email addresses. In Google Contacts, choose Export, then "Google CSV".');
  for (const r of rest) { const name = (full >= 0 && r[full]) || [first, mid, last].filter(i => i >= 0).map(i => r[i]).filter(Boolean).join(' '); for (const i of mails) for (const e of String(r[i] || '').split(/ ::: |[,;]\s*/)) put(by, name, e); } return [...by.values()];
}
module.exports = { rows, contacts, ADDRESS };
