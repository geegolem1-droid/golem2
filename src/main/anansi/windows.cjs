'use strict';
// What only Windows can do for Athena: closing it, starting it, unpacking, and its shortcuts.
const fs = require('node:fs'), path = require('node:path'), { execFile } = require('node:child_process');
const NAME = 'com.anansi.assistant'; // Its name in "Start with Windows".
const run = (file, args, timeout = 60000, env) => new Promise((ok, no) => { execFile(file, args, { windowsHide: true, timeout, ...(env ? { env: { ...process.env, ...env } } : {}) }, (e, out) => e ? no(new Error('Windows could not do this: ' + String(e.message).split('\n')[0].slice(0, 200))) : ok(String(out))); });
const system = (...p) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...p);
const powershell = (script, env, timeout) => run(system('WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], timeout, env);
module.exports = ({ shell, folders }) => {
  const places = () => [folders.programs, folders.desktop].filter(Boolean), NAMES = ['Athena', 'Anansi'], same = (a, b) => path.normalize(String(a || '')).toLowerCase() === path.normalize(String(b || '')).toLowerCase();
  // Where a shortcut leads. '' when it cannot be read.
  const leads = f => { try { return shell.readShortcutLink(f).target || ''; } catch { return ''; } };
  // Takes away the shortcuts to these programs, and no others: an Athena from long before keeps its own.
  const drop = (exes, names) => { for (const dir of places()) for (const n of names) { const f = path.join(dir, n + '.lnk'); if (fs.existsSync(f) && exes.some(e => same(leads(f), e))) fs.rmSync(f, { force: true }); } };
  return {
    // Only the programs that run from this very file. The path goes along as a value, so nothing in it can become a command.
    end: exe => powershell('$p = @(Get-Process -Name Anansi -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:ANANSI_EXE }); if ($p) { $p | Stop-Process -Force -ErrorAction SilentlyContinue; $p | Wait-Process -Timeout 20 -ErrorAction SilentlyContinue }', { ANANSI_EXE: exe }).then(() => {}),
    start: exe => { shell.openPath(exe).catch(() => {}); },
    // Windows 10 and later have tar, which also unpacks zip files.
    unzip: (zip, folder) => run(system('tar.exe'), ['-xf', zip, '-C', folder], 5 * 60000),
    // One shortcut in the Start menu and one on the desktop. When another program has a shortcut of this name, that one stays as "Athena (old)".
    links: (exe, icon, name, others = []) => {
      const ours = [exe, ...others];
      for (const dir of places()) {
        const f = path.join(dir, name + '.lnk'); fs.mkdirSync(dir, { recursive: true }); const to = fs.existsSync(f) ? leads(f) : '';
        if (to && !ours.some(e => same(to, e)) && fs.existsSync(to)) { let aside = path.join(dir, `${name} (old).lnk`); for (let n = 2; fs.existsSync(aside); n++) aside = path.join(dir, `${name} (old ${n}).lnk`); fs.renameSync(f, aside); }
        if (!shell.writeShortcutLink(f, fs.existsSync(f) ? 'replace' : 'create', { target: exe, cwd: path.dirname(exe), icon, iconIndex: 0, description: `${name} desktop assistant` })) throw new Error('Windows did not make the shortcut.');
      }
      drop(ours, NAMES.filter(n => n !== name));
    },
    unlink: exe => { drop([exe], NAMES); execFile(system('reg.exe'), ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', NAME, '/f'], { windowsHide: true }, () => {}); }
  };
};
