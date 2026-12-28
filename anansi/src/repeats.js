// The same job for many things: Athena does the first one with its normal tools, a script is made from exactly what it did, and this
// runs the script for the rest, one after the other. It checks every one, stops at the first that is different, and remembers which
// are done, so nothing is done twice. No AI is involved while the script runs. Scripts only hold steps, never a password or a key.
const path = require('node:path');
const { Kept, holdsSecret } = require('./keep');
const { fill, HOLE } = require('./scripts');
const { kindOfRisk, neverScripted } = require('./safety');
const { saidByPerson } = require('./lessons');
const { asName } = require('./files');
const FEWEST = 4, MOST = 500, STEPS = 25, KEEP = 20;
const TOOLS = ['file_action', 'click_control', 'drag', 'scroll', 'type_text', 'edit_text', 'press_keys', 'open_app', 'open_url', 'open_tab', 'switch_window', 'wait'];
const FILE_ACTIONS = ['rename', 'move', 'copy', 'new_folder', 'bin'];
const HUMAN = /captcha|(verify|confirm|prove)( that)? you('| a)?re( a)? human|are you a robot|not a robot|unusual (traffic|activity)|too many (requests|attempts|tries)|rate limit|slow down|try again later|temporarily (blocked|restricted|limited)/i;
const BROWSERS = /^(chrome|msedge|firefox|brave|opera|vivaldi|arc|chromium)/i;
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const plain = (s) => squash(s).toLowerCase();
const some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const labelOf = (v) => squash(v.file ?? v.item ?? Object.entries(v).find(([k, x]) => k !== 'n' && x !== '')?.[1] ?? `Number ${v.n}`).slice(0, 90);
// What a step does, in words the person reads. ‹name› stands for what changes.
function inWords({ tool, args: a = {} }) {
  const t = (v) => squash(v).replace(HOLE, (_, name) => `‹${name === 'n' ? 'number' : name === 'item' ? 'this one' : name}›`).slice(0, 90), last = (p) => t(String(p || '').split(/[\\/]/).at(-1));
  if (tool === 'file_action') return { rename: `Rename it to "${t(a.to)}"`, move: `Move it to the folder "${last(a.folder)}"${a.to ? ` as "${t(a.to)}"` : ''}`, copy: `Copy it to the folder "${last(a.folder)}"${a.to ? ` as "${t(a.to)}"` : ''}`, new_folder: `Make the folder "${last(a.path)}" if it is not there`, bin: 'Put it in the Recycle Bin' }[a.action] || a.action;
  return {
    click_control: `${a.count === 2 ? 'Double-click' : a.button === 'right' ? 'Right-click' : 'Click'} "${t(a.name)}"${a.beside ? ` beside "${t(a.beside)}"` : ''}`, drag: `Drag "${t(a.from)}" to "${t(a.to || a.to_window)}"`, scroll: `Scroll ${a.direction}`,
    type_text: `Type "${t(a.text)}"${a.into ? ` into "${t(a.into)}"` : ''}${a.press_enter ? ' and press Enter' : ''}`, edit_text: `Edit the text: "${t(a.text)}"`, press_keys: `Press ${a.keys}${a.times > 1 ? ` ${a.times} times` : ''}`,
    open_app: `Open ${t(a.name)}`, open_url: `Open ${t(a.url)}`, open_tab: `Open a tab${a.url ? ` with ${t(a.url)}` : ''}`, switch_window: `Go to the window "${t(a.window)}"`, wait: `Wait ${a.seconds} seconds`,
  }[tool] || tool;
}
// Puts the places for values back into a text. Longest first. Short ones and numbers only when they stand alone.
// Gives back { text, unsure }: unsure when a number could be the item's or could always be there.
function swap(text, values) {
  const forms = []; let unsure = false;
  for (const [k, raw] of Object.entries(values)) {
    const v = String(raw); if (!v.trim() || ['path', 'size', 'at'].includes(k) && k !== 'path') continue;
    const add = (say, how) => say && !forms.some((f) => f.say === say) && forms.push({ say, hole: `{{${k}${how}}}`, k });
    add(v, ''); if (/^\d+$/.test(v)) for (const n of [2, 3, 4]) if (v.length < n) add(v.padStart(n, '0'), `|${n}`);
    if (/\p{L}/u.test(v) && v.length > 2) for (const how of ['lower', 'upper', 'title']) add(fill(`{{v|${how}}}`, { v }), `|${how}`);
    if (k !== 'path') add(encodeURIComponent(v), '|url');
  }
  forms.sort((a, b) => b.say.length - a.say.length);
  const go = (part) => {
    for (const { say, hole, k } of forms) {
      const digits = /^\d+$/.test(say), short = say.length < 3 || digits; let from = 0, at;
      while ((at = part.indexOf(say, from)) >= 0) {
        const before = part[at - 1] || '', after = part[at + say.length] || ''; from = at + 1;
        if (digits ? /\d/.test(before + after) : short && /[\p{L}\p{N}]/u.test(before + after)) continue;
        if (digits && k === 'n' && part.split(new RegExp(`(?<!\\d)0*${Number(say)}(?!\\d)`)).length > 2) unsure = true;
        return go(part.slice(0, at)) + hole + go(part.slice(at + say.length));
      }
    }
    return part;
  };
  const out = go(String(text)); return { text: out, unsure };
}
const eachText = (value, f) => typeof value === 'string' ? f(value) : Array.isArray(value) ? value.map((v) => eachText(v, f)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, eachText(v, f)])) : value;
const holes = (value) => [...JSON.stringify(value).matchAll(HOLE)].map((m) => m[1]);
const ranking = ({ tool, args: a = {} }) => JSON.stringify([tool, plain(a.name), plain(a.beside), a.button || 'left', a.count || 1, String(a.text ?? ''), plain(a.into), !!a.press_enter, plain(a.keys).replace(/\s/g, ''), a.times || 1, plain(a.url), a.action, a.path, a.to, a.folder, plain(a.from), a.direction, plain(a.after), plain(a.before), plain(a.change)]);

class Repeats extends Kept {
  // files: src/files.js. library: the saved scripts. onChange(batch as the person sees it, or null). now() for tests.
  constructor(file, { files, library, onChange = () => {}, pace = 900 } = {}) {
    super(file, { next: 1, list: [], seen: {} }); Object.assign(this, { files, library, onChange, pace }); this.recording = null; this.running = null;
    // Something ended Athena in the middle of one. Nobody knows how far that one got, so it is never simply done again.
    for (const b of this.data.list) if (['running', 'first', 'hand'].includes(b.state)) { for (const i of b.items) if (['doing', 'hand'].includes(i.state)) { i.state = this.quiet(b) ? 'todo' : 'unsure'; i.note = 'Athena was closed in the middle of this one'; } b.state = b.steps ? 'stopped' : 'off'; b.why = 'Athena was closed'; }
  }
  get list() { return this.data.list; }
  find(id) { const b = id === undefined || id === null || id === '' ? this.list.at(-1) : this.list.find((x) => x.id === Number(id)); if (!b) throw new Error(`There is no repeat with the number ${id ?? ''}. ${this.describe()}`); return b; }
  // Only files are touched, which is done or not done, and never half.
  quiet(b) { return !!b.steps?.length && b.steps.every((s) => s.tool === 'file_action'); }
  count(b, ...states) { return b.items.filter((i) => states.includes(i.state)).length; }
  // What the big view and Settings show.
  view(b) {
    const at = b.items.find((i) => ['doing', 'hand'].includes(i.state));
    return { id: b.id, what: b.what, state: b.state, total: b.items.length, done: this.count(b, 'done'), failed: this.count(b, 'failed', 'hand', 'unsure'), skipped: this.count(b, 'skipped'), left: this.count(b, 'todo'), now: at?.label || '', steps: (b.steps || []).map(inWords), why: b.why || '', bad: b.items.filter((i) => i.note && i.state !== 'done').slice(0, 30).map((i) => ({ label: i.label, note: i.note })), undo: !!b.undo?.length && b.state !== 'running', only: this.quiet(b), saved: b.saved || '', at: b.at };
  }
  tell(b) { this.onChange(b ? this.view(b) : null); }
  keep(b) { b.at = Date.now(); if (this.data.list.length > KEEP) this.data.list = [...this.data.list.filter((x) => x.state === 'done' || x.state === 'off').slice(-KEEP / 2), ...this.data.list.filter((x) => !['done', 'off'].includes(x.state)).slice(-KEEP / 2)].sort((p, q) => p.id - q.id); this.save(); this.tell(b); }
  describe() {
    return this.list.slice(-8).map((b) => { const v = this.view(b); return `${b.id}: ${b.what}. ${v.done} of ${v.total} done${v.failed ? `, ${v.failed} not` : ''}${v.left ? `, ${v.left} to go` : ''} (${{ first: 'the first one is being done by hand', running: 'running', hand: 'waits for one to be done by hand', stopped: 'stopped', done: 'finished', off: 'given up', undone: 'taken back' }[b.state]})`; }).join('\n') || 'There are none yet.';
  }

  // ---------- The list, and the first one by hand ----------
  async plan(a, c) {
    const what = squash(a.what).slice(0, 160); if (!what) throw new Error('Say in what what is done to each of them');
    if (this.running) throw new Error('Another repeat is running. Wait for it, or stop it.');
    let given = null; if (a.items_json) { try { given = JSON.parse(a.items_json); } catch { throw new Error('items_json is not valid JSON'); } if (!Array.isArray(given)) throw new Error('items_json has to be a JSON array'); }
    let list, find = null;
    if (a.folder || a.pattern || a.picked) {
      const { folder, files } = await this.files.list({ folder: a.folder, pattern: a.pattern, order: a.order, picked: a.picked }); list = files.map(({ at, size, ...f }) => f); find = a.picked ? null : { folder, pattern: String(a.pattern || ''), order: a.order || 'name' };
      if (given) {
        // The AI's own words for each file, such as a new name. Matched by the file, so that none gets the words of another.
        const by = new Map(given.filter((g) => g && typeof g === 'object').map((g) => [plain(g.file), g])); const odd = [...by.keys()].filter((k) => !list.some((f) => plain(f.file) === k)); if (odd.length || !by.size) throw new Error(`With folder, every object in items_json needs file with the exact name of a file there. Not found: ${odd.slice(0, 5).join(', ') || 'file'}`);
        list = list.filter((f) => by.has(plain(f.file))).map((f) => ({ ...by.get(plain(f.file)), ...f })); find = null;
      }
    } else if (given) list = given.map((g) => g && typeof g === 'object' && !Array.isArray(g) ? { ...g } : { item: g });
    else if (Number(a.times) > 0) { list = Array.from({ length: Math.min(MOST + 1, Math.round(Number(a.times))) }, () => ({})); find = { times: list.length }; }
    else throw new Error('Say which ones: items_json, or folder with pattern, or times');
    if (list.length < FEWEST) throw new Error(`There ${list.length === 1 ? 'is' : 'are'} only ${list.length} of them. Do ${list.length === 1 ? 'it' : 'them'} with your normal tools, without a script.`);
    if (list.length > MOST) throw new Error(`That is more than ${MOST} at once. Take a part of them first, and tell the person.`);
    const items = list.map((v, i) => { const values = {}; for (const [k, x] of Object.entries(v)) { if (!/^\w{1,24}$/.test(k)) throw new Error(`"${k}" cannot be the name of a value. Use a short word`); if (x !== null && typeof x === 'object') throw new Error('Every value has to be a text or a number'); values[k] = String(x ?? '').slice(0, 3000); } values.n = String(i + 1); return { label: labelOf(values), values, state: 'todo' }; });
    if (holdsSecret(JSON.stringify(items.map((i) => ({ ...i.values, path: '', file: '', name: '' })))) || holdsSecret(what)) throw new Error('Not planned, because there is something in the list that looks like a password, a key or a card number. Those never go into a script.');
    for (const b of this.list) if (b.state === 'first') b.state = 'off';
    const b = { id: this.data.next++, what, items, find, state: 'first', steps: null, undo: [], theirs: !!a.their_words && saidByPerson(a.their_words, c.said.join(' ')), fails: 0, at: Date.now() };
    this.data.list.push(b); this.record(b, 0, c); this.keep(b); const show = (i) => Object.entries(items[i].values).map(([k, v]) => `${k}="${squash(v).slice(0, 120)}"`).join(', ');
    return `Repeat ${b.id} is planned: ${items.length} of them, nothing is done yet.
Do the first one yourself now, with your normal tools: ${show(0)}
See on the report that it worked, then call repeat_task with action script. The script is made from what you did, and runs for the other ${items.length - 1}. ${find?.folder ? 'For files, use file_action.' : ''}
[The next ones, as information only] ${items.slice(1, 4).map((_, i) => show(i + 1)).join(' | ')}${items.length > 4 ? ` | and ${items.length - 4} more` : ''}`;
  }
  record(b, index, c) { this.recording = { id: b.id, index, steps: [], asked: [], undo: [], request: c.request }; }
  // Called by src/computer.js after every step that worked, while one is being done by hand.
  did({ tool, args = {} }, seen = {}) {
    const r = this.recording; if (!r || !TOOLS.includes(tool) && tool !== 'click') return;
    const a = {}; for (const [k, v] of Object.entries(args)) if (!['number', 'display', 'into', 'in_folder', 'x', 'y', 'target', 'in_closeup', 'from_number', 'to_number', 'x1', 'y1', 'x2', 'y2', 'to_display'].includes(k) && v !== undefined && v !== null && v !== '') a[k] = v;
    let step = { tool, args: a };
    if (tool === 'click' || tool === 'click_control') { step = { tool: 'click_control', args: { ...a, name: seen.name } }; if (!seen.name) step.why = 'it clicked a spot that has no name'; if (seen.twins) step.row = seen.row || []; }
    if (tool === 'type_text' || tool === 'edit_text') if (args.into !== undefined && args.into !== null && args.into !== '') { if (seen.field) a.into = seen.field; else step.why = 'the field it typed into has no name'; }
    if (tool === 'drag') { if (seen.from) a.from = seen.from; if (seen.to) a.to = seen.to; if (!a.from || !a.to && !a.to_window) step.why = 'it dragged between spots that have no name'; }
    if (tool === 'file_action') { if (!FILE_ACTIONS.includes(a.action)) return; Object.assign(a, seen.file || {}); }
    if (r.steps.length < 60) r.steps.push(step);
  }
  // Whether the last step could be seen to do something. When it could not, the script does not expect it to.
  mark(changed) { const s = this.recording?.steps.at(-1); if (s && !changed) s.still = true; }
  asked(action, why) { this.recording?.asked.push({ action, why, kind: kindOfRisk(action, why) }); }
  undoable(u) { if (!u) return; if (this.running) this.running.undo.push(u); else if (this.recording) this.recording.undo.push(u); else { this.single = [...this.single || [], u].slice(-30); } }

  // ---------- The script ----------
  // Made from what was done for one item: its values become places. Every step stays exactly what was done.
  draft(done, values) {
    let unsure = false; const names = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, asName(v)])), put = (t, k) => { const s = swap(t, k === 'to' ? names : values); unsure ||= s.unsure; return s.text; };
    // Where a file goes: only the names in it that belong to the item change. The number of an item changes the name of a folder
    // that was made for it, not of one that was there before.
    const { n, ...own } = values, made = new Map(), where = (p, fresh) => {
      const base = this.files.base(p, values.path), s = swap(base ? path.relative(base, p) : p, fresh ? values : own); unsure ||= s.unsure; const text = base ? path.join(base, s.text) : s.text; if (fresh) made.set(p, text); return text;
    };
    const steps = done.map((s) => {
      if (s.why) throw new Error(`No script can be made from this, because ${s.why}. Do the first one in another way, by the names of things or with keys, or do them all by hand.`);
      const args = {}; for (const [k, v] of Object.entries(s.args)) args[k] = s.tool === 'file_action' && typeof v === 'string' && k === 'path' && v === values.path ? '{{path}}' : s.tool === 'file_action' && ['path', 'folder'].includes(k) && typeof v === 'string' && path.isAbsolute(v) ? made.get(v) || where(v, k === 'path') : ['keys', 'direction', 'action', 'button', 'type'].includes(k) ? v : eachText(v, (t) => put(t, k));
      if (s.row && !args.beside) {
        const beside = s.row.map((n) => ({ n, s: swap(n, values) })).find((x) => holes(x.s.text).some((h) => h !== 'n'));
        if (!beside && !holes(args.name).length) throw new Error(`More than one thing is called "${s.args.name}", and nothing next to it says which one belongs to this item. Give beside with the words next to it, or do them by hand.`);
        if (beside) args.beside = beside.s.text;
      }
      return { tool: s.tool, args, ...s.still ? { still: true } : {} };
    });
    return { steps, unsure };
  }
  checkSteps(steps, b, values, recorded) {
    if (!Array.isArray(steps) || !steps.length || steps.length > STEPS) throw new Error(`A script for each item has 1 to ${STEPS} steps`);
    for (const s of steps) {
      if (!TOOLS.includes(s?.tool)) throw new Error(`A script cannot use "${s?.tool}"`); s.args ||= {};
      if (s.tool === 'press_keys' && holes(s.args.keys || '').length) throw new Error('Keys cannot come from the list'); if (s.tool === 'open_app' && holes(s.args).length) throw new Error('The name of an app cannot come from the list');
      if (s.tool === 'file_action' && (!FILE_ACTIONS.includes(s.args.action))) throw new Error('A script can rename, move, copy, make a folder and use the Recycle Bin');
      if (s.tool === 'click_control' && s.args.number !== undefined) throw new Error('Numbers of buttons change. Use the name');
      const odd = holes(s.args).find((h) => !(h in values)); if (odd) throw new Error(`There is no value "${odd}". There are: ${Object.keys(values).join(', ')}`);
    }
    if (holdsSecret(JSON.stringify(steps))) throw new Error('Not made, because there is something in the steps that looks like a password, a key or a card number.');
    // Whoever writes the script, it may only do what was really done, and seen to work, for the first one.
    let from = 0;
    for (const [n, s] of this.filled(null, { values }, steps).entries()) { if (s.tool === 'wait') continue; const at = recorded.findIndex((q, i) => i >= from && ranking(q) === ranking(q.row && s.args.beside && !q.args.beside && q.row.some((n) => plain(n) === plain(s.args.beside)) ? { tool: s.tool, args: { ...s.args, beside: '' } } : s) && (!s.args.window || plain(s.args.window) === plain(q.args.window))); if (at < 0) throw new Error(`This step was not done for the first one: ${inWords(s)}. A script only repeats what you did and saw working. What you did: ${recorded.map(inWords).join('; ')}`); from = at + 1; delete steps[n].still; if (recorded[at].still) steps[n].still = true; if (recorded[at].args.risky) steps[n].args.risky = true; }
    if (steps.some((s) => s.args.action === 'rename' && !holes(s.args.to || '').length) || !b.find?.times && !holes(steps).length) throw new Error('Nothing in these steps changes from one item to the next, so every one would get the same. Give steps_json with {{name}} where a value belongs, or do them by hand.');
  }
  // Words from a list can have signs that no file name may have.
  filled(b, item, steps = b.steps) { return steps.map((s) => ({ ...s, ...s.tool === 'file_action' ? { tool: s.tool, args: { ...fill(s.args, item.values), ...s.args.to ? { to: fill(s.args.to, Object.fromEntries(Object.entries(item.values).map(([k, x]) => [k, asName(x)]))) } : {} } } : { args: fill(s.args, item.values) } })); }
  async script(a, c) {
    const b = this.find(a.id), r = this.recording; if (!r || r.id !== b.id || !['first', 'hand'].includes(b.state)) throw new Error(b.state === 'running' ? 'It is running already.' : 'Nothing of this repeat was done by hand just now. Do the next one yourself first.');
    if (!r.steps.length) throw new Error('You have not done the first one yet. Do it with your normal tools, see that it worked, and then call this.');
    // The first one that is done by hand does not have to be the first in the list, for example when its new name is still taken.
    const other = b.items.findIndex((i) => i.state === 'todo' && i.values.path && r.steps.some((s) => s.args.path === i.values.path)); if (b.state === 'first' && other >= 0) r.index = other;
    const item = b.items[r.index], mine = JSON.stringify(r.steps.map(({ tool, args }) => ({ tool, args }))); let steps;
    if (a.steps_json) { try { steps = JSON.parse(a.steps_json); } catch { throw new Error('steps_json is not valid JSON'); } for (const s of [].concat(steps)) if (s?.tool === 'file_action') { s.args = { ...s.args, path: s.args?.path || (s.args?.action === 'new_folder' ? '' : '{{path}}') }; if (s.args.folder) s.args.folder = await this.files.loose(s.args.folder); if (s.args.action === 'new_folder') s.args.path = await this.files.loose(s.args.path); } }
    else {
      if (r.request !== c.request) throw new Error(`The person said something else in between, so say in steps_json which steps count. What you did since: ${mine}`); const d = this.draft(r.steps, item.values); if (d.unsure) throw new Error(`It is not clear which number in your steps belongs to the item. Give steps_json with {{n}} in the right place. What you did: ${mine}`); steps = d.steps;
    }
    this.checkSteps(steps, b, item.values, r.steps);
    // Some things are never for a script, also when the person asked: each of them is a decision of its own.
    const never = r.asked.find((q) => q.kind === 'never') || steps.filter((s) => s.tool === 'click_control' && neverScripted(s.args.name)).map((s) => ({ action: inWords(s) }))[0];
    if (never) { b.state = 'off'; this.recording = null; this.keep(b); throw new Error(`No script was made, because this would be done many times by itself: ${squash(never.action).slice(0, 120)}. Sending, posting, submitting, buying, signing in, installing, voting and the like are never scripted. Tell the person. If they want it, do them one at a time, and each one asks them.`); }
    const quiet = steps.every((s) => s.tool === 'file_action'), t = { ...b, steps, expect: a.check || a.gone ? { ...a.check ? { text: swap(a.check, item.values).text } : {}, ...a.gone ? { gone: swap(a.gone, item.values).text } : {} } : b.expect || null, asks: [...b.asks || [], ...r.asked.filter((q) => q.why).map((q) => ({ action: swap(q.action, item.values).text, kind: q.kind }))] };
    if (!quiet) {
      const s = await c.readScreen(6000); if (s?.hidden) throw new Error('A private app is in front.'); const no = t.expect && this.missing(t, item, s); if (no) throw new Error(`The check does not fit the first one: ${no}. Look at the report, and give words that are really there after one is done.`);
      if (s && BROWSERS.test(s.process) && HUMAN.test(s.text)) throw new Error('The page asks for a pause, or whether a person is there. Athena does not go around that. Tell the person.'); t.landing = s && { process: s.process, title: swap(s.title, item.values).text };
    }
    const rest = b.items.filter((i) => i.state === 'todo' && i !== item); if (quiet) this.ahead(t, rest);
    // From here on the first one counts, whatever comes of the others.
    const settle = () => { item.state = 'done'; delete item.note; t.undo = [...b.undo, ...r.undo]; Object.assign(b, t); this.recording = null; };
    try { await this.permission(t, rest, c); } catch (e) { settle(); b.state = 'stopped'; b.why = 'you did not allow it for the others'; this.keep(b); throw e; }
    settle();
    return this.go(b, c, { first: true });
  }
  // The name of a window without what changes by itself: numbers, and the sign for not saved.
  shape(title) { return plain(title).replace(/^[*●•]\s*|\s*[*●•]$/g, '').replace(/\d+/g, '#'); }
  // Looks at all the rest before anything happens: names that are taken, twice the same, or not possible.
  ahead(b, items) {
    const goals = new Map(), sources = new Map(items.map((i) => [plain(i.values.path), i])), needs = new Map(), trouble = [];
    for (const i of items) for (const s of this.filled(b, i)) {
      if (['bin', 'new_folder'].includes(s.args.action)) { try { this.files.target(s.args); } catch (e) { trouble.push([i, e]); } continue; }
      try {
        const { from, to } = this.files.target(s.args, { free: false }), key = plain(to); if (goals.has(key) && goals.get(key) !== i) throw new Error(`"${i.label}" and "${goals.get(key).label}" would both become "${to.split(/[\\/]/).at(-1)}"`); goals.set(key, i);
        try { this.files.target(s.args); } catch (e) { const by = sources.get(plain(e.taken)); if (e.taken && by && by !== i && s.args.action !== 'copy') needs.set(i, by); else if (from !== to) throw e; }
      } catch (e) { trouble.push([i, e]); }
    }
    if (trouble.length) throw new Error(`Nothing more was changed, because ${trouble.length === 1 ? 'one of them does' : `${trouble.length} of them do`} not work: ${trouble.slice(0, 5).map(([i, e]) => `${i.label}: ${e.message}`).join(' | ')}. The first one is done. Make another script with steps_json, or ask the person.`);
    // One that needs the name of another has to wait until that one has its new name.
    if (needs.size) { const order = [], open = new Set(items); while (open.size) { const free = [...open].filter((i) => !needs.get(i) || !open.has(needs.get(i))); if (!free.length) throw new Error('These names go around in a circle. Use other new names.'); for (const i of free) { order.push(i); open.delete(i); } } b.items = [...b.items.filter((i) => !items.includes(i)), ...order]; }
  }
  // The person is asked once for all of them, with every single one on the card, when one of them alone would have raised a question.
  async permission(b, rest, c, first = true) {
    const batch = (b.asks || []).some((q) => q.kind === 'batch'), every = c.settings('approvals') === 'every'; b.covered = false; if (!rest.length || !(batch || every || !b.theirs)) return;
    const lines = rest.map((i) => this.quiet(b) && !batch ? this.result(b, i) : i.label);
    const ok = await c.approve({ action: `${b.what}: ${first ? 'the other ' : ''}${rest.length}`, reason: `${b.steps.map(inWords).join(', then ')}. One OK is for exactly these. Athena stops at anything different.`, list: lines, minutes: 5 });
    c.check(); if (!ok) throw Object.assign(new (require('./computer').Stopped)('The person did not allow it for the others. Only the first one is done. Do not try another way.'), { no: true }); b.covered = true; b.theirs = true;
  }
  result(b, i) { const s = this.filled(b, i).filter((x) => x.args.action !== 'new_folder').at(-1); return s?.args.to ? `${i.label} → ${s.args.to}` : i.label; }
  // Every question that a step would raise comes here while a script runs. '' lets it through, 'ask' shows the usual card.
  gate(b, item, action, why, every) {
    if (!why) return every && !b.covered ? 'ask' : '';
    const kind = kindOfRisk(action, why); if (kind === 'never') throw new Error(`This one would do something that a script never does: ${squash(action).slice(0, 100)}`);
    if (!(b.asks || []).some((q) => plain(fill(q.action, item.values)) === plain(action))) throw new Error(`This one is different from the first: it would ${squash(action).slice(0, 100)}`);
    return kind === 'batch' && b.covered ? '' : 'ask';
  }

  // ---------- The rest ----------
  async go(b, c, { first = false } = {}) {
    if (this.running) throw new Error('Another repeat is running.'); const { Stopped } = require('./computer'), quiet = this.quiet(b), start = this.count(b, 'done'), shown = []; let row = 0, item = null;
    this.running = b; b.state = 'running'; b.why = ''; const was = { send: c.maySend, run: c.mayRun, batch: c.batch }; c.maySend = c.mayRun = false; c.batch = (action, why, every) => this.gate(b, item, action, why, every); this.keep(b);
    try {
      for (;;) {
        item = b.items.find((i) => i.state === 'todo'); if (!item) break; c.check(); item.state = 'doing'; this.keep(b);
        try { await this.one(b, item, c, quiet); item.state = 'done'; delete item.note; row = 0; if (quiet && shown.length < 3) shown.push(this.result(b, item)); item.values = { n: item.values.n }; }
        catch (e) {
          if (e instanceof Stopped || c.state === 'stopped' || c.takeover) { item.state = quiet || !b.touched ? 'todo' : 'unsure'; if (item.state === 'unsure') item.note = 'It was stopped in the middle of this one'; b.state = 'stopped'; b.why = /took control/.test(e.message) ? 'you took the mouse' : /did not approve/.test(e.message) ? 'you did not allow a step' : 'you stopped it'; throw e; }
          item.note = squash(String(e.message).split('\n')[0]).slice(0, 240); row++; b.fails++;
          // A file is untouched when it did not work, so the others can go on. On the screen nobody knows, so it stops.
          item.state = quiet ? 'failed' : 'hand'; if (quiet && row < 3) { this.keep(b); continue; }
          b.state = quiet ? 'stopped' : 'hand'; b.why = quiet ? 'three in a row did not work' : 'one was different'; const at = b.items.indexOf(item); if (!quiet) this.record(b, at, c);
          throw new Error(quiet ? this.report(b, start, first) : `${this.report(b, start, first)}\nStopped at "${item.label}": ${item.note}\nLook at the screen. ${b.fails >= 3 ? 'The script did not fit three times. Do this one yourself, and then call repeat_task script again, so that a new script is made from it. If that does not fit either, do the rest by hand and tell the person.' : 'Do this one yourself with your normal tools, and then call repeat_task go_on with this_one done. Use skip when it cannot be done.'} Its values: ${JSON.stringify(item.values).slice(0, 900)}`);
        }
        this.keep(b); if (!quiet) await this.breathe(b, c);
      }
      const bad = this.count(b, 'failed'); b.state = 'done'; b.why = ''; return this.report(b, start, first) + (shown.some((x) => / → /.test(x)) ? ` For example: ${shown.join(', ')}.` : '') + (bad ? '\nTry those by hand once, or tell the person why they did not work.' : '') + (!b.name && b.find ? '\nIf this comes back, such as every week, offer in a few words to save the script. Do not offer it otherwise.' : '');
    } finally { this.running = null; c.batch = was.batch; c.maySend = was.send; c.mayRun = was.run; if (b.state === 'running') { b.state = 'stopped'; b.why = c.takeover ? 'you took the mouse' : 'you stopped it'; } if (b.name) this.remember(b); this.keep(b); }
  }
  async breathe(b, c) { const page = BROWSERS.test(b.landing?.process || ''); if (page && this.pace) for (const end = Date.now() + this.pace * (b.items.length > 40 ? 2 : 1); Date.now() < end; await wait(60)) c.check(); }
  async one(b, item, c, quiet) {
    b.touched = false; const steps = this.filled(b, item), never = steps.find((s) => s.tool === 'click_control' && neverScripted(s.args.name)); if (never) throw new Error(`This one would ${inWords(never).toLowerCase()}, and a script never does that`);
    if (quiet) { await c.holdStill?.(); for (const s of steps) { c.check(); await c.fileAction(s.args); } return; }
    b.touched = true; await c.runSteps(steps, 'The script'); await c.screen.settle?.(); let no = '';
    for (const end = Date.now() + 2500; ; await wait(250)) { c.check(); const s = await c.readScreen(6000); c.last = null; no = this.different(b, item, s); if (!no || Date.now() > end) break; } if (no) throw new Error(no);
  }
  different(b, item, s) {
    if (!s) return 'no window is in front'; if (s.hidden) return 'a private app is in front'; if (BROWSERS.test(s.process) && HUMAN.test(s.text || '')) return 'the page asks for a pause, or whether a person is there, and Athena does not go around that';
    if (b.landing && s.process !== b.landing.process) return `"${squash(s.title).slice(0, 60)}" is in front, which is another app than after the first one`;
    if (b.expect) return this.missing(b, item, s); if (b.landing && !b.landing.loose && this.shape(fill(b.landing.title, item.values)) !== this.shape(s.title)) return `the window is called "${squash(s.title).slice(0, 80)}", which is different from the first one`; return '';
  }
  missing(b, item, s) { const all = plain(`${s?.title} ${s?.text} ${(s?.controls || []).map((c) => c.name).join(' ')} ${s?.focused?.value || ''}`), text = b.expect.text && plain(fill(b.expect.text, item.values)), gone = b.expect.gone && plain(fill(b.expect.gone, item.values)); return text && !all.includes(text) ? `"${text}" is not on the screen afterwards` : gone && all.includes(gone) ? `"${gone}" is still on the screen afterwards` : ''; }
  report(b, start, first) {
    const v = this.view(b), bad = b.items.filter((i) => ['failed', 'unsure', 'hand'].includes(i.state));
    return `${first && start ? 'The first one was done by hand, and ' : ''}${first && start ? 'the' : 'The'} script did ${v.done - start}${v.left || bad.length ? ` of ${v.total - start}` : ''}. ${v.done} of ${v.total} are done${v.skipped ? `, ${v.skipped} left out` : ''}${v.left ? `, ${v.left} still to do` : ''}.${bad.length ? ` Not done: ${bad.slice(0, 8).map((i) => `${i.label} (${i.note || 'not clear'})`).join('; ')}${bad.length > 8 ? ` and ${bad.length - 8} more` : ''}.` : ''}${b.undo?.length && this.quiet(b) ? ' It can be taken back with undo.' : ''}`;
  }
  // After one was done by hand, or after a stop.
  async goOn(a, c) {
    const b = this.find(a.id); if (b.state === 'done') return `That is finished. ${this.report(b, 0)}`; if (!b.steps) throw new Error('There is no script yet. Do the first one yourself, then call repeat_task script.'); if (this.running) throw new Error('It is running already.');
    const hand = b.items.find((i) => i.state === 'hand');
    if (hand) {
      if (!['done', 'skip', 'again'].includes(a.this_one)) throw new Error(`Say in this_one what became of "${hand.label}": done, skip or again`);
      if (a.this_one === 'done') { const r = this.recording; if (!a.by_person && !r?.steps.length) throw new Error(`"${hand.label}" was not done yet. Do it with your normal tools first.`); const s = await c.readScreen(6000), no = b.expect && !a.by_person && this.missing(b, hand, s); if (no) throw new Error(`"${hand.label}" does not look done: ${no}`); if (!b.expect && b.landing && s?.process === b.landing.process && this.shape(s.title) !== this.shape(fill(b.landing.title, hand.values))) b.landing.loose = true; if (r?.undo.length) b.undo.push(...r.undo); hand.state = 'done'; delete hand.note; }
      else hand.state = a.this_one === 'skip' ? 'skipped' : 'todo';
    }
    this.recording = null; if (a.retry) for (const i of b.items) if (['failed', 'unsure'].includes(i.state)) i.state = 'todo';
    const unsure = this.count(b, 'unsure'), done = await this.go(b, c); return unsure ? `${done}\n${some(unsure, 'item')} may be half done, because it was stopped in the middle: ${b.items.filter((i) => i.state === 'unsure').map((i) => i.label).join(', ')}. Look at it before you do it again.` : done;
  }
  giveUp(a) { const b = this.find(a.id); if (this.running === b) throw new Error('Stop it first.'); b.state = 'off'; if (this.recording?.id === b.id) { b.undo.push(...this.recording.undo); this.recording = null; } this.keep(b); return 'Left as it is. Nothing more happens with it.'; }
  async undo(a) {
    const b = a.id === undefined && this.single?.length && !this.list.some((x) => x.undo?.length && x.at > (this.singleAt || 0)) ? null : this.find(a.id), list = b ? b.undo : this.single; if (this.running) throw new Error('Stop it first.');
    if (!list?.length) throw new Error(b && b.steps && !this.quiet(b) ? 'What was done on the screen cannot be taken back by itself. Use undo in that app, or tell the person.' : 'There is nothing to take back. What is in the Recycle Bin can be brought back there.');
    const r = await this.files.undo(list); if (b) { b.undo = r.left.map(({ why, ...u }) => u); if (!r.left.length) { b.state = 'undone'; for (const i of b.items) if (i.state === 'done') i.state = 'undone'; } if (b.name) for (const u of list) this.data.seen[b.name] = (this.data.seen[b.name] || []).filter((p) => p !== plain(u.to || u.copy)); this.keep(b); } else this.single = [];
    return `Took back ${some(r.done, 'change')}.${r.left.length ? ` Not: ${r.left.slice(0, 6).map((u) => `${(u.to || u.copy || u.folder).split(/[\\/]/).at(-1)} (${u.why})`).join('; ')}.` : ''}`;
  }

  // ---------- For the next time ----------
  saveScript(a) {
    const b = this.find(a.id); if (!b.steps) throw new Error('There is no script yet.'); if (!b.find && !holes(b.steps).length) throw new Error('This script only fits these items.');
    const steps = b.steps.map((s) => /^w\d+$/i.test(s.args.window || '') || /^w\d+$/i.test(s.args.to_window || '') ? null : s); if (steps.includes(null)) throw new Error('It names a window by its number, which changes. Go on without saving, or make the script with the name of the window.');
    const script = this.library.save({ name: a.name || b.what, description: squash(a.description || b.what).slice(0, 200), params: [], steps, each: true, find: b.find, expect: b.expect, landing: b.landing, asks: b.asks }, TOOLS); b.name = script.name; b.saved = script.name; this.remember(b); this.keep(b);
    return `Saved as "${script.name}". The person can say "run the script ${script.name.replace(/_/g, ' ')}", type /${script.name}, or see, change and delete it in Settings, Scripts. For a schedule, use reminders with do_it and the text: Run the script "${script.name}".${b.find ? '' : ' It has no folder to look in, so give it the items each time in params_json as items.'}`;
  }
  // What a saved script made is not taken again the next time, when it still lies in the same folder.
  remember(b) { if (!b.find?.folder) return; const seen = new Set(this.data.seen[b.name] || []); for (const u of b.undo) for (const p of u.copy ? [u.copy, u.from] : u.to ? [u.to] : []) if (plain(p).startsWith(plain(b.find.folder))) seen.add(plain(p)); this.data.seen[b.name] = [...seen].slice(-3000); }
  async runSaved(script, params, c) {
    if (this.running) throw new Error('Another repeat is running.'); const open = this.list.findLast((b) => b.name === script.name && ['stopped', 'hand'].includes(b.state) && Date.now() - b.at < 864e5 && !b.find?.folder); if (open) throw new Error(`The last run of "${script.name}" is not finished: ${this.view(open).done} of ${open.items.length} are done. Use repeat_task go_on with id ${open.id}, or give_up first.`);
    let list; const given = params.items ?? null;
    if (given) { list = Array.isArray(given) ? given : JSON.parse(given); list = list.map((g) => g && typeof g === 'object' ? g : { item: g }); }
    else if (script.find?.times) list = Array.from({ length: Math.min(MOST, Number(params.times) || script.find.times) }, () => ({}));
    else if (script.find?.folder) { const seen = new Set(this.data.seen[script.name] || []); list = (await this.files.list(script.find)).files.filter((f) => !seen.has(plain(f.path))).map(({ at, size, ...f }) => f).slice(0, MOST); if (!list.length) return `There was nothing new to do for "${script.name.replace(/_/g, ' ')}".`; }
    else throw new Error(`The script "${script.name}" needs the list of items. Give them in params_json as {"items": [...]}.`);
    const items = list.map((v, i) => { const values = Object.fromEntries(Object.entries({ ...v, n: i + 1 }).map(([k, x]) => [k, String(x ?? '').slice(0, 3000)])); return { label: labelOf(values), values, state: 'todo' }; }); if (!items.length) throw new Error('The list is empty');
    const b = { id: this.data.next++, what: script.description, items, find: script.find, name: script.name, state: 'stopped', steps: script.steps, expect: script.expect, landing: script.landing, asks: script.asks || [], undo: [], theirs: true, fails: 0, at: Date.now() };
    for (const s of b.steps) if (!TOOLS.includes(s.tool)) throw new Error(`A script cannot use "${s.tool}"`); const miss = holes(b.steps).find((h) => items.some((i) => !(h in i.values))); if (miss) throw new Error(`Every item needs a value for "${miss}"`);
    if (b.steps.some((s) => s.tool === 'file_action' && s.args.action === 'bin') && !b.asks.some((q) => q.kind === 'batch')) b.asks.push({ action: 'Put "{{file}}" in the Recycle Bin', kind: 'batch' }); if (this.quiet(b)) this.aheadSaved(b); this.data.list.push(b); for (const i of this.list) if (i !== b && i.name === b.name && i.state !== 'done') i.state = 'off';
    try { await this.permission(b, b.items.filter((i) => i.state === 'todo'), c, false); } catch (e) { b.state = 'stopped'; b.why = 'you did not allow it'; this.keep(b); throw e.no ? Object.assign(e, { message: 'You did not allow it, so nothing was done.' }) : e; }
    return (await this.go(b, c)).split('\nIf this comes back')[0];
  }
  // In a run that nobody watches, one name that is taken does not hold up the others.
  aheadSaved(b) { for (const i of b.items) try { for (const s of this.filled(b, i)) this.files.target(s.args); } catch (e) { i.state = 'failed'; i.note = squash(e.message).slice(0, 240); } if (b.items.every((i) => i.state === 'failed')) throw new Error(`None of them can be done. ${b.items[0].label}: ${b.items[0].note}`); }
}
module.exports = { Repeats, inWords, swap, TOOLS, FILE_ACTIONS, HUMAN };
