'use strict';
// Which files of a zip or a folder Golem takes along. A skill can bring hundreds of pictures and fonts: what it cannot do without comes first,
// then its texts and scripts, then the small rest, up to a limit. What stays out is counted and told. Sizes are looked at before anything is unpacked.
const fs = require('node:fs'), path = require('node:path');
const CORE = 12_000_000, MOST = 20_000_000, FILES = 3000, ONE = 8_000_000, WALK = 40_000;
const TEXT = /\.(md|markdown|txt|json|ya?ml|csv|tsv|html?|css|svg|xml|toml|jsx?|cjs|mjs|tsx?|py|sh|bash|ps1|bat|rb|sql|ini|cfg|tex|xsd|template|j2)$|(^|\/)(LICENSE|NOTICE|README)$/i;
const SKIP = /(^|\/)(__MACOSX|\.git|node_modules|__pycache__|\.venv|venv)\/|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$|\.pyc$/i, SECRET = /(^|\/)(\.env(\.[\w-]+)?|id_(rsa|ed25519|ecdsa)|credentials\.json|\.npmrc|\.netrc|[^/]+\.(pem|p12|pfx|key))$/i, MUST = /(^|\/)SKILL\.md$|(^|\/)\.claude-plugin\/|(^|\/)\.(mcp|lsp)\.json$/i;
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' KB' : Math.round(n / 1e6) + ' MB', tooLarge = () => Object.assign(new Error('That plugin is too large for Golem.'), { mine: true });
// list: [{ name, size }]. Gives back the names to take, and one sentence on what stayed out.
function choose(list) {
  const good = list.filter(f => !SKIP.test(f.name)), keys = good.filter(f => SECRET.test(f.name)), rank = f => MUST.test(f.name) ? 0 : !TEXT.test(f.name) || f.size > 400_000 ? 3 : /(^|\/)(assets?|library|fixtures|tests?|dist|vendor)\//i.test(f.name) ? 2 : 1, rest = good.filter(f => !SECRET.test(f.name)).map(f => ({ ...f, r: rank(f) })).sort((a, b) => a.r - b.r || (a.r > 1 ? a.size - b.size : 0)), take = new Set(); let size = 0, n = 0, bytes = 0;
  for (const f of rest) { if (f.r === 0 && (size + f.size > CORE || take.size >= FILES)) throw tooLarge(); if (f.size > ONE || size + f.size > MOST || take.size >= FILES) { n++; bytes += f.size; continue; } size += f.size; take.add(f.name); }
  return { take, missed: [n && `${n === 1 ? '1 file' : n + ' files'} (${mb(bytes)}): Golem keeps up to ${MOST / 1e6} MB for each plugin`, keys.length && `Files that can hold keys or passwords: ${[...new Set(keys.map(f => f.name.split('/').pop()))].slice(0, 5).join(', ')}`].filter(Boolean) };
}
// A folder the owner picked. Links inside it are not followed, so nothing outside the folder comes along.
async function readFolder(dir) {
  const list = [], walk = async (d, pre) => { for (const e of await fs.promises.readdir(d, { withFileTypes: true })) { if (list.length > WALK) throw new Error('That folder holds too many files. Pick the folder of one skill.'); const name = pre + e.name; if (e.isDirectory()) { if (!SKIP.test(name + '/')) await walk(path.join(d, e.name), name + '/'); } else if (e.isFile()) list.push({ name, size: (await fs.promises.stat(path.join(d, e.name))).size }); } }; await walk(dir, '');
  const { take, missed } = choose(list), files = {}; for (const f of list) if (take.has(f.name)) files[f.name] = await fs.promises.readFile(path.join(dir, ...f.name.split('/'))); return { files, missed };
}
module.exports = { choose, readFolder, TEXT, MOST, tooLarge };
