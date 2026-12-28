// Which other apps use the microphone now, the way Windows shows it in its privacy settings. While somebody is on a call in
// another app, Athena only listens for its name.
const { execFile } = require('node:child_process');
const HERE = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
const run = (file, args) => new Promise((ok) => { execFile(file, args, { windowsHide: true, timeout: 3000, maxBuffer: 4e6 }, (_e, out) => ok(String(out || ''))); });
// The text of: reg query ... /s /v LastUsedTimeStop. A stop time of zero means that it is still being used.
function inUse(text) {
  const out = [];
  let key = '';
  for (const line of String(text).split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) key = line.trim();
    else if (/^\s+LastUsedTimeStop\s+REG_QWORD\s+0x0\s*$/i.test(line) && key) {
      const last = key.split('\\').pop();
      // Apps from the Store have a name such as Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe, others their whole path with # in it.
      out.push(last.includes('#') ? { exe: last.split('#').pop() } : { store: last.split('_')[0] });
    }
  }
  return out;
}
const NAMES = { chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', discord: 'Discord', zoom: 'Zoom', 'ms-teams': 'Teams', teams: 'Teams', slack: 'Slack', golem: 'Golem', whatsapp: 'WhatsApp' };
const named = (exe) => { const n = exe.replace(/\.exe$/i, ''); return NAMES[n.toLowerCase()] || n; };
// own: the file names that belong to Athena, and the helper that listens for its name.
async function micUsers(own = ['anansi.exe', 'electron.exe', 'powershell.exe']) {
  const found = inUse(await run('reg.exe', ['query', HERE, '/s', '/v', 'LastUsedTimeStop'])).filter((a) => !own.includes(String(a.exe || '').toLowerCase()));
  if (!found.length) return [];
  // An app that crashed can stay on the list, so only those that are running count.
  const running = (await run('tasklist.exe', ['/fo', 'csv', '/nh'])).toLowerCase();
  return [...new Set(found.filter((a) => !a.exe || running.includes(`"${a.exe.toLowerCase()}"`)).map((a) => a.exe ? named(a.exe) : a.store.split('.').pop()))];
}
module.exports = { micUsers, inUse };
