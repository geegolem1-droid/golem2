'use strict';
// Puts an app on this PC that looks like an Athena from before Golem could reach it: the same runtime and place, without a door.
const fs = require('node:fs'), path = require('node:path'), at = (...p) => path.join(...p), where = at(process.env.LOCALAPPDATA || '', 'Programs', 'Anansi'), exe = at(where, 'Anansi.exe');
module.exports = (version, runtime) => {
  if (fs.existsSync(where)) throw new Error('There is an Athena on this PC. This test is for a clean one.');
  fs.mkdirSync(at(where, 'resources', 'app'), { recursive: true }); fs.cpSync(at(__dirname, '..', '..', 'node_modules', 'electron', 'dist'), where, { recursive: true, filter: f => !/default_app\.asar$/.test(f) }); fs.renameSync(at(where, 'electron.exe'), exe);
  fs.writeFileSync(at(where, 'runtime-version.txt'), runtime); fs.writeFileSync(at(where, 'resources', 'app', 'package.json'), JSON.stringify({ name: 'Anansi', productName: 'Anansi', version, main: 'main.js' }));
  fs.writeFileSync(at(where, 'resources', 'app', 'main.js'), "const { app, BrowserWindow } = require('electron'); app.whenReady().then(() => { new BrowserWindow({ width: 300, height: 200, title: 'Old Athena' }); });"); return { where, exe };
};
