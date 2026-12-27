'use strict';
// What Windows itself says about the microphone: its general answer for Golem and its switches under Privacy and security, Microphone.
// Only reads. Used to say why the microphone did not open, so nothing here is guessed: what cannot be read stays empty.
const { execFile } = require('node:child_process'), path = require('node:path');
const BASE = 'Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone', entry = exe => `${BASE}\\NonPackaged\\${exe.replaceAll('\\', '#')}`;
const read = key => new Promise(ok => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), ['query', key, '/v', 'Value'], { windowsHide: true, timeout: 4000 }, (e, out) => { const m = e ? null : /\sValue\s+REG_SZ\s+(\w+)/i.exec(out); ok(m ? m[1].toLowerCase() : ''); }));
async function micFacts({ exe = process.execPath, control = '', status = () => '', look = read, windows = process.platform === 'win32' } = {}) {
  if (!windows) return {}; let general = ''; try { general = status() || ''; } catch { /* an old Windows */ }
  const [pc, apps, desktop, golem, helper] = await Promise.all([`HKLM\\${BASE}`, `HKCU\\${BASE}`, `HKCU\\${BASE}\\NonPackaged`, `HKCU\\${entry(exe)}`, control ? `HKCU\\${entry(control)}` : ''].map(k => k ? look(k) : ''));
  return { windows: general, pc, apps, desktop, golem, control: helper };
}
module.exports = { micFacts, BASE };
