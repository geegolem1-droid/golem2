'use strict';
// Starts Blender for one job and waits for it. What keeps it contained:
//  - It only ever gets Golem's own program (stage.py) and a file with plain numbers and names. No agent writes code for it.
//  - No window, factory settings, none of the owner's add-ons, no scripts from files, and no internet from Blender's side.
//  - It works in a folder of its own, gets none of Golem's keys and only the few settings Windows programs need.
//  - It runs behind everything else on the PC, has a time limit, and ends when Golem ends.
const { spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const FONTS = path.join(__dirname, '..', '..', 'renderer', 'assets', 'fonts'), PASS = ['SystemRoot', 'SystemDrive', 'windir', 'PATH', 'Path', 'PATHEXT', 'ComSpec', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'ProgramData', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432', 'CommonProgramFiles', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'PROCESSOR_IDENTIFIER', 'OS', 'HOME', 'LANG', 'DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR', 'LIBGL_ALWAYS_SOFTWARE'];
const FLAGS = ['-b', '--factory-startup', '--disable-autoexec', '--offline-mode', '--python-exit-code', '1', '--python'];
// Everything a job needs, in its own folder. The program is written new every time, so an old or changed one is never used.
function lay(folder, plan) {
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 }); const program = path.join(folder, 'stage.py'); fs.writeFileSync(program, fs.readFileSync(path.join(__dirname, 'stage.py'))); if (!plan) return program;
  for (const name of new Set([...(plan.words || []).map(w => w.font), ...plan.things.map(t => t.shape?.font)].filter(Boolean))) fs.writeFileSync(path.join(folder, name + '.woff2'), fs.readFileSync(path.join(FONTS, name + '.woff2')));
  fs.writeFileSync(path.join(folder, 'plan.json'), JSON.stringify(plan)); return program;
}
const around = (folder, env = process.env) => ({ ...Object.fromEntries(PASS.filter(k => env[k] !== undefined).map(k => [k, env[k]])), TEMP: folder, TMP: folder, TMPDIR: folder, BLENDER_USER_RESOURCES: path.join(folder, 'own'), PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1', PYTHONIOENCODING: 'utf-8', GOLEM_LEASH: '1' });
// hear: every line stage.py says, as { t, ... }. quietFor: how long it may say nothing. Resolves with all lines by kind.
function run({ command, what, folder, plan = null, hear = () => {}, signal, quietFor = 300000, limit = 0, offline = true, start = spawn }) {
  return new Promise((ok, no) => {
    if (signal?.aborted) { no(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); return; }
    let program; try { program = lay(folder, plan); } catch (e) { no(new Error('Golem could not write the files for Blender: ' + e.message)); return; }
    const flags = FLAGS.filter(f => offline || f !== '--offline-mode'), child = start(command.file, [...command.args, ...flags, program, '--', what, folder], { cwd: folder, env: around(folder), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }), said = {}; let rest = '', tail = '', why = null, timer, all, over = false;
    const end = e => { why ||= e; try { child.kill('SIGKILL'); } catch { /* gone already */ } }, alive = () => { clearTimeout(timer); timer = setTimeout(() => end(new Error('Blender did not answer for a long time, so Golem ended it.')), quietFor); }; alive(); if (limit) all = setTimeout(() => end(new Error('This took too long, so Golem ended it.')), limit);
    const stop = () => end(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); signal?.addEventListener('abort', stop, { once: true });
    const finish = (e, code) => {
      if (over) return; over = true; clearTimeout(timer); clearTimeout(all); signal?.removeEventListener('abort', stop); if (why) { no(Object.assign(why, { said })); return; } if (e) { no(new Error(e.code === 'ENOENT' ? 'Blender is not where it was. Look for it again on the Studio page.' : 'Blender did not start: ' + e.message)); return; }
      if (said.done) ok(said); else no(Object.assign(new Error(said.failed?.at(-1)?.text ? 'Blender could not do it: ' + said.failed.at(-1).text : `Blender stopped in the middle (${code === null ? 'it was ended' : 'code ' + code}).`), { crashed: !said.failed, notes: tail.slice(-1500), said }));
    };
    child.on('error', e => finish(e)); child.on('close', code => finish(null, code)); child.stdin.on('error', () => {}); try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* then it runs like any program */ }
    child.stdout.setEncoding('utf8'); child.stdout.on('data', d => { alive(); rest += d; const lines = rest.split('\n'); rest = lines.pop().slice(-20000); for (const l of lines) { if (!l.startsWith('GOLEM ')) continue; let m; try { m = JSON.parse(l.slice(6)); } catch { continue; } (said[m.t] ||= []).push(m); try { hear(m); } catch { /* showing it must not stop the work */ } } });
    child.stderr.setEncoding('utf8'); child.stderr.on('data', d => { tail = (tail + d).slice(-6000); });
  });
}
module.exports = { run, lay, around, FLAGS };
