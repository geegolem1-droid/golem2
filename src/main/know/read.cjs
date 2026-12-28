'use strict';
// Reads what Golem is made of out of its own code: the menu, every page and setting, the files and what each is for. Nothing here is written by hand
// and nothing is kept, so it always fits the version that runs. When a part cannot be read, only that part is missing (`missed` names it, and a test fails).
const vm = require('node:vm'), { describe } = require('../workshop/map.cjs'), { files, text } = require('../crew/code.cjs');
const JS = 'src/renderer/shell/js/', STR = String.raw`'((?:[^'\\\n]|\\.)*)'`, say = t => t.replace(/\\(.)/g, '$1');
// The list or object behind a name, such as `const TOOLS = [...]`. Only plain values: it runs in an empty room with nothing to reach.
// room: other values that it names.
function value(code, name, room = {}) {
  const at = new RegExp(`(?:^|[\\s,;])${name} = (?=[[{])`, 'm').exec(code); if (!at) throw new Error(name + ' is not there'); const from = at.index + at[0].length; let deep = 0, quote = '', i = from;
  for (; i < code.length; i++) { const c = code[i]; if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; } if (c === '\'' || c === '"' || c === '`') quote = c; else if (c === '/' && code[i + 1] === '/') { i = code.indexOf('\n', i); if (i < 0) break; } else if ('[{('.includes(c)) deep++; else if (']})'.includes(c) && --deep === 0) break; }
  return JSON.parse(vm.runInNewContext(`JSON.stringify((${code.slice(from, i + 1)}))`, { ...room }, { timeout: 300 }));
}
const all = (code, rx) => [...code.matchAll(rx)];
// Where something in a file belongs: the last page or settings page that starts before it.
function places(code) { const marks = [...all(code, /\bDRAW\.(\w+) =/g).map(m => [m.index, 'settings/' + m[1]]), ...all(code, /\baddSection\('([\w-]+)'/g).map(m => [m.index, 'settings/' + m[1]])].sort((a, b) => a[0] - b[0]); return at => marks.findLast(m => m[0] <= at)?.[1] || (marks.length === 1 ? marks[0][1] : ''); }

function readWindow(missed = []) {
  const out = [], shell = files().filter(f => f.startsWith(JS)), app = text(JS + 'app.js'), settings = text(JS + 'settings.js'), get = (code, name, or, room) => { try { return value(code, name, room); } catch (e) { missed.push(`${name}: ${e.message}`); return or; } };
  const rail = get(app, 'RAIL', []), school = get(app, 'SCHOOL', []), tools = get(app, 'TOOLS', []), more = get(app, 'MORE', []), home = get(app, 'HOME', {}, { SCHOOL: school, TOOLS: tools }), sections = get(settings, 'SECTIONS', []), systems = get(settings, 'SYSTEMS', []), extra = get(settings, 'PAGES', {}), about = get(settings, 'ABOUT', {}), list = get(text(JS + 'settings-list.js'), 'SETTINGS', []);
  // Which file draws which page, and the line a page has under its name.
  const view = {}, title = {}; for (const f of shell) { const t = text(f); for (const m of all(t, /\baddView\('([\w-]+)'/g)) view[m[1]] = f; for (const m of all(t, /\baddSection\('([\w-]+)', '([^']+)'/g)) { view['settings/' + m[1]] = f; if (!sections.some(s => s[0] === m[1])) sections.push([m[1], m[2]]); } for (const m of all(t, new RegExp(`\\bpage\\(${STR}, ${STR}`, 'g'))) if (m[2]) (title[f] ||= []).push([say(m[1]), say(m[2])]); }
  view.chat ||= JS + 'chat.js'; view.settings ||= JS + 'settings.js'; view.knowledge ||= JS + 'knowledge.js'; for (const [id] of sections) view['settings/' + id] ||= JS + 'settings.js';
  const drawn = {}; for (const f of Object.values(view)) drawn[f] = (drawn[f] || 0) + 1;
  const under = (to, label) => { const f = view[to] || view[to.split('/')[0]], l = title[f] || []; return (l.find(x => x[0] === label) || (l.length === 1 && drawn[f] === 1 && !to.includes('/') && l[0]) || [])[1] || ''; }, where = new Map(), add = (to, path, label, words = '', info = '') => { if (where.has(to) && where.get(to).label === label) return; if (!where.has(to)) where.set(to, { path, label }); out.push({ k: 'page', n: label, w: path, t: [(info || under(to, label)).replace(/([^.!?])$/, '$1.'), view[to] || view[to.split('/')[0]] ? `Its file: ${(view[to] || view[to.split('/')[0]]).slice(JS.length)}.` : ''].filter(Boolean).join(' '), s: words }); };
  const name = Object.fromEntries(rail.map(r => [r[0], r[1]]));
  for (const [id, label, , to] of rail) add(to || id, 'main menu on the left', label, '', to ? '' : `Opens ${(id === 'school' ? school : tools).filter(Boolean).map(x => x[1]).join(', ')}.`);
  for (const [id, label] of school.filter(Boolean)) add(id, `${name.school || 'School'} > ${label}`, label); for (const [id, label] of tools) add(id, `${name.tools || 'Tools'} > ${label}`, label);
  // The lists beside the menu: each has the name of its section, and links in it.
  const lists = app.slice(app.indexOf('const LISTS = {')), heads = all(lists, /^ {2}(\w+)\(\) \{/gm).filter(m => name[m[1]]); heads.forEach((m, i) => { for (const l of all(lists.slice(m.index, heads[i + 1]?.index ?? lists.indexOf('\n};')), new RegExp(`\\blink\\('([\\w/-]+)', ${STR}`, 'g'))) if (say(l[2]) !== name[m[1]]) add(l[1], `${name[m[1]]} > ${say(l[2])}`, say(l[2])); for (const l of all(lists.slice(m.index, heads[i + 1]?.index ?? lists.indexOf('\n};')), /\[\['([\w/-]+)', '([^']+)'\], \['([\w/-]+)', '([^']+)'\]\]/g)) { add(l[1], `${name[m[1]]} > ${l[2]}`, l[2]); add(l[3], `${name[m[1]]} > ${l[4]}`, l[4]); } });
  for (const f of shell) if (f !== JS + 'app.js') for (const l of all(text(f), new RegExp(`\\blink\\('([\\w/-]+)', ${STR}`, 'g'))) { const top = l[1].split('/')[0]; if (name[home[top]] && (!where.has(l[1]) || l[1] === top)) add(l[1], `${where.get(top)?.path || name[home[top]]} > ${say(l[2])}`, say(l[2])); }
  for (const g of systems) out.push({ k: 'page', n: g.label, w: name.systems || 'Systems', t: `Opens ${g.pages.map(p => extra[p]?.[1] || sections.find(s => s[0] === p)?.[1] || p).join(', ')}.`, s: g.about });
  const group = {}; for (const g of systems) for (const p of g.pages) { const [to, label] = extra[p] || ['settings/' + p, sections.find(s => s[0] === p)?.[1] || p]; group[to] = `${name.systems || 'Systems'} > ${g.label} > ${label}`; add(to, group[to], label, g.about, about[p] || ''); }
  for (const [, label, , to] of more) add(to, group[to] || where.get(to)?.path || where.get(to.split('/')[0])?.path || `${name[home[to.split('/')[0]]] || ''}, or by its name in the search bar, Ctrl+K`.replace(/^, or /, ''), label);
  // Settings: the list that the search bar uses, with the line that stands under each one on its page.
  const lines = new Map(), used = new Set(), byFile = Object.fromEntries(Object.entries(view).filter(([k]) => !k.startsWith('settings/')).map(([k, f]) => [f, k]));
  // A part without a page of its own stands where the file that uses it puts it.
  const spotOf = (f, seen = new Set()) => { if (byFile[f]) return byFile[f]; seen.add(f); const short = f.slice(JS.length); for (const g of shell) { const t = text(g), m = new RegExp(`import \\{([^}]+)\\} from '\\./${short.replace('.', '\\.')}'`).exec(t); if (!m || seen.has(g)) continue; for (const x of m[1].split(',')) { const i = t.indexOf(x.trim().split(/ as /).at(-1) + '(', m.index + m[0].length), s = i > 0 && (places(t)(i) || (g !== JS + 'app.js' && g !== JS + 'features.js' && spotOf(g, seen))); if (s) return s; } } return ''; };
  for (const f of shell) { const t = text(f), at = places(t); for (const m of all(t, new RegExp(`\\brow\\(${STR}, (?:(?:st|state|s|p)[\\w.?!]* \\? )?${STR}(?: : ${STR})?`, 'g'))) { const spot = at(m.index) || (f === JS + 'locker.js' ? 'locker' : spotOf(f)); lines.set(spot + '|' + say(m[1]), { spot, label: say(m[1]), info: [m[2], m[3]].filter(Boolean).map(say).join('. ') }); } }
  for (const [id, label, words] of list) { const to = 'settings/' + id, l = lines.get(to + '|' + label); used.add(to + '|' + label); if (sections.some(s => s[0] === id && s[1] === label) && !l) continue; out.push({ k: 'setting', n: label, w: group[to] || to, t: l?.info || '', s: words, id }); }
  for (const [key, l] of lines) if (!used.has(key) && l.label.length > 2 && !(l.spot === 'urc' && !l.info)) out.push({ k: 'setting', n: l.label, w: l.spot === 'locker' ? `${where.get('group/agents')?.path || 'Lockers'}, then the agent` : group[l.spot] || where.get(l.spot)?.path || l.spot, t: l.info }); return out;
}

// Anansi's own settings page: each line with the hint under it.
function readAnansi() {
  let page = ''; try { page = text('anansi/ui/settings.html'); } catch { return []; } const out = [], clean = t => t.replace(/<(?:select|textarea|button)[\s\S]*?<\/(?:select|textarea|button)>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); let group = '';
  for (const m of all(page, /<h2>([\s\S]*?)<\/h2>|<(?:label|div class="row")[^>]*>([\s\S]*?)<\/(?:label|div)>|<p class="hint"[^>]*>([\s\S]*?)<\/p>/g)) { if (m[1]) group = clean(m[1]); else if (m[2]) { const n = clean(m[2]).slice(0, 90); if (n.length > 2) out.push({ k: 'setting', n: `Anansi: ${n}`, w: `Anansi's own settings > ${group}`, t: '' }); } else if (m[3] && out.length && clean(m[3])) out.at(-1).t = (out.at(-1).t + ' ' + clean(m[3])).trim().slice(0, 500); } return out;
}

// Every file: what it says about itself at the top, what is in it, which channels of the window it answers, and what it needs.
function readFiles() {
  return files().map(f => { const t = text(f), d = describe(f, t), head = []; for (const l of t.slice(0, 3000).replace(/^\s*(?:'use strict';|#!.*)\s*/, '').split('\n')) { const m = /^\s*(?:\/\/|\/\*|\*|#)\s?(.*?)(?:\*\/)?\s*$/.exec(l); if (!m) break; head.push(m[1]); }
    const channels = [...new Set(all(t, /\bon\('([a-z][\w-]*:[\w-]+)'/g).map(m => m[1]))], tools = all(t, /\badd\(\{ id: '([a-z][a-z0-9_-]+)', title: '([^']+)'/g).map(m => m[1]), needs = [...new Set(all(t, /(?:require\(|from )'\.{1,2}\/([^']+)'/g).map(m => m[1].split('/').at(-1).replace(/\.c?js$/, '')))];
    return { k: 'file', n: f, w: '', t: [head.join(' ').replace(/\s+/g, ' ').slice(0, 420), d.pages.length && `Pages: ${d.pages.join(', ')}.`, d.names.length && `Has ${d.names.join(', ')}.`, channels.length && `Answers the window on ${channels.slice(0, 14).join(', ')}.`, tools.length && `Tools and checks: ${tools.slice(0, 10).join(', ')}.`, needs.length && `Needs ${needs.slice(0, 10).join(', ')}.`].filter(Boolean).join(' ') || `${Math.ceil(t.length / 1024)} KB.`, s: d.names.join(' ').replace(/([a-z])([A-Z])/g, '$1 $2') }; });
}
// A document with headings. rows: a table with a folder in its first column becomes one row for each line.
function sections(md, k, { deep = 4, prefix = '' } = {}) {
  const out = [], LEAD = /^(?:- )?\*\*([^*\n]{3,60}):\*\* (.+)$/; for (const s of String(md).replace(/\r/g, '').replace(/```mermaid[\s\S]*?```/g, '').split(new RegExp(`^(?=#{2,${deep}} )`, 'm')).slice(1)) {
    const [head, ...rest] = s.split('\n'), n = prefix + head.replace(/^#+ /, ''), lines = [], own = [], named = []; for (const l of rest) { const m = /^\| (`[^|]+`) \| (.+) \|\s*$/.exec(l); if (m) own.push([m[1].replace(/`/g, ''), m[2]]); else { const p = k === 'guide' && rest.length > 3 && LEAD.exec(l); if (p) named.push([p[1], p[2]]); lines.push(l); } }
    const clean = t => t.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim(), body = clean(lines.join('\n').replace(/^\|[ -|]*\|\s*$/gm, '')); if (body.replace(/\|.*\|/g, '').trim().length > 20 || (body && !own.length)) out.push({ k, n, w: '', t: body }); for (const [a, b] of own) out.push({ k, n: a, w: '', t: clean(b) }); for (const [a, b] of named) out.push({ k, n: a, w: 'User guide, ' + n, t: clean(b) }); // a paragraph with a name of its own is also found by that name
  } return out;
}
module.exports = { readWindow, readAnansi, readFiles, sections, value };
