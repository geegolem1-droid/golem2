'use strict';
// A pretend Ollama on this computer: models can be fetched, stopped, carried on and removed, and it answers what the test wants.
// reply(body) returns { text, tools: [{ name, args }], delay }. seen holds every question, asked every path.
const http = require('node:http'), wait = ms => new Promise(r => setTimeout(r, ms));
async function fakeOllama({ have = [], reply = () => ({ text: 'Hello from this PC.' }), pace = 60, slow = 0, sizes = {}, fail = {} } = {}) {
  const w = { models: new Map(have.map(m => typeof m === 'string' ? [m, { name: m, size: 34e8 }] : [m.name, m])), got: new Map(), loaded: '', seen: [], asked: [], fail, running: true, reply };
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c; const body = raw ? JSON.parse(raw) : {}, json = (v, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); }, line = v => res.write(JSON.stringify(v) + '\n'); w.asked.push(req.method + ' ' + req.url);
    if (!w.running) { req.socket.destroy(); return; } if (w.hang) return;
    if (req.url === '/api/version') return json({ version: '0.99.0' }); if (req.url === '/api/tags') return json({ models: [...w.models.values()] }); if (req.url === '/api/ps') return json({ models: w.loaded ? [{ name: w.loaded, size: 34e8 }] : [] });
    if (req.url === '/api/show') return w.models.has(body.model) ? json({ capabilities: w.models.get(body.model).can || ['completion', 'tools', 'vision'] }) : json({ error: 'model not found' }, 404);
    if (req.url === '/api/delete') { if (!w.models.delete(body.model)) return json({ error: 'model not found' }, 404); return json({}); }
    if (req.url === '/api/generate') { if (slow && body.keep_alive !== 0) await wait(slow); w.loaded = body.keep_alive === 0 ? '' : body.model; return json({ done: true }); }
    if (req.url === '/api/pull') {
      const total = sizes[body.model] || 34e8; res.writeHead(200, { 'Content-Type': 'application/x-ndjson' }); line({ status: 'pulling manifest' }); if (w.fail.pull) { line({ error: w.fail.pull }); return res.end(); }
      for (let at = w.got.get(body.model) || 0; at < total;) { await wait(pace); if (res.destroyed) return; at = Math.min(total, at + total / 20); w.got.set(body.model, at); line({ status: 'pulling abc', digest: 'sha256:abc', total, completed: at }); if (w.fail.cut && at > total / 2) { w.fail.cut = false; return res.end(); } }
      line({ status: 'verifying sha256 digest' }); line({ status: 'success' }); w.models.set(body.model, { name: body.model, size: total }); return res.end();
    }
    if (req.url === '/api/chat') {
      if (!w.models.has(body.model)) return json({ error: `model "${body.model}" not found, try pulling it first` }, 404); w.seen.push(body); w.loaded = body.model; const r = await w.reply(body, w.seen.length); if (r.status) return json({ error: r.text }, r.status);
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' }); if (r.delay) await wait(r.delay); for (const part of (r.text || '').split(/(?<= )/)) { if (res.destroyed) return; line({ message: { role: 'assistant', content: part }, done: false }); }
      line({ message: { role: 'assistant', content: '', ...(r.tools ? { tool_calls: r.tools.map(t => ({ function: { name: t.name, arguments: t.args } })) } : {}) }, done: true, done_reason: 'stop', prompt_eval_count: 300, eval_count: 20, prompt_eval_duration: 1e9, eval_duration: 1e9 }); return res.end();
    }
    json({ error: 'no such page' }, 404);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); server.unref(); w.url = `http://127.0.0.1:${server.address().port}`; w.close = () => { server.closeAllConnections(); return new Promise(r => server.close(r)); }; return w;
}
module.exports = { fakeOllama };
