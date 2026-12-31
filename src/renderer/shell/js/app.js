// The window: the sections on the left, the list next to them, the bar at the top, moving around, shortcuts and the lock.
import { frozen, frost, unfreeze, note as frozenNote } from './freeze.js'; // first: it holds back clicks and keys before anything else sees them
import { h, fill, icon, iconBtn, call, run, toast, menu, effects, $ } from './lib.js';
import { state, on, emit, nav } from './state.js';
import * as chat from './chat.js';
import * as panel from './panel.js';
import { settingsView, removeOld, SYSTEMS, sectionOf } from './settings.js';
import { knowledgeView } from './knowledge.js';
import { setupView } from './setup.js';
import { installFeatures } from './features.js';
import { openSearch, searchView, tabsFrom } from './finder.js';
import { compose as message, contact } from './team.js';
import { compose as email, FOLDERS, MORE as MORE_MAIL } from './mail.js';
import { editLabel } from './mail-tools.js';
import { groupList, loadGroups } from './groupchat.js';
import { productivityList } from './productivity.js';
import { calendarSide } from './calendar.js';
import { driveSide } from './drive.js';
import { startSky } from './sky.js';
import { arm, armed, cover, shower } from './shower.js';
import { armSong, startSong } from './song.js';
import { startGlass, setGlass, refreshGlass } from './glass.js';
import { voiceState, wakeOffForGood } from './voice.js';
import { offline } from './need.js';
import { netButton } from './offline.js';
import { mark, markInner, drawn, menuNow, pressed, opened, countOne, whole } from './menu-use.js';
import { menuFrom } from './menu-use-page.js';

const VIEWS = { chat: chat.chatView, search: searchView, settings: settingsView, knowledge: knowledgeView };
// Other parts of Golem add their own page with this.
export const addView = (id, view) => { VIEWS[id] = view; };
// The sections: id, name, picture and the page that opens. A new one goes in its place here and into HOME below. Athena and Systems stay at the foot.
const RAIL = [['home', 'Home', 'home', 'home'], ['chats', 'Chats', 'chats', 'chat'], ['school', 'School', 'school', ''], ['email', 'Email', 'mail', 'inbox'], ['messages', 'Messages', 'messages', 'messages'], ['drive', 'Drive', 'drive', 'drive'], ['calendar', 'Calendar', 'calendar', 'calendar'], ['agents', 'Agents', 'team', 'team'], ['browser', 'Browser', 'research', 'browser'], ['tools', 'Tools', 'modules', ''], ['calls', 'Calls', 'mic', 'call'], ['anansi', 'Athena', 'eye', 'anansi'], ['systems', 'Systems', 'settings', 'settings']];
// Only there while its switch in Systems, Browser is on. It stays out of RAIL, so the search, Menu use and High John do not list it.
const X = ['x', 'X', 'xcom', 'x'], railNow = () => state.prefs.xTab ? RAIL.flatMap(r => r[0] === 'browser' ? [r, X] : [r]) : RAIL;
const SCHOOL = [['planner', 'Planner', 'planner'], ['briefing', 'Briefing', 'speaker'], null, ['school', 'School', 'school'], ['notes', 'Notes', 'notes'], ['canvas', 'Canvas', 'computer'], ['grades', 'Grades', 'grades'], null, ['recruiting', 'Recruiting', 'recruiting']];
const TOOLS = [['knowledge', 'Knowledge', 'knowledge'], ['automations', 'Automations', 'automations'], ['research', 'Research', 'research'], ['invest', 'Investments', 'invest'], ['studio', 'Studio', 'film'], ['computer', 'Computer', 'computer']];
const PAGES = [...SCHOOL.filter(Boolean), ...TOOLS];
const HOME = { home: 'home', call: 'calls', anansi: 'anansi', settings: 'systems', plugins: 'systems', usage: 'systems', ...Object.fromEntries(SCHOOL.filter(Boolean).map(m => [m[0], 'school'])), ...Object.fromEntries(TOOLS.map(m => [m[0], 'tools'])), background: 'tools', mind: 'tools', requests: 'tools', urc: 'tools', team: 'agents', table: 'agents', creations: 'agents', group: 'agents', productivity: 'agents', email: 'email', inbox: 'email', approvals: 'email', messages: 'messages', drive: 'drive', calendar: 'calendar', browser: 'browser', x: 'x' };
// More words that the search bar finds a page by.
const MORE = [['messages', 'Messages from your iPhone', 'messages', 'messages'], ['drive', 'Drive', 'drive', 'drive'], ['drive-docs', 'Google Docs', 'gdoc', 'drive/l/all/docs/recent'], ['drive-sheets', 'Google Sheets', 'gsheet', 'drive/l/all/sheets/recent'], ['drive-slides', 'Google Slides', 'gslide', 'drive/l/all/slides/recent'], ['calendar', 'Calendar', 'calendar', 'calendar'], ['calendar-week', 'Calendar: this week', 'calendar', 'calendar/week'], ['browser', 'Browser', 'research', 'browser'], ['call', 'Call', 'mic', 'call'], ['anansi', 'Athena settings', 'eye', 'anansi'], ['browser-history', 'Browser session history', 'clock', 'browser/history'], ['group', 'Develop: Group Chat', 'team', 'group'], ['productivity', 'Productivity', 'planner', 'productivity'], ['productivity-missions', 'Missions', 'planner', 'productivity/missions'], ['group-saved', 'Saved group chats', 'team', 'group/saved'], ['lockers', 'Lockers of the agents', 'shield', 'group/agents'], ['projects', 'Projects', 'projects', 'projects'], ['creations', 'Creations', 'creations', 'creations'], ['approvals', 'Approvals', 'shield', 'approvals'], ['team', 'Agent team', 'team', 'team'], ['table', 'Round Table', 'table', 'table'], ['requests', 'Update Requests', 'branch', 'requests'], ['urc', 'Update Request Center', 'branch', 'urc'], ['mind', 'What Golem noticed', 'eye', 'mind'], ['bridge', 'Bridge', 'spade', 'invest/bridge']];
// Links saved by older versions still lead somewhere sensible.
const OLD = { 'tab/school': 'school', 'tab/grades': 'grades', 'tab/planner': 'planner', 'tab/workspace': 'projects', 'tab/memory-tree': 'knowledge/map', command: 'inbox', notices: 'inbox', 'inbox/drafts': 'email/drafts', email: 'inbox', workshop: 'requests', 'email/all': 'inbox', 'email/all/inbox': 'inbox', classroom: 'school' };
const current = to => OLD[to] || (/^inbox\/.+\/.+/.test(to) ? 'email/open/' + to.slice(6) : to.startsWith('classroom/') ? 'group/agent/' + to.slice(10) : to.startsWith('tab/') ? 'chat' : to);

// ---- moving around ----
let route = '', stop = null; const lastIn = { school: 'school', tools: 'knowledge' }, past = [], ahead = [], sectionNow = () => HOME[route.split('/')[0]] || 'chats';
nav.current = () => route;
nav.go = (to, { quiet = false, back = false, own = !back } = {}) => { // own: the owner may have chosen it, so it can count in Menu use
  if (!to) return; const before = menuNow(); to = current(to); systemsOpen = ''; if (!VIEWS[to.split('/')[0]] || (to === 'x' && !state.prefs.xTab)) to = 'chat';
  if (to !== route && !back && route) { past.push(route); if (past.length > 60) past.shift(); ahead.length = 0; }
  route = to; if (PAGES.some(m => m[0] === to.split('/')[0])) lastIn[sectionNow()] = to.split('/')[0]; if (quiet) { sides(); return; }
  stop?.(); stop = null; const main = $('#main'), [id, ...rest] = to.split('/'); fill(main); main.scrollTop = 0; $('#stage').classList.remove('clear', 'night'); $('#head').hidden = true; $('#app').classList.toggle('at-home', id === 'home');
  try { stop = VIEWS[id](main, rest.join('/') || undefined) || null; } catch (e) { toast(e.message, { bad: true }); }
  if (id !== 'browser') call('browser:leave').catch(() => {}); // the browser session ends there, and the browser remembers its tabs
  sides(); opened(before, own && id !== 'x');
};
nav.back = () => { if (past.length) step(-1); else nav.go(sectionNow() === 'email' ? 'inbox' : 'chat'); };
nav.chat = text => { newChat(); setTimeout(() => { if (state.ai.ready) chat.send(text); else chat.focusBox(text); }, 0); };
nav.draft = text => { newChat(); setTimeout(() => chat.focusBox(text), 0); };
nav.voice = () => emit('voice');
const step = dir => { const from = dir < 0 ? past : ahead, to = from.pop(); if (!to) return; (dir < 0 ? ahead : past).push(route); nav.go(to, { back: true }); };
const newChat = () => { Object.assign(chat.current, { isPrivate: false, agent: '' }); chat.show(null); nav.go('chat'); };

// ---- the bar at the top ----
const setPaused = paused => run(async () => { state.permissions = await call('permissions:pause', { paused }); emit('permissions', state.permissions); toast(paused ? 'Golem is paused. Nothing runs until you resume.' : 'Golem is active again.'); });
const go = el => { el.dataset.go = ''; return el; }; // may be pressed while Golem is frozen: it only moves around
function top() {
  const off = state.permissions.paused;
  fill($('#top'), h('div.brand', go(iconBtn('menu', 'Hide or show the menu (Ctrl+B)', toggleSidebar)), h('span.mark', icon('orb', 22)), h('b', 'Golem')), go(iconBtn('back', 'Back (Alt+Left)', () => step(-1), past.length ? '' : 'dim')), go(iconBtn('forward', 'Forward (Alt+Right)', () => step(1), ahead.length ? '' : 'dim')),
    frozen() ? frozenNote() : h('button.searchbar', { 'aria-label': 'Search settings, tools and chats', title: 'Search (Ctrl+K)', onclick: openSearch }, icon('search', 17), h('span', 'Search Golem'), h('kbd', 'Ctrl K')), h('span.grow'), h('div.extra'),
    state.approvals.length > 0 && h('button.badge.accent', { onclick: () => panel.toggle(true, 'approvals') }, icon('shield', 14), `${state.approvals.length} to approve`),
    voiceState.wake && h('button.status.wake', { title: 'The microphone is open and waits for "Hey Golem"', onclick: e => menu(e.currentTarget, [{ label: 'Stop listening for "Hey Golem"', icon: 'mic', run: wakeOffForGood }]) }, h('i'), h('span', 'Hey Golem')),
    h('button.status.state', { class: off ? 'off' : '', 'aria-label': off ? 'Paused' : 'Active', onclick: e => menu(e.currentTarget, [{ label: off ? 'Resume Golem' : 'Pause Golem', icon: off ? 'play' : 'pause', run: setPaused(!off) }, { label: 'What Golem did', icon: 'clock', run: () => nav.go('settings/activity') }]) }, h('i'), h('span', off ? 'Paused' : 'Active'), icon('down', 13)),
    netButton(),
    iconBtn('panel', 'Details', () => panel.toggle(), panel.isOpen() ? 'on' : ''),
    h('button.avatar', { title: state.prefs.nick, 'aria-label': 'You', onclick: e => menu(e.currentTarget, [{ label: 'Systems', icon: 'settings', run: () => nav.go('settings') }, { label: 'Accounts', icon: 'link', run: () => nav.go('settings/accounts') }, { label: 'Permissions', icon: 'shield', run: () => nav.go('settings/permissions') }, state.sentry.set && { label: 'Lock Golem (Ctrl+L)', icon: 'lock', run: lockNow }, state.sentry.set && { label: 'Freeze Golem (Ctrl+Shift+L)', icon: 'pause', run: freezeNow }]) }, (state.prefs.nick || 'G')[0].toUpperCase()));
  emit('top-ready', $('#top .extra'));
}
// The name of a chat, above its messages.
on('top', info => { const el = $('#head'); el.hidden = !info.title; if (info.title) fill(el, info.icon && icon(info.icon, 17), h('b.title', info.title), info.note && h('span.muted.small', info.note), h('span.grow'), info.tools, info.actions && iconBtn('more', 'More', info.actions)); $('#stage').classList.toggle('clear', !!info.clear); $('#stage').classList.toggle('night', !!info.clear); });
on('panel', top); on('ai', top); let waking = false; on('voice-state', v => { if (v.wake !== waking) { waking = v.wake; top(); } });

// ---- the sections ----
const count = n => n > 0 && h('i.count', n > 99 ? '99+' : String(n)), unread = () => state.notices.filter(n => !n.read).length, sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
function rail() {
  const now = sectionNow(), n = { tools: state.pendingMemories, email: sum(state.mail.unread) + unread() + state.approvals.length, messages: state.messages?.unread || 0 };
  fill($('#rail'), railNow().map(([id, label, ic, to]) => h('button', { 'data-go': '', class: [id === now && 'on', id === 'anansi' && 'foot'].filter(Boolean).join(' '), 'aria-current': id === now ? 'page' : null, onclick: e => pressed('tab', () => id === 'chats' ? newChat() : id === 'anansi' ? frozen() ? nav.go('anansi') : startAnansi(e, 'anansi') : nav.go(to || lastIn[id])), ...(id === 'anansi' ? { title: 'Click to start Athena, or to talk to it. Right-click for its settings (Shift+F10 on the keyboard).', oncontextmenu: e => { e.preventDefault(); nav.go('anansi'); } } : {}) }, h('span.pill', icon(ic, 21), count(n[id])), h('span', label))));
}
// A click starts Athena, its own app beside Golem. When it already runs, it starts to listen. When it is not on this PC, its page opens, where it can be installed.
let starting = false;
async function startAnansi(e, key) {
  if (starting) return; starting = true; const mine = e?.isTrusted; try { const s = await call('anansi:get'); if (!s.available) { nav.go('anansi'); toast('Athena is not on this PC yet. Press Install Athena.'); return; } const now = await call('anansi:open'); if (mine) countOne(key); toast((now.talking ? 'Athena is listening. Look at the top of your screen.' : 'Athena is starting.') + (offline() ? ' It still uses Gemini, because offline mode is only for Golem.' : ''), { action: 'Settings', onaction: () => nav.go('anansi') }); } catch (e) { nav.go('anansi'); toast(e.message, { bad: true }); } finally { starting = false; }
}
const link = (to, label, ic, { n = 0, on: lit = route === to || route.startsWith(to + '/'), go, key = to, many = '', under = '' } = {}) => { mark({ key, to, label, icon: ic, on: lit, many, under }); if (HOME[to] === drawing) markInner(to, label, lit); return h('button.nav', { 'data-go': '', class: lit ? 'on' : '', 'aria-current': lit ? 'page' : null, onclick: () => pressed(key, go || (() => nav.go(to))) }, icon(ic, 18), h('span', label), n > 0 && h('b.num', String(n))); };
const heading = (text, btn) => h('div.side-head', h('span', text), btn);
const chatRow = c => mark({ key: 'saved', to: c.id, label: c.title, icon: 'chats', on: route === 'chat/' + c.id, many: 'A saved chat' }) && h('div.nav.chatrow', { class: route === 'chat/' + c.id ? 'on' : '' }, h('button', { 'data-go': '', onclick: () => nav.go('chat/' + c.id), title: `${c.title}\n~${Number(c.tokens || 0).toLocaleString()} tokens` }, c.agent && icon('team', 14), h('span', c.title)), iconBtn('more', 'Chat options', e => chat.chatMenu(e.currentTarget, c)));
let chatFilter = 'all', mailMore = false, allLabels = false, systemsOpen = '', dept = 'productivity', drawing = '';
const LISTS = {
  home() { return []; }, // the galaxy has the whole window
  x() { return []; },
  messages() { return []; }, // the conversations stand on the page itself
  chats() {
    // All chats first, in a list that scrolls by itself, so the agents and Projects below it are always in reach.
    const matches = state.chats.filter(c => chatFilter === 'all' || (c.source || 'normal') === chatFilter), pinned = matches.filter(c => c.pinned), rest = matches.filter(c => !c.pinned), shown = rest.slice(0, 200), browsed = chatFilter !== 'all' || state.chats.some(c => c.source === 'browser'), fresh = route === 'chat' && !chat.current.isPrivate, leads = state.team.agents.filter(a => a.leads);
    return [h('div.makers', h('button.maker', { onclick: () => message() }, icon('edit', 20), 'Compose'), h('button.maker.second', { onclick: newChat }, icon('plus', 18), 'New chat')),
      browsed && h('div.seg.chat-filter', ['all', 'normal', 'browser'].map((value, i) => h('button', { 'data-go': '', class: chatFilter === value ? 'on' : '', 'aria-pressed': String(chatFilter === value), onclick: () => { chatFilter = value; sides(); } }, ['All', 'Chats', 'Browser'][i]))),
      h('div.chat-list', { 'aria-label': 'Your chats' }, pinned.length > 0 && [heading('Pinned'), pinned.map(chatRow)], heading('Chats'), shown.length ? shown.map(chatRow) : h('p.none', 'Your chats show up here.'), rest.length > shown.length && h('button.nav.quiet', { onclick: () => nav.go('search') }, 'Find older chats')),
      h('div.links.fixed', heading('Agents', iconBtn('team', 'All agents', () => nav.go('team'))), link('chat', 'High John', 'orb', { key: 'chat:john', on: fresh && !chat.current.agent, go: newChat }), leads.map(lead => link('chat', lead.name, lead.icon, { key: 'chat:' + lead.id, on: fresh && chat.current.agent === lead.id, go: () => contact(lead.id) })), state.team.staff.find(a => a.id === 'chronos') && link('chat', 'Chronos', 'clock', { key: 'chat:chronos', on: fresh && chat.current.agent === 'chronos', go: () => contact('chronos') }),
        h('hr'), link('projects', 'Projects', 'projects', { n: state.team.projects.filter(p => p.active).length }))];
  },
  // Everyone first, then one department at a time.
  agents() {
    const id = route.split('/')[0]; if (id === 'productivity') dept = id; else if (id === 'group' && route !== 'group/agents') dept = 'group';
    const top = route.split('/')[0], rooms = groupList(route, link, heading), work = productivityList(link, heading); // both, so Menu use knows every entry
    for (const [to, label, ic] of [['productivity', 'Productivity', 'planner'], ['group', 'Development', 'branch']]) mark({ key: 'part:' + to, to, label, icon: ic, on: top === to && route !== 'group/agents' });
    return [link('team', 'All agents', 'team'), link('table', 'Round Table', 'table'), link('creations', 'Creations', 'creations'), link('group/agents', 'Lockers', 'lock'), h('div.seg.dept', [['productivity', 'Productivity'], ['group', 'Development']].map(([to, label]) => h('button', { 'data-go': '', class: dept === to ? 'on' : '', 'aria-pressed': String(dept === to), onclick: () => { dept = to; nav.go(to); } }, label))), dept === 'group' ? rooms : work];
  },
  calendar() { return calendarSide(link, heading); },
  drive() { return driveSide(route, link, heading); },
  browser() { return [heading('Browser'), link('browser', 'Tabs', 'research', { on: route === 'browser' }), link('browser/history', 'Session history', 'clock'), link('settings/browser', 'Browser settings', 'settings')]; },
  // The four groups, with only the one that is in use laid open.
  systems() {
    const at = SYSTEMS.find(g => route.startsWith('settings/') && g.pages.includes(route.split('/')[1]) || g.pages.some(id => sectionOf(id)[0] === route)), open = systemsOpen === 'none' ? '' : systemsOpen || at?.label || '';
    return [link('settings', 'All systems', 'settings', { on: route === 'settings' }), SYSTEMS.map(g => { const pages = g.pages.map(id => { const [to, label, ic] = sectionOf(id); return link(to, label, ic); }); mark({ key: 'fold:' + g.label, label: g.label, icon: g.icon, on: g.label === open }); return [h('button.nav.fold', { 'data-go': '', class: g.label === open ? 'open' : '', 'aria-expanded': String(g.label === open), onclick: () => { const before = menuNow(); systemsOpen = g.label === open ? 'none' : g.label; sides(); opened(before); } }, icon(g.icon, 18), h('span', g.label), icon('down', 15)), g.label === open && h('div.links.inner', pages)]; })];
  },
  school() { return SCHOOL.map(m => m ? link(m[0], m[1], m[2], { on: route.split('/')[0] === m[0] }) : h('hr')); },
  calls() { return [link('call', 'Calls', 'mic'), link('settings/texts', 'Texting and calls', 'settings')]; },
  anansi() { return [link('anansi', 'Athena settings', 'settings'), mark({ key: 'start', label: 'Start Athena', icon: 'eye' }) && h('button.nav', { onclick: e => startAnansi(e, 'anansi|start') }, icon('eye', 18), h('span', 'Start Athena')), h('hr'), link('knowledge', 'Knowledge', 'knowledge', { n: state.pendingMemories }), link('settings/keys', 'Supermemory key', 'memory')]; },
  tools() {
    const top = route.split('/')[0]; return [TOOLS.map(([id, label, ic]) => link(id, label, ic, { n: id === 'knowledge' ? state.pendingMemories : 0, on: top === id || (id === 'automations' && ['background', 'mind'].includes(route)) })), heading('Updates to Golem'), link('requests', 'Update Requests', 'edit'), link('urc', 'Request Center', 'branch', { on: route === 'urc' }), [h('div.links.inner', ['open', 'finished'].map((id, i) => link('urc/' + id, ['In progress', 'Finished'][i], ['clock', 'check'][i], { under: 'Request Center' })))].filter(() => top === 'urc')];
  },
  // Folders first, the rarer ones behind "More", then the labels of each Gmail account and the accounts themselves.
  email() {
    const [page, box = 'all', folder = 'inbox'] = route.split('/'), at = !['email', 'inbox'].includes(page) || ['open', 'drafts', 'agentmail', 'settings'].includes(box) ? '' : box, boxes = state.mail.accounts, agents = boxes.filter(a => a.kind === 'agentmail'), gmail = boxes.filter(a => a.kind !== 'agentmail'), one = at && at !== 'all' ? at : '', labels = state.mail.labels || {}, count2 = (a, id) => (labels[a] || []).find(l => l.id === id)?.unread || 0, over = id => (one ? [one] : gmail.map(a => a.id)).reduce((n, a) => n + count2(a, id), 0), inboxes = one ? state.mail.unread[one] || 0 : sum(state.mail.unread) + unread();
    const go2 = id => link(`email/${one || 'all'}/${id}`, [...FOLDERS, ...MORE_MAIL].find(f => f[0] === id)[1], [...FOLDERS, ...MORE_MAIL].find(f => f[0] === id)[2], { key: 'folder:' + id, on: !!at && folder === id, n: id === 'inbox' ? inboxes : id === 'spam' ? over('SPAM') : ['social', 'updates', 'forums', 'promotions'].includes(id) ? over('CATEGORY_' + id.toUpperCase()) : 0, go: () => nav.go(`email/${one || 'all'}/${id}`) }), wide = mailMore || MORE_MAIL.some(f => f[0] === folder && at);
    const own = gmail.filter(a => !one || a.id === one), shownLabels = own.flatMap(a => (labels[a.id] || []).filter(l => l.own && !l.hidden).map(l => ({ ...l, account: a.id }))).sort((a, b) => a.name.localeCompare(b.name)), labelRow = l => { const b = link(`email/${l.account}/label-${l.id}`, l.name.split('/').pop(), 'tag', { key: 'label', many: 'An email label', n: l.unread }); b.title = l.name + (own.length > 1 ? ', ' + own.find(a => a.id === l.account).email : ''); b.style.paddingLeft = 12 + 14 * Math.min(3, l.name.split('/').length - 1) + 'px'; if (own.length > 1 && shownLabels.some(x => x !== l && x.name === l.name && x.account !== l.account)) b.querySelector('span').append(h('small.muted', ' ' + own.find(a => a.id === l.account).email.split('@')[0])); if (l.color) b.querySelector('svg').style.color = l.color; return b; };
    if (!wide) for (const [id, label, ic] of MORE_MAIL) mark({ key: 'folder:' + id, to: `email/all/${id}`, label, icon: ic }); // behind More, and still in the list of everything there is
    return [h('div.makers', h('button.maker', { onclick: () => email() }, icon('edit', 20), 'Compose')),
      h('div.links', FOLDERS.map(f => go2(f[0])), link('email/drafts', 'Drafts', 'file', { n: state.mail.drafts }), link('approvals', 'Approvals', 'shield', { n: state.approvals.length }), h('button.nav.fold', { 'data-go': '', class: wide ? 'open' : '', 'aria-expanded': String(wide), onclick: () => { mailMore = !wide; if (wide && MORE_MAIL.some(f => f[0] === folder && at)) { nav.go(`email/${one || 'all'}/inbox`); mailMore = false; } sides(); } }, icon('more', 18), h('span', wide ? 'Less' : 'More'), icon('down', 15)), wide && h('div.links.inner', MORE_MAIL.map(f => go2(f[0])))),
      gmail.length > 0 && [heading('Labels', gmail.some(a => a.caps.includes('mail.label')) && iconBtn('plus', 'New label', () => run(() => editLabel(one && gmail.some(a => a.id === one) ? one : gmail[0].id))())), shownLabels.length ? shownLabels.slice(0, allLabels ? 200 : 8).map(labelRow) : own.every(a => labels[a.id]) && h('p.none', 'No labels yet.'), shownLabels.length > 8 && h('button.nav.quiet', { onclick: () => { allLabels = !allLabels; sides(); } }, allLabels ? 'Fewer labels' : `${shownLabels.length - 8} more labels`)],
      heading('Accounts', iconBtn('plus', 'Connect an account', () => nav.go('settings/accounts'))), boxes.length > 1 && link(`email/all/${folder.startsWith('label-') ? 'inbox' : folder}`, 'All accounts', 'mail', { key: 'account:all', on: at === 'all' }), boxes.map(a => link(`email/${a.id}/${at && !folder.startsWith('label-') ? folder : 'inbox'}`, a.email, 'user', { key: 'account:' + a.id, on: at === a.id || (boxes.length === 1 && at === 'all'), n: state.mail.unread[a.id] })), !boxes.length && h('button.nav.quiet', { onclick: () => nav.go('settings/accounts') }, 'Connect an email account'), agents.length > 0 && link('email/agentmail', 'Manage AgentMail', 'modules', {}), link('email/settings', 'Email settings', 'settings')];
  }
};
const entries = id => { drawing = id; return LISTS[id](); };
menuFrom(() => whole(RAIL.map(([id, label, ic]) => ({ id, label, icon: ic })), entries));
let shown = '';
function sides() {
  if (!state.prefs.setupDone && !route) return; rail(); top(); const el = $('#sidebar'), now = sectionNow(), part = now === 'chats' ? '.chat-list' : '.side-scroll', keep = shown === now ? $(part, el)?.scrollTop || 0 : 0; shown = now;
  fill(el, h('div.side-scroll', { class: now === 'chats' ? 'split' : '' }, drawn(now, () => entries(now)).flat(9))); $(part, el).scrollTop = keep;
}
function toggleSidebar() { effects.sound($('#app').classList.toggle('side-off') ? 'close' : 'open'); }
matchMedia('(max-width: 820px)').addEventListener('change', e => { if (e.matches) $('#app').classList.add('side-off'); });

// ---- lock, look, shortcuts ----
function lockScreen() {
  const box = $('#lock'), msg = h('p.badtext', { role: 'alert' }), pin = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'PIN', 'aria-label': 'PIN', maxLength: 24 });
  // Everything goes from the screen first, also what lies over the page. Then the open page ends, so nothing goes on behind the lock.
  state.locked = true; $('#app').hidden = true; for (const el of [...document.body.children]) if (!el.matches('#sky, #frost, #app, #lock, #toasts, .lenses, script')) el.remove(); fill($('#toasts')); box.hidden = false;
  try { stop?.(); } catch { /* it is gone from the screen in any case */ } stop = null; $('#stage').classList.remove('clear', 'night'); fill($('#main')); fill($('#sidebar')); fill($('#top')); fill($('#rail')); $('#head').hidden = true; $('#panel').hidden = true; fill($('#panel'));
  fill(box, h('form', { onsubmit: async e => { e.preventDefault(); try { if (await call('sentry:unlock', { pin: pin.value })) { arm(); armSong(); location.reload(); return; } msg.textContent = 'That is not the PIN.'; } catch (x) { msg.textContent = x.message; } pin.value = ''; pin.focus(); } }, h('span.mark', icon('lock', 30)), h('h1', 'Golem is locked'), pin, h('button.btn.primary', { type: 'submit' }, 'Unlock'), msg)); setTimeout(() => pin.focus(), 50);
}
function look(p) { const r = document.documentElement, light = p.theme === 'light' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches); r.dataset.theme = light ? 'light' : 'dark'; r.dataset.accent = p.accent; r.style.fontSize = (p.textSize || 1) * 100 + '%'; r.classList.toggle('still', !!p.reduceMotion); setGlass(p.glass); }
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => look(state.prefs));
// Locks at once. Without a PIN there is nothing to lock with, so the place to set one opens.
function lockNow() { if (state.locked || !state.prefs.setupDone) return; if (state.sentry.set) run(() => call('sentry:lock'))(); else noPin(); }
function freezeNow() { if (state.locked || !state.prefs.setupDone) return; if (frozen()) unfreeze(); else if (state.sentry.set) run(() => call('sentry:freeze'))(); else noPin(); }
function noPin() { document.querySelectorAll('dialog').forEach(d => d.close()); nav.go('settings/privacy'); toast('Set a PIN first. Then Ctrl+L locks Golem and Ctrl+Shift+L freezes it.'); }
function keys(e) {
  if (state.locked || !state.prefs.setupDone) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; let hit = true;
  if (c && !e.altKey && k === 'l') (e.shiftKey ? freezeNow : lockNow)();
  else if (c && !e.shiftKey && k === 'k') openSearch(); else if (c && !e.shiftKey && k === 'n') newChat(); else if (c && !e.shiftKey && k === 'b') toggleSidebar(); else if (c && k === ',') nav.go('settings'); else if (c && k === '.') panel.toggle();
  else if (e.altKey && e.key === 'ArrowLeft') step(-1); else if (e.altKey && e.key === 'ArrowRight') step(1); else hit = false;
  if (hit) e.preventDefault();
}
addEventListener('keydown', keys);

// Golem is locked: the main part said so, or refused something because of it. The lock screen comes before anything else gets to know.
function locked() { if (state.locked) return; lockScreen(); emit('locked'); }
addEventListener('golem-locked', locked);

// ---- start ----
window.golem.on((type, data) => {
  if (type === 'locked') { locked(); return; }
  if (type === 'open') { nav.go(data, { own: false }); return; }
  // Opened again after it was closed to the tray: back on the start page, unless that would lose words you typed or a call.
  if (type === 'opened') { if (state.prefs.setupDone && !state.onCall && !document.querySelector('dialog[open]') && ![...document.querySelectorAll('#main textarea, #main input:not([type]), #main [contenteditable]')].some(e => (e.value ?? e.textContent).trim())) nav.go(state.prefs.startPage, { own: false }); return; }
  if (type === 'browser-key' && data === 'lock') { lockNow(); return; } if (type === 'browser-key' && data === 'freeze') { freezeNow(); return; } if (frozen() && ['talk', 'voice', 'browser-key'].includes(type)) return; if (type === 'canvas-in') { if (route === 'table') return; toast('You are signed in to Canvas. The agents start to read.', { action: 'Watch them', onaction: () => nav.go('table') }); return; } if (type === 'toast') { toast(data, { bad: true, sound: '' }); return; }
  if (type === 'memory') state.pendingMemories = data; else if (type in state && type !== 'mail') state[type] = data;
  emit(type, data);
});
on('prefs', p => { look(p); sides(); }); on('sentry', () => { frost(); top(); }); for (const t of ['chats', 'memory', 'team', 'mail-counts', 'approvals', 'notices', 'permissions', 'groupchat', 'threads', 'calendar-shown', 'messages-count', 'drive-known']) on(t, sides);
on('notices', () => { const n = state.notices[0]; if (n && !n.read && n.open?.startsWith('projects/') && n.open === route && document.hasFocus()) { call('notices:read', { id: n.id }).catch(() => {}); return; } if (n && !n.read && Date.now() - Date.parse(n.t) < 3000 && n.important && document.hasFocus()) toast(n.title, { action: 'Open', onaction: () => nav.go(n.open || 'inbox'), ms: 9000, sound: '' }); });
async function start() {
  const sky = () => startSky($('#sky'), () => refreshGlass({ sky: true })), lock = armed() ? cover() : null; if (lock) sky(); // the lock screen stays in sight until the asteroids hit it
  Object.assign(state, await call('app:state')); look(state.locked ? state.look : state.prefs); if (!lock) sky(); startGlass($('#sky'));
  if (state.locked) { lock?.end(); lockScreen(); return; } const show = lock && state.prefs.unlockShow !== false && state.prefs.setupDone; if (!show) lock?.end();
  state.team = await call('team:get'); await loadGroups(); installFeatures(addView); tabsFrom(() => [['home', 'Home', 'home', 'home'], ['chat', 'New chat', 'plus', 'chat'], ['inbox', 'Email inbox', 'inbox', 'inbox'], ...PAGES.map(([id, label, ic]) => [id, label, ic, id]), ...MORE]);
  if (innerWidth <= 820) $('#app').classList.add('side-off'); $('#app').hidden = false; const open = () => { nav.go(state.prefs.startPage, { own: false }); if (state.meta.oldCopies === 'waiting' && !sessionStorage.getItem('later')) oldBanner(); };
  if (!state.prefs.setupDone) setupView(open); else open(); frost(); if (show) requestIdleCallback(() => { shower(lock); startSong(); }, { timeout: 300 }); else startSong(); // after everything is there, so it holds nothing up
}
function oldBanner() { const el = h('div.banner', icon('shield', 18), h('span.grow', 'Your Golem 2.2 data is now encrypted. The old unencrypted copies are still on this PC.'), h('button.btn.primary.sm', { onclick: async () => { await removeOld(); if (state.meta.oldCopies !== 'waiting') el.remove(); } }, 'Remove old copies'), h('button.btn.sm', { onclick: () => { sessionStorage.setItem('later', '1'); el.remove(); } }, 'Later')); $('#head').after(el); }
start().catch(e => { if (!state.locked) document.body.append(h('p.badtext.pad', 'Golem could not start: ' + e.message)); });
