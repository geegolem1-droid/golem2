'use strict';
// Autodesk Maya as the second program of the Studio. The scene is the same one Blender gets. Golem works out every shape, light and movement
// itself, Maya builds the set and draws it, and Golem puts the pictures together. Whether Maya is installed, signed in and paid for is between the
// owner and Autodesk: Golem only finds it, tries it, and says what Maya itself says when it does not work.
const fs = require('node:fs'), path = require('node:path'), { zipSync, strToU8 } = require('fflate'), F = require('./find.cjs'), { start } = require('./run.cjs'), { setOf } = require('./worker.cjs'), P = require('./paint.cjs'), { clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs');
const START = { command: '', version: '', gamma: false, way: 'here', speed: 0, looked: false }, PX = 640, GREY = 118, sum = n => String(n).padStart(5, '0'), even = v => Math.max(2, Math.round(v / 2) * 2);
// What Maya is tried with, and the short clip the owner can look at.
const TRY = { look: 'studio', seconds: 2, things: [{ id: 'player', make: 'person', at: [0, 0], do: 'wave' }, { id: 'gold ball', make: 'ball', r: 0.35, at: [1.1, 0.2], material: 'gold', bob: 0.2 }, { id: 'letters', make: 'text', text: 'MAYA', h: 0.5, depth: 0.12, at: [0, 1.2, 2.3], material: 'chrome' }], camera: [{ on: ['player', 'gold ball', 'letters'], move: 'orbit', amount: 24, height: 6 }], words: [{ text: 'Made in Maya', from: 0.3, to: 2, place: 'bottom', size: 'normal' }] };
const README = title => `${title}\r\n\r\n1. In Maya, open File, Set Project, and pick this folder.\r\n2. Open scenes/scene.ma.\r\n\r\nThe camera is called GolemCamera. To draw it the way Golem does, use the Maya Hardware 2.0 renderer.\r\nThe words of the video are not in this file, because Golem lays them over the pictures afterwards.\r\n`;

class Maya {
  // given: another Maya for the tests. cut: puts pictures together, see cutter.cjs.
  constructor({ dir, store, audit, cut, given = null, start: how, env = process.env, platform = process.platform, find = F.find, emit = () => {} }) { Object.assign(this, { dir, store, audit, cut, given, how, env, platform, find, emit }); this.state = ''; this.lost = ''; this.found = ''; this.old = 0; }
  book() { return { ...START, ...this.store.get('maya', {}) }; }
  change(p) { this.store.set('maya', { ...this.book(), ...p }); this.emit(); }
  get on() { return !!this.book().version && !!this.command().file; }
  command() { return this.given || { file: this.book().command, args: [] }; }
  // Whether there is one at all. This only looks at the disk, so it is quick; Maya is not started.
  async look() { if (this.on || this.state) return !!this.found || this.on; if (this.given) this.found = this.given.file; else { const r = await this.find({ env: this.env, platform: this.platform }); this.found = r.file; this.old = r.old || 0; } this.emit(); return !!this.found; }
  run(o) { return start({ command: this.command(), quietFor: 600000, ...(this.how ? { start: this.how } : {}), ...o }); }
  // Starts Maya once and has it draw: a grey card, which shows how this Maya writes its pictures, and a small scene, which shows how quick it is.
  async connect(plan, picked = '') {
    if (this.state) return; this.state = 'looking'; this.lost = ''; this.emit(); const folder = path.join(this.dir, 'maya-try');
    try {
      let file = picked ? F.real(picked, this.platform) : ''; if (this.given) file = this.given.file; else if (picked && !F.there(file)) { this.lost = 'There is no Maya beside that file. Pick maya.exe, in the folder "bin" where Maya is installed.'; return; }
      if (!file) { await this.look(); file = this.found; if (!file) { this.lost = this.old ? `The Maya on this PC is from ${this.old}. Golem needs Maya ${F.LEAST} or newer.` : 'Golem found no Autodesk Maya on this PC.'; this.change({ looked: true, version: '' }); return; } }
      this.state = 'testing'; this.emit(); const size = [PX, even(PX * 9 / 16)], made = await setOf({ plan, size }), said = await this.run({ command: this.given || { file, args: [] }, what: 'try', folder, plan: made, limit: 1500000 }), see = n => P.measure(P.unpng(fs.readFileSync(path.join(folder, n))));
      const off = ['card-0.png', 'card-1.png'].map(n => Math.abs(see(n).light * 255 - GREY)), last = see('still-1.png'), hello = said.hello[0], year = +/20\d\d/.exec(hello.version)?.[0] || 0; if (year && year < F.LEAST) throw new Error(`This is Maya ${year}. Golem needs Maya ${F.LEAST} or newer.`); if (last.black > 0.98) throw new Error('Maya drew only black pictures. Its Hardware 2.0 renderer needs a graphics card with a current driver.');
      this.found = file; this.change({ command: file, version: hello.version, gamma: off[1] < off[0], way: said.speed?.[0]?.way || 'here', speed: said.speed?.[0]?.way === 'render' ? 1.5 : said.speed?.[0]?.seconds || 1, looked: true }); this.audit.add({ actor: 'owner', action: 'Maya connected', target: hello.version });
    } catch (e) { this.lost = clip(redact(e.message), 400); this.change({ looked: true, version: '' }); this.audit.add({ actor: 'golem', action: 'Maya could not be used', outcome: 'failed', detail: redact(`${e.message} ${e.notes || ''}`) }); } finally { this.state = ''; fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); this.emit(); }
  }
  // Seconds for one picture. Most of it is moving the set to the graphics card and writing the file, so a larger one costs less than its size says.
  each(px, still = 0) { return (still || this.book().speed || 1) * (0.5 + 0.5 * (px / PX) ** 2); }
  async set(plan, size, look = []) { const s = await setOf({ plan, size, look }); const { gamma, way } = this.book(); Object.assign(s.set, { gamma, way }); return s; }
  async stills({ plan, at, size, folder, signal, hear }) {
    const s = await this.set(plan, size, at); signal?.throwIfAborted(); s.set.stills = at; const said = await this.run({ what: 'stills', folder, plan: s, signal, hear, limit: 1500000 }), raw = at.map((_, i) => fs.readFileSync(path.join(folder, `still-${i}.png`))), pictures = await this.cut({ w: size[0], h: size[1], fps: plan.fps, words: plan.words, glow: s.glow, pick: at, picture: n => raw[at.indexOf(n)], signal });
    return { pictures, rows: at.map((frame, i) => { const { light, white, black } = P.measure(P.unpng(raw[i])); return { frame, seen: s.seen[i], light, white, black, seconds: this.book().way === 'render' ? this.book().speed : said.still?.[i]?.seconds || 1 }; }) };
  }
  // Draws what is still missing of a film, and puts it together. What was drawn before stays, so nothing is lost when Golem closes in between.
  async frames({ plan, size, folder, signal, hear }) { const s = await this.set(plan, size); signal?.throwIfAborted(); await this.run({ what: 'frames', folder, plan: s, signal, hear, quietFor: 1200000 }); return s.glow; }
  async film({ plan, size, folder, signal, glow = null, poster }) {
    glow ??= require('./set.cjs').LOOKS[plan.look]?.glow || 0; const picture = n => fs.readFileSync(path.join(folder, `f${sum(n)}.png`)), o = { w: size[0], h: size[1], fps: plan.fps, words: plan.words, glow, picture, signal };
    const data = await this.cut({ ...o, film: true, pick: Array.from({ length: plan.frames }, (_, i) => i + 1) }), [still] = await this.cut({ ...o, pick: [poster] }); return { data, poster: still };
  }
  // The scene as a Maya project: the file, and the pictures its materials use where Maya looks for them.
  async scene({ plan, size, folder, title, signal }) {
    const s = await this.set(plan, size); await this.run({ what: 'scene', folder, plan: s, signal, limit: 1500000 }); const here = folder.replace(/\\/g, '/').replace(/\/$/, '') + '/', text = fs.readFileSync(path.join(folder, 'scene.ma'), 'utf8').split(here).join('sourceimages/');
    return Buffer.from(zipSync({ 'scenes/scene.ma': [strToU8(text), { level: 6 }], 'workspace.mel': strToU8('workspace -fr "scene" "scenes";\nworkspace -fr "mayaAscii" "scenes";\nworkspace -fr "sourceImages" "sourceimages";\nworkspace -fr "images" "images";\n'), 'README.txt': strToU8(README(title)), ...Object.fromEntries(Object.entries(s.files).map(([n, d]) => ['sourceimages/' + n, [new Uint8Array(d), { level: 0 }]])) }));
  }
  view() { const b = this.book(); return { on: this.on, state: this.state, lost: this.lost, looked: b.looked, found: !!this.found, version: b.version, path: this.on ? b.command : '', speed: b.speed }; }
}
module.exports = { Maya, TRY };
