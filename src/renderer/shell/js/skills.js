// Skills: everything Golem can follow, one row each. Adding one from a file, a folder or Claude Code, what of it works here, and the files its scripts made.
import { h, fill, icon, iconBtn, call, run, toast, toggle, row, badge, dialog, confirmBox, menu, markdown, empty, ago, plural, size } from './lib.js';
import { state, nav, scope } from './state.js';
import { addToBox, current } from './chat.js';
import { letter } from './plugin-connect.js';
const MAX = 40e6, GIVE = 50e6;
// Skills of plugins, without Golem's own habits, which have a page of their own.
const all = d => d.packs.filter(p => p.from !== 'golem').flatMap(p => [...p.skills, ...p.commands].map(s => ({ ...s, p, on: p.on && !p.shut.includes(s.id), alone: p.skills.length + p.commands.length === 1 && !p.services.length })));
const at = s => `skills/${s.p.id}/${s.id}`, starts = s => !s.auto || s.kind === 'command' ? 'Starts when you call it' : !s.hand ? 'Agents open it by themselves' : '';
const works = s => s.fit.level === 'works' ? badge('Works here', 'ok') : badge('Works in part', 'warn');
export const base64 = file => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('That file could not be read.')); r.readAsDataURL(file); });

// What works in Golem and what does not, in two lists next to each other.
const fits = s => h('div.fits', h('section', h('h3', 'Works in Golem'), h('ul', s.fit.yes.map(x => h('li', icon('check', 15), h('span', x))))), s.fit.no.length > 0 && h('section.no', h('h3', 'Does not work here'), h('ul', s.fit.no.map(x => h('li', icon('close', 15), h('span', x))))));
const closed = 'Its licence says that it is only for use with Claude. Golem does not decide that for you, so read the licence before you use it here.';

// ---- adding ----
// Shows everything about to be added, and adds it after one yes. list: what packs:open and its relatives give.
export async function addThese(list) {
  const one = list.length === 1 && list[0], shown = list.flatMap(p => [...p.skills, ...p.commands].map(s => ({ s, p }))); if (!shown.length) throw new Error('There is no skill in there.'); const odd = [...new Set(list.flatMap(p => p.odd))], left = [...new Set(list.flatMap(p => p.left))], single = shown.length === 1;
  const about = ({ s, p }) => { const head = [h('p.skill-about', s.about || 'No description.'), h('p.muted.small', [p.author && 'By ' + p.author, p.version && 'version ' + p.version, s.files > 0 && plural(s.files + 1, 'file')].filter(Boolean).join(' · ')), s.licence === 'closed' && h('div.callout', closed), s.compat && h('p.muted.small', 'Its author says it needs: ' + s.compat), fits(s)]; return single ? head : h('details.skill', h('summary', letter(s.title), h('div.grow', h('b', s.title), h('div.muted.small.two', s.about)), works(s)), h('div.skill-in', head)); };
  const again = one?.again, ok = await dialog({ title: single ? `${again ? 'Replace' : 'Add'} ${shown[0].s.title}?` : `Add ${plural(shown.length, 'skill')}?`, wide: true, body: [odd.length > 0 && h('div.callout.badtext', `Careful: ${odd.join(', ')} contains text that tries to change how Golem behaves. Only add this if you know who made it.`), h('div.scrollbox', shown.map(about), left.length > 0 && h('details.leftout', h('summary', `Left out (${left.length})`), h('ul.plainlist', left.map(x => h('li', x))))),
    h('p.muted.small', 'Only add skills from people you trust. Golem follows their instructions, but still asks you before it changes anything or runs a script.')], actions: [{ label: 'Cancel', value: false }, { label: again ? 'Replace' : 'Add', value: true, primary: true }] });
  if (!ok) return; let last; for (const p of list) last = await call('packs:install', { token: p.token }); toast(single ? `${shown[0].s.title} is ready.` : `${plural(shown.length, 'skill')} added.`); nav.go(single ? `plugins/skills/${last.id}/${shown[0].s.id}` : 'plugins/skills/');
}
// A whole plugin, with connections, keeps its own window.
const show = async (v, preview) => { if (v) await (v.services.length ? preview(v) : addThese([v])); };
const fromClaude = run(async () => {
  const found = await call('packs:claude'); if (!found.length) { await dialog({ title: 'No skills found', body: h('p', 'Claude Code has no skills of its own on this PC. Skills from the Claude app are kept in your account: there, open Customize, then Skills, open one and pick Download in its menu. Then add that file here.') }); return; }
  const picked = new Set(found.filter(x => !x.on).length === 1 ? [found.find(x => !x.on).name] : []), rows = found.map(x => h('label.item', h('input', { type: 'checkbox', checked: picked.has(x.name), 'aria-label': x.title, onchange: e => { if (e.target.checked) picked.add(x.name); else picked.delete(x.name); } }), h('div.grow', h('b', x.title), h('div.muted.small.two', x.about)), x.on && badge('Added before')));
  if (!await dialog({ title: 'Skills in Claude Code', wide: true, body: [h('p.muted', 'Pick the ones Golem should learn. Golem takes a copy, so nothing changes in Claude Code.'), h('div.scrollbox', rows)], actions: [{ label: 'Cancel', value: false }, { label: 'Look at them', value: true, primary: true }] }) || !picked.size) return;
  const list = []; for (const name of [...picked].slice(0, 30)) list.push(await call('packs:claude-open', { name })); await addThese(list);
});
const ways = preview => [{ label: 'A file or zip', icon: 'file', run: run(async () => show(await call('packs:pick', { folder: false }), preview)) }, { label: 'A folder', icon: 'projects', run: run(async () => show(await call('packs:pick', { folder: true }), preview)) }, { label: 'From Claude Code on this PC', icon: 'computer', run: fromClaude }, '-', { label: 'Write one yourself', icon: 'edit', run: () => nav.go('plugins/make/') }];
export const addButton = preview => h('button.btn.sm.primary', { onclick: e => menu(e.currentTarget, ways(preview)) }, icon('plus', 15), 'Add a skill');
// A file dropped anywhere on the page.
export function drops(el, preview) {
  let deep = 0; const files = e => [...e.dataTransfer?.types || []].includes('Files'), end = () => { deep = 0; el.classList.remove('dropping'); };
  el.addEventListener('dragenter', e => { if (files(e)) { deep++; el.classList.add('dropping'); } }); el.addEventListener('dragleave', e => { if (files(e) && --deep <= 0) end(); }); el.addEventListener('dragover', e => e.preventDefault());
  el.addEventListener('drop', run(async e => {
    e.preventDefault(); end(); const items = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()), got = [...e.dataTransfer.files]; if (!got.length) return; if (items.some(i => i?.isDirectory)) throw new Error('For a folder, press Add a skill and pick A folder.'); if (got.some(f => !/\.(zip|skill|plugin|md)$/i.test(f.name))) throw new Error('A skill is a .skill, .zip or .md file.'); if (got.some(f => f.size > MAX)) throw new Error('That file is too large to drop. Press Add a skill and pick it there.');
    const list = []; for (const f of got.slice(0, 20)) list.push(await call('packs:open', { name: f.name, data: await base64(f) })); if (list.length === 1) await show(list[0], preview); else await addThese(list);
  }));
}

// ---- the list ----
export function skillList(d, word, files, preview) {
  const list = all(d), hits = list.filter(s => !word || `${s.title} ${s.about} ${s.p.title}`.toLowerCase().includes(word)), own = d.packs.find(p => p.from === 'golem'), turn = s => run(async v => { await call('packs:skill', { id: s.p.id, skill: s.id, on: v }); });
  const line = s => h('div.skillrow', { class: s.on ? '' : 'off' }, h('button.open', { 'aria-label': 'Open ' + s.title, onclick: () => nav.go('plugins/' + at(s)) }, letter(s.title), h('div.grow', h('div.row', h('b', s.title), s.fit.level !== 'works' && works(s)), h('div.muted.small.two', s.about), h('div.muted.small.from', [!s.alone && 'From ' + s.p.title, starts(s)].filter(Boolean).join(' · ')))), toggle(s.on, turn(s), 'Use ' + s.title));
  return [hits.length ? h('div.skillrows', hits.map(line)) : list.length ? empty('No skill fits.') : h('div.firstskill', h('h2', 'Bring your skills from Claude'), h('p.muted', 'A skill teaches Golem how to do one thing your way. The files that work in Claude work here too, with Gemini, GitHub Copilot or the model on your PC.'), h('div.row', ways(preview).filter(w => w !== '-').slice(0, 3).map((w, i) => h('button.btn', { class: i ? '' : 'primary', onclick: w.run }, icon(w.icon, 15), w.label))), h('p.muted.small', 'To get one out of the Claude app: Customize, Skills, open the skill, then Download in its menu. You can also drop the file on this page.')),
    !word && files.length > 0 && h('section.group', h('h2', 'Files for skills'), h('p.muted.small', 'What scripts made and what you gave them. They stay on this PC until you delete them.'), fileRows(files)),
    !word && own && h('p.muted.small.ownline', `Golem also has ${own.skills.length} habits of its own. `, h('button.link', { onclick: () => nav.go('plugins/' + own.id) }, 'See them'))];
}
const fileRows = files => h('div', files.map(f => h('div.item', h('span.filebit', icon('file', 17)), h('div.grow', h('b', f.name), h('div.muted.small', [size(f.size), f.given ? 'you added it' : f.skill && 'made by ' + f.skill, ago(f.at)].filter(Boolean).join(' · '))), fileActs(f), iconBtn('trash', 'Delete ' + f.name, run(async () => { if (await confirmBox(`Delete ${f.name}?`, 'Golem forgets this file. A copy that you saved stays where it is.', 'Delete', true)) await call('skills:drop', { id: f.id }); })))));
const fileActs = f => h('div.row', h('button.btn.sm', { 'aria-label': 'Open ' + f.name, onclick: run(() => call('skills:open', { id: f.id })) }, 'Open'), h('button.btn.sm', { 'aria-label': 'Save ' + f.name, onclick: run(async () => { if (await call('skills:save', { id: f.id })) toast('Saved.'); }) }, 'Save'));
// The same files below the step in a conversation that made them.
export const madeFiles = files => h('div.madefiles', files.map(f => f.creation ? state.features.madeCard(f.creation) : h('div.madefile', h('span.made-ic', icon('file', 20)), h('span.grow', h('b', f.name), h('span.muted.small', size(f.size))), fileActs(f))));

// ---- one skill ----
export function skillPage(root, pack, sid) {
  const box = h('div.page.narrow'), sc = scope(); root.append(box);
  const load = async () => {
    const d = await call('plugins:state'), s = all(d).find(x => x.p.id === pack && x.id === sid); if (!box.isConnected) return; if (!s) { nav.go('plugins/skills/'); return; } const v = await call('packs:text', { id: pack, skill: sid }); if (!box.isConnected) return; const p = s.p, name = `/${pack === sid ? sid : `${pack}:${sid}`}`, scripts = new Map(s.fit.scripts.map(x => [x.file, x]));
    const file = f => { const x = scripts.get(f); return h('button.item.fileline', { onclick: run(async () => { const t = await call('packs:text', { id: pack, skill: sid, file: f }); await dialog({ title: f, wide: true, body: h('pre.filetext', t.text) }); }) }, h('span.filebit', icon(x ? 'command' : 'file', 16)), h('span.grow', f), x && h('span.muted.small', !x.can ? 'Does not run here' : x.packages.length ? 'Uses ' + x.packages.slice(0, 3).join(', ') : 'Script')); };
    const top = box.scrollTop, open = new Map([...box.querySelectorAll('details[data-k]')].map(x => [x.dataset.k, x.open])), files = [...v.files].sort((a, b) => scripts.has(b) - scripts.has(a) || a.split('/').length - b.split('/').length || a.localeCompare(b));
    fill(box, h('button.link.small', { onclick: () => nav.go('plugins/skills/') }, 'All skills'), h('div.page-head', h('div.row', letter(s.title), h('div', h('h1', s.title), h('p.muted.small', [p.author && 'By ' + p.author, p.version && 'version ' + p.version, !s.alone && 'from ' + p.title, 'added ' + ago(p.added)].filter(Boolean).join(' · ')))), h('div.row', s.hand && h('button.btn.sm.primary', { disabled: !s.on, onclick: () => nav.draft(name + ' ') }, 'Try it'))),
      h('p.skill-about', s.about), s.licence === 'closed' && h('div.callout', closed),
      h('section.group', row('Use this skill', s.on ? s.hand && s.auto && s.kind !== 'command' ? ['Golem and your agents open it when it fits. You can also type ', h('code', name), ' in a chat.'] : s.hand ? ['It starts when you type ', h('code', name), ' in a chat.'] : 'Golem and your agents open it when it fits.' : 'Off, so nobody sees it', toggle(s.on, run(async on => { await call('packs:skill', { id: pack, skill: sid, on }); }), 'Use this skill'))),
      h('section.group', fits(s), s.compat && h('p.muted.small', 'Its author says it needs: ' + s.compat)),
      h('details.group.fold', { data: { k: 'text' } }, h('summary', h('h2', 'Its instructions')), h('div.instructions', markdown(v.text.replace(/\[([^\]\n]+)\]\((?!https?:)[^)\s]+\)/g, '$1')))),
      files.length > 0 && h('details.group.fold', { data: { k: 'files' } }, h('summary', h('h2', `Its files (${files.length})`)), h('div.scrollbox', files.slice(0, 300).map(file), files.length > 300 && h('p.muted.small.pad', `${files.length - 300} more`))),
      h('div.row.wrap.packacts', s.alone ? [h('button.btn.sm', { onclick: run(async () => { if (await call('packs:export', { id: pack })) toast('Saved.'); }) }, icon('download', 15), 'Save as file'), h('button.btn.sm.danger', { onclick: run(async () => { if (!await confirmBox(`Remove ${s.title}?`, 'Golem and your agents no longer have it. Files that it made stay.', 'Remove', true)) return; await call('packs:remove', { id: pack }); toast('Removed.'); nav.go('plugins/skills/'); }) }, 'Remove skill')] : h('button.btn.sm', { onclick: () => nav.go('plugins/' + pack) }, `Open ${p.title}`)));
    for (const x of box.querySelectorAll('details[data-k]')) if (open.has(x.dataset.k)) x.open = open.get(x.dataset.k); box.scrollTop = top;
  }; run(load)(); sc.on('plugins', run(load)); return () => sc.end();
}

// ---- a file for a skill, from the message box ----
let some = false; const look = () => call('plugins:state').then(d => { some = d.packs.some(p => p.from !== 'golem' && p.skills.length); }).catch(() => {});
export function installSkills(on) {
  look(); on('plugins', look); state.features.madeFiles = madeFiles;
  (state.features.addMenu ||= []).push(() => some && { label: 'Add a file for a skill', icon: 'file', run: () => { const f = h('input', { type: 'file', multiple: true, hidden: true, 'aria-label': 'File for a skill', onchange: run(async () => { const got = [...f.files]; f.remove(); for (const x of got.slice(0, 10)) { if (x.size > GIVE) throw new Error('A file for a skill can be up to 50 MB.'); const r = await call('skills:give', { name: x.name, data: await base64(x), ...(current.isPrivate ? { private: true } : {}) }); addToBox(`[File for a skill: ${r.name}, id ${r.id}]`); } }) }); document.body.append(f); f.click(); } });
}
