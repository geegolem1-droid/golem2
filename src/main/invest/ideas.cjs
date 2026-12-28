'use strict';
// Finds other companies to look at. First a script sifts every company that files reports in the US, with the same few rules for all of them.
// Only the handful that is left goes to the AI, which explains them. Price plays no part in it, and the page says so.
const YEARS_LATE = 105; // days after New Year until most yearly reports are in
const TAGS = { revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax'], profit: ['NetIncomeLoss'], cash: ['NetCashProvidedByUsedInOperatingActivities'] };
const LOOKS = { steady: { name: 'Steady', about: 'Earns well, and sold more two years in a row' }, growing: { name: 'Growing fast', about: 'Sold at least 15% more, two years in a row' } }, KINDS = { any: 'Any industry', similar: 'Like what I own', different: 'Something different' };
const LEAST = 1e9;
function lastYear(now) { const y = now.getFullYear(), day = (now - new Date(y, 0, 1)) / 864e5; return day > YEARS_LATE ? y - 1 : y - 2; }
// Nine lists of the SEC, one number for every company: three years of revenue, two of profit, one of cash.
async function frames(sources, year, { signal, onStep = () => {} } = {}) {
  const by = new Map(), all = [...[0, 1, 2].flatMap(b => TAGS.revenue.map(t => ['r' + b, t, year - b])), ...[0, 1].map(b => ['p' + b, TAGS.profit[0], year - b]), ['c0', TAGS.cash[0], year]]; let n = 0;
  for (const [key, tag, y] of all) { onStep(`Reading what companies reported, ${++n} of ${all.length}`); let d; try { d = await sources.frame(tag, 'CY' + y, signal); } catch (e) { if (e.code === 'none') continue; throw e; } for (const r of d.data || []) { if (!Number.isInteger(r.cik) || !Number.isFinite(r.val)) continue; const x = by.get(r.cik) || {}; x[key] = key[0] === 'r' ? Math.max(x[key] ?? -Infinity, r.val) : r.val; if (key === 'r0') x.end = r.end; by.set(r.cik, x); } } return by;
}
// rows: [symbol, name, cik, exchange, fund]. Gives the companies that pass, best first.
function sift(by, rows, look) {
  const out = [], seen = new Set(); let all = 0; for (const [symbol, name, cik, ex, fund] of rows) {
    if (fund || seen.has(cik) || !/^(nasdaq|nyse)$/i.test(ex) || /-/.test(symbol)) continue; const x = by.get(cik); if (!x) continue; seen.add(cik); if (![x.r0, x.r1, x.r2, x.p0, x.p1].every(Number.isFinite)) continue; all++;
    const g1 = x.r0 / x.r1 - 1, g2 = x.r1 / x.r2 - 1, margin = x.p0 / x.r0; if (x.r0 < LEAST || x.r1 <= 0 || x.r2 <= 0 || x.p0 <= 0 || x.p1 <= 0 || !(x.c0 > 0) || margin > 0.7 || g1 > 1.5 || g2 > 1.5) continue; // a sale of a business or a merger makes numbers that say nothing about next year
    const low = Math.min(g1, g2); if (look === 'growing' ? low < 0.15 : low < 0.02 || margin < 0.08 || x.p0 < x.p1 * 0.95) continue;
    out.push({ symbol, name, cik, g1, g2, margin, score: look === 'growing' ? Math.min(low, 0.6) * 100 + Math.min(margin, 0.3) * 60 : Math.min(margin, 0.35) * 100 + Math.min(low, 0.15) * 200 + (x.c0 > x.p0 ? 5 : 0) + Math.min(5, Math.log10(x.r0 / LEAST) * 3) });
  }
  return { list: out.sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol)), all };
}
const branch = sic => String(sic || '').slice(0, 2);
// Picks a few of them, not all from one industry. sicOf asks the SEC for one company at a time, so it stops as soon as there are enough.
async function choose(list, { kind = 'any', owned = [], skip = new Set(), sicOf, most = 5, looks = 45, signal, onStep = () => {} }) {
  const mine = new Set(owned.map(branch).filter(Boolean)), out = [], per = new Map(); let n = 0; for (const c of list) {
    if (out.length >= most || n >= looks) break; signal?.throwIfAborted?.(); if (skip.has(c.symbol)) continue; n++; onStep(`Sorting them by industry, ${n}`); let p; try { p = await sicOf(c); } catch (e) { if (signal?.aborted || ['limit', 'contact', 'down'].includes(e.code)) throw e; continue; }
    const b = branch(p.sic), same = mine.has(b); if (!b || (kind === 'similar' && !same) || (kind === 'different' && same)) continue; if ((per.get(b) || 0) >= (kind === 'similar' ? most : 1)) continue; per.set(b, (per.get(b) || 0) + 1); out.push({ ...c, name: p.name || c.name, sic: p.sic, industry: p.industry, same });
  } return out;
}
const rule = (look, year) => `Golem went through the yearly reports of ${year} and the two years before. It kept companies on the New York Stock Exchange and Nasdaq that sold for at least $1 billion, made a profit in both years, brought in cash, and ${look === 'growing' ? 'sold at least 15% more, two years in a row' : 'sold at least 2% more two years in a row, kept at least $8 of every $100 as profit, and earned about as much as the year before or more'}.`;
module.exports = { frames, sift, choose, lastYear, rule, branch, LOOKS, KINDS };
