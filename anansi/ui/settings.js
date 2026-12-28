const H = window.anansi;
const $ = (id) => document.getElementById(id);
let current;
let timer;
function saved() { $('saved').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('saved').classList.remove('on'), 1200); }
function show(s) {
  current = s;
  $('super').hidden = s.supermemory;
  if (s.supermemory) H.call('base').then((b) => { if (b.problem) $('super-note').textContent = `Connected, but the last save did not work: ${b.problem}`; else if (b.waiting) $('super-note').textContent = `Connected. ${b.waiting} still to be saved.`; });
  if (s.supermemory) $('super-note').textContent = 'Connected';
  for (const el of document.querySelectorAll('[data-set]')) {
    if (el === document.activeElement && el.type !== 'checkbox') continue;
    const v = s[el.dataset.set];
    if (el.type === 'checkbox') el.checked = v; else el.value = Array.isArray(v) ? v.join('\n') : v;
  }
  $('starts').hidden = !!s.startWithWindows;
  $('answering').textContent = s.answering || 'Nothing asked yet';
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== s.provider;
  showModels();
  for (const p of ['gemini', 'groq', 'context', 'firecrawl']) $('k-' + p).placeholder = s.hasKey[p] ? 'Saved. Paste a new one to replace it.' : 'Paste your key';
}
for (const el of document.querySelectorAll('[data-set]')) {
  el.onchange = async () => {
    const name = el.dataset.set;
    const value = el.type === 'checkbox' ? el.checked : 'lines' in el.dataset ? el.value.split('\n').map((x) => x.trim()).filter(Boolean) : el.value.trim();
    show(await H.call('set', name, value));
    saved();
  };
}
let models = null;
// The model that is set stays in the list, also when Google does not name it.
function showModels() {
  if (!models) return;
  for (const el of document.querySelectorAll('[data-model]')) {
    if (el === document.activeElement) continue;
    const set = current.models[el.dataset.model], list = models[el.dataset.model];
    const all = list.some((m) => m.id === set) ? list : [{ id: set, name: set, remark: 'not in the list for your key' }, ...list];
    el.replaceChildren(...all.map((m) => new Option(m.remark ? `${m.name} (${m.remark})` : m.name, m.id)));
    el.value = set;
  }
}
async function readModels() {
  models = await H.call('models');
  $('models-note').firstChild.textContent = `${models.note || 'These are the models your key can see.'} `;
  $('n-groq').textContent = models.groqNote; $('n-groq').hidden = !current.hasKey.groq;
  showModels();
}
for (const el of document.querySelectorAll('[data-model]')) el.onchange = async () => { const v = el.value; el.blur(); show(await H.call('set', 'models', { ...current.models, [el.dataset.model]: v })); saved(); };
$('models-again').onclick = (e) => { e.preventDefault(); readModels(); };
for (const b of document.querySelectorAll('[data-key]')) {
  const box = $('k-' + b.dataset.key);
  b.onclick = async () => { if (!box.value.trim() && b.dataset.key !== 'gemini') return; const s = await H.call('set-key', b.dataset.key, box.value.trim()); box.value = ''; show(s); saved(); if (['gemini', 'groq'].includes(b.dataset.key)) readModels(); else { $('n-' + b.dataset.key).hidden = true; } };
}
for (const b of document.querySelectorAll('[data-gone]')) b.onclick = async () => { show(await H.call('set-key', b.dataset.gone, '')); saved(); if (b.dataset.gone === 'groq') readModels(); };
for (const b of document.querySelectorAll('[data-check]')) b.onclick = async () => {
  const note = $('n-' + b.dataset.check);
  b.disabled = true; note.hidden = false; note.textContent = 'Searching once to test it...';
  note.textContent = await H.call('check-search', b.dataset.check); b.disabled = false;
};
async function list() {
  const all = await H.call('scripts');
  showOwn(); showLately();
  $('list').replaceChildren(...all.filter((s) => !s.custom).map((s) => {
    const d = document.createElement('div'), b = document.createElement('b'), t = document.createElement('span');
    b.textContent = '/' + s.name; t.textContent = s.description + (s.params.length ? ` (${s.params.join(' | ')})` : '');
    d.append(b, t);
    return d;
  }));
}
// ---------- The person's own scripts: what each does in words, run, change, delete ----------
const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, more);
const press = (text, go) => make('button', text, { type: 'button', onclick: go });
let changing = ''; // The one that is open for changing stays open.
async function showOwn() {
  if (changing) return;
  const own = await H.call('own-scripts');
  $('own').replaceChildren(...own.length ? own.map(oneScript) : [make('p', 'None yet. After Athena did a job for many things, press "Save script", or ask it to save that as a script.')]);
}
function oneScript(s) {
  const box = make('section', undefined, { className: 'script' }), head = make('header'), about = make('div'), note = make('small', '', { className: 'problem' });
  note.setAttribute('role', 'status');
  const from = s.find?.folder ? ` For ${s.find.pattern || 'every file'} in ${s.find.folder}.` : s.find?.times ? ` ${s.find.times} times.` : s.each ? ' Give it the list when you ask for it.' : s.params.length ? ` Needs: ${s.params.join(', ')}.` : '';
  about.append(make('b', s.name.replace(/_/g, ' ')), make('small', `${s.description}.${from}`.replace(/\.\./g, '.')));
  head.append(about);
  if (s.ready) head.append(press('Run now', async () => { const r = await H.call('run-script', s.name); note.textContent = r.error || ''; if (!r.error) saved(); }));
  const drop = press('Delete', async () => { if (!drop.dataset.sure) { drop.dataset.sure = 1; drop.textContent = 'Really delete?'; setTimeout(() => { delete drop.dataset.sure; drop.textContent = 'Delete'; }, 4000); return; } await H.call('delete-script', s.name); changing = ''; list(); });
  head.append(press('Change', () => { changing = s.name; box.replaceWith(changeScript(s)); }), drop);
  const steps = make('ol'); steps.append(...s.words.map((w) => make('li', w)));
  box.append(head, steps, note);
  return box;
}
// Every text in the steps can be changed, and a step can be taken out. New steps come only from Athena doing them once.
const SAYS = { to: 'New name', folder: 'Into the folder', path: 'File', name: 'Name on the button', beside: 'Beside', text: 'Text', into: 'In the field', url: 'Address', window: 'In the window', from: 'Drag', keys: 'Keys', to_window: 'Into the window', change: 'Words to change', after: 'After', before: 'Before' };
function changeScript(s) {
  const box = make('section', undefined, { className: 'script' }), form = make('form'), steps = structuredClone(s.steps), problem = make('small', '', { className: 'problem' }), list_ = make('div', undefined, { className: 'steps' });
  problem.setAttribute('role', 'status');
  const field = (label, value) => { const l = make('label', label), i = make('input', undefined, { type: 'text', value: value || '', spellcheck: false }); l.append(i); form.append(l); return i; };
  form.append(make('b', s.name.replace(/_/g, ' ')));
  const what = field('What it does', s.description), folder = s.find?.folder ? field('Files from', s.find.folder) : null, pattern = folder ? field('Only these, such as *.pdf', s.find.pattern) : null;
  const draw = () => list_.replaceChildren(...steps.map((step, i) => {
    const row = make('div'), fields = make('div');
    fields.append(...Object.entries(step.args).filter(([k, v]) => SAYS[k] && typeof v === 'string' && v !== '{{path}}').map(([k]) => { const f = make('input', undefined, { type: 'text', value: step.args[k], title: SAYS[k], spellcheck: false, oninput: () => { step.args[k] = f.value; } }); f.setAttribute('aria-label', `Step ${i + 1}: ${SAYS[k]}`); return f; }));
    if (!fields.children.length) fields.append(make('small', 'Nothing to change here'));
    row.append(make('span', `${i + 1}. ${s.words[s.steps.findIndex((o) => JSON.stringify(o) === step.was)] || step.tool}`), fields, press('Take out', () => { if (steps.length > 1) { steps.splice(i, 1); draw(); } else problem.textContent = 'One step has to stay. Delete the script instead.'; }));
    return row;
  }));
  steps.forEach((step, i) => Object.defineProperty(step, 'was', { value: JSON.stringify(s.steps[i]), enumerable: false }));
  draw();
  const bar = make('div', undefined, { className: 'row' }), keys = make('div', undefined, { className: 'key' }), close = () => { changing = ''; list(); };
  keys.append(make('button', 'Save'), press('Cancel', close), problem); bar.append(make('span'), keys);
  form.append(list_, make('p', '{{name}} and other words in double brackets stand for what is different each time. Leave them as they are, or move them.', { className: 'hint' }), bar);
  form.onsubmit = async (e) => { e.preventDefault(); const r = await H.call('change-script', s.name, { description: what.value.trim() || s.description, find: folder ? { ...s.find, folder: folder.value.trim(), pattern: pattern.value.trim() } : null, steps }); if (r.error) { problem.textContent = r.error; return; } saved(); close(); };
  box.append(form);
  return box;
}
// What the scripts did lately, also what was not finished.
async function showLately(problem = '') {
  const all = await H.call('repeats'), act = (id, what) => async () => { const r = await H.call('repeat', id, what); if (!r.error) saved(); showOwn(); showLately(r.error || ''); };
  rows('lately', all.filter((r) => r.state !== 'off').map((r) => ({
    text: r.what,
    note: `${clock(r.at)}. ${r.done} of ${r.total} done${r.failed ? `, ${r.failed} not` : ''}${r.skipped ? `, ${r.skipped} left out` : ''}${r.state === 'undone' ? ', taken back' : r.state === 'stopped' ? `. Stopped${r.why ? `, because ${r.why}` : ''}` : r.state === 'done' ? '' : '. Not finished'}${r.bad.length ? `. ${r.bad.slice(0, 3).map((b) => `${b.label}: ${b.note}`).join(' ')}` : ''}`,
    buttons: [...r.state === 'stopped' && r.left ? [['Go on', act(r.id, 'go-on')]] : [], ...r.undo ? [['Undo', act(r.id, 'undo')]] : [], ...r.state === 'done' && !r.saved && r.steps.length ? [['Save script', act(r.id, 'save')]] : []],
  })), 'Nothing yet.');
  if (problem) $('lately').prepend(make('div', problem, { className: 'problem' }));
}
H.on('repeats-changed', () => { showOwn(); showLately(); });
H.on('settings', show);
H.call('settings').then((s) => { show(s); readModels(); });

async function showUsage() {
  H.call('settings').then((s) => { $('answering').textContent = s.answering || 'Nothing asked yet'; });
  const u = await H.call('usage');
  const n = (v) => Number(v || 0).toLocaleString();
  const lines = [`${n(u.requests)} requests, ${n(u.free)} of them without AI. ${n(u.habits)} learned.`, ...u.ai.map((a) => `${a.name}: ${n(a.calls)} answers, ${n(a.input)} tokens in${a.cached ? ` (${n(a.cached)} of them reused at a lower price)` : ''}, ${n(a.output)} out`), ...u.web.map((w) => `${w.name}: ${n(w.searches)} searches${w.credits ? `, ${n(w.credits)} credits` : ''}`)];
  $('usage').replaceChildren(...lines.map((t) => { const p = document.createElement('p'); p.textContent = t; return p; }));
}
$('forget').onclick = async (e) => { e.preventDefault(); await H.call('forget-habits'); showUsage(); saved(); };
showUsage();
setInterval(showUsage, 5000);

// Lists where each line can be removed.
function rows(id, items, empty) {
  $(id).replaceChildren(...(items.length ? items : [{ text: empty }]).map(({ text, note, buttons = [] }) => {
    const d = document.createElement('div'), t = document.createElement('span');
    t.textContent = text;
    if (note) { const n = document.createElement('small'); n.textContent = note; t.append(n); }
    d.append(t, ...buttons.map(([label, go]) => { const b = document.createElement('button'); b.textContent = label; b.onclick = go; return b; }));
    return d;
  }));
}
const showFacts = (list) => rows('facts', list.map((f) => ({ text: f.text, note: `${f.noted ? 'Noted from a chat' : 'You asked for this'}${f.there ? ', in Supermemory' : ''}`, buttons: [['Forget', async () => showFacts(await H.call('forget', f.id))]] })), 'Nothing yet. Say "remember that..." or write it here.');
const showLessons = (list) => rows('lessons', list.map((l) => ({ text: `${l.when}: ${l.lesson}`, note: l.there ? 'In Supermemory' : 'On this computer', buttons: [['Forget', async () => showLessons(await H.call('forget-lesson', l.id))]] })), 'None yet. Correct Athena when it does something wrong, and the lesson shows up here.');
$('add-fact').onclick = async () => { const v = $('fact').value.trim(); if (!v) return; try { showFacts(await H.call('remember', v)); $('fact').value = ''; saved(); } catch (e) { $('fact').setCustomValidity(e.message.replace(/^.*Error: /, '')); $('fact').reportValidity(); $('fact').setCustomValidity(''); } };
const clock = (t) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const MISSED = { ask: 'If the computer is off then: a card', run: 'If the computer is off then: as soon as it is back', skip: 'If the computer is off then: left out' };
let editing = 0;
const showReminders = async () => {
  const all = await H.call('reminders'), again = () => showReminders();
  rows('reminders', all.filter((r) => !r.job).map((r) => ({ text: r.text, note: `${clock(r.at)}${r.repeat === 'once' ? '' : `, ${r.often}`}${r.paused ? ', paused' : ''}`, buttons: [[r.paused ? 'Go on' : 'Pause', async () => { await H.call('pause-prompt', r.id, !r.paused); again(); }], ['Delete', async () => { await H.call('cancel-reminder', r.id); again(); }]] })), 'None. Say "remind me at 5 to..."');
  rows('prompt-list', all.filter((r) => r.job).map((r) => ({
    text: r.text,
    note: [
      r.paused ? `Paused${r.why ? ` because ${r.why}` : ''}` : `Next: ${clock(r.at)}`,
      r.repeat === 'once' ? 'once' : r.often,
      r.until && !r.paused ? `until ${clock(r.until)}` : '',
      r.paused ? '' : MISSED[r.missed], r.aloud ? 'read out loud' : '', r.send ? 'may press Send' : '',
      r.last ? `Last time ${clock(r.last.at)}: ${{ done: r.last.text || 'done', failed: `did not work. ${r.last.text}`, stopped: 'stopped', missed: 'the computer was off or asleep' }[r.last.how]}` : '',
    ].filter(Boolean).map((l) => l[0].toUpperCase() + l.slice(1)).join('. '),
    buttons: [
      ['Run now', async () => { await H.call('run-prompt', r.id); again(); }],
      ['Edit', () => editPrompt(r)],
      [r.paused ? 'Go on' : 'Pause', async () => { const a = await H.call('pause-prompt', r.id, !r.paused); if (a.error) editPrompt(r, a.error); again(); }],
      ['Delete', async () => { await H.call('cancel-reminder', r.id); if (editing === r.id) resetPrompt(); again(); }],
    ],
  })), 'None yet. Add one here, or say it.');
};
const two = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, localTime = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
function shapePrompt() {
  const how = $('p-repeat').value;
  $('p-date').hidden = how !== 'once'; $('p-time').hidden = how === 'minutes'; $('p-each').hidden = how !== 'minutes'; $('p-days').hidden = how !== 'days';
  $('p-note').hidden = how !== 'minutes' || Number($('p-every').value) >= 60;
}
$('p-repeat').onchange = shapePrompt; $('p-every').oninput = shapePrompt;
function resetPrompt() {
  editing = 0; $('prompt-form').reset(); $('p-error').textContent = ''; $('p-save').textContent = 'Add'; $('p-cancel').hidden = true;
  const next = new Date(Date.now() + 3600000); next.setMinutes(0);
  $('p-date').value = localDay(next); $('p-time').value = localTime(next);
  shapePrompt();
}
function editPrompt(r, problem = '') {
  editing = r.id;
  const at = new Date(r.at);
  $('p-text').value = r.text; $('p-date').value = localDay(at); $('p-time').value = localTime(at); $('p-every').value = r.every || 60;
  $('p-repeat').value = r.repeat === 'weekly' ? 'days' : r.repeat;
  const days = r.repeat === 'weekly' ? [at.getDay()] : r.days || [];
  for (const d of document.querySelectorAll('#p-days input')) d.checked = days.includes(Number(d.value));
  $('p-missed').value = r.missed || 'ask'; $('p-aloud').checked = !!r.aloud; $('p-send').checked = !!r.send;
  $('p-save').textContent = 'Save'; $('p-cancel').hidden = false; $('p-error').textContent = problem;
  shapePrompt(); $('prompt-form').scrollIntoView({ block: 'center' }); $('p-text').focus();
}
$('p-cancel').onclick = resetPrompt;
$('prompt-form').onsubmit = async (e) => {
  e.preventDefault();
  const repeat = $('p-repeat').value, days = [...document.querySelectorAll('#p-days input:checked')].map((d) => Number(d.value));
  const today = localDay(new Date());
  const p = { text: $('p-text').value, repeat, days: repeat === 'days' ? days : undefined, every_minutes: repeat === 'minutes' ? Number($('p-every').value) : undefined, when: repeat === 'minutes' ? undefined : `${repeat === 'once' ? $('p-date').value : today}T${$('p-time').value}`, missed: $('p-missed').value, aloud: $('p-aloud').checked, send: $('p-send').checked };
  const before = editing, a = before ? await H.call('change-prompt', before, p) : await H.call('add-prompt', p);
  if (a.error) { $('p-error').textContent = a.error; return; }
  resetPrompt(); saved(); showReminders();
};
resetPrompt();
H.on('prompts-changed', () => showReminders());
H.on('show-section', (id) => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
$('start-too').onclick = async (e) => { e.preventDefault(); show(await H.call('set', 'startWithWindows', true)); saved(); };
const showWatches = async () => rows('watches', (await H.call('watches')).map((w) => ({ text: w.line[0], note: `${w.line[1].replace(/\."$/, '"')}. Until ${clock(w.until)}${w.fired ? `, went off ${w.fired} ${w.fired === 1 ? 'time' : 'times'}` : ''}${w.away && !w.paused ? '. Waiting, because that chat is not the open tab of a window right now' : ''}${w.paused ? `, paused${w.why ? ` because ${w.why}` : ''}` : ''}`, buttons: [[w.paused ? 'Go on' : 'Pause', async () => { await H.call('pause-watch', w.id, !w.paused); showWatches(); }], ['Delete', async () => { await H.call('cancel-watch', w.id); showWatches(); }]] })), 'Nothing right now.');
// The windows that are open now, for the two lists.
async function listWindows() {
  const open = await H.call('open-windows');
  for (const id of ['c-chat', 'c-to']) {
    const was = $(id).value;
    $(id).replaceChildren(...(open.length ? open : [{ hwnd: '', title: 'No window is open' }]).map((w) => new Option(w.title.length > 70 ? `${w.title.slice(0, 70)}...` : w.title, w.hwnd)));
    if (open.some((w) => String(w.hwnd) === was)) $(id).value = was;
    else if (id === 'c-to' && open.length > 1) $(id).selectedIndex = 1;
  }
}
window.addEventListener('focus', listWindows);
const shapeChat = () => { const paste = $('c-put').value === 'paste'; $('c-where').hidden = !paste; $('c-sending').hidden = !paste; };
$('c-put').onchange = shapeChat; shapeChat(); listWindows();
$('chat-form').onsubmit = async (e) => {
  e.preventDefault();
  $('c-save').disabled = true; $('c-error').textContent = 'Looking at that chat...';
  const a = await H.call('watch-chat', { chat: Number($('c-chat').value), put: $('c-put').value, to: Number($('c-to').value), send: $('c-send').checked, again: $('c-again').checked, tell: $('c-tell').checked });
  $('c-save').disabled = false; $('c-error').textContent = a.error || '';
  if (!a.error) { $('c-send').checked = false; saved(); showWatches(); }
};
H.on('watching-for', () => showWatches());
const showApps = (list) => rows('apps', list.map((c) => ({ text: c.name, note: c.problem || `${c.url}. ${c.ask ? 'Asks you before changing anything.' : 'Does not ask first.'}`, buttons: [[c.ask ? 'Stop asking' : 'Ask first', async () => showApps(await H.call('connection-asks', c.id, !c.ask))], ['Remove', async () => showApps(await H.call('disconnect', c.id))]] })), 'None yet.');
$('connect').onclick = async () => {
  $('connect').disabled = true; $('app-note').textContent = $('app-key').value ? 'Connecting...' : 'Connecting. If a sign-in page opens in your browser, finish it there.';
  const r = await H.call('connect', { name: $('app-name').value, url: $('app-url').value, key: $('app-key').value });
  $('connect').disabled = false; $('app-note').textContent = r.error || 'Connected.';
  if (r.list) { showApps(r.list); for (const id of ['app-name', 'app-url', 'app-key']) $(id).value = ''; }
};
$('clear-chats').onclick = async (e) => { e.preventDefault(); if (e.target.dataset.sure) { await H.call('delete-chat', 'all'); delete e.target.dataset.sure; e.target.textContent = 'Deleted'; } else { e.target.dataset.sure = 1; e.target.textContent = 'Press again to delete them all'; } };
$('micId').onchange = async () => { show(await H.call('set', 'micId', $('micId').value)); saved(); };
(async () => {
  showFacts(await H.call('memory')); showLessons(await H.call('lessons')); showReminders(); showWatches(); showApps(await H.call('connections'));
  const s = await H.call('settings');
  $('micId').replaceChildren(...[{ id: '', name: 'The one Windows uses' }, ...await H.call('mics')].map((m) => new Option(m.name, m.id)));
  $('micId').value = s.micId || '';
})();
setInterval(() => { showReminders(); showWatches(); }, 15000);
$('super').onclick = async () => {
  $('super').disabled = true; $('super-note').textContent = 'Finish signing in on the page that opened in your browser.';
  const r = await H.call('connect-supermemory');
  $('super').disabled = false; $('super-note').textContent = r.error || 'Connected';
  if (r.list) { showApps(r.list); show(await H.call('settings')); }
};
// Five times its name, to set how sure Windows has to be. Only two numbers are kept, no sound.
$('practise').onclick = async () => {
  $('practise').disabled = true; $('practise-note').textContent = 'Listening. Say "Athena", wait a second, and say it again. Heard 0 of 5.';
  const r = await H.call('practise-name');
  $('practise').disabled = false;
  $('practise-note').textContent = r.error || (r.learned ? `Heard ${r.heard} of 5. Athena is set to your voice and microphone now.` : `Heard only ${r.heard} of 5, so nothing was changed. Move closer, and check that the right microphone is the default one in Windows' sound settings.`);
};
H.on('name-heard', (n) => { $('practise-note').textContent = `Listening. Heard ${n} of 5.`; });
async function showGolem() {
  const g = await H.call('golem');
  $('golem-note').textContent = `Athena ${g.version}. ${g.here ? 'Connected to Golem, which keeps Athena up to date.' : 'Golem is not open. When it is, it keeps Athena up to date.'} Golem can open these settings, start a conversation and leave notes about finished projects. It cannot click, type or send through Athena.`;
  rows('golem-notes', g.notes.map((n) => ({ text: g.closed ? 'A note about a project. Unlock Golem to see it.' : n.title, note: clock(n.at) })), 'Golem left no notes yet.');
  $('golem-forget-row').hidden = !g.notes.length;
}
$('golem-forget').onclick = async () => { await H.call('forget-golem'); showGolem(); saved(); };
H.on('golem-changed', () => showGolem());
showGolem();
list();
