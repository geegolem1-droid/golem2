// The Browser section: tabs, address bar and web pages inside Golem's own window, laid out like Chrome. The web page itself is drawn by the
// main process on top of the free space here, so it steps aside whenever a menu or question of Golem lies over it.
import { h, fill, icon, iconBtn, call, run, page, toast, menu, dialog, confirmBox, promptBox, badge, row, toggle, markdown, safeLink, ago, $ } from './lib.js';
import { state, nav, scope } from './state.js';
import { groupStrip } from './tab-groups.js';
import { addSection } from './settings.js';
import { approvalCard } from './chat.js';
import { loader } from './loaders.js';
import { checkList, caution } from './work.js';
import { research } from './research-with.js';
import { keyMenu, marksBar } from './logins.js';
import { webSpace } from './web-space.js';

const HELPERS = ['assignment-bot', 'calendar-bot', 'gradebot', 'rubric-chaser', 'progress-report-bot'];
const duration = ms => { const s = Math.floor(Math.max(0, ms) / 1000), hours = Math.floor(s / 3600), mins = Math.floor(s % 3600 / 60); return hours ? `${hours}h ${mins}m` : mins ? `${mins}m ${s % 60}s` : `${s}s`; };
// What was typed: an address, or words to search for.
export const urlFor = (text, engine = '') => {
  const value = text.trim(); if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (!/\s/.test(value) && (/^localhost(:\d+)?(\/|$)/i.test(value) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(value))) return (/^localhost/i.test(value) ? 'http://' : 'https://') + value;
  return (/^https:\/\/.*%s/.test(engine) ? engine : 'https://www.google.com/search?q=%s').replace('%s', () => encodeURIComponent(value));
};
const isAddress = text => /^https?:\/\//i.test(text) || (!/\s/.test(text) && (/^localhost(:\d+)?(\/|$)/i.test(text) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(text)));
const face = (account, list) => h('span.bx-face', { class: 'c' + Math.max(0, list.findIndex(a => a.id === account.id)) % 6, title: account.name }, (account.name[0] || '?').toUpperCase());
const pretty = url => url.replace(/^https:\/\//, '').replace(/\/$/, '');
// Who answers next to a page, and what for.
const SIDE = [['researcher', 'Finds facts on the web, compares sources and explains the page.'], ['chronos', 'Knows your projects, and says what is possible and how.'], ['orchestrator', 'Schoolwork, grades and dates.'], ['gradebot', 'Checks the work on this page against its rubric.']];
let beside = false, asking = 'researcher', usePage = true; // the side chat stays as it was left while Golem runs

function browserPage(root, part) { return part === 'history' ? historyPage(root) : tabsPage(root); }

function tabsPage(root) {
  const sc = scope(), app = $('#app'), hidMenu = !app.classList.contains('side-off'), made = new Map();
  let now = { tabs: [], active: '', accounts: [], account: '' }, gone = false, last = '';
  const strip = h('div.bx-tabs', { role: 'tablist', 'aria-label': 'Browser tabs' }), plus = iconBtn('plus', 'New tab (Ctrl+T)', () => newTab()), area = h('div.bx-area'), note = h('div.bx-note', { hidden: true }), side = h('aside.bx-side', { 'aria-label': 'Side chat', hidden: !beside });
  const back = iconBtn('back', 'Back in this tab', run(() => call('browser:back'))), ahead = iconBtn('forward', 'Forward in this tab', run(() => call('browser:forward'))), again = iconBtn('retry', 'Reload (Ctrl+R)', run(() => call(active()?.loading ? 'browser:stop' : 'browser:reload')));
  const space = webSpace(area, sc, 'browser'), lock = h('span.bx-lock'), address = h('input.bx-address', { type: 'text', spellcheck: false, autocomplete: 'off', 'aria-label': 'Website address', placeholder: 'Search or type an address', onfocus: () => { address.value = active()?.url || address.value; address.select(); }, onblur: () => showAddress(), onkeydown: e => { if (e.key === 'Escape') { address.value = active()?.url || ''; address.blur(); } } });
  const who = h('button.bx-who', { 'aria-label': 'Account', onclick: () => accountMenu() }), ask = h('button.bx-apollo', { 'aria-pressed': String(beside), title: 'Ask an agent about this page', onclick: () => { beside = !beside; side.hidden = !beside; ask.setAttribute('aria-pressed', String(beside)); if (beside) $('textarea', side)?.focus(); } }, icon('chats', 17), 'Ask');
  // The lock left of the tabs: closed, Golem locks by itself as usual. Open, it does not while this page is the one that is open.
  const stay = h('button.bx-stay', { 'aria-label': 'Keep Golem unlocked in the browser', 'aria-pressed': 'false', onclick: run(async () => {
    take(await call('browser:stay', { on: !now.stay })); const { set, autoMinutes: n } = state.sentry, after = n === 1 ? '1 minute' : n + ' minutes';
    toast(now.stay ? 'Golem stays unlocked while you are in the browser.' : set && n ? `Golem locks after ${after} here again.` : 'The lock is closed again.');
  }) });
  // The key fills in a sign-in, your address or somebody's email. It is gold when a password fits this page. The star keeps the page.
  const keyBtn = iconBtn('key', 'Passwords and autofill', () => keyMenu(keyBtn)(), 'bx-key'), star = iconBtn('star', 'Keep this page as a bookmark', run(async () => take(await call('browser:star', { on: !now.star }))), 'star');
  const marks = marksBar(run(async (url, tab) => take(await call(tab ? 'browser:tab-new' : 'browser:navigate', { url }))));
  const more = iconBtn('more', 'More of the browser', () => menu(more, [{ label: 'New tab', icon: 'plus', run: () => newTab() }, { label: 'Open in my usual browser', icon: 'external', run: run(() => call('browser:outside')) }, '-', { label: 'Organize my tabs', icon: 'filter', run: () => { if (!beside) ask.click(); void talk.say('Organize my tabs'); } }, { label: 'Group tabs by account', icon: 'user', on: now.byAccount, run: () => groups.change({ do: 'by', on: !now.byAccount }) }, now.sorted && { label: 'Undo sorting the tabs', icon: 'undo', run: () => groups.change({ do: 'undo' }) }, '-', { label: 'Session history', icon: 'clock', run: () => nav.go('browser/history') }, { label: 'Browser settings', icon: 'settings', run: () => nav.go('settings/browser') }, '-', { label: 'End session and close all tabs', icon: 'close', run: endSession }]));
  const active = () => now.tabs.find(t => t.id === now.active), endSession = run(async () => { await call('browser:end'); nav.go('browser/history'); });
  const newTab = run(async ({ quiet } = {}) => { take(await call('browser:tab-new', {})); if (!quiet) address.focus(); });
  const go = run(async () => { const text = address.value.trim(), url = urlFor(text, now.search); if (!url) return; address.blur(); take(await call('browser:navigate', { url, ...(!isAddress(text) ? { query: text } : {}) })); });
  root.append(h('div.bx', h('div.bx-strip', stay, strip, plus), h('div.bx-bar', back, ahead, again, h('form.bx-pill', { onsubmit: e => { e.preventDefault(); void go(); } }, lock, address, star, keyBtn), ask, who, more), marks.el, note, h('div.bx-body', area, side)));
  if (research.start) { beside = true; asking = 'chronos'; side.hidden = false; ask.setAttribute('aria-pressed', 'true'); }
  const talk = sideChat(side, sc, () => now, s => take(s)), groups = groupStrip({ strip, now: () => now, take: s => take(s), close: run(async id => take(await call('browser:tab-close', { id }))) });

  function showAddress() { if (document.activeElement !== address) address.value = pretty(active()?.url || ''); }
  function tabEl(t) {
    const el = h('div.bx-tab', { role: 'tab', tabindex: '0', data: { tab: t.id }, oncontextmenu: e => { e.preventDefault(); const at = now.tabs.find(x => x.id === t.id); if (at) groups.tabMenu(el, at); }, onclick: run(async () => take(await call('browser:tab-select', { id: t.id }))), onauxclick: run(async e => { if (e.button === 1) take(await call('browser:tab-close', { id: t.id })); }), onkeydown: e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } } },
      h('span.bx-icon'), h('span.bx-title'), h('span.bx-of'), h('button.bx-close', { title: 'Close tab (Ctrl+W)', onclick: run(async e => { e.stopPropagation(); take(await call('browser:tab-close', { id: t.id })); }) }, icon('close', 12)));
    return el;
  }
  // The tabs stay the same elements while a page loads, so a click on one is never lost.
  function draw() {
    const many = !now.byAccount && (new Set(now.tabs.map(t => t.account)).size > 1 || now.tabs.some(t => t.account !== now.account));
    for (const [id, el] of made) if (!now.tabs.some(t => t.id === id)) { el.remove(); made.delete(id); }
    let i = 0; const next = el => { if (strip.children[i] !== el) strip.insertBefore(el, strip.children[i] || null); i++; }; groups.start();
    now.tabs.forEach(t => {
      let el = made.get(t.id); if (!el) made.set(t.id, el = tabEl(t)); groups.tab(el, t, next); next(el);
      const on = t.id === now.active, title = t.title || 'New tab', pic = t.loading ? 'load' : t.icon || 'none', of = now.accounts.find(a => a.id === t.account);
      el.classList.toggle('on', on); el.setAttribute('aria-selected', String(on)); el.title = `${title}\n${t.url}${of ? '\n' + of.name : ''}`; $('.bx-title', el).textContent = title; $('.bx-close', el).setAttribute('aria-label', 'Close ' + title);
      if (el.dataset.pic !== pic) { el.dataset.pic = pic; fill($('.bx-icon', el), t.loading ? h('span.spin') : t.icon ? h('img', { src: t.icon, alt: '', width: 16, height: 16 }) : icon('research', 15)); }
      fill($('.bx-of', el), many && of && face(of, now.accounts)); if (on && last !== t.id) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    if (stay.dataset.on !== String(!!now.stay)) { stay.dataset.on = String(!!now.stay); stay.setAttribute('aria-pressed', String(!!now.stay)); fill(stay, icon(now.stay ? 'unlock' : 'lock', 17)); stay.title = now.stay ? 'Golem stays unlocked while you are in the browser. Click to let it lock by itself again.' : 'Golem locks by itself here. Click to keep it unlocked while you are in the browser.'; }
    const t = active(), mine = now.accounts.find(a => a.id === now.account); last = now.active;
    back.disabled = !now.canBack; ahead.disabled = !now.canForward; const label = t?.loading ? 'Stop loading' : 'Reload (Ctrl+R)'; if (again.title !== label) { again.title = label; again.setAttribute('aria-label', label); fill(again, icon(t?.loading ? 'close' : 'retry')); }
    fill(lock, icon(t?.url.startsWith('https:') ? 'lock' : 'warning', 14)); lock.title = t?.url.startsWith('https:') ? 'The connection is encrypted' : 'This connection is not encrypted'; showAddress();
    if (mine) { fill(who, face(mine, now.accounts)); who.title = 'New tabs use: ' + mine.name; }
    star.classList.toggle('on', !!now.star); star.title = now.star ? 'Take this bookmark off' : 'Keep this page as a bookmark'; star.setAttribute('aria-pressed', String(!!now.star)); keyBtn.classList.toggle('on', now.fits > 0); keyBtn.title = now.fits ? 'A password fits this page' : 'Passwords and autofill'; void marks.take(now);
    note.hidden = !t?.refused; if (t?.refused && !note.childNodes.length) fill(note, icon('warning', 16), h('span.grow', 'Google does not allow this sign-in inside another app. It works in your usual browser.'), h('button.btn.sm', { onclick: run(() => call('browser:outside')) }, 'Open it there'));
    if (area.dataset.error !== (t?.error || '')) { area.dataset.error = t?.error || ''; fill(area, t?.error ? h('div.bx-error', icon('warning', 28), h('h2', t.error), h('p.muted', pretty(t.url)), h('button.btn', { onclick: run(() => call('browser:reload')) }, 'Try again')) : []); }
    space.place();
  }
  const take = s => { if (gone || !s) return; now = s; draw(); };

  const accountMenu = () => menu(who, [...now.accounts.map(a => ({ label: a.name, icon: 'user', on: a.id === now.account, run: run(async () => { if (a.id === now.account) return; const { list } = await call('browser:account-use', { id: a.id }), signed = list.find(x => x.id === a.id)?.signedIn; if (signed || !a.email) await newTab({ quiet: true }); else take(await call('browser:account-sign-in', { id: a.id })); toast('New tabs now use ' + a.name + '.'); }) })), '-', { label: 'Add an account', icon: 'plus', run: addAccount }, { label: 'Manage accounts', icon: 'settings', run: () => nav.go('settings/browser') }]);

  const keys = e => {
    if ($('dialog[open]')) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; let hit = true;
    if (c && !e.shiftKey && !e.altKey && k === 't') void newTab(); else if (c && !e.shiftKey && !e.altKey && k === 'w') run(async () => take(await call('browser:tab-close', {})))(); else if (e.altKey && !c && k === 'd') address.focus();
    else if ((c && !e.shiftKey && !e.altKey && k === 'r') || k === 'f5') run(() => call('browser:reload'))(); else if (c && k === 'tab') run(() => call('browser:next', { back: e.shiftKey }))(); else hit = false; if (hit) { e.preventDefault(); e.stopPropagation(); }
  };
  addEventListener('keydown', keys, true); sc.on('browser-state', take); sc.on('browser-key', what => { if (what === 'new') void newTab(); else if (what === 'address') address.focus(); });

  call('browser:here', { here: true }).catch(() => {}); document.body.classList.add('browsing'); if (hidMenu) app.classList.add('side-off');
  void run(async () => { take(await call('browser:open', {})); void space.cover(); })();
  return () => {
    gone = true; groups.done(); call('browser:here', { here: false }).catch(() => {}); space.end(); removeEventListener('keydown', keys, true); sc.end(); document.body.classList.remove('browsing');
    if (hidMenu && innerWidth > 820) app.classList.remove('side-off');
  };
}

// The chat next to the page. The owner picks who answers, and whether that agent may look at the open tab for this question.
function sideChat(side, sc, now, take) {
  const name = id => [...state.team.agents, ...(state.team.staff || [])].find(a => a.id === id)?.name || 'Agent';
  const text = h('textarea.input', { rows: 3, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void ask(); } } }), out = h('div.bx-talk', { role: 'log', 'aria-live': 'polite' }), about = h('p.muted.small'), tabs = h('div.bx-pick-who', { role: 'group', 'aria-label': 'Who answers' });
  const box = h('input', { type: 'checkbox', checked: usePage, onchange: () => { usePage = box.checked; } }), title = h('b'), pageLine = h('label.bx-sees', { title: 'Only the tab you have open, and only when you ask. What you typed into fields is left out.' }, box, h('span', 'Use this page: ', title));
  const agent = h('select.input', { 'aria-label': 'Agent for the mission' }, state.team.agents.filter(a => HELPERS.includes(a.id)).map(a => h('option', { value: a.id, title: a.role }, a.name))), deploy = h('button.btn.sm', { onclick: () => mission() }, 'Start mission'), team = h('label.field', h('span.muted.small', 'Or hand it to one of the team'), h('div.row', agent, deploy));
  let chatId = '', busy = false, over = false, timer = null; sc.add(() => { over = true; clearTimeout(timer); });
  const send = h('button.btn.primary.sm', { onclick: () => ask() }, 'Ask'), stop = h('button.btn.sm', { hidden: true, onclick: run(() => call('chats:stop', { id: chatId })) }, icon('stop', 14), 'Stop'), wait = v => { busy = v; send.disabled = deploy.disabled = v; stop.hidden = !v || !chatId; };
  const grade = gradePart(sc, now), talk = [out, pageLine, text];
  const pick = () => { const g = asking === 'gradebot'; grade.el.hidden = !g; for (const e of [...talk, buttons]) e.hidden = g; if (g) grade.look(); fill(tabs, SIDE.map(([id]) => h('button', { 'aria-pressed': String(id === asking), onclick: () => { asking = id; pick(); text.focus(); } }, name(id)))); about.textContent = SIDE.find(([id]) => id === asking)[1]; text.placeholder = `Ask ${name(asking)} something`; text.setAttribute('aria-label', 'Ask ' + name(asking)); team.hidden = asking !== 'orchestrator'; };
  const page = () => { const t = now().tabs.find(x => x.id === now().active); title.textContent = t?.title || 'New tab'; };
  const refresh = run(async () => {
    const id = chatId || now().chatId; if (over || !id) return; chatId = id; const chat = await call('chats:get', { id }); if (over) return; const low = out.scrollHeight - out.scrollTop - out.clientHeight < 60, by = m => name(m.agent || chat.agent);
    const saw = m => [...new Set((m.steps || []).flatMap(s => s.sources || []).map(s => s.url))].length > 0 && h('div.bx-from', (m.steps || []).flatMap(s => s.sources || []).filter((s, i, all) => all.findIndex(x => x.url === s.url) === i).slice(0, 5).map(s => safeLink(s.url, s.title || s.url)));
    // Under an answer about the tabs: what the AI got for it, and the way back.
    const sorted = (m, c) => [m.steps?.length > 0 && h('p.muted.small', m.steps.at(-1).detail + '.'), now().sorted && m.id === c.messages.findLast(x => x.role === 'assistant' && x.tabs && x.steps?.length)?.id && h('button.btn.sm', { onclick: run(async () => { take(await call('browser:group', { do: 'undo' })); toast('Your tabs are back the way they were.'); await refresh(); }) }, icon('undo', 14), 'Undo')];
    const rows = chat.messages.slice(-12).map(m => m.role === 'user' ? h('div.bx-me', h('div.plain', m.text), m.beside && h('span.muted.small', 'With the page of ' + m.beside)) : h('div.bx-it', h('b', by(m)), m.text ? markdown(m.text) : null, m.error && h('p.badtext.small', m.error), saw(m), m.tabs ? sorted(m, chat) : m.text && ['researcher', 'chronos'].includes(m.agent || chat.agent) && h('button.link.small', { onclick: () => keep(m) }, 'Save to notes')));
    const p = chat.partial, asks = p ? state.approvals.filter(a => p.steps?.some(s => s.approvalId === a.id)) : []; if (chat.running) rows.push(h('div.bx-it', h('b', by(p || {})), p?.text ? markdown(p.text, true) : null, asks.map(a => approvalCard(a, true)), h('p.muted.small', loader(p?.agent || chat.agent, { label: by(p || {}) + ' is working' }), ' ' + (p?.steps?.at(-1)?.title || 'Working'))));
    fill(out, rows, h('button.link.small', { onclick: () => nav.go('chat/' + id) }, 'Open the whole chat')); if (low || !busy) out.scrollTop = out.scrollHeight; wait(!!chat.running); if (chat.running) timer = setTimeout(refresh, 750);
  });
  const hand = async (channel, input) => { const words = text.value.trim(); if (!words || busy) return; text.value = ''; wait(true); try { const r = await call(channel, { text: words, ...input }); chatId = r.chatId; if (r.agentName) toast(`Mission started for ${r.agentName}.`); busy = false; await refresh(); } catch (e) { text.value = words; wait(false); toast(e.message, { bad: true }); } };
  // The owner keeps an answer. The topic is the one of this research, or they name it once.
  const keep = run(async m => { const topic = research.topic || await promptBox('Which topic is this for?', { value: '', note: 'You find it under Productivity, Research notes.' }); if (!topic) return; research.topic = topic; await call('topics:save', { chatId, message: m.id, topic: topic.trim().slice(0, 80) }); toast(`Saved under "${topic}".`); });
  const ask = () => hand('browser:ask', { agent: asking, page: usePage, ...(chatId ? { chatId } : {}) }), mission = () => hand('browser:deploy', { agent: agent.value });
  // The names and websites of the open tabs go to the AI for this, and not the page.
  const say = words => { text.value = words; return ask(); }, sort = h('button.link.small', { title: 'Sends the names and websites of your open tabs to your AI, and nothing else. No tab closes.', onclick: () => say('Organize my tabs') }, 'Organize my tabs');
  const buttons = h('div.row', send, stop, h('span.grow'), sort); side.append(h('div.bx-side-head', tabs), about, grade.el, out, pageLine, text, buttons, team); pick(); page();
  sc.on('browser-state', s => { page(); if (asking === 'gradebot') grade.look(); if (s.chatId && !chatId) void refresh(); }); setTimeout(async () => { page(); await refresh(); if (research.start && !over) { const words = research.start; research.start = ''; text.value = words; const with_ = usePage; usePage = box.checked = false; await ask(); usePage = box.checked = with_; } }, 0);
  return { say };
}

// Grade this: GradeBot looks at the work in the open tab, against the rubric of the assignment that is picked.
const SAYS = caution + ' What it looks at goes to your AI and is not kept in Golem.';
function gradePart(sc, now) {
  const el = h('div.bx-grade'), out = h('div.bx-found'), which = h('select.input', { 'aria-label': 'Which assignment is this?', onchange: () => { chosen = which.value; show(); } }), go = h('button.btn.primary.sm', { onclick: () => start() }, icon('check', 14), 'Grade this'), stop = h('button.btn.sm', { hidden: true, onclick: () => call('work:stop', { id: chosen }).catch(() => {}) }, icon('stop', 14), 'Stop'), note = h('p.muted.small');
  let chosen = '', tab = '', busy = false, turn = 0, asked = '';
  const HOW = { selected: 'the part you selected', document: 'your whole document', editor: 'the text in the editor', page: 'the text of the page', picture: 'a picture of what shows, so scroll to the part you want checked' };
  const show = run(async () => {
    const me = ++turn; go.disabled = busy || !chosen; if (!chosen) { fill(out, h('p.muted.small', which.options.length > 1 ? 'Pick the assignment that this work is for.' : 'There is no assignment on your School list yet.')); return; }
    const w = await call('browser:work-get', { id: chosen }); if (me !== turn || !el.isConnected) return; const has = w.rubric && (w.rubric.criteria.length || w.rubric.instructions), last = w.checks[0]; go.disabled = busy || !has || w.off; go.lastChild.textContent = last ? 'Grade it again' : 'Grade this';
    fill(out, w.off ? h('p.muted.small', 'GradeBot is switched off in its locker.') : !has ? [h('p.muted.small', 'This one has no rubric yet. Is it on this page? Select it and press the button.'), h('button.btn.sm', { onclick: run(async () => { await call('browser:rubric', { id: chosen }); toast('RubricChaser kept that rubric.'); show(); }) }, 'Use what I selected as the rubric')] : last ? [h('p.muted.small', `Checked ${ago(last.at)}${last.words ? `, ${last.words.toLocaleString('en-US')} words` : ''}${asked ? `. GradeBot looked at ${asked}` : ''}.`), checkList(last)] : h('p.muted.small', `${w.rubric.criteria.length ? `The rubric has ${w.rubric.criteria.length} parts` : 'GradeBot uses what your teacher asks for'}. Press Grade this whenever you like.`), h('button.link.small', { onclick: () => nav.go('school/' + encodeURIComponent(chosen)) }, 'Open the assignment'));
  });
  const start = run(async () => { if (busy || !chosen) return; busy = true; go.disabled = true; stop.hidden = false; const id = chosen; fill(note, loader('gradebot'), ' GradeBot is reading your work'); try { const r = await call('browser:grade', { id }); asked = HOW[r.how] || ''; if (r.again) toast('Nothing changed since that check, so this is the same answer.'); } finally { busy = false; stop.hidden = true; note.textContent = SAYS; show(); } });
  // The assignment is guessed again only for another tab or another page.
  const look = run(async () => { const at = now().active + ' ' + (now().tabs.find(t => t.id === now().active)?.url || ''); if (at === tab || busy) return; tab = at; const r = await call('browser:work'); asked = ''; chosen = r.guess; fill(which, h('option', { value: '' }, 'Which assignment is this?'), r.list.map(a => h('option', { value: a.id, selected: a.id === chosen }, [a.title, a.course].filter(Boolean).join(', ')))); show(); });
  note.textContent = SAYS; el.append(which, h('div.row', go, stop), note, out); return { el, look };
}

function historyPage(root) {
  const out = h('div.cards'), draw = run(async () => { const rows = await call('browser:logs'); fill(out, rows.length ? rows.map(r => h('section.card', h('div.row', h('b.grow', new Date(r.startedAt).toLocaleString()), badge(r.active ? 'Active' : 'Ended', r.active ? 'ok' : '')), h('p.muted.small', `${r.active ? 'Time elapsed' : 'Session length'}: ${duration(r.lengthMs)}`), r.chatId && h('button.btn.sm', { onclick: () => nav.go('chat/' + r.chatId) }, 'Open the chat'))) : h('p.none', 'Browser sessions will be recorded here.')); });
  root.append(page('Session history', 'When you used the browser, and the chats from there. It ends when you go to another menu, and your tabs come back when you open the browser again. Golem keeps the tabs that are open, and no list of the pages you were on.', h('div.row', h('button.btn.primary', { onclick: () => nav.go('browser') }, icon('plus', 16), 'Open the browser')), out));
  void draw(); const timer = setInterval(draw, 1000); return () => clearInterval(timer);
}

// ---- image safety and filtering ----
// Custom rules are editable by the unlocked owner; the baseline content filters are not.
const split = t => t.split(/[,\n]/).map(x => x.trim()).filter(Boolean);
function pictureRules() {
  const el = h('div.pic-rules'), set = async v => draw(await call('texts:pics', v)), put = f => run(async x => { try { await set(f(x)); } catch (e) { draw(await call('texts:state')); throw e; } });
  const edit = (key, title, note, placeholder) => run(async () => { const was = (await call('texts:state')).pics[key], text = await promptBox(title, { value: was.join('\n'), note, placeholder, long: true }); if (text !== null && text !== undefined) await set({ [key]: split(text) }); });
  const pick = (label, value, list, key) => h('select.input', { 'aria-label': label, onchange: e => put(n => ({ [key]: n }))(Number(e.target.value)) }, list.map(([n, text]) => h('option', { value: n, selected: n === value }, text)));
  const some = l => l.length ? clip(l.join(', ')) : 'None yet', clip = t => t.length > 120 ? t.slice(0, 120) + '…' : t;
  function draw(st) {
    const p = st.pics, say = (key, label, about) => row(label, about, toggle(p[key], put(on => ({ [key]: on })), label)), web = st.shares.find(x => x.id === 'web')?.on, tell = !st.texting ? 'Texting is not set up yet. Your choices are kept for when it is.' : !web ? 'Look on the web is switched off in Systems, Texting and calls, so no pictures come now.' : st.helper && st.helper < 15 ? 'Your helper online is from an older Golem and does not know these rules yet. Press Set up again in Systems, Texting and calls.' : '', custom = p.words.length + p.sites.length;
    fill(el, h('section.group', h('h2', 'Image Safety & Filtering'), h('p.muted', 'Filtering is checked before a photo or page image is sent. Changes to supported settings are saved on this PC and synced to High John when it is online.'), tell && h('p.small.pic-tell', tell, ' ', h('button.link', { onclick: () => nav.go('settings/texts') }, 'Open Texting and calls')),
      row('Photo search SafeSearch', 'Tavily receives SafeSearch for photo searches. If it falls back to Wikipedia, the downstream checks below still apply.', badge('On for Tavily', 'ok')),
      row('Explicit and harmful terms', 'The built-in denylist checks photo requests, image addresses and page content. This protection cannot be switched off.', badge('Always on', 'ok')),
      row('Cloudflare Family DNS', 'Checks image-host and page domains. A blocked result or a DNS-filter error prevents the image from being sent.', badge('Fail closed', 'ok')),
      row('Your custom block lists', custom ? `${p.words.length} blocked ${p.words.length === 1 ? 'word' : 'words'} and ${p.sites.length} blocked ${p.sites.length === 1 ? 'website' : 'websites'}: ${some([...p.words, ...p.sites])}` : 'No custom word or website restrictions are set.', badge(custom ? 'Configured' : 'None', custom ? 'warn' : 'ok')),
      custom > 0 && h('div.row', h('span.grow', h('b', 'Clear custom restrictions'), h('span.muted.small', 'Removes only your custom blocked words and websites. The built-in filters and SafeSearch stay on.')), h('button.btn.sm', { onclick: run(async () => { if (!await confirmBox('Clear custom image restrictions?', 'This removes your blocked-word and blocked-website lists only. SafeSearch, the built-in explicit/harmful-term filter, and Cloudflare Family DNS remain on.', 'Clear custom rules', true)) return; await set({ words: [], sites: [] }); toast('Custom image restrictions cleared. Built-in protections are still on.'); }) }, 'Clear custom rules')),
      h('h3', 'What High John may send'), say('photos', 'Photos', 'The top photo of what you ask for'), say('pages', 'Screenshots of pages', 'A picture of the web page he opened'), say('wiki', 'Photos from Wikipedia only', 'Fewer photos, and rarely a wrong one'),
      row('Words you block', some(p.words), h('button.btn.sm', { 'aria-label': 'Change the words you block', onclick: edit('words', 'Words you block', 'One on each line. No picture comes when one is in your question, the address of the photo, or the page.', 'spider') }, 'Change')),
      row('Websites you block', some(p.sites), h('button.btn.sm', { 'aria-label': 'Change the websites you block', onclick: edit('sites', 'Websites you block', 'One on each line. High John does not open these for a text and sends no pictures from them.', 'example.com') }, 'Change')),
      row('Smallest photo', 'Smaller ones are skipped', pick('Smallest photo', p.size, [[1, 'Any size'], [200, '200 pixels wide'], [600, '600 pixels wide'], [1000, '1000 pixels wide']], 'size')),
      say('walls', 'Hold back error pages', 'Also empty pages and robot checks'), row('Web looks in one day', 'For answers and pictures together', pick('Web looks in one day', p.looks, [5, 10, 20, 30, 40].map(n => [n, String(n)]), 'looks')),
      h('p.muted.small', `Cloudflare Browser Run opens pages and renders screenshots; it is not a safety filter. Sendblue delivers media after checks pass. No AI looks at the image itself, so the filters cannot guarantee that every permitted photo is appropriate.`)));
  }
  void run(async () => draw(await call('texts:state')))(); return el;
}

// ---- accounts ----
const addAccount = run(async () => {
  const have = new Set((await call('browser:accounts')).list.map(a => a.name.toLowerCase())), known = state.accounts.filter(a => a.email && a.kind !== 'agentmail' && !have.has(a.email.toLowerCase())); let name = '';
  const field = h('input.input', { type: 'text', autocomplete: 'off', placeholder: 'you@gmail.com', 'aria-label': 'Email address or name', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); $('.modal-actions .primary', field.closest('dialog')).click(); } } });
  name = await dialog({ title: 'Add an account to the browser', body: close => [h('p.muted', 'It gets its own sign-ins, apart from the other accounts. You sign in on the website itself.'), known.length > 0 && h('div.people', known.map(a => h('button.person', { onclick: () => close(a.email) }, icon('user', 15), a.email))), field], actions: [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: () => field.value.trim() || undefined }], onopen: () => field.focus() });
  if (!name) return false; const { current } = await call('browser:account-add', { name }); await call('browser:account-sign-in', { id: current }); return true;
});
function browserSafety() {
  const el = h('section.group'), preview = list => { const text = list.join(', '); return text ? text.slice(0, 120) + (text.length > 120 ? '…' : '') : 'None added'; };
  const draw = run(async () => {
    const s = await call('browser:safety');
    fill(el, h('h2', 'Browser content filters'), h('p.muted', 'Always-on adult search and mature-site checks apply only to this local Browser. They do not change the agents’ Cloudflare web browser or photo search. Custom additions are saved on this PC; the built-in checks cannot be turned off.'),
      row('Built-in adult checks', `${s.builtInWords} blocked search terms and ${s.builtInSites} mature-site domains`, badge('Always on', 'ok')),
      row('Extra blocked words', preview(s.words), h('button.btn.sm', { 'aria-label': 'Change extra Browser blocked words', onclick: edit('words', 'Extra words to block', 'Add one word or phrase per line. Built-in adult checks remain on.', s.words) }, 'Change')),
      row('Extra blocked websites', preview(s.sites), h('button.btn.sm', { 'aria-label': 'Change extra Browser blocked websites', onclick: edit('sites', 'Extra websites to block', 'Add one domain per line, such as example.com. Subdomains are blocked too.', s.sites) }, 'Change')),
      (s.words.length || s.sites.length) && h('div.row', h('span.grow', h('b', 'Clear custom Browser rules'), h('span.muted.small', 'Built-in adult checks stay on.')), h('button.btn.sm', { onclick: run(async () => { if (!await confirmBox('Clear custom Browser rules?', 'This clears only your extra words and websites. The built-in adult search and mature-site checks stay on.', 'Clear custom rules', true)) return; await call('browser:safety-set', { words: [], sites: [] }); toast('Custom Browser rules cleared. Built-in checks are still on.'); await draw(); }) }, 'Clear custom rules')));
  });
  const edit = (key, title, note, values) => run(async () => { const text = await promptBox(title, { value: values.join('\n'), note, placeholder: key === 'words' ? 'adult phrase' : 'example.com', long: true }); if (text !== null && text !== undefined) { await call('browser:safety-set', { [key]: split(text) }); await draw(); } });
  void draw(); return el;
}
function settings(root, sc) {
  const list = h('div.bx-accounts');
  const draw = run(async () => {
    const { list: rows, current } = await call('browser:accounts');
    fill(list, rows.map(a => { const on = a.id === current; return h('div.card.bx-account', { class: on ? 'on' : '', data: { id: a.id } },
      h('button.bx-pick', { 'aria-pressed': String(on), 'aria-label': 'Use ' + a.name, onclick: run(async () => { await call('browser:account-use', { id: a.id }); toast('New tabs now use ' + a.name + '.'); await draw(); }) }, face(a, rows), h('span.grow', h('b', a.name), h('span.muted.small', a.signedIn ? 'Signed in to Google' : 'Not signed in to Google')), on && badge('In use', 'ok')),
      h('div.row', a.signedIn ? h('button.btn.sm', { onclick: run(async () => { if (await confirmBox('Sign out ' + a.name + '?', 'This signs the account out of every website in this browser and clears its cookies here. Your accounts themselves stay as they are.', 'Sign out', true)) { await call('browser:account-sign-out', { id: a.id }); await draw(); } }) }, 'Sign out') : h('button.btn.sm', { onclick: run(() => call('browser:account-sign-in', { id: a.id })) }, 'Sign in'),
        h('button.btn.sm', { onclick: run(async () => { const name = await promptBox('Name of this account', { value: a.name, note: 'With an email address, Google\'s sign-in page fills it in for you.' }); if (name) { await call('browser:account-rename', { id: a.id, name }); await draw(); } }) }, 'Rename'),
        a.id !== 'main' && h('button.btn.sm', { onclick: run(async () => { if (await confirmBox('Remove ' + a.name + '?', 'Its tabs close, and its sign-ins and cookies are deleted from Golem\'s browser. The account itself stays as it is.', 'Remove', true)) { await call('browser:account-remove', { id: a.id }); await draw(); } }) }, 'Remove'))); }));
  });
  const by = h('span'), byDraw = run(async () => { const s = await call('browser:state'); fill(by, toggle(s.byAccount, run(on => call('browser:group', { do: 'by', on })), 'Group tabs by account')); }); void byDraw();
  root.append(h('section.group', h('h2', 'Account to sign in with'), h('p.muted', 'Pick the account that new tabs use. Each one has its own sign-ins, so you can stay signed in to several. Tabs that are open keep the account they started with.'), list, row('Add an account', 'For example your school account next to your own', h('button.btn', { onclick: () => addAccount() }, icon('plus', 16), 'Add'))),
    browserSafety(),
    h('section.group', h('h2', 'Tab groups'), row('Group tabs by account', 'The tabs of one account stand together, under its name. New tabs join by themselves. This needs no AI, and groups you made come back when you switch it off.', by), h('p.muted.small', 'For groups by subject, press Ask in the Browser and say "Organize my tabs", or right-click a tab.')),
    h('section.group', h('h2', 'Pictures by text'), h('p.muted', 'Photo and screenshot permissions, custom restrictions and always-on safety layers are managed together.'), h('button.btn.sm', { onclick: () => nav.go('settings/image-safety') }, 'Open Image Safety & Filtering')),
    h('section.group', h('h2', 'More'), row('Session history', 'When you used the browser, and its chats', h('button.btn.sm', { onclick: () => nav.go('browser/history') }, 'Open')), h('p.muted.small', 'Google may refuse to sign you in inside another app. Golem then offers to open the page in your usual browser.')));
  void draw(); let soon = 0; sc.on('browser-state', () => { clearTimeout(soon); soon = setTimeout(draw, 400); }); sc.add(() => clearTimeout(soon));
}
function imageSafety(root) { root.append(pictureRules()); }
export function installBrowserPage(addView) { addView('browser', browserPage); addSection('browser', 'Browser', 'research', settings); addSection('image-safety', 'Image Safety & Filtering', 'shield', imageSafety); }
