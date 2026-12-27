// Puts the 3D kit into one file. three.js and esbuild are not part of Golem's packages; get them into any folder first:
//   npm i three@0.188.0 esbuild      then      node tools/golem3d/build.mjs <that folder>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const from = path.resolve(process.argv[2] || '.'), here = path.dirname(new URL(import.meta.url).pathname), { build } = createRequire(path.join(from, 'x.js'))('esbuild'), version = JSON.parse(fs.readFileSync(path.join(from, 'node_modules/three/package.json'), 'utf8')).version, out = path.join(here, '../../src/main/blender/golem3d.txt');
const r = await build({ entryPoints: [path.join(here, 'kit.mjs')], bundle: true, minify: true, format: 'iife', target: 'chrome130', legalComments: 'none', nodePaths: [path.join(from, 'node_modules')], write: false, charset: 'ascii' });
const text = r.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--').trim(); fs.writeFileSync(out, `/* Golem's 3D kit, with three.js ${version}, made from tools/golem3d. three.js comes with this licence:\n${fs.readFileSync(path.join(from, 'node_modules/three/LICENSE'), 'utf8').trim()} */\n${text}\n`); console.log(out, version, fs.statSync(out).size);
