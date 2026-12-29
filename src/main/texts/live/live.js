// The page of a live call: microphone and camera go to High John, Tutor bot or Chronos, the voice comes back. Nothing is stored here.
// The camera is on only while the sign says so. Leaving the page ends the call.
import { Track, gray, SIDE } from '/live/track.js';
import { Ear } from '/live/ear.js';
import { Figure, seated } from '/live/figure/figure.js';
const app = document.getElementById('app'), $ = (tag, props = {}, ...kids) => { const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' '); for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
const NAME = { john: 'High John', tutor: 'Tutor bot', chronos: 'Chronos' }, ABOUT = { john: 'Ask about anything around you, or have things marked on your screen.', tutor: 'Show a math problem, or practice a language out loud.', chronos: 'Brainstorm how to make or do something.' };
const PHONE = /iPhone|iPad|Android/.test(navigator.userAgent), COLORS = ['#ffcf5c', '#6fd3ff', '#8ce99a', '#ff9ecb', '#c7a6ff', '#ffa066'], num = n => n.toLocaleString('en-US');
// ---- which camera ----
// The choice stays on this device. A camera is found again by its id, and by its name when the browser gave it a new id.
const kept = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('golem-' + k)); localStorage.setItem('golem-' + k, JSON.stringify(v)); } catch { /* a private window keeps nothing */ } return null; };
const cameras = async () => (await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) || []).filter(d => d.kind === 'videoinput' && d.deviceId && d.label).map(d => ({ id: d.deviceId, label: d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') }));
const same = (list, c) => c && (list.find(x => x.id === c.id) || list.find(x => x.label === c.label)) || null;
const GOPRO = 'For a GoPro HERO8 Black to HERO13 Black: install GoPro\'s own Webcam app on this computer, connect the camera with its USB cable and wait until the app shows it. Then it is in this list. On a HERO8 or HERO9, first set USB Connection to GoPro Connect.';
// A webcam that looks at you is shown like a mirror. A camera that looks at things is not, or words would be the wrong way round.
const mirrored = (track, back) => { const f = track?.getSettings?.().facingMode; return f ? f === 'user' : !back && !/gopro|capture|cam ?link|obs|virtual|usb video|document/i.test(track?.label || ''); };
const ask = async (path, body) => { const r = await fetch('/live/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.e || 'no'); return d; };
let me = null, about = '', who = 'john', call = null, wantCam = true, note = '';

function closed(text) { app.replaceChildren($('div.start', {}, $('h1', {}, 'This link does not work any more'), $('p.muted', {}, text))); }
function start() {
  app.className = ''; const cam = $('input', { type: 'checkbox', checked: wantCam, onchange: () => { wantCam = cam.checked; } }), topic = (t, label) => $('button.chip', { type: 'button', onclick: () => begin('tutor', t) }, label), pick = w => $('button', { type: 'button', onclick: () => begin(w) }, $('b', {}, 'Call ' + NAME[w]), $('span.muted.small', {}, ABOUT[w]));
  const keep = $('button.link', { type: 'button', onclick: async () => { try { me = { ...me, ...await ask('keep', {}) }; note = 'This device stays signed in for 90 days. Save this page as a bookmark to call again.'; } catch { note = 'That did not work. Open a new link.'; } start(); } }, 'Keep this device signed in, so I can call without a new link'), leave = $('button.link', { type: 'button', onclick: async () => { await ask('leave', {}).catch(() => {}); closed('This device is signed out. Get a new link from High John or from Golem on your computer.'); } }, 'Sign this device out');
  const lens = $('div.lens'), choose = async () => {
    const list = await cameras(), now = same(list, kept('camera')); if (!lens.isConnected) return;
    if (!list.length) { lens.replaceChildren($('button.link', { type: 'button', onclick: async () => { try { (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach(t => t.stop()); } catch { lens.append($('p.small', { role: 'status' }, 'Allow the camera for this page first.')); return; } choose(); } }, 'Pick a camera, such as your GoPro')); return; }
    const sel = $('select', { 'aria-label': 'Camera', onchange: () => kept('camera', list.find(c => c.id === sel.value) || null) }, $('option', { value: '' }, 'The usual camera'), list.map(c => $('option', { value: c.id, selected: c.id === now?.id }, c.label))); lens.replaceChildren($('label.pick', {}, 'Camera', sel), !list.some(c => /gopro/i.test(c.label)) && !PHONE ? $('details.small.muted', {}, $('summary', {}, 'Where is my GoPro?'), GOPRO) : '');
  }; navigator.mediaDevices && (navigator.mediaDevices.ondevicechange = choose);
  app.replaceChildren($('div.start', {}, me.old && $('p.old', { role: 'status' }, 'This call page is from an older Golem. In Golem on your computer, open Systems, Texting and calls, and press Set up again.'), $('h1', {}, me.name ? `Hi ${me.name}, who do you want to call?` : 'Who do you want to call?'), note && $('p', { role: 'status' }, note), $('div.who', {}, pick('john'), pick('chronos'), pick('tutor'), $('div.topics', {}, $('span.muted.small', {}, 'Tutor bot, right away with:'), topic('math', 'Math'), topic('french', 'French'))), $('label.check', {}, cam, 'Start with the camera on'), lens, $('p.muted.small', {}, 'Your voice and one picture a second go to Google\'s Gemini through your own helper. Sound and pictures are not saved there. The words of the call are, so you can read them in Golem. On Gemini\'s free plan Google may use what it gets to improve its products, so keep private things and other people out of the picture.'), me.kept ? null : keep, leave)); choose();
}

// ---- sound out: pieces of 24 kHz sound, one after the other, dropped at once when the owner starts to talk ----
class Voice {
  constructor(ctx, onTalk) { this.ctx = ctx; this.gain = ctx.createGain(); this.tap = ctx.createAnalyser(); this.tap.connect(this.gain); this.gain.connect(ctx.destination); this.at = 0; this.on = new Set(); this.onTalk = onTalk; }
  play(bytes) { const n = bytes.byteLength >> 1; if (!n) return; const v = new DataView(bytes), b = this.ctx.createBuffer(1, n, 24000), f = b.getChannelData(0); for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.tap); this.at = Math.max(this.at, this.ctx.currentTime + 0.06); s.start(this.at); this.at += b.duration; this.on.add(s); this.onTalk(true); s.onended = () => { this.on.delete(s); if (!this.on.size) this.onTalk(false); }; }
  // A little softer while somebody seems to speak, until it is clear whether that was meant for the agent.
  soft(on) { this.gain.gain.setTargetAtTime(on ? 0.35 : 1, this.ctx.currentTime, 0.04); }
  get talking() { return this.on.size > 0; }
  hush() { this.soft(false); for (const s of this.on) { s.onended = null; try { s.stop(); } catch { /* not started */ } } this.on.clear(); this.at = 0; this.onTalk(false); }
}
class LiveCall {
  // The small figure of whom you talk to. It comes when the call already works, and the call never waits for it.
  async sit() {
    if (!seated(this.who) || this.over || this.figure || kept('figure') === false) return; const f = this.figure = new Figure(this.who, { tap: this.voice?.tap, state: () => ({ talking: !!this.voice?.talking, hears: this.hearing && !this.muted }), gone: () => { if (this.figure === f) { this.figure = null; this.unseated = true; this.draw(); } } });
    let ok = false; try { ok = await f.load(); } catch { /* the call goes on without it */ } if (this.figure !== f) return; if (!ok) { f.stop(); this.figure = null; this.unseated = true; } this.seen = ok; this.draw();
  }
  seat(on) { kept('figure', on); if (on) { this.sit(); this.draw(); } else { this.figure?.stop(); this.figure = null; this.seen = false; this.draw(); } }
  constructor(w) { this.ear = new Ear(); this.near = []; this.vain = 0; this.who = w; this.muted = false; this.back = PHONE; this.flip = false; this.pick = kept('camera'); this.sharp = !!kept('sharp'); this.list = []; this.open = ''; this.marks = []; this.lines = { you: '', them: '' }; this.video = $('video', { muted: true, autoplay: true, playsInline: true, 'aria-label': 'Your camera' }); this.canvas = document.createElement('canvas'); this.tiny = document.createElement('canvas'); this.tiny.width = this.tiny.height = 16; this.small = document.createElement('canvas'); this.layer = $('div.marks', { 'aria-hidden': 'true' }); this.tokens = 0; this.used = [0, 0]; this.state = 'Calling…'; this.tries = 0; }
  async begin() {
    this.draw(); const Ctx = window.AudioContext || window.webkitAudioContext; this.ctx = new Ctx(); this.ctx.resume(); this.voice = new Voice(this.ctx, on => app.classList.toggle('talking', on));
    try { this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { return this.end('Allow the microphone for this page, then call again.'); } if (this.over) { this.mic.getTracks().forEach(t => t.stop()); return undefined; }
    await this.ctx.resume(); await this.ctx.audioWorklet.addModule('/live/mic.js'); this.node = new AudioWorkletNode(this.ctx, 'golem-recorder'); this.node.port.onmessage = e => this.sound(e.data.out); this.ctx.createMediaStreamSource(this.mic).connect(this.node);
    if (wantCam) await this.camera(true); if (navigator.mediaDevices) navigator.mediaDevices.ondevicechange = () => this.plugged(); this.wake = await navigator.wakeLock?.request('screen').catch(() => null); if (this.over) return undefined; this.connect(); this.eye = setInterval(() => this.look(), 1000); this.beat = setInterval(() => this.send(JSON.stringify({ t: 'here' })), 8000); return undefined;
  }
  connect(again) {
    const ws = this.ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/live/ws?who=${this.who}${about ? '&about=' + about : ''}${this.sharp ? '&sharp=1' : ''}${again ? '&again=1' : ''}`); ws.binaryType = 'arraybuffer';
    ws.onmessage = e => {
      if (this.ws !== ws) return; if (typeof e.data !== 'string') { this.voice.play(e.data); return; } const m = JSON.parse(e.data);
      if (m.t === 'ready') { this.tries = 0; this.live = true; this.state = ''; this.last = null; this.draw(); this.sit(); } if (m.t === 'hush') { clearTimeout(this.lift); this.vain = 0; this.voice.hush(); } if (m.t === 'find') this.snap(m.n); if (m.t === 'mark') this.mark(m); if (m.t === 'unmark') this.unmark(m.label); if (m.t === 'unfound' && this.film?.n === m.n) this.film = null; if (m.t === 'use') { this.used = [m.in || 0, m.out || 0]; this.tokens = this.used[0] + this.used[1]; this.count(); } if (m.t === 'end') this.end(m.why || ''); if (m.t === 'words') { if (m.who === 'owner') { if (!this.mine) this.lines.them = ''; this.mine = true; this.lines.you = m.text; } else { this.mine = false; this.lines.them = m.text; } this.words(); }
    };
    // Walking out of the Wi-Fi breaks the line. The call goes on where it was.
    ws.onclose = () => { if (this.over || this.ws !== ws) return; this.live = false; this.voice.hush(); if (++this.tries > 4) { this.end('The connection broke off.'); return; } this.state = 'Connecting again…'; this.draw(); setTimeout(() => { if (!this.over) this.connect(true); }, 700 * this.tries); };
  }
  send(v) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 600_000) this.ws.send(v); }
  // Whether a voice is there, heard on this device. Only while the agent talks it matters: then the helper gets to know, and the agent goes on softer.
  // Doors, dishes and typing do nothing. Three times for nothing in a row, such as a TV, and it does not get softer any more until somebody did speak.
  listen(f) {
    const h = this.ear.hear(f), talking = this.voice.talking; this.hearing = h.on; if (h.loud && !talking) { this.near.push(h.level); if (this.near.length > 200) this.near.shift(); } if (h.on) { this.peak = Math.max(this.peak ?? -99, h.level); }
    if (h.began) { this.peak = h.level; if (talking) { const usual = this.near.length > 20 ? [...this.near].sort((a, b) => a - b)[this.near.length >> 1] : null; this.noted = true; this.send(JSON.stringify({ t: 'voice', on: true, far: usual !== null && h.level < usual - 12 })); if (this.vain < 3) { this.voice.soft(true); clearTimeout(this.lift); this.lift = setTimeout(() => { this.vain++; this.voice.soft(false); }, 1800); } } }
    if (h.ended && this.noted) { this.noted = false; this.send(JSON.stringify({ t: 'voice', on: false })); }
  }
  sound(f) { if (this.muted || !this.live) return; this.listen(f); const n = new DataView(new ArrayBuffer(1 + f.length * 2)); n.setUint8(0, 1); for (let i = 0; i < f.length; i++) n.setInt16(1 + i * 2, Math.max(-1, Math.min(1, f[i])) * 32767, true); this.send(n.buffer); }
  tell(text) { clearTimeout(this.told); this.state = text; this.draw(); this.told = setTimeout(() => { if (this.live) { this.state = ''; this.draw(); } }, 7000); }
  // The camera that was picked, as sharp as it goes up to 1080p. When it is not there, the usual one, and the page says so.
  async camera(on) {
    this.unmark(); this.cam?.getTracks().forEach(t => { t.onended = null; t.stop(); }); this.cam = null; this.video.srcObject = null; let said = '', wait = null; const turn = this.turn = (this.turn || 0) + 1;
    if (on) {
      const list = await cameras(), one = same(list, this.pick), size = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, tries = [...(one ? [{ deviceId: { exact: one.id }, ...size }] : []), { facingMode: this.back ? 'environment' : 'user', ...(PHONE ? { width: { ideal: 1280 }, height: { ideal: 720 } } : size) }];
      for (const video of tries) { try { wait = await navigator.mediaDevices.getUserMedia({ video }); break; } catch (e) { if (e.name === 'NotAllowedError') break; } }
      if (this.over || turn !== this.turn) { wait?.getTracks().forEach(t => t.stop()); return; } this.cam = wait; this.list = await cameras(); const t = wait?.getVideoTracks()[0], got = t && this.list.find(c => c.id === t.getSettings().deviceId);
      // Before the camera was allowed once, the browser hides the names. So the picked one is looked for again now.
      if (this.pick && !one && !this.again && same(this.list, this.pick) && got?.id !== same(this.list, this.pick).id) { this.again = true; await this.camera(true); this.again = false; return; }
      this.now = got || (t ? { id: t.getSettings().deviceId, label: t.label } : null); if (!wait) said = 'Allow the camera for this page, and close other programs that use it.'; else if (this.pick && got && got.label !== this.pick.label) said = `${this.pick.label} is not there. Using ${got.label}.`;
      if (t) { this.flip = mirrored(t, this.back); t.onended = () => { this.cam = null; this.lostCam = true; this.camera(true).then(() => { this.lostCam = false; }); }; this.video.srcObject = wait; this.video.play().catch(() => {}); }
    }
    this.off = !this.cam; this.last = null; if (said) this.tell(said); else this.draw();
  }
  // A camera was plugged in or pulled out. The picked one is used again as soon as it is back.
  async plugged() { this.list = await cameras(); if (this.over) return; const mine = same(this.list, this.pick); if (this.cam && mine && this.now?.id !== mine.id) await this.camera(true); else this.draw(); }
  choose(c) { this.pick = c; kept('camera', c); this.open = ''; this.camera(true); }
  sharper(on) { this.sharp = on; kept('sharp', on); this.last = null; this.send(JSON.stringify({ t: 'sharp', on })); this.draw(); }
  // A picture as a file, small enough for the way out also when the camera sees a lot of detail.
  async jpeg(c, q) { for (;; q -= 0.2) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (!b) return null; if (b.size < 860_000 || q < 0.4) return new Uint8Array(await b.arrayBuffer()); } }
  // One picture a second. One that shows the same as the last is left out for up to eight seconds, because every picture counts at Gemini.
  async look(close = false) {
    if (!this.live || this.busy) return; const c = this.canvas, g = c.getContext('2d'); if (!this.cam) { if (!this.off) return; this.off = false; c.width = 512; c.height = 288; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.textAlign = 'center'; g.fillText('Camera is off', 256, 156); }
    else {
      const w = this.video.videoWidth, h = this.video.videoHeight; if (!w) return; const k = Math.min(1, (close ? 1536 : this.sharp ? 1280 : 768) / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(this.video, 0, 0, c.width, c.height);
      if (!close) { const t = this.tiny.getContext('2d', { willReadFrequently: true }); t.drawImage(c, 0, 0, 16, 16); const now = t.getImageData(0, 0, 16, 16).data; let d = 0; if (this.last) for (let i = 0; i < now.length; i += 4) d += Math.abs(now[i] - this.last[i]) + Math.abs(now[i + 1] - this.last[i + 1]) + Math.abs(now[i + 2] - this.last[i + 2]); if (this.last && d / 768 < 2.5 && Date.now() - this.shown < 8000) return; this.last = now; this.shown = Date.now(); }
    }
    this.busy = true; try { const u = await this.jpeg(c, close || this.sharp ? 0.85 : 0.7); if (!u || this.over) return; const out = new Uint8Array(u.length + 1); out[0] = close ? 3 : 2; out.set(u, 1); this.send(out.buffer); } finally { this.busy = false; }
  }
  // ---- the marks on what they point at: rings, arrows and highlights ----
  // The camera picture, small and without color, for the tracker. It never leaves this device.
  grab(from = this.video, w = from.videoWidth, h = from.videoHeight) { const k = SIDE / Math.max(w, h), c = this.small, W = Math.round(w * k), H = Math.round(h * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(from, 0, 0, W, H); return gray(g.getImageData(0, 0, W, H).data, W, H); }
  // High John wants to point: one sharp picture goes to him, and from this moment on the small ones are kept until he says where the thing is.
  async snap(n) {
    const w = this.video.videoWidth, h = this.video.videoHeight; if (!this.cam || !w) { this.send(new Uint8Array([4, n]).buffer); return; } const c = document.createElement('canvas'), k = Math.min(1, 1536 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(this.video, 0, 0, c.width, c.height);
    this.film = { n, first: this.grab(c, w, h), rest: [] }; this.run(); const u = await this.jpeg(c, 0.85), out = new Uint8Array(u.length + 2); out[0] = 4; out[1] = n; out.set(u, 2); this.send(out.buffer);
  }
  // marks: what was found in that picture. add: the marks from before stay. again: the number of a mark that lost its thing, so only that one moves.
  async mark({ n, how, add, again, marks }) {
    const film = this.film, shown = (count, mine = []) => this.send(JSON.stringify({ t: 'shown', n, count, mine: mine.map(m => m.label), all: this.marks.map(m => m.label) })); if (film?.n !== n) { shown(0); return; } const { w, h } = film.first, found = marks.map(({ box: [x0, y0, x1, y1], label, what }) => { const box = { x: x0 / 1000 * w, y: y0 / 1000 * h, w: (x1 - x0) / 1000 * w, h: (y1 - y0) / 1000 * h }; return { box, label, what, how, asks: 0, seen: performance.now(), since: performance.now(), track: new Track(film.first, box) }; });
    // Catches up with what the camera did since that picture.
    for (let i = 0; film.rest.length; i++) { const f = film.rest.shift(); for (const m of found) m.track.step(f.p, f.t); if (i % 3 === 2) await new Promise(r => setTimeout(r)); if (this.film !== film) { shown(0); return; } } this.film = null; const name = m => m.label.toLowerCase();
    const share = (a, b) => { const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return x > 0 && y > 0 ? x * y / (a.w * a.h + b.w * b.h - x * y) : 0; }, spot = m => m.track.box, away = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2); let fresh = found;
    if (again) {
      // Looked for again. Taken away meanwhile: it stays away. Back by itself: nothing to do. And it never lands on something that has a mark already.
      const old = this.marks.find(m => m.id === again), rest = this.marks.filter(m => m !== old && m.track.on); if (!old || old.track.on) { shown(old ? 1 : 0); return; } const one = found.filter(f => !rest.some(m => share(spot(m), spot(f)) > 0.4)).sort((a, b) => away(spot(a), spot(old)) - away(spot(b), spot(old)))[0]; if (!one) { shown(0); return; }
      one.label = old.label; one.what = old.what; one.how = old.how; if (performance.now() - old.since < 15000) one.asks = old.asks; this.drop(old); fresh = [one];
    } else if (!add) this.unmark();
    else {
      // One mark for one thing. The same name on something else is another thing of its kind, unless the first one is out of sight.
      for (const m of [...this.marks]) if (fresh.some(f => share(spot(m), spot(f)) > 0.5 || (name(f) === name(m) && !m.track.on))) this.drop(m);
      for (const f of fresh) { const had = new Set(this.marks.map(name)); if (had.has(name(f))) { let k = 2; while (had.has(`${name(f)} ${k}`)) k++; f.label += ' ' + k; } }
    }
    for (const m of fresh) {
      while (this.marks.length >= COLORS.length) this.drop(this.marks[0]); m.id = this.nth = (this.nth || 0) + 1; m.el = $('div.mark.' + how, {}, how === 'arrow' && $('i'), $('span', {}, m.label)); m.el.style.setProperty('--c', COLORS.find(c => !this.marks.some(x => x.color === c)) || COLORS[0]); m.color = m.el.style.getPropertyValue('--c'); this.marks.push(m); this.layer.append(m.el);
      if (m.track.over) { this.place(m, m.box, w, h); m.plain = true; setTimeout(() => { if (this.marks.includes(m)) { this.drop(m); this.draw(); } }, 4000); } // nothing in it to follow, so it is only shown for a moment
      else if (m.track.on) this.place(m, m.track.box, w, h); else m.el.hidden = true;
    } this.draw(); this.run(); shown(fresh.filter(m => !m.el.hidden).length, fresh);
  }
  drop(m) { m.el.remove(); this.marks = this.marks.filter(x => x !== m); }
  unmark(label = '') { const l = label.toLowerCase(), had = this.marks.length; for (const m of [...this.marks]) if (!l || m.label.toLowerCase() === l) this.drop(m); if (!l) this.film = null; if (had && this.live && !this.over) this.draw(); }
  // Every picture that the camera shows, at the moment it is shown, and only while there is something to follow. A slow device gets fewer.
  // Working it out takes a moment, so a mark is put where its thing has got to by then.
  run() {
    if (this.going) return; this.going = true; const tick = () => {
      const follow = this.marks.filter(m => !m.plain); if (this.over || !this.cam || (!this.film && !follow.length)) { this.going = false; return; } const t = performance.now(), next = () => { const took = performance.now() - t, v = this.video; this.took = (this.took ?? took) * 0.9 + took * 0.1; if (!v.requestVideoFrameCallback) { setTimeout(tick, Math.max(33 - took, took / 2)); return; } const wait = () => { let done = false; const go = () => { if (!done) { done = true; clearTimeout(late); tick(); } }, late = setTimeout(go, 250); v.requestVideoFrameCallback(go); }; if (took > 40) setTimeout(wait, took / 3); else wait(); };
      if (!this.video.videoWidth) { next(); return; } const p = this.grab(), old = this.film?.first || follow[0].track.p[0]; if (p.w !== old.w || p.h !== old.h) { this.unmark(); this.film = null; next(); return; } // the phone was turned
      if (this.film && (!this.film.rest.length || t - this.film.rest.at(-1).t > 60)) { this.film.rest.push({ p, t }); if (this.film.rest.length > 80) this.film.rest = this.film.rest.filter((_, i) => i % 2); } // a slow answer still finds its way: fewer pictures, never none
      let gone = false, n = 0;
      // The one that waited longest goes first. When there is no time left for the others, they go on as they were going, until the next picture.
      for (const m of [...follow].sort((a, b) => (a.did || 0) - (b.did || 0))) { if (n && performance.now() - t > 22) { if (m.track.on && !m.el.hidden) this.place(m, m.track.ahead(performance.now() - m.did + 12), p.w, p.h); continue; } n++; m.did = t; const b = m.track.step(p, t); if (b) this.place(m, m.track.ahead(performance.now() - t + 12), p.w, p.h); else m.el.hidden = true;
        // Lost for a second: Gemini is asked where it is now, a few times and each time later. After half a minute it is given up.
        if (b) m.seen = t; else { if (t - m.seen > 1000 && m.asks < 4 && t > (m.next || 0)) { m.next = t + 3000 * 2 ** m.asks++; this.send(JSON.stringify({ t: 'lost', id: m.id, what: m.what, label: m.label, how: m.how })); } if (t - m.seen > 30000) { this.drop(m); gone = true; } } } if (gone) this.draw(); next();
    }; tick();
  }
  // From the small picture to the place on the screen, where the picture may be mirrored and have black bars.
  place(m, b, w, h) {
    const W = this.video.clientWidth, H = this.video.clientHeight, k = Math.min(W / w, H / h), s = m.el.style, left = (W - w * k) / 2 + (this.flip ? w - b.x - b.w : b.x) * k, top = (H - h * k) / 2 + b.y * k, bw = b.w * k, bh = b.h * k; m.el.hidden = false;
    // The arrow stands above the thing, or below it when there is no room. When the thing fills the picture, it points at its middle.
    if (m.how === 'arrow') { const over = top > 190, up = !over && H - top - bh > 230, y = over ? top : up ? top + bh : top + bh / 2; m.el.classList.toggle('up', up); s.transform = `translate(${(left + bw / 2).toFixed(1)}px,${y.toFixed(1)}px)`; return; }
    const pad = 8, y = top - pad; s.transform = `translate(${(left - pad).toFixed(1)}px,${y.toFixed(1)}px)`; s.width = (bw + pad * 2).toFixed(1) + 'px'; s.height = (bh + pad * 2).toFixed(1) + 'px'; m.el.classList.toggle('low', y < 110);
  }
  count() { if (this.meter) { this.meter.firstChild.textContent = num(this.tokens); this.meter.setAttribute('aria-label', `${num(this.tokens)} tokens so far`); } if (this.sum) this.sum.textContent = `${num(this.used[0])} for what went to Gemini and ${num(this.used[1])} for the answers.`; }
  words() { this.box?.replaceChildren(...[this.lines.you && $('p.you', {}, 'You: ' + this.lines.you), this.lines.them && $('p', {}, $('b', {}, NAME[this.who] + ': '), this.lines.them)].filter(Boolean)); if (this.box) this.box.scrollTop = this.box.scrollHeight; }
  draw() {
    if (this.over) return; const on = !!this.cam, btn = (label, fn, o = {}) => $('button', { type: 'button', onclick: fn, ...o }, label); this.video.className = this.flip ? 'front' : ''; this.box = $('div.said', { 'aria-live': 'polite' }); const sheet = name => { this.open = this.open === name ? '' : name; this.draw(); };
    this.meter = $('button.count', { type: 'button', title: 'What Gemini counted for this call', 'aria-expanded': String(this.open === 'count'), onclick: () => sheet('count') }, $('b'), $('span', {}, 'tokens')); this.sum = null; let panel = null;
    if (this.open === 'count') panel = $('div.sheet', {}, $('b', {}, 'Tokens in this call'), this.sum = $('p'), $('p.muted.small', {}, 'Gemini counts them, and the number goes up after each answer.'));
    if (this.open === 'cams') panel = $('div.sheet', { role: 'group', 'aria-label': 'Camera' }, $('b', {}, 'Camera'), this.list.map(c => $('button.cam', { type: 'button', 'aria-pressed': String(on && c.id === this.now?.id), onclick: () => this.choose(c) }, c.label)), !this.list.length && $('p.muted.small', {}, 'Turn the camera on once, then every camera is listed here.'), !PHONE && !this.list.some(c => /gopro/i.test(c.label)) && $('details.small.muted', {}, $('summary', {}, 'Where is my GoPro?'), GOPRO),
      $('label.check', {}, $('input', { type: 'checkbox', checked: this.sharp, onchange: e => this.sharper(e.target.checked) }), $('span', {}, 'Sharper pictures for Gemini', $('span.muted.small.under', {}, 'Better for small print. Each picture then takes about four times as many tokens.'))));
    this.count(); const him = this.seen && this.figure?.el; app.classList.toggle('sat', !!him); app.classList.toggle('dark', !on);
    const back = on ? $('div.stage', {}, this.video, this.layer) : him ? null : $('div.face', {}, $('div.ring', { 'aria-hidden': 'true' }, NAME[this.who][0])), over = [ $('div.top', {}, $('div.grow', {}, $('b', {}, NAME[this.who]), $('div.small.muted', { role: 'status' }, this.state || 'On the call')), $(on ? 'span.sign' : 'span.sign.off', { role: 'status' }, $('i'), on ? `Camera on, ${NAME[this.who]} sees this` : 'Camera off')),
      $('div.foot', {}, this.box, panel, $('div.bar', {}, this.meter, btn(this.muted ? 'Unmute' : 'Mute', () => { this.muted = !this.muted; if (this.muted) this.send(JSON.stringify({ t: 'mute' })); this.draw(); }, { 'aria-pressed': String(this.muted) }), btn(on ? 'Camera off' : 'Camera on', () => this.camera(!on)), on && PHONE && btn('Turn camera', () => { this.back = !this.back; this.pick = null; kept('camera', null); this.camera(true); }), btn('Switch camera', () => sheet('cams'), { 'aria-expanded': String(this.open === 'cams') }), seated(this.who) && !this.unseated && btn(kept('figure') === false ? `Show ${NAME[this.who]}` : `Hide ${NAME[this.who]}`, () => this.seat(kept('figure') === false)), on && btn('Look closely', () => this.look(true)), this.marks.length > 0 && btn('Clear marks', () => this.unmark()), btn('End call', () => { this.send(JSON.stringify({ t: 'stop' })); this.end('The call has ended.'); }, { className: 'end' })))];
    // He stays where he is while everything around him is drawn anew, or he would flicker.
    for (const n of [...app.childNodes]) if (n !== him) n.remove(); if (him && him.parentNode !== app) app.append(him); if (back) app.prepend(back); app.append(...over); this.words(); if (on) this.video.play().catch(() => {});
  }
  end(why) { if (this.over) return; this.over = true; if (navigator.mediaDevices) navigator.mediaDevices.ondevicechange = null; clearTimeout(this.told); this.unmark(); clearInterval(this.eye); clearInterval(this.beat); this.voice?.hush(); this.figure?.stop(); this.figure = null; for (const s of [this.mic, this.cam]) s?.getTracks().forEach(t => t.stop()); this.video.srcObject = null; try { this.ws?.close(); } catch { /* closed already */ } this.ctx?.close().catch(() => {}); this.wake?.release().catch(() => {}); call = null; note = why || 'The call has ended.'; start(); }
}
function begin(w, t = '') { note = ''; who = w; about = t; call = new LiveCall(w); call.begin().catch(() => call?.end('The call could not start. Try again.')); }
const gone = why => { if (call) { call.send(JSON.stringify({ t: 'stop' })); call.end(why); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) gone('The call ended when you left this page, so the camera is off.'); }); addEventListener('pagehide', () => gone(''));
(async () => {
  const [code, w] = location.hash.slice(1).split('.'); history.replaceState(null, '', '/live'); if (NAME[w]) who = w; let bad = '';
  if (code) try { await ask('open', { code }); } catch (e) { bad = e.message; }
  try { me = await ask('me'); start(); if (w && NAME[w] && code && !bad) app.querySelectorAll('.who button')[['john', 'chronos', 'tutor'].indexOf(w)].focus(); } catch { closed(bad || code ? 'A link works once and for ten minutes. Ask High John for a new one by text, or make one in Golem on your computer.' : 'Open a new link from High John\'s text, or make one in Golem on your computer.'); }
})();
