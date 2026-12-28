// The Studio: videos and 3D models of the Animation Agent. The newest one is on the screen at the top, what is being made fills a strip of film
// picture by picture, and everything finished hangs below. This file also shows a film or a model wherever a creation is shown.
import { h, fill, icon, call, run, toast, row, toggle, select, ago, plural, confirmBox } from './lib.js';
import { state, on, nav, scope, emit } from './state.js';
import { addSection } from './settings.js';
import { needAI } from './need.js';
export const AGENT = 'animation', CELLS = 12;
let studio = null, asking = null, made = null; const rows = new Map(), strips = new Map();
const take = v => { if (v) { studio = v; emit('studio-shown', v); } return v; };
const need = () => asking ||= Promise.all([call('studio:get').then(take), call('creations:list').then(know)]).catch(e => { asking = null; throw e; });
const know = list => { made = list.filter(c => ['video', 'model'].includes(c.kind)); rows.clear(); for (const c of made) rows.set(c.id, c); return made; };
on('studio', take); on('creations', list => { know(list); emit('studio-made', made); });
const fileOf = (c, n = 0) => c?.files?.[n || c.version] || null, best = c => { const f = c?.files || {}, n = Object.keys(f).map(Number).sort((a, b) => b - a).find(k => f[k].film || f[k].model); return n ? { n, ...f[n] } : null; }, posterOf = c => fileOf(c)?.poster || Object.keys(c?.files || {}).map(Number).sort((a, b) => b - a).map(k => c.files[k].poster).find(Boolean) || '';
const jobOf = (id, n = 0) => studio?.jobs.find(j => j.creation === id && (!n || j.n === n)), secs = s => { s = Math.max(1, Math.round(s)); return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} minutes`; };
const PROGRAMS = { blender: 'Blender', maya: 'Autodesk Maya' }, inMaya = c => c?.program === 'maya', can = c => inMaya(c) ? !!studio?.maya?.on : !!studio?.on, both = () => studio?.on && studio.maya?.on, SHORT = { blender: 'Blender', maya: 'Maya' }, nameOf = c => SHORT[inMaya(c) ? 'maya' : 'blender'];
const stateText = j => j.state === 'failed' ? j.why : j.state === 'paused' ? `Paused at ${Math.round(j.done / j.all * 100)}%` : j.state === 'waiting' ? j.done ? `Waits its turn, ${Math.round(j.done / j.all * 100)}% is done` : `Waits its turn, then ${j.leftText}` : j.step === 'film' ? 'Putting the film together' : j.step === 'build' && !j.done ? inMaya(j) ? 'Maya is starting and builds the scene' : `Building the scene, ${j.leftText} left` : `${j.done} of ${j.all} pictures${inMaya(j) ? ' in Maya' : ''}, ${j.leftText} left`;
const picture = (id, alt = '') => h('img', { src: '/_blob/' + id, alt, loading: 'lazy', onerror: e => e.target.remove() });

// ---- a strip of film ----
// Twelve places along the film. Each one shows its picture as soon as it is made.
function strip(j) {
  const el = h('div.strip', { role: 'progressbar', 'aria-label': `How far "${j.title}" is`, 'aria-valuemin': 0, 'aria-valuemax': 100 }, Array.from({ length: CELLS }, () => h('span')));
  return { el, draw(job) {
    const per = job.done / job.all, at = Math.min(CELLS - 1, Math.floor(per * CELLS)); el.dataset.state = job.state; el.setAttribute('aria-valuenow', String(Math.round(per * 100))); [...el.children].forEach((c, i) => { c.classList.toggle('now', job.state === 'working' && i === at); });
    const have = strips.get(job.id) || { n: -1, busy: false, pics: [] }; strips.set(job.id, have); const show = () => have.pics.forEach((src, i) => { const c = el.children[i]; if (src && c && !c.firstChild) c.append(h('img', { src, alt: '' })); }); show();
    if (!have.busy && have.n !== at && job.done) { have.busy = true; call('studio:strip', { id: job.id }).then(p => { have.pics = p; have.n = at; show(); }).catch(() => {}).finally(() => { have.busy = false; }); }
  } };
}
const controls = j => [j.state === 'working' || j.state === 'waiting' ? h('button.btn.sm', { onclick: run(() => call('studio:pause', { id: j.id })) }, icon('pause', 14), 'Pause') : h('button.btn.sm', { onclick: run(() => call('studio:resume', { id: j.id })) }, j.state === 'failed' ? 'Try again' : 'Go on'),
  h('button.btn.sm', { onclick: run(async () => { if (await confirmBox('Stop making this film?', 'The pictures made so far are thrown away. The scene stays, so it can be made again.', 'Stop it', true)) await call('studio:cancel', { id: j.id }); }) }, 'Cancel')];
function jobRow(j) {
  const s = strip(j), say = h('span.muted.small'), acts = h('div.row'), el = h('div.job', h('div.job-head', h('button.job-name', { onclick: () => nav.go('creations/' + j.creation) }, j.title), say, h('span.grow'), acts), s.el); let was = '';
  return { el, draw(job) { say.textContent = stateText(job); say.className = job.state === 'failed' ? 'badtext small' : 'muted small'; if (was !== job.state) { was = job.state; fill(acts, controls(job)); } s.draw(job); } };
}

// ---- which program ----
// The question of the Studio: one button for each program that is there, and a tick to keep the pick.
export function programAsk(options, picked, title = '') {
  const keep = h('input', { type: 'checkbox' }), about = o => o.id === 'maya' ? o.ready ? 'Starts slower, and draws with your graphics card.' : 'Found on this PC, not tried yet. The first start takes some minutes.' : 'Starts quickly, and your models and games are made in it too.';
  const el = h('div.progask', { role: 'group', 'aria-label': 'Which program' }, h('b', title ? `Which program should make "${title}"?` : 'Which program should make it?'), h('div.progs', options.map(o => h('button.prog', { onclick: run(async () => { const all = [...el.querySelectorAll('button')]; for (const b of all) b.disabled = true; try { await picked(o.id, keep.checked); } catch (e) { for (const b of all) b.disabled = false; throw e; } }) }, h('b', o.name), h('span.muted.small', about(o))))), h('label.progkeep', keep, h('span', 'Always use this one'), h('span.muted.small', 'You can change it in the Studio.'))); return el;
}
const asked = c => programAsk(c.options, (program, always) => call('studio:answer', { id: c.id, program, always }), c.title);

// ---- where a creation is shown ----
export const isScene = c => ['video', 'model'].includes(c.kind);
const make = (id, version, size, program) => run(async () => { const model = rows.get(id)?.kind === 'model'; if (model) toast('Building the model.', { sound: '' }); await call('studio:make', { id, version, ...(size ? { size } : {}), ...(program ? { program } : {}) }); if (model) toast('The model is made.'); });
const sizes = (id, version, pre) => studio.sizes.map(z => ({ label: `${pre} ${z.name.toLowerCase() === 'full hd' ? 'in full HD' : z.name.toLowerCase()}`, icon: 'film', run: make(id, version, z.id) }));
// The film or the model itself. until(): called when it is taken down.
export function sceneView(c) {
  const sc = scope(), el = h('div.scene'), f = c.file || {}; let job = null, video = null, shown = '';
  const lost = () => fill(el, h('div.scene-note', h('p', 'This film is not on this PC any more. Backups leave films out, because they are large.'), h('button.btn.primary', { onclick: make(c.id, c.version) }, 'Make it again')));
  const draw = () => {
    if (c.kind === 'model') { const now = f.model ? 'model' : 'none'; if (now === shown) return; shown = now; fill(el, f.model ? h('iframe.live', { title: `${c.title}, a 3D model. Drag to turn it, scroll to come closer.`, sandbox: 'allow-scripts', referrerPolicy: 'no-referrer', src: `golem://creation/${c.id}/${c.version}` }) : h('div.scene-note', h('p', studio?.on ? 'This version of the model is not built yet.' : 'Connect Blender in the Studio, then Golem builds this model.'), h('button.btn.primary', { onclick: studio?.on ? make(c.id, c.version) : () => nav.go('studio') }, studio?.on ? 'Build it' : 'Open the Studio'))); return; }
    if (f.film) { if (shown === 'film') return; shown = 'film'; video = h('video', { src: '/_blob/' + f.film, poster: f.poster ? '/_blob/' + f.poster : undefined, controls: true, loop: true, playsInline: true, preload: 'metadata', 'aria-label': c.title, onerror: lost }); video.style.aspectRatio = `${f.w}/${f.h}`; fill(el, h('div.scene-film', video)); return; }
    const j = jobOf(c.id, c.version); if (j) { if (!job || job.id !== j.id) { job = { id: j.id, ...jobRow(j) }; shown = 'job'; fill(el, h('div.scene-film.waits', f.poster && picture(f.poster, `A test picture of ${c.title}`)), h('div.scene-job', job.el)); } job.draw(j); return; } job = null; if (studio?.trying?.includes(c.id)) { if (shown === 'try' + f.poster) return; shown = 'try' + f.poster; fill(el, h('div.scene-film.waits', f.poster && picture(f.poster, `A test picture of ${c.title}`)), h('div.scene-note', h('span.spin'), h('p', f.poster ? 'Your agent looks at the test pictures. Then the film is made.' : `${nameOf(rows.get(c.id) || c)} is building the scene. Test pictures come first, then the film.`))); return; } const have = 'none' + studio?.on + studio?.maya?.on + rows.get(c.id)?.program; if (shown === have) return; shown = have;
    const now = rows.get(c.id) || c, ok = can(now), other = !ok && inMaya(now) && studio?.on; fill(el, h('div.scene-film.waits', f.poster && picture(f.poster, `A test picture of ${c.title}`)), h('div.scene-note', h('p', ok ? f.poster ? 'This is a test picture. The film of this version is not made yet.' : 'The film of this version is not made yet.' : `The scene is written down. Connect ${nameOf(now)} in the Studio, then Golem makes the film.`), h('div.row', h('button.btn.primary', { onclick: ok ? make(c.id, c.version) : () => nav.go('studio') }, ok ? 'Make the film' : 'Open the Studio'), other && h('button.btn', { onclick: make(c.id, c.version, '', 'blender') }, 'Make it in Blender instead'))));
  };
  need().then(draw).catch(e => toast(e.message, { bad: true })); sc.on('studio-shown', draw);
  return { el, end: () => { sc.end(); video?.pause(); }, frame: () => { if (!video?.videoWidth) throw new Error('Play the film first, and pause where you want the picture.'); const k = h('canvas', { width: video.videoWidth, height: video.videoHeight }); k.getContext('2d').drawImage(video, 0, 0); return k.toDataURL('image/png').split(',')[1]; } };
}
// What the menu of a film or a model offers beside the usual.
export function sceneMenu(c, view) {
  const f = c.file || {}, now = rows.get(c.id) || c, video = c.kind === 'video', next = inMaya(now) ? 'blender' : 'maya', save = (what, name) => run(async () => { toast(`${name} is writing the file.`, { sound: '' }); if (await call(what, { id: c.id, version: c.version })) toast(name === 'Maya' ? 'Saved. Unpack it, and the note inside says how to open it.' : 'Saved. Open it in Blender to change anything by hand.'); });
  return [f.film && { label: 'Save this picture', icon: 'image', run: run(async () => { if (await call('studio:frame', { name: c.title, data: view.frame() })) toast('Saved.'); }) }, studio?.on && { label: 'Save as a Blender file', icon: 'cube', run: save('studio:blend', 'Blender') }, video && studio?.maya?.on && { label: 'Save as a Maya file', icon: 'cube', run: save('studio:maya-file', 'Maya') }, video && both() && { label: `Make it in ${SHORT[next]}`, icon: 'film', run: make(c.id, c.version, '', next) }, ...(video && can(now) ? sizes(c.id, c.version, f.film ? 'Make it again,' : 'Make it') : [])];
}
// The card in a chat: its picture, and how far it is, as it changes.
export function sceneCard(m, open) {
  const pic = h('span.made-pic', icon(m.kind === 'video' ? 'film' : 'cube', 20)), say = h('span.muted.small'), el = h('button.madecard.film', { onclick: open }, pic, h('span.grow', h('b', m.title), say)); let poster = '';
  const draw = () => { const c = rows.get(m.id), f = fileOf(c, m.version), j = jobOf(m.id, m.version), p = f?.poster || ''; if (p && p !== poster) { poster = p; fill(pic, picture(p), f.film && h('i', icon('play', 14))); } say.textContent = j ? stateText(j) : studio?.trying?.includes(m.id) ? 'Taking test pictures' : f?.film ? `Video, ${secs(f.seconds)}` : f?.model ? '3D model' : !can(c) ? `Waits for ${nameOf(c)}` : c && c.version !== m.version ? 'An older version' : m.kind === 'video' ? 'Video, not made yet' : '3D model, not built yet'; };
  const offs = [on('studio-shown', () => { if (el.isConnected) draw(); else for (const x of offs) x(); }), on('studio-made', () => { if (el.isConnected) draw(); })]; need().then(draw).catch(() => {}); return el;
}

// ---- the page ----
const IDEAS = [['video', 'A lacrosse player shoots and scores, then celebrates with confetti'], ['video', 'My name in gold letters, with small lights circling around it'], ['game', 'A racing game with a little red car on a winding road']];
const WANT = { video: ['Video', 'What should happen in it?', 'Make a video: '], model: ['3D model', 'What should it be?', 'Make a 3D model: '], game: ['Game', 'What is the game about?', 'Make a 3D game I can play, with models from Blender: '] };
function studioView(root) {
  const sc = scope(), screen = h('div.screen'), under = h('div.screen-under'), jobs = h('section.group.jobs'), hung = h('div'), about = h('section.group'), drawn = new Map(); let kind = 'video', text = '', onScreen = '', shape = '';
  const field = h('textarea', { rows: 1, maxLength: 6000, 'aria-label': 'What to make', oninput: () => { text = field.value; field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight, 180) + 'px'; send.disabled = text.trim().length < 3; }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!send.disabled) go(); } } });
  let which; const send = h('button.btn.primary', { disabled: true, onclick: () => go() }, 'Make it'), seg = h('div.seg', { role: 'group', 'aria-label': 'What to make' }), ideas = h('div.ideas'), pick = k => { kind = k; if (which) fill(which); field.placeholder = WANT[k][1]; fill(seg, Object.entries(WANT).map(([id, [l]]) => h('button', { class: id === k ? 'on' : '', 'aria-pressed': String(id === k), onclick: () => pick(id) }, l))); }; pick(kind);
  which = h('div.st-which'); const programs = () => ['blender', 'maya'].filter(p => p === 'maya' ? studio.maya?.on || studio.maya?.found : studio.on);
  // For a video Golem asks which program makes it, unless one is kept for always or is already named in the wish.
  const go = () => { if (!state.ai.ready) { needAI(); return; } const have = programs(); if (kind !== 'video' || have.length < 2 || studio.program || /\b(maya|blender)\b/i.test(text)) { start(WANT[kind][2]); return; } fill(which, programAsk(have.map(id => ({ id, name: PROGRAMS[id], ready: id === 'maya' ? studio.maya.on : true })), async (program, always) => { if (always) take(await call('studio:settings', { program })); await start(`Make a video with ${PROGRAMS[program]}: `); })); which.querySelector('.prog').focus(); };
  const start = run(async before => { send.disabled = true; try { const chat = await call('chats:send', { text: before + text.trim(), agent: AGENT }); field.value = text = ''; fill(which); nav.go('chat/' + chat.id); } finally { send.disabled = text.trim().length < 3; } });
  const composer = h('div.st-ask', field, h('div.row', seg, h('span.grow'), send)), questions = h('div.st-which');

  const TRYING = 'Maya starts without its window and draws a test. The first start can take some minutes.', tryMaya = run(async () => { take(await call('studio:maya', { clip: true })); if (studio.maya.on) toast('Maya works. A short test clip is being made.'); else toast('Maya did not work. The reason is on the Studio page.', { bad: true }); });
  const setup = () => {
    const busy = studio.state || (studio.maya?.state ? 'maya' : ''), look = run(async () => { take(await call('studio:connect')); if (studio.on) toast('Blender is connected.'); });
    return h('div.screen-say', h('b', busy === 'maya' ? 'Trying Maya out' : busy === 'testing' ? 'Trying Blender out' : busy ? 'Looking for Blender' : 'Connect Blender'), h('p', busy === 'maya' ? TRYING : busy === 'testing' ? 'Golem makes two pictures to see how fast this PC is. This takes up to a minute or two, once.' : busy ? 'One moment.' : studio.lost ? studio.lost : 'Your Animation Agent makes videos, 3D models and games with it. Blender is free, and it runs on this PC.'),
      busy ? h('span.spin') : h('div.row', studio.looked ? h('button.btn.primary', { onclick: run(() => call('studio:site')) }, 'Get Blender, free') : h('button.btn.primary', { onclick: look }, 'Connect Blender'), studio.looked && h('button.btn', { onclick: look }, 'Look again'), h('button.btn', { onclick: run(async () => { take(await call('studio:pick')); if (studio.on) toast('Blender is connected.'); }) }, 'Show Golem where it is'), studio.maya?.found && h('button.btn', { onclick: tryMaya }, 'Use Maya for videos')),
      !busy && studio.looked && h('p.small', 'After installing it, come back and press Look again.'));
  };
  function drawScreen() {
    const ready = studio.any, top = ready && made.find(c => !c.hidden && best(c)?.film), f = top && best(top), first = !f && studio.jobs[0], still = first ? posterOf(rows.get(first.creation)) : '', key = !ready ? 'setup' + studio.state + studio.lost + studio.looked + studio.maya?.state + studio.maya?.found : f ? f.film : 'none' + (first?.id || '') + still; if (key === onScreen) return; onScreen = key; screen.className = 'screen' + (f ? ' lit' : '');
    if (!ready) { fill(screen, setup()); fill(under); return; }
    if (first) { fill(screen, still && h('img.first', { src: '/_blob/' + still, alt: '' }), h('div.screen-say', h('b', first.title), h('p', 'Your first film is being made. It plays here when it is ready.'))); fill(under); return; }
    if (!f) { fill(screen, h('div.screen-say', h('b', 'Nothing on the screen yet'), h('p', 'Say what you want to see. The first film plays here.'))); fill(under); return; }
    const v = h('video', { src: '/_blob/' + f.film, poster: '/_blob/' + f.poster, controls: true, loop: true, playsInline: true, preload: 'metadata', 'aria-label': top.title, onerror: () => fill(screen, h('div.screen-say', h('b', top.title), h('p', 'This film is not on this PC any more. Open it to make it again.'))) }); v.style.setProperty('--r', f.w / f.h); fill(screen, h('img.spill', { src: '/_blob/' + f.poster, alt: '' }), v);
    fill(under, h('div.grow', h('h2', top.title), h('span.muted.small', `${secs(f.seconds)}, ${f.w} by ${f.h}, made ${f.program === 'maya' ? 'in Maya ' : ''}${ago(f.made)}`)), h('button.btn', { onclick: run(async () => { if (await call('creations:download', { id: top.id, version: f.n })) toast('Saved.'); }) }, icon('download', 15), 'Save'), h('button.btn', { onclick: () => nav.go('creations/' + top.id) }, 'Open'));
  }
  function drawJobs() {
    const now = studio.jobs.map(j => j.id).join(); jobs.hidden = !now; for (const id of [...drawn.keys()]) if (!studio.jobs.some(j => j.id === id)) { drawn.delete(id); strips.delete(id); }
    for (const j of studio.jobs) { if (!drawn.has(j.id)) drawn.set(j.id, jobRow(j)); drawn.get(j.id).draw(j); } if (jobs.dataset.now !== now) { jobs.dataset.now = now; fill(jobs, h('h2', 'Being made'), [...drawn.values()].map(d => d.el)); }
  }
  function drawHung() {
    const key = JSON.stringify([made.map(c => [c.id, c.title, c.version, posterOf(c), !!best(c)]), studio.on]); if (key === shape) return; shape = key; const tile = c => { const f = best(c), p = posterOf(c), wide = f?.w ? f.w / f.h : 16 / 9; return h('button.hung', { style: { flex: `${wide} 1 ${Math.round(wide * 150)}px` }, onclick: () => nav.go('creations/' + c.id) }, h('span.hung-pic', { style: { aspectRatio: String(wide) } }, p ? picture(p) : icon(c.kind === 'video' ? 'film' : 'cube', 26)), h('b', c.title), h('span.muted.small', c.kind === 'video' ? f ? secs(f.seconds) : 'Not made yet' : f ? 'Ready for a game' : 'Not built yet')); };
    const part = (k, name) => { const l = made.filter(c => c.kind === k).slice(0, 40); return l.length > 0 && h('section.group', h('h2', name), h('div.wall', l.map(tile), h('i.wall-end'))); }; fill(hung, part('video', 'Videos'), part('model', '3D models')); fill(ideas, studio.any && !made.length && IDEAS.map(([k, t]) => h('button.idea', { onclick: () => { pick(k); field.value = text = t; field.dispatchEvent(new Event('input')); field.focus(); } }, t)));
  }
  function drawAbout() {
    const m = studio.maya, key = JSON.stringify([studio.settings, studio.version, studio.speed, studio.on, studio.any, m, studio.program]); if (about.dataset.key === key) return; about.dataset.key = key; about.hidden = !studio.any && !m; const set = v => run(async () => take(await call('studio:settings', v)))(), per = studio.speed?.[studio.engine], speed = v => v < 1 ? 'less than a second' : plural(Math.round(v * 10) / 10, 'second');
    fill(about, h('h2', 'How films are made'), both() && row('Program for videos', 'Models and games are always made in Blender.', select(studio.program, [['', 'Ask me each time'], ['blender', 'Blender'], ['maya', 'Autodesk Maya']], v => set({ program: v }), 'Program for videos')),
      studio.any && row('Size', 'Automatic makes films in 1280 by 720, and smaller when that would take very long on this PC.', select(studio.settings.size, [['auto', 'Automatic'], ...studio.sizes.map(z => [z.id, `${z.name}, ${z.px} wide`])], v => set({ size: v }), 'Size')), studio.any && row('Make the film by itself', 'After the test pictures, without asking you first. It runs behind everything else on this PC.', toggle(studio.settings.auto, v => set({ auto: v }), 'Make the film by itself')),
      studio.any && row(studio.on ? `Blender ${studio.version}` : 'Blender', studio.on ? per ? `Draws with the ${studio.engine === 'eevee' ? 'graphics card' : 'processor'}, ${speed(per)} for a small picture.` : 'Connected.' : studio.lost || 'Not connected. Models and games need it.', h('button.btn', { onclick: run(async () => { take(await call('studio:connect')); toast(studio.on ? 'Blender works.' : studio.lost, { bad: !studio.on }); }) }, studio.on ? 'Check again' : 'Connect Blender')), m && mayaRow(m, speed));
  }
  // Maya is the owner's to install, sign in to and pay for. Golem says what it needs, tries it, and shows what Maya itself says.
  function mayaRow(m, speed) {
    const at = run(async () => { take(await call('studio:maya-pick')); if (studio.maya.on) toast('Maya works. A short test clip is being made.'); }), look = run(async () => { take(await call('studio:maya-look')); if (!studio.maya.found) toast('Golem found no Autodesk Maya on this PC.', { bad: true }); }), site = school => run(() => call('studio:maya-site', { school }));
    if (m.state) return row('Autodesk Maya', TRYING, h('span.spin')); if (m.on) return row(`Autodesk Maya ${m.version}`, `Makes videos. It draws with the graphics card, ${speed(m.speed)} for a small picture.`, h('button.btn', { onclick: tryMaya }, 'Try Maya')); if (m.found) return row('Autodesk Maya', m.lost ? h('span.badtext', m.lost) : 'Found on this PC. Try it once: Golem makes a short test clip with it.', h('button.btn', { class: m.lost ? '' : 'primary', onclick: tryMaya }, m.lost ? 'Try Maya again' : 'Try Maya'));
    return h('div.maya-need', h('div.setlabel', 'Autodesk Maya'), h('p.muted.small', m.lost || 'A second program for your videos, if you have it. It is not on this PC yet.'), h('p.muted.small', 'It needs Maya 2022 or newer, installed by you, and opened once with your own Autodesk account. It costs money, but Autodesk gives students free access for school and learning only.'), h('div.row', h('button.btn', { onclick: look }, 'Look for Maya'), h('button.btn', { onclick: at }, 'Show Golem where it is'), h('button.link', { onclick: site(false) }, 'Maya on Autodesk'), h('button.link', { onclick: site(true) }, 'Student access')));
  }
  // Questions that wait in a chat can be answered here too.
  function drawAsks() { const key = (studio.asking || []).map(q => q.id).join(); if (questions.dataset.key === key) return; questions.dataset.key = key; fill(questions, (studio.asking || []).map(asked)); }
  const draw = () => { if (!studio || !made) return; drawScreen(); drawAsks(); drawJobs(); drawHung(); drawAbout(); };
  root.append(h('div.studio', h('h1.sr', 'Studio'), screen, under, jobs, questions, composer, which, ideas, hung, about)); emit('top', { title: 'Studio', icon: 'film' });
  sc.on('studio-shown', draw); sc.on('studio-made', draw); need().then(draw).then(() => call('studio:maya-look')).then(take).catch(e => toast(e.message, { bad: true })); return () => { for (const v of root.querySelectorAll('video')) v.pause(); sc.end(); };
}
// In Systems, where the connection was in Golem 8.3.
function blenderView(root) {
  const sc = scope(), box = h('div'); const draw = () => fill(box, row(studio.on ? `Blender ${studio.version}` : 'Blender', studio.on ? studio.path || 'Connected' : studio.lost || 'Not connected yet', h('button.btn', { onclick: () => nav.go('studio') }, 'Open the Studio')), studio.maya && row(studio.maya.on ? `Autodesk Maya ${studio.maya.version}` : 'Autodesk Maya', studio.maya.on ? studio.maya.path || 'Connected' : studio.maya.lost || (studio.maya.found ? 'Found on this PC, not tried yet' : 'Not on this PC'), h('button.btn', { onclick: () => nav.go('studio') }, 'Open the Studio')), h('p.muted.small.pad', 'Golem gives Blender only its own program and the scene your Animation Agent wrote down. No agent writes code for Blender, and Blender has no internet here. The same goes for Maya, except that Maya keeps its internet, because Autodesk checks its license there. Golem never signs in to Autodesk for you.')); root.append(box); need().then(draw).catch(e => toast(e.message, { bad: true })); sc.on('studio-shown', draw); return () => sc.end();
}
export function installStudio(addView) { addView('studio', studioView); addSection('blender', 'Blender and Maya', 'film', blenderView); state.features.programAsk = asked; }
