'use strict';
// Puts the list of Athena's files, with their SHA-256, inside Golem's own code. That part is sealed in the installed app, so Golem notices when
// a file of Athena beside it was changed. Run by npm run anansi, after anansi/scripts/package.js.
const fs = require('node:fs'), path = require('node:path'), at = (...p) => path.join(__dirname, '..', ...p);
const pack = JSON.parse(fs.readFileSync(at('anansi', 'release', 'pack', 'pack.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(pack.version) || !/^[0-9a-f]{64}$/.test(pack.runtime?.sha256 || '') || Object.keys(pack.files).length < 20) throw new Error('Athena was not packed.');
fs.writeFileSync(at('src', 'main', 'anansi', 'pack.json'), JSON.stringify(pack));
console.log(`Athena ${pack.version} goes along with Golem`);
