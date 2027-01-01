'use strict';

const WORDS = ['adult', 'explicit', 'porn', 'pornography', 'pornographic', 'xxx', 'nsfw', 'hentai', 'nude', 'nudes', 'naked', 'erotic', 'sex', 'sexual', 'anal', 'blowjob', 'boobs', 'sex video', 'sex videos', 'sex chat'];
const SITES = ['pornhub.com', 'xvideos.com', 'xnxx.com', 'xhamster.com', 'redtube.com', 'youporn.com', 'spankbang.com', 'chaturbate.com', 'stripchat.com', 'livejasmin.com', 'cam4.com', 'onlyfans.com', 'fansly.com'];
const words = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function cleanWords(values = []) {
  return [...new Set(values.map(value => words(value)).filter(Boolean))];
}

function cleanSites(values = []) {
  return [...new Set(values.map(value => {
    const input = String(value || '').trim().replace(/^\*\./, '');
    if (!input) return '';
    let url;
    try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`); } catch { throw new Error(`That blocked website is not a valid domain: ${input}`); }
    if (url.username || url.password || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) throw new Error(`Enter only a website domain: ${input}`);
    return url.hostname.toLowerCase().replace(/\.$/, '');
  }).filter(Boolean))];
}

const hasWord = (text, word) => (` ${words(text)} `).includes(` ${word} `);
const hasSite = (host, site) => host === site || host.endsWith(`.${site}`);

function blocked(url, custom = {}, query = '') {
  let page;
  try { page = new URL(url); } catch { return null; }
  const host = page.hostname.toLowerCase().replace(/\.$/, '');
  const sites = [...SITES, ...cleanSites(custom.sites || [])];
  if (sites.some(site => hasSite(host, site))) return 'mature-site';

  const blockedWords = [...WORDS, ...cleanWords(custom.words || [])];
  const params = [...page.searchParams.values(), ...new URLSearchParams(page.hash.slice(1)).values()].join(' ');
  let pathname = page.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { /* retain a malformed encoded path as-is */ }
  const search = `${query} ${pathname} ${params}`;
  if (blockedWords.some(word => hasWord(search, word))) return 'sensitive-search';
  return null;
}

module.exports = { WORDS, SITES, cleanWords, cleanSites, blocked };
