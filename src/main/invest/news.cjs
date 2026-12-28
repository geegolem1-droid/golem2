'use strict';
// Which stories are the top ones: they have to be about the company, many outlets carry them, and they are new. No AI decides this.
const { similarity } = require('../knowledge/search.cjs'), { clip } = require('../core/util.cjs');
const LEGAL = /[,.]?\s+(inc|incorporated|corp|corporation|co|company|companies|ltd|limited|plc|llc|lp|l\.p|sa|s\.a|nv|n\.v|se|ag|ab|asa|spa|holdings?|group|trust|the|de|new|class [a-c]|\/[a-z]{2,3}\/?)\.?$/i, COMMON = new Set('the of and for american america united states national international general first new global one energy health home block target gap ball visa square unity match snap'.split(' '));
// "WHITFIELD ROBOTICS HOLDINGS, INC." becomes "Whitfield Robotics"
function shortName(name) { let n = String(name || '').replace(/\s+/g, ' ').replace(/\s*\/[A-Z]{2,3}\/?$/, '').replace(/\.com\b/i, '').trim(); for (let i = 0; i < 5 && LEGAL.test(n) && n.replace(LEGAL, '').trim().length > 1; i++) n = n.replace(LEGAL, '').trim(); n = n.replace(/^the\s+/i, '').replace(/[,&]\s*$/, '').trim(); return n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s&-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : n; }
// The name to show: "WHITFIELD ROBOTICS HOLDINGS, INC." becomes "Whitfield Robotics Holdings, Inc.". Short words stay as they are, because KLA or AT&T are no words.
const SMALL = /^(inc|co|the|of|and|new|ltd|for|sa|gas|oil|bio|air|car|net|sun|sea|one|six|us)$/i;
function nice(name) { const n = String(name || '').replace(/\s+/g, ' ').replace(/\s*\/([A-Z]{2,3}\/?)?$/, '').trim(); if (n !== n.toUpperCase()) return n; return n.replace(/[A-Z0-9&.'’]+/g, (w, at) => { const bare = w.replace(/[.']/g, ''); return w.includes('&') || (bare.length < 4 && !SMALL.test(bare)) || !/[AEIOUY]/.test(bare) && !/^(LTD|CORP)$/.test(bare) || bare === 'US' ? w : at && /^(of|and|the|for)$/i.test(w) ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase(); }); }
const plain = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, ''), words = t => plain(t).split(/[^a-z0-9]+/).filter(Boolean), safe = t => String(t).replace(/["()]/g, ' ').replace(/\s+/g, ' ').trim();
// A one-word name such as Block or Target means many other things too, so it needs a word about business beside it.
// "Ford Motor" is just Ford in most headlines. These second words say nothing about which company it is.
const PLAIN = new Set('motor motors technology technologies platforms pharmaceuticals laboratories stores brands systems therapeutics software entertainment'.split(' ')), MANY = new Set(['ford', 'delta', 'dollar', 'best', 'live']);
const BUSINESS = /\b(stocks?|shares|earnings|ceo|investors?|revenue|quarter|profit|sales|deal|company|recalls?|plants?|factory|workers|unveils?|launch\w*|lawsuit|sues?|jobs|market|dividend)\b/i;
// What headlines call some companies whose full name nobody uses.
const ALSO = { DIS: 'Disney', JPM: 'JPMorgan', AMD: 'AMD', IBM: 'IBM', GOOGL: 'Google', GOOG: 'Google', TSM: 'TSMC', PG: 'P&G', HD: 'Home Depot', LLY: 'Lilly', JNJ: 'J&J', BAC: 'BofA', UPS: 'UPS' };
const keys = own => { const n = words(shortName(own.name)); return n.length > 1 && (COMMON.has(n[0]) || (!COMMON.has(n[1]) && !PLAIN.has(n[1]))) ? n.slice(0, 2) : n.slice(0, 1); };
function query(own) {
  if (own.kind === 'fund') return `"${own.symbol} ETF"`; const name = shortName(own.name), k = keys(own), also = ALSO[own.symbol], n = k.length < 2 && words(name).length > 1 ? name.split(/\s+/)[0] : name, one = words(n).length < 2;
  if (also) return `("${safe(name)}" OR "${safe(also)}")`; if (n.length < 4) return `("${safe(n)} company" OR "${safe(n)} stock" OR "${safe(n)} shares" OR "${safe(own.name)}")`; // GDELT refuses very short words
  return (/^\w+$/.test(safe(n)) ? safe(n) : `"${safe(n)}"`) + (one ? ' (stock OR shares OR earnings OR investors OR CEO OR revenue)' : '');
}
function about(own, title) {
  const t = ' ' + words(title).join(' ') + ' ', sym = own.symbol.toLowerCase(), bySym = new RegExp(`(\\(|\\b(NYSE|NASDAQ|Nasdaq)\\s*:\\s*|\\$)${own.symbol.replace(/[.-]/g, '[.-]')}\\b`).test(title); if (bySym) return true; if (own.kind === 'fund') return t.includes(` ${sym} `);
  const also = ALSO[own.symbol]; if (also && t.includes(` ${words(also).join(' ')} `)) return true;
  const k = keys(own); if (!k.length || !k.every(w => t.includes(` ${w} `) || t.includes(` ${w}s `))) return false; return k.length > 1 || !(COMMON.has(k[0]) || MANY.has(k[0]) || k[0].length < 3) || BUSINESS.test(title);
}
const BIG = new Set('reuters.com apnews.com cnbc.com wsj.com bloomberg.com ft.com nytimes.com washingtonpost.com bbc.com bbc.co.uk cnn.com marketwatch.com barrons.com axios.com npr.org theverge.com techcrunch.com arstechnica.com wired.com forbes.com fortune.com businessinsider.com usatoday.com latimes.com theguardian.com finance.yahoo.com investors.com economist.com abcnews.go.com cbsnews.com nbcnews.com politico.com sec.gov'.split(' '));
// Pages that a program writes about every tiny change of who holds what. They bury the real news.
const MILL = /\b(shares|stake|position|holdings?|stock)\b.{0,60}\b(sold|bought|acquired|purchased|trimmed|lowered|raised|boosted|increased|decreased|reduced|cut|lifted|held)\b.{0,20}\bby\b|\b(buys|sells|acquires|trims|boosts|grows|cuts|raises|lowers|invests|takes)\b.{0,40}\b(shares|stake|position|holdings?)\b|\bmoving average\b|\bshort interest\b|\bprice target (raised|cut|lowered) (to|by)\b|\bhere'?s (how much|why) you\b|\bstocks? to buy\b|\bclass action\b|\bdeadline alert\b|\binvestor alert\b|\blead plaintiff\b|\b(better|best|good|smart|screaming|no-brainer) (\w+ )?(buy|stocks?)\b|\bshould you (buy|sell|invest)\b|\breasons? to (buy|sell)\b|\bif you('d| had)? invested\b|\bprice prediction\b|\bmillionaire|\bwhat would \$|\blook like after\b|\breturn i expect\b|\bwhere will\b.{0,60}\bbe in\b/i;
const HARD = /\b(earnings|results|revenue|profit|guidance|forecast|ceo|cfo|merger|acquir\w*|acquisition|deal|lawsuit|sues?|court|antitrust|recall|layoffs?|job cuts|strike|launch\w*|unveil\w*|dividend|buyback|split|bankrupt\w*|investigation|breach|hack\w*|tariffs?|approval|fda|contract)\b/i;
// "Coca - Cola" in a headline becomes "Coca-Cola" again when the company writes itself in two words that stand together.
const joined = (own, title) => { const n = shortName(own.name).split(/[\s-]+/); return n.length < 2 ? title : title.replace(new RegExp(`\\b(${n.slice(0, -1).map(w => w.replace(/[^\w]/g, '')).filter(Boolean).join('|') || 'x^'}) - (${n.slice(1).map(w => w.replace(/[^\w]/g, '')).filter(Boolean).join('|') || 'x^'})\\b`, 'gi'), '$1-$2'); };
function top(own, rows, { now = Date.now(), most = 6 } = {}) {
  const groups = []; for (const r of rows) { if (!r.sure && !about(own, r.title)) continue; const g = groups.find(x => x.some(y => y.url === r.url || similarity(plain(y.title), plain(r.title)) > 0.55)); if (g) { if (!g.some(y => y.url === r.url)) g.push(r); } else groups.push([r]); }
  return groups.map(g => {
    const sites = new Set(g.map(x => x.site)), best = [...g].sort((a, b) => BIG.has(b.site) - BIG.has(a.site) || String(b.seen).localeCompare(String(a.seen)))[0], when = g.map(x => x.seen).filter(Boolean).sort().at(-1) || '', old = when ? (now - Date.parse(when)) / 864e5 : 7;
    return { title: clip(joined(own, best.title), 220), url: best.url, site: best.site, seen: when, outlets: sites.size, score: Math.min(4, Math.log2(sites.size + 1)) * 2 + (BIG.has(best.site) ? 3 : 0) + (HARD.test(best.title) ? 2 : 0) - (MILL.test(best.title) ? 6 : 0) - Math.min(5, old * 0.35) };
  }).sort((a, b) => b.score - a.score).filter((x, i) => i < 2 || x.score > -2).slice(0, most).map(({ score, ...x }) => x);
}
module.exports = { nice, shortName, query, about, top, plain, words };
