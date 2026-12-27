// Messages from the owner's iPhone.
// Conversations on the left, the open one on the right.
// Other people wrote these words, so they are only ever shown as text. Nothing here is offered to an AI, and only a press of the owner sends.
import { h, fill, icon, iconBtn, call, run, toast, dialog, confirmBox, promptBox, menu, toggle, select, row, safeLink, clock, ymd, dayName, still } from './lib.js';
import { state, nav, scope, on, emit } from './state.js';
import { frozen } from './freeze.js';
state.messages = { unread: 0, status: 'off' };
const drafts = new Map(), DAY = 864e5; let words = '', view = null; // a half-written answer waits here while Golem runs, and nowhere else
const open = key => nav.go('messages/' + encodeURIComponent(key)), tone = t => 't' + [...String(t)].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % 8;
const initials = t => { const w = String(t).replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(x => /^\p{L}/u.test(x)); return (w.length > 1 ? w[0][0] + w.at(-1)[0] : w[0]?.[0] || '').toUpperCase(); };
const face = (title, group, small) => h('span.im-face', { class: [tone(title), small && 'small'].filter(Boolean).join(' '), 'aria-hidden': 'true' }, group ? icon('team', small ? 13 : 19) : initials(title) || icon('user', small ? 13 : 19));
const short = t => { const d = new Date(t), n = Date.now() - d; return ymd(d) === ymd() ? clock(d) : n < 6 * DAY ? d.toLocaleDateString('en-US', { weekday: 'short' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(n > 300 * DAY ? { year: 'numeric' } : {}) }); };
const linked = text => { const out = [], rx = /https:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g; let at = 0, m; while ((m = rx.exec(text))) { out.push(text.slice(at, m.index), safeLink(m[0], m[0])); at = m.index + m[0].length; } out.push(text.slice(at)); return out; };
const phoneName = v => v.settings.phone || 'your iPhone';

// ---- the line to the iPhone ----
const bluetooth = run(() => call('windows:open', { id: 'bluetooth' })), again = run(async () => { await call('messages:retry'); toast('Trying again.'); });
const closeLink = run(async () => { if (!await confirmBox('Close Phone Link?', 'Only one app at a time gets your iPhone\'s messages, and right now that is Phone Link. Golem closes it on this PC. You can open it again whenever you like.', 'Close Phone Link')) return; await call('messages:close-phone-link'); toast('Phone Link is closed. Golem connects now.'); });
const switchOn = run(() => call('messages:switch', { on: true }));
// What it says, how it looks, and the one press that helps.
const LINE = {
  windows: () => ['Works on Windows only', 'bad'], off: () => ['Switched off', 'dim', 'Switch on', switchOn], connecting: v => [`Connecting to ${phoneName(v)}…`, 'wait'], on: v => v.notes ? ['Connected', 'ok'] : ['Connected, group names missing', 'ok', 'Why', () => groupHelp()],
  asks: () => ['Your iPhone needs one switch', 'warn', 'Show me', () => switchHelp()], busy: () => ['Phone Link has your iPhone', 'warn', 'Close it', closeLink], away: v => [`${phoneName(v)} is out of reach`, 'dim', 'Try now', again], btoff: () => ['Bluetooth is off', 'warn', 'Open settings', bluetooth], nobt: () => ['This PC has no Bluetooth', 'bad'], paused: () => ['Golem is paused', 'dim']
};
const steps = (...rows) => h('ol.steps-list', rows.map(r => h('li', r)));
const switchHelp = () => dialog({ title: 'One switch on your iPhone', body: [steps(['On your iPhone, open ', h('b', 'Settings'), ', then ', h('b', 'Bluetooth'), '.'], ['Press the ', h('b', 'i'), ' beside this PC\'s name.'], ['Turn on ', h('b', 'Show Message Notifications'), '.']), h('p.muted.small', 'The switch can take a minute to appear after pairing. Golem keeps trying and connects by itself.')] });
const groupHelp = () => dialog({ title: 'Names of group chats', body: [h('p', 'Your iPhone tells which group a text belongs to only through its notifications. Until Golem gets those, a text from a group looks like one from that person alone.'), steps(['On your iPhone, open ', h('b', 'Settings'), ', then ', h('b', 'Bluetooth'), ', and press the ', h('b', 'i'), ' beside this PC\'s name.'], ['Turn on ', h('b', 'Share System Notifications'), '.']), h('p.muted.small', 'Golem asks your iPhone only for the notifications of Messages. Of any other app it learns the name and nothing else.')] });
const bothHelp = () => dialog({ title: 'The switches on your iPhone', body: [steps(['On your iPhone, open ', h('b', 'Settings'), ', then ', h('b', 'Bluetooth'), '.'], ['Press the ', h('b', 'i'), ' beside this PC\'s name.'], ['Turn on ', h('b', 'Show Message Notifications'), '. Without it nothing comes.'], ['Turn on ', h('b', 'Share System Notifications'), '. It brings the names of group chats.'])] });
const copyLog = run(async () => { await navigator.clipboard.writeText(await call('messages:log')); toast('Copied. It has no names, numbers or messages in it.'); });
async function settings() {
  const draw = close => { const v = view, s = v.settings, set = p => run(async () => { view = await call('messages:set', p); })(); return [
    row(s.phone || 'No iPhone yet', LINE[v.status](v)[0], s.phone && toggle(s.on, x => run(async () => { view = await call('messages:switch', { on: x }); })(), 'Get messages from your iPhone')),
    row('Tell me about new messages', 'In a corner of the screen, while Golem is not in front. A locked Golem never says who wrote.', select(s.alerts, [['name', 'Who wrote'], ['text', 'Who and what'], ['off', 'Never']], x => set({ alerts: x }), 'Tell me about new messages')),
    row('Mark as read on my iPhone too', 'When you open a conversation here.', toggle(s.markRead, x => set({ markRead: x }), 'Mark as read on my iPhone too')),
    h('p.muted.small.im-fine', 'Messages stay on this PC, sealed like everything Golem keeps. High John and the other agents never see them, and backups leave them out. Photos, and what you send from the iPhone itself, do not come over Bluetooth.'),
    h('div.row', h('button.btn.sm', { onclick: copyLog }, icon('copy', 15), 'Copy log'), h('button.btn.sm', { onclick: () => { close(null); bothHelp(); } }, 'iPhone switches'), h('button.btn.sm', { onclick: () => { close(null); pair('start'); } }, 'Pair again'), h('span.grow'), h('button.btn.sm.danger', { onclick: run(async () => { if (!await confirmBox('Forget everything?', 'Golem deletes every message it keeps here and stops asking your iPhone for more. On the iPhone nothing changes.', 'Forget everything', true)) return; view = await call('messages:forget'); drafts.clear(); words = ''; close(null); nav.go('messages'); toast('Forgotten.'); }) }, 'Forget everything'))]; };
  await dialog({ title: 'Messages', wide: true, body: draw });
}

// ---- pairing ----
const pair = what => run(async () => { view = await call('messages:pair', { do: what }); emit('messages', state.messages); })(), pc = m => h('b', m || 'this PC'), I = () => h('b', '(i)');
// What the owner does now, for each step of the guide: the words, the points, and the buttons.
const GUIDE = {
  look: () => ['Looking for your iPhone…', 'This takes a few seconds.'], btoff: () => ['Switch Bluetooth on', 'It is off on this PC. Golem goes on as soon as it is on.', [['Open Bluetooth settings', bluetooth]]],
  phonelink: () => ['Close Phone Link', 'Microsoft\'s Phone Link is open, and an iPhone gives its messages to only one app at a time. You can open it again whenever you like.', [['Close Phone Link', () => pair('next')]]],
  forget: m => ['On your iPhone: forget this PC', 'It was paired only halfway, so the two start afresh. Golem has already removed the iPhone from this PC.', [['Done', () => pair('next')]], [['Open ', h('b', 'Settings'), ', then ', h('b', 'Bluetooth'), '.'], ['Press the ', I(), ' beside ', pc(m), '.'], ['Press ', h('b', 'Forget This Device'), '. If ', pc(m), ' is not in the list, that is fine.']]],
  tap: m => ['On your iPhone: tap ' + (m || 'this PC'), 'Golem notices by itself.', [], [['Stay in ', h('b', 'Settings, Bluetooth'), '. This PC shows up under Other Devices, sometimes after half a minute.'], ['Tap ', pc(m), ', then ', h('b', 'Pair'), '.'], ['If Windows asks in the corner of this screen, press it and say yes. If the iPhone asks about notifications, press ', h('b', 'Allow'), '.']]],
  'tap-more': m => ['On your iPhone: tap ' + (m || 'this PC'), 'Not in the list yet?', [['Open Bluetooth settings', bluetooth]], [['Turn Bluetooth on the iPhone off and on again.'], ['Still nothing: open the Bluetooth settings of Windows here. While they are open, the iPhone can see this PC.'], ['Then tap ', pc(m), ' on the iPhone, not here.']]],
  half: () => ['Nearly paired…', 'Leave the iPhone unlocked. If it asks something, press Pair or Allow.'], pin: m => ['Is this the number on your iPhone?', 'Press Pair on the iPhone, and Yes here, only if both show the same number.', [['Yes, the same', () => pair('next')], ['No', () => pair('no'), 1]], null, m],
  switches: m => ['On your iPhone: turn on two switches', 'Golem notices when they are on.', [['Start over', () => pair('afresh'), 1]], [['In ', h('b', 'Settings, Bluetooth'), ', press the ', I(), ' beside ', pc(m), '.'], ['Turn on ', h('b', 'Show Message Notifications'), '. It can also be called Show Notifications.'], ['Turn on ', h('b', 'Share System Notifications'), '. It brings the names of group chats.'], ['Not there? Go back, wait a minute and press the ', I(), ' again.']]],
  'switches-more': m => ['Still waiting for the switches', 'They can take a few minutes.', [['Start over', () => pair('afresh'), 1]], [['Go back and press the ', I(), ' beside ', pc(m), ' again.'], ['If ', pc(m), ' stands there twice, look in both.'], ['Turn Bluetooth on the iPhone off and on, and look once more.']]]
};
function guide(box) {
  const g = view.guide, [head, text, buttons = [], points, big] = (GUIDE[g.step] || GUIDE.look)(g.more), now = g.step + '|' + g.more; if (box.querySelector('.im-guide')?.dataset.now === now) return;
  fill(box, h('div.im-welcome.im-guide', { data: { now }, 'aria-live': 'polite' }, h('h1', head), h('p.im-lead', text), big && h('p.im-pin', big), points && h('ol.im-steps.tight', points.map(p => h('li', h('p', p)))), h('div.row.im-acts', buttons.map(([label, act, quiet]) => h('button.btn', { class: quiet ? '' : 'primary', onclick: act }, label)), h('button.btn', { onclick: () => pair('stop') }, 'Cancel'), h('button.btn', { onclick: copyLog }, 'Copy log'))));
}
function welcome(box) {
  fill(box, h('div.im-welcome', h('h1', 'Your iPhone\'s messages, here'), h('p.im-lead', 'Golem reads them over Bluetooth, the way a car does. No Apple password, and nothing passes through the internet.'),
    h('p', 'Keep your iPhone beside this PC, unlocked. Golem tells you each tap, one at a time, and notices when you have done it. An iPhone that is only half paired is removed from this PC and paired afresh.'),
    view.status === 'nobt' && h('p.badtext', 'This PC has no Bluetooth. A small Bluetooth adapter for a USB port adds it.'), !view.available && h('p.badtext', 'This works on Windows only.'), h('div.row.im-acts', h('button.btn.primary', { disabled: !view.available, onclick: () => pair('start') }, 'Connect my iPhone')),
    h('p.muted.small.im-fine', 'You get recent messages and every new one, and you can answer one person at a time. Photos, older history and what you send from the iPhone itself stay on the iPhone. This part is new and has only met a pretend iPhone so far. If it gets stuck on yours, press Copy log and paste it to Claude.')));
}

// ---- the page ----
function messagesView(main, part) {
  const s = scope(), key = part && part !== 'new' ? decodeURIComponent(part) : '', fresh = part === 'new'; document.getElementById('app').classList.add('at-messages'); s.add(() => document.getElementById('app').classList.remove('at-messages'));
  let alive = true, thread = null, last = '', lastList = '', hits = null, turn = 0; s.add(() => { alive = false; });
  const line = h('div.im-line', { role: 'status' }), rows = h('div.im-rows'), talk = h('section.im-talk', { 'aria-label': 'Conversation' }), search = h('input.input', { type: 'search', placeholder: 'Search messages', 'aria-label': 'Search messages', value: words, oninput: () => { words = search.value; find(); } });
  const list = h('aside.im-list', { 'aria-label': 'Conversations' }, h('div.im-top', h('h1', 'Messages'), iconBtn('settings', 'Settings for messages', settings), iconBtn('edit', 'New message', () => nav.go('messages/new'))), search, line, rows), box = h('div.im', { class: key || fresh ? 'in' : '' }, list, talk);

  // ---- left ----
  const find = run(async () => { const w = words.trim(), n = ++turn; if (w.length < 2) { hits = null; drawList(); return; } const r = await call('messages:find', { words: w }); if (n !== turn || !alive) return; hits = r; drawList(); });
  const entry = (t, o = {}) => h('button.im-row', { 'data-go': '', class: [t.key === key && 'on', t.unread && 'new'].filter(Boolean).join(' '), 'aria-current': t.key === key ? 'page' : null, onclick: () => { state.messageAt = o.id || ''; if (t.key === key && o.id) point(o.id); else open(t.key); } }, face(t.title, t.group), h('span.im-what', h('span.im-first', h('b', t.title), h('time', short(t.at))), h('span.im-last', h('span', o.text ?? said(t.last)), t.unread > 0 && h('i.im-n', t.unread > 99 ? '99+' : String(t.unread)))));
  const said = l => (l.mine ? { failed: 'Not sent: ', sending: 'Sending: ' }[l.state] || 'You: ' : l.who ? l.who.split(' ')[0] + ': ' : '') + (l.photo ? 'Photo or attachment' : l.text);
  function drawList() {
    const [text, look, label, act] = LINE[view.status](view); line.className = 'im-line ' + look; fill(line, h('i'), h('span', text), label && h('button.link', { onclick: act }, label));
    const w = words.trim().toLowerCase(), named = w ? view.threads.filter(t => t.title.toLowerCase().includes(w)) : view.threads, sum = JSON.stringify([named, hits, w]); if (sum === lastList) return; lastList = sum; const keep = rows.scrollTop;
    fill(rows, named.map(t => entry(t)), w && hits?.length > 0 && [h('div.side-head', 'In messages'), hits.map(x => entry({ key: x.key, title: x.title, group: x.key.startsWith('g:'), at: x.at, unread: 0 }, { id: x.id, text: (x.mine ? 'You: ' : '') + x.text }))], !named.length && !(w && hits?.length) && h('p.im-none', w ? 'Nothing fits.' : view.status === 'on' && view.imported ? 'New messages show up here.' : view.status === 'on' ? 'Connected. Your iPhone has not given any messages yet; the first ones can take a minute.' : view.settings.on ? 'Your messages come as soon as your iPhone is connected.' : 'Switched off.')); rows.scrollTop = keep;
  }

  // ---- right ----
  const log = h('div.im-log', { tabIndex: 0, role: 'log', 'aria-label': 'Messages' }), text = h('textarea', { rows: 1, maxLength: 4000, 'aria-label': 'Message', oninput: () => { drafts.set(part, text.value); size(); }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } } }), go = iconBtn('send', 'Send', () => send(), 'im-send'), to = h('p.im-to.muted.small'), pen = h('div.im-pen', to, h('div.composer.im-box', text, go));
  const size = () => { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 180) + 'px'; go.disabled = !text.value.trim() || view.status !== 'on'; }; let sending = false;
  async function send(more = {}) {
    const words2 = more.text ?? text.value; if (sending || !words2.trim()) return; if (view.status !== 'on') { toast(LINE[view.status](view)[0] + '. Nothing was sent.', { bad: true }); return; } const who = fresh ? { to: person.value.trim() } : { key }; if (fresh && !who.to) { person.focus(); return; }
    sending = true; if (!more.text) { text.value = ''; drafts.delete(part); size(); }
    try { const r = await call('messages:send', { ...who, text: words2, ...(more.again ? { again: more.again } : {}) }); if (r.state === 'unsure') toast('Your iPhone did not say whether that went out. Look on the iPhone before you send it again.', { bad: true }); if (fresh && alive) open(r.key); }
    catch (e) { toast(e.message, { bad: true }); if (!more.text && alive && !text.value) { text.value = words2; drafts.set(part, words2); size(); } } finally { sending = false; }
  }
  const STATE = { sending: 'Sending…', sent: 'Sent', unsure: 'Not sure this went out. Look on your iPhone.' };
  const bubble = (m, first, end, group, lastMine) => h('div.im-msg', { id: 'im-' + m.id, class: [m.mine && 'mine', first && 'first', end && 'end', m.state].filter(Boolean).join(' ') }, group && !m.mine && (end ? face(m.who, false, true) : h('span.im-face.small.gap')),
    h('div.im-body', group && !m.mine && first && h('span.im-by', m.who), h('div.im-text', { title: new Date(m.at).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }) }, m.photo && h('span.im-photo', icon('image', 16), m.text ? 'With a photo or attachment, on your iPhone' : 'A photo or attachment, on your iPhone'), m.text && h('span', linked(m.text))),
      m.state === 'failed' ? h('span.im-state.bad', m.error || 'Not sent.', ' ', h('button.link', { onclick: () => send({ text: m.text, again: m.id }) }, 'Send again'), ' ', h('button.link', { onclick: run(() => call('messages:drop', { id: m.id })) }, 'Remove')) : m.mine && (m.state !== 'sent' || m === lastMine) && h('span.im-state', { class: m.state === 'unsure' ? 'warn' : '' }, STATE[m.state])));
  function drawTalk() {
    const t = thread, bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60; if (!t) return; const can = !!t.to, sum = JSON.stringify([t, view.status, new Date().getDate()]); if (sum === last) return; const begin = !last; last = sum;
    const out = [], ms = t.messages, lastMine = ms.filter(m => m.mine).at(-1) === ms.at(-1) ? ms.at(-1) : null, near = (a, b) => a && b && a.mine === b.mine && a.who === b.who && Math.abs(Date.parse(b.at) - Date.parse(a.at)) < 3e5, gap = (a, b) => !a || Date.parse(b.at) - Date.parse(a.at) > 36e5;
    if (t.earlier) out.push(h('p.im-when', 'Older ones: search for a word in them.')); ms.forEach((m, i) => { const cutBefore = gap(ms[i - 1], m), cutAfter = !ms[i + 1] || gap(m, ms[i + 1]); if (cutBefore) out.push(h('p.im-when', h('b', dayName(ymd(new Date(m.at)))), ' ' + clock(m.at))); out.push(bubble(m, cutBefore || !near(ms[i - 1], m), cutAfter || !near(m, ms[i + 1]), t.group, lastMine)); });
    fill(log, h('div.im-in', out.length ? out : h('p.im-none', 'No messages with this person yet.')));
    const more = e => menu(e.currentTarget, [{ label: t.given ? 'Change the name' : 'Give a name', icon: 'edit', run: run(async () => { const v = await promptBox(t.group ? 'Name of this group' : 'Name of this person', { value: t.given || (t.title === t.address ? '' : t.title), note: 'Only in Golem. An empty name brings back the one from your iPhone.' }); if (v !== null) await call('messages:name', { key: t.key, name: v }); }) }, t.address && { label: 'Copy ' + (t.to.includes('@') ? 'the address' : 'the number'), icon: 'copy', run: () => { navigator.clipboard.writeText(t.to); toast('Copied.'); } }]);
    fill(talk, h('header.im-head', back(), face(t.title, t.group), h('div.grow', h('h2', t.title), t.address && t.address !== t.title && h('div.muted.small', t.address)), !t.key.startsWith('n:') && iconBtn('more', 'More', more)), log, can ? pen : h('p.im-only.muted', icon(t.group ? 'team' : 'phone', 16), t.group ? 'Golem can read a group chat, but not write into it. Answer this one on your iPhone.' : 'Your iPhone gave only the name, not the number. Answer this one there.'));
    if (can) { fill(to, t.sure ? null : `If this came from a group chat, your answer still goes only to ${t.title}.`); to.hidden = t.sure; text.placeholder = view.status === 'on' ? `Message to ${t.title}` : 'You can send as soon as your iPhone is connected'; size(); }
    if (state.messageAt) { const id = state.messageAt; state.messageAt = ''; point(id); } else if (begin || bottom) log.scrollTop = log.scrollHeight; if (begin && can && !frozen() && document.hasFocus()) text.focus({ preventScroll: true });
  }
  const point = id => { const el = document.getElementById('im-' + id); if (!el) { toast('That one is older than what is shown here.'); return; } el.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' }); el.classList.add('found'); setTimeout(() => el.classList.remove('found'), 2200); };
  const back = () => iconBtn('back', 'All conversations', () => nav.go('messages'), 'im-back');
  const person = h('input.input', { placeholder: 'Phone number or email', 'aria-label': 'To', autocomplete: 'off', oninput: () => people() }), known = h('div.im-known');
  const people = () => { const w = person.value.trim().toLowerCase(), fits = view.threads.filter(t => t.key.startsWith('a:') && (!w || (t.title + ' ' + t.key).toLowerCase().includes(w) || (/\d{3}/.test(w) && t.key.includes(w.replace(/\D/g, ''))))).slice(0, 8); fill(known, fits.map(t => h('button.im-row', { onclick: () => { if (text.value.trim()) drafts.set(encodeURIComponent(t.key), text.value); drafts.delete('new'); open(t.key); } }, face(t.title), h('span.im-what', h('b', t.title))))); };
  function drawNew() { if (!talk.contains(person)) { fill(talk, h('header.im-head', back(), h('label.im-toline', h('span', 'To'), person)), h('div.im-log', known), pen); to.hidden = true; setTimeout(() => person.focus(), 0); } people(); text.placeholder = view.status === 'on' ? 'Message' : 'You can send as soon as your iPhone is connected'; size(); }

  const seen = () => { if (alive && thread && key && document.hasFocus() && !frozen() && view.threads.some(t => t.key === key && t.unread)) call('messages:read', { key }).catch(() => {}); };
  let busy = false, more = false;
  async function draw() {
    if (busy) { more = true; return; } busy = true; try { do { more = false; const v = await call('messages:get'), t = key ? await call('messages:thread', { key }) : null; if (!alive) return; view = v; thread = t; count(v);
      if (v.guide) { guide(main); return; } if (!v.settings.phone && !v.total) { const w = main.querySelector('.im-welcome:not(.im-guide)'), sum = v.status + v.available; if (w?.dataset.now !== sum) { welcome(main); main.firstChild.dataset.now = sum; } return; } if (!box.isConnected) fill(main, box); drawList(); if (fresh) drawNew(); else if (key && !t) { nav.go('messages'); return; } else if (key) drawTalk(); else if (!talk.firstChild) fill(talk, h('div.im-pick', icon('messages', 34), h('p', 'Pick a conversation.'))); seen(); } while (more); } catch (e) { if (alive && e.code !== 'locked') toast(e.message, { bad: true }); } finally { busy = false; }
  }
  text.value = drafts.get(part) || ''; const focus = () => seen(); addEventListener('focus', focus); s.add(() => removeEventListener('focus', focus)); s.on('messages', draw); s.every(60000, () => { if (view && box.isConnected) { lastList = ''; drawList(); } }); draw(); if (words) find(); return s.end;
}
function count(v) { const next = { unread: v.unread, status: v.status }; if (next.unread === state.messages.unread && next.status === state.messages.status) return; state.messages = next; emit('messages-count'); }
export function installMessages(addView) { addView('messages', messagesView); on('messages', v => { state.messages = v; emit('messages-count'); }); call('messages:get').then(count).catch(() => {}); }
