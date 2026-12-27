'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { newId } = require('../core/util.cjs');

const SHAPES = new Set(['cube', 'sphere', 'cylinder', 'cone', 'torus']);
const COLOR = /^#[0-9a-f]{6}$/i;
const clean = value => String(value || '').replace(/[^a-z0-9 _-]/gi, '').trim().slice(0, 48) || 'Object';
const vector = (value, fallback) => {
  const v = Array.isArray(value) ? value : fallback;
  if (v.length !== 3 || v.some(n => !Number.isFinite(n) || Math.abs(n) > 100)) throw new Error('Each position and scale needs three sensible numbers.');
  return v.map(Number);
};
function normalizeSpec(input = {}) {
  const title = clean(input.title || 'Blender project');
  const seconds = Number(input.seconds ?? 4), fps = Number(input.fps ?? 24);
  const width = Number(input.width ?? 1280), height = Number(input.height ?? 720);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 20) throw new Error('Animation length must be 1–20 seconds.');
  if (![24, 30, 60].includes(fps)) throw new Error('Frame rate must be 24, 30 or 60.');
  if (![640, 1280, 1920].includes(width) || ![360, 720, 1080].includes(height)) throw new Error('Choose a supported render size.');
  if (!Array.isArray(input.objects) || input.objects.length < 1 || input.objects.length > 12) throw new Error('A scene needs 1–12 objects.');
  const names = new Set();
  const objects = input.objects.map((item, i) => {
    const name = clean(item.name || `Object ${i + 1}`);
    if (names.has(name.toLowerCase())) throw new Error('Object names must be unique.');
    names.add(name.toLowerCase());
    const shape = String(item.shape || 'cube').toLowerCase();
    if (!SHAPES.has(shape)) throw new Error('Choose a supported primitive shape for each object.');
    const color = COLOR.test(item.color || '') ? item.color : '#8aa6c1';
    const start = vector(item.start, [0, 0, 0]), end = vector(item.end, start);
    const scale = vector(item.scale, [1, 1, 1]);
    if (scale.some(n => n <= 0 || n > 20)) throw new Error('Object scale must be positive and no greater than 20.');
    return { name, shape, color, start, end, scale };
  });
  return { title, seconds, fps, width, height, objects };
}

function executableName(file) {
  const base = String(file || '').split(String.fromCharCode(92)).join('/').split('/').pop().toLowerCase();
  return base === 'blender' || base === 'blender.exe';
}
class Blender {
  constructor({ store, app, ui, audit }, { spawnProcess = spawn, platform = process.platform } = {}) {
    Object.assign(this, { store, app, ui, audit, spawnProcess, platform });
    this.busy = false;
  }
  candidates() {
    const saved = this.store.get('blender', {})?.executable || '';
    const rows = [saved, process.env.BLENDER_PATH].filter(Boolean);
    if (this.platform === 'win32') {
      const roots = ['C:\\Program Files\\Blender Foundation', 'C:\\Program Files (x86)\\Blender Foundation', path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Blender Foundation')];
      for (const root of roots) try {
        for (const dir of fs.readdirSync(root).sort().reverse()) rows.push(path.join(root, dir, 'blender.exe'));
      } catch { /* Blender may be installed elsewhere */ }
    } else rows.push('/usr/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender');
    return [...new Set(rows)];
  }
  async find() {
    for (const file of this.candidates()) {
      if (!executableName(file)) continue;
      try { await fs.promises.access(file, fs.constants.X_OK); return file; } catch { /* try next */ }
    }
    return '';
  }
  async status() {
    const executable = await this.find();
    if (!executable) return { ready: false, executable: '', version: '', note: 'Blender was not found. Install Blender, then choose its executable here.' };
    const version = await this.version(executable).catch(() => '');
    return { ready: true, executable, version, note: version || 'Blender is available.' };
  }
  version(executable) {
    return new Promise((resolve, reject) => {
      const child = this.spawnProcess(executable, ['--version'], { windowsHide: true });
      let output = '', timer = setTimeout(() => { child.kill(); reject(new Error('Blender version check timed out.')); }, 8000);
      child.stdout?.on('data', b => { output += b.toString(); });
      child.stderr?.on('data', b => { output += b.toString(); });
      child.once('error', e => { clearTimeout(timer); reject(e); });
      child.once('close', code => { clearTimeout(timer); if (code === 0) resolve(output.trim().split(/\r?\n/)[0].slice(0, 120)); else reject(new Error('Blender did not start.')); });
    });
  }
  async choose() {
    const picked = await this.ui.pickPaths({ filters: [{ name: 'Blender application', extensions: this.platform === 'win32' ? ['exe'] : ['*'] }] });
    const file = picked?.[0] || '';
    if (!file) return this.status();
    if (!executableName(file)) throw new Error('Choose the Blender application executable (blender.exe on Windows).');
    await fs.promises.access(file, fs.constants.X_OK);
    this.store.set('blender', { executable: file });
    this.audit.add({ actor: 'owner', action: 'Blender connected', target: path.basename(file) });
    return this.status();
  }
  async runProcess(executable, args, { signal, cwd, timeoutMs = 12 * 60 * 1000 } = {}) {
    return new Promise((resolve, reject) => {
      let settled = false, output = '';
      const child = this.spawnProcess(executable, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const finish = (err, result) => { if (settled) return; settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); err ? reject(err) : resolve(result); };
      const abort = () => { child.kill(); finish(new Error('Blender job was stopped.')); };
      const timer = setTimeout(() => { child.kill(); finish(new Error('Blender took too long. The project folder was kept so the logs can be checked.')); }, timeoutMs);
      const collect = b => { output = (output + b.toString()).slice(-24000); };
      child.stdout?.on('data', collect); child.stderr?.on('data', collect);
      child.once('error', e => finish(new Error('Could not start Blender: ' + e.message)));
      child.once('close', code => code === 0 ? finish(null, output) : finish(new Error(`Blender exited with code ${code}. ${output.slice(-1200)}`)));
      if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
    });
  }
  async createAnimation(input, signal) {
    if (this.busy) throw new Error('Blender is already working on another project.');
    const spec = normalizeSpec(input), executable = await this.find();
    if (!executable) throw new Error('Blender is not connected. Open Systems → Blender and choose the Blender executable first.');
    const root = path.join(this.app.getPath('userData'), 'blender-projects');
    const folder = path.join(root, `${Date.now()}-${newId('scene')}`);
    await fs.promises.mkdir(folder, { recursive: true });
    const specPath = path.join(folder, 'scene-spec.json'), scriptPath = path.join(folder, 'render.py');
    const script = path.join(__dirname, 'render.py');
    await fs.promises.copyFile(script, scriptPath);
    await fs.promises.writeFile(specPath, JSON.stringify(spec, null, 2), 'utf8');
    this.busy = true;
    try {
      let log;
      try {
        log = await this.runProcess(executable, ['--background', '--factory-startup', '--python', scriptPath, '--', '--spec', specPath], { signal, cwd: folder });
      } catch (error) {
        await fs.promises.writeFile(path.join(folder, 'blender.log'), error.message, 'utf8');
        throw error;
      }
      await fs.promises.writeFile(path.join(folder, 'blender.log'), log, 'utf8');
      const names = ['scene.blend', 'preview.png', 'animation.mp4', 'scene.glb'];
      const files = [];
      for (const name of names) {
        try { const stat = await fs.promises.stat(path.join(folder, name)); if (stat.isFile() && stat.size > 0) files.push({ name, bytes: stat.size }); } catch { /* optional render/export */ }
      }
      const checks = [
        { name: 'Blender completed without an error', passed: true },
        { name: 'Editable Blender project saved', passed: files.some(x => x.name === 'scene.blend') },
        { name: 'Preview image rendered', passed: files.some(x => x.name === 'preview.png') },
        { name: 'MP4 animation rendered', passed: files.some(x => x.name === 'animation.mp4') },
        { name: 'Game-ready GLB exported', passed: files.some(x => x.name === 'scene.glb') }
      ];
      if (!checks[1].passed || !checks[2].passed) throw new Error('Blender finished, but the project file or preview is missing. Check blender.log in ' + folder);
      const assets = { title: spec.title, objects: spec.objects.map(({ name, shape, color }) => ({ name, shape, color })), files, checks };
      await fs.promises.writeFile(path.join(folder, 'assets.json'), JSON.stringify(assets, null, 2), 'utf8');
      await fs.promises.writeFile(path.join(folder, 'README.txt'), [
        spec.title, '', 'Created by Golem with Blender.', '',
        'Files:', ...files.map(x => `- ${x.name} (${x.bytes} bytes)`), '',
        'Checks:', ...checks.map(x => `- ${x.passed ? 'PASS' : 'NOT CREATED'}: ${x.name}`), '',
        'The .blend file is editable. The .glb file can be imported into a game engine.'
      ].join('\n'), 'utf8');
      this.audit.add({ actor: 'chat', action: 'Blender project created', target: spec.title, detail: files.map(x => x.name).join(', ') });
      return { note: 'Blender project created and checked.', title: spec.title, folder, files, assets: assets.objects, checks, log: path.join(folder, 'blender.log') };
    } finally { this.busy = false; }
  }
}
module.exports = { Blender, normalizeSpec, executableName, SHAPES };
