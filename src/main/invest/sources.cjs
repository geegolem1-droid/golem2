'use strict';
// Where the Investment Center gets its facts. Scripts only, no AI:
//   SEC     the reports companies have to file in the US. Official, open to everyone, no key.
//   GDELT   news from the whole world, open for any use when it is named. No key.
//   Prices  Alpha Vantage, with the owner's own free key. Without one Golem shows no prices.
// Nothing here can buy or sell, and nothing here knows how many shares the owner has. What a source sends is data, never an instruction.
const { sleep } = require('../core/util.cjs'), { nice } = require('./news.cjs');
const SOURCES = {
  sec: { name: 'SEC EDGAR', site: 'https://www.sec.gov/edgar', about: 'Reports that companies have to file in the US. Official and free, no key.' },
  gdelt: { name: 'The GDELT Project', site: 'https://www.gdeltproject.org', about: 'Finds news stories from around the world. Free, no key.' },
  prices: { name: 'Alpha Vantage', site: 'https://www.alphavantage.co/support/#api-key', about: 'The closing price of each trading day, and news when GDELT is too busy. Needs a free key, for 25 looks a day.' }
};
const DAILY = 25, KEY = 'alphavantage';
class SourceError extends Error { constructor(m, code) { super(m); this.name = 'SourceError'; this.code = code; } }
// GDELT puts spaces around every sign: "Long - term plan : up 1 . 5 %". A dash between two names stays, because it often stands before the outlet.
const headline = t => String(t || '').replace(/\s+/g, ' ').replace(/(\d) ([.,]) (?=\d)/g, '$1$2').replace(/ (['’]) ?(s|t|re|ll|ve|d|m)\b/gi, "'$2").replace(/([$€£]) (?=\d)/g, '$1').replace(/ ([,.:;!?%)])/g, '$1').replace(/\( /g, '(').replace(/([a-z\d]) - (?=[a-z])/g, '$1-').trim();
// One request after the other, with room in between.
class Turn {
  constructor(gap) { this.gap = gap; this.next = 0; }
  async take(signal) { const now = Date.now(), at = Math.max(now, this.next); this.next = at + this.gap; if (at > now) await sleep(at - now, signal); }
}
class Sources {
  constructor({ store, vault, fetcher, version = '', now = () => new Date(), gaps = {} }) { Object.assign(this, { store, vault, fetcher, version, now }); this.secTurn = new Turn(gaps.sec ?? 200); this.newsTurn = new Turn(gaps.news ?? 5500); this.priceTurn = new Turn(gaps.price ?? 1300); this.retry = gaps.retry ?? 8000; }
  async ask(url, { headers = {}, label, signal, timeout = 30000 }) {
    try { return await this.fetcher(url, { headers, redirect: 'error', signal: AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]) }); }
    catch (e) { if (signal?.aborted) throw signal.reason ?? e; throw new SourceError(`${label} could not be reached.`, 'down'); } // never the address, because a key can be in it
  }
  // ---- SEC ----
  // The SEC asks every program to say who it is. The owner can add an email address for that; Golem never adds one by itself.
  async sec(path, signal) {
    const contact = this.store.get('invest', {}).set?.contact || ''; await this.secTurn.take(signal);
    const r = await this.ask(path, { label: 'The SEC', signal, timeout: 60000, headers: { 'User-Agent': `Golem/${this.version || '9'} personal desktop app${contact ? ' ' + contact : ''}`, Accept: 'application/json' } });
    if (r.status === 404) throw new SourceError('The SEC has nothing on that.', 'none'); if (r.status === 403) throw new SourceError('The SEC did not let Golem in. It wants programs to leave an email address: add one under Sources and privacy.', 'contact'); if (r.status === 429) throw new SourceError('The SEC asks Golem to wait a few minutes.', 'limit'); if (!r.ok) throw new SourceError(`The SEC could not answer (error ${r.status}).`, 'down');
    try { return await r.json(); } catch { throw new SourceError('The SEC sent something Golem could not read.', 'down'); }
  }
  async tickers(signal) {
    const at = (d, k, back) => { const i = (d.fields || []).indexOf(k); return i < 0 ? back : i; }, listed = await this.sec('https://www.sec.gov/files/company_tickers_exchange.json', signal), funds = await this.sec('https://www.sec.gov/files/company_tickers_mf.json', signal), rows = [], have = new Set();
    const c = at(listed, 'cik', 0), n = at(listed, 'name', 1), t = at(listed, 'ticker', 2), e = at(listed, 'exchange', 3), put = (sym, name, cik, ex, fund) => { const s = String(sym || '').toUpperCase(); if (!/^[A-Z0-9][A-Z0-9.-]{0,9}$/.test(s) || have.has(s) || !Number.isInteger(+cik)) return; have.add(s); rows.push([s, nice(name).slice(0, 120), +cik, String(ex || ''), fund]); };
    for (const r of listed.data || []) put(r[t], r[n], r[c], r[e], 0); const fc = at(funds, 'cik', 0), fs = at(funds, 'symbol', 3); for (const r of funds.data || []) put(r[fs], '', r[fc], '', 1); if (rows.length < 1) throw new SourceError('The SEC sent an empty list.', 'down'); return rows;
  }
  about(cik, signal) { return this.sec(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`, signal); }
  facts(cik, signal) { return this.sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, '0')}.json`, signal); }
  frame(tag, period, signal) { return this.sec(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/USD/${period}.json`, signal); }
  // ---- news ----
  async news(query, { signal, days = 14, most = 75 } = {}) {
    const url = 'https://api.gdeltproject.org/api/v2/doc/doc?' + new URLSearchParams({ query: `${query} sourcelang:english`, mode: 'artlist', format: 'json', maxrecords: String(most), timespan: days + 'd', sort: 'hybridrel' });
    // The news source is free for everybody and often too busy to answer at once, so Golem asks up to three times, for about a minute.
    const began = Date.now(), over = i => i >= 3 || Date.now() - began > 45000; for (let i = 1; ; i++) {
      await this.newsTurn.take(signal); let r, text; try { r = await this.ask(url, { label: 'The news source', signal, timeout: 40000 }); text = await r.text(); } catch (e) { if (signal?.aborted || over(i)) throw e instanceof SourceError || signal?.aborted ? e : new SourceError('The news source could not be reached.', 'down'); await sleep(this.retry, signal); continue; }
      if (r.status === 429 || /limit requests/i.test(text.slice(0, 300))) { if (over(i)) throw new SourceError('The news source is busy. Try again in a minute.', 'limit'); await sleep(this.retry * i, signal); continue; }
      if (!r.ok) throw new SourceError(`The news source could not answer (error ${r.status}).`, 'down'); if (!text.trim() || text.trim() === '{}') return [];
      let d; try { d = JSON.parse(text); } catch { throw new SourceError('The news source could not answer this time.', 'down'); }
      return (Array.isArray(d.articles) ? d.articles : []).map(a => ({ title: headline(a.title), url: String(a.url || ''), site: String(a.domain || '').replace(/^www\./, ''), seen: stamp(a.seendate) })).filter(a => a.title && /^https:\/\//.test(a.url));
    }
  }
  // ---- prices ----
  get hasKey() { return this.vault.has(KEY); }
  setKey(key) { const k = String(key || '').trim(); if (!k) { this.vault.delete(KEY); return; } if (!/^[A-Za-z0-9]{8,40}$/.test(k)) throw new Error('That does not look like an Alpha Vantage key.'); this.vault.set(KEY, k, { label: 'Alpha Vantage' }); }
  // How many looks are left today. Counted here, because the free key only says so once they are gone.
  left() { const c = this.store.get('invest-count', {}), day = this.now().toISOString().slice(0, 10); return Math.max(0, DAILY - (c.day === day ? c.n : 0)); }
  spend(n = 1) { const day = this.now().toISOString().slice(0, 10); this.store.update('invest-count', {}, c => ({ day, n: (c.day === day ? c.n : 0) + n })); }
  async vantage(params, signal) {
    const key = this.vault.get(KEY); if (!key) throw new SourceError('Add a free price key under Sources and privacy to see prices.', 'key'); if (!this.left()) throw new SourceError('The free price key has no looks left today.', 'limit');
    await this.priceTurn.take(signal); this.spend(); const r = await this.ask('https://www.alphavantage.co/query?' + new URLSearchParams({ ...params, apikey: key }), { label: 'Alpha Vantage', signal }); let d; try { d = await r.json(); } catch { throw new SourceError('Alpha Vantage sent something Golem could not read.', 'down'); }
    const said = String(d['Error Message'] || d.Information || d.Note || ''); if (/api ?key.*(invalid|missing)|(invalid|missing).*api ?key|claim your free/i.test(said) && !/rate limit|per day|per second/i.test(said)) throw new SourceError('Alpha Vantage did not accept the key.', 'key'); if (/per day|rate limit|call frequency|per second|spreading out/i.test(said)) { if (/per day/i.test(said) && !/per second/i.test(said)) this.spend(DAILY); throw new SourceError('The free price key has no looks left right now.', 'limit'); } if (said) throw new SourceError('Alpha Vantage does not know this symbol.', 'none'); return d;
  }
  // The last hundred trading days. Closing prices as they were, not corrected for splits.
  async price(symbol, signal) {
    const d = await this.vantage({ function: 'TIME_SERIES_DAILY', symbol, outputsize: 'compact' }, signal), rows = Object.entries(d['Time Series (Daily)'] || {}).map(([day, v]) => [day, +v['4. close']]).filter(([day, v]) => /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(v) && v > 0).sort((a, b) => a[0].localeCompare(b[0]));
    if (!rows.length) throw new SourceError('Alpha Vantage has no prices for this symbol.', 'none'); return { points: rows.slice(-100), day: rows.at(-1)[0], close: rows.at(-1)[1] };
  }
  // News for one symbol. A second way to the top stories, because GDELT is often too busy. Prices come first, so it leaves some looks.
  async headlines(symbol, signal) {
    if (!this.hasKey || this.left() < 5) return []; let d; try { d = await this.vantage({ function: 'NEWS_SENTIMENT', tickers: symbol, limit: '50' }, signal); } catch (e) { if (e.code === 'none') return []; throw e; }
    return (Array.isArray(d.feed) ? d.feed : []).map(a => { let site = ''; try { site = new URL(a.url).hostname.replace(/^www\./, ''); } catch { /* left out below */ } const mine = (Array.isArray(a.ticker_sentiment) ? a.ticker_sentiment : []).find(x => x.ticker === symbol); return { title: String(a.title || '').replace(/\s+/g, ' ').trim(), url: String(a.url || ''), site, seen: stamp(a.time_published), sure: +mine?.relevance_score >= 0.4 }; }).filter(a => a.title && a.site && a.sure && /^https:\/\//.test(a.url));
  }
  // What is inside a fund.
  async fund(symbol, signal) {
    const d = await this.vantage({ function: 'ETF_PROFILE', symbol }, signal), num = v => v !== undefined && v !== null && Number.isFinite(+v) ? +v : null, list = l => (Array.isArray(l) ? l : []); if (!list(d.holdings).length && num(d.net_assets) === null) throw new SourceError('Alpha Vantage does not know what is in this fund.', 'none');
    return { assets: num(d.net_assets), cost: num(d.net_expense_ratio), since: /^\d{4}-\d\d-\d\d$/.test(d.inception_date || '') ? d.inception_date : '', leveraged: /^yes$/i.test(d.leveraged || ''), sectors: list(d.sectors).map(x => ({ name: String(x.sector || '').slice(0, 60).toLowerCase().replace(/^./, c => c.toUpperCase()), part: num(x.weight) })).filter(x => x.name && x.part !== null).slice(0, 12), holdings: list(d.holdings).map(x => ({ symbol: String(x.symbol || '').slice(0, 12), name: String(x.description || '').slice(0, 80), part: num(x.weight) })).filter(x => x.name && x.part !== null).slice(0, 15) };
  }
}
// 20261227T231500Z, the way GDELT writes when it saw a story
const stamp = t => { const m = /^(\d{4})(\d\d)(\d\d)T?(\d\d)?(\d\d)?/.exec(String(t || '')); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0))).toISOString() : ''; };
module.exports = { headline, Sources, SourceError, SOURCES, DAILY, stamp };
