// Offline mode: the page in Systems, the switch in the status button at the top, and what Golem says when the internet drops.
import { h, fill, icon, call, run, toast, row, toggle, badge, confirmBox } from './lib.js';
import { state, nav, on, emit } from './state.js';
import { offline } from './need.js';
import { addSection } from './settings.js';
const gb = n => (n / 1e9).toFixed(n < 1e10 ? 1 : 0) + ' GB', name = id => state.offline?.models.find(m => m.id === id)?.name || id;
// ---- the button at the top: always there, says Online or Offline, and one press switches ----
let busy = false, up = false, net = null, note = null, wanted = false;
const STEP = { 'no-ollama': ['Get Ollama', () => run(() => call('app:open', { url: state.offline.site }))()], 'no-model': ['Choose a model', () => nav.go('settings/offline')], 'no-start': ['Try again', () => turnOffline(true)] };
export function netButton() { net ||= h('button.status.net', { onclick: () => busy ? turnOffline(false) : turnOffline(!offline()) }); paint(); return net; }
function paint() {
  if (!net) return; const off = offline(), doing = busy && !off && !up; // up: on the way back online, which takes no time
  net.className = ['status', 'net', off && 'offline', doing && 'doing'].filter(Boolean).join(' '); fill(net, doing ? h('i.turning') : off ? icon('offline', 15) : h('i'), h('span', doing ? 'Going offline' : off ? 'Offline' : 'Online'));
  net.title = doing ? 'Press to stop and stay online' : off ? 'A model on this PC answers, and nothing goes to an AI on the internet. Press to go back online.' : 'Your AI on the internet answers. Press to use the model on this PC.'; net.setAttribute('aria-label', doing ? 'Going offline. Press to stay online' : off ? 'Offline mode. Press to go online' : 'Online. Press for offline mode');
}
// Says right under the button what is going on. bad: it did not work, and Golem is still online.
function tell(text, { bad = false, step, stay = bad, sub = '' } = {}) {
  if (note?.isConnected && note.said === text) return; hush(); if (!text || !net?.isConnected) return; const me = note = h('div.net-note', { role: bad ? 'alert' : 'status', class: bad ? 'bad' : '' }, h('b', text), sub && h('p.muted.small', sub), h('div.row', step && h('button.btn.sm.primary', { onclick: () => { hush(); step[1](); } }, step[0]), bad && step?.[0] !== 'Choose a model' && h('button.btn.sm', { onclick: () => { hush(); nav.go('settings/offline'); } }, 'Offline mode page'), bad && h('button.btn.sm', { onclick: hush }, 'Close')));
  me.said = text; document.body.append(me); place(); if (!stay) me.timer = setTimeout(() => { if (note === me) hush(); }, 6000);
}
function place() { if (!note || !net) return; const r = net.getBoundingClientRect(), w = note.offsetWidth; note.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; note.style.top = r.bottom + 8 + 'px'; }
function hush() { clearTimeout(note?.timer); note?.remove(); note = null; } addEventListener('resize', place); on('locked', hush);
on('ai', paint); on('offline', d => {
  if (!d) return; const loading = offline() && d.doing;
  if (busy && !up && !offline()) { tell(`${d.doing || 'Looking for the model'}…`, { stay: true, sub: 'You are still online until it is ready.' }); return; }
  if (loading) tell(`${d.doing}…`, { stay: true, sub: `Offline mode is on. ${name(d.fast)} is going into memory, so the first answer takes the longest.` }); else if (offline() && note && !note.classList.contains('bad') && !d.doing) tell(`Offline. ${name(d.fast)} answers from this PC.`);
  if (wanted && d.ready && !d.job && !offline() && !busy) { wanted = false; tell(`${name(d.fast)} is on this PC now.`, { stay: true, step: ['Switch to offline', () => turnOffline(true)] }); }
});
export async function turnOffline(want) {
  if (busy) { if (!want) call('offline:turn', { on: false }).catch(() => {}); return; } busy = true; up = !want; paint(); if (want) tell('Looking for the model…', { stay: true, sub: 'You are still online until it is ready.' });
  try {
    const now = await call('offline:turn', { on: want }); busy = false; state.offline = now; wanted = false; if (want === now.on) { state.ai = { ...state.ai, privateMode: now.on }; } emit('offline', now); paint();
    if (!want) tell('Online. Your AI on the internet answers.'); else if (!now.doing) tell(`Offline. ${name(now.fast)} answers from this PC.`);
  } catch (e) { busy = false; paint(); if (e.code === 'stopped') { tell('Still online.'); return; } wanted = e.code === 'no-model' || e.code === 'no-ollama'; tell('Still online. ' + e.message, { bad: true, step: STEP[e.code] || ['Try again', () => turnOffline(want)] }); }
}
// What still works, in the words of the menu. [name, how]
const HERE = [
  ['Messages', 'your iPhone, over Bluetooth'],
  ['Chats', 'High John and every agent'], ['School and Planner', 'assignments, grades, plans, reminders, the study timer'], ['Knowledge and memory', 'your notes, documents and what Golem remembers'], ['Projects, Crew and Round Table', 'they work, but slowly: one model takes the turns of the whole team'], ['Notes', 'typing, and pictures of written notes. The bigger model reads the writing in them'], ['Creations', 'pages, documents and code'], ['Dictation and reading aloud', 'Windows does both on this PC'], ['Algebra', 'worked out exactly, by Golem itself']
];
const SAVED = [['Email', 'what was already loaded, to read and search'], ['Calendar', 'the events from the last sync'], ['Canvas', 'assignments and due dates from the last check']];
const NEEDS = [['New email and sending', ''], ['Changes to Google Calendar, and fresh Canvas news', ''], ['Web search, Research and the Browser', ''], ['Texts and video calls', ''], ['Supermemory, Hermes and Eshu', ''], ['Golem updates', '']];
const list = (title, note, rows, ic) => h('section.group', h('h2', title), note && h('p.muted.small', note), h('ul.canlist', rows.map(([a, b]) => h('li', icon(ic, 15), h('span', h('b', a + (b ? ':' : '')), b && h('span.muted', ' ' + b))))));
const bar = j => { const el = h('div.usebar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': j.percent, 'aria-label': 'Download' }, h('i')); el.firstChild.style.width = j.percent + '%'; return el; };
const SAYS = { starting: 'Starting', loading: 'Downloading', checking: 'Checking that it arrived whole' };
function draw(root, sc) {
  const box = h('div'); root.append(box); let d = state.offline;
  const take = v => { d = state.offline = v; show(); }, act = (channel, input) => run(async () => take(await call(channel, input)));
  const some = m => d.models.some(x => x.have && x.role === m.role);
  const model = m => {
    const job = d.job?.model === m.id ? d.job : null, inUse = m.have && m.id === d.fast, second = m.have && m.id === d.deep;
    return h('section.card.localmodel', { class: inUse ? 'on' : '' }, h('div.row', h('b.grow', m.name), inUse ? badge('Answers you', 'accent') : second ? badge('Bigger jobs', 'accent') : m.have ? badge('On this PC', 'ok') : badge(gb(m.size))),
      m.about && h('p.muted.small', m.about), m.page && h('p.muted.small', m.terms + ' ', h('button.link', { onclick: run(() => call('app:open', { url: m.page })) }, 'Read about it')), !job && h('p.muted.small', m.have ? `${gb(m.size)} on this PC. ` : '', m.fits ? 'Fits in the memory that is free now.' : `Needs about ${gb(m.size * 1.15 + 1.2e9)} of free memory, and ${gb(d.memory.free)} is free now. Close some apps first.`),
      job && [job.error ? h('p.badtext.small', job.error) : [bar(job), h('p.muted.small', `${SAYS[job.state]}. ${gb(job.got)} of ${gb(job.all)}, ${job.percent}%. You can keep using Golem.`)]],
      h('div.row.wrap', job && !job.error ? h('button.btn.sm', { onclick: act('offline:cancel') }, 'Stop the download') : !m.have ? h('button.btn.sm', { class: d.program && !some(m) ? 'primary' : '', disabled: !d.program || (!!d.job && !d.job.error), onclick: act('offline:load', { model: m.id }) }, icon('download', 14), job ? 'Get it again' : `Get it, ${gb(m.size)}`) : [
        !inUse && h('button.btn.sm', { onclick: act('offline:choose', second ? { fast: m.id, deep: '' } : { fast: m.id }) }, 'Use for answers'), !inUse && !second && h('button.btn.sm', { onclick: act('offline:choose', { deep: m.id }) }, 'Use for bigger jobs'), second && h('button.btn.sm', { onclick: act('offline:choose', { deep: '' }) }, 'Stop using it'),
        !(inUse && d.on) && h('button.btn.sm', { onclick: run(async () => { if (await confirmBox(`Remove ${m.name}?`, `This frees ${gb(m.size)}. You can get it again later.`, 'Remove', true)) take(await call('offline:remove', { model: m.id })); }) }, 'Remove')]));
  };
  const show = () => {
    if (!d) return; const step = !d.program ? 'ollama' : !d.models.some(m => m.have) ? 'model' : '';
    const now = (d.on && step ? 'It is on, but nothing can answer yet. ' : '') + (d.on && !step ? `${name(d.fast)} answers from this PC. Nothing goes to Gemini or any other AI on the internet.` : step === 'ollama' ? 'First get Ollama, below. It is the free program that runs the model.' : step === 'model' ? 'First get a model, below.' : `${name(d.fast)} is ready to take over from ${state.ai.providers?.find(p => p.id === state.ai.own?.provider)?.label || 'your AI'}.`);
    fill(box, h('section.group', row('Offline mode', now, toggle(d.on, async (v, e) => { await turnOffline(v); take(state.offline); void e; }, 'Offline mode')), h('p.muted.small', 'Everything in Golem that needs an AI uses the model on this PC while this is on: chats, agents, projects and work in the background. If you still have internet, email, calendar and Canvas keep syncing. You can also switch it with the button that says Online or Offline at the top.')),
      h('section.group', h('h2', 'Set it up'), row('Ollama', d.running ? `Running${d.version ? ', version ' + d.version : ''}` : d.program ? 'On this PC. Golem starts it when it is needed.' : 'Not on this PC yet. Download it from its own site, run the installer, then press Check again.', h('div.row', !d.program && h('button.btn.sm.primary', { onclick: run(() => call('app:open', { url: d.site })) }, icon('external', 14), 'Open the Ollama page'), h('button.btn.sm', { onclick: act('offline:get') }, 'Check again'))),
        row('Memory and space', `${gb(d.memory.free)} of ${gb(d.memory.total)} memory is free, and ${gb(d.disk)} of space`, d.memory.total < 12e9 ? badge('Small models only', 'warn') : null)),
      h('section.group', h('h2', 'Models'), h('p.muted.small', 'Tried with Golem\'s own tools on a Windows PC with 16 GB of memory and no graphics card. Your PC may be slower or faster.'), h('div.cards.two', d.models.map(model))),
      list('Works without internet', '', HERE, 'check'), list('Shows what was saved', 'Without internet these stop where the last sync ended.', SAVED, 'clock'), list('Needs internet', '', NEEDS, 'close'),
      h('section.group', h('h2', 'Three things to know'), h('p.muted', 'The live voice call with High John runs on Gemini, so it is off while offline mode is on. Talk to him in a chat with the microphone button instead.'), h('p.muted', 'The Studio makes its photos, videos and 3D models with a long plan, and that is more than a small model can write well. Pages and small games work.'), h('p.muted', 'Athena is a separate app with a Gemini key of its own. This switch does not change it.')));
  };
  show(); sc.on('offline', take); sc.on('ai', show); sc.every(20000, () => call('offline:get').catch(() => {})); return call('offline:get').then(take);
}
export function installOffline() {
  addSection('offline', 'Offline mode', 'offline', draw);
  // Losing the internet for a moment is common, so Golem waits a little before it says something.
  let timer = 0, told = false; const online = () => navigator.onLine;
  addEventListener('offline', () => { clearTimeout(timer); timer = setTimeout(() => { if (online() || offline() || state.locked || !state.offline?.ready) return; told = true; toast('The internet is gone. The model on this PC can take over.', { action: 'Go offline', onaction: () => turnOffline(true), ms: 20000, sound: '' }); }, 6000); });
  addEventListener('online', () => { clearTimeout(timer); timer = setTimeout(() => { if (!online() || !offline() || !told) return; told = false; toast('The internet is back.', { action: 'Go back online', onaction: () => turnOffline(false), ms: 20000, sound: '' }); }, 4000); });
  on('locked', () => clearTimeout(timer));
}
