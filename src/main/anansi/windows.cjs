'use strict';
// What only Windows can do for Anansi: closing it, starting it, unpacking, and its shortcuts.
const fs = require('node:fs'), path = require('node:path'), { execFile } = require('node:child_process');
const NAME = 'com.anansi.assistant'; // Its name in "Start with Windows".
const run = (file, args, timeout = 60000, env) => new Promise((ok, no) => { execFile(file, args, { windowsHide: true, timeout, ...(env ? { env: { ...process.env, ...env } } : {}) }, (e, out) => e ? no(new Error('Windows could not do this: ' + String(e.message).split('\n')[0].slice(0, 200))) : ok(String(out))); });
const system = (...p) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...p);
const powershell = (script, env, timeout) => run(system('WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], timeout, env);
module.exports = ({ shell, folders }) => {
  const shortcuts = () => [folders.programs, folders.desktop].filter(Boolean).map(f => path.join(f, 'Anansi.lnk'));
  return {
    // Only the programs that run from this very file. The path goes along as a value, so nothing in it can become a command.
    end: exe => powershell('$p = @(Get-Process -Name Anansi -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:ANANSI_EXE }); if ($p) { $p | Stop-Process -Force -ErrorAction SilentlyContinue; $p | Wait-Process -Timeout 20 -ErrorAction SilentlyContinue }', { ANANSI_EXE: exe }).then(() => {}),
    start: exe => { shell.openPath(exe).catch(() => {}); },
    // Windows 10 and later have tar, which also unpacks zip files.
    unzip: (zip, folder) => run(system('tar.exe'), ['-xf', zip, '-C', folder], 5 * 60000),
    links: (exe, icon) => { for (const f of shortcuts()) { fs.mkdirSync(path.dirname(f), { recursive: true }); shell.writeShortcutLink(f, fs.existsSync(f) ? 'replace' : 'create', { target: exe, cwd: path.dirname(exe), icon, iconIndex: 0, description: 'Anansi desktop assistant' }); } },
    unlink: () => { for (const f of shortcuts()) fs.rmSync(f, { force: true }); execFile(system('reg.exe'), ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', NAME, '/f'], { windowsHide: true }, () => {}); }
  };
};
