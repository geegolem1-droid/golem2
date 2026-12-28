'use strict';
// The assistant is shown and spoken of as Athena. Its folders, its program file and its door keep the name Anansi, so that nothing the owner
// has is lost (see anansi/src/name.js). This finds a shown "Anansi" that came back, for example from another branch.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ROOT = path.join(__dirname, '..', '..');
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(?:c?js|html|css|ps1|md|txt)$/.test(e.name) ? [path.join(d, e.name)] : []);
const INSIDE = [
  /Anansi\.exe/, /%APPDATA%\\Anansi/, /Programs\\Anansi/, /Documents\\{1,2}Anansi/, /\\{2,3}Anansi\b/, // Where things are.
  /'Anansi(?: copies)?'/, /-Name Anansi\b/, /Namespace Anansi|[\[']Anansi\.(?:Dpi|Title)/, /"Anansi[",]/, // The names inside, and the name of before where it is understood.
  /\b(?:was|is|name|called|write|hey|Anansi:|before:) Anansi\b|Anansi: "|\(\?:Anansi\|Nana\)|'Anansi '/i // Told as the name of before.
];
test('nothing that is shown or said has the old name', () => {
  const left = []; for (const f of [...walk('src'), ...walk('anansi/src'), ...walk('anansi/ui'), 'docs/USER_GUIDE.md', 'anansi/README.md', 'README.md'].filter(f => fs.existsSync(path.join(ROOT, f)))) fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/(?<![A-Za-z])Anansi(?![A-Z][a-z])/g)) { const near = line.slice(Math.max(0, m.index - 16), m.index + 22); if (!INSIDE.some(rx => rx.test(near))) left.push(`${f}:${i + 1} ${near}`); }
  }); assert.deepEqual(left, []);
});
test('what keeps the owner\'s things has not moved', () => {
  const main = fs.readFileSync(path.join(ROOT, 'anansi/src/main.js'), 'utf8'), pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'anansi/package.json'), 'utf8')), pack = fs.readFileSync(path.join(ROOT, 'anansi/scripts/package.js'), 'utf8');
  assert.equal(pkg.productName, 'Anansi', 'the folder with the keys and settings'); assert.match(pack, /name: 'Anansi', productName: 'Anansi', shows: 'Athena'/); assert.match(main, /setAppUserModelId\("com\.anansi\.assistant"\)/, 'one entry in Start with Windows');
});
