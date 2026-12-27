// Draws a PDF. The window hands the file over in a message; a link that is pressed goes back as one, and Golem decides what to do with it.
import * as pdfjs from 'golem://viewer/pdfjs/build/pdf.min.mjs';
const at = 'golem://viewer/pdfjs/', box = document.getElementById('pages'), tell = v => parent.postMessage(v, 'golem://app'), note = text => { const p = document.createElement('p'); p.className = 'note'; p.textContent = text; box.replaceChildren(p); };
pdfjs.GlobalWorkerOptions.workerSrc = at + 'build/pdf.worker.min.mjs';
let doc = null, pages = [], zoom = 1, near = null, shownPage = 0;
const fit = p => Math.max(0.2, Math.min(3, (Math.min(box.clientWidth, 1100) - 36) / p.w)), scaleOf = p => fit(p) * zoom;
function size(p) { const k = scaleOf(p); p.el.style.width = p.w * k + 'px'; p.el.style.height = p.h * k + 'px'; }
async function draw(p) {
  const k = scaleOf(p); if (p.k === k) return; p.k = k; p.job?.cancel(); const page = await doc.getPage(p.n), view = page.getViewport({ scale: k }), dpr = Math.min(3, devicePixelRatio || 1, Math.sqrt(16e6 / Math.max(1, view.width * view.height))), canvas = document.createElement('canvas'); if (p.k !== k) return;
  canvas.width = Math.round(view.width * dpr); canvas.height = Math.round(view.height * dpr); p.job = page.render({ canvas, viewport: view, transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0] });
  try { await p.job.promise; } catch (e) { if (e?.name !== 'RenderingCancelledException') p.el.dataset.bad = '1'; return; }
  const words = document.createElement('div'); words.className = 'words'; words.style.setProperty('--total-scale-factor', k); p.el.replaceChildren(canvas, words);
  new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: words, viewport: view }).render().catch(() => {});
  for (const l of await page.getAnnotations().catch(() => [])) { if (l.subtype !== 'Link' || !/^https?:/i.test(l.url || '')) continue; const [x1, y1] = view.convertToViewportPoint(l.rect[0], l.rect[1]), [x2, y2] = view.convertToViewportPoint(l.rect[2], l.rect[3]), a = document.createElement('a'); Object.assign(a.style, { left: Math.min(x1, x2) + 'px', top: Math.min(y1, y2) + 'px', width: Math.abs(x2 - x1) + 'px', height: Math.abs(y2 - y1) + 'px' }); a.title = l.url; a.tabIndex = 0; a.setAttribute('role', 'link'); a.setAttribute('aria-label', l.url); a.onclick = () => tell({ link: l.url }); a.onkeydown = e => { if (e.key === 'Enter') a.onclick(); }; p.el.append(a); }
}
// Only what is near the eye is drawn, so a book of a thousand pages opens at once.
const leave = p => { p.job?.cancel(); p.k = 0; p.el.replaceChildren(); };
function where() { const mid = box.scrollTop + box.clientHeight / 3, p = pages.findLast(x => x.el.offsetTop <= mid) || pages[0]; if (p && p.n !== shownPage) { shownPage = p.n; tell({ page: p.n, pages: pages.length }); } }
function rezoom(to) { const was = zoom, y = (box.scrollTop + box.clientHeight / 2) / Math.max(1, box.scrollHeight); zoom = Math.max(0.4, Math.min(5, to)); if (zoom === was) return; for (const p of pages) { size(p); if (p.seen) void draw(p); } box.scrollTop = y * box.scrollHeight - box.clientHeight / 2; tell({ zoom }); }
async function open(data) {
  const task = pdfjs.getDocument({ data, cMapUrl: at + 'cmaps/', cMapPacked: true, standardFontDataUrl: at + 'standard_fonts/', wasmUrl: at + 'wasm/', iccUrl: at + 'iccs/', useWasm: false, isEvalSupported: false, enableXfa: false });
  task.onPassword = (use, why) => { tell({ locked: true, wrong: why === 2 }); unlock = use; }; doc = await task.promise; const first = (await doc.getPage(1)).getViewport({ scale: 1 }); box.replaceChildren();
  near = new IntersectionObserver(list => { for (const e of list) { const p = pages[e.target.dataset.n - 1]; p.seen = e.isIntersecting; if (p.seen) void draw(p); else leave(p); } }, { root: box, rootMargin: '900px 0px' });
  pages = Array.from({ length: doc.numPages }, (_, i) => { const el = document.createElement('div'); el.className = 'page'; el.dataset.n = i + 1; el.setAttribute('aria-label', 'Page ' + (i + 1)); const p = { n: i + 1, el, w: first.width, h: first.height, k: 0, seen: false }; size(p); box.append(el); near.observe(el); return p; });
  tell({ ready: true, pages: doc.numPages }); where();
  for (const p of pages.slice(0, 400)) { const v = (await doc.getPage(p.n)).getViewport({ scale: 1 }); if (v.width !== p.w || v.height !== p.h) { p.w = v.width; p.h = v.height; size(p); if (p.seen) { p.k = 0; void draw(p); } } }
}
let unlock = null, turn = 0;
addEventListener('message', e => {
  if (e.source !== parent) return; const m = e.data || {}; if (m.data) open(m.data).catch(x => { note('This PDF cannot be shown.'); tell({ bad: String(x?.message || x).slice(0, 200) }); }); if (typeof m.password === 'string') unlock?.(m.password);
  if (m.zoom) rezoom(m.zoom === 'fit' ? 1 : zoom * m.zoom); if (m.to) { const p = pages[Math.max(0, Math.min(pages.length, m.to) - 1)]; if (p) box.scrollTop = p.el.offsetTop - 14; }
});
box.addEventListener('scroll', where, { passive: true }); box.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); rezoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); } }, { passive: false });
addEventListener('resize', () => { clearTimeout(turn); turn = setTimeout(() => { for (const p of pages) { size(p); if (p.seen) void draw(p); } }, 120); });
addEventListener('keydown', e => { if (e.key === 'Escape') tell({ close: true }); else if (e.ctrlKey && ['+', '=', '-', '0'].includes(e.key)) { e.preventDefault(); rezoom(e.key === '0' ? 1 : zoom * (e.key === '-' ? 1 / 1.2 : 1.2)); } });
tell({ hello: true });
