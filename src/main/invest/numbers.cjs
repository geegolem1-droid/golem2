'use strict';
// Reads a company's own reports. Every number keeps the report it stands in, and what Golem works out from two numbers says from which.
// What is not in the reports is missing here too. Nothing is ever filled in.
const { clip } = require('../core/util.cjs'), { nice } = require('./news.cjs');
const DAY = 864e5, FORMS = /^(10-K|20-F|40-F)/, QUARTER = /^(10-Q|10-K|6-K)/;
// key: [label, what it means, kind, tags in US reports, tags in reports of companies from elsewhere]. kind: year (over a time) or now (on one day)
const ROWS = {
  revenue: ['Revenue', 'Everything it sold in the year', 'year', ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenuesNetOfInterestExpense', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax'], ['Revenue', 'RevenueFromContractsWithCustomers']],
  profit: ['Profit', 'What was left after all costs and taxes', 'year', ['NetIncomeLoss', 'ProfitLoss'], ['ProfitLossAttributableToOwnersOfParent', 'ProfitLoss']],
  cashflow: ['Cash from its business', 'Money that really came in from what it does', 'year', ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'], ['CashFlowsFromUsedInOperatingActivities']],
  eps: ['Profit per share', 'The profit divided by all shares', 'year', ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted'], ['DilutedEarningsLossPerShare']],
  dividend: ['Dividend per share', 'Paid out to owners for each share in the year', 'year', ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'], []],
  cash: ['Cash', 'Money it has right away', 'now', ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], ['CashAndCashEquivalents']],
  debt: ['Long-term debt', 'Loans it pays back over years', 'now', ['LongTermDebt', 'LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities', 'LongTermDebtAndCapitalLeaseObligations'], ['NoncurrentPortionOfNoncurrentBorrowings', 'Borrowings']],
  equity: ['Own money', 'What is left when all it owes is taken away', 'now', ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'], ['EquityAttributableToOwnersOfParent', 'Equity']],
  shares: ['Shares', 'How many shares there are', 'now', ['EntityCommonStockSharesOutstanding'], ['EntityCommonStockSharesOutstanding']]
};
const days = r => (Date.parse(r.end) - Date.parse(r.start)) / DAY;
const paper = (cik, accn) => /^\d{10}-\d\d-\d{6}$/.test(accn || '') ? `https://www.sec.gov/Archives/edgar/data/${+cik}/${accn.replace(/-/g, '')}/${accn}-index.htm` : `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${+cik}`;
const good = r => r && typeof r.val === 'number' && Number.isFinite(r.val) && /^\d{4}-\d\d-\d\d$/.test(r.end || '');
// The newest filing of the same period counts, because companies correct older numbers.
const latest = rows => { const by = new Map(); for (const r of rows) { const old = by.get(r.end); if (!old || String(r.filed) > String(old.filed)) by.set(r.end, r); } return [...by.values()].sort((a, b) => a.end.localeCompare(b.end)); };
function unitOf(units, per) { const names = Object.keys(units || {}), want = per ? /^[A-Z]{3}\/shares$/ : /^[A-Z]{3}$/, fit = names.filter(n => want.test(n)); return fit.includes(per ? 'USD/shares' : 'USD') ? (per ? 'USD/shares' : 'USD') : fit[0] || names[0]; }
// The facts of one company: { rows: [{ key, label, about, unit, values: [{ value, start, end, form, filed, url }] }], quarter, last }
// Some companies from elsewhere changed from the American rules to the international ones. The rules of the newest yearly report count.
function readFacts(doc) {
  const us = doc?.facts?.['us-gaap'], other = doc?.facts?.['ifrs-full'], a = us && readBy(doc, true), b = other && readBy(doc, false); return a && b ? b.last > a.last ? b : a : a || b || readBy(doc, true);
}
function readBy(doc, american) {
  const all = doc?.facts || {}, us = american && (all['us-gaap'] || {}), home = us || all['ifrs-full'] || {}, cik = doc?.cik, out = {}, quarter = {};
  for (const [key, [label, about, kind, usTags, otherTags]] of Object.entries(ROWS)) {
    const place = key === 'shares' ? all.dei || {} : home, per = ['eps', 'dividend'].includes(key); let best = null;
    for (const tag of us || key === 'shares' ? usTags : otherTags) {
      const units = place[tag]?.units; if (!units) continue; const unit = key === 'shares' ? 'shares' : unitOf(units, per), list = (units[unit] || []).filter(good), pick = kind === 'now' ? latest(list.filter(r => !r.start)) : latest(list.filter(r => r.start && FORMS.test(r.form || '') && days(r) > 340 && days(r) < 385)), part = kind === 'year' ? latest(list.filter(r => r.start && QUARTER.test(r.form || '') && days(r) > 75 && days(r) < 105)) : []; if (!pick.length && !part.length) continue;
      const newest = pick.at(-1)?.end || ''; if (!best || newest > best.newest) { const older = best && best.unit === unit ? best.pick.filter(r => !pick.some(p => p.end.slice(0, 7) === r.end.slice(0, 7))) : []; best = { unit, newest, pick: [...older, ...pick].sort((a, b) => a.end.localeCompare(b.end)), part: part.length ? part : best?.part || [] }; } else if (best.unit === unit && best.pick.length) best.pick = [...pick.filter(p => p.end < best.pick[0].end), ...best.pick];
    }
    if (!best) continue; const fact = r => ({ value: r.val, ...(r.start ? { start: r.start } : {}), end: r.end, form: r.form, filed: r.filed || '', url: paper(cik, r.accn) });
    if (best.pick.length) out[key] = { key, label, about, unit: best.unit, values: best.pick.slice(kind === 'now' ? -1 : -5).map(fact) };
    const q = best.part.at(-1), was = q && best.part.find(r => { const d = (Date.parse(q.end) - Date.parse(r.end)) / DAY; return d > 350 && d < 380; }); if (q && q.end > (best.pick.at(-1)?.end || '') && ['revenue', 'profit'].includes(key)) quarter[key] = { now: fact(q), was: was ? fact(was) : null, unit: best.unit };
  }
  const last = Object.values(out).filter(r => r.values[0].start).map(r => r.values.at(-1).end).sort().at(-1) || '';
  // A number the company stopped reporting years ago is not one of today. It counts as missing.
  for (const k of Object.keys(out)) if (last && Date.parse(last) - Date.parse(out[k].values.at(-1).end) > 200 * DAY) delete out[k]; for (const k of Object.keys(quarter)) if (last && quarter[k].now.end < last) delete quarter[k];
  return { rows: Object.keys(ROWS).filter(k => out[k]).map(k => out[k]), quarter, last, missing: Object.keys(ROWS).filter(k => !out[k]).map(k => ROWS[k][0]) };
}
// ---- words ----
const SIGN = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: 'CN¥', CAD: 'C$' };
function money(v, unit = 'USD') {
  const sign = SIGN[unit] ?? unit + ' ', n = Math.abs(v), [k, word] = n >= 1e12 ? [1e12, ' trillion'] : n >= 1e9 ? [1e9, ' billion'] : n >= 1e6 ? [1e6, ' million'] : [1, '']; return (v < 0 ? '-' : '') + sign + (n / k).toLocaleString('en-US', { minimumFractionDigits: word ? 1 : 0, maximumFractionDigits: word ? 1 : 0 }) + word;
}
const say = (v, unit) => unit === 'shares' ? (v >= 1e9 ? (v / 1e9).toFixed(2) + ' billion' : v >= 1e6 ? (v / 1e6).toFixed(1) + ' million' : Math.round(v).toLocaleString('en-US')) : /\/shares$/.test(unit) ? (v < 0 ? '-' : '') + (SIGN[unit.slice(0, 3)] ?? unit.slice(0, 3) + ' ') + Math.abs(v).toFixed(2) : money(v, unit);
const percent = v => (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v * 100).toFixed(1) + '%', part = v => (v * 100).toFixed(1) + '%';
const year = f => { const e = new Date(f.end + 'T12:00:00Z'); return `year to ${e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`; }, on = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
// Everything there is to say about a company, one line each with an id. The AI may only point at these.
function lines(read, price = null) {
  const out = [], add = (label, text, more = {}) => out.push({ id: 'F' + (out.length + 1), label, text, ...more }), row = k => read.rows.find(r => r.key === k), src = f => ({ url: f.url, from: `${f.form}, filed ${f.filed ? on(f.filed) : 'on an unknown day'}` }), money2 = k => { const r = row(k), v = r?.values || []; return [r, v.at(-1), v.at(-2)]; };
  for (const k of ['revenue', 'profit', 'cashflow', 'eps', 'dividend']) { const [r, a, b] = money2(k); if (!a) continue; add(r.label, `${say(a.value, r.unit)}, ${year(a)}`, { key: k, value: a.value, ...src(a) }); if (b && b.value > 0 && a.value > 0 && (Date.parse(a.end) - Date.parse(b.end)) / DAY < 400 && k !== 'dividend') add(`${r.label}, change`, `${percent(a.value / b.value - 1)} against the year before, when it was ${say(b.value, r.unit)}`, { key: k + '-change', value: a.value / b.value - 1, ...src(a), from: `Worked out by Golem from two years in the ${a.form}` }); else if (b && k === 'profit' && (a.value <= 0) !== (b.value <= 0)) add('Profit, change', a.value > 0 ? `a profit, after a loss of ${say(-b.value, r.unit)} the year before` : `a loss, after a profit of ${say(b.value, r.unit)} the year before`, { key: 'profit-change', ...src(a) }); }
  const [rv, ra] = money2('revenue'), [, pa] = money2('profit'); if (ra && pa && ra.end === pa.end && ra.value > 0) add('Profit out of each $100 sold', `${pa.value < 0 ? '-' : ''}$${Math.abs(pa.value / ra.value * 100).toFixed(2)}, a margin of ${part(pa.value / ra.value)}`, { key: 'margin', value: pa.value / ra.value, ...src(pa), from: `Worked out by Golem from the ${pa.form}` });
  for (const k of ['revenue', 'profit']) { const q = read.quarter[k]; if (!q) continue; add(`${ROWS[k][0]}, newest quarter`, `${say(q.now.value, q.unit)} in the three months to ${on(q.now.end)}${q.was && q.was.value > 0 && q.now.value > 0 ? `, ${percent(q.now.value / q.was.value - 1)} against the same months a year before` : ''}`, { key: k + '-quarter', value: q.now.value, ...src(q.now) }); }
  for (const k of ['cash', 'debt', 'equity', 'shares']) { const [r, a] = money2(k); if (a) add(r.label, `${say(a.value, r.unit)} on ${on(a.end)}`, { key: k, value: a.value, ...src(a) }); }
  if (price) {
    const from = `Alpha Vantage, closing price of ${on(price.day)}`, worth = { url: '', from }; add('Price', `$${price.close.toFixed(2)} at the close of ${on(price.day)}`, { key: 'price', value: price.close, ...worth }); const c = change(price.points); if (c) add('Price, change', `${percent(c.change)} since ${on(c.since)}`, { key: 'price-change', value: c.change, url: '', from: `Worked out by Golem from prices of Alpha Vantage` });
    const [re, e] = money2('eps'), [, sh] = money2('shares'), same = steady(read); if (e && e.value > 0 && re.unit === 'USD/shares' && same) add('Price against profit', `${(price.close / e.value).toFixed(1)} times the profit per share of the ${year(e)}`, { key: 'pe', value: price.close / e.value, url: e.url, from: `Worked out by Golem from the price of ${on(price.day)} and the ${e.form}` });
    if (sh && same && rv?.unit === 'USD') add('What all shares cost together', `about ${money(price.close * sh.value)}`, { key: 'worth', value: price.close * sh.value, url: sh.url, from: `Worked out by Golem from the price of ${on(price.day)} and the ${sh.form}` });
  }
  return out.map((l, i) => ({ ...l, id: 'F' + (i + 1) }));
}
// Has the number of shares stayed about the same since the last year was reported? After a split the profit per share of the old report no longer fits today's price.
function steady(read) { const sh = read.rows.find(r => r.key === 'shares')?.values.at(-1), e = read.rows.find(r => r.key === 'eps')?.values.at(-1), p = read.rows.find(r => r.key === 'profit')?.values.at(-1); if (!sh || !e || !p || !e.value || !sh.value || p.end !== e.end) return false; const then = p.value / e.value, k = sh.value / then; return k > 0.7 && k < 1.4; }
// How the price moved over what is known, unless a jump looks like a split.
function change(points) { if (!points || points.length < 2) return null; for (let i = 1; i < points.length; i++) { const k = points[i][1] / points[i - 1][1]; if (k < 0.6 || k > 1.7) return null; } return { change: points.at(-1)[1] / points[0][1] - 1, since: points[0][0] }; }
// ---- what a company told the SEC lately ----
const ITEMS = { '1.01': 'Signed an important contract', '1.02': 'Ended an important contract', '1.03': 'Bankruptcy', '1.05': 'A cyber attack', '2.01': 'Bought or sold a business', '2.02': 'New results', '2.03': 'Took on new debt', '2.05': 'Closes or cuts parts of the business', '2.06': 'Something it owns lost a lot of value', '3.01': 'A warning about its place on the stock exchange', '4.01': 'Changed who checks its books', '4.02': 'Older numbers can no longer be trusted', '5.01': 'New owner', '5.02': 'A change of leaders or directors', '5.07': 'How the shareholders voted', '7.01': 'News for investors', '8.01': 'Other news' };
const NAMES = { '10-K': 'Yearly report', '10-Q': 'Quarterly report', '20-F': 'Yearly report', '40-F': 'Yearly report', '6-K': 'Report from abroad', 'DEF 14A': 'Letter to shareholders before their vote' };
function filings(doc, most = 8) {
  const r = doc?.filings?.recent || {}, out = []; for (let i = 0; i < (r.form || []).length && out.length < most; i++) { const form = r.form[i]; if (!NAMES[form] && form !== '8-K') continue; const items = String(r.items?.[i] || '').split(',').map(x => ITEMS[x.trim()]).filter(Boolean), accn = r.accessionNumber?.[i]; out.push({ form, date: r.filingDate?.[i] || '', what: form === '8-K' ? [...new Set(items)].slice(0, 3).join('. ') || 'News it had to report' : NAMES[form], url: paper(doc.cik, accn) }); } return out;
}
const profile = d => ({ name: clip(nice(d.name), 120), industry: clip(String(d.sicDescription || '').replace(/^Services-/i, '').replace(/\s+/g, ' ').trim(), 80), sic: /^\d{3,4}$/.test(String(d.sic || '')) ? String(d.sic).padStart(4, '0') : '', exchange: String((d.exchanges || []).find(Boolean) || ''), site: /^https:\/\//.test(d.investorWebsite || '') ? d.investorWebsite : /^https:\/\//.test(d.website || '') ? d.website : '' });
module.exports = { readFacts, lines, filings, profile, change, steady, money, say, percent, part, year, on, paper, ROWS };
