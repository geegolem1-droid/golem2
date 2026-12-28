'use strict';
// A pretend Crew for automated tests: a small app that starts the way the owner's own app does and asks a pretend Gemini.
// Not the real one: only what Golem's count touches is the same, namely its folders, how main.js begins, and how it asks an AI.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), { spawn } = require('node:child_process');
const MAIN = `'use strict';
// Starts Poseidon, or shows the page of the copy that is already running.
const fs = require('node:fs');
const path = require('node:path');
const { Store } = require('./store');

async function main() {
  const store = new Store();
  if (process.argv[2] === 'send') return;
  const { Ai } = require('./ai');
  const ai = new Ai({ settings: () => store.settings });
  for (const text of process.argv.slice(2)) await ai.next('smart', { text }).catch((e) => console.log(e.message));
  await new Promise((r) => setTimeout(r, 50));
  process.exit(0);
}
main();
`;
const STORE = `'use strict';
const path = require('node:path');
class Store { constructor() { this.folder = path.resolve(process.env.CREW_HOME); this.settings = { provider: 'gemini' }; } }
module.exports = { Store };
`;
// quiet: asks in a way that the count cannot see, as another version of the app might.
const AI = quiet => `'use strict';
${quiet ? "const http = require('node:http'); const go = (u, o) => new Promise((ok, no) => { const q = http.request(u, o, async (r) => { let t = ''; for await (const c of r) t += c; ok({ ok: r.statusCode === 200, status: r.statusCode, json: async () => JSON.parse(t) }); }); q.on('error', no); q.end(o.body); });" : 'const go = (u, o) => fetch(u, o);'}
class Ai {
  constructor({ settings }) { this.settings = settings; }
  async next(tier, { text }) {
    for (let i = 0; ; i++) {
      const r = await go(process.env.CREW_AI_BASE + '/v1beta/models/gemini-3.8-flash:generateContent', { method: 'POST', headers: { 'x-goog-api-key': 'crew-key-1234567890' }, body: JSON.stringify({ contents: [{ parts: [{ text }] }] }) });
      if (r.status >= 500 && i < 1) continue;
      if (!r.ok) throw new Error('Gemini said ' + r.status);
      const d = await r.json();
      return { text: d.candidates[0].content.parts[0].text, calls: [], usage: { in: d.usageMetadata.promptTokenCount, out: d.usageMetadata.candidatesTokenCount }, usd: 0 };
    }
  }
}
module.exports = { Ai };
`;
async function fakeCrew({ quiet = false, crlf = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-')), downloads = path.join(root, 'Downloads'), app = path.join(downloads, 'Poseidon', 'Poseidon'), data = path.join(root, 'Data'), home = path.join(data, 'Crew'), src = path.join(app, 'src'), end = t => crlf ? t.replace(/\n/g, '\r\n') : t;
  fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(home, { recursive: true }); for (const [f, t] of [['main.js', MAIN], ['store.js', STORE], ['ai.js', AI(quiet)], ['engine.js', "'use strict';\n"]]) fs.writeFileSync(path.join(src, f), end(t));
  // Words that pick the answer: "limit" is refused, "broken" fails once and then works.
  const seen = []; let failed = false; const server = http.createServer(async (q, r) => { let t = ''; for await (const c of q) t += c; seen.push(q.url); const say = (s, v) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(v)); }; if (/limit/.test(t)) return say(429, { error: { message: 'Quota' } }); if (/broken/.test(t) && !failed) { failed = true; return say(503, {}); } return say(200, { candidates: [{ content: { parts: [{ text: 'A secret answer' }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5 } }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, file = path.join(home, 'usage.json');
  // Opens the pretend Crew, which asks each text once and closes.
  const ask = (...texts) => new Promise((ok, no) => { const p = spawn(process.execPath, [path.join(src, 'main.js'), ...texts], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', CREW_HOME: home, CREW_AI_BASE: base }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; }); p.on('error', no); p.on('exit', code => code ? no(new Error(out)) : ok(out)); });
  return { root, downloads, app, data, file, main: path.join(src, 'main.js'), src, base, seen, ask, read: () => JSON.parse(fs.readFileSync(file, 'utf8')), close: () => { server.closeAllConnections(); server.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
module.exports = { fakeCrew };
