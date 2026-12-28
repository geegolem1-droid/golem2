'use strict';
// Pages for tests that are the same for an agent that reads without a browser and for its browser: GOLEM_TEST_WEB points here, and serve() shows
// them to the browser, which finds http://practice.example there by --host-resolver-rules.
const http = require('node:http'), HOST = 'http://practice.example', PAGES = { '/drills': ['#14603c', 'Three drills for faceoffs', 'Quick clamp, exit left and right, wall ball ladder.'], '/timer': ['#8a3d12', 'How a practice timer works', 'Count down in seconds and beep at zero.'], '/camp': ['#1f4a86', 'Planning a camp week', 'Two short days, one long day, one day off.'] };
const html = p => `<!doctype html><title>${p[1]}</title><style>body{margin:0;font:22px/1.6 system-ui;color:#1c2430}header{background:${p[0]};color:#fff;padding:44px 60px}h1{margin:0;font-size:46px}main{padding:34px 60px}</style><header><h1>${p[1]}</h1></header><main><p>${p[2]}</p></main>`;
async function get(url) { const p = url.origin === HOST && PAGES[url.pathname]; return p ? { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: Buffer.from(html(p)) } : { status: 404, headers: {}, body: Buffer.alloc(0) }; }
async function serve() {
  const seen = [], s = http.createServer((q, r) => { const p = PAGES[q.url.split('?')[0]]; seen.push(q.url); r.setHeader('Content-Type', 'text/html'); if (!p) r.statusCode = 404; r.end(p ? html(p) : 'Nothing'); }); await new Promise(k => s.listen(0, '127.0.0.1', k)); const { port } = s.address();
  return { url: `http://practice.example:${port}/`, seen, env: { GOLEM_TEST_WEB: __filename, GOLEM_TEST_BROWSER: HOST + '/' }, args: [`--host-resolver-rules=MAP practice.example 127.0.0.1:${port}`], close: () => s.close() };
}
module.exports = { get, serve, HOST, PAGES, fetcher: (...a) => fetch(...a) };
