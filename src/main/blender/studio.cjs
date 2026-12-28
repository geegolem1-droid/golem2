'use strict';
// The workshop behind the animation agent: which Blender is there and how fast, one job at a time, films made picture by picture in the
// background so that nothing is lost when Golem closes, and the finished files kept encrypted with their creation.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { newId, nowIso, clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs'), { find, real, enough, ask, LEAST } = require('./find.cjs'), { run } = require('./run.cjs'), S = require('./scene.cjs'), { Maya, TRY } = require('../maya/maya.cjs'), { NAMES, named, which } = require('../maya/which.cjs');
const SIZES = { small: { name: 'Small', px: 960, cycles: 14, eevee: 24 }, normal: { name: 'Normal', px: 1280, cycles: 22, eevee: 40 }, full: { name: 'Full HD', px: 1920, cycles: 40, eevee: 64 } }, STILL = { px: 640, cycles: 12, eevee: 16 }, KEPT = 3,
  // A photo is one picture that is looked at closely, so it is always drawn the slow, exact way. fine: how often every point is looked at; a larger picture needs it less.
  // WEIGHT: how much longer it takes than a test picture of the same size, measured with fine at 96.
  PHOTO = { normal: { name: 'Normal', px: 1920, fine: 96 }, large: { name: 'Large', px: 2560, fine: 80 }, huge: { name: '4K', px: 3840, fine: 64 } }, WEIGHT = 5.8, LEFT = 40 * 60, FILES = ['film', 'model', 'photo', 'poster'], LONG = 25 * 60, ROUNDS = 2, START = { command: '', version: null, speed: null, looked: false, settings: { size: 'auto', auto: true, photo: 'normal' }, jobs: [], program: '', last: '' };
// What the speed of this PC is measured with: a person, metal, glass and a soft shadow, like most scenes have.
const PROBE = { look: 'studio', seconds: 1, things: [{ id: 'p', make: 'person', at: [0, 0], do: 'wave' }, { id: 'm', make: 'ball', r: 0.4, at: [1, 0.4], material: 'gold' }, { id: 'g', make: 'ball', r: 0.3, at: [-0.9, -0.3], material: 'glass' }] };
const planOf = c => S.plan(c.text, { model: c.kind === 'model', photo: c.kind === 'photo' });
const stopped = (text = 'Stopped.') => Object.assign(new Error(text), { name: 'AbortError' }), even = v => Math.max(2, Math.round(v / 2) * 2), sizeOf = ([a, b], px) => a >= b ? [px, even(px * b / a)] : [even(px * a / b), px];
const long = s => s < 50 ? 'less than a minute' : s < 90 ? 'about a minute' : s < 3300 ? `about ${Math.round(s / 60)} minutes` : s < 5400 ? 'about an hour' : `about ${Math.round(s / 3600)} hours`;

class Studio {
  constructor({ dir, store, audit, files, creations, paused = () => false, awake = () => () => {}, start, env = process.env, platform = process.platform, least = LEAST, given = null, maya = null, free = os.freemem }) {
    Object.assign(this, { dir: path.join(dir, 'blender'), store, audit, files, creations, paused, awake, start, env, platform, least, given, free }); this.listeners = new Set(); this.done = new Set(); this.live = new Map(); this.secret = new Map(); this.hidden = []; this.lane = Promise.resolve(); this.wanted = 0; this.film_ = null; this.state = ''; this.closing = false; this.seen = new Map(); this.trying = new Set(); this.asking = [];
    this.maya = maya && new Maya({ dir: this.dir, store, audit, start, env, platform, emit: () => this.emit(), ...maya });
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 }); this.wake();
  }
  emit() { for (const fn of this.listeners) fn(); }
  // ---- what is kept ----
  // Golem 8.3 kept the way to Blender under another name.
  book() { const b = { ...START, ...this.store.get('blender', {}) }; if (!b.command && b.executable) b.was = b.executable; return b; }
  change(fn) { this.store.update('blender', structuredClone(START), b => { for (const k of Object.keys(START)) b[k] ??= structuredClone(START[k]); fn(b); }); this.emit(); }
  jobs() { return [...this.hidden, ...this.book().jobs]; }
  job(id) { const j = this.jobs().find(x => x.id === id); if (!j) throw new Error('That is not in the list any more.'); return j; }
  patch(id, p) { const h = this.hidden.find(x => x.id === id); if (h) { Object.assign(h, p); this.emit(); return; } this.change(b => { const j = b.jobs.find(x => x.id === id); if (j) Object.assign(j, p); }); }
  drop(id) { this.live.delete(id); this.hidden = this.hidden.filter(x => x.id !== id); this.change(b => { b.jobs = b.jobs.filter(x => x.id !== id); }); try { fs.rmSync(path.join(this.dir, id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* swept at the next start */ } }
  // After a start: what was being made carries on, and folders nobody needs any more go.
  wake() { const jobs = this.book().jobs; if (jobs.some(j => j.state === 'working')) this.change(b => { for (const j of b.jobs) if (j.state === 'working') j.state = 'waiting'; }); const keep = new Set(jobs.map(j => j.id)); for (const n of fs.readdirSync(this.dir)) if (!keep.has(n)) try { fs.rmSync(path.join(this.dir, n), { recursive: true, force: true }); } catch { /* next time */ } }
  get on() { return !!(this.given || this.book().command); }
  command() { if (this.given) return this.given; const { command } = this.book(); if (!command) throw Object.assign(new Error('Blender is not connected yet. The owner does that on the Studio page.'), { code: 'no-blender' }); return { file: command, args: [] }; }
  settings(p) { const { program, ...rest } = p; this.change(b => { b.settings = { ...START.settings, ...b.settings, ...rest }; if (program !== undefined) b.program = program; }); }

  // ---- two programs ----
  // A video is made in Blender or in Maya; models are always made in Blender. A creation keeps the program that was picked for it.
  can(program) { return program === 'maya' ? !!this.maya?.on : this.on; }
  get any() { return this.on || !!this.maya?.on; }
  programOf(c) { return c.kind === 'video' && c.program === 'maya' && this.maya ? 'maya' : 'blender'; }
  assign(id, program) { const c = this.creations.get(id); if (c.kind !== 'video' || this.programOf(c) === program && c.program) return; c.program = program; this.creations.put(c); }
  // When the owner names the other program while a video is changed, it moves there.
  follow(id, text) { const p = named(text); if (p && this.can(p)) this.assign(id, p); return this.programOf(this.creations.get(id)); }
  // Which program a new video gets. It asks the owner when both can be used and nothing was said; nobody there to ask means the one from the last time.
  async pick({ title, said = '', ask = true, chatId = '', hidden = false, signal, onChoice = () => {} }) {
    const b = this.book(), have = ['blender', 'maya'].filter(p => this.can(p) || p === 'maya' && this.maya?.found), w = which({ said, always: b.program, last: b.last, have, ask }); if (w.program) return w;
    const q = { id: newId('w'), title, chatId, hidden, options: have.map(id => ({ id, name: NAMES[id], ready: this.can(id) })) };
    const got = await new Promise((ok, no) => { const over = () => { clearTimeout(t); signal?.removeEventListener('abort', stop); this.asking = this.asking.filter(x => x !== q); this.emit(); }, stop = () => { over(); no(stopped()); }, t = setTimeout(() => { over(); ok(null); }, this.patience ?? 900000); t.unref?.(); q.answer = v => { over(); ok(v); }; if (signal?.aborted) { stop(); return; } signal?.addEventListener('abort', stop, { once: true }); this.asking.push(q); this.emit(); onChoice({ id: q.id, title, options: q.options }); });
    if (!got) return { program: have.includes(b.last) ? b.last : 'blender', why: 'late' }; this.change(x => { x.last = got.program; if (got.always) x.program = got.program; }); return { program: got.program, why: got.always ? 'always' : 'picked' };
  }
  answer(id, program, always = false) { const q = this.asking.find(x => x.id === id); if (!q) throw new Error('That question is answered already.'); if (!q.options.some(o => o.id === program)) throw new Error('That program is not one of the choices.'); q.answer({ program, always }); }
  // Looks for Maya, or takes the one the owner pointed at, and has it draw once.
  async tryMaya(picked = '') { if (!this.maya) throw new Error('Maya cannot be used here.'); await this.quick(() => this.maya.connect(this.ready(S.plan(TRY), { px: STILL.px, engine: 'maya', samples: 0 }), picked)); this.next(); return this.maya.on; }
  // The short clip the owner can look at, made the way every film is made. It is kept as one video that is made again each time.
  clip_() { const text = JSON.stringify(TRY); let id = this.book().clip; try { this.creations.save(id, text); } catch { id = this.creations.add({ title: 'Maya test clip', kind: 'video', text, by: 'owner' }).id; this.change(b => { b.clip = id; }); } this.assign(id, 'maya'); return this.film(id, { size: 'small', by: 'owner' }); }

  // ---- connecting ----
  // Looks for Blender, or takes the one the owner pointed at, and measures once how fast it is here.
  async connect(picked = '') {
    if (this.state) return this.working; let over; this.working = new Promise(r => { over = r; }); this.state = 'looking'; this.lost = ''; this.emit();
    try {
      let command, version; if (this.given) { command = this.given; version = await ask(command, this.env); if (version && !enough(version, this.least)) { this.lost = `Blender ${version.slice(0, 2).join('.')} is too old. Golem needs ${this.least.join('.')} or newer.`; version = null; } }
      else if (picked) { command = { file: real(picked), args: [] }; version = await ask(command, this.env); if (!version) this.lost = 'That file is not Blender. Pick blender.exe, in the folder where Blender is.'; else if (!enough(version, this.least)) { this.lost = `That is Blender ${version.slice(0, 2).join('.')}. Golem needs ${this.least.join('.')} or newer.`; version = null; } }
      else { const f = await find({ least: this.least, env: this.env, platform: this.platform, picked: this.book().command || this.book().was }); ({ command, version } = f); if (!version) this.lost = f.old ? `The Blender on this PC is version ${f.old}. Golem needs ${this.least.join('.')} or newer.` : 'Golem found no Blender on this PC.'; }
      if (!version) { this.change(b => { b.command = ''; b.version = null; b.looked = true; }); return this.view(); }
      this.state = 'testing'; this.emit(); const speed = await this.quick(() => this.measure(command)); this.change(b => { b.command = command.file; b.version = version.join('.'); b.speed = speed; b.looked = true; delete b.executable; }); this.audit.add({ actor: 'owner', action: 'Blender connected', target: version.join('.') });
    } catch (e) { this.lost = clip(redact(e.message), 300); this.audit.add({ actor: 'golem', action: 'Blender could not be used', outcome: 'failed', detail: redact(`${e.message} ${e.notes || ''}`) }); } finally { this.state = ''; over(this.view()); this.emit(); this.next(); }
    return this.view();
  }
  // The first time somebody needs it, Golem looks by itself.
  async first() { if (!this.on && (this.state || !this.book().looked)) await this.connect(); return this.on; }
  async measure(command) {
    const folder = path.join(this.dir, 'speed'), base = this.ready(S.plan(PROBE), { px: STILL.px, engine: 'cycles', samples: STILL.cycles }); let said;
    // A PC without a graphics card can end Blender at the second way of drawing. The first result still counts.
    try { said = await run({ command, what: 'speed', folder, plan: { ...base, speed: { cycles: STILL.cycles, eevee: STILL.eevee } }, start: this.start, quietFor: 240000, limit: 600000 }); } catch (e) { said = e.said; if (!said?.speed) throw e; } finally { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 }); }
    return Object.fromEntries(said.speed.map(x => [x.engine, x.seconds]));
  }
  // The quick way of drawing uses the graphics card. It is taken when it works here and really is quicker.
  engine() { const s = this.book().speed || {}; return s.eevee && (!s.cycles || s.eevee < s.cycles * 0.75) ? 'eevee' : 'cycles'; }
  ready(plan, { px, engine, samples, stills }) { return { ...plan, size: sizeOf(plan.ratio, px), engine, samples, threads: Math.max(1, os.cpus().length - 1), fast: false, motion: true, ...(stills ? { stills } : {}) }; }
  // Seconds for one picture of a film in this size. still: how long a test picture of the same scene took.
  each(size, engine, still = 0) { if (engine === 'maya') return this.maya.each(SIZES[size].px, still); const base = still || this.book().speed?.[engine] || 4, z = SIZES[size]; return base * (z.px / STILL.px) ** 1.7 * (engine === 'cycles' ? (0.35 + 0.65 * z.cycles / STILL.cycles) : (0.6 + 0.4 * z.eevee / STILL.eevee)); }
  // Which size a film gets: what was asked for, else normal, and small when normal would take very long on this PC.
  sizeFor(frames, want = '', still = 0, engine = this.engine()) { const s = want || this.book().settings.size; if (SIZES[s]) return s; return this.each('normal', engine, still) * frames > LONG ? 'small' : 'normal'; }

  // ---- one at a time ----
  // Something the owner or an agent waits for. A film that is being made steps aside and carries on afterwards.
  async quick(fn, signal) {
    const before = this.lane; let free; this.lane = new Promise(r => { free = r; }); this.wanted++; if (this.film_?.frames) this.film_.ctl.abort(stopped('aside'));
    try { await before; signal?.throwIfAborted(); return await fn(); } finally { this.wanted--; free(); if (!this.wanted) setImmediate(() => this.next()); }
  }
  async once(what, plan, { signal, hear, limit = 900000, folder = path.join(this.dir, newId('q')) } = {}, take = () => null) {
    return this.quick(async () => { try { const said = await run({ command: this.command(), what, folder, plan, hear, signal, limit, start: this.start }); return { said, taken: take(folder, said) }; } finally { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } }, signal);
  }
  // Runs with the way of drawing that suits this PC. When Blender itself falls over with the graphics card, the other way is taken from then on.
  async drawn(fn) { const engine = this.engine(); try { return await fn(engine); } catch (e) { if (engine !== 'eevee' || e.name === 'AbortError' || !e.crashed) throw e; this.change(b => { b.speed = { ...b.speed, eevee: 0, cycles: b.speed?.cycles || 4 }; }); this.audit.add({ actor: 'golem', action: 'Blender does not get along with the graphics card', outcome: 'done', detail: 'Golem draws with the processor from now on.' }); return fn('cycles'); } }

  // ---- scenes ----
  // A scene as it is kept: read, checked, and set out one thing to a line. What is wrong with it comes back as a list.
  fit(kind, text) { const scene = S.parse(text); S.plan(scene, { model: kind === 'model', photo: kind === 'photo' }); const out = S.tidy(scene); if (out.length > S.MOST.text) throw new Error('The scene is too long. Use copies instead of writing many things out.'); return out; }

  // ---- trying a scene out ----
  // A few test pictures with what can be seen in each. A model is shown from the front and from behind.
  async stills(creation, { signal, hear } = {}) {
    if (this.programOf(creation) === 'maya') return this.mayaStills(creation, { signal, hear });
    const photo = creation.kind === 'photo', film = creation.kind === 'video', scene = S.parse(creation.text), plan = film || photo ? planOf(creation) : S.plan({ ...scene, seconds: Math.max(1, scene.seconds || 0), camera: [{ move: 'orbit', amount: 180, height: 2 }], words: [], effects: [] }), N = plan.frames, at = photo ? [N] : film ? [...new Set([1, Math.round(N * 0.35), Math.round(N * 0.7), N])] : [1, N];
    const { said, taken } = await this.drawn(engine => this.once('stills', this.ready(plan, { px: STILL.px, engine, samples: STILL[engine], stills: at }), { signal, hear }, folder => at.map((_, i) => fs.readFileSync(path.join(folder, `still-${i}.png`))))), rows = said.stills.at(-1).rows, times = rows.map(r => r.seconds).sort((a, b) => a - b), still = times[Math.floor((times.length - 1) / 2)];
    const say = this.telling(rows, plan); this.saw(creation, still);
    return { pictures: taken, ...say, frames: N, still, times: rows.map(r => (r.frame - 1) / plan.fps) };
  }
  async mayaStills(creation, { signal, hear }) {
    const plan = S.plan(creation.text), N = plan.frames, at = [...new Set([1, Math.round(N * 0.35), Math.round(N * 0.7), N])], folder = path.join(this.dir, newId('q')); let r;
    try { r = await this.quick(() => this.maya.stills({ plan, at, size: sizeOf(plan.ratio, STILL.px), folder, signal, hear }), signal); } finally { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
    const times = r.rows.map(x => x.seconds).sort((a, b) => a - b), still = times[Math.floor((times.length - 1) / 2)]; this.saw(creation, still); return { pictures: r.pictures, ...this.telling(r.rows, plan), frames: N, still, times: r.rows.map(x => (x.frame - 1) / plan.fps) };
  }
  saw(c, still) { this.seen.set(c.id, { n: c.version, still, program: this.programOf(c) }); while (this.seen.size > 50) this.seen.delete(this.seen.keys().next().value); }
  // Lets the agent see its own scene before the owner does, and put right what is wrong. One request for the look, and one more only when
  // something is still plainly wrong after the change.
  async look({ id, wish, talk, reply, steps, push, signal, ask, use, taint, tool }) {
    const c = this.creations.at(id), program = this.follow(id, wish), P = NAMES[program], title = c.title, model = c.kind === 'model', photo = c.kind === 'photo', One = photo ? 'The test picture' : 'The test pictures', one = One.toLowerCase(); if (!this.can(program)) return ''; const row = { id: newId('s'), action: 'test_creation', title: `Test picture${photo ? '' : 's'} of "${clip(title, 60)}"`, status: 'running', detail: program === 'maya' ? 'Maya is starting. It takes longer than Blender' : 'Blender is building the scene' }; steps.push(row); push(); let fixed = 0, r = null, seen = 0; this.trying.add(id); this.emit();
    const base = () => [...talk, ...(talk.at(-1).role === 'user' ? [] : reply.text && talk.at(-1).role === 'tool' ? [{ role: 'assistant', content: reply.text }] : [])], say = t => { row.detail = t; push(); }; let out = '';
    try {
      for (let round = 0; ; round++) {
        const at = this.creations.at(id); if (at.outside) taint();
        if (at.version !== seen) { if (model && !at.file?.model) await this.model(id, { signal }); let n = 0; r = await this.stills(at, { signal, hear: m => { if (m.t === 'built') say(photo ? 'Taking a test picture' : 'Taking test pictures'); if (m.t === 'still') say(`${++n === 1 ? '1 test picture' : n + ' test pictures'} taken`); } }); seen = at.version; if (!at.file?.film && !at.file?.photo) this.attach(id, at.version, { poster: this.keep(at, 'poster.png', r.pictures[model ? 0 : Math.min(2, r.pictures.length - 1)], 'image/png'), draft: true }); }
        const end = bad => { row.status = bad ? 'failed' : 'done'; row.detail = bad ? `Something is still not right: ${clip(r.wrong[0], 160)}` : fixed ? `Looked at ${one} and improved the scene` : photo ? `${One} looks right` : `${One} look right`; out = `Golem took ${photo ? 'a test picture' : 'test pictures'} of "${title}"${fixed ? ' and the scene was improved after ' + (photo ? 'it' : 'them') : ''}.${bad ? ' Still wrong: ' + r.wrong.join(' ') : ''}`; };
        if (round >= ROUNDS || (round && !r.wrong.length)) { end(r.wrong.length); break; } say(round ? 'Something is still not right. Changing it' : `Looking at ${one}`);
        const start = `<app_notes>\nGolem built "${title}" (${id}, version ${at.version}) in ${P} and took ${photo ? 'a test picture of the photo' : 'test pictures'}${photo ? '' : model ? ', from the front and from behind' : `, at ${r.times.map(t => t.toFixed(1)).join(', ')} seconds`}. ${photo ? 'It is small and a little rough, the photo itself will be large and sharp.' : `They are small and a little rough, the ${model ? 'model' : 'film'} itself is not.`}\nWhat can be seen in ${photo ? 'it' : 'them'}:\n${r.facts}\n${r.wrong.length ? 'Plainly wrong:\n' + r.wrong.map(w => '- ' + w).join('\n') + '\n' : ''}`, finish = `The scene now:\n${at.text}\n\nCompare ${photo ? 'it' : 'them'} with what the owner asked for: ${wish}\nLook at ${photo ? 'it like a picky photographer: is there one clear subject, does the light have a direction, is there something in front and something behind,' : 'them like a picky director:'} is the main thing clear and large enough, does anything float, sink in or overlap, is something hidden or cut off, does the light fit, does anything look empty? Fix it with change_creation, once, with everything that has to change and nothing else. If it is good, change nothing and answer only: OK\n</app_notes>`;
        const send = async pics => ask([...base(), { role: 'user', content: start + finish, images: pics }], { signal, tools: [tool], from: 'Testing creations' }); let a; try { a = await send(r.pictures.map(p => 'data:image/png;base64,' + p.toString('base64'))); } catch (e) { if (signal.aborted || e.code === 'limit') throw e; a = await send([]); } // not every model can see
        const call = a.toolCalls.find(x => x.name === 'change_creation'); if (!call) { end(r.wrong.length); break; } say('Changing the scene');
        talk.push({ role: 'assistant', content: a.text, toolCalls: [call], raw: a.toolCalls.length === 1 ? a.raw : null, by: a.toolCalls.length === 1 ? a.by : 'mixed' }); await use({ ...call, args: { ...call.args, id } }); if (this.creations.at(id).version !== seen) fixed++; else if (steps.at(-1).status !== 'done') { end(r.wrong.length); break; }
      }
    } catch (e) { if (signal.aborted) { this.trying.delete(id); this.emit(); throw e; } row.status = 'failed'; row.detail = r ? 'Could not finish looking at it: ' + clip(e.message, 160) : clip(e.message, 200); out = r ? `Golem could not finish looking at "${title}".` : `${P} could not build "${title}": ${clip(e.message, 200)}`; if (!r) row.broken = true; }
    try { row.tests = { id, version: this.creations.at(id).version }; } catch { /* deleted meanwhile */ } this.trying.delete(id); this.emit(); push(); return out;
  }
  // What stage.py saw, in words, and what is plainly wrong with it.
  telling(rows, plan) {
    const wrong = [], lines = rows.map(r => {
      const t = `${((r.frame - 1) / plan.fps).toFixed(1)} s`, parts = r.seen.map(s => s.out ? `${s.id} is ${s.out}` : `${s.id} covers ${Math.max(0, s.x[0])} to ${Math.min(100, s.x[1])}% across and ${Math.max(0, s.y[0])} to ${Math.min(100, s.y[1])}% up${s.x[0] < -3 || s.x[1] > 103 || s.y[0] < -3 || s.y[1] > 103 ? ', cut off at the edge' : ''}${s.hidden ? `, hidden behind ${s.hidden}` : ''}`);
      if (r.black > 0.93 && plan.look !== 'space') wrong.push(`At ${t} the picture is almost black.`); if (r.white > 0.6) wrong.push(`At ${t} the picture is almost white.`); if (r.seen.length && r.seen.every(s => s.out)) wrong.push(`At ${t} nothing of the scene is in the picture.`); return `- At ${t}: ${parts.join('; ') || 'nothing that counts is in it'}`;
    });
    const never = [...new Set(rows.flatMap(r => r.seen.map(s => s.id)))].filter(id => rows.every(r => { const s = r.seen.find(x => x.id === id); return !s || s.out; })); if (never.length && never.length < 4) wrong.push(`Never in the picture at these moments: ${never.join(', ')}.`); return { facts: lines.join('\n'), wrong };
  }

  // ---- files of a creation ----
  keep(creation, name, data, type) { if (creation.hidden) { const id = newId('f'); this.secret.set(id, { data, type, name, of: creation.id }); return id; } return this.files.add({ name, type, data, apart: true }).id; }
  blob(id) { return this.secret.get(id) || null; }
  bytes(id) { const s = this.secret.get(id); if (s) return s.data; try { return this.files.read(id); } catch { throw new Error('That file is not on this PC. Make it again.'); } }
  has(id) { if (this.secret.has(id)) return true; try { this.files.info(id); return fs.existsSync(this.files.at(id)); } catch { return false; } }
  forget(ids) { for (const id of ids) { if (!id || this.secret.delete(id)) continue; try { this.files.remove(id); } catch { /* gone already */ } } }
  // Puts what was made with its version, and lets go of what older versions had.
  attach(id, n, patch) {
    const c = this.creations.get(id), old = c.files?.[n] || {}, files = { ...c.files, [n]: { ...old, ...patch } }; this.forget(FILES.filter(k => patch[k] && old[k] && old[k] !== patch[k]).map(k => old[k]));
    const made = Object.keys(files).map(Number).sort((a, b) => b - a); for (const x of made.filter(k => !c.versions.some(v => v.n === k) || made.indexOf(k) >= (c.kind === 'photo' ? KEPT * 4 : KEPT))) { this.forget(FILES.map(k => files[x][k])); delete files[x]; } c.files = files; this.creations.put(c);
  }
  // A creation was deleted, or its private chat was.
  gone(c) { this.forget(Object.values(c.files || {}).flatMap(f => FILES.map(k => f[k]))); for (const j of this.jobs()) if (j.creation === c.id) this.cancel(j.id); for (const [k, f] of this.secret) if (f.of === c.id) this.secret.delete(k); }

  // ---- models ----
  // Made at once, because a game may be waiting for it.
  async model(id, { signal } = {}) {
    const c = this.creations.at(id), plan = S.plan(c.text, { model: true }); const { said, taken } = await this.once('model', this.ready(plan, { px: 320, engine: 'cycles', samples: 1 }), { signal }, folder => fs.readFileSync(path.join(folder, 'model.glb')));
    const m = said.model.at(-1); this.attach(id, c.version, { ...(c.file?.poster ? {} : { draft: true }), model: this.keep(c, 'model.glb', taken, 'model/gltf-binary'), bytes: taken.length, faces: m.faces, size: m.size, names: m.names, moving: plan.frames > 1, seconds: plan.seconds, made: nowIso() }); return { ...m, moving: plan.frames > 1 };
  }

  // ---- photos ----
  // One large picture. It goes into the same list as the films, and in front of them, because it only takes minutes. n: an older version.
  photo(id, { size = '', by = 'golem', n = 0, chatId = '' } = {}) {
    const c = this.creations.at(id, n); if (c.kind !== 'photo') throw new Error('Only a photo is made this way.'); planOf(c); const seen = this.seen.get(id), want = PHOTO[size] ? size : PHOTO[this.book().settings.photo] ? this.book().settings.photo : 'normal';
    if (this.film_?.frames) this.film_.ctl.abort(stopped('aside')); return this.queue({ id: newId('ph'), kind: 'photo', creation: id, n: c.version, title: c.title, size: want, program: 'blender', engine: 'cycles', state: 'waiting', all: 100, each: this.wait(want, seen?.n === c.version ? seen.still : 0) / 100, chatId: chatId || c.chatId || '', project: c.project || '', agent: c.agent || '', by, made: nowIso(), why: '' }, c);
  }
  // About how many seconds a photo takes. still: how long its test picture took, when that was drawn the same way.
  wait(size, still = 0) { const base = (this.engine() === 'cycles' && still) || this.book().speed?.cycles || 4; return base * WEIGHT * (PHOTO[size].px / STILL.px) ** 1.9 * PHOTO[size].fine / 96 * (PHOTO[size].px > 2048 ? 1.35 : 1); } // above 2048 it is drawn in parts, which takes longer
  // A very large photo needs a few GB while it is drawn, about what was measured here plus some air. With less than that free, the next smaller size is made.
  fits(size, [a, b]) { const px = PHOTO[size].px, points = px * px * Math.min(a, b) / Math.max(a, b); if (size === 'normal' || this.free() > 6e8 + points * 260) return size; return this.fits({ huge: 'large', large: 'normal' }[size], [a, b]); }
  async draw(j, film) {
    const asked = j.size, fit = this.fits(asked, planOf(this.creations.at(j.creation, j.n)).ratio); if (fit !== asked) { Object.assign(j, { size: fit, less: j.less || PHOTO[asked].name, each: this.wait(fit) / 100 }); this.patch(j.id, { size: j.size, less: j.less, each: j.each }); }
    const c = this.creations.at(j.creation, j.n), folder = path.join(this.dir, j.id), plan = { ...this.ready(planOf(c), { px: PHOTO[j.size].px, engine: 'cycles', samples: PHOTO[j.size].fine }), motion: false, photo: LEFT }, seen = { step: 'build', done: 0, all: 100, each: j.each, t: Date.now() }; let from = 0; this.live.set(j.id, seen); this.emit(); fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    const hear = m => { if (m.t === 'built') { seen.step = 'draw'; from = Date.now(); } if (m.t === 'sample' && m.all) { seen.done = Math.min(99, Math.round(m.n / m.all * 100)); if (seen.done > 9) seen.each = (Date.now() - from) / 1000 / seen.done; } if (m.t === 'drawn') { seen.done = 99; seen.step = 'finish'; } this.emit(); };
    await run({ command: this.command(), what: 'photo', folder, plan, signal: film.ctl.signal, hear, quietFor: LEFT * 1000 + 600000, limit: LEFT * 1000 + 900000, start: this.start }); if (film.gone) throw stopped();
    const data = fs.readFileSync(path.join(folder, 'photo.png')), row = { draft: false, photo: this.keep(c, 'photo.png', data, 'image/png'), poster: this.keep(c, 'poster.png', fs.readFileSync(path.join(folder, 'small.png')), 'image/png'), w: plan.size[0], h: plan.size[1], bytes: data.length, quality: j.size, program: 'blender', made: nowIso() }; this.attach(j.creation, j.n, row); return row;
  }
  // The same scene in another shape. That is a new version, and nobody has to be asked for it.
  reshape(id, shape) { const c = this.creations.at(id); if (c.kind !== 'photo') throw new Error('Only a photo can get another shape this way.'); this.creations.save(id, JSON.stringify({ ...S.parse(c.text), shape }), { by: 'owner' }); return this.photo(id, { by: 'owner', size: c.file?.quality || '' }); }

  // ---- films ----
  // Puts a film in the list. The same creation is only in it once, with its newest version.
  film(id, { size = '', by = 'golem', n = 0, chatId = '' } = {}) {
    const c = this.creations.at(id, n); if (c.kind === 'photo') return this.photo(id, { size, by, n, chatId }); if (c.kind !== 'video') throw new Error('Only a video is made this way.'); const plan = S.plan(c.text), seen = this.seen.get(id), program = this.programOf(c), still = seen?.n === c.version && seen.program === program ? seen.still : 0; const engine = program === 'maya' ? 'maya' : this.engine(), pick = this.sizeFor(plan.frames, size, still, engine), job = { id: newId('fi'), creation: id, n: c.version, title: c.title, size: pick, program, engine, state: 'waiting', all: plan.frames, each: Math.round(this.each(pick, engine, still) * 1000) / 1000, chatId: chatId || c.chatId || '', project: c.project || '', agent: c.agent || '', by, made: nowIso(), why: '' };
    return this.queue(job, c);
  }
  queue(job, c) { for (const j of this.jobs()) if (j.creation === job.creation) this.drop_(j.id); if (c.hidden) { this.hidden.push(job); this.emit(); } else this.change(b => { b.jobs.push(job); }); setImmediate(() => this.next()); return this.shown(job); }
  drop_(id) { if (this.film_?.id === id) { this.film_.gone = true; this.film_.ctl.abort(stopped('cancelled')); } else this.drop(id); }
  cancel(id) { const j = this.job(id); this.drop_(id); this.audit.add({ actor: 'owner', action: j.kind === 'photo' ? 'Photo cancelled' : 'Film cancelled', target: j.title }); this.tell(j); }
  pause(id) { this.job(id); if (this.film_?.id === id) { this.film_.ctl.abort(stopped('paused')); this.film_.hold = true; } this.patch(id, { state: 'paused', why: '' }); this.tell(this.job(id)); }
  resume(id) { const j = this.job(id); if (j.state !== 'working') this.patch(id, { state: 'waiting', why: '' }); this.next(); }
  tell(j) { for (const fn of this.done) try { fn(j); } catch { /* the next one still hears it */ } }
  halt(why = '') { this.film_?.ctl.abort(stopped(why || 'aside')); }
  next() {
    if (this.closing || this.film_ || this.wanted || !this.any || this.state || this.maya?.state || this.paused()) return; const due = this.jobs().filter(x => x.state === 'waiting' && this.can(x.program || 'blender')), j = due.find(x => x.kind === 'photo') || due[0]; if (!j) return; const ctl = new AbortController(), film = this.film_ = { id: j.id, ctl, frames: false }; let free; const before = this.lane; this.lane = new Promise(r => { free = r; });
    (async () => {
      await before; const rest = this.awake(); this.patch(j.id, { state: 'working', why: '' });
      try { const file = await (j.kind === 'photo' ? this.draw(j, film) : this.make(j, film)); this.live.delete(j.id); this.drop(j.id); this.tell({ ...j, state: 'done', file }); }
      catch (e) {
        if (film.gone) { this.drop(j.id); return; } if (e.name === 'AbortError') { if (!film.hold) this.patch(j.id, { state: 'waiting' }); return; }
        if (e.crashed && j.engine === 'eevee' && !j.again) { fs.rmSync(path.join(this.dir, j.id), { recursive: true, force: true }); this.change(b => { b.speed = { ...b.speed, eevee: 0, cycles: b.speed?.cycles || 4 }; }); this.patch(j.id, { state: 'waiting', engine: 'cycles', again: true, each: this.each(j.size, 'cycles') }); return; }
        // A very large photo can need more memory than is free. Then it is made one size smaller instead of not at all.
        const less = j.kind === 'photo' && (e.crashed || /memory|alloc/i.test(e.message)) && { huge: 'large', large: 'normal' }[j.size]; if (less) { this.patch(j.id, { state: 'waiting', size: less, less: PHOTO[j.size].name, each: this.wait(less) / 100 }); return; }
        const why = clip(redact(e.message), 300); this.patch(j.id, { state: 'failed', why }); this.audit.add({ actor: 'golem', action: j.kind === 'photo' ? 'A photo could not be made' : 'A film could not be made', target: j.title, outcome: 'failed', detail: redact(`${e.message} ${e.notes || ''}`) }); this.tell({ ...j, state: 'failed', why });
      } finally { rest(); this.film_ = null; free(); this.emit(); setImmediate(() => this.next()); }
    })().catch(() => {});
  }
  async make(j, film) {
    const c = this.creations.at(j.creation, j.n), plan = this.ready(S.plan(c.text), { px: SIZES[j.size].px, engine: j.engine, samples: SIZES[j.size][j.engine] }), folder = path.join(this.dir, j.id), signal = film.ctl.signal, N = plan.frames, maya = j.program === 'maya', size = plan.size, count = () => { try { return fs.readdirSync(folder).filter(f => /^f\d{5}\.png$/.test(f)).length; } catch { return 0; } };
    this.room(plan, N - count()); const seen = { step: 'build', done: count(), all: N, each: j.each, t: Date.now() }, took = []; this.live.set(j.id, seen); this.emit(); film.frames = true; const hear = m => { if (m.t === 'begin') { seen.step = 'pictures'; seen.done = m.all - m.todo; } if (m.t === 'frame') { seen.done++; took.push(m.seconds); if (took.length > 12) took.shift(); if (took.length > 1) seen.each = took.reduce((a, b) => a + b, 0) / took.length; } this.emit(); };
    if (seen.done < N) await (maya ? this.maya.frames({ plan, size, folder, signal, hear }) : run({ command: this.command(), what: 'frames', folder, plan, signal, quietFor: 1200000, start: this.start, hear }));
    film.frames = false; seen.step = 'film'; this.emit(); const at = Math.max(1, Math.round(N * 0.4)); let data, poster;
    if (maya) ({ data, poster } = await this.maya.film({ plan, size, folder, signal, poster: at })); else { await run({ command: this.command(), what: 'film', folder, plan, signal, limit: 1800000, quietFor: 1800000, start: this.start }); data = fs.readFileSync(path.join(folder, 'film.mp4')); poster = fs.readFileSync(path.join(folder, `f${String(at).padStart(5, '0')}.png`)); }
    if (film.gone) throw stopped(); if (data.length > 195 * 1024 * 1024) throw new Error('The film is larger than Golem can keep. Make it shorter or smaller.');
    const row = { draft: false, film: this.keep(c, 'film.mp4', data, 'video/mp4'), poster: this.keep(c, 'poster.png', poster, 'image/png'), w: plan.size[0], h: plan.size[1], seconds: plan.seconds, bytes: data.length, quality: j.size, program: j.program || 'blender', made: nowIso() }; this.attach(j.creation, j.n, row); return row;
  }
  // Twelve pictures along a film, as far as they are made.
  strip(id, cells = 12) { const j = this.job(id); return Array.from({ length: cells }, (_, i) => { const f = path.join(this.dir, id, `f${String(Math.max(1, Math.round((i + 0.5) / cells * j.all))).padStart(5, '0')}.png`); return fs.existsSync(f) ? f : ''; }); }
  // The pictures of a film take room until it is put together.
  room(plan, left) { let free; try { const f = fs.statfsSync(this.dir); free = f.bavail * f.bsize; } catch { return; } const need = left * plan.size[0] * plan.size[1] * 1.6 + 3e8; if (free < need) throw new Error(`There is not enough room on the disk: this film needs about ${(need / 1e9).toFixed(1)} GB while it is made. Free some space, then press Try again.`); }
  async blend(id, n = 0) { const c = this.creations.at(id, n), plan = planOf(c); return this.drawn(async engine => (await this.once('blend', this.ready(plan, { px: 1920, engine, samples: SIZES.full[engine] }), {}, folder => fs.readFileSync(path.join(folder, 'scene.blend')))).taken); }

  // The scene as a Maya project in one .zip.
  async mayaFile(id, n = 0) { const c = this.creations.at(id, n), plan = S.plan(c.text), folder = path.join(this.dir, newId('q')); return this.quick(async () => { try { return await this.maya.scene({ plan, size: sizeOf(plan.ratio, SIZES.full.px), folder, title: c.title }); } finally { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } }); }

  // ---- for the page and for projects ----
  shown(j) { const l = this.live.get(j.id), left = l ? Math.max(0, (l.all - l.done) * l.each) + (l.step === 'build' ? j.program === 'maya' ? 60 : 15 : 0) + l.all * 0.02 : j.all * j.each, done = l?.done || 0; return { ...j, done, step: j.state === 'working' ? l?.step || 'build' : '', left: Math.round(left), leftText: long(left) }; }
  view() { const b = this.book(); return { on: this.on, any: this.any, maya: this.maya?.view() || null, program: b.program || '', asking: this.asking.map(({ answer, ...q }) => q), state: this.state, lost: this.lost || '', looked: !!b.looked, version: b.version || (this.given && this.on ? 'test' : ''), path: b.command, engine: this.engine(), speed: b.speed, settings: { ...START.settings, ...b.settings }, jobs: this.jobs().map(j => this.shown(j)), trying: [...this.trying], sizes: Object.entries(SIZES).map(([id, z]) => ({ id, name: z.name, px: z.px })), photos: Object.entries(PHOTO).map(([id, z]) => ({ id, name: z.name, px: z.px, wait: long(this.wait(id)) })) }; }
  // Waits until nothing of a project is being made any more. A film that is paused or has a problem is not waited for.
  async settle(project, signal) { while (this.any && this.jobs().some(j => j.project === project && ['waiting', 'working'].includes(j.state))) await new Promise((ok, no) => { const over = () => { clearTimeout(t); this.listeners.delete(look); signal?.removeEventListener('abort', stop); }, look = () => { over(); ok(); }, stop = () => { over(); no(stopped()); }, t = setTimeout(look, 5000); if (signal?.aborted) { stop(); return; } signal?.addEventListener('abort', stop, { once: true }); this.listeners.add(look); }); }
  close() { this.closing = true; this.film_?.ctl.abort(stopped('closing')); }
}
module.exports = { Studio, SIZES, PHOTO, long, PROBE };
