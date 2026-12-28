'use strict';
// Serves Golem's own pages at golem://app. Only three folders are reachable, and every page carries a strict policy.
const fs = require('node:fs'), path = require('node:path'), { FRAME } = require('./creations/creations.cjs');
const ROOT = path.join(__dirname, '..');
const FOLDERS = { shell: 'renderer/shell', assets: 'renderer/assets', shared: 'shared' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8' };
const CSP = {
  shell: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-src golem://creation golem://viewer golem://app/_letter/; frame-ancestors 'none'"
};
const PRIVILEGES = [{ scheme: 'golem', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }];
const reply = (status, body = '', headers = {}) => new Response(body, { status, headers: { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', ...headers } });

// The part of the viewer that draws a PDF. It gets the file handed over and has no way to Golem, to the internet or to another page.
const VIEWER = path.join(ROOT, 'renderer/viewer'), PDFJS = () => path.dirname(require.resolve('pdfjs-dist/package.json')), PDF_PART = /^(?:build\/pdf(?:\.worker)?\.min\.mjs|cmaps\/[\w-]+\.bcmap|standard_fonts\/[\w-]+\.(?:pfb|ttf)|wasm\/\w+_nowasm_fallback\.js|iccs\/[\w-]+\.icc)$/;
const FRAMED = "default-src 'none'; script-src golem://viewer; style-src golem://viewer 'unsafe-inline'; img-src data: blob:; font-src golem://viewer data: blob:; connect-src golem://viewer; worker-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors golem://app";
async function viewerPart(name) {
  const own = /^(frame)\.(html|js|css)$/.exec(name), file = own ? path.join(VIEWER, name) : name.startsWith('pdfjs/') && PDF_PART.test(name.slice(6)) ? path.join(PDFJS(), name.slice(6)) : null; if (!file) return reply(404);
  const type = TYPES[path.extname(file)] || (path.extname(file) === '.mjs' ? TYPES['.js'] : 'application/octet-stream'); try { return reply(200, await fs.promises.readFile(file), { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', ...(name === 'frame.html' ? { 'Content-Security-Policy': FRAMED } : {}) }); } catch { return reply(404); }
}

// opened(token, range) answers for a file in the viewer. blobs(id) returns { type, data, show, name } or throws. creation(id, version) returns the page for its own cut-off frame, or throws.
// letter(token, part, look) answers for an open email, or a picture in it.
function handler({ blobs, creation, opened, letter }) {
  return async request => {
    let url; try { url = new URL(request.url); } catch { return reply(400); }
    if (url.host === 'creation' && request.method === 'GET') { const m = /^\/([A-Za-z0-9_-]{1,80})\/(\d{1,7})$/.exec(url.pathname); try { return reply(200, creation(m[1], +m[2]), { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': FRAME }); } catch { return reply(404); } }
    if (url.host === 'viewer' && request.method === 'GET') return viewerPart(url.pathname.slice(1));
    if (url.host !== 'app' || request.method !== 'GET') return reply(403);
    let parts; try { parts = decodeURIComponent(url.pathname).split('/').filter(Boolean); } catch { return reply(400); }
    if (parts[0] === '_open' && parts.length === 2) { try { const r = await opened(parts[1], request.headers.get('range')); return reply(r.status, r.body, r.head); } catch { return reply(404); } }
    if (parts[0] === '_letter' && (parts.length === 2 || parts.length === 3)) { try { const r = await letter(parts[1], parts[2], url.searchParams.get('look')); return reply(200, r.data, { 'Content-Type': r.type, 'Content-Security-Policy': r.csp }); } catch { return reply(404); } }
    if (parts[0] === '_blob' && parts.length === 2) {
      let f; try { f = blobs(parts[1]); } catch { return reply(404); }
      const head = { 'Content-Type': f.show ? f.type : 'application/octet-stream', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Accept-Ranges': 'bytes', ...(f.show ? {} : { 'Content-Disposition': 'attachment' }) };
      const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
      if (m) { const a = +m[1], b = Math.min(m[2] ? +m[2] : f.data.length - 1, f.data.length - 1); if (a > b) return reply(416, '', { 'Content-Range': `bytes */${f.data.length}` }); return reply(206, f.data.subarray(a, b + 1), { ...head, 'Content-Range': `bytes ${a}-${b}/${f.data.length}`, 'Content-Length': String(b - a + 1) }); }
      return reply(200, f.data, { ...head, 'Content-Length': String(f.data.length) });
    }
    const base = Object.hasOwn(FOLDERS, parts[0] || '') ? path.join(ROOT, FOLDERS[parts[0]]) : null, file = base && path.join(base, ...parts.slice(1)), type = file && TYPES[path.extname(file)];
    if (!file || !type || !file.startsWith(base + path.sep) || parts.some(p => p === '..' || p.includes('\\') || p.includes('\0'))) return reply(404);
    try { return reply(200, await fs.promises.readFile(file), { 'Content-Type': type, ...(CSP[parts[0]] && type.startsWith('text/html') ? { 'Content-Security-Policy': CSP[parts[0]] } : {}) }); } catch { return reply(404); }
  };
}
module.exports = { handler, PRIVILEGES, CSP };
