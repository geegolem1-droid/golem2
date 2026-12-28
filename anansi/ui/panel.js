const $ = (id) => document.getElementById(id);
const H = window.anansi;
let state = { status: 'off', voice: false, called: false };
let settings = { voiceReplies: true };
let hotkey = ''; // null when another app already uses the shortcut.
let scripts = [];
let choice = 0;
let action = '';
let watchingFor = []; // What the person asked it to watch for.
let dictating = null;
let leftOut = 0, leftWhy = ''; // What was said near it and not meant for it.
let background = 0;
const sent = [];
let sentAt = 0;

// ---------- The glass and its size ----------
// Asleep it is a thin line on the edge of the screen. Spoken to it is a small island that floats just below it.
// Only a mouse that is pressed against the top edge makes it big, which src/edge.js decides, and nothing else does.
const FLAT = { w: 128, h: 7, r: 4, gap: 0, dim: 0, gold: 0 };
const ISLAND = { w: 132, h: 36, r: 18, gap: 7, dim: 0, gold: 0 };
const OPEN = { w: 74, h: 25, r: 12.5, gap: 7, dim: 0, gold: 0 }; // A conversation is open, and nothing is being said to Athena.
const glass = new Glass($('glass'));
const EDGE = 15, BELOW = 15; // Room around it for the shadow and the curves at the edge.
let big = false, island = '', target = FLAT, window_ = '';
// The window is only as big as what it shows, so it never covers more of the app underneath than it must.
function fit(w, h) { const text = `${Math.ceil(w)} ${Math.ceil(h)}`; if (text === window_) return; window_ = text; H.call('panel-size', Math.ceil(w) + EDGE * 2, Math.ceil(h) + BELOW); }
const part_ = (v) => Math.min(1, Math.max(0, v / 100)); // The spring counts these in hundredths, so that they end as softly as the size.
const spring = new Spring({ ...FLAT }, (now, done) => {
  const el = $('shell').style;
  el.width = now.w + 'px'; el.height = now.h + 'px'; el.top = now.gap + 'px';
  el.borderRadius = now.gap > 3 ? `${now.r}px` : `0 0 ${now.r}px ${now.r}px`;
  glass.shape(now.w, now.h, now.r, { gap: now.gap, dim: part_(now.dim), gold: part_(now.gold) });
  if (done) fit(target.w, target.h + target.gap);
});
function widthNow() {
  const wide = !$('exchange').hidden || ['approval', 'reminder', 'trouble', 'setup', 'super', 'lesson', 'repeat', 'displays', 'log', 'menu', 'watches'].some((id) => !$(id).hidden);
  if (wide) return 470;
  if (!$('extras').hidden) return 470;
  ruler.font = getComputedStyle($('box')).font;
  const widest = Math.max(...($('box').value || $('line').textContent).split('\n').map((t) => ruler.measureText(t).width));
  // In steps, so it does not move on every letter.
  return Math.min(470, Math.max(290, Math.ceil((widest + 175) / 30) * 30));
}
const ruler = document.createElement('canvas').getContext('2d');
function resize() {
  if (big) $('body').style.width = widthNow() + 'px';
  const tall = $('body').offsetHeight;
  const next = big ? { w: widthNow(), h: tall, r: Math.min(26, tall / 2), gap: 7, dim: 100, gold: 0 } : island === 'open' ? OPEN : island ? { ...ISLAND, gold: island === 'asks' ? 100 : 0 } : FLAT;
  if (Object.keys(next).every((k) => next[k] === target[k])) return;
  if (Math.abs(next.h - target.h) + Math.abs(next.w - target.w) > 60) glass.shimmer();
  target = next;
  // First room to move in, with a little extra for the bounce. The exact size comes when it stands still.
  fit(Math.max(target.w, spring.now.w) + 14, Math.max(target.h + target.gap, spring.now.h + spring.now.gap) + 14);
  spring.go(target);
}
new ResizeObserver(resize).observe($('body'));
addEventListener('resize', () => glass.draw());
let view = null;
H.on('glass', (g) => { view = g; showScreen(); });
function showScreen() {
  // Asleep it does not look at the screen, which also saves power.
  if (view?.on && (big || island)) glass.watch(() => ({ win: { x: screenX, y: screenY }, screen: view.screen })); else glass.rest();
}
H.on('big', (on) => {
  if (on === big) return;
  big = on;
  $('shell').classList.toggle('big', on);
  $('shell').classList.remove('trouble');
  if (on) { stretch(); after(); } else { showMore(false); $('menu').hidden = true; $('box').blur(); }
  shape();
});
H.on('island', (mode) => { island = mode; shape(); });
function shape() {
  const small = !big && !!island;
  $('shell').classList.toggle('island', small);
  $('shell').classList.toggle('open', small && island === 'open');
  $('shell').classList.toggle('asks', small && island === 'asks');
  if (small) wave();
  resize(); showScreen();
}

// ---------- The voice lines ----------
const bars = [...$('lines').children];
const PEAK = [0.34, 0.55, 0.78, 0.93, 1, 0.9, 0.8, 0.52, 0.36]; // Taller in the middle, and not quite even, like a voice.
let level = 0, loud = 0, waving = false;
const heights = bars.map(() => 0.16);
function wave() {
  if (waving) return;
  waving = true;
  let was = performance.now();
  const step = (t) => {
    if (big || !island) { waving = false; return; }
    const d = Math.min(0.05, (t - was) / 1000), s = t / 1000; was = t;
    // Up at once with a word, down a little slower.
    loud += (level - loud) * Math.min(1, d * (level > loud ? 26 : 9));
    bars.forEach((bar, i) => {
      let to;
      if (island === 'works') to = 0.2 + 0.5 * Math.max(0, Math.sin(s * 5.2 - i * 0.62)) ** 3; // A wave that runs through while it thinks.
      else if (island === 'asks') to = (0.5 + 0.28 * Math.sin(s * 2.6)) * PEAK[i];
      else to = 0.17 + 0.03 * Math.sin(s * 2.2 + i * 0.7) + loud * PEAK[i] * (0.62 + 0.38 * Math.sin(s * (11 + i * 1.7) + i * 2.1));
      heights[i] += (to - heights[i]) * Math.min(1, d * 22);
      bar.style.transform = `scaleY(${Math.max(0.14, Math.min(1, heights[i])).toFixed(3)})`;
    });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// Quiet speech has to be seen too, so the lines follow the loudness as an ear does, not as a meter does.
H.on('level', (l) => { level = Math.min(1, Math.sqrt(Math.max(0, l - 0.004)) * 2.6); $('dots').style.setProperty('--level', Math.min(1, l * 9).toFixed(2)); });

// The entry grows down with what is typed, up to five lines.
function stretch() {
  const box = $('box');
  box.style.height = '29px';
  const tall = Math.min(113, Math.max(29, box.scrollHeight));
  box.style.height = tall + 'px';
  box.style.overflowY = box.scrollHeight > tall ? 'auto' : 'hidden';
  resize();
}
function line() {
  const keys = hotkey ? hotkey.replace(/Control|CommandOrControl/g, 'Ctrl') : '';
  const open = state.staying ? leftOut ? `Listening. Left out ${leftOut} ${leftOut === 1 ? 'thing' : 'things'} not meant for me${leftWhy ? `, because ${leftWhy}` : ''}` : 'Listening. Say "go to sleep" to end' : state.called ? 'Listening…' : state.voice ? 'Say "Athena", or type' : keys ? `Press ${keys} to talk, or type` : 'Ask Athena';
  const text = dictating ? { listening: 'Writing down what you say', writing: 'Writing…' }[dictating] : {
    off: hotkey === null && !state.called ? 'Shortcut taken. Pick another in Settings.' : open,
    connecting: state.called ? 'Listening…' : 'Connecting…', ready: open, thinking: 'Thinking…', working: action || 'Working…',
    approval: 'Waiting for your OK', paused: action || 'You have control',
  }[state.status] || '';
  const idle = ['off', 'ready'].includes(state.status);
  $('line').textContent = idle && !state.called && background ? `Researching in the background (${background})` : text;
  $('line').title = $('line').textContent;
  resize();
}
function render() {
  $('shell').dataset.status = state.status;
  const thinks = ['thinking', 'working'].includes(state.status) || (state.status === 'connecting' && !state.called) || dictating === 'writing';
  $('shell').classList.toggle('thinks', thinks);
  $('shell').classList.toggle('hears', !thinks && (state.called || dictating === 'listening'));
  $('mic').setAttribute('aria-pressed', state.called);
  $('mic').classList.toggle('off', !state.voice && !state.called); // The line through it means that it does not even hear its name.
  $('mic').title = state.staying ? 'The microphone is on. Press to end the conversation.' : state.called ? 'Athena is listening. Press to stop.' : 'Press to talk without saying the name';
  $('mic').setAttribute('aria-label', state.called ? 'Stop listening' : 'Listen now');
  const stoppable = ['working', 'thinking', 'approval'].includes(state.status) || (state.status === 'connecting' && !state.called) || !!background;
  $('stop').hidden = !stoppable;
  line();
}

// ---------- What was said ----------
let part = null; // The message still being written, so new pieces join it.
let full = ''; // The whole answer as Athena wrote it.
let question = '';
function forget() { $('exchange').hidden = true; resize(); }
function begin(text) {
  if (!$('super-yes').disabled) $('super').hidden = true; // Asked again the next time Athena starts.
  question = text; full = '';
  $('said').textContent = text;
  $('answer').replaceChildren(); $('sources').replaceChildren(); $('sources').hidden = true; $('after').hidden = true;
  $('exchange').hidden = !$('log').hidden;
}
const block = (role) => { const d = document.createElement('div'); d.className = role === 'anansi' ? 'md' : role; return d; };
function put(el, role, text) { if (role === 'anansi') el.replaceChildren(markdown(text)); else el.textContent = text; }
let drawing = 0, drawn = null; // drawn: words that wait for the next picture.
function add({ role, delta, whole }) {
  // Words after a pause are new words.
  if (part?.role === 'user' && role === 'user' && Date.now() - part.at > 6000) part = null;
  if (whole || !part || part.role !== role) {
    if (!whole && !delta.trim()) return;
    if (role === 'user') begin(''); else if ($('exchange').hidden && !$('answer').isConnected) begin('');
    part = { role, text: '', here: role === 'user' ? $('said') : block(role), there: block(role) };
    if (role !== 'user') $('answer').append(part.here);
    $('log').append(part.there);
    while ($('log').children.length > 80) $('log').firstChild.remove();
  }
  part.text += delta; part.at = Date.now();
  if (role === 'user') question = part.text.trim();
  if (role === 'anansi') full = [...$('answer').children].length > 1 && whole ? `${full}\n\n${part.text}` : full + delta;
  $('exchange').hidden = !$('log').hidden;
  // Pieces can come faster than the screen shows them.
  const p = part;
  if (drawn && drawn.p !== p) drawn.show();
  cancelAnimationFrame(drawing);
  const show = () => { put(p.here, role, role === 'user' ? p.text.trim() : p.text); put(p.there, role, p.text); after(); drawn = null; };
  if (whole) { show(); part = null; } else { drawn = { p, show }; drawing = requestAnimationFrame(show); }
  // A problem that nobody is looking at leaves a red line. The words are there when the view is opened.
  if (!big && role === 'problem') $('shell').classList.add('trouble');
}
function after() {
  const a = $('answer');
  const near = a.scrollHeight - a.scrollTop - a.clientHeight < 120;
  a.classList.toggle('long', a.scrollHeight > 421);
  if (near) a.scrollTop = a.scrollHeight;
  $('log').scrollTop = $('log').scrollHeight;
  $('after').hidden = full.length < 240;
}
function chip(text, title, go) { const b = document.createElement('button'); b.className = 'drop'; b.textContent = text; b.title = title; b.onclick = go; return b; }
H.on('sources', ({ sources, searches }) => {
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  $('sources').replaceChildren(...sources.slice(0, 6).map((s) => chip(s.title || host(s.url), s.url, () => H.call('open-link', s.url))), ...searches.slice(0, 2).map((q) => chip(`Google: ${q}`, `Search Google for "${q}"`, () => H.call('open-link', `https://www.google.com/search?q=${encodeURIComponent(q)}`))));
  $('sources').hidden = !$('sources').children.length;
});
$('open').onclick = () => H.call('open-answer', full, question);
$('copy').onclick = () => { H.call('copy', full); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 1300); };
$('speak').onclick = async () => take_(await H.call('set', 'voiceReplies', !settings.voiceReplies));
H.on('chat', ({ messages }) => {
  part = null; $('log').replaceChildren(); begin('');
  for (const m of messages) add({ role: m.role, delta: m.text, whole: true });
});

function matches() {
  const m = /^\/(\S*)$/.exec($('box').value);
  if (!m) return [];
  const q = m[1].toLowerCase().replace(/-/g, '_');
  return scripts.filter((s) => s.name.includes(q)).sort((a, b) => b.name.startsWith(q) - a.name.startsWith(q)).slice(0, 40);
}
function drawMenu() {
  const list = matches();
  choice = Math.max(0, Math.min(choice, list.length - 1));
  $('menu').hidden = !list.length;
  $('menu').replaceChildren(...list.map((s, i) => {
    const li = document.createElement('li');
    const b = document.createElement('b');
    const span = document.createElement('span');
    b.textContent = '/' + s.name + (s.params.length ? ' ' + s.params.join(' | ') : '');
    span.textContent = s.description;
    li.append(b, span);
    li.className = i === choice ? 'on' : '';
    li.onclick = () => take(s);
    return li;
  }));
  $('menu').children[choice]?.scrollIntoView({ block: 'nearest' });
}
function take(s) {
  $('box').value = '/' + s.name + (s.params.length ? ' ' : '');
  $('menu').hidden = true;
  stretch();
  $('box').focus();
  if (!s.params.length) submit();
}
function submit() {
  const text = $('box').value.trim();
  if (!text) return;
  sent.push(text);
  sentAt = sent.length;
  $('box').value = '';
  $('menu').hidden = true;
  stretch();
  H.call('ask', text);
}
$('box').oninput = async () => { H.call('typing'); stretch(); if ($('box').value === '/') scripts = await H.call('scripts'); choice = 0; drawMenu(); };
$('box').onkeydown = (e) => {
  const list = $('menu').hidden ? [] : matches();
  if (e.key === 'Enter' && e.shiftKey) return; // A new line.
  if (e.key === 'Enter') { e.preventDefault(); const exact = list.find((s) => '/' + s.name === $('box').value); if (list.length && !exact) take(list[choice]); else submit(); }
  else if (e.key === 'Tab' && list.length) { e.preventDefault(); take(list[choice]); }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (list.length || $('box').offsetHeight < 45)) {
    e.preventDefault();
    const d = e.key === 'ArrowDown' ? 1 : -1;
    if (list.length) { choice = (choice + d + list.length) % list.length; drawMenu(); }
    else { sentAt = Math.max(0, Math.min(sent.length, sentAt + d)); $('box').value = sent[sentAt] || ''; stretch(); }
  }
};
$('mic').onclick = () => H.call('voice', !state.called);
$('stop').onclick = () => H.call('stop');
$('gear').onclick = $('add-key').onclick = () => { showMore(false); H.call('open-settings'); };
$('hide').onclick = () => { showMore(false); H.call('hide'); };
$('fresh').onclick = () => { showMore(false); part = null; $('log').replaceChildren(); forget(); H.call('new-chat'); };
function showMore(on) {
  $('more').setAttribute('aria-expanded', on);
  $('extras').hidden = !on;
  if (!on) { showDisplays(false); showLog(false); }
}
function showLog(on) {
  if ($('log').hidden === !on) return;
  $('talk').setAttribute('aria-expanded', on);
  $('log').hidden = !on;
  $('exchange').hidden = on || !$('answer').children.length; // The same words are in the conversation.
  if (on && !$('log').children.length) { const d = block('user'); d.textContent = 'Nothing said yet.'; $('log').append(d); }
  $('log').scrollTop = $('log').scrollHeight;
}
$('more').onclick = () => showMore($('extras').hidden);
$('talk').onclick = () => { const on = $('log').hidden; showDisplays(false); showLog(on); };

// ---------- Displays ----------
let looking = 0; // Goes up whenever the list opens or closes, so an older refresh loop stops.
function drawDisplays(list) {
  const cards = $('displays').children;
  if (cards.length !== list.length) {
    $('displays').replaceChildren(...list.map((d) => {
      const card = document.createElement('button');
      card.append(document.createElement('div'), document.createElement('b'), document.createElement('span'));
      card.onclick = async () => { await H.call('pick-display', d.n); drawDisplays(await H.call('displays')); };
      return card;
    }));
  }
  list.forEach((d, i) => {
    const [view, name, note] = cards[i].children;
    cards[i].className = d.looking ? 'on' : '';
    cards[i].title = 'Let Athena look at this display';
    if (d.picture) {
      const img = view.firstElementChild || document.createElement('img');
      img.alt = `Display ${d.n} now`;
      img.src = 'data:image/jpeg;base64,' + d.picture;
      view.className = '';
      if (!img.isConnected) view.replaceChildren(img);
    } else { view.className = 'none'; view.textContent = d.hidden ? 'Private app showing' : 'No picture'; }
    name.textContent = `${d.n}. ${d.name || 'Display'}${d.side === 'main' ? ' (main)' : ''}`;
    note.textContent = d.looking ? 'Athena is looking here' : `${d.width} × ${d.height}`;
  });
}
async function showDisplays(on) {
  const mine = ++looking;
  $('screens').setAttribute('aria-expanded', on);
  $('displays').hidden = !on;
  for (let first = true; on && mine === looking; first = false) {
    try { const list = await H.call('displays', { identify: first }); if (mine === looking) drawDisplays(list); } catch { /* try again in a moment */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
$('screens').onclick = () => { const on = $('displays').hidden; showLog(false); showDisplays(on); };
H.on('displays-changed', () => { if (!$('displays').hidden) showDisplays(true); });

// ---------- Cards ----------
let pending = null;
const answer = (allowed) => { if (pending) H.call('approval', { id: pending.id, allowed }); };
$('allow').onclick = (e) => { if (e.isTrusted) answer(true); };
$('deny').onclick = () => answer(false);
H.on('approval', (a) => {
  pending = a;
  $('approval').hidden = !a;
  if (!a) return;
  $('ap-action').textContent = a.action;
  $('ap-reason').textContent = a.reason;
  $('ap-list').hidden = !a.list?.length;
  $('ap-list').replaceChildren(...(a.list || []).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('ap-list').scrollTop = 0;
  // A short pause, so a click already on its way cannot approve something unread.
  $('allow').disabled = true;
  setTimeout(() => { if (pending?.id === a.id) $('allow').disabled = false; }, 1200);
});
// The same job for many things: how far the script is, what it does, and what did not work.
let repeat = null;
function showRepeat(r) {
  const fresh = r?.id !== repeat?.id; repeat = r;
  $('repeat').hidden = !r || r.state === 'off';
  if (!r) return resize();
  const by = { first: 'Doing the first one by hand', running: r.now ? `Now: ${r.now}` : 'Running the script', hand: r.now ? `"${r.now}" is different, so it is done by hand` : 'One is done by hand', stopped: `Stopped${r.why ? `, because ${r.why}` : ''}. ${r.left} still to do`, done: r.failed ? `Done, except ${r.failed}` : r.skipped ? `Done. ${r.skipped} left out` : 'All done', undone: 'Taken back' };
  $('repeat').querySelector('strong').textContent = r.what;
  $('rp-count').textContent = `${r.done} of ${r.total}`;
  $('rp-bar').firstElementChild.style.transform = `scaleX(${r.total ? r.done / r.total : 0})`;
  $('rp-bar').setAttribute('aria-valuemax', r.total); $('rp-bar').setAttribute('aria-valuenow', r.done);
  $('repeat').dataset.state = r.state;
  $('rp-now').textContent = by[r.state] || '';
  const items = (list) => list.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; });
  $('rp-steps').replaceChildren(...items(r.steps));
  if (fresh || !r.steps.length) { $('rp-steps').hidden = true; $('rp-show').setAttribute('aria-expanded', false); $('rp-show').textContent = 'Show the script'; }
  $('rp-bad').hidden = !r.bad.length || r.state === 'running'; $('rp-bad').replaceChildren(...items(r.bad.map((b) => `${b.label}: ${b.note}`)));
  const still = ['stopped', 'done', 'undone'].includes(r.state), more = r.state === 'stopped' && r.left > 0;
  $('rp-show').hidden = !r.steps.length; $('rp-stop').hidden = !['running', 'first', 'hand'].includes(r.state); $('rp-go').hidden = !(more || still && r.failed);
  $('rp-go').textContent = more ? 'Go on' : r.only ? 'Try again' : `Do ${r.failed === 1 ? 'that one' : 'those'} again`; $('rp-undo').hidden = !still || !r.undo; $('rp-save').hidden = r.state !== 'done' || !!r.saved || !r.steps.length || r.failed > r.done; $('rp-close').hidden = !still;
  resize();
}
H.on('repeat', showRepeat);
const press = async (act, more) => { const r = await H.call('repeat', repeat.id, act, more); if (r?.error) { $('rp-now').textContent = r.error; resize(); } return r; };
$('rp-show').onclick = () => { const on = $('rp-steps').hidden; $('rp-steps').hidden = !on; $('rp-show').setAttribute('aria-expanded', on); $('rp-show').textContent = on ? 'Hide the script' : 'Show the script'; resize(); };
$('rp-stop').onclick = () => H.call('stop');
$('rp-go').onclick = () => press(repeat.left ? 'go-on' : 'retry');
$('rp-undo').onclick = () => press('undo');
$('rp-close').onclick = () => press('close');
$('rp-save').onclick = async () => { const r = await press('save'); if (r && !r.error) { $('rp-save').hidden = true; $('rp-now').textContent = 'Saved. It is in Settings, under Scripts.'; resize(); } };
const waiting = [];
function remind() {
  const r = waiting[0];
  $('reminder').hidden = !r;
  if (!r) return;
  const [words, when] = $('reminder').children;
  words.textContent = r.text;
  when.textContent = `${r.job ? 'Athena was going to do this' : 'Reminder'}${r.missed ? ', missed at ' : ', '}${new Date(r.at).toLocaleString([], r.missed ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' })}${waiting.length > 1 ? `. ${waiting.length - 1} more` : ''}`;
  $('later').textContent = r.job ? 'Skip it' : 'In 10 minutes';
  $('done').textContent = r.job ? 'Do it now' : 'Done';
  resize();
}
H.on('reminder', (r) => { waiting.push(r); remind(); });
$('planned').onclick = () => H.call('open-settings', 'prompts');
$('later').onclick = () => { const r = waiting.shift(); if (r.job) H.call('skip-prompt', r.id); else H.call('snooze', { text: r.text, minutes: 10 }); remind(); };
$('done').onclick = () => { const r = waiting.shift(); if (r.job) H.call('run-prompt', r.id); remind(); };
let lesson = 0, lessonGone;
H.on('lesson', (l) => {
  lesson = l.id;
  const [title, words] = $('lesson').children;
  title.textContent = l.what === 'saved' ? 'Lesson learned' : 'Lesson forgotten';
  words.textContent = `${l.when}: ${l.lesson}`;
  words.title = l.connected ? 'Saving to Supermemory' : 'Kept on this computer until you connect Supermemory';
  $('undo').hidden = l.what !== 'saved';
  $('lesson').hidden = false;
  clearTimeout(lessonGone); lessonGone = setTimeout(() => { $('lesson').hidden = true; }, 20000);
});
H.on('lesson-sent', (id) => { if (id === lesson) $('lesson').children[0].textContent = 'Lesson learned and saved to Supermemory'; });
$('right').onclick = () => { $('lesson').hidden = true; };
$('undo').onclick = () => { $('lesson').hidden = true; H.call('forget-lesson', lesson).catch(() => {}); };
H.on('offer-supermemory', () => { $('super').hidden = false; resize(); }); // Seen the next time the bar is opened.
$('super-no').onclick = () => { $('super').hidden = true; H.call('no-supermemory'); };
$('super-yes').onclick = async () => {
  const words = $('super').children[1];
  $('super-yes').disabled = true; words.textContent = 'Finish signing in on the page that opened in your browser.';
  const r = await H.call('connect-supermemory');
  $('super-yes').disabled = false;
  if (r.error) { words.textContent = r.error; $('super-yes').textContent = 'Try again'; return; }
  words.textContent = 'Connected. Athena uses it from now on.'; $('super-yes').hidden = true; $('super-no').hidden = true;
  setTimeout(() => { $('super').hidden = true; }, 4000);
};
H.on('mic-trouble', async (on) => {
  $('trouble').hidden = !on;
  if (!on) return;
  const list = await H.call('mics');
  $('mics').replaceChildren(...[{ id: '', name: 'The one Windows uses' }, ...list].map((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; return o; }));
  $('mics').value = settings.micId || '';
});
$('mics').onchange = async () => take_(await H.call('set', 'micId', $('mics').value));
$('sound').onclick = () => H.call('sound-settings');
$('fine').onclick = () => { $('trouble').hidden = true; };

function take_(s) { if (!s) return; settings = s; $('speak').setAttribute('aria-pressed', !!s.voiceReplies); if (s.hasKey.ai) $('setup').hidden = true; }
H.on('settings', take_);
H.call('settings').then(take_);
H.on('status', (s) => { if (s.status !== 'working' && s.status !== 'paused') action = ''; state = s; if (!s.staying) leftOut = 0; render(); });
H.on('text', add);
// Only how many, never what was said.
H.on('left-out', ({ n, why }) => { leftOut = n; leftWhy = why; line(); });
H.on('model', ({ name, instead }) => { $('by').textContent = name; $('by').classList.toggle('instead', instead); $('by').title = instead ? 'Not the model you picked, because that one is busy or at its limit' : 'The model that answers'; $('by').hidden = !name; resize(); });
H.on('turn', () => { part = null; });
H.on('action', (a) => { action = a; line(); });
// What the person asked it to watch for. A press on the cross ends it.
H.on('watching-for', (list) => {
  watchingFor = list || [];
  $('watches').hidden = !watchingFor.length;
  $('watches').replaceChildren(...watchingFor.map((w) => {
    const b = document.createElement('button'), t = document.createElement('span'), x = document.createElement('b');
    b.className = `drop${w.paused ? ' paused' : ''}`; x.textContent = '×';
    t.textContent = `${w.paused ? 'Paused' : w.away ? 'Waiting until that chat is in front of its window' : 'Watching'}: ${w.what}`;
    b.title = `${w.then ? `${w.then}. ` : ''}${w.tell ? `Then says: ${w.tell}. ` : ''}${w.do ? `Then does: ${w.do}. ` : ''}Press to stop watching.`;
    b.onclick = () => H.call('cancel-watch', w.id);
    b.append(t, x);
    return b;
  }));
  resize();
});
H.on('background', (n) => { background = n; render(); });
H.on('dictating', (d) => { dictating = d; render(); });
H.on('hotkey', (h) => { hotkey = h || null; line(); });
H.on('need-key', () => { $('setup').hidden = false; });
// Flat from the first moment.
$('shell').style.width = FLAT.w + 'px'; $('shell').style.height = FLAT.h + 'px';
$('shell').style.borderRadius = `0 0 ${FLAT.r}px ${FLAT.r}px`;
glass.shape(FLAT.w, FLAT.h, FLAT.r, { dim: 0 });
fit(FLAT.w, FLAT.h);
render();
