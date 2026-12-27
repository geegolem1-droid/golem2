'use strict';
// Where Blender is on this PC. Golem never downloads or installs it: that is the owner's step, on Blender's own site. The usual places are
// looked at, the program that opens .blend files, and whatever the owner points at. A program counts only when it says itself that it is Blender.
const fs = require('node:fs'), path = require('node:path'), { execFile } = require('node:child_process');
const LEAST = [4, 2], SITE = 'https://www.blender.org/download/';
const quiet = (file, args, ms = 25000, env = process.env) => new Promise(ok => { try { execFile(file, args, { timeout: ms, windowsHide: true, maxBuffer: 1e6, encoding: 'utf8', env }, (e, out) => ok(e && !out ? '' : String(out || ''))); } catch { ok(''); } });
const newer = (a, b) => (b[0] - a[0]) || (b[1] - a[1]) || ((b[2] || 0) - (a[2] || 0)), enough = (v, least = LEAST) => newer(least, v) >= 0;
const inside = (dir, match) => { try { return fs.readdirSync(dir).filter(n => match.test(n)).map(n => path.join(dir, n)); } catch { return []; } };
// blender-launcher.exe only starts blender.exe next to it, and gives nothing back.
const real = p => /blender-launcher\.exe$/i.test(p) ? path.join(path.dirname(p), 'blender.exe') : p;
const there = p => { try { fs.lstatSync(p); return true; } catch { return false; } }; // a Store program is a kind of link that existsSync does not follow
async function places({ platform = process.platform, env = process.env, picked = '' } = {}) {
  const out = [picked && real(picked)];
  if (platform === 'win32') {
    const programs = [...new Set([env.ProgramFiles, env.ProgramW6432, env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean))];
    for (const p of programs) { for (const d of inside(path.join(p, 'Blender Foundation'), /^blender/i)) out.push(path.join(d, 'blender.exe')); out.push(path.join(p, 'Steam', 'steamapps', 'common', 'Blender', 'blender.exe')); }
    for (const d of 'CDEFG') out.push(`${d}:\\SteamLibrary\\steamapps\\common\\Blender\\blender.exe`);
    if (env.LOCALAPPDATA) out.push(...inside(path.join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps'), /^blender(-[\d.]+)?\.exe$/i)); // the one from the Microsoft Store
    const reg = path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'); for (const key of ['HKCU\\Software\\Classes\\blendfile\\shell\\open\\command', 'HKLM\\Software\\Classes\\blendfile\\shell\\open\\command']) { const m = /"([^"\r\n]+\.exe)"/i.exec(await quiet(reg, ['query', key, '/ve'], 5000)); if (m) out.push(real(m[1])); }
  } else if (platform === 'darwin') out.push('/Applications/Blender.app/Contents/MacOS/Blender'); else out.push('/usr/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender');
  return [...new Set(out.filter(p => p && there(p)))];
}
// "Blender 4.5.3 LTS" on the first line it says.
async function ask(command, env) { const text = await quiet(command.file, [...command.args, '-b', '--version'], 40000, env), m = /^\s*Blender (\d+)\.(\d+)(?:\.(\d+))?/m.exec(text); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; }
// The newest Blender that is new enough. old: one was found, and it is too old.
async function find({ picked = '', least = LEAST, env = process.env, platform, ask: how = ask, at = places } = {}) {
  let best = null, old = ''; for (const file of await at({ platform, env, picked })) { const v = await how({ file, args: [] }, env); if (!v) continue; if (!enough(v, least)) { old ||= v.slice(0, 2).join('.'); continue; } if (file === real(picked)) return { command: { file, args: [] }, version: v }; if (!best || newer(v, best.version) < 0) best = { command: { file, args: [] }, version: v }; }
  return best || { command: null, version: null, old };
}
module.exports = { find, places, ask, enough, real, LEAST, SITE };
