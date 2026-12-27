// The quick call with High John: the microphone goes to him and his voice comes back at once, like on a video call. Press again, or Escape, to hang up.
// The line itself is in src/main/home/talk.cjs. This file listens, plays, and shows the call. Sound is never kept.
import { h, fill, icon, call, dialog, toast } from './lib.js';
import { state, on, emit, nav } from './state.js';
import { cancel, voiceState } from './voice.js';
import { showNotch, hideNotch, setLevel } from './notch.js';
export const live = { on: false, muted: false, talking: false, loud: 0, word: '', doing: '', you: '', them: '', tokens: 0, since: 0 };
let at = null, els = null;
const RATE = 24000, tell = () => { draw(); emit('john-call', live); };

// Pieces of his voice, one after the other. When you start to talk he stops at once.
class Voice {
  constructor(ctx) { this.ctx = ctx; this.out = ctx.createAnalyser(); this.out.fftSize = 512; this.out.connect(ctx.destination); this.on = new Set(); this.next = 0; }
  play(u) { const n = u.byteLength >> 1; if (!n) return; const v = new DataView(u.buffer, u.byteOffset, n * 2), b = this.ctx.createBuffer(1, n, RATE), f = b.getChannelData(0); for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.out); this.next = Math.max(this.next, this.ctx.currentTime + 0.05); s.start(this.next); this.next += b.duration; this.on.add(s); s.onended = () => { this.on.delete(s); if (!this.on.size) this.idle?.(); }; }
  hush() { for (const s of this.on) { s.onended = null; try { s.stop(); } catch { /* not started */ } } this.on.clear(); this.next = 0; this.idle?.(); }
  level() { if (!this.on.size) return 0; const d = this.buf ||= new Float32Array(this.out.fftSize); this.out.getFloatTimeDomainData(d); let q = 0; for (const x of d) q += x * x; return Math.min(1, Math.sqrt(q / d.length) * 5); }
}
const problem = e => e.code === 'no-key' || e.code === 'private' ? dialog({ title: e.code === 'private' ? 'Offline mode is on' : 'High John needs your Gemini key', body: h('p', e.message), actions: [{ label: 'Cancel', value: null }, { label: e.code === 'private' ? 'Open Offline mode' : 'Open AI settings', value: true, primary: true }] }).then(v => { if (v) nav.go(e.code === 'private' ? 'settings/offline' : 'settings/ai'); }) : toast(e.message, { bad: true });

export async function callJohn() {
  if (live.on) { hangUp(); return; } if (voiceState.on || voiceState.talk || voiceState.phase) cancel();
  const me = at = { mic: null, ctx: null, voice: null, clock: null, bye: false }; Object.assign(live, { on: true, muted: false, talking: false, loud: 0, word: 'Calling', doing: '', you: '', them: '', tokens: 0, since: Date.now() }); state.onCall = true; tell();
  try {
    // The line opens while Windows opens the microphone, so nobody waits for both.
    const line = call('john:call'); line.catch(() => {}); let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { await line; throw new Error('Golem cannot reach a microphone. Check Windows Settings, Privacy, Microphone.'); }
    me.mic = stream; if (at !== me) { close(me); return; } const ctx = me.ctx = new AudioContext(); me.voice = new Voice(ctx); me.voice.idle = () => { live.talking = false; loud(0); if (me.bye) hangUp(); else tell(); }; for (const u of me.early || []) me.voice.play(u);
    await ctx.audioWorklet.addModule('js/recorder.js'); await line; if (at !== me) { close(me); return; } const node = me.node = new AudioWorkletNode(ctx, 'golem-recorder'), empty = new Uint8Array(0); let n = 0;
    node.port.onmessage = e => { if (at !== me) return; if (live.muted) { if (n++ % 60 === 0) call('john:sound', { data: empty }).catch(() => {}); return; } const f = e.data.out, u = new Int16Array(f.length); let q = 0; for (let i = 0; i < f.length; i++) { u[i] = Math.max(-1, Math.min(1, f[i])) * 32767; q += f[i] * f[i]; } if (!live.talking) setLevel(Math.sqrt(q / f.length) * 7); call('john:sound', { data: new Uint8Array(u.buffer) }).catch(() => {}); };
    ctx.createMediaStreamSource(stream).connect(node); me.clock = setInterval(() => { if (els) els.clock.textContent = time(); }, 1000); me.look = setInterval(() => { if (live.talking) loud(me.voice.level()); }, 120);
  } catch (e) { if (at === me) { over(); call('john:hang').catch(() => {}); problem(e); } }
}
const loud = v => { live.loud = v; setLevel(v); emit('john-loud', v); };
function close(me) { clearInterval(me.clock); clearInterval(me.look); me.voice?.hush(); if (me.node) me.node.port.onmessage = null; me.mic?.getTracks().forEach(t => t.stop()); me.ctx?.close().catch(() => {}); }
function over() { const me = at; at = null; if (me) { if (me.voice) me.voice.idle = null; close(me); } Object.assign(live, { on: false, talking: false, loud: 0 }); state.onCall = false; emit('john-loud', 0); tell(); }
export function hangUp() { if (!live.on) return; over(); call('john:hang').catch(() => {}); }
function mute() { live.muted = !live.muted; if (live.muted) call('john:mute').catch(() => {}); tell(); }

on('john-sound', u => { if (!at) return; const v = new Uint8Array(u); if (!at.voice) { (at.early ||= []).push(v); return; } if (!live.talking) { live.talking = true; live.doing = ''; tell(); } at.voice.play(v); });
on('john-call', m => {
  if (!m.t || !at) return; if (m.t === 'ready') live.word = ''; else if (m.t === 'wait') live.word = 'Connecting again'; else if (m.t === 'hush') { at.voice?.hush(); return; } else if (m.t === 'doing') live.doing = m.text; else if (m.t === 'use') live.tokens = m.in + m.out; else if (m.t === 'bye') { at.bye = true; if (!at.voice?.on.size) hangUp(); return; }
  else if (m.t === 'words') { if (m.who === 'owner') { if (!live.mine) live.them = ''; live.mine = true; live.you = m.text; } else { live.mine = false; live.them = m.text; } } else if (m.t === 'end') { over(); if (m.why) toast(m.why); return; } tell();
});
// On the lock, when the window closes and on Escape the call ends and the microphone is let go.
on('voice-state', v => { if (live.on && (v.on || v.talk)) hangUp(); }); on('locked', () => { if (live.on) over(); }); addEventListener('pagehide', () => { if (live.on) call('john:hang').catch(() => {}); }); addEventListener('keydown', e => { if (e.key === 'Escape' && live.on && !document.querySelector('dialog[open], .popmenu')) hangUp(); });

// ---- what you see ----
// The call lives in the notch: who talks, the words, how long it goes on, and the button to end it.
const time = () => { const s = Math.floor((Date.now() - live.since) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function draw() {
  if (!live.on) { els = null; hideNotch(); return; }
  if (!els) { const clock = h('span.muted.small.counts', time()), mic = h('button.icon', { onclick: mute }); els = { clock, mic, strip: h('div.call-float.incall.john-call', { role: 'group', 'aria-label': 'Call with High John' }, clock, mic, h('button.btn.sm.danger', { onclick: hangUp }, 'Hang up')) }; }
  if (els.muted !== live.muted) { els.muted = live.muted; fill(els.mic, icon(live.muted ? 'mute' : 'mic', 16)); els.mic.title = live.muted ? 'Unmute' : 'Mute'; els.mic.setAttribute('aria-label', els.mic.title); els.mic.setAttribute('aria-pressed', String(live.muted)); }
  const text = live.word || live.doing || (live.talking ? live.them || 'High John' : live.muted ? 'You are muted' : live.mine && live.you ? live.you : 'High John is listening');
  showNotch({ who: live.talking ? 'theirs' : live.word || live.doing || live.muted ? 'wait' : 'mine', text, mic: !live.muted && !live.word, strip: els.strip });
}
