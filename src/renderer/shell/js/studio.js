// The Studio: videos and 3D models of the Animation Agent. The newest one is on the screen at the top, what is being made fills a strip of film
// picture by picture, and everything finished hangs below. This file also shows a film or a model wherever a creation is shown.
import { h, fill, icon, call, run, toast, row, toggle, select, ago, plural, confirmBox } from './lib.js';
import { state, on, nav, scope, emit } from './state.js';
import { addSection } from './settings.js';
export const AGENT = 'animation', CELLS = 12;
let studio = null, asking = null, made = null; const rows = new Map(), strips = new Map();
const take = v => { if (v) { studio = v; emit('studio-shown', v); } return v; };
const need = () => asking ||= Promise.all([call('studio:get').then(take), call('creations:list').then(know)]).catch(e => { asking = null; throw e; });
const know = list => { made = list.filter(c => ['video', 'model'].includes(c.kind)); rows.clear(); for (const c of made) rows.set(c.id, c); return made; };
on('studio', take); on('creations', list => { know(list); emit('studio-made', made); });
const fileOf = (c, n = 0) => c?.files?.[n || c.version] || null, best = c => { const f = c?.files || {}, n = Object.keys(f).map(Number).sort((a, b) => b - a).find(k => f[k].film || f[k].model); return n ? { n, ...f[n] } : null; }, posterOf = c => fileOf(c)?.poster || Object.keys(c?.files || {}).map(Number).sort((a, b) => b - a).map(k => c.files[k].poster).find(Boolean) || '';
const jobOf = (id, n = 0) => studio?.jobs.find(j => j.creation === id && (!n || j.n === n)), secs = s => { s = Math.max(1, Math.round(s)); return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} minutes`; };
const stateText = j => j.state === 'failed' ? j.why : j.state === 'paused' ? `Paused at ${Math.round(j.done / j.all * 100)}%` : j.state === 'waiting' ? j.done ? `Waits its turn, ${Math.round(j.done / j.all * 100)}% is done` : `Waits its turn, then ${j.leftText}` : j.step === 'film' ? 'Putting the film together' : j.step === 'build' && !j.done ? `Building the scene, ${j.leftText} left` : `${j.done} of ${j.all} pictures, ${j.leftText} left`;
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

// ---- where a creation is shown ----
export const isScene = c => ['video', 'model'].includes(c.kind);
const make = (id, version, size) => run(async () => { const model = rows.get(id)?.kind === 'model'; if (model) toast('Building the model.', { sound: '' }); await call('studio:make', { id, version, ...(size ? { size } : {}) }); if (model) toast('The model is made.'); });
const sizes = (id, version, pre) => studio.sizes.map(z => ({ label: `${pre} ${z.name.toLowerCase() === 'full hd' ? 'in full HD' : z.name.toLowerCase()}`, icon: 'film', run: make(id, version, z.id) }));
// The film or the model itself. until(): called when it is taken down.
export function sceneView(c) {
  const sc = scope(), el = h('div.scene'), f = c.file || {}; let job = null, video = null, shown = '';
  const lost = () => fill(el, h('div.scene-note', h('p', 'This film is not on this PC any more. Backups leave films out, because they are large.'), h('button.btn.primary', { onclick: make(c.id, c.version) }, 'Make it again')));
  const draw = () => {
    if (c.kind === 'model') { const now = f.model ? 'model' : 'none'; if (now === shown) return; shown = now; fill(el, f.model ? h('iframe.live', { title: `${c.title}, a 3D model. Drag to turn it, scroll to come closer.`, sandbox: 'allow-scripts', referrerPolicy: 'no-referrer', src: `golem://creation/${c.id}/${c.version}` }) : h('div.scene-note', h('p', studio?.on ? 'This version of the model is not built yet.' : 'Connect Blender in the Studio, then Golem builds this model.'), h('button.btn.primary', { onclick: studio?.on ? make(c.id, c.version) : () => nav.go('studio') }, studio?.on ? 'Build it' : 'Open the Studio'))); return; }
    if (f.film) { if (shown === 'film') return; shown = 'film'; video = h('video', { src: '/_blob/' + f.film, poster: f.poster ? '/_blob/' + f.poster : undefined, controls: true, loop: true, playsInline: true, preload: 'metadata', 'aria-label': c.title, onerror: lost }); video.style.aspectRatio = `${f.w}/${f.h}`; fill(el, h('div.scene-film', video)); return; }
    const j = jobOf(c.id, c.version); if (j) { if (!job || job.id !== j.id) { job = { id: j.id, ...jobRow(j) }; shown = 'job'; fill(el, h('div.scene-film.waits', f.poster && picture(f.poster, `A test picture of ${c.title}`)), h('div.scene-job', job.el)); } job.draw(j); return; } job = null; if (studio?.trying?.includes(c.id)) { if (shown === 'try' + f.poster) return; shown = 'try' + f.poster; fill(el, h('div.scene-film.waits', f.poster && picture(f.poster, `A test picture of ${c.title}`)), h('div.scene-note', h('span.spin'), h('p', f.poster ? 'Your agent looks at the test pictures. Then the film is made.' : 'Blender is building the scene. Test pictures come first, then the film.'))); return; } if (shown === 'none' + studio?.on) return; shown = 'none' + studio?.on;
    fill(el, h('div.scene-film.waits', f.poster && picture(f.poster, `A test picture of ${c.title}`)), h('div.scene-note', h('p', studio?.on ? f.poster ? 'This is a test picture. The film of this version is not made yet.' : 'The film of this version is not made yet.' : 'The scene is written down. Connect Blender in the Studio, then Golem makes the film.'), h('button.btn.primary', { onclick: studio?.on ? make(c.id, c.version) : () => nav.go('studio') }, studio?.on ? 'Make the film' : 'Open the Studio')));
  };
  need().then(draw).catch(e => toast(e.message, { bad: true })); sc.on('studio-shown', draw);
  return { el, end: () => { sc.end(); video?.pause(); }, frame: () => { if (!video?.videoWidth) throw new Error('Play the film first, and pause where you want the picture.'); const k = h('canvas', { width: video.videoWidth, height: video.videoHeight }); k.getContext('2d').drawImage(video, 0, 0); return k.toDataURL('image/png').split(',')[1]; } };
}
// What the menu of a film or a model offers beside the usual.
export function sceneMenu(c, view) {
  const f = c.file || {}, save = what => run(async () => { toast('Blender is writing the file.', { sound: '' }); if (await call('studio:blend', { id: c.id, version: c.version })) toast('Saved. Open it in Blender to change anything by hand.'); });
  return [f.film && { label: 'Save this picture', icon: 'image', run: run(async () => { if (await call('studio:frame', { name: c.title, data: view.frame() })) toast('Saved.'); }) }, studio?.on && { label: 'Save as a Blender file', icon: 'cube', run: save() }, ...(c.kind === 'video' && studio?.on ? sizes(c.id, c.version, f.film ? 'Make it again,' : 'Make it') : [])];
}
// The card in a chat: its picture, and how far it is, as it changes.
export function sceneCard(m, open) {
  const pic = h('span.made-pic', icon(m.kind === 'video' ? 'film' : 'cube', 20)), say = h('span.muted.small'), el = h('button.madecard.film', { onclick: open }, pic, h('span.grow', h('b', m.title), say)); let poster = '';
  const draw = () => { const c = rows.get(m.id), f = fileOf(c, m.version), j = jobOf(m.id, m.version), p = f?.poster || ''; if (p && p !== poster) { poster = p; fill(pic, picture(p), f.film && h('i', icon('play', 14))); } say.textContent = j ? stateText(j) : studio?.trying?.includes(m.id) ? 'Taking test pictures' : f?.film ? `Video, ${secs(f.seconds)}` : f?.model ? '3D model' : !studio?.on ? 'Waits for Blender' : c && c.version !== m.version ? 'An older version' : m.kind === 'video' ? 'Video, not made yet' : '3D model, not built yet'; };
  const offs = [on('studio-shown', () => { if (el.isConnected) draw(); else for (const x of offs) x(); }), on('studio-made', () => { if (el.isConnected) draw(); })]; need().then(draw).catch(() => {}); return el;
}

// ---- the page ----
const IDEAS = [['video', 'A lacrosse player shoots and scores, then celebrates with confetti'], ['video', 'My name in gold letters, with small lights circling around it'], ['game', 'A racing game with a little red car on a winding road']];
const WANT = { video: ['Video', 'What should happen in it?', 'Make a video: '], model: ['3D model', 'What should it be?', 'Make a 3D model: '], game: ['Game', 'What is the game about?', 'Make a 3D game I can play, with models from Blender: '] };
function studioView(root) {
  const sc = scope(), screen = h('div.screen'), under = h('div.screen-under'), jobs = h('section.group.jobs'), hung = h('div'), about = h('section.group'), drawn = new Map(); let kind = 'video', text = '', onScreen = '', shape = '';
  const field = h('textarea', { rows: 1, maxLength: 6000, 'aria-label': 'What to make', oninput: () => { text = field.value; field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight, 180) + 'px'; send.disabled = text.trim().length < 3; }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!send.disabled) go(); } } });
  const send = h('button.btn.primary', { disabled: true, onclick: () => go() }, 'Make it'), seg = h('div.seg', { role: 'group', 'aria-label': 'What to make' }), ideas = h('div.ideas'), pick = k => { kind = k; field.placeholder = WANT[k][1]; fill(seg, Object.entries(WANT).map(([id, [l]]) => h('button', { class: id === k ? 'on' : '', 'aria-pressed': String(id === k), onclick: () => pick(id) }, l))); }; pick(kind);
  const go = run(async () => { if (!state.ai.ready) { nav.go('settings/ai'); toast('Choose an AI provider first.'); return; } send.disabled = true; try { const chat = await call('chats:send', { text: WANT[kind][2] + text.trim(), agent: AGENT }); field.value = text = ''; nav.go('chat/' + chat.id); } finally { send.disabled = text.trim().length < 3; } });
  const composer = h('div.st-ask', field, h('div.row', seg, h('span.grow'), send));

  const setup = () => {
    const busy = studio.state, look = run(async () => { take(await call('studio:connect')); if (studio.on) toast('Blender is connected.'); });
    return h('div.screen-say', h('b', busy === 'testing' ? 'Trying Blender out' : busy ? 'Looking for Blender' : 'Connect Blender'), h('p', busy === 'testing' ? 'Golem makes two pictures to see how fast this PC is. This takes up to a minute or two, once.' : busy ? 'One moment.' : studio.lost ? studio.lost : 'Your Animation Agent makes videos, 3D models and games with it. Blender is free, and it runs on this PC.'),
      busy ? h('span.spin') : h('div.row', studio.looked ? h('button.btn.primary', { onclick: run(() => call('studio:site')) }, 'Get Blender, free') : h('button.btn.primary', { onclick: look }, 'Connect Blender'), studio.looked && h('button.btn', { onclick: look }, 'Look again'), h('button.btn', { onclick: run(async () => { take(await call('studio:pick')); if (studio.on) toast('Blender is connected.'); }) }, 'Show Golem where it is')),
      !busy && studio.looked && h('p.small', 'After installing it, come back and press Look again.'));
  };
  function drawScreen() {
    const top = studio.on && made.find(c => !c.hidden && best(c)?.film), f = top && best(top), first = !f && studio.jobs[0], still = first ? posterOf(rows.get(first.creation)) : '', key = !studio.on ? 'setup' + studio.state + studio.lost + studio.looked : f ? f.film : 'none' + (first?.id || '') + still; if (key === onScreen) return; onScreen = key; screen.className = 'screen' + (f ? ' lit' : '');
    if (!studio.on) { fill(screen, setup()); fill(under); return; }
    if (first) { fill(screen, still && h('img.first', { src: '/_blob/' + still, alt: '' }), h('div.screen-say', h('b', first.title), h('p', 'Your first film is being made. It plays here when it is ready.'))); fill(under); return; }
    if (!f) { fill(screen, h('div.screen-say', h('b', 'Nothing on the screen yet'), h('p', 'Say what you want to see. The first film plays here.'))); fill(under); return; }
    const v = h('video', { src: '/_blob/' + f.film, poster: '/_blob/' + f.poster, controls: true, loop: true, playsInline: true, preload: 'metadata', 'aria-label': top.title, onerror: () => fill(screen, h('div.screen-say', h('b', top.title), h('p', 'This film is not on this PC any more. Open it to make it again.'))) }); v.style.setProperty('--r', f.w / f.h); fill(screen, h('img.spill', { src: '/_blob/' + f.poster, alt: '' }), v);
    fill(under, h('div.grow', h('h2', top.title), h('span.muted.small', `${secs(f.seconds)}, ${f.w} by ${f.h}, made ${ago(f.made)}`)), h('button.btn', { onclick: run(async () => { if (await call('creations:download', { id: top.id, version: f.n })) toast('Saved.'); }) }, icon('download', 15), 'Save'), h('button.btn', { onclick: () => nav.go('creations/' + top.id) }, 'Open'));
  }
  function drawJobs() {
    const now = studio.jobs.map(j => j.id).join(); jobs.hidden = !now; for (const id of [...drawn.keys()]) if (!studio.jobs.some(j => j.id === id)) { drawn.delete(id); strips.delete(id); }
    for (const j of studio.jobs) { if (!drawn.has(j.id)) drawn.set(j.id, jobRow(j)); drawn.get(j.id).draw(j); } if (jobs.dataset.now !== now) { jobs.dataset.now = now; fill(jobs, h('h2', 'Being made'), [...drawn.values()].map(d => d.el)); }
  }
  function drawHung() {
    const key = JSON.stringify([made.map(c => [c.id, c.title, c.version, posterOf(c), !!best(c)]), studio.on]); if (key === shape) return; shape = key; const tile = c => { const f = best(c), p = posterOf(c), wide = f?.w ? f.w / f.h : 16 / 9; return h('button.hung', { style: { flex: `${wide} 1 ${Math.round(wide * 150)}px` }, onclick: () => nav.go('creations/' + c.id) }, h('span.hung-pic', { style: { aspectRatio: String(wide) } }, p ? picture(p) : icon(c.kind === 'video' ? 'film' : 'cube', 26)), h('b', c.title), h('span.muted.small', c.kind === 'video' ? f ? secs(f.seconds) : 'Not made yet' : f ? 'Ready for a game' : 'Not built yet')); };
    const part = (k, name) => { const l = made.filter(c => c.kind === k).slice(0, 40); return l.length > 0 && h('section.group', h('h2', name), h('div.wall', l.map(tile), h('i.wall-end'))); }; fill(hung, part('video', 'Videos'), part('model', '3D models')); fill(ideas, studio.on && !made.length && IDEAS.map(([k, t]) => h('button.idea', { onclick: () => { pick(k); field.value = text = t; field.dispatchEvent(new Event('input')); field.focus(); } }, t)));
  }
  function drawAbout() {
    about.hidden = !studio.on; if (!studio.on || about.dataset.key === JSON.stringify([studio.settings, studio.version, studio.speed])) return; about.dataset.key = JSON.stringify([studio.settings, studio.version, studio.speed]); const set = v => run(async () => take(await call('studio:settings', v)))(), per = studio.speed?.[studio.engine];
    fill(about, h('h2', 'How films are made'), row('Size', 'Automatic makes films in 1280 by 720, and smaller when that would take very long on this PC.', select(studio.settings.size, [['auto', 'Automatic'], ...studio.sizes.map(z => [z.id, `${z.name}, ${z.px} wide`])], v => set({ size: v }), 'Size')), row('Make the film by itself', 'After the test pictures, without asking you first. It runs behind everything else on this PC.', toggle(studio.settings.auto, v => set({ auto: v }), 'Make the film by itself')),
      row(`Blender ${studio.version}`, per ? `Draws with the ${studio.engine === 'eevee' ? 'graphics card' : 'processor'}, ${per < 1 ? 'less than a second' : plural(Math.round(per * 10) / 10, 'second')} for a small picture.` : 'Connected.', h('button.btn', { onclick: run(async () => { take(await call('studio:connect')); toast(studio.on ? 'Blender works.' : studio.lost, { bad: !studio.on }); }) }, 'Check again')));
  }
  const draw = () => { if (!studio || !made) return; drawScreen(); drawJobs(); drawHung(); drawAbout(); };
  root.append(h('div.studio', h('h1.sr', 'Studio'), screen, under, jobs, composer, ideas, hung, about)); emit('top', { title: 'Studio', icon: 'film' });
  sc.on('studio-shown', draw); sc.on('studio-made', draw); need().then(draw).catch(e => toast(e.message, { bad: true })); return () => { for (const v of root.querySelectorAll('video')) v.pause(); sc.end(); };
}
// In Systems, where the connection was in Golem 8.3.
function blenderView(root) {
  const sc = scope(), box = h('div'); const draw = () => fill(box, row(studio.on ? `Blender ${studio.version}` : 'Blender', studio.on ? studio.path || 'Connected' : studio.lost || 'Not connected yet', h('button.btn', { onclick: () => nav.go('studio') }, 'Open the Studio')), h('p.muted.small.pad', 'Golem gives Blender only its own program and the scene your Animation Agent wrote down. No agent writes code for Blender, and Blender has no internet here.')); root.append(box); need().then(draw).catch(e => toast(e.message, { bad: true })); sc.on('studio-shown', draw); return () => sc.end();
}
export function installStudio(addView) { addView('studio', studioView); addSection('blender', 'Blender', 'film', blenderView); }
