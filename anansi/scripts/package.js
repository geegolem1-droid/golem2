// Packs Athena for Windows into release/pack: the app itself, about 2 MB, and a list with the SHA-256 of every file in it.
// Golem ships that folder and puts it in place, see src/main/anansi in Golem. The big runtime, Electron, is not in it: it is
// reused from the one on the PC, or downloaded once and checked against the SHA-256 in the list.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const out = path.join(root, 'release', 'pack');
const stage = path.join(out, 'app');
fs.rmSync(path.join(root, 'release'), { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
for (const p of ['dist/main.js', 'src/uia.ps1', 'src/standby.ps1', 'ui', 'assets']) fs.cpSync(path.join(root, p), path.join(stage, p), { recursive: true });
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'node_modules', f), 'utf8'));
const pkg = require('../package.json');
// name and productName decide the folder of its data, so they stay. shows: what its shortcuts are called.
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'Anansi', productName: 'Anansi', shows: 'Athena', version: pkg.version, main: pkg.main }, null, 2));
// The Windows build of koffi, which lets the app call Windows directly. On Windows npm ci has already put it there.
let modules = path.join(root, 'node_modules'), tmp = '';
if (!fs.existsSync(path.join(modules, '@koromix/koffi-win32-x64'))) {
  tmp = path.join(root, 'release', 'npm');
  fs.mkdirSync(tmp);
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"private":true}');
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--os=win32', '--cpu=x64', `koffi@${read('koffi/package.json').version}`], { cwd: tmp, stdio: 'inherit' });
  modules = path.join(tmp, 'node_modules');
}
for (const m of ['koffi', '@koromix/koffi-win32-x64']) fs.cpSync(path.join(modules, m), path.join(stage, 'node_modules', m), { recursive: true, filter: (f) => !/[\\/](vendor|doc|\.bin)$|\.(cc|hh|inc|def|S|asm|lib)$/.test(f) });
if (tmp) fs.rmSync(tmp, { recursive: true });
// Catch a package that cannot load on Windows before it ships: every file that koffi asks for has to be there, and on Windows it is loaded for real.
for (const f of ['koffi/src/koffi/index.cjs', '@koromix/koffi-win32-x64/win32_x64']) if (!fs.existsSync(path.join(stage, 'node_modules', f))) throw new Error(`The package is missing ${f}`);
(function check(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) check(f);
    else if (e.name.endsWith('.cjs')) for (const [, to] of fs.readFileSync(f, 'utf8').matchAll(/require\(["'](\.[^"']+)["']\)/g)) if (!fs.existsSync(path.join(dir, to)) && !fs.existsSync(path.join(dir, `${to}.js`))) throw new Error(`${path.relative(stage, f)} needs ${to}, which is not in the package`);
  }
})(path.join(stage, 'node_modules', 'koffi'));
if (process.platform === 'win32') execFileSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(stage, 'node_modules', 'koffi'))}).load('user32.dll')`], { stdio: 'inherit' });
const version = read('electron/package.json').version, name = `electron-v${version}-win32-x64.zip`;
const sha256 = read('electron/checksums.json')[name];
if (!/^[0-9a-f]{64}$/.test(sha256 || '')) throw new Error('No checksum for this Electron version');
const files = {};
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f); else files[path.relative(stage, f).split(path.sep).join('/')] = createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  }
})(stage);
const list = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
const pack = { version: pkg.version, build: createHash('sha256').update(JSON.stringify(list)).digest('hex').slice(0, 16), runtime: { version, name, sha256 }, files: list };
fs.writeFileSync(path.join(out, 'pack.json'), JSON.stringify(pack, null, 1));
console.log(`Athena ${pack.version}, build ${pack.build}: ${Object.keys(list).length} files`);
