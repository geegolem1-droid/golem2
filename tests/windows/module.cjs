'use strict';
// Behaves like blender.exe for Golem: the same options, run by Blender's own module for Python.
const { spawn } = require('node:child_process'), a = process.argv.slice(2); if (a.includes('--version')) { console.log('Blender ' + require('node:child_process').execFileSync('python', ['-c', 'import bpy; print(bpy.app.version_string)'], { encoding: 'utf8' }).trim().split(/\r?\n/).at(-1)); process.exit(0); }
const c = spawn('python', a.slice(a.indexOf('--python') + 1), { stdio: 'inherit' }); c.on('close', n => process.exit(n ?? 9));
