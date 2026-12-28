// Pictures for a note: the webcam, a screenshot with the part you want, and making them small enough to keep.
import { h, fill, icon, call, run, dialog, select } from './lib.js';
const MOST = 2400, wait = ms => new Promise(r => setTimeout(r, ms));
const canvas = (w, hh) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(hh)) });
async function opened(source) {
  if (source instanceof HTMLCanvasElement || source instanceof HTMLImageElement) return source;
  try { return await createImageBitmap(source); } catch { throw new Error(/\.hei[cf]$/i.test(source.name || '') || /hei[cf]/.test(source.type) ? 'Golem cannot open iPhone HEIC pictures. On the iPhone, choose Settings, Camera, Formats, Most Compatible, or send yourself a screenshot of the picture.' : 'Golem could not open that picture.'); }
}
// crop: { x, y, w, h } in parts of one
export async function shrink(source, crop = { x: 0, y: 0, w: 1, h: 1 }) {
  const im = await opened(source), W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, w = W * crop.w, hh = H * crop.h, k = Math.min(1, MOST / Math.max(w, hh)), c = canvas(w * k, hh * k), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, W * crop.x, H * crop.y, w, hh, 0, 0, c.width, c.height); im.close?.();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); if (!blob) throw new Error('Golem could not open that picture.'); return { data: await blob.arrayBuffer(), w: c.width, h: c.height };
}

// ---- the webcam ----
const WHY = { NotAllowedError: ['Windows keeps the camera from Golem. Turn on camera access for desktop apps, then try again.', true], NotFoundError: ['No camera was found. Plug one in, then try again.'], NotReadableError: ['Another program is using the camera. Close it, then try again.'], OverconstrainedError: ['That camera is not there any more. Pick another one.'] };
const LAST = 'notes-camera', keep = v => { try { if (v === undefined) return localStorage.getItem(LAST) || ''; localStorage.setItem(LAST, v); } catch { /* only a convenience */ } return ''; };
// use(canvas) puts one picture into the note. The camera is on only while this is open and in sight, and off as soon as a picture is taken.
export function takePicture(use, sc) {
  let stream = null, turn = 0, shut = false, taken = null, close = null; const bye = () => h('button.btn', { onclick: () => close(null) }, 'Close'), video = h('video', { autoplay: true, muted: true, playsInline: true, 'aria-label': 'What the camera sees' }), stage = h('div.nb-stage'), acts = h('div.nb-acts'), said = h('p.muted.small.nb-said', { role: 'status' });
  const off = () => { turn++; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; };
  async function live(which = keep()) {
    off(); taken = null; const me = turn; fill(stage, h('div.nb-wait', h('span.spin'), 'Starting the camera')); fill(acts, bye()); said.textContent = '';
    try {
      const want = id => navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 2560 }, height: { ideal: 1440 }, ...(id ? { deviceId: { exact: id } } : {}) } }); let got; try { got = await want(which); } catch (e) { if (!which || !['OverconstrainedError', 'NotFoundError'].includes(e.name)) throw e; got = await want(''); }
      if (me !== turn || shut) { got.getTracks().forEach(t => t.stop()); return; } stream = got; const track = got.getVideoTracks()[0]; track.onended = () => { if (stream === got) { off(); problem({ name: 'NotFoundError' }); } }; video.srcObject = got; await video.play().catch(() => {}); if (!video.videoWidth) await new Promise(r => { video.addEventListener('loadeddata', r, { once: true }); setTimeout(r, 8000); }); if (me !== turn) return;
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); if (me !== turn) return; const now = track.getSettings().deviceId || ''; fill(stage, video); said.textContent = 'Hold your notes flat and close, with light on them. The camera turns off when you take the picture.';
      const go = h('button.btn.primary.big', { onclick: () => snap() }, icon('camera', 18), 'Take the picture'); fill(acts, bye(), cams.length > 1 && select(now, cams.map((c, i) => [c.deviceId, c.label.replace(/\s*\([\da-f]{4}:[\da-f]{4}\)$/i, '') || 'Camera ' + (i + 1)]), v => { keep(v); live(v); }, 'Camera'), h('span.grow'), h('button.btn.big', { onclick: () => count() }, 'In 3 seconds'), go); go.focus();
    } catch (e) { if (me === turn && !shut) { off(); problem(e); } }
  }
  function problem(e) { const [text, settings] = WHY[e.name] || ['Golem could not open the camera.']; fill(stage, h('div.nb-wait', icon('camera', 30), h('p', text))); said.textContent = ''; fill(acts, bye(), h('span.grow'), settings && h('button.btn', { onclick: run(() => call('windows:open', { id: 'privacy-webcam' })) }, 'Open Windows settings'), h('button.btn.primary', { onclick: () => live() }, 'Try again')); }
  async function count() { const me = turn; for (const b of acts.querySelectorAll('button, select')) b.disabled = true; for (let n = 3; n > 0; n--) { said.textContent = `${n}`; stage.dataset.count = n; await wait(1000); if (me !== turn || shut) { delete stage.dataset.count; return; } } delete stage.dataset.count; snap(); }
  function snap() { if (!video.videoWidth) return; const c = canvas(video.videoWidth, video.videoHeight); c.getContext('2d').drawImage(video, 0, 0); off(); review(c); }
  // Quarter turns, for a page that was held sideways
  const turned = c => { const t = canvas(c.height, c.width), g = t.getContext('2d'); g.translate(t.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); return t; };
  function review(c) { taken = c; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The picture you took'); fill(stage, c); said.textContent = 'The camera is off. Can you read it?'; const yes = h('button.btn.primary', { onclick: () => { use(c); close(true); } }, 'Use this picture'); fill(acts, bye(), h('button.btn', { onclick: () => live() }, icon('retry', 16), 'Take it again'), h('button.btn', { onclick: () => review(turned(c)) }, 'Turn'), h('span.grow'), h('button.btn', { onclick: () => { use(c); live(); } }, 'Use it and take another'), yes); yes.focus(); }
  // Out of sight means off. It comes back with the window.
  const seen = () => { if (document.hidden) { if (stream) off(); } else if (!shut && !stream && !taken) live(); }, end = () => { shut = true; off(); document.removeEventListener('visibilitychange', seen); }; document.addEventListener('visibilitychange', seen); sc.on('locked', end); sc.on('frozen', on => { if (on) end(); }); sc.add(() => { end(); close?.(null); });
  return dialog({ title: 'Picture of your notes', body: c => { close = c; return [stage, said, acts]; }, actions: [], onopen: d => { d.classList.add('nb-dialog'); live(); } }).finally(end);
}

// ---- a screenshot ----
// Golem steps aside for a moment, then you drag over the part you want. Resolves with { image, crop }, or null.
export async function shotDialog() {
  let got = await call('notes:shot', {}), crop = null; const im = h('img', { alt: 'Your screen', draggable: false }), mark = h('div.nb-mark', { hidden: true }), shade = h('div.nb-crop', im, mark), use = h('button.btn.primary', 'Use the whole picture'), acts = h('div.nb-acts');
  const show = () => new Promise((ok, bad) => { im.onload = ok; im.onerror = () => bad(new Error('Golem could not open that picture.')); im.src = got.image; }), clear = () => { crop = null; mark.hidden = true; shade.classList.remove('cut'); use.textContent = 'Use the whole picture'; whole.hidden = true; }, whole = h('button.btn', { onclick: () => clear(), hidden: true }, 'Whole picture');
  shade.onpointerdown = e => {
    if (e.button) return; e.preventDefault(); shade.setPointerCapture(e.pointerId); const r = im.getBoundingClientRect(), at = v => ({ x: Math.min(1, Math.max(0, (v.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (v.clientY - r.top) / r.height)) }), a = at(e);
    const move = v => { const b = at(v); crop = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; mark.hidden = false; shade.classList.add('cut'); Object.assign(mark.style, { left: crop.x * 100 + '%', top: crop.y * 100 + '%', width: crop.w * 100 + '%', height: crop.h * 100 + '%' }); }, up = () => { shade.onpointermove = shade.onpointerup = shade.onpointercancel = null; if (!crop || crop.w < 0.01 || crop.h < 0.01) { clear(); return; } use.textContent = 'Use this part'; whole.hidden = false; };
    shade.onpointermove = move; shade.onpointerup = up; shade.onpointercancel = up;
  };
  await show(); return dialog({ title: 'Screenshot', body: close => {
    use.onclick = () => close({ image: im, crop: crop || undefined }); const other = i => { const next = got.screens[(got.screens.findIndex(s => s.id === got.screen) + i) % got.screens.length]; return run(async () => { got = await call('notes:shot', { screen: next.id }); clear(); await show(); }); };
    fill(acts, h('button.btn', { onclick: () => close(null) }, 'Close'), got.screens.length > 1 && h('button.btn', { onclick: () => other(1)() }, icon('computer', 16), 'Other screen'), whole, h('span.grow'), use); return [h('p.muted.small', 'Drag over the part you want, or use all of it.'), shade, acts];
  }, actions: [], onopen: d => { d.classList.add('nb-dialog'); use.focus(); } });
}
