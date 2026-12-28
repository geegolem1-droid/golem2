var flat = (s2) => String(s2 ?? "").replace(/\s+/g, " ").trim();
var NAMES = { context: "Context.dev", firecrawl: "Firecrawl" };
var HOUR = 36e5;
async function post(name, url, key, body, signal) {
  let res;
  const time = AbortSignal.timeout(45e3);
  try {
    res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "user-agent": "Athena" }, body: JSON.stringify(body), redirect: "error", signal: signal ? AbortSignal.any([signal, time]) : time });
  } catch (e2) {
    if (signal?.aborted) throw e2;
    throw new Error(time.aborted ? `${name} took too long` : `${name} cannot be reached`);
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.success !== false) return data;
  const why = { 401: "did not accept the key", 402: "has no credits left", 403: "refused the request. The key may not be allowed to search", 429: "is at its limit" }[res.status];
  throw new Error(`${name} ${why || `had a problem (${flat(data.message || data.error || res.status).slice(0, 120)})`}`);
}
var SERVICES = {
  context: {
    async search(key, base, query, { most, length, signal }) {
      const d = await post(NAMES.context, `${base || "https://api.context.dev/v1"}/search`, key, { query, limit: most, index: { id: "web", highlights: { maxCharacters: length } } }, signal);
      return { credits: d.key_metadata?.credits_consumed, results: (d.results || []).map((r2) => ({ url: r2.url, title: r2.title, text: r2.highlights?.length ? r2.highlights.join("\n") : r2.description, date: r2.published_at })) };
    },
    async read(key, base, url, { signal }) {
      const d = await post(NAMES.context, `${base || "https://api.context.dev/v1"}/web/scrape`, key, { url, formats: { markdown: true }, maxAgeMs: HOUR }, signal);
      if (!d.markdown?.data) throw new Error(`${NAMES.context} could not read that page`);
      return { credits: d.key_metadata?.credits_consumed, results: [{ url: d.url || url, title: d.metadata?.title, text: d.markdown.data }] };
    }
  },
  firecrawl: {
    async search(key, base, query, { most, pages, signal }) {
      const d = await post(NAMES.firecrawl, `${base || "https://api.firecrawl.dev/v2"}/search`, key, { query: query.slice(0, 500), limit: most, ...pages ? { scrapeOptions: { formats: ["markdown"], onlyMainContent: true, maxAge: HOUR } } : {} }, signal);
      return { credits: d.creditsUsed, results: (d.data?.web || []).map((r2) => ({ url: r2.url || r2.metadata?.sourceURL, title: r2.title || r2.metadata?.title, text: r2.markdown || r2.description })) };
    },
    async read(key, base, url, { signal }) {
      const d = await post(NAMES.firecrawl, `${base || "https://api.firecrawl.dev/v2"}/scrape`, key, { url, formats: ["markdown"], onlyMainContent: true, maxAge: HOUR }, signal);
      if (!d.data?.markdown) throw new Error(`${NAMES.firecrawl} could not read that page`);
      return { credits: d.data.metadata?.creditsUsed, results: [{ url: d.data.metadata?.sourceURL || url, title: d.data.metadata?.title, text: d.data.markdown }] };
    }
  }
};
var Search2 = class {
  // key(service) gives the saved key or ''. first() is the service to ask first. onUse(service, credits) counts.
  constructor({ key, first = () => "context", bases = {}, onUse = () => {
  } }) {
    Object.assign(this, { key, first, bases, onUse });
  }
  // The services that have a key, the one to ask first at the front.
  ready() {
    const first = this.first();
    return Object.keys(SERVICES).sort((a, b) => (b === first) - (a === first)).filter((s2) => this.key(s2));
  }
  // Asks one service, and the next one when that fails or finds nothing. turn: starts with another one, so research uses both.
  async ask(what, words, { length = 1500, turn = 0, signal, ...options } = {}) {
    const list = this.ready();
    const problems = [];
    for (let i2 = 0; i2 < list.length; i2++) {
      const s2 = list[(i2 + turn) % list.length];
      try {
        const { results, credits } = await SERVICES[s2][what](this.key(s2), this.bases[s2], words, { length, signal, ...options });
        this.onUse(s2, credits || 0);
        const found = results.filter((r2) => /^https?:\/\//.test(r2.url || "")).map((r2) => ({ url: r2.url, title: flat(r2.title), text: String(r2.text || "").trim().slice(0, length), date: r2.date || "" }));
        if (found.length) return { by: NAMES[s2], results: found };
        problems.push(`${NAMES[s2]} found nothing`);
      } catch (e2) {
        if (signal?.aborted) throw e2;
        problems.push(e2.message);
      }
    }
    throw new Error(`${problems.join(". ")}.`);
  }
  search(query, options) {
    return this.ask("search", flat(query), { most: 6, ...options });
  }
  read(url, options) {
    return this.ask("read", url, { length: 12e3, ...options });
  }
  // For Settings: does this key work? One small search.
  async check(service) {
    const { credits } = await SERVICES[service].search(this.key(service), this.bases[service], "weather", { most: 1, length: 200 });
    this.onUse(service, credits || 0);
  }
};
module.exports = { Search: Search2, NAMES };
