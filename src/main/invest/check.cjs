'use strict';
// Reads what the AI wrote about a stock, line by line. A line stays only when it points at something Golem gave it, every number in it stands there,
// and it promises nothing. What does not pass is left out, never repaired.
const { clip } = require('../core/util.cjs');
const PROMISE = /\b(guarantee[ds]?|risk[- ]free|can(?:no|')?t (?:lose|go wrong)|sure (?:thing|bet|win)|no[- ]brainer|will (?:definitely|certainly|surely|pay off|make you|outperform|beat the market)|(?:is|are) (?:certain|bound|guaranteed|sure) to|get rich|to the moon|safe bet|easy money)\b/i;
const ORDER = /\b(?:you|the owner|investors?) (?:should|must|need to|have to|ought to) (?:buy|sell|hold|short|add|invest)\b|\b(?:strong )?(?:buy|sell) (?:now|today|immediately|rating|signal)\b|^\s*(?:buy|sell|short)\b(?! ?back)/i;
const FUTURE = /\b(?:stock|share|shares|price|it) (?:price )?(?:will|is going to|are going to) (?:rise|go up|climb|soar|jump|double|triple|grow|gain|increase|fall|drop|crash)\b/i;
const numbers = t => [...String(t || '').replace(/(\d),(?=\d{3}\b)/g, '$1').matchAll(/\d+(?:\.\d+)?/g)].map(m => m[0]);
// Money and percentages are compared as such, so $9 trillion does not pass because a 9 stands somewhere. Rounding is fine: $6 billion fits $6.1 billion.
const SCALE = { trillion: 1e12, billion: 1e9, million: 1e6, thousand: 1e3 }, SUM = /(\$)?(\d+(?:\.(\d+))?)(?:\s*(trillion|billion|million|thousand)\b)?(\s*(?:%|per ?cent\b))?/gi, bare = t => String(t || '').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\b(?:[A-Z0-9-]+-)?[FN]\d{1,2}\b/g, ' '); // F9 is the name of a fact
function split(t) { const sums = [], rest = bare(t).replace(SUM, (all, usd, n, after, scale, part) => { if (!usd && !scale && !part) return all; const by = SCALE[scale?.toLowerCase()] || 1; sums.push({ part: !!part, v: +n * by, step: by / 10 ** (after?.length || 0) }); return ' '; }); return { sums, rest: numbers(rest) }; }
// 391 fits 391.04, and 391.0 does too. 392 does not.
function known(text) {
  const { sums } = split(text), set = numbers(bare(text)), n = set.map(Number), one = x => { if (set.includes(x)) return true; const d = (x.split('.')[1] || '').length, v = +x; return n.some(k => Math.abs(k - v) < 1e-9 || (k > 10 || d > 0 ? (+k.toFixed(d)) === v : false)); };
  return line => { const l = split(line); return l.rest.every(one) && l.sums.every(a => sums.some(g => g.part === a.part && Math.abs(g.v - a.v) <= a.step / 2 + 1e-9 * a.v)); };
}
function ok(text, has) { const t = String(text || ''); return !!t.trim() && !PROMISE.test(t) && !ORDER.test(t) && !FUTURE.test(t) && !/https?:|www\.|<[a-z/]/i.test(t) && has(t); }
const tidy = t => clip(String(t || '').replace(/\s*[[(](?:[FN]\d+(?:,\s*|\s+and\s+)?)+[\])]/g, '').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim(), 400);
// A line about one change has to say the right way: up is not down.
const UP = /\b(grew|grow(?:s|ing|th)?|rose|ris(?:es|ing)|up|increas\w+|higher|gain\w*|more|climb\w*|jump\w*|improv\w+)\b/i, DOWN = /\b(fell|fall(?:s|ing|en)?|down|decreas\w+|lower|less|shr[aiu]nk\w*|declin\w+|drop\w*|loss|lost|slow\w*|weak\w*|worse)\b/i;
const turned = (text, from, ways) => { const w = from.map(id => ways?.get(id)).filter(v => typeof v === 'number' && v !== 0); if (w.length !== 1) return false; return w[0] > 0 ? DOWN.test(text) && !UP.test(text) : UP.test(text) && !DOWN.test(text); };
// ids: what may be pointed at. has: whether a number stands in what the AI was given. ways: for the facts that are a change, by how much.
function points(list, { ids, has, ways, most = 4 }) { const out = []; let lost = 0; for (const p of Array.isArray(list) ? list : []) { const text = tidy(p?.text), from = [...new Set((Array.isArray(p?.from) ? p.from : [p?.from]).map(x => String(x || '').trim().toUpperCase()).filter(x => ids.has(x)))].slice(0, 4); if (from.length && ok(text, has) && !turned(text, from, ways)) out.push({ text, from }); else if (text) lost++; if (out.length >= most) break; } return { list: out, lost }; }
function sentences(text, has) { const all = tidy(clip(text, 1200)).split(/(?<=[.!?])\s+(?=[A-Z"$])/).filter(Boolean), keep = all.filter(s => ok(s, has)); return { text: keep.join(' '), lost: all.length - keep.length }; }
module.exports = { points, sentences, known, ok, numbers, tidy };
