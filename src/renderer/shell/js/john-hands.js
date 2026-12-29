// High John's hands in the window. On a call he opens pages, scrolls, presses and types here, slowly enough to follow, with a gold ring on what he touches.
// What he may do is decided in src/main/home/hands.cjs. Here is only how it is done, and what he gets to see. A password field is never read or filled.
import { notOwner } from './menu-use.js';
import { h, call, $, ymd } from './lib.js';
import { state, on, nav } from './state.js';
import { frozen } from './freeze.js';
import { collect, pagesNow, openSearch } from './finder.js';
import { pick } from './john-find.js';
import { SYSTEMS, ABOUT, sectionOf } from './settings.js';
import { contact } from './team.js';
import { current as talk } from './chat.js';
import { FOLDERS, MORE } from './mail.js';
import { live } from './john-call.js';
import { PLACES as DRIVE } from './drive-kit.js';
const sleep = ms => new Promise(r => setTimeout(r, ms)), clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
// Pages whose words are all Golem's own. Everywhere else can stand what other people wrote.
const outside = () => !/^(settings|usage|anansi)(\/|$)/.test(nav.current());

// ---- everything that has a name ----
let kept = null; const DAY = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
async function everything() {
  if (kept && Date.now() - kept.t < 15000) return kept.rows; const get = (c, v) => call(c, v).catch(() => null), go = to => () => nav.go(to), rows = [], add = (kind, label, to, where = '', words = '', more = {}) => label && rows.push({ kind, label: String(label), where, words: words + ' ' + where, go: typeof to === 'string' ? go(to) : to, to: typeof to === 'string' ? to : '', ...more });
  const [all, school, grades, made, flows, research, notes, rooms, mail, lockers, colleges, agenda, things] = await Promise.all([collect().catch(() => []), get('school:get'), get('grades:get'), get('creations:list'), get('auto:list'), get('research:list'), get('library:list'), get('groupchat:get'), get('mail:list', { folder: 'inbox', limit: 60 }), get('lockers:list'), get('recruit:info'), get('calendar:view', { from: ymd(), to: ymd(new Date(Date.now() + 45 * 864e5)) }), get('made:list')]);
  for (const x of all) if (['Settings page', 'Setting', 'Page', 'Plugin', 'Skill', 'Chat'].includes(x.kind) && !(x.kind === 'Chat' && !state.investShared && state.chats.some(c => c.agent === BANKER && c.title === x.label))) rows.push({ kind: x.kind, label: x.label, where: x.kind === 'Setting' ? 'in Systems, ' + x.about : x.kind === 'Settings page' ? 'in Systems' : x.about || '', words: [...x.words].join(' '), go: x.go, to: x.to || '', lift: x.kind === 'Page' ? 6 : x.kind === 'Settings page' ? 5 : x.kind === 'Setting' ? 3 : x.kind === 'Skill' ? -6 : 0 });
  for (const a of school?.items || []) add('Assignment', a.title, 'school/' + encodeURIComponent(a.id), [a.course, a.due && 'due ' + DAY(a.due), a.done && 'done'].filter(Boolean).join(', '), 'assignment homework', { lift: a.done ? -4 : 1 });
  for (const c of grades?.classes || []) add('Class', c.name, 'grades', 'in Grades', 'class grade');
  for (const p of state.team.projects) add('Project', p.title || p.name, 'projects/' + p.id, p.active ? 'running' : '', 'project');
  for (const a of [{ id: '', name: 'High John' }, ...state.team.agents, ...state.team.staff || []]) add('Agent', a.name, () => a.id ? contact(a.id) : nav.go('chat'), clip(a.role, 60), 'agent chat');
  for (const a of lockers || []) add('Locker', a.name + '\'s locker', 'group/agents/' + a.id, '', 'locker', { lift: -2 });
  for (const r of rooms?.rooms || []) add('Group chat', r.title, 'group/' + r.id, r.state === 'open' ? 'open' : 'saved', 'group chat room');
  for (const c of made || []) add('Creation', c.title, 'creations/' + c.id, c.kind, 'creation'); for (const m of things || []) if (m.type === 'draft' && !m.gone) add('Email', m.title, m.open, 'a draft, ' + (m.state || '').toLowerCase(), 'mail email draft'); for (const f of flows?.flows || []) add('Automation', f.name, 'automations/' + f.id, '', 'automation');
  for (const j of research?.jobs || []) add('Research', j.question, 'research/' + j.id, '', 'research'); for (const d of notes || []) if (d.status === 'active') add('Note', d.title, d.type === 'classnote' ? 'notes/' + d.id : 'knowledge/library/' + d.id, d.type === 'classnote' ? 'in Notes' : 'in Knowledge', 'note document');
  for (const c of colleges?.schools || []) add('College', c.name, 'recruiting/' + c.id, 'in Recruiting', 'college school');
  for (const [id, label] of [...FOLDERS, ...MORE]) add('Mail folder', label, 'email/all/' + id, 'in Email', 'mail email folder'); add('Mail folder', 'Drafts', 'email/drafts', 'in Email', 'mail email'); for (const [id, label] of DRIVE) add('Drive', label, 'drive/l/all/files/' + id, 'in Drive', 'google files');
  for (const m of mail?.items || []) add('Email', m.subject || 'No subject', `email/open/${m.account}/${m.threadId}`, 'from ' + clip(String(m.from).replace(/<.*/, '').replace(/"/g, ''), 40), 'mail email ' + m.from, { lift: -3 });
  // Of an event that comes again and again only the next one, or its name would never be clear.
  const had = new Set(); for (const e of agenda?.events || []) if (!had.has(e.title)) { had.add(e.title); add('Event', e.title, ['calendar/event', e.account, encodeURIComponent(e.calendarId), encodeURIComponent(e.id)].join('/'), DAY(e.day + 'T12:00') + ', in Calendar', 'event calendar appointment', { lift: -1 }); }
  kept = { t: Date.now(), rows }; return rows;
}
const brief = x => ({ kind: x.kind, label: x.label, where: x.where });
// Where things are, for the start of a call. It comes from the menus themselves, so it is right after every update.
const map = () => [`Pages: ${[...new Set(pagesNow().map(x => x[1]))].join(', ')}.`, ...SYSTEMS.map(g => `Systems, ${g.label}: ${g.pages.map(id => sectionOf(id)[1] + (ABOUT[id] ? ` (${ABOUT[id].charAt(0).toLowerCase() + ABOUT[id].slice(1)})` : '')).join(', ')}.`), 'Also by name: chats, assignments, projects, agents and their lockers, group chats, emails, creations, automations, research, notes, colleges.'].join('\n');

// ---- what is on the screen ----
const shown = el => !!el.getClientRects().length && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }), CONTROL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [contenteditable="true"], [role="slider"]';
// The iPhone's messages are other people's words to the owner, so nothing on their page is read out to him or pressed by him, not even a name.
// The same goes for what the owner owns, unless they shared it in Investments, and for their chats with the Investment bot.
const BANKER = 'investment-bot', stocks = () => !state.investShared && (/^invest(\/|$)/.test(nav.current()) || (/^chat(\/|$)/.test(nav.current()) && (talk.chat?.agent || talk.agent) === BANKER));
const shut = () => /^messages(\/|$)/.test(nav.current()) || stocks(), privately = () => stocks() ? 'This page shows what they own in stocks. It is private: you do not see it, and you cannot read or press anything there. They can share it with you in Tools, Investments, Sources and privacy. You can open another page.' : 'This page shows the messages of their iPhone. It is private: you do not see it, and you cannot read, write or send anything there. They do that by hand. You can open another page.';
// What lies on top takes everything: a small window first, then a small menu, else the page.
const layer = () => [...document.querySelectorAll('dialog[open]')].at(-1) || $('.popmenu'), places = () => { if (shut()) return []; const l = layer(); return l ? [l] : ['#head', '#main', '#panel'].map(s => $(s)).filter(x => x && !x.hidden && shown(x)); };
const SECRET = /\b(pin|passwords?|passphrase|passcode|secret|tokens?|keys?|cvc|cvv|codes?|card number)\b/i;
const text = el => clip(el.innerText ?? el.textContent, 90);
function labelOf(el) {
  const own = el.getAttribute('aria-label'); if (own) return clip(own, 90); if (el.matches('button, a, summary')) return text(el) || clip(el.title, 90);
  const row = el.closest('.setrow')?.querySelector('.setlabel'), field = el.closest('label'); if (row) return clip(row.textContent, 90); if (field) { const c = field.cloneNode(true); for (const x of c.querySelectorAll('input, select, textarea, button')) x.remove(); const t = clip(c.textContent, 90); if (t) return t; } return clip(el.placeholder || el.title || el.name || 'field', 90);
}
const secret = el => el.matches('input, textarea') && (el.type === 'password' || SECRET.test([labelOf(el), el.placeholder, el.name].join(' '))), type = el => el.matches('input[type=checkbox], input[type=radio]') ? 'switch' : el.matches('select') ? 'list' : el.matches('input, textarea, [contenteditable]') ? 'field' : el.matches('a') ? 'link' : 'button';
function near(el) { const box = el.closest('.item, .setrow, .card, .line, .gc-msg, .nav, section' + (el.matches('button') ? ', dialog' : '')), t = box && clip(box.querySelector('b, .setlabel, h2, h3, .what')?.textContent, 100); return t && t !== labelOf(el) ? t : ''; }
function stateOf(el) {
  if (el.disabled) return ' (cannot be pressed now)'; if (type(el) === 'switch') return el.checked ? ' = on' : ' = off'; if (type(el) === 'list') return ` = ${clip(el.selectedOptions[0]?.text, 60)}. Options: ${clip([...el.options].map(o => o.text).join(', '), 240)}`;
  if (type(el) === 'field') return secret(el) ? ' (private: they fill it in themselves)' : el.matches('[data-hush]') ? (el.value ? ' (filled in, and private)' : ' (empty)') : (el.value ?? el.textContent) ? ` = "${clip(el.value ?? el.textContent, 80)}"` : ' (empty)'; return el.getAttribute('aria-pressed') === 'true' || el.classList.contains('on') ? ' (on)' : el.getAttribute('aria-expanded') === 'false' || (el.matches('summary') && !el.parentElement.open) ? ' (closed)' : '';
}
const inView = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
let numbered = [], keys = new Map(), nth = 0;
const controls = roots => roots.flatMap(r => [...r.querySelectorAll(CONTROL)]).filter(el => shown(el) && !el.closest('.notch, .john-ring, [data-private]'));
function words(root, most) { const out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n = 0, last = null; while (n < most && walk.nextNode()) { const p = walk.currentNode.parentElement, t = walk.currentNode.nodeValue.replace(/\s+/g, ' ').trim(); if (!t || !p || p.closest('script, style, select, .notch, .john-ring, [data-private]') || !shown(p) || !inView(p)) continue; const block = p.closest('p, li, h1, h2, h3, button, .item, .setrow, .card, tr, label, section, dialog, div'); out.push(block === last ? ' ' : '\n', t); last = block; n += t.length + 1; } return out.join('').trim(); }
const title = () => { const l = !shut() && layer(); return l ? `On top of the page is ${l.matches('dialog') ? `a small window: ${clip(l.querySelector('h2')?.textContent || l.querySelector('input')?.getAttribute('aria-label') || 'no name', 80)}` : 'a small menu'}. ` : ''; }, pageName = () => shut() ? stocks() ? 'Investments' : 'Messages' : clip($('#main h1')?.textContent || $('#head .title')?.textContent || pagesNow().find(x => x[3] === nav.current())?.[1] || nav.current().split('/')[0], 80);
export function screen() {
  if (shut()) { numbered = []; return `Page: ${pageName()}. ${privately()}`; }
  const roots = places(), box = scroller(), list = controls(roots); numbered = []; const many = list.length > 70, use = many ? list.filter(inView).slice(0, 80) : list, line = el => { numbered.push(el); const n = near(el); return `${numbered.length} ${type(el)} "${labelOf(el)}"${n ? ` at "${n}"` : ''}${stateOf(el)}`; };
  const web = onWeb() ? '\nA website fills this page. You cannot see into it. The Ask button beside the address opens an agent who can read it.' : '', far = box ? [box.scrollTop > 20 && 'more above', box.scrollTop + box.clientHeight < box.scrollHeight - 20 && 'more below'].filter(Boolean).join(' and ') : '';
  const menu = layer() ? '' : '\nMenu on the left: ' + [...document.querySelectorAll('#rail button, #sidebar .nav > button, #sidebar button.nav, #sidebar .maker')].filter(shown).slice(0, 40).map(el => clip(labelOf(el), 40)).filter((x, i, a) => a.indexOf(x) === i).join(', ');
  return `Page: ${pageName()}. ${title()}${far && `There is ${far}.`}${web}\nWords in sight:\n${roots.map(r => words(r, 3000)).join('\n')}\n\nControls${many ? ' in sight (there are more)' : ''}:\n${use.map(line).join('\n')}${menu}`;
}
const onWeb = () => nav.current() === 'browser' && !layer();
// The part of the page that scrolls: the biggest one that has more to show.
function scroller() { const l = layer(), all = (l ? [l, ...l.querySelectorAll('*')] : [$('#main'), ...$('#main').querySelectorAll('*')]).filter(e => e.scrollHeight > e.clientHeight + 8 && e.clientHeight > 60 && /auto|scroll/.test(getComputedStyle(e).overflowY)); return all.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] || null; }

// ---- the ring ----
let ring = null, tag = null, held = null, fade = 0;
function put(el, words = '') {
  if (!ring) { tag = h('span.tag'); ring = h('div.john-ring', { popover: 'manual', 'aria-hidden': 'true' }, tag); document.body.append(ring); } if (!ring.isConnected) document.body.append(ring);
  if (ring.matches(':popover-open')) ring.hidePopover(); ring.showPopover(); clearTimeout(fade); const r = el.getBoundingClientRect(), b = 5; Object.assign(ring.style, { left: r.left - b + 'px', top: r.top - b + 'px', width: r.width + 2 * b + 'px', height: r.height + 2 * b + 'px' }); tag.textContent = words; ring.classList.toggle('asks', !!words); ring.classList.toggle('side', innerWidth - r.right > 150); ring.classList.add('on');
}
const away = (ms = 700) => { clearTimeout(fade); fade = setTimeout(() => { ring?.classList.remove('on', 'hit'); setTimeout(() => { if (ring && !ring.classList.contains('on') && ring.matches(':popover-open')) ring.hidePopover(); }, 260); }, ms); };
async function touch(el) { if (!inView(el) || el.getBoundingClientRect().bottom > innerHeight - 30 || el.getBoundingClientRect().top < 60) { el.scrollIntoView({ block: 'center' }); await sleep(120); } put(el); await sleep(420); ring.classList.add('hit'); await sleep(110); ring.classList.remove('hit'); }

// ---- finding a control ----
function find({ what, how, enter }) {
  const t = String(what || '').trim(), no = /^(?:number |no\.? |#)?(\d{1,3})$/i.exec(t), fits = el => how === 'fill' ? type(el) !== 'button' && type(el) !== 'link' : true; let el = no ? numbered[no[1] - 1] : null; if (el && (!el.isConnected || !shown(el))) el = null;
  if (!el && t) {
    const want = t.toLowerCase(), wide = layer() ? places() : [...places(), $('#sidebar'), $('#rail'), $('#top')].filter(Boolean), all = controls(wide).filter(fits), name = x => labelOf(x).toLowerCase(), tries = [x => name(x) === want, x => name(x).startsWith(want), x => name(x).includes(want), x => want.length > 4 && want.includes(name(x)) && name(x).length > 3];
    for (const f of tries) { const hit = all.filter(f), on = hit.filter(inView), use = on.length === 1 ? on : hit; if (use.length === 1) { el = use[0]; break; } if (use.length > 1) { if (use.every(x => labelOf(x) === labelOf(use[0]) && near(x) === near(use[0]))) { el = use[0]; break; } numbered = use.slice(0, 12); return { many: numbered.map((x, i) => `${i + 1} ${type(x)} "${labelOf(x)}"${near(x) ? ` at "${near(x)}"` : ''}`).join('\n') }; } }
  }
  if (!el || !fits(el) || el.disabled) return {}; const key = 'k' + ++nth; keys = new Map([...keys].slice(-20)); keys.set(key, el);
  // His own button would hang up, because the call is on already.
  if (el.closest('.world.john') || el.getAttribute('aria-label') === 'Call High John') return { self: true };
  return { key, label: labelOf(el), near: near(el), at: nav.current(), danger: el.classList.contains('danger'), link: el.matches('a[href^="http"]') ? new URL(el.href).host : '', moves: el.hasAttribute('data-go') || el.matches('summary'), dialog: !!el.closest('dialog'), private: how === 'fill' && secret(el), hand: !!el.closest('.approval, dialog.unfreeze, #lock, .setup'), long: enter && el.matches('textarea, [contenteditable]') };
}
const after = async was => { await sleep(380); const toasts = [...document.querySelectorAll('#toasts .toast')].map(t => clip(t.querySelector('span')?.textContent, 160)).join(' '); return { text: `Page: ${pageName()}. ${title()}${toasts && `A note says: ${toasts} `}${was !== nav.current() || layer() ? clip(places().map(r => words(r, 700)).join(' '), 700) : ''}`, outside: outside() }; };
async function press({ key }) { const el = keys.get(key), was = nav.current(); if (!el?.isConnected || el.disabled) return { text: 'It is not there any more. Look at the screen again.' }; await touch(el); notOwner(); el.click(); away(); return after(was); }
async function type_({ key, text: t, enter }) {
  const el = keys.get(key), was = nav.current(); if (!el?.isConnected || secret(el)) return { text: 'It is not there any more. Look at the screen again.' }; await touch(el); const fire = name => el.dispatchEvent(new Event(name, { bubbles: true }));
  if (type(el) === 'list') { const o = [...el.options], w = t.trim().toLowerCase(), hit = o.find(x => x.text.toLowerCase() === w) || o.find(x => x.text.toLowerCase().startsWith(w)) || o.find(x => x.text.toLowerCase().includes(w)); if (!hit) { away(0); return { text: `It has no such option. The options are: ${clip(o.map(x => x.text).join(', '), 600)}` }; } el.value = hit.value; fire('input'); fire('change'); }
  else if (type(el) === 'switch') { const want = !/^(off|no|false|out|0)$/i.test(t.trim()); if (el.checked !== want) el.click(); }
  else { el.focus({ preventScroll: true }); if (el.isContentEditable) el.textContent = t; else Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, el.matches('textarea') ? t : t.replace(/\s*\n\s*/g, ' ')); if (/^(date|time|number|range)$/.test(el.type) && t.trim() && !el.value) { away(0); return { text: `That does not fit into this field. It takes ${el.type === 'date' ? 'a date like 2026-12-31' : el.type === 'time' ? 'a time like 15:30' : 'a number'}.` }; } fire('input'); fire('change'); if (enter && el.isConnected && el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))) el.form?.requestSubmit(); }
  away(); return after(was);
}

// ---- moving around ----
const typed = d => [...d.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea')].some(e => e.value && e.value !== e.defaultValue && !d.matches('.palette'));
// Small menus and windows that hold nothing you typed give way to a new page.
function clear() { $('.popmenu')?.remove(); for (const d of [...document.querySelectorAll('dialog[open]')].reverse()) { if (typed(d)) return false; d.close(); } return true; }
async function open({ name, kind }) {
  const r = pick(await everything(), name, kind); if (!r.one) return { many: r.many?.map(brief), near: r.near?.map(brief), outside: [...r.many || [], ...r.near || []].some(x => ['Assignment', 'Email', 'Event', 'Class'].includes(x.kind)) };
  if (!clear()) return { blocked: true }; notOwner(); r.one.go(); if (nav.current() !== 'chat') kept = null; await sleep(650); const heads = shut() ? [] : [...$('#main').querySelectorAll('h1, h2, .setlabel, summary')].filter(shown).slice(0, 14).map(x => clip(x.textContent, 50)); return { opened: brief(r.one), note: shut() ? privately() : heads.length ? `On the page: ${heads.join('; ')}.` : '', outside: outside() };
}
async function move({ how, to }) {
  if (shut() && to) return { text: privately() };
  if (to) { const want = to.toLowerCase(), all = [...(layer() || $('#main')).querySelectorAll('h1, h2, h3, .setlabel, b, summary, label, p, li')].filter(shown), el = all.find(e => clip(e.textContent, 200).toLowerCase() === want) || all.find(e => clip(e.textContent, 400).toLowerCase().includes(want)); if (!el) return { text: 'Those words are not on this page.' }; el.scrollIntoView({ block: 'center' }); await sleep(150); put(el.closest('.setrow') || el); away(1400); return { text: 'It is in sight now.' }; }
  if (how === 'back' || how === 'forward') { clear(); $(`#top [aria-label^="${how === 'back' ? 'Back' : 'Forward'} ("]`)?.click(); await sleep(400); return { text: `Page: ${pageName()}.` }; }
  if (how === 'close') { const l = layer(); if (!l) { const p = $('#panel'); if (p && !p.hidden) { $('#top [aria-label="Details"]')?.click(); return { text: 'The details at the side are closed.' }; } return { text: 'Nothing lies on top of the page.' }; } if (l.matches('dialog')) l.close(); else l.remove(); await sleep(150); return { text: 'It is closed. ' + title() }; }
  if (onWeb()) return { web: true }; const box = scroller(); if (!box) return { text: 'Everything on this page is in sight already.' }; const was = box.scrollTop, end = how === 'top' ? 0 : how === 'bottom' ? box.scrollHeight : was + (how === 'up' ? -0.8 : 0.8) * box.clientHeight;
  box.scrollTo({ top: end, behavior: document.documentElement.classList.contains('still') ? 'auto' : 'smooth' }); await sleep(450); return { text: Math.abs(box.scrollTop - was) < 4 ? `This is the ${how === 'up' || how === 'top' ? 'top' : 'end'} already.` : 'The page moved.' };
}
async function search({ words: q }) { if (!clear()) return { text: 'A small window with something typed in it is open. Ask whether to close it first.' }; openSearch(); const i = $('dialog.palette input'); if (!i) return { text: 'The search did not open.' }; i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); await sleep(900); return { text: [...document.querySelectorAll('dialog.palette .hit')].slice(0, 10).map(x => clip(x.innerText, 120)).join('\n') || 'Nothing was found.', outside: true }; }

const DO = { look: () => ({ text: screen(), outside: outside() }), find: async ({ name }) => { const r = pick(await everything(), name); return { near: (r.one ? [r.one] : r.many || r.near || []).map(brief) }; }, open, move, search, press, fill: type_, 'find-control': find };
let acted = 0, told = false;
on('john-do', async m => {
  if (m.do === 'wait') { const el = keys.get(m.key); if (el?.isConnected) { held = el; put(el, m.text); } return; } if (m.do === 'unwait' || m.do === 'rest') { held = null; away(0); if (m.do === 'rest') { numbered = []; keys.clear(); kept = null; } return; }
  let r; if (state.locked || frozen() || !live.on || !DO[m.do]) r = {}; else { acted = Date.now(); if (held && ['open', 'move', 'press', 'fill', 'search'].includes(m.do)) { held = null; away(0); } try { r = await DO[m.do](m); } catch (e) { r = { text: 'That did not work: ' + clip(e.message, 160) }; } } call('john:done', { id: m.id, r: JSON.stringify(r).slice(0, 60000) }).catch(() => {});
});
// The map goes along with the start of the call, before the call itself asks for it.
on('john-call', v => { if (v !== live) return; if (live.on && !told) { told = true; call('john:map', { text: map().slice(0, 8000) }).catch(() => {}); } if (!live.on) told = false; });
// What the owner does with their own mouse and keys is theirs, not his.
for (const t of ['pointerdown', 'keydown']) addEventListener(t, e => { if (e.isTrusted && live.on && Date.now() - acted < 25000) { acted = 0; call('john:mine').catch(() => {}); } }, true);
