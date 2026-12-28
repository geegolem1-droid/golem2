// Runs in the hidden window that puts a film together. It gets the pictures Maya drew one by one, lays a soft glow and the words over them, and
// packs them as H.264 video. It sees nothing but these pictures and Golem's fonts.
const job = await (await fetch('job')).json(), { w, h, fps, words, glow, pick, film } = job, canvas = new OffscreenCanvas(w, h), g = canvas.getContext('2d', { alpha: false }), W = Math.round(w / 4), H = Math.round(h / 4), light = new OffscreenCanvas(W, H), l = light.getContext('2d');
await Promise.all([...new Set(words.map(t => t.font))].map(async name => { const f = new FontFace(name, `url(font/${name})`, { weight: '100 900' }); document.fonts.add(await f.load()); }));
const PLACE = { bottom: [0.5, 0.88], top: [0.5, 0.12], middle: [0.5, 0.5], 'lower left': [0.06, 0.86], 'upper left': [0.06, 0.14] };
const ends = Math.max(...pick), seen = (t, f) => { const { f0: a, f1: b } = t; if (f < a || f > b) return 0; const soft = Math.min(8, Math.max(1, Math.floor((b - a) / 4))); return Math.min(1, a > 1 ? (f - a + 1) / (soft + 1) : 1, b < ends ? (b - f + 1) / (soft + 1) : 1); };
function write(t, alpha) {
  const size = Math.max(12, w >= h ? h * t.size : w * t.size * 1.2), [x, y] = PLACE[t.place], lines = []; g.save(); g.globalAlpha = alpha; g.font = `500 ${size}px "${t.font}"`; g.textAlign = t.place.endsWith('left') ? 'left' : 'center'; g.textBaseline = 'middle';
  for (const part of t.text.split('\n')) { let line = ''; for (const word of part.split(' ')) { const next = line ? line + ' ' + word : word; if (line && g.measureText(next).width > w * 0.9) { lines.push(line); line = word; } else line = next; } lines.push(line); }
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = size * 0.12; g.shadowOffsetY = size * 0.04; g.fillStyle = t.color; const tall = size * 1.15, from = t.place === 'bottom' || t.place === 'lower left' ? y * h - (lines.length - 1) * tall : t.place === 'middle' ? y * h - (lines.length - 1) * tall / 2 : y * h; lines.forEach((s, i) => g.fillText(s, x * w, from + i * tall)); g.restore();
}
async function draw(n) {
  const r = await fetch('picture/' + n); if (!r.ok) throw new Error(`Picture ${n} is missing.`); const image = await createImageBitmap(await r.blob()); g.drawImage(image, 0, 0, w, h); image.close();
  if (glow >= 0.1) { l.globalCompositeOperation = 'copy'; l.filter = `brightness(.62) contrast(5) blur(${Math.max(2, H / 50)}px)`; l.drawImage(canvas, 0, 0, W, H); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = Math.min(0.8, glow); g.imageSmoothingQuality = 'high'; g.drawImage(light, 0, 0, w, h); g.restore(); }
  for (const t of words) { const a = seen(t, n); if (a) write(t, a); }
}
const send = (name, body) => fetch('out/' + name, { method: 'POST', body });
async function encode() {
  let config = null; const base = { width: w, height: h, framerate: fps, bitrate: Math.round(Math.min(2.4e7, Math.max(2e6, w * h * fps * 0.24))), latencyMode: 'quality', avc: { format: 'avc' } };
  for (const c of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e01f']) for (const hardwareAcceleration of ['prefer-software', 'no-preference']) { if (config) continue; const want = { ...base, codec: c, hardwareAcceleration }; try { if ((await VideoEncoder.isConfigSupported(want)).supported) config = want; } catch { /* the next one */ } } if (!config) throw new Error('This PC has no way to write H.264 video.');
  const chunks = [], heads = []; let how = null, bad = null; const e = new VideoEncoder({ output: (c, meta) => { if (meta?.decoderConfig?.description) how ||= new Uint8Array(ArrayBuffer.isView(meta.decoderConfig.description) ? meta.decoderConfig.description.buffer.slice(meta.decoderConfig.description.byteOffset, meta.decoderConfig.description.byteOffset + meta.decoderConfig.description.byteLength) : meta.decoderConfig.description); const b = new Uint8Array(c.byteLength); c.copyTo(b); chunks.push(b); heads.push({ size: b.length, key: c.type === 'key', at: c.timestamp }); }, error: x => { bad = x; } }); e.configure(config);
  for (let i = 0; i < pick.length; i++) { await draw(pick[i]); if (bad) throw bad; const f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); e.encode(f, { keyFrame: i % fps === 0 }); f.close(); while (e.encodeQueueSize > 4 && !bad) await new Promise(r => setTimeout(r, 2)); if (i % 10 === 9) document.title = 'at ' + (i + 1); }
  await e.flush(); if (bad) throw bad; e.close(); const text = new TextEncoder().encode(JSON.stringify({ avcc: how.length, chunks: heads })), size = new Uint8Array(4); new DataView(size.buffer).setUint32(0, text.length); await send('film', new Blob([size, text, how, ...chunks]));
}
if (film) await encode(); else for (const n of pick) { await draw(n); await send('still-' + n, await canvas.convertToBlob({ type: 'image/png' })); }
