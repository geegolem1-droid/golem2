// People: the suggestions under an address while an email is written, a small window to look somebody up, and the page in Systems that says where
// the names come from. Names of other people are private: High John's eyes skip everything marked data-private, and none of it goes to an AI.
import { h, fill, icon, iconBtn, call, run, toast, badge, dialog, confirmBox, ago, plural } from './lib.js';
import { state, nav } from './state.js';
import { addSection } from './settings.js';
import { connectGoogle } from './accounts.js';
export const people = v => v.split(/[,;\s]+/).map(x => (/<([^>]+)>/.exec(x)?.[1] || x).trim()).filter(Boolean);
export const GOOD = /^[^\s@<>(),;:"[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const HOW = { sound: 'Sounds like it', near: 'Close to what you typed', short: 'Short for it' }, box = e => String(e).split('@')[0];
const TWINS = 'Two people here have almost the same name. Check the address before you pick.';

// One person in a list: name, whole address, where Golem knows them from, and in which of your accounts.
function one(p, i, on, choose) {
  return h('button.person-hit', { role: 'option', class: i === on ? 'on' : '', 'aria-selected': String(i === on), onpointerdown: e => { e.preventDefault(); choose(p); }, onclick: e => { if (!e.detail) choose(p); } },
    h('b', p.name || box(p.email)), h('span.person-mail', p.email), h('span.person-from', p.how !== 'exact' && h('i', HOW[p.how]), p.twin && h('i.twin', 'Almost the same name'), [...p.from, ...p.of.length ? ['known in ' + p.of.join(' and ')] : []].join(', ')));
}
// The keys of such a list. Nobody is chosen before you go there with the arrows, unless only one person can be meant.
function list(find, choose) {
  const el = h('div.suggest', { hidden: true, role: 'listbox', data: { private: '' } }); let rows = [], at = -1, turn = 0;
  const draw = note => { fill(el, rows.map((p, i) => one(p, i, at, pick)), rows.some(p => p.twin) && h('p.person-note', icon('warning', 14), TWINS), note && h('p.person-note', note)); el.hidden = !rows.length && !note; }, pick = p => { hide(); choose(p); }, hide = () => { turn++; rows = []; el.hidden = true; };
  const look = async (text, account, skip) => { const me = ++turn; if (!text.trim()) { rows = []; draw(); return; } const r = await find({ text, account, skip }).catch(() => ({ rows: [] })); if (me !== turn) return; rows = r.rows.filter(p => p.email !== text.trim().toLowerCase()); if (rows.length < r.rows.length && rows.every(p => p.how !== 'exact')) rows = []; at = r.pick && rows.length === r.rows.length ? 0 : -1; draw(!r.rows.length && text.trim().length > 3 && !text.includes('@') && ['Nobody found. ', h('button.link', { onpointerdown: e => { e.preventDefault(); hide(); nav.go('settings/people'); } }, 'Where names come from')]); };
  const key = e => {
    if (el.hidden || !rows.length) { if (e.key === 'Escape' && !el.hidden) { e.preventDefault(); e.stopPropagation(); hide(); } return; } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = e.key === 'ArrowDown' ? (at + 1) % rows.length : (Math.max(at, 0) - 1 + rows.length) % rows.length; draw(); el.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (at >= 0) pick(rows[at]); else draw('Press the down arrow to choose, then Enter.'); } else if (e.key === 'Tab' && at >= 0 && !e.shiftKey) { e.preventDefault(); pick(rows[at]); }
  };
  return { el, look, key, hide };
}
const ask = v => call('people:find', { text: v.text.slice(0, 200), ...(v.account ? { account: v.account } : {}), skip: (v.skip || []).filter(x => x.length > 2 && x.length < 255).slice(0, 100) });

// The field for To, Cc and Bcc. from(): the address the email goes out from.
export function addresses(value, label, extra = {}, from = () => '') {
  const input = h('input.input', { value, 'aria-label': label, autocomplete: 'off', spellcheck: false, role: 'combobox', 'aria-autocomplete': 'list', data: { hush: '' }, ...extra }), word = () => /[^,;]*$/.exec(input.value)[0].trim(), hint = h('p.person-hint', { hidden: true, data: { private: '' } });
  const l = list(ask, p => { input.value = input.value.replace(/[^,;]*$/, '').replace(/([,;])$/, '$1 ') + p.email + ', '; input.focus(); input.dispatchEvent(new Event('input')); });
  // An address that was typed by hand and is one or two letters away from somebody Golem knows.
  const check = async () => { const typed = people(input.value).filter(x => GOOD.test(x)); for (const e of typed) { const m = await call('people:meant', { email: e }).catch(() => null); if (!m || !input.value.includes(e)) continue; fill(hint, 'Did you mean ', h('b', m.name || m.email), ` ${m.name ? m.email : ''}? `, h('button.link', { onclick: () => { input.value = input.value.replace(e, m.email); hint.hidden = true; input.dispatchEvent(new Event('input')); } }, 'Use it')); hint.hidden = false; return; } hint.hidden = true; };
  input.addEventListener('input', () => { void l.look(word(), from(), people(input.value.replace(/[^,;]*$/, ''))); if (!word()) void check(); }); input.addEventListener('keydown', l.key); input.addEventListener('blur', () => { l.hide(); void check(); });
  return { input, el: h('div.suggested', input, l.el, hint) };
}
// Looks somebody up. Answers with the address, or null.
export function findPerson({ title = 'Find an address', note = 'Type the name the way it sounds.', account = '', label = 'Use this address' } = {}) {
  let got = null; const pickBtn = () => out.closest('dialog')?.querySelector('.modal-actions .primary'), out = h('div.person-pick', { hidden: true, data: { private: '' } }), input = h('input.input', { 'aria-label': 'Name', placeholder: 'Name', autocomplete: 'off', spellcheck: false, data: { hush: '' } });
  const l = list(ask, p => { got = p; input.value = p.name || p.email; fill(out, h('b', p.name || box(p.email)), h('span', p.email), h('span.muted.small', p.from.join(', '))); out.hidden = false; pickBtn()?.focus(); });
  input.addEventListener('input', () => { got = null; out.hidden = true; void l.look(input.value, account); }); input.addEventListener('keydown', l.key);
  return dialog({ title, body: [h('p.muted', note), h('div.suggested.flow-list', input, l.el), out], actions: [{ label: 'Cancel', value: null }, { label, primary: true, value: () => { if (!got) { toast('Pick somebody from the list first.', { bad: true }); return undefined; } return got.email; } }], onopen: () => input.focus() });
}

// ---- the page in Systems ----
const add = run(async again => {
  const name = h('input.input', { 'aria-label': 'Their name', placeholder: 'First and last name', data: { hush: '' } }), email = h('input.input', { 'aria-label': 'Their address', placeholder: 'name@example.com', data: { hush: '' } });
  if (await dialog({ title: 'Add somebody', body: [h('label.field', h('span', 'Name'), name), h('label.field', h('span', 'Email address'), email)], actions: [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: async () => { try { await call('people:save', { name: name.value.trim() || '?', email: email.value.trim() || '?' }); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => name.focus() })) { toast('Added.'); again(); }
});
const file = run(async again => {
  if (!await dialog({ title: 'Add contacts from a file', body: [h('ol.steps-list', h('li', 'Open contacts.google.com in the Browser, signed in to the account whose contacts you want.'), h('li', 'Press Export, choose Google CSV, and save the file.'), h('li', 'Choose that file here.')), h('p.muted.small', 'Golem takes only names and email addresses. A vCard file works too. The school directory cannot be exported this way.')], actions: [{ label: 'Cancel', value: false }, { label: 'Choose the file', primary: true, value: true }] })) return; const r = await call('people:file'); if (r) { toast(`${plural(r.found, 'address', 'addresses')} found, ${r.fresh} new.`); again(); }
});
const allow = (a, cap, again) => run(async () => { const g = await call('google:state'), old = g.accounts.find(x => x.id === a.id); try { if (await connectGoogle(g.caps, old.role, old, [cap])) await call('people:sync', { id: a.id }); } finally { again(); } });
function source(a, again) {
  const back = a.jobs.find(j => j.what === 'back'), busy = a.jobs.length > 0, line = (ic, title, about, ...kids) => h('div.item', icon(ic, 17), h('div.grow', h('b', title), h('div.muted.small', about)), ...kids), off = a.off ? h('button.btn.sm', { onclick: () => nav.go('settings/accounts') }, 'Switch it on at Google') : null;
  return h('section.card.people-from', h('div.row', h('h3.grow', a.email), a.place && badge('School or work')),
    a.mail && line('mail', 'Your email', back ? `Looking through older email: ${back.done} of ${back.of || '…'}` : `${plural(a.inMail, 'address', 'addresses')} from people you wrote with${a.back ? '' : ', so far only from newer email'}`, a.google && (back ? h('button.btn.sm', { onclick: run(async () => { await call('people:stop', { id: a.id }); }) }, 'Stop') : h('button.btn.sm', { disabled: busy, title: 'Reads only who an email is from and to, never its text', onclick: run(async () => { await call('people:back', { id: a.id }); again(); }) }, a.back ? 'Look again' : 'Look through older email'))),
    a.google && line('user', 'Google Contacts', a.contacts ? `${plural(a.inBook, 'contact')}${a.at ? ', read ' + ago(a.at) : ''}` : 'Not allowed yet. Golem would only read them.', a.contacts ? off || h('button.btn.sm', { disabled: busy, onclick: run(async () => { await call('people:sync', { id: a.id }); toast('Up to date.'); again(); }) }, 'Read again') : h('button.btn.sm', { onclick: allow(a, 'people.contacts', again) }, 'Allow')),
    a.google && a.place && line('school', 'School or work directory', !a.directory ? 'Everybody your school lists for you, also people you never wrote to. Your school decides whether apps may see it.' : a.school === 'closed' ? 'Your school keeps its directory closed to apps like Golem. Golem respects that and uses the other lists here.' : a.school === 'ok' ? `${plural(a.inSchool, 'person', 'people')}${a.at ? ', read ' + ago(a.at) : ''}` : 'Not read yet', !a.directory ? h('button.btn.sm', { onclick: allow(a, 'people.school', again) }, 'Try it') : a.school === 'closed' ? badge('Closed by your school') : off || h('button.btn.sm', { disabled: busy, onclick: run(async () => { await call('people:sync', { id: a.id }); again(); }) }, 'Read again')));
}
function settings(root, sc) {
  const from = h('div.cards.wide'), sum = h('p.muted'), school = h('div'), again = run(async () => {
    const s = await call('people:state'); sum.textContent = s.total ? `Golem knows ${plural(s.total, 'address', 'addresses')}${s.named < s.total ? `, ${s.named} with a name` : ''}. They stay locked on this PC, no AI sees them, and they are not in your backups.` : 'Golem knows nobody yet. Connect your email, or add people below.'; fill(from, s.accounts.length ? s.accounts.map(a => source(a, again)) : h('p.muted', 'From your email, once an account is connected.'));
    fill(school, !s.accounts.some(a => a.google && a.place) && h('div.callout', h('b', 'Your school account is not connected to Email yet. '), 'Classmates come mostly from there. ', h('button.link', { onclick: () => nav.go('settings/accounts') }, 'Connect it'), '. A school can block apps for students. Google then says so on its own page, with a button to ask the school. Until it says yes, a file from Google Contacts and people you add still work.'));
  });
  const l = list(ask, p => { input.value = ''; void menuFor(p); }), input = h('input.input', { 'aria-label': 'Try a name', placeholder: 'Try a name, spelled any way', autocomplete: 'off', spellcheck: false, data: { hush: '' } }); input.addEventListener('input', () => { void l.look(input.value, ''); }); input.addEventListener('keydown', l.key);
  const menuFor = async p => { const v = await dialog({ title: p.name || p.email, body: h('div', { data: { private: '' } }, h('p', p.email), h('p.muted.small', p.from.join(', ') + (p.of.length ? ', known in ' + p.of.join(' and ') : ''))), actions: [{ label: 'Do not suggest them', value: 'hide' }, { label: 'Fix the name', value: 'name' }, { label: 'Close', value: null }] }); if (v === 'hide') { await call('people:hide', { email: p.email }); toast('Golem will not suggest them again.'); again(); } if (v === 'name') { const n = h('input.input', { value: p.name, 'aria-label': 'Name', data: { hush: '' } }); if (await dialog({ title: 'Fix the name', body: n, actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: true }], onopen: () => n.focus() }) && n.value.trim()) { await call('people:save', { email: p.email, name: n.value.trim() }); toast('Saved.'); again(); } } };
  root.append(h('section.group', h('h2', 'People Golem suggests'), sum, h('div.suggested.flow-list', input, l.el), h('p.muted.small', 'This is the same list as under To in an email. A name can be spelled wrong or the way it sounds. You always pick the person yourself.')), school,
    h('section.group', h('h2', 'Where the names come from'), from), h('section.group', h('h2', 'Add people yourself'), h('div.row', h('button.btn', { onclick: () => add(again) }, icon('plus', 15), 'Add somebody'), h('button.btn', { onclick: () => file(again) }, icon('file', 15), 'From a file')), h('p.muted.small', 'To forget a list again, disconnect that account in Accounts and email, or: ', h('button.link', { onclick: run(async () => { if (await confirmBox('Forget all people?', 'Golem removes every name on this page from this PC. Your email and Google Contacts stay as they are, and names from email come back when Golem reads it again.', 'Forget them', true)) { for (const a of (await call('people:state')).accounts) await call('people:forget', { id: a.id }); await call('people:forget', { id: 'mine' }); toast('Forgotten.'); again(); } }) }, 'forget everybody'))));
  void again(); let soon = 0; sc.on('people', () => { clearTimeout(soon); soon = setTimeout(again, 250); }); sc.on('connections', () => again()); sc.add(() => clearTimeout(soon)); void state; void iconBtn;
}
export function installPeople() { addSection('people', 'People and addresses', 'team', settings); }
