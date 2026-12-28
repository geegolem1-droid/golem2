'use strict';
// Where Autodesk Maya is on this PC. Golem never downloads or installs it, never signs in to Autodesk and never touches its licence: all of that
// is the owner's. Windows knows where each Maya was installed, and the usual folder is looked at too. What is used is mayapy, the program beside
// maya.exe that runs Maya without its window. Whether it really is Maya, and which one, it says itself when it is tried.
const fs = require('node:fs'), path = require('node:path'), { execFile } = require('node:child_process'), LEAST = 2022, SITE = 'https://www.autodesk.com/products/maya', SCHOOL = 'https://www.autodesk.com/education/home';
const quiet = (file, args, ms = 8000) => new Promise(ok => { try { execFile(file, args, { timeout: ms, windowsHide: true, maxBuffer: 1e6, encoding: 'utf8' }, (e, out) => ok(e && !out ? '' : String(out || ''))); } catch { ok(''); } });
const there = p => { try { return fs.statSync(p).isFile(); } catch { return false; } }, inside = (dir, match) => { try { return fs.readdirSync(dir).filter(n => match.test(n)).map(n => path.join(dir, n)); } catch { return []; } };
// The owner may point at maya.exe, at mayapy.exe or at anything else in the same folder.
const real = (p, platform = process.platform) => path.join(path.dirname(p), platform === 'win32' ? 'mayapy.exe' : 'mayapy'), yearOf = p => +(/maya\s?(20\d\d)/i.exec(p)?.[1] || 0);
async function places({ platform = process.platform, env = process.env, ask = quiet } = {}) {
  const out = []; if (platform === 'win32') {
    const reg = path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'); for (const m of (await ask(reg, ['query', 'HKLM\\SOFTWARE\\Autodesk\\Maya', '/s', '/f', 'MAYA_INSTALL_LOCATION', '/v'])).matchAll(/MAYA_INSTALL_LOCATION\s+REG_SZ\s+(.+)/g)) out.push(path.join(m[1].trim(), 'bin', 'mayapy.exe'));
    for (const p of new Set([env.ProgramFiles, env.ProgramW6432].filter(Boolean))) for (const d of inside(path.join(p, 'Autodesk'), /^maya\s?20\d\d$/i)) out.push(path.join(d, 'bin', 'mayapy.exe'));
  } else if (platform === 'darwin') for (const d of inside('/Applications/Autodesk', /^maya20\d\d$/i)) out.push(path.join(d, 'Maya.app/Contents/bin/mayapy')); else for (const d of inside('/usr/autodesk', /^maya20\d\d$/i)) out.push(path.join(d, 'bin/mayapy'));
  return [...new Set(out)].filter(there);
}
// The newest Maya that is new enough. old: one was found, and it is too old.
async function find(o = {}) { const all = (await (o.at || places)(o)).sort((a, b) => yearOf(b) - yearOf(a)), good = all.filter(p => !yearOf(p) || yearOf(p) >= LEAST); return good.length ? { file: good[0] } : { file: '', old: all.length ? yearOf(all[0]) : 0 }; }
module.exports = { find, places, real, yearOf, there, LEAST, SITE, SCHOOL };
