// Opens the microphone, for talking in a chat and for the call with High John. When it does not open, this tries simpler ways first,
// and then says what is known about the reason, always with the exact words of the error. It never names a cause that it cannot see.
import { h, fill, icon, call, toast, row, run } from './lib.js';
import { state, on, nav } from './state.js';
import { showNotch, hideNotch, setLevel } from './notch.js';

const FULL = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, PLAIN = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
const wait = ms => new Promise(r => setTimeout(r, ms)), ask = audio => navigator.mediaDevices.getUserMedia({ audio });
const exact = e => `${e?.name || 'Error'}: ${e?.message || 'no more is known'}`;
// Another try only helps when a microphone is there and did not start. A no from Windows or from Golem stays a no.
const again = e => !['NotAllowedError', 'SecurityError', 'NotFoundError'].includes(e?.name);

// Resolves with { stream, how, name }. how: '' as always, 'plain' without the clean-up of the sound, 'other' another microphone than usual.
export async function openStream() {
  let first; const done = (stream, how) => ({ stream, how, name: stream.getAudioTracks()[0]?.label || '' });
  try { return done(await ask(FULL), ''); } catch (e) { first = e; }
  if (again(first)) {
    await wait(350); for (const [audio, how] of [[true, ''], [PLAIN, 'plain']]) try { return done(await ask(audio), how); } catch { /* the next way */ }
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []), mics = all.filter(d => d.kind === 'audioinput' && d.deviceId), usual = mics.find(d => d.deviceId === 'default')?.groupId;
    for (const d of mics.filter(x => !['default', 'communications'].includes(x.deviceId) && x.groupId !== usual).slice(0, 3)) try { return done(await ask({ ...FULL, deviceId: { exact: d.deviceId } }), 'other'); } catch { /* the next one */ }
  }
  throw await explain(first);
}
let told = ''; // said once, not at every word
export function tellHow({ how, name }) {
  const text = how === 'other' ? `Your usual microphone did not start, so Golem listens with ${name || 'another one'}.` : how === 'plain' ? 'Your microphone only started without echo removal. Headphones help, so that Golem does not hear itself.' : '';
  if (text && text !== told) toast(text, { ms: 9000 }); told = text || told;
}
// Listens in pieces of 50 ms: onframe({ out, level }).
export async function openMic(onframe, { quietly = false } = {}) {
  const got = await openStream(); if (!quietly) tellHow(got); const { stream } = got, ctx = new AudioContext();
  try { await ctx.audioWorklet.addModule('js/recorder.js'); } catch (e) { stream.getTracks().forEach(t => t.stop()); ctx.close(); throw e; }
  const node = new AudioWorkletNode(ctx, 'golem-recorder'); node.port.onmessage = e => onframe(e.data); ctx.createMediaStreamSource(stream).connect(node);
  return { ...got, close() { node.port.onmessage = null; stream.getTracks().forEach(t => t.stop()); if (ctx.state !== 'closed') ctx.close(); } };
}

// ---- why it did not open ----
const SWITCH = { pc: '"Microphone access" is off', apps: '"Let apps access your microphone" is off', desktop: '"Let desktop apps access your microphone" is off', golem: 'the switch for Golem is off', control: 'the switch for GolemControl is off' };
// facts: what Windows itself says about its switches. e: the error, as the browser part of Golem or Windows' speech gave it.
export function reason(e, facts = {}, sentry = {}) {
  if (sentry.locked) return { text: 'Golem is locked, so the microphone stays off. Give your PIN first.' }; if (sentry.frozen) return { text: 'Golem is frozen, so the microphone stays off. Give your PIN first.' };
  const off = Object.keys(SWITCH).find(k => facts[k] === 'deny' && (k !== 'control' || e.helper)), said = e.message || '';
  if (off) return { text: `Windows does not let Golem use the microphone: ${SWITCH[off]}. Turn it on, then try again.`, page: 'privacy-microphone' };
  if (e.name === 'NotFoundError') return { text: 'Golem finds no microphone on this PC. Plug one in, or check that it is on and picked in Windows\' sound settings.', page: 'sound' };
  if (facts.windows === 'denied' || (e.name === 'NotAllowedError' && /system/i.test(said))) return { text: 'Windows does not let Golem use the microphone. If Windows is asking you about it, answer Yes. If not, look for Golem in the microphone settings and turn it on.', page: 'privacy-microphone' };
  if (e.name === 'NotAllowedError') return { text: 'Golem\'s own permission check refused the microphone, though Golem is not locked. Quit Golem from its icon near the clock, open it again and try once more.' };
  if (/in use/i.test(said)) return { text: 'Another program is using the microphone and does not share it. Close the programs that listen or record, then try again.', page: 'sound' };
  return { text: 'Your microphone is there, but it did not start, and Windows does not say why. Another program may be holding it, or a security program may be blocking Golem. Unplugging it and plugging it in again can help too.', page: 'sound' };
}
export async function explain(e) {
  if (e.mic) return e; const facts = state.sentry?.locked || state.sentry?.frozen ? {} : await call('voice:mic').catch(() => ({})), why = reason(e, facts, state.sentry || {});
  return Object.assign(new Error(why.text), { mic: true, page: why.page || '', exact: e.helper ? e.message : exact(e), facts, helper: !!e.helper });
}
export const showMic = e => toast(`${e.message} (${e.exact})`, { bad: true, ms: 20000, action: 'Test the microphone', onaction: () => nav.go('settings/voice') });

// ---- the test in Systems, Voice ----
let test = null; const end = () => { test?.stop(); }; export const endTest = end;
on('locked', end); on('frozen', cold => { if (cold) end(); });
const open = id => run(() => call('windows:open', { id }));
const report = e => `Golem ${state.app.version || ''}, ${e.exact}. Windows: ${['windows', ...Object.keys(SWITCH)].map(k => `${k} ${e.facts?.[k] || 'not set'}`).join(', ')}.`;
// busy: is somebody talking to Golem right now. rest and back: "Hey Golem" lets go of the microphone meanwhile.
export function micTest({ busy, rest, back }) {
  const box = h('div.mic-test', { role: 'status' }), btn = h('button.btn.sm', { onclick: () => test ? end() : start() }, 'Test the microphone');
  const pages = () => h('div.row', h('button.btn.sm', { onclick: open('privacy-microphone') }, 'Open microphone settings'), h('button.btn.sm', { onclick: open('sound') }, 'Open sound settings'));
  const failed = e => fill(box, h('p', e.message), h('p.small.mic-exact', e.exact), h('div.row', h('button.btn.sm', { onclick: open(e.page || 'privacy-microphone') }, e.page === 'sound' ? 'Open sound settings' : 'Open microphone settings'), h('button.btn.sm', { onclick: run(async () => { await navigator.clipboard.writeText(report(e)); toast('Copied. It holds no names and nothing you said.'); }) }, icon('copy', 15), 'Copy the error')));
  async function start() {
    if (busy()) { toast('Stop talking to Golem or hang up first.', { bad: true }); return; }
    const me = test = { mic: null, stop() { if (test !== me) return; test = null; clearTimeout(me.timer); me.mic?.close(); hideNotch(); btn.textContent = 'Test the microphone'; back(); } }; btn.textContent = 'Stop the test'; fill(box, h('p.muted.small', 'Opening the microphone…')); let speech = null;
    try {
      await rest(); const info = await call('voice:info');
      // Windows' speech opens the microphone by itself, with a program of its own, so it is tried by itself.
      if (info.engine === 'windows') { try { await call('voice:start', { mode: 'talk' }); await call('voice:stop'); } catch (e) { speech = e.code === 'mic' ? await explain(Object.assign(e, { helper: true })) : e; } } if (test !== me) return;
      const bar = h('i'), word = h('p', 'Say something.'), name = h('b'); let loud = 0, n = 0;
      const mic = await openMic(({ level }) => {
        if (test !== me) return; if (!box.isConnected) { me.stop(); return; } const x = Math.min(1, level * 8); bar.style.setProperty('--level', x.toFixed(3)); setLevel(x); n++; if (level > 0.012) loud++;
        if (loud === 4) word.textContent = 'Golem hears you. The microphone works.'; else if (n === 120 && loud < 4) word.textContent = 'The microphone is open, but hardly any sound comes in. Check that it is not muted, and that the right one is picked in Windows\' sound settings.';
      }, { quietly: true });
      if (test !== me) { mic.close(); return; } me.mic = mic; name.textContent = mic.name || 'Windows\' usual microphone';
      const note = { plain: 'It only started without echo removal.', other: 'Your usual microphone did not start, so this is another one.' }[mic.how];
      fill(box, h('p', 'Listening with ', name), note && h('p.muted.small', note), h('div.mic-bar', { 'aria-hidden': 'true' }, bar), word, speech && h('div', h('p.muted.small', speech.mic ? 'Windows\' own speech could not open the microphone, so Golem records you itself and Windows works out the words after that, still on this PC.' : speech.message), speech.exact && h('p.small.mic-exact', speech.exact)), pages());
      showNotch({ who: 'mine', text: 'Testing the microphone', mic: true, stop: end, stopLabel: 'Stop the test' }); me.timer = setTimeout(() => me.stop(), 30000);
    } catch (e) { if (test === me) { me.stop(); failed(e.mic ? e : await explain(e)); } }
  }
  return h('div', row('Microphone', 'Shows which one Golem uses and whether it hears you. Nothing is kept or sent.', btn), box);
}
