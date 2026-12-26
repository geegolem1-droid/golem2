// Stands in for Google: the step by step API over HTTP and the talking one over a WebSocket. The test decides what they say.
const http = require('node:http');
const { WebSocketServer } = require('ws');
function start() {
  const google = { asked: [], setups: [], heard: [], answers: [], onStep: null, onLive: null, sockets: new Set(), refuse: null };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', async () => {
      const model = /models\/([^:?]+)/.exec(req.url)?.[1] || '';
      const q = body ? JSON.parse(body) : {};
      const send = (code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (req.method === 'GET') return send(200, { models: [] });
      google.asked.push({ model, q });
      const no = google.refuse?.(model, q);
      if (no) return send(no.code, { error: { code: no.code, message: no.message, status: 'ERROR' } });
      const parts = await (google.onStep?.(model, q) ?? [{ text: 'Okay.' }]);
      send(200, { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 } });
    });
  });
  const wss = new WebSocketServer({ server });
  wss.on('connection', (ws) => {
    google.sockets.add(ws);
    ws.on('close', () => google.sockets.delete(ws));
    const say = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
    const live = {
      say,
      heard: (text) => say({ serverContent: { inputTranscription: { text } } }),
      speak: (text, ms = 600) => { const pcm = Buffer.alloc(48 * ms); for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(9000 * Math.sin(i / 9)), i * 2); say({ serverContent: { outputTranscription: { text }, modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm.toString('base64') } }] } } }); },
      done: () => say({ serverContent: { turnComplete: true } }),
      call: (name, args, id = `c${Math.random()}`) => { say({ toolCall: { functionCalls: [{ id, name, args }] } }); return id; },
    };
    google.live = live;
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.setup) {
        google.setups.push(m.setup);
        const no = google.refuseSetup?.(m.setup);
        if (no) { ws.close(1007, no); return; }
        say({ setupComplete: {} });
        return;
      }
      google.heard.push({ at: Date.now(), ...m });
      google.onLive?.(m, live);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(Object.assign(google, { url: `http://127.0.0.1:${server.address().port}`, stop: () => { for (const s of google.sockets) s.terminate(); server.close(); } }))));
}
module.exports = { start };
