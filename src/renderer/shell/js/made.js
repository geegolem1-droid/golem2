// What the agents made, wherever it shows: the card in a chat, the small links in the Group Chat and in projects, and the page with all of it.
// The main part keeps the record; here is only what the window knows of it right now.
import { h, fill, icon, call, run, toast, page, empty, ago, plural, dayName, ymd, select, confirmBox } from './lib.js';
import { state, on, nav, scope, emit } from './state.js';
import { visit } from './viewer.js';
// kind: picture, name, name of many
export const KINDS = { page: ['computer', 'Web page', 'Web pages and games'], document: ['file', 'Document', 'Documents'], code: ['command', 'Code', 'Code'], picture: ['image', 'Picture', 'Pictures'], photo: ['image', 'Photo', 'Photos'], video: ['film', 'Video', 'Videos'], model: ['cube', '3D model', '3D models'], note: ['edit', 'Note', 'Notes'], saved: ['knowledge', 'Saved page', 'Saved pages'], research: ['research', 'Research', 'Research'], email: ['mail', 'Email draft', 'Email drafts'], plan: ['planner', 'Plan', 'Plans and events'], online: ['external', 'Online', 'Made in other services'], plugin: ['plugin', 'Plugin', 'Plugins'], update: ['branch', 'Update request', 'Updates to Golem'], result: ['projects', 'Project result', 'Project results'] };
const LANG = { js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', py: 'Python', html: 'HTML', css: 'CSS', json: 'JSON', cpp: 'C++', csharp: 'C#', cs: 'C#', php: 'PHP', sql: 'SQL', sh: 'Shell', bash: 'Shell' };
export const kindName = c => c.kind === 'code' && c.language ? LANG[c.language] || c.language[0].toUpperCase() + c.language.slice(1) : KINDS[c.kind]?.[1] || 'Something';
const pic = c => KINDS[c.kind]?.[0] || 'creations', nameOf = id => id === 'you' ? 'you' : id === 'golem' ? 'High John' : [...state.team.agents, ...(state.team.staff || [])].find(a => a.id === id)?.name || 'an agent that was removed';

// ---- what the window knows ----
let all = null, asking = null, timer = null; const byId = new Map(), asked = new Set();
const take = list => { all = list; byId.clear(); asked.clear(); for (const r of list) byId.set(r.id, r); emit('made-shown', all); return all; };
export const need = () => asking ||= call('made:list').then(take).catch(e => { asking = null; throw e; });
on('made', () => { if (!asking) return; clearTimeout(timer); timer = setTimeout(() => { asking = null; need().catch(() => {}); }, 80); });
on('locked', () => { all = asking = null; byId.clear(); });
// Things that are on no list, such as those of a private chat: asked for once, many at a time.
let soon = null; const look = id => { if (asked.has(id)) return; asked.add(id); soon ||= setTimeout(async () => { soon = null; const ids = [...asked].filter(x => !byId.has(x)).slice(0, 200); if (!ids.length) return; try { for (const r of await call('made:look', { ids })) byId.set(r.id, r); emit('made-shown', all); } catch { /* it still opens, and says so then */ } }, 30); };

// Opens one thing where it belongs. beside: a creation goes next to what is open now, when there is room for it.
export async function openMade(m, { beside = false } = {}) {
  let now = null; try { [now] = await call('made:look', { ids: [m.id] }); } catch (e) { toast(e.message, { bad: true }); return; }
  if (now?.gone && m.open?.startsWith('web:')) now = { ...m }; if (!now || now.gone || !now.open) { byId.set(m.id, { ...m, gone: true }); emit('made-shown', all); toast(`"${m.title}" was deleted.`, { bad: true, sound: '' }); return; }
  document.querySelector('dialog[open]')?.close(); if (now.open.startsWith('web:')) { visit(now.open.slice(4)); return; } if (now.type === 'creation') { state.features.openCreation(now.ref, { beside }); return; } nav.go(now.open);
}
// Keeps a card or link right for as long as it is on the screen.
function live(el, m, draw) {
  const now = () => { const r = byId.get(m.id); if (!r && all) look(m.id); return r; }, offs = [on('made-shown', () => { if (el.isConnected) draw(now()); else for (const x of offs) x(); })]; draw(now()); if (!all) need().catch(() => {}); return el;
}
// Calls back when a thing turns out to be deleted.
export const whenGone = (el, m, fn) => live(el, m, r => { if (r?.gone) fn(); });
const words = (m, r) => r?.gone ? 'Deleted' : [kindName(r || m), m.type === 'creation' && m.version > 1 && `Version ${m.version}`, r?.state].filter(Boolean).join(' · ');
// A card in a chat, for anything that is not a creation. Those have a card of their own in creations.js.
export function thingCard(m) {
  const say = h('span.muted.small'), go = h('span.muted.small', 'Open'), name = h('b', m.title), el = h('button.madecard', { onclick: () => openMade(m) }, h('span.made-ic', icon(pic(m), 20)), h('span.grow', name, say), go);
  return h('div.madebit', live(el, m, r => { name.textContent = r?.title || m.title; say.textContent = words(m, r); go.textContent = r?.gone ? '' : 'Open'; el.classList.toggle('gone', !!r?.gone); }));
}
// Small links to things, under a message of the Group Chat or a task.
export function madeLinks(list, { beside = true } = {}) {
  return list?.length > 0 && h('div.madelinks', { 'aria-label': 'Made here' }, list.map(m => { const say = h('span.muted'), name = h('b', m.title), el = h('button.madelink', { onclick: () => openMade(m, { beside }) }, icon(pic(m), 15), name, say); return live(el, m, r => { name.textContent = r?.title || m.title; el.title = r?.gone ? 'This was deleted.' : `Open ${r?.title || m.title}`; say.textContent = words(m, r); el.classList.toggle('gone', !!r?.gone); }); }));
}

// ---- the page ----
const kept = { words: '', kind: '', who: '', project: '' }; // stays as it was when the owner comes back from one of them
export function madeView(root, { tools }) {
  const sc = scope(), out = h('div'), bar = h('div.row.made-tools'); let shown = 60, gone = false;
  const find = h('input.input', { type: 'search', placeholder: 'Find something', 'aria-label': 'Find something', value: kept.words, oninput: () => { kept.words = find.value; shown = 60; draw(); } }), filters = h('div.row.made-filters');
  bar.append(find, filters); root.append(page('Creations', 'Everything your agents made for you, newest first.', bar, out)); root.querySelector('.page-head').append(h('div.row', ...tools));
  const pickers = () => {
    const there = all.filter(r => !r.gone), whos = new Set(there.map(r => r.who)), teams = [['dept:development', 'Titan and the Development team', 'development'], ['dept:productivity', 'Apollo and the Productivity team', 'productivity']].filter(t => state.team.agents.some(a => a.dept === t[2] && whos.has(a.id))).map(t => t.slice(0, 2)), projects = new Map(there.filter(r => r.from?.project).map(r => [r.project, r.from.label])); for (const r of there) if (r.type === 'project') projects.set(r.project, r.title);
    const set = (key, first, options) => { if (kept[key] && !options.some(o => o[0] === kept[key])) kept[key] = ''; return options.length > 1 || kept[key] ? select(kept[key], [['', first], ...options], v => { kept[key] = v; shown = 60; draw(); }, first) : null; };
    fill(filters, set('kind', 'Every kind', Object.keys(KINDS).filter(k => there.some(r => r.kind === k)).map(k => [k, KINDS[k][2]])), set('who', 'By anyone', [...teams, ...[...whos].map(w => [w, w === 'you' ? 'You' : nameOf(w)]).sort((a, b) => a[1].localeCompare(b[1]))]), set('project', 'Every project', [...projects].sort((a, b) => a[1].localeCompare(b[1]))));
  };
  const fits = r => { const q = kept.words.toLowerCase().split(/\s+/).filter(Boolean), dept = kept.who.startsWith('dept:') && kept.who.slice(5); return (!kept.kind || r.kind === kept.kind) && (!kept.who || (dept ? state.team.agents.find(a => a.id === r.who)?.dept === dept : r.who === kept.who)) && (!kept.project || r.project === kept.project) && q.every(w => `${r.title} ${kindName(r)} ${nameOf(r.who)} ${r.from?.label || ''}`.toLowerCase().includes(w)); };
  const line = r => h('div.madeline', { class: r.gone ? 'gone' : '', data: { id: r.id } },
    h('button.madeline-main', { disabled: r.gone, onclick: () => openMade(r) }, h('span.made-ic', icon(pic(r), 20), r.poster && h('img', { src: '/_blob/' + r.poster, alt: '', loading: 'lazy', onerror: e => e.target.remove() })), h('span.grow', h('b', r.title), h('span.muted.small', [r.gone ? 'Deleted' : kindName(r), r.version > 1 && plural(r.version, 'version'), `by ${nameOf(r.who)}`, r.state, r.hidden && 'from a private chat, not saved'].filter(Boolean).join(' · ')))),
    r.from ? h('button.madeline-from', { title: `Go to where it was made: ${r.from.label}`, onclick: () => nav.go(r.from.to) }, icon(r.from.project ? 'projects' : 'chats', 14), h('span', r.from.label)) : h('span.madeline-from.muted', r.lost ? 'Its chat is deleted' : ''), h('time.muted.small', { dateTime: r.t }, ago(r.t)));
  const draw = () => {
    if (!all || !out.isConnected) return; pickers(); const hits = all.filter(r => !r.gone && fits(r)), lost = all.filter(r => r.gone), any = Object.values(kept).some(Boolean); let day = '';
    const head = r => { const d = ymd(new Date(r.t)), n = d === day ? null : h('h2.madeday', dayName(d)); day = d; return n; };
    fill(out, hits.length ? hits.slice(0, shown).flatMap(r => [head(r), line(r)]).filter(Boolean) : all.length > lost.length && any ? h('div.empty', h('p', 'Nothing fits that.'), h('button.btn', { onclick: () => { Object.assign(kept, { words: '', kind: '', who: '', project: '' }); find.value = ''; draw(); } }, 'Show everything')) : empty('Nothing yet. Ask Titan or High John to make something, such as "make me a page that quizzes me on Spanish verbs". It is linked in the chat and shows up here.'),
      hits.length > shown && h('button.btn.more', { onclick: () => { shown += 60; draw(); } }, 'Show more'),
      lost.length > 0 && h('div.madelost', h('button.link.small', { 'aria-expanded': String(gone), onclick: () => { gone = !gone; draw(); } }, gone ? 'Hide what was deleted' : `${plural(lost.length, 'thing')} that ${lost.length === 1 ? 'was' : 'were'} made before ${lost.length === 1 ? 'is' : 'are'} deleted now`), gone && [lost.map(line), h('button.btn.sm', { onclick: run(async () => { if (await confirmBox('Take these names off the list?', 'The things themselves are deleted already. Their links in the chats keep saying so.', 'Take them off', true)) { gone = false; await call('made:tidy'); } }) }, 'Take them off the list')]));
  };
  need().then(draw).catch(e => fill(out, empty(e.message))); sc.on('made-shown', draw); sc.on('team', draw); return () => sc.end();
}
