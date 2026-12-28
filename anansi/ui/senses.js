// Hidden window that watches the screen, listens to the microphone and plays Athena's voice.
const LONG_SIDE = 1366; // Same number as in src/displays.js.
const KEEP_MS = 5 * 60 * 1000;
const KEEP_MAX = 90; // For each display.
const memory = []; // Recent distinct screens. Held in memory only and never written to disk.
const marks = {};
const views = new Map(); // One live picture for each display, by its id: { stream, video, last }.
let watching = false, lastSent = null, opening = Promise.resolve();

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tiny = canvasOf(64, 36);
const tinyCtx = tiny.getContext('2d', { willReadFrequently: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Pictures a second. Low while nothing is going on, to keep the computer quiet.
let rate = 4;
const live = (v) => v?.stream?.active && v.video.videoWidth;
function closeView(id) {
  views.get(id)?.stream?.getTracks().forEach((t) => t.stop());
  views.delete(id);
}
// Opens one display at a time, because the app hands over whichever display was asked for last.
function ensureScreen(id) {
  if (live(views.get(id))) return Promise.resolve(views.get(id).video);
  const job = opening.catch(() => {}).then(async () => {
    if (live(views.get(id))) return views.get(id).video;
    closeView(id);
    await window.anansi.call('sense-want', id);
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: rate, max: rate }, cursor: 'always' }, audio: false });
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    views.set(id, { stream, video, last: null });
    await video.play();
    for (let i = 0; i < 100 && !video.videoWidth; i++) await sleep(30);
    if (!video.videoWidth) { closeView(id); throw new Error('Windows did not share the screen'); }
    return video;
  });
  opening = job;
  return job;
}

async function toBase64(canvas, quality) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
// With several displays, a small number in the corner says which one the picture shows.
function badge(ctx, n) {
  ctx.font = '600 13px "Segoe UI", sans-serif';
  const text = `Display ${n}`;
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgb(21 22 26 / .85)'; ctx.fillRect(0, 0, w, 20);
  ctx.fillStyle = '#f0c85a'; ctx.fillText(text, 6, 15);
}
async function picture(video, sx, sy, sw, sh, longSide, quality, n, enlarge = 1, ring = null, loop = null) {
  const scale = Math.min(enlarge, longSide / Math.max(sw, sh));
  const c = canvasOf(Math.max(1, Math.round(sw * scale)), Math.max(1, Math.round(sh * scale)));
  const ctx = c.getContext('2d');
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  if (n) badge(ctx, n);
  if (ring) {
    ctx.beginPath(); ctx.arc(ring.x * c.width, ring.y * c.height, 16, 0, Math.PI * 2);
    ctx.strokeStyle = '#15161a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = '#f0c85a'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  if (loop) for (const [color, width] of [['#15161a', 7], ['#ffd84a', 4]]) {
    ctx.beginPath(); loop.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * c.width, y * c.height));
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.stroke();
  }
  return { data: await toBase64(c, quality), width: c.width, height: c.height };
}
const wholeScreen = (video, n, size = LONG_SIDE, q = 0.8, loop = null) => picture(video, 0, 0, video.videoWidth, video.videoHeight, size, q, n, 1, null, loop);

function thumb(video) {
  tinyCtx.drawImage(video, 0, 0, 64, 36);
  return tinyCtx.getImageData(0, 0, 64, 36).data.slice();
}
const fine = canvasOf(160, 90);
const fineCtx = fine.getContext('2d', { willReadFrequently: true });
function fineThumb(video) {
  fineCtx.drawImage(video, 0, 0, 160, 90);
  return fineCtx.getImageData(0, 0, 160, 90).data.slice();
}
// Share of the picture that changed noticeably, from 0 to 1.
function difference(a, b) {
  if (!a || !b) return 1;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 36) n++;
  return n / (a.length / 4);
}

async function watchOnce() {
  if (!watching) return;
  for (const { id, n, allowed, looking } of await window.anansi.call('sense-displays')) {
    if (!allowed) { if (views.has(id)) views.get(id).last = null; continue; }
    const video = await ensureScreen(id).catch(() => null);
    if (!video) continue;
    const view = views.get(id);
    const t = thumb(video);
    // The display being worked on is also sent when it was a different one last time.
    if (difference(t, view.last) < 0.004 && !(looking && lastSent !== id)) continue;
    view.last = t;
    const image = await wholeScreen(video, n, 1280, 0.7);
    memory.push({ at: Date.now(), id, image });
    while (memory.length && (memory.filter((m) => m.id === id).length > KEEP_MAX || Date.now() - memory[0].at > KEEP_MS)) {
      memory.splice(Date.now() - memory[0].at > KEEP_MS ? 0 : memory.findIndex((m) => m.id === id), 1);
    }
    if (looking) { lastSent = id; window.anansi.send('sense-frame', { data: image.data, id }); }
  }
}
(async () => { for (;;) { await watchOnce().catch(() => {}); await sleep(1000); } })();

// ---------- Sound ----------
let micJob = Promise.resolve();
let mic, micStream, muted = false, speaker, playAt = 0;
const playing = new Set();
async function micOn(id) {
  await micOff();
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { ...(id ? { deviceId: { ideal: id } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  mic = new AudioContext({ sampleRate: 16000 });
  await mic.audioWorklet.addModule('mic-worklet.js');
  const node = new AudioWorkletNode(mic, 'mic');
  node.port.onmessage = ({ data }) => {
    if (muted) return;
    const bytes = new Uint8Array(data.pcm.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    window.anansi.send('sense-audio', { data: btoa(s), level: data.level });
  };
  mic.createMediaStreamSource(micStream).connect(node);
}
async function micOff() {
  micStream?.getTracks().forEach((t) => t.stop());
  await mic?.close().catch(() => {});
  mic = micStream = null;
  muted = false;
}
function play(b64) {
  speaker ||= new AudioContext({ sampleRate: 24000 });
  const raw = atob(b64);
  const n = raw.length >> 1;
  if (!n) return;
  const buffer = speaker.createBuffer(1, n, 24000);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) { let v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; out[i] = v / 32768; }
  const src = speaker.createBufferSource();
  src.buffer = buffer;
  src.connect(meter());
  playAt = Math.max(playAt, speaker.currentTime + 0.04);
  src.start(playAt);
  playAt += buffer.duration;
  playing.add(src);
  src.onended = () => playing.delete(src);
  measure();
}
function hush() { for (const s of playing) s.stop(); playing.clear(); playAt = 0; speechSynthesis.cancel(); }

// How loud Athena's own voice is right now, for the voice lines in the island.
let gauge = null, measuring = false, talking = false;
function meter() {
  if (gauge) return gauge;
  gauge = speaker.createAnalyser();
  gauge.fftSize = 512; gauge.smoothingTimeConstant = 0.35;
  gauge.connect(speaker.destination);
  return gauge;
}
async function measure() {
  if (measuring) return;
  measuring = true;
  const wave = new Float32Array(512);
  while (playing.size || talking) {
    let level = 0;
    if (playing.size && gauge) { gauge.getFloatTimeDomainData(wave); level = Math.sqrt(wave.reduce((a, v) => a + v * v, 0) / wave.length); }
    // The voice that is built into Windows cannot be measured, so its lines move by themselves.
    else if (talking) { const t = performance.now() / 1000; level = 0.05 + 0.05 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1)); }
    window.anansi.send('sense-level', { level, speaking: true });
    await sleep(50);
  }
  measuring = false;
  window.anansi.send('sense-level', { level: 0, speaking: false });
}

let cameraOff = false;
const OPS = {
  // sharp: nearly every pixel, for a model that reads fine pictures.
  async look({ id, n, loop, sharp }) { return wholeScreen(await ensureScreen(id), n, sharp ? 1920 : LONG_SIDE, sharp ? 0.85 : 0.8, loop); },
  async zoom({ id, x, y, width, height, ring }) {
    const video = await ensureScreen(id);
    const W = video.videoWidth, H = video.videoHeight;
    const sx = Math.max(0, x * W), sy = Math.max(0, y * H);
    return picture(video, sx, sy, Math.max(16, Math.min(W - sx, width * W)), Math.max(16, Math.min(H - sy, height * H)), LONG_SIDE, 0.9, 0, 2.5, ring);
  },
  // Small pictures for the Displays list, or one picture of all displays side by side.
  async previews({ displays }) {
    return Promise.all(displays.map(async ({ id }) => { try { return (await wholeScreen(await ensureScreen(id), 0, 400, 0.7)).data; } catch { return null; } }));
  },
  async together({ displays }) {
    const videos = await Promise.all(displays.map(({ id }) => ensureScreen(id)));
    const height = Math.min(720, ...videos.map((v) => v.videoHeight));
    const widths = videos.map((v) => Math.round((v.videoWidth / v.videoHeight) * height));
    const total = widths.reduce((a, b) => a + b + 8, -8);
    const scale = Math.min(1, 1600 / total);
    const c = canvasOf(Math.round(total * scale), Math.round(height * scale));
    const ctx = c.getContext('2d');
    let x = 0;
    videos.forEach((v, i) => {
      ctx.save(); ctx.translate(x * scale, 0);
      ctx.drawImage(v, 0, 0, widths[i] * scale, height * scale);
      badge(ctx, displays[i].n); ctx.restore();
      x += widths[i] + 8;
    });
    return { data: await toBase64(c, 0.8), width: c.width, height: c.height };
  },
  recall({ secondsAgo, id }) {
    const want = Date.now() - secondsAgo * 1000;
    const mine = memory.filter((m) => m.id === id);
    const found = mine.filter((m) => m.at <= want).pop() || mine[0];
    return found ? { image: found.image, secondsAgo: Math.round((Date.now() - found.at) / 1000) } : null;
  },
  // Returns as soon as the screen has reacted and stopped moving. Gives up on a reaction after a third of a second,
  // and on stillness after half a second, so a playing video does not hold things up.
  async settle({ id, patience = 300 }) {
    const video = await ensureScreen(id);
    const start = performance.now();
    const first = marks.before;
    // Work moving to another display is a reaction too.
    let last = fineThumb(video), reacted = !!first && first.id !== id, stillSince = start;
    for (;;) {
      await sleep(16);
      const now = fineThumb(video), t = performance.now();
      if (difference(now, last) > 10 / (160 * 90)) stillSince = t;
      last = now;
      reacted ||= !!first && first.id === id && difference(now, first.pixels) > 10 / (160 * 90);
      if (t - start > 550 || (t - stillSince > 80 && (reacted || t - start > patience))) return;
    }
  },
  async mark({ key, id }) { marks[key] = { id, pixels: fineThumb(await ensureScreen(id)) }; },
  // Compares the display that was marked. Ignores the few cells the mouse pointer covers.
  async differs({ key }) { const m = marks[key]; if (!m) return true; return difference(fineThumb(await ensureScreen(m.id)), m.pixels) > 10 / (160 * 90); },
  // Numbers of the displays that changed since the last time this was asked.
  async changedSince({ key, displays }) {
    const changed = [];
    for (const { id, n } of displays) {
      const now = thumb(await ensureScreen(id)), slot = `${key}:${id}`;
      if (difference(now, marks[slot]) > 0.002) changed.push(n);
      marks[slot] = now;
    }
    return changed;
  },
  async pace({ busy }) {
    const next = busy ? 24 : 4;
    if (next === rate) return;
    rate = next;
    await Promise.all([...views.values()].map((v) => v.stream.getVideoTracks()[0]?.applyConstraints({ frameRate: { ideal: rate, max: rate } }).catch(() => {})));
  },
  watching({ on, rest }) {
    watching = on;
    if (on) return;
    for (const v of views.values()) v.last = null;
    if (rest) { for (const id of [...views.keys()]) closeView(id); } else memory.length = 0;
  },
  // Displays were added, removed or changed. Streams reopen when they are next needed.
  restart() { for (const id of [...views.keys()]) closeView(id); lastSent = null; for (const k of Object.keys(marks)) delete marks[k]; },
  // One after the other, so a quick press and release cannot leave the microphone on.
  mic: ({ on, id }) => (micJob = micJob.catch(() => {}).then(() => (on ? micOn(id) : micOff()))),
  async mics() { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId)).map((d) => ({ id: d.deviceId, name: d.label || 'Microphone' })); },
  // Two soft notes for reminders and finished jobs.
  chime() {
    speaker ||= new AudioContext({ sampleRate: 24000 });
    [[660, 0], [990, 0.16]].forEach(([f, t]) => {
      const o = speaker.createOscillator(), g = speaker.createGain(), at = speaker.currentTime + 0.03 + t;
      o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.14, at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
      o.connect(g).connect(speaker.destination); o.start(at); o.stop(at + 0.75);
    });
  },
  // Short lines in the computer's own voice, for when Gemini is not the one talking. Nothing leaves the computer.
  speak({ text, lang = 'en' }) {
    const words = String(text || '').trim();
    if (!words) return false;
    const u = new SpeechSynthesisUtterance(words);
    const all = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    u.voice = all.find((v) => /natural/i.test(v.name)) || all.find((v) => v.default) || all[0] || null;
    u.rate = 1.05;
    u.onstart = () => { talking = true; measure(); };
    u.onend = u.onerror = () => { talking = false; };
    speechSynthesis.speak(u);
    return true;
  },
  // Every QR code that can be read on these displays.
  async codes({ displays }) {
    const out = [];
    for (const { id, n } of displays) {
      const video = await ensureScreen(id);
      const c = canvasOf(video.videoWidth, video.videoHeight), ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0);
      for (const f of findCodes(ctx.getImageData(0, 0, c.width, c.height))) if (!out.some((o) => o.text === f.text)) out.push({ ...f, n });
    }
    return out;
  },
  // Looks through the webcam until a code is found or the time is up. The camera is on only for that long.
  async cameraCodes({ seconds = 12 }) {
    cameraOff = false; // A stop from before this scan does not count.
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    try {
      const video = Object.assign(document.createElement('video'), { muted: true, srcObject: stream });
      await video.play();
      const until = performance.now() + seconds * 1000;
      while (performance.now() < until && !cameraOff) {
        if (video.videoWidth) {
          const c = canvasOf(video.videoWidth, video.videoHeight), ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0);
          const found = findCodes(ctx.getImageData(0, 0, c.width, c.height), { quick: true });
          if (found.length) return found;
        }
        await sleep(120);
      }
      return [];
    } finally { cameraOff = false; stream.getTracks().forEach((t) => t.stop()); }
  },
  cameraStop() { cameraOff = true; },
  mute({ muted: m }) { muted = m; },
  play({ data }) { play(data); },
  hush,
};
window.anansi.on('sense', async ({ id, op, args }) => {
  try { window.anansi.send('sense-reply', { id, result: await OPS[op](args) }); } catch (e) { window.anansi.send('sense-reply', { id, error: e.message || String(e) }); }
});
speechSynthesis.getVoices(); // Windows fills this list the first time it is asked for.
