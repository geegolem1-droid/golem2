// Files, without clicking: list, rename, move, copy, make a folder, and put in the Recycle Bin. Only in the person's own folders,
// never over a file that is there, and everything but the Recycle Bin can be taken back.
const fs = require('node:fs'), path = require('node:path');
const KNOWN = ['desktop', 'downloads', 'documents', 'pictures', 'music', 'videos'];
const NEVER_TO = new Set('exe com bat cmd ps1 psm1 vbs vbe js jse mjs wsf wsh msi msp scr lnk pif reg hta cpl dll sys jar msc url scf appref-ms application gadget inf'.split(' '));
const SYSTEM = /^(windows|program files( \(x86\))?|programdata|\$recycle\.bin|system volume information|recovery|perflogs|boot|msocache)$/i;
const SPECIAL = /^(desktop\.ini|thumbs\.db|ntuser.*|\..*|~\$.*)$/i;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
const MAX = 2000;
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const two = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const endOf = (f) => path.extname(f).slice(1);
// What a name may not have in it is left out, and a slash or colon becomes a hyphen. For words that come from a list or a page.
const asName = (text) => String(text).replace(/[<>"?*\x00-\x1f]+/g, '').replace(/[:/\\|]+/g, '-').replace(/\s+/g, ' ').replace(/^(?:\.+-*)+/, '').replace(/[. ]+$/, '').trim();
class Files {
  // home: the person's folder. places(name): where Desktop, Downloads and so on are. front(): { folder, picked } of the open folder window. trash(file): puts it in the Recycle Bin.
  constructor({ home, places, front = async () => null, trash, windows = process.platform === 'win32' }) {
    Object.assign(this, { home: path.resolve(home), places, front, trash, windows });
  }
  same(a, b) { return this.windows ? a.toLowerCase() === b.toLowerCase() : a === b; }
  inside(dir, file) { const r = path.relative(dir, file); return !r || !r.startsWith('..') && !path.isAbsolute(r); }
  // The part of a path that is only where things are: the person's folder, Documents and so on, or the folder it came from.
  base(file, from = '') {
    const p = path.resolve(file), all = [path.parse(p).root, this.home, ...KNOWN.map((k) => { try { return this.places(k); } catch { return ''; } }), from && path.dirname(from)].filter((d) => d && this.inside(d, p) && !this.same(path.resolve(d), p));
    return all.map((d) => path.resolve(d)).sort((a, b) => b.length - a.length)[0] || '';
  }
  // Throws unless this is a place where the person keeps their own things.
  mine(file) {
    const p = path.resolve(file), no = (why) => { throw new Error(`Not done, because "${path.basename(p) || p}" ${why}.`); };
    if (!path.isAbsolute(String(file)) || /^\\\\|^\/\//.test(String(file))) no('is not a folder on this computer');
    const root = path.parse(p).root, inHome = this.inside(this.home, p) && !this.same(this.home, p);
    if (!inHome && !(this.windows && !this.same(root, path.parse(this.home).root))) no('is outside your own folders, and Athena leaves those alone');
    const parts = path.relative(inHome ? this.home : root, p).split(path.sep);
    if (parts.some((s) => SPECIAL.test(s)) || inHome && /^(appdata|application data|local settings)$/i.test(parts[0]) || !inHome && SYSTEM.test(parts[0])) no('belongs to Windows or an app, and Athena leaves those alone');
    return p;
  }
  // A link could lead somewhere else, so the real place has to be allowed too.
  real(file) {
    const p = this.mine(file); let up = p; while (!fs.existsSync(up)) { const next = path.dirname(up); if (next === up) break; up = next; }
    const at = fs.realpathSync.native(up), home = fs.realpathSync.native(this.home);
    if (this.inside(this.home, up) && !this.inside(home, at)) throw new Error(`Not done, because "${path.basename(p)}" is a link to somewhere else.`);
    return p;
  }
  async folder(spec) {
    const text = String(spec || 'front').trim().replace(/^["']|["']$/g, '');
    if (/^(front|this|here|open|this folder|the open folder)$/i.test(text)) {
      const f = await this.front(); if (!f?.folder) throw new Error('No folder window is open in front. Ask which folder is meant, or give its name.');
      return this.real(f.folder);
    }
    const plain = text.replace(/^(the|my) /i, '').replace(/ folder$/i, '').replace(/^~(?=$|[\\/])/, this.home), bits = plain.split(/[\\/]+/), known = KNOWN.find((k) => k === bits[0].toLowerCase());
    if (known) return this.dir(path.join(this.places(known), ...bits.slice(1)));
    if (path.isAbsolute(plain)) return this.dir(plain);
    // Only a name: a folder called that in one of the usual places, or in the open one.
    const open = await Promise.resolve(this.front()).catch(() => null), around = [...new Set([open?.folder, ...KNOWN.slice(0, 4).map((k) => this.places(k))].filter(Boolean))], found = new Set();
    for (const a of around) for (const d of this.dirs(a)) { if (this.same(d, plain)) found.add(path.join(a, d)); else if (bits.length === 1) for (const e of this.dirs(path.join(a, d))) if (this.same(e, plain)) found.add(path.join(a, d, e)); }
    if (bits.length > 1) for (const a of around) if (fs.existsSync(path.join(a, ...bits))) found.add(path.join(a, ...bits));
    if (found.size === 1) return this.dir([...found][0]);
    throw new Error(found.size ? `There are ${found.size} folders called "${text}": ${[...found].slice(0, 6).join(' | ')}. Give the whole path of the right one.` : `There is no folder "${text}" on the Desktop or in Downloads, Documents or Pictures. Ask where it is, or make it with new_folder.`);
  }
  // A folder in a script can have places for values in it, and may not be there yet.
  async loose(spec) {
    const text = String(spec).trim().replace(/^~(?=$|[\\/])/, this.home), bits = text.split(/[\\/]+/), known = KNOWN.find((k) => k === bits[0].toLowerCase());
    if (known) return path.join(this.places(known), ...bits.slice(1)); if (path.isAbsolute(text)) return path.normalize(text); if (!/\{\{/.test(text)) return this.folder(text);
    return path.join(await this.folder(bits[0]), ...bits.slice(1));
  }
  // One file, by its whole path, or by its name in a folder.
  async file(spec, folder) {
    const text = String(spec || '').trim().replace(/^["']|["']$/g, '').replace(/^~(?=[\\/])/, this.home); if (!text) throw new Error('Say in path which file'); if (path.isAbsolute(text)) return path.normalize(text);
    const bits = text.split(/[\\/]+/), known = bits.length > 1 && KNOWN.find((k) => k === bits[0].toLowerCase()); return known ? path.join(this.places(known), ...bits.slice(1)) : path.join(await this.folder(folder), ...bits);
  }
  dirs(at) { try { return fs.readdirSync(at, { withFileTypes: true }).filter((e) => e.isDirectory() && !SPECIAL.test(e.name)).map((e) => e.name); } catch { return []; } }
  dir(at) { const p = this.real(at); if (!fs.existsSync(p)) throw new Error(`There is no folder "${p}".`); if (!fs.statSync(p).isDirectory()) throw new Error(`"${p}" is a file, not a folder.`); return p; }
  // The files of one folder, not of the folders in it. picked: only the ones that are selected in the open window.
  async list({ folder, pattern = '', order = 'name', picked = false } = {}) {
    const at = await this.folder(folder), only = picked ? new Set(((await this.front())?.picked || []).map((f) => f.toLowerCase())) : null, globs = String(pattern).split(/[,;]| or /).map((g) => g.trim().toLowerCase()).filter(Boolean);
    if (only && !only.size) throw new Error('Nothing is selected in the open folder.');
    const fits = (f) => !globs.length || globs.some((g) => /[*?]/.test(g) ? new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(f) : g.startsWith('.') ? f.endsWith(g) : f.includes(g));
    const out = [];
    for (const e of fs.readdirSync(at, { withFileTypes: true })) {
      if (!e.isFile() || SPECIAL.test(e.name) || /\.(crdownload|part|partial|tmp|download)$/i.test(e.name) || !fits(e.name.toLowerCase())) continue;
      const file = path.join(at, e.name); if (only && !only.has(file.toLowerCase())) continue; let s; try { s = fs.statSync(file); } catch { continue; }
      out.push({ path: file, file: e.name, name: path.basename(e.name, path.extname(e.name)), ext: endOf(e.name), date: day(s.mtime), size: s.size, at: s.mtimeMs });
    }
    out.sort(order === 'date' ? (a, b) => a.at - b.at || natural.compare(a.file, b.file) : order === 'size' ? (a, b) => a.size - b.size : (a, b) => natural.compare(a.file, b.file));
    if (out.length > MAX) throw new Error(`There are ${out.length} files there, more than Athena takes at once. Pick some with pattern.`); return { folder: at, files: out };
  }
  there(file) { const p = this.real(file), s = fs.existsSync(p) && fs.lstatSync(p); if (!s) throw new Error(`"${path.basename(p)}" is not there any more.`); if (s.isSymbolicLink()) throw new Error(`"${path.basename(p)}" is a link, and Athena leaves those alone.`); return p; }
  // Where the file would be afterwards. Nothing is changed. Used to see trouble before a whole batch starts.
  target(a, { free = true } = {}) {
    const from = a.action === 'new_folder' ? '' : this.real(a.path); let to = '';
    if (a.action === 'bin') return { from, to };
    if (a.action === 'new_folder') { to = this.real(a.path); this.named(path.basename(to)); return { from, to }; }
    const own = path.basename(from), dir = a.action === 'rename' ? path.dirname(from) : this.real(a.folder); to = own;
    if (a.to) {
      to = String(a.to).trim(); this.named(to); const was = endOf(own), now = endOf(to);
      if (was && now.toLowerCase() !== was.toLowerCase()) {
        if (a.change_ending && now) { if (NEVER_TO.has(now.toLowerCase())) throw new Error(`Not done, because a file ending in .${now} can run as a program.`); }
        else if (/^[a-z][a-z0-9]{1,4}$/i.test(now) && !/\s/.test(now) && KINDS.has(now.toLowerCase())) throw new Error(`Not done, because the ending would change from .${was} to .${now}. That does not turn the file into another kind.`);
        else to += `.${was}`;
      }
      if (!was && NEVER_TO.has(now.toLowerCase())) throw new Error(`Not done, because a file ending in .${now} can run as a program.`);
    } else if (a.action === 'rename') throw new Error('Give the new name in to');
    to = this.real(path.join(dir, to)); if (free && fs.existsSync(to) && !this.same(from, to)) throw Object.assign(new Error(`There already is a "${path.basename(to)}" in "${path.basename(dir)}", and Athena never replaces a file. Nothing was changed.`), { taken: to });
    return { from, to };
  }
  named(name) { if (!name || name.length > 200 || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /[. ]$/.test(name) || RESERVED.test(name) || SPECIAL.test(name)) throw new Error(`"${name.slice(0, 80)}" cannot be the name of a file. Leave out \\ / : * ? " < > | and a dot at the end.`); }
  // Does one thing and looks afterwards whether it is really so. Gives back { text, undo, to }.
  async act(a) {
    const { action } = a, at = (f) => `"${path.basename(f)}"`;
    if (action === 'new_folder') { const { to } = this.target(a); if (fs.existsSync(to)) { if (!fs.statSync(to).isDirectory()) throw new Error(`There is a file with the name ${at(to)}.`); return { text: `The folder ${at(to)} is there already.`, to }; } fs.mkdirSync(to); return { text: `Made the folder ${at(to)}.`, to, undo: { folder: to } }; }
    if (!['rename', 'move', 'copy', 'bin'].includes(action)) throw new Error('action must be list, rename, move, copy, new_folder, bin or undo');
    const from = this.there(a.path), was = fs.statSync(from), { to } = this.target(a);
    if (action === 'bin') { await this.trash(from); if (fs.existsSync(from)) throw new Error(`${at(from)} is still there. It may be open in an app.`); return { text: `${at(from)} is in the Recycle Bin.`, from }; }
    if (action !== 'rename' && !fs.existsSync(path.dirname(to))) throw new Error(`There is no folder "${path.dirname(to)}". Make it with new_folder first.`);
    if (from === to) return { text: `${at(from)} is there already.`, to, same: true };
    try {
      if (action === 'copy') { if (!was.isFile()) throw new Error('Athena copies files, not whole folders.'); fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL); }
      else try { fs.renameSync(from, to); } catch (e) {
        if (e.code !== 'EXDEV') throw e; if (!was.isFile()) throw new Error('A whole folder cannot be moved to another drive this way.');
        fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL); fs.utimesSync(to, was.atime, was.mtime); if (fs.statSync(to).size !== was.size) { fs.rmSync(to, { force: true }); throw new Error('It could not be copied to the other drive completely.'); } await this.trash(from);
      }
    } catch (e) { throw ['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? new Error(`Windows does not let ${at(from)} be changed. It may be open in an app, or read-only.`) : e.code === 'ENOSPC' ? new Error('The disk is full.') : e.code ? new Error(`${at(from)} could not be changed (${e.code}).`) : e; }
    const now = fs.existsSync(to) && fs.statSync(to); if (!now || was.isFile() && now.size !== was.size || action !== 'copy' && !this.same(from, to) && fs.existsSync(from)) throw new Error(`${at(from)} did not arrive as it should. Look in the folder.`);
    return { text: action === 'rename' ? `Renamed ${at(from)} to ${at(to)}.` : `${action === 'copy' ? 'Copied' : 'Moved'} ${at(from)} to "${path.basename(path.dirname(to))}"${path.basename(from) === path.basename(to) ? '' : ` as ${at(to)}`}.`, to, undo: action === 'copy' ? { copy: to, size: was.size, from } : { from, to } };
  }
  // Takes back what was done, the last thing first. Gives back what could not be taken back, with the reason.
  async undo(list) {
    let done = 0; const left = [];
    for (const u of [...list].reverse()) try {
      if (u.folder) { if (fs.existsSync(u.folder)) { if (fs.readdirSync(u.folder).filter((f) => !SPECIAL.test(f)).length) throw new Error('there is something in it now'); fs.rmdirSync(this.real(u.folder)); } }
      else if (u.copy) { if (fs.existsSync(u.copy)) { if (fs.statSync(u.copy).size !== u.size) throw new Error('it was changed since'); await this.trash(this.real(u.copy)); } }
      else { if (!fs.existsSync(u.to)) throw new Error('it is not there any more'); this.real(u.to); this.real(u.from); if (fs.existsSync(u.from) && !this.same(u.from, u.to)) throw new Error('another file has its old name now'); if (!fs.existsSync(path.dirname(u.from))) throw new Error('its old folder is gone'); try { fs.renameSync(u.to, u.from); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(u.to, u.from, fs.constants.COPYFILE_EXCL); if (fs.statSync(u.from).size !== fs.statSync(u.to).size) throw new Error('it could not be copied back'); await this.trash(u.to); } }
      done++;
    } catch (e) { left.push({ ...u, why: e.code ? 'Windows does not let it be changed' : e.message }); }
    return { done, left: left.reverse() };
  }
}
// Endings that say what kind of file it is. "Report v2.final" has none, so the old ending goes behind it.
const KINDS = new Set('txt md pdf doc docx xls xlsx csv ppt pptx odt ods rtf jpg jpeg png gif bmp webp heic heif tif tiff svg raw mp3 wav m4a flac ogg mp4 mov avi mkv webm zip rar 7z gz tar html htm json xml psd ai eps epub mobi stl obj fbx ma mb blend'.split(' ').concat([...NEVER_TO]));
module.exports = { Files, asName, KNOWN, natural };
