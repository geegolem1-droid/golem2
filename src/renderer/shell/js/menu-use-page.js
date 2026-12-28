// Systems, Menu use: how often each tab and each entry of its menu was opened, the most used first. menu-use.js does the counting.
import { h, fill, icon, call, run, ago, plural } from './lib.js';
import { addSection } from './settings.js';
let menuOf = () => [], view = 'tabs'; export const menuFrom = fn => { menuOf = fn; };
const times = n => n.toLocaleString('en-US');
async function page(root) {
  await null; const { since, items } = await call('menu-use:get'); // the opening of this very page is in it too
  const of = key => items[key] || { n: 0, by: 0, last: '' }, tabs = menuOf().map((t, i) => ({ ...t, i, ...of(t.id), items: t.items.map((x, k) => ({ ...x, icon: x.icon || t.icon, tab: t.label, i: k, ...of(`${t.id}|${x.key}`) })) }));
  const most = (a, b) => b.n - a.n || a.i - b.i, all = tabs.flatMap(t => t.items), out = h('div'), day = new Date(since).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const line = (x, top, where) => { const bar = h('div.usebar', { 'aria-hidden': 'true' }, h('i')); bar.firstChild.style.width = x.n / Math.max(1, top) * 100 + '%';
    return h('li.use-line', { data: { key: x.key || x.id } }, icon(x.icon, 17), h('div', h('span', x.many || x.label, where && h('span.muted.small', ' ' + where)), h('div.muted.small', x.last ? 'Last opened ' + ago(x.last).replace(/^Yes/, 'yes') : '', x.by > 0 && `${x.last ? ' · ' : ''}${times(x.by)} with ${x.under || 'the tab'}`)), bar, h('b', { 'aria-label': plural(x.n, 'time') }, times(x.n))); };
  const where = x => x.under ? 'in ' + x.under : '', none = (title, t) => { const rest = t.items.filter(x => !x.n); return rest.length > 0 && h('p.muted.small.use-none', h('b', title + ': '), rest.map(x => (x.many || x.label) + (x.under ? ` (${x.under})` : '')).join(', ')); };
  const byTab = () => { const top = Math.max(...tabs.map(t => t.n)), max = Math.max(...all.map(x => x.n)); return [...tabs].sort(most).map(t => { const used = t.items.filter(x => x.n).sort(most); return h('section.use-tab', { data: { tab: t.id } }, h('ul', { class: 'use-top', 'aria-label': 'Tab' }, line(t, top)), used.length > 0 && h('ul', { 'aria-label': 'In ' + t.label }, used.map(x => line(x, max, where(x)))), none('Not opened yet', t)); }); };
  const together = () => { const used = all.filter(x => x.n).sort((a, b) => b.n - a.n), max = used[0]?.n; return [used.length ? h('ul', { 'aria-label': 'Every menu entry' }, used.map(x => line(x, max, `in ${x.tab}${x.under ? ', ' + x.under : ''}`))) : h('p.muted', 'Nothing yet. Open something from a menu, and it shows up here.'), all.some(x => !x.n) && h('section.group', h('h2', 'Not opened yet'), tabs.map(t => none(t.label, t)))]; };
  const seg = h('div.seg', { role: 'group', 'aria-label': 'Order' }), draw = () => { fill(seg, [['tabs', 'By tab'], ['all', 'All menus']].map(([id, label]) => h('button', { 'data-go': '', class: view === id ? 'on' : '', 'aria-pressed': String(view === id), onclick: () => { view = id; draw(); } }, label))); fill(out, view === 'all' ? together() : byTab()); };
  root.append(h('section.group', h('h2', 'Times opened'), h('p.muted', `Counted since ${day}, the most used first. Opens from before that are not known.`), h('div.row.use-pick', seg)), out,
    h('p.muted.small.use-note', 'A click, a key or a search result counts as one. Going back, Golem\'s start page and what an agent opens do not count. "With the tab" means it came up because you opened the tab, not because you picked it. The numbers stay on this PC, and counting uses no AI.')); draw();
}
export function installMenuUse() { addSection('menu-use', 'Menu use', 'grades', root => run(page)(root)); }
