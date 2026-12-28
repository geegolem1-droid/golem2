'use strict';
// Small models slip on sums. Golem works them out exactly and gives the result to the model with the question.
const { algebra } = require('../school/algebra.cjs');
const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), BIG = { hundred: 100, thousand: 1e3, million: 1e6 }, WORD = `(?:${[...SMALL, ...TENS, ...Object.keys(BIG)].sort((a, b) => b.length - a.length).join('|')})`;
// "twenty-five" is 25, "two hundred and six" is 206.
const digits = t => t.replace(new RegExp(`\\b(a )?${WORD}(?:[ -]+(?:and )?${WORD})*\\b`, 'g'), (all, a) => {
  let sum = 0, part = a ? 1 : 0; for (const w of all.slice(a ? a.length : 0).split(/[ -]+/)) { if (w === 'and') continue; if (BIG[w]) { if (w === 'hundred') part = (part || 1) * 100; else { sum += (part || 1) * BIG[w]; part = 0; } } else { const n = SMALL.includes(w) ? SMALL.indexOf(w) : (TENS.indexOf(w) + 2) * 10; if (part && a && part === 1) return all; if (part % 10 || (part && part < 100 && n > 9)) return all; part += n; } } return String(sum + part);
});
const N = '(\\(?-?\\$?\\d*\\.?\\d+\\)?)', rule = (p, to) => [new RegExp(p, 'g'), to];
const SAY = [
  rule(`${N} ?(?:%|percent) of ${N}`, '($1/100*$2)'), rule(`${N} ?(?:%|percent) off (?:of )?${N}`, '($2-$1/100*$2)'), rule(`\\bhalf of ${N}`, '($1/2)'), rule(`\\b(?:a|one|1) (?:third|3rd) of ${N}`, '($1/3)'), rule(`\\b(?:a|one|1) quarter of ${N}`, '($1/4)'), rule(`\\b(?:double|twice) ${N}`, '(2*$1)'),
  rule(`\\bsum of ${N} and ${N}`, '($1+$2)'), rule(`\\bproduct of ${N} and ${N}`, '($1*$2)'), rule(`\\bdifference between ${N} and ${N}`, '($1-$2)'), rule(`\\badd ${N} (?:and|to) ${N}`, '($1+$2)'), rule(`\\bsubtract ${N} from ${N}`, '($2-$1)'), rule(`\\bmultiply ${N} (?:by|and|with) ${N}`, '($1*$2)'), rule(`\\bdivide ${N} by ${N}`, '($1/$2)'),
  rule(' ?\\bto the power of ', '^'), rule(' squared\\b', '^2'), rule(' cubed\\b', '^3'), rule(' ?\\bplus\\b ?', ' + '), rule(' ?\\bminus\\b ?', ' - '), rule(' ?(?:\\bmultiplied by\\b|\\btimes\\b|[\u00d7\u00b7]) ?', ' * '), rule('(\\d\\)?) ?x ?(?=\\(?\\d)', '$1 * '), rule(' ?(?:\\bdivided by\\b|\\bover\\b|[\u00f7\u2215]) ?', ' / ')
];
// Words that may stand around a sum when it is all they ask.
const FRAME = new Set('what whats is s are does do how much many make makes calculate compute work out figure tell me please can could you the answer to result of equal equals hey hi golem john so ok okay and then now it that be would whatis quick quickly math question sum a an in total altogether solve for right thanks just i want know'.split(' '));
const PART = /[(\d.][\d.+\-*/^() ]*[\d)]/g, flat = n => String(Math.round(n * 1e4) / 1e4);
// 3/4 is 0.75, and 1/3 is 1/3, about 0.3333.
function plain(v) { const m = /^(-?\d+)\/(\d+)$/.exec(v); if (!m) return { value: v, also: '' }; let d = +m[2]; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; const n = +m[1] / +m[2]; return d === 1 && flat(n * 1e4) === String(n * 1e4) ? { value: String(n), also: v } : { value: flat(n), also: v, about: true }; }
function work(sum) { const out = algebra.run({ do: 'work_out', first: sum.replace(/(?<![\d.)])(\d+) ?\^ ?(\d+)(?![\d.])/g, (all, a, b) => +b > 8 && +b * a.length < 60 ? String(BigInt(a) ** BigInt(b)) : all) }), m = /= (-?\d+(?:\/\d+)?)\.$/.exec(out); return m ? plain(m[1]) : /divides by zero/.test(out) ? { value: '', none: true } : null; }
// { sum, value, about, alone } or null. before: what they asked right before, for "and times 2?". alone: the sum is the whole question.
function worked(text, before = []) {
  const said = String(text || ''); if (said.length > 300 || !/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|\w+ty|hundred|thousand)\b/i.test(said)) return null;
  let t = digits(said.toLowerCase().replace(/[\u2212\u2013]/g, '-').replace(/\u2019/g, "'").replace(/\*\*/g, '^').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/\s+/g, ' ')); const root = /\b(?:square root of|sqrt ?\(?)|\u221a/.exec(t);
  if (root) { const m = /^ ?\(?(\d*\.?\d+)\)?/.exec(t.slice(root.index + root[0].length)); if (!m || /[a-z]/.test((t.slice(root.index + root[0].length)[m[0].length] || ''))) return null; const r = Math.sqrt(+m[1]); return { sum: `the square root of ${m[1]}`, value: flat(r), about: !Number.isInteger(r * 1e4), alone: true }; }
  const part = /\$?[\d.]+ ?(?:%|percent) (?:of|off) \$?\d*\.?\d+/.exec(t)?.[0]; for (const [p, to] of SAY) t = t.replace(p, to); t = t.replace(/\$(?=[\d.])/g, '');
  // It goes on with the last result.
  const on = /^\W*(?:(?:and|then|now|ok|okay|what about|whats?|is|that|it|'s)[ ,]+)*([+*/^-]) ?(\(?\d[\d.+\-*/^() ]*)\W*$/.exec(t.replace(/'s/g, '')); if (on && before.length) { const last = worked(before.at(-1), before.slice(0, -1)); if (last?.value && !last.about) t = `${last.value.startsWith('-') ? `(${last.value})` : last.value} ${on[1]} ${on[2]}`; }
  const all = [...t.matchAll(PART)].map(m => ({ at: m.index, end: m.index + m[0].length, sum: m[0].trim() })).filter(x => /\d\)* ?[+*/^-] ?[-(]*[\d.]/.test(x.sum) && !/[a-z]/.test(t[x.at - 1] || '') && !/^ ?[a-z](?![a-z])/.test(t.slice(x.end)) && !/^:\d/.test(t.slice(x.end)) && !/:$/.test(t.slice(0, x.at)));
  if (all.length !== 1) return null; const [x] = all, rest = (t.slice(0, x.at) + ' ' + t.slice(x.end)).match(/[a-z]+|<|>|=(?= ?-?\d)|\d+/g) || [], alone = rest.every(w => FRAME.has(w)), bare = x.sum.replace(/^\((.*)\)$/, '$1');
  // Dates, scores, ranges and phone numbers look like sums too: 12/27, 10-3, 555-1234.
  if (!/[+*^]| [-/] |^\(/.test(x.sum) && !(alone && /\b(?:what|whats|how|calculate|compute|work|figure)\b|= ?\??$/.test(t))) return null; if (!alone && !/\b(?:how much|how many|what|whats|calculate|equal|equals|is)\b|=/.test(t)) return null;
  const v = work(x.sum); if (!v) return null; return { sum: part && /^[\d.]+\/100\*[\d.]+$|^([\d.]+)-[\d.]+\/100\*\1$/.test(bare) ? part : bare.replace(/\s*([+*/])\s*/g, ' $1 ').replace(/(\d|\)) ?- ?/g, '$1 - ').replace(/\*/g, '\u00d7').replace(/ \/ /g, ' \u00f7 ').replace(/\s+/g, ' ').trim(), ...v, alone };
}
const line = w => w.none ? `Golem worked it out: ${w.sum} has no answer, because nothing can be divided by zero. Say so.` : `Golem worked it out exactly: ${w.sum} ${w.about ? 'is about' : '='} ${w.value}. ${w.alone ? 'Give them this result.' : 'Use this result.'}`;
// Is the result in the answer? 1,250 and 1250 are the same.
const told = (w, text) => w.none || new RegExp(`(^|[^\\d.])${w.value.replace(/[.\-]/g, '\\$&').replace(/^\\-/, '[-\u2212\u2013]')}(?![\\d]|\\.\\d)`).test(String(text).replace(/(\d),(?=\d{3})/g, '$1').replace(/(\.\d*?)0+(?=\D|$)/g, (all, d) => d === '.' ? '' : d)) || digits(String(text).toLowerCase()).match(/-?\d+(\.\d+)?/g)?.includes(w.value) || false;
module.exports = { worked, line, told, digits };
