'use strict';
// How Golem starts Maya for one job. The rules are the ones for Blender: only Golem's own program (stage.py) and a file with numbers and names, a
// folder of its own, none of Golem's keys, behind everything else on the PC, and it ends when Golem ends. Two things differ. Maya gets settings of
// its own in that folder, so the owner's own settings, scripts and plug-ins stay out of it. And Maya keeps its internet, because Autodesk's licence
// needs it: that part is between Maya and the owner, and Golem neither sees nor changes it.
const fs = require('node:fs'), path = require('node:path'), { execFile } = require('node:child_process'), { run, around } = require('../blender/run.cjs');
function lay(folder, set) {
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 }); const program = path.join(folder, 'stage.py'); fs.writeFileSync(program, fs.readFileSync(path.join(__dirname, 'stage.py'))); fs.mkdirSync(path.join(folder, 'own'), { recursive: true });
  if (set) { for (const [name, data] of Object.entries(set.files)) fs.writeFileSync(path.join(folder, name), data); fs.writeFileSync(path.join(folder, 'set.json'), JSON.stringify(set.set)); } return program;
}
// What Autodesk's licence program looks at beside the usual: who is signed in to Windows, and a school's licence server.
const MORE = ['USERNAME', 'USERDOMAIN', 'COMPUTERNAME', 'ALLUSERSPROFILE', 'PUBLIC', 'HOMEDRIVE', 'HOMEPATH', 'ADSKFLEX_LICENSE_FILE'];
const env = (folder, from = process.env) => { const e = around(folder, from); delete e.BLENDER_USER_RESOURCES; return { ...e, ...Object.fromEntries(MORE.filter(k => from[k] !== undefined).map(k => [k, from[k]])), MAYA_APP_DIR: path.join(folder, 'own'), MAYA_SKIP_USERSETUP_PY: '1', MAYA_SKIP_USERSETUP_CMD: '1', MAYA_DISABLE_CIP: '1', MAYA_DISABLE_CER: '1', PYTHONUNBUFFERED: '1' }; };
const LICENCE = 'Open Maya once yourself, sign in to Autodesk if it asks, close it, and try again.';
// Maya's own words stay in the message, because they are what helps to find the cause.
const failed = f => f.at === 'start' ? `Maya did not start: ${f.text}. ${LICENCE}` : f.at === 'draw' ? `Maya built the scene but could not draw it: ${f.text}` : `Maya could not do it: ${f.text}`;
// Maya can have started its Render program, which has to end with it.
const end = child => { if (process.platform !== 'win32') { child.stdin.destroy(); setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone already */ } }, 1500).unref(); return; } execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true }, e => { if (e) try { child.kill('SIGKILL'); } catch { /* gone already */ } }); };
const MAYA = { name: 'Maya', lay, env, end, args: (what, folder, program) => [program, what, folder], failed: f => failed({ ...f, text: String(f.text).replace(/\.\s*$/, '') }), silent: said => said.hello ? '' : ' It never got past its start. ' + LICENCE };
module.exports = { start: o => run({ ...o, kind: MAYA }), lay, env, MAYA };
