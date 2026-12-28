'use strict';
// Crew is the owner's own team of agents, a separate app that now calls itself Poseidon. It sends its requests itself, so only it can count them.
// When the owner presses the button, Golem puts a small counting file into Crew's own program folder and one line into its main.js that starts it.
// Nothing else in there is changed. The old main.js stays beside it, and the same button takes both out again.
const fs = require('node:fs'), path = require('node:path');
const NAME = 'golem-count.js', KEPT = 'main.before-golem.js', MARK = 'Golem put this file here', MAX = 1e6;
const LINE = "try { require('./golem-count').start(); } catch { /* Golem's Usage page has no count then. Nothing else changes. */ }";
// The place in main.js: right after the settings are loaded, and before anything that asks an AI.
const PLACE = /^const \{ Store \} = require\('\.\/store'\);[ \t]*(\r?\n)/m;
const read = f => { const s = fs.lstatSync(f); if (!s.isFile() || s.size > MAX) throw new Error('not a plain file'); return fs.readFileSync(f, 'utf8'); };
const put = (f, text) => { const tmp = f + '.golem-tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, f); };
const said = e => ['EACCES', 'EPERM', 'EBUSY', 'EROFS'].includes(e.code) ? new Error('Windows did not let Golem change that folder. Close Crew and try again.') : e;

class Crew {
  // guesses: folders where Crew is usually unzipped. count: the file that goes into it.
  constructor({ store, audit, guesses = [], count = () => fs.readFileSync(path.join(__dirname, 'crew-count.js'), 'utf8') }) { Object.assign(this, { store, audit, guesses, count }); }
  is(dir) { try { return ['ai.js', 'store.js', 'engine.js'].every(f => fs.lstatSync(path.join(dir, 'src', f)).isFile()) && /\b(Poseidon|Crew)\b/.test(read(path.join(dir, 'src', 'main.js'))); } catch { return false; } }
  // A zip often unpacks into a folder inside a folder of the same name, so one step down counts too.
  inside(dir) { if (!dir) return ''; if (this.is(dir)) return dir; try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).slice(0, 200).map(d => path.join(dir, d.name)).find(d => this.is(d)) || ''; } catch { return ''; } }
  place() { const kept = this.store.get('crew-app', {}).folder; if (kept && this.is(kept)) return kept; for (const g of this.guesses) { const d = this.inside(g); if (d) return d; } return ''; }
  look() { const folder = this.place(); if (!folder) return { folder: '', set: false }; try { return { folder, set: read(path.join(folder, 'src', 'main.js')).includes(LINE) && fs.existsSync(path.join(folder, 'src', NAME)) }; } catch { return { folder, set: false }; } }
  add(chosen = '') {
    const dir = chosen ? this.inside(chosen) : this.place(); if (!dir) throw new Error(chosen ? 'Crew is not in that folder. Choose the one that has "Start Poseidon" in it.' : 'Golem did not find Crew. Choose its folder.');
    const main = path.join(dir, 'src', 'main.js'), file = path.join(dir, 'src', NAME);
    try {
      const was = read(main); if (fs.existsSync(file) && !read(file).includes(MARK)) throw new Error('Crew already has another file with that name, so Golem changed nothing.');
      if (!was.includes(LINE)) { if ((was.match(new RegExp(PLACE.source, 'gm')) || []).length !== 1) throw new Error('This version of Crew starts in another way than the one Golem knows, so Golem changed nothing.'); put(file, this.count()); put(path.join(dir, KEPT), was); put(main, was.replace(PLACE, (all, end) => all + LINE + end)); } else put(file, this.count());
    } catch (e) { throw said(e); }
    this.store.set('crew-app', { folder: dir }); this.audit.add({ actor: 'owner', action: 'Count added to Crew', target: 'Crew' }); return this.look();
  }
  remove() {
    const dir = this.place(); if (!dir) return this.look(); const main = path.join(dir, 'src', 'main.js'), file = path.join(dir, 'src', NAME);
    try { const was = read(main), next = was.replace(LINE + '\r\n', '').replace(LINE + '\n', ''); if (next !== was) put(main, next); if (fs.existsSync(file) && read(file).includes(MARK)) fs.rmSync(file); const old = path.join(dir, KEPT); if (fs.existsSync(old) && read(old) === next) fs.rmSync(old); } catch (e) { throw said(e); }
    this.audit.add({ actor: 'owner', action: 'Count taken out of Crew', target: 'Crew' }); return this.look();
  }
}
// Where a download usually ends up.
const guesses = ({ downloads = '', desktop = '', documents = '', home = '' }) => [downloads, desktop, documents, home].filter(Boolean).flatMap(d => ['Poseidon', 'Crew'].map(n => path.join(d, n)));
module.exports = { Crew, guesses, LINE, NAME, KEPT };
