'use strict';
// Runs the scripts of a skill, and the few lines an agent writes to follow one. The owner has said yes to exactly this run before it gets here
// (level 4, see core/permissions.cjs). It happens in the sealed room, and what comes out goes to the agent as text from outside.
const path = require('node:path').posix, { newId, nowIso, clip } = require('../core/util.cjs'), { imports } = require('./wheels.cjs'), { CWD, IN, OUT } = require('./room.cjs'), { script, PY, JS } = require('./fit.cjs'), { split } = require('./fill.cjs');
const LIST = 'skill-files', KEEP = 60_000_000, FEW = 12, GIVEN = 50_000_000, SAY = 12000, WRITTEN = '/tmp/code', KINDS = { html: 'page', htm: 'page', svg: 'picture', md: 'document', txt: 'document', js: 'code', mjs: 'code', py: 'code', css: 'code', json: 'code', xml: 'code', yml: 'code', yaml: 'code', sql: 'code', sh: 'code', ts: 'code' }, LANG = { mjs: 'js', yaml: 'yml' };
const tail = (t, n) => t.length > n ? '[the start is left out]\n' + t.slice(-n) : t, extOf = n => (/\.([a-z0-9]{1,8})$/i.exec(n) || [])[1]?.toLowerCase() || '', bytes = f => f.t !== undefined ? Buffer.from(f.t, 'utf8') : Buffer.from(f.b, 'base64');
class Runs {
  // room: runs one job, see room.cjs. It is missing while there is no window system, such as in some tests.
  constructor({ store, files, creations, packs, wheels, audit, room }) { Object.assign(this, { store, files, creations, packs, wheels, audit, room }); this.disks = new Map(); this.secret = new Map(); this.listeners = new Set(); this.isPrivate = () => false; }
  emit() { for (const fn of this.listeners) fn(); }
  // ---- what a conversation has on its disk: files made by one script are there for the next ----
  disk(chatId, s) { const k = `${chatId}|${s.full}`; let d = this.disks.get(k); if (!d) { d = new Map(); while (this.disks.size > 20) this.disks.delete(this.disks.keys().next().value); this.disks.set(k, d); } return d; }
  look(chatId, s, file) { const d = this.disks.get(`${chatId}|${s.full}`), name = String(file); return d?.get(name) || d?.get(path.join(CWD, name)) || d?.get(path.join(OUT, name)) || null; }
  forget(chatId) { for (const k of [...this.disks.keys()]) if (k.startsWith(chatId + '|')) this.disks.delete(k); for (const [id, f] of this.secret) if (f.chatId === chatId) this.secret.delete(id); }
  // Works out what a call means: which text runs, as what, and which packages it takes.
  plan(input, chatId = '') {
    const s = this.packs.find(input.skill); if (!s) throw new Error('There is no skill with that name.'); if (!!input.script === !!input.code) throw new Error('Say either which script to run, or give the code.'); const all = this.packs.see(s.pack), disk = this.disk(chatId, s), read = f => { const own = this.packs.inSkill(s, f); return own ? all[own].t ?? null : disk.get(path.join(CWD, f))?.toString('utf8') ?? null; };
    let file = '', args = input.args || []; if (input.script) {
      let words = split(input.script); if (/^(python3?|node|uv|bun)$/.test(words[0])) words = words.slice(words[1] === 'run' ? 2 : 1); if (words[0] === '-m') words = [words[1]?.replace(/\./g, '/') + '.py', ...words.slice(2)]; file = String(words[0] || '').replace(/^(\.\/|\/skill\/)/, ''); args = [...words.slice(1), ...args];
      if (read(file) === null) throw new Error(`The skill has no script called ${clip(file, 80)}.`); if (!PY.test(file) && !JS.test(file)) throw new Error('Golem runs Python and JavaScript, and this script is neither.');
    }
    const python = file ? PY.test(file) : input.language !== 'javascript', text = file ? '' : input.code, about = file ? script(file, read, this.wheels) : python ? { packages: this.needs(text, read) } : { packages: [] };
    return { s, file, args, python, text, packages: about.packages || [], missing: this.wheels.missing(about.packages || []) };
  }
  needs(code, read) { const own = i => [i.replace(/\./g, '/') + '.py', i.replace(/\./g, '/') + '/__init__.py', 'scripts/' + i + '.py'].find(f => read(f) !== null), out = new Set(); for (const i of imports(code)) { const f = own(i); if (f) script(f, read, this.wheels).packages.forEach(p => out.add(p)); else this.wheels.find([i]).names.forEach(p => out.add(p)); } return [...out]; }
  summary(input) { let p; try { p = this.plan(input); } catch { return `${input.skill}: ${input.script || 'code the agent wrote'}`; } const what = p.file ? `run ${[p.file, ...p.args.map(a => /[\s"]/.test(a) ? JSON.stringify(a) : a)].join(' ')}` : `run ${p.text.split('\n').length === 1 ? 'one line' : p.text.split('\n').length + ' lines'} of ${p.python ? 'Python' : 'JavaScript'} the agent wrote`; return clip(`${p.s.title}: ${what}, in the sealed room.${(input.files || []).length ? ` It gets ${input.files.map(f => this.named(f)).join(', ')}.` : ''}${p.missing.length ? ` First Golem fetches ${p.missing.length === 1 ? 'the Python package' : 'the Python packages'} ${p.missing.join(', ')}.` : ''}`, 480); }
  named(id) { try { return this.given(id).name; } catch { return clip(id, 40); } }
  // A file the agent hands to the script: one the owner gave for a skill, one a skill made, or a creation.
  given(id) { if (/^cr_/.test(id)) { const f = this.creations.file(id); return { name: f.name, data: f.data || Buffer.from(f.text, 'utf8') }; } const x = this.secret.get(id); if (x) return x; const r = this.rows().find(f => f.id === id); if (!r) throw new Error(`There is no file ${clip(id, 40)} for skills.`); return { name: r.name, data: this.files.read(id) }; }

  async run(input, ctx = {}) {
    if (!this.room) throw new Error('The sealed room does not work here.'); const chatId = ctx.ref?.chatId || '', { s, file, args, python, text, packages } = this.plan(input, chatId), all = this.packs.see(s.pack), dir = s.path.slice(0, -'SKILL.md'.length), files = new Map(), disk = this.disk(chatId, s), main = file ? path.join(CWD, file) : WRITTEN + (python ? '.py' : '.mjs');
    if (s.kind === 'skill') files.set(CWD + '/SKILL.md', bytes(all[s.path])); for (const p of s.extra) files.set(path.join(CWD, p.slice(dir.length)), bytes(all[p])); for (const [p, d] of disk) files.set(p, d); if (text) files.set(main, Buffer.from(text, 'utf8'));
    for (const id of input.files || []) { const f = this.given(id); if (this.secret.has(id)) f.chatId ||= chatId; // it goes when this conversation goes
      if (!files.has(path.join(CWD, f.name))) files.set(path.join(CWD, f.name), f.data); files.set(path.join(IN, f.name), f.data); }
    const wheels = packages.length ? await this.wheels.get(packages, { signal: ctx.signal, onStep: ctx.onStep }) : new Map(); ctx.onStep?.('Working in the sealed room');
    const r = await this.room({ kind: python ? 'python' : 'script', main, args, stdin: input.stdin || '', files: [...files].map(([p, data]) => ({ path: p, data })), packages, wheels, lock: python ? this.wheels.lock() : '{}', signal: ctx.signal });
    let room = KEEP - [...disk.values()].reduce((n, d) => n + d.length, 0); for (const f of r.files) { if (f.path === main && text) continue; room -= f.data.length - (disk.get(f.path)?.length || 0); if (room > 0) disk.set(f.path, f.data); }
    const show = f => !f.path.startsWith('/tmp/') && !f.path.split('/').some(x => x.startsWith('.')) && !/\.(pyc|log)$/.test(f.path), good = r.files.filter(show), kept = []; for (const f of good.slice(0, FEW)) kept.push(this.keep(f, { s, chatId, agent: ctx.agent, isPrivate: !!ctx.hidden || this.isPrivate(chatId) })); const rest = r.files.filter(f => !good.slice(0, FEW).includes(f) && f.path !== main).map(f => f.path.replace(CWD + '/', ''));
    if (kept.length) this.emit(); const made = kept.length ? `, and it made ${kept.map(k => k.name).slice(0, 3).join(', ')}${kept.length > 3 ? ` and ${kept.length - 3} more` : ''}` : '';
    return { note: r.code ? 'It stopped with an error' : `It ran${made}`, exit_code: r.code, ...(r.out ? { output: tail(r.out, SAY) } : {}), ...(r.err ? { errors: tail(r.err, 4000) } : {}), ...(kept.length ? { new_files: kept.map(k => ({ id: k.id, name: k.name, ...(k.creation ? { saved_as: 'creation' } : {}) })) } : {}), ...(rest.length ? { working_files: rest.slice(0, 40), about_working_files: 'Read one with use_skill, the name of this skill and the file. The next script finds them where they are.' } : {}), got: kept };
  }
  // What a script made: text the owner can open and change becomes a creation, anything else a file. Made again with the same name, it takes the place of the old one.
  keep(f, { s, chatId, agent, isPrivate }) {
    const name = f.path.split('/').pop(), ext = extOf(name), kind = KINDS[ext];
    if (kind && f.data.length < 380000) try { const text = f.data.toString('utf8'), old = this.creations.list({ hidden: true }).find(c => c.chatId === chatId && chatId && c.title === name && c.kind === kind), c = old ? this.creations.save(old.id, text, { by: agent || 'golem', outside: true }) : this.creations.add({ title: name, kind, language: LANG[ext] || ext, text, by: agent || 'golem', agent: agent === 'golem' ? '' : agent || '', chatId, hidden: isPrivate, outside: true }); return { id: c.id, name, creation: { id: c.id, title: c.title, kind: c.kind, language: c.language, version: c.versions.at(-1).n } }; } catch { /* then it is kept as a file */ }
    if (isPrivate) { const id = newId('f'); this.secret.set(id, { name, data: f.data, chatId }); return { id, name, size: f.data.length }; }
    const old = this.rows().find(x => x.chatId === chatId && chatId && x.name === name && !x.given); if (old) this.drop(old.id, true); const row = this.files.add({ name, data: f.data }); this.store.update(LIST, [], rows => { rows.unshift({ id: row.id, name: row.name, size: row.size, at: nowIso(), chatId, skill: s.title }); }); return { id: row.id, name: row.name, size: row.size };
  }
  // ---- the files ----
  rows() { return this.store.get(LIST, []); }
  give({ name, data, isPrivate = false, chatId = '' }) { if (data.length > GIVEN) throw new Error('A file for a skill can be up to 50 MB.'); if (isPrivate) { const id = newId('f'), n = clip(String(name).replace(/[\\/:*?"<>|\u0000-\u001f\]]/g, '_'), 120); this.secret.set(id, { name: n, data, chatId }); return { id, name: n }; } const row = this.files.add({ name: String(name).replace(/[\]\[]/g, '_'), data }); this.store.update(LIST, [], rows => { rows.unshift({ id: row.id, name: row.name, size: row.size, at: nowIso(), chatId: '', skill: '', given: true }); }); this.emit(); return { id: row.id, name: row.name }; }
  drop(id, quiet = false) { if (this.secret.delete(id)) return; const r = this.rows().find(x => x.id === id); if (!r) throw new Error('That file is gone.'); this.store.update(LIST, [], rows => rows.filter(x => x.id !== id)); try { this.files.remove(id); } catch { /* it was gone already */ } if (!quiet) { this.audit.add({ actor: 'owner', action: 'File of a skill deleted', target: r.name }); this.emit(); } }
}
module.exports = { Runs, LIST };
