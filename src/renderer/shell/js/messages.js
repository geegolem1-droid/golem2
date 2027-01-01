// Messages from the owner's iPhone, styled in a Snapchat-like chat feed using Golem's own color palette.
// Conversations on the left, the open vertical stream on the right, per-chat message retention timers, and contact name sync.
// Other people wrote these words, so they are only ever shown as text. Nothing here is offered to an AI, and only a press of the owner sends.
import { h, fill, icon, iconBtn, call, run, toast, dialog, confirmBox, promptBox, menu, toggle, select, row, safeLink, clock, ymd, dayName, ago, plural, still } from './lib.js';
import { state, nav, scope, on, emit } from './state.js';
import { frozen } from './freeze.js';
state.messages = { unread: 0, status: 'off' };
const drafts = new Map(), DAY = 864e5; let words = '', view = null, activeThreadKey = ''; // a half-written answer waits here while Golem runs, and nowhere else

const KEEP_OPTIONS = [
  ['view', 'After viewing', 'After viewing', 'Messages disappear once viewed and you leave this chat'],
  ['1h', '1 hour', '1h', 'Messages disappear 1 hour after they arrive'],
  ['24h', '24 hours', '24h', 'Messages disappear after 24 hours'],
  ['7d', '7 days', '7d', 'Messages disappear after 7 days'],
  ['30d', '30 days', '30d', 'Messages disappear after 30 days'],
  ['forever', 'Forever', 'Forever', 'Messages stay on this PC until you remove them']
];
const keepMeta = k => KEEP_OPTIONS.find(x => x[0] === k) || KEEP_OPTIONS[5];

const leaveActive = nextKey => {
  if (activeThreadKey && activeThreadKey !== nextKey && !frozen()) call('messages:leave', { key: activeThreadKey }).catch(() => {});
  activeThreadKey = nextKey || '';
};
const open = key => { leaveActive(key); nav.go('messages/' + encodeURIComponent(key)); };
const tone = t => 't' + [...String(t)].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % 8;
const initials = t => { const w = String(t).replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(x => /^\p{L}/u.test(x)); return (w.length > 1 ? w[0][0] + w.at(-1)[0] : w[0]?.[0] || '').toUpperCase(); };
const face = (title, group, small, ring = false) => h('span.im-face', { class: [tone(title), small && 'small', ring && 'ring'].filter(Boolean).join(' '), 'aria-hidden': 'true' }, group ? icon('team', small ? 13 : 19) : initials(title) || icon('user', small ? 13 : 19));
const snapTime = t => {
  const d = new Date(t), diff = Math.max(0, Date.now() - d.getTime());
  if (diff < 45000) return 'now';
  if (diff < 36e5) return Math.floor(diff / 60000) + 'm';
  if (diff < DAY) return Math.floor(diff / 36e5) + 'h';
  if (diff < 7 * DAY) return Math.floor(diff / DAY) + 'd';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(diff > 300 * DAY ? { year: 'numeric' } : {}) });
};
const linked = text => { const out = [], rx = /https:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g; let at = 0, m; while ((m = rx.exec(text))) { out.push(text.slice(at, m.index), safeLink(m[0], m[0])); at = m.index + m[0].length; } out.push(text.slice(at)); return out; };
const phoneName = v => v.settings.phone || 'your iPhone';

// ---- Snapchat status glyph & label for each thread row ----
function snapStatus(t) {
  const l = t.last || {};
  if (t.unread > 0) return l.photo ? ['snap full', 'New Snap'] : ['chat full', 'New Chat'];
  if (l.expired) return [l.mine ? 'sent open' : 'chat open', l.mine ? 'Delivered' : 'Opened'];
  if (l.mine) {
    if (l.state === 'failed') return ['bad full', 'Not sent'];
    if (l.state === 'sending') return ['sent open', 'Sending'];
    if (l.state === 'unsure') return ['warn open', 'Check iPhone'];
    return ['sent full', 'Delivered'];
  }
  return l.photo ? ['snap open', 'Opened'] : ['chat open', 'Received'];
}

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
const bothHelp = () => dialog({ title: 'The switches on your iPhone', body: [steps(['On your iPhone, open ', h('b', 'Settings'), ', then ', h('b', 'Bluetooth'), '.'], ['Press the ', h('b', 'i'), ' beside this PC\'s name.'], ['Turn on ', h('b', 'Show Message Notifications'), '. Without it nothing comes.'], ['Turn on ', h('b', 'Share System Notifications'), '. It brings the names of group chats.'], ['Turn on ', h('b', 'Sync Contacts'), '. It lets Golem match phone numbers and emails to your contact names.'])] });
const copyLog = run(async () => { await navigator.clipboard.writeText(await call('messages:log')); toast('Copied. It has no names, numbers or messages in it.'); });

// ---- contact name syncing ----
async function syncContactsDialog(onDone = () => {}) {
  const statusEl = h('p.muted'), noteEl = h('p.small.muted'), busy = { on: false };
  const refresh = () => {
    const n = view?.contactsCount || 0, at = view?.contactsAt;
    statusEl.textContent = n ? `${plural(n, 'contact name')} synced${at ? ' · updated ' + ago(at) : ''}.` : 'No contact names synced yet.';
  };
  const doSync = source => run(async () => {
    if (busy.on) return; busy.on = true; noteEl.textContent = source === 'iphone' ? 'Reading contacts from your iPhone over Bluetooth…' : 'Syncing contacts…';
    try {
      const r = await call('messages:contacts-sync', { source });
      view = await call('messages:get'); refresh(); onDone();
      if (source === 'clear') { noteEl.textContent = ''; toast('Cleared synced contact names.'); return; }
      if (r.found) { noteEl.textContent = ''; toast(`Synced ${plural(r.found, 'contact')}${r.fresh ? ` (${r.fresh} new)` : ''}.`); }
      else if (r.phoneError) noteEl.textContent = 'Could not read from iPhone yet: turn on "Sync Contacts" in iPhone Settings → Bluetooth → (i) beside this PC, or import a .vcf / .csv file below.';
      else noteEl.textContent = 'No contacts found in Windows Contacts yet. Connect your iPhone with Sync Contacts turned on, or import a .vcf / .csv file.';
    } finally { busy.on = false; }
  });
  const doFile = run(async () => {
    if (busy.on) return; busy.on = true;
    try {
      const r = await call('messages:contacts-file'); if (!r) return;
      view = await call('messages:get'); refresh(); onDone(); noteEl.textContent = '';
      toast(`Imported ${plural(r.found, 'contact')}${r.fresh ? ` (${r.fresh} new)` : ''}.`);
    } finally { busy.on = false; }
  });
  refresh();
  await dialog({
    title: 'Sync contact names',
    wide: true,
    body: () => [
      statusEl,
      row('From your iPhone & this PC', 'Reads your iPhone\'s contact book over Bluetooth (with Sync Contacts switched on) plus Windows Contacts.', h('div.row',
        view?.settings?.phone && h('button.btn.sm.primary', { onclick: doSync('iphone') }, icon('phone', 15), 'Sync from iPhone'),
        h('button.btn.sm', { class: view?.settings?.phone ? '' : 'primary', onclick: doSync('all') }, icon('loop', 15), 'Sync now'))),
      row('Import a Contacts file', 'Choose a vCard (.vcf) from iPhone, iCloud, Mac or Windows, or a CSV export from Google Contacts or Outlook.', h('button.btn.sm', { onclick: doFile }, icon('file', 15), 'Choose .vcf or .csv')),
      view?.settings?.phone && row('Keep contact names synced', 'Refresh names automatically whenever your iPhone connects.', toggle(view.settings.syncContacts !== false, x => run(async () => { view = await call('messages:set', { syncContacts: x }); refresh(); onDone(); })(), 'Keep contact names synced')),
      noteEl,
      h('p.muted.small.im-fine', 'Only names, phone numbers and email addresses are kept, sealed on this PC. No AI or backup ever sees them, and custom nicknames you set in a chat always stay on top.'),
      (view?.contactsCount || 0) > 0 && h('div.row', h('button.btn.sm.danger', { onclick: doSync('clear') }, 'Clear synced names'))
    ]
  });
}

// ---- per-chat retention picker ----
function openKeepMenu(anchor, t, onChanged) {
  const def = keepMeta(view?.settings?.keepDefault || 'forever')[1];
  menu(anchor, [
    ...KEEP_OPTIONS.map(([val, label, , about]) => ({
      label: `${label}${val === 'view' ? ' (when closed)' : ''}`,
      icon: val === 'forever' ? 'lock' : val === 'view' ? 'eye' : 'clock',
      on: (t.ownKeep || '') === val || (!t.ownKeep && t.keep === val),
      run: run(async () => {
        await call('messages:keep', { key: t.key, keep: val });
        toast(val === 'forever' ? `Messages with ${t.title} stay saved.` : val === 'view' ? `Messages with ${t.title} will disappear after viewing.` : `Messages with ${t.title} are saved for ${label.toLowerCase()}.`);
        onChanged?.();
      })
    })),
    t.ownKeep && '-',
    t.ownKeep && {
      label: `Use default (${def})`,
      icon: 'undo',
      run: run(async () => { await call('messages:keep', { key: t.key, keep: 'default' }); toast(`Using default (${def.toLowerCase()}).`); onChanged?.(); })
    }
  ]);
}

async function settings(onDone = () => {}) {
  const draw = close => {
    const v = view, s = v.settings, set = p => run(async () => { view = await call('messages:set', p); onDone(); })();
    return [
      row(s.phone || 'No iPhone yet', LINE[v.status](v)[0], s.phone && toggle(s.on, x => run(async () => { view = await call('messages:switch', { on: x }); onDone(); })(), 'Get messages from your iPhone')),
      row('Save messages in chats for', 'Default timer for chats without their own setting. You can also set a timer at the top of each chat.', select(s.keepDefault || 'forever', KEEP_OPTIONS.map(([val, label]) => [val, label]), x => set({ keepDefault: x }), 'Save messages in chats for')),
      row('Contact names', v.contactsCount ? `${plural(v.contactsCount, 'contact')} synced${v.contactsAt ? ', ' + ago(v.contactsAt) : ''}` : 'Sync from your iPhone over Bluetooth or import a .vcf / .csv file.', h('button.btn.sm', { onclick: () => { close(null); syncContactsDialog(onDone); } }, icon('loop', 15), 'Sync contacts')),
      row('Tell me about new messages', 'In a corner of the screen, while Golem is not in front. A locked Golem never says who wrote.', select(s.alerts, [['name', 'Who wrote'], ['text', 'Who and what'], ['off', 'Never']], x => set({ alerts: x }), 'Tell me about new messages')),
      row('Mark as read on my iPhone too', 'When you open a conversation here.', toggle(s.markRead, x => set({ markRead: x }), 'Mark as read on my iPhone too')),
      h('p.muted.small.im-fine', 'Messages stay on this PC, sealed like everything Golem keeps. High John and the other agents never see them, and backups leave them out. Photos, and what you send from the iPhone itself, do not come over Bluetooth.'),
      h('div.row', h('button.btn.sm', { onclick: copyLog }, icon('copy', 15), 'Copy log'), h('button.btn.sm', { onclick: () => { close(null); bothHelp(); } }, 'iPhone switches'), h('button.btn.sm', { onclick: () => { close(null); pair('start'); } }, 'Pair again'), h('span.grow'), h('button.btn.sm.danger', { onclick: run(async () => { if (!await confirmBox('Forget everything?', 'Golem deletes every message it keeps here and stops asking your iPhone for more. On the iPhone nothing changes.', 'Forget everything', true)) return; view = await call('messages:forget'); drafts.clear(); words = ''; activeThreadKey = ''; close(null); nav.go('messages'); toast('Forgotten.'); }) }, 'Forget everything'))
    ];
  };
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
  fill(box, h('div.im-welcome', h('div.im-hero-mark', icon('ghost', 28)), h('h1', 'Your iPhone\'s messages, here'), h('p.im-lead', 'Golem reads them over Bluetooth, the way a car does. No Apple password, and nothing passes through the internet.'),
    h('p', 'Keep your iPhone beside this PC, unlocked. Golem tells you each tap, one at a time, and notices when you have done it. An iPhone that is only half paired is removed from this PC and paired afresh.'),
    view.status === 'nobt' && h('p.badtext', 'This PC has no Bluetooth. A small Bluetooth adapter for a USB port adds it.'), !view.available && h('p.badtext', 'This works on Windows only.'),
    h('div.row.im-acts', h('button.btn.primary', { disabled: !view.available, onclick: () => pair('start') }, 'Connect my iPhone'), h('button.btn', { onclick: () => syncContactsDialog() }, icon('loop', 15), 'Sync contacts')),
    h('p.muted.small.im-fine', 'Your iPhone gives about the last day of messages. From then on Golem keeps every new one for as long as you choose on each chat, and you can answer one person at a time. Photos, older history and what you send from the iPhone itself stay on the iPhone.')));
}

// ---- the page ----
function messagesView(main, part) {
  const s = scope(), key = part && part !== 'new' ? decodeURIComponent(part) : '', fresh = part === 'new';
  leaveActive(key);
  document.getElementById('app').classList.add('at-messages');
  s.add(() => { document.getElementById('app').classList.remove('at-messages'); leaveActive(''); });
  let alive = true, thread = null, last = '', lastList = '', hits = null, turn = 0; s.add(() => { alive = false; });

  const redrawAll = () => { last = ''; lastList = ''; draw(); };
  const line = h('div.im-line', { role: 'status' }), rows = h('div.im-rows'), talk = h('section.im-talk', { 'aria-label': 'Conversation' });
  const search = h('input.input', { type: 'search', placeholder: 'Search friends & chats', 'aria-label': 'Search messages', value: words, oninput: () => { words = search.value; find(); } });
  const searchWrap = h('div.im-search', icon('search', 15), search);
  const topBar = h('div.im-top',
    h('div.im-top-left', iconBtn('settings', 'Settings for messages', () => settings(redrawAll), 'im-circle'), iconBtn('loop', 'Sync contact names', () => syncContactsDialog(redrawAll), 'im-circle')),
    h('div.im-brand', icon('ghost', 19), h('h1', 'Messages')),
    iconBtn('edit', 'New message', () => { leaveActive(''); nav.go('messages/new'); }, 'im-new-btn'));
  const list = h('aside.im-list', { 'aria-label': 'Conversations' }, topBar, searchWrap, line, rows);
  const box = h('div.im', { class: key || fresh ? 'in' : '' }, list, talk);

  // ---- left: Snapchat friend & chat feed ----
  const find = run(async () => { const w = words.trim(), n = ++turn; if (w.length < 2) { hits = null; drawList(); return; } const r = await call('messages:find', { words: w }); if (n !== turn || !alive) return; hits = r; drawList(); });
  const said = l => l.expired ? '' : (l.mine ? { failed: 'Not sent: ', sending: 'Sending: ' }[l.state] || 'You: ' : l.who ? l.who.split(' ')[0] + ': ' : '') + (l.photo ? 'Photo or attachment' : l.text);

  function entry(t, o = {}) {
    const [shape, statusWord] = snapStatus(t), preview = o.text ?? said(t.last || {}), keepTag = t.keep && t.keep !== 'forever' ? keepMeta(t.keep)[2] : '';
    return h('button.im-row', {
      'data-go': '',
      class: [t.key === key && 'on', t.unread && 'new'].filter(Boolean).join(' '),
      'aria-current': t.key === key ? 'page' : null,
      onclick: () => { state.messageAt = o.id || ''; if (t.key === key && o.id) point(o.id); else open(t.key); }
    },
      face(t.title, t.group, false, t.unread > 0),
      h('span.im-what',
        h('span.im-first', h('b', t.title), keepTag && h('span.im-keep-chip', icon(t.keep === 'view' ? 'eye' : 'clock', 11), keepTag)),
        h('span.im-last',
          h('i.im-shape', { class: shape, 'aria-hidden': 'true' }),
          h('em.im-stat', statusWord),
          h('span.im-dot', '·'),
          h('time', snapTime(t.at)),
          preview && [h('span.im-dot', '·'), h('span.im-snip', preview)]
        )),
      h('span.im-end', t.unread > 0 ? h('i.im-n', t.unread > 99 ? '99+' : String(t.unread)) : h('span.im-chat-ic', { 'aria-hidden': 'true' }, icon('messages', 16))));
  }

  function drawList() {
    const [statusText, look, label, act] = LINE[view.status](view); line.className = 'im-line ' + look;
    fill(line, h('i'), h('span', statusText), label ? h('button.link', { onclick: act }, label) : h('button.link.im-sync-link', { onclick: () => syncContactsDialog(redrawAll) }, view.contactsCount ? `${view.contactsCount} contacts` : 'Sync contacts'));
    const w = words.trim().toLowerCase(), named = w ? view.threads.filter(t => (t.title + ' ' + t.key).toLowerCase().includes(w)) : view.threads;
    const matchedContacts = w ? (view.contacts || []).filter(c => (c.name + ' ' + c.pretty + ' ' + c.address).toLowerCase().includes(w) && !named.some(t => t.key === 'a:' + c.address)).slice(0, 8) : [];
    const sum = JSON.stringify([named, hits, matchedContacts, w, view.contactsCount]); if (sum === lastList) return; lastList = sum; const keep = rows.scrollTop;
    fill(rows,
      named.map(t => entry(t)),
      matchedContacts.length > 0 && [h('div.side-head', 'Synced contacts'), matchedContacts.map(c => h('button.im-row', { 'data-go': '', onclick: () => open('a:' + c.address) }, face(c.name), h('span.im-what', h('span.im-first', h('b', c.name)), h('span.im-last', h('span.im-snip', c.pretty || c.address))), h('span.im-end', h('span.im-chat-ic', icon('messages', 16)))))],
      w && hits?.length > 0 && [h('div.side-head', 'In messages'), hits.map(x => entry({ key: x.key, title: x.title, group: x.key.startsWith('g:'), at: x.at, unread: 0, keep: 'forever', last: { mine: x.mine, state: 'sent', text: x.text } }, { id: x.id, text: (x.mine ? 'You: ' : '') + x.text }))],
      !named.length && !matchedContacts.length && !(w && hits?.length) && h('p.im-none', w ? 'Nothing fits.' : view.status === 'on' && view.imported ? 'New chats show up here.' : view.status === 'on' ? 'Connected. Your iPhone has not given any messages yet. The first ones can take a minute.' : view.settings.on ? 'Your messages come as soon as your iPhone is connected.' : 'Switched off.'));
    rows.scrollTop = keep;
  }

  // ---- right: Snapchat vertical stream with colored sender bars ----
  const log = h('div.im-log', { tabIndex: 0, role: 'log', 'aria-label': 'Messages' });
  const text = h('textarea', { rows: 1, maxLength: 4000, 'aria-label': 'Message', oninput: () => { drafts.set(part, text.value); size(); }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } } });
  const go = iconBtn('send', 'Send', () => send(), 'im-send'), to = h('p.im-to.muted.small');
  const pen = h('div.im-pen', to, h('div.composer.im-box', h('span.im-cam-pill', { 'aria-hidden': 'true' }, icon('chats', 16)), text, go));
  const size = () => { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 180) + 'px'; go.disabled = !text.value.trim() || view.status !== 'on'; }; let sending = false;

  async function send(more = {}) {
    const words2 = more.text ?? text.value; if (sending || !words2.trim()) return; if (view.status !== 'on') { toast(LINE[view.status](view)[0] + '. Nothing was sent.', { bad: true }); return; }
    const who = fresh ? { to: person.value.trim() } : { key }; if (fresh && !who.to) { person.focus(); return; }
    sending = true; if (!more.text) { text.value = ''; drafts.delete(part); size(); }
    try { const r = await call('messages:send', { ...who, text: words2, ...(more.again ? { again: more.again } : {}) }); if (r.state === 'unsure') toast('Your iPhone did not say whether that went out. Look on the iPhone before you send it again.', { bad: true }); if (fresh && alive) open(r.key); }
    catch (e) { toast(e.message, { bad: true }); if (!more.text && alive && !text.value) { text.value = words2; drafts.set(part, words2); size(); } } finally { sending = false; }
  }

  const STATE = { sending: 'Sending…', sent: 'Sent', unsure: 'Not sure this went out. Look on your iPhone.' };
  const toggleSaved = id => run(async () => {
    if (frozen()) return;
    const kept = await call('messages:keep-msg', { id });
    toast(kept ? 'Saved in chat.' : 'Unsaved in chat.', { sound: '' });
    last = ''; draw();
  })();

  // Snapchat-style message line: ALL-CAPS colored sender label on first in block + colored vertical bar on the left.
  const snapLine = (m, first, end, t, lastMine) => {
    const senderName = m.who || t.title, colorTone = m.mine ? 'mine' : tone(senderName);
    return h('div.im-msg', {
      id: 'im-' + m.id,
      class: [colorTone, first && 'first', end && 'end', m.kept && 'kept', m.state].filter(Boolean).join(' ')
    },
      first && h('div.im-head-line',
        m.mine ? h('span.im-me', 'Me') : h('span.im-by', senderName),
        h('time.im-clock', clock(m.at))),
      h('div.im-bar-row',
        h('div.im-text', {
          title: (m.kept ? 'Saved in chat · Click to unsave · ' : 'Click to save in chat · ') + new Date(m.at).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }),
          onclick: e => { if (e.target.closest('a, button') || getSelection()?.toString()) return; toggleSaved(m.id); }
        },
          m.photo && h('span.im-photo', icon('image', 16), m.text ? 'With a photo or attachment, on your iPhone' : 'A photo or attachment, on your iPhone'),
          m.text && h('span', linked(m.text))),
        h('div.im-side-meta',
          !first && h('time.im-clock', clock(m.at)),
          h('button.im-pin-msg', {
            class: m.kept ? 'on' : '',
            title: m.kept ? 'Saved in chat (click to unsave)' : 'Save in chat so it will not auto-delete',
            'aria-label': m.kept ? 'Unsave message in chat' : 'Save message in chat',
            'aria-pressed': String(!!m.kept),
            onclick: () => toggleSaved(m.id)
          }, icon('pin', 13), m.kept && h('span', 'Saved')))),
      m.state === 'failed'
        ? h('span.im-state.bad', m.error || 'Not sent.', ' ', h('button.link', { onclick: () => send({ text: m.text, again: m.id }) }, 'Send again'), ' ', h('button.link', { onclick: run(() => call('messages:drop', { id: m.id })) }, 'Remove'))
        : m.mine && (m.state !== 'sent' || m === lastMine) && h('span.im-state', { class: m.state === 'unsure' ? 'warn' : '' }, STATE[m.state]));
  };

  function drawTalk() {
    const t = thread, bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60; if (!t) return;
    const can = !!t.to, sum = JSON.stringify([t, view.status, view.contactsCount, new Date().getDate()]); if (sum === last) return; const begin = !last; last = sum;
    const out = [], ms = t.messages, lastMine = ms.filter(m => m.mine).at(-1) === ms.at(-1) ? ms.at(-1) : null;
    const near = (a, b) => a && b && a.mine === b.mine && a.who === b.who && Math.abs(Date.parse(b.at) - Date.parse(a.at)) < 3e5;
    const gap = (a, b) => !a || Date.parse(b.at) - Date.parse(a.at) > 36e5;
    const [, keepLabel, keepShort, keepAbout] = keepMeta(t.keep);

    out.push(h('div.im-rule',
      icon(t.keep === 'forever' ? 'lock' : t.keep === 'view' ? 'eye' : 'clock', 13),
      h('span', `${keepAbout}. Tap any message line to save it in chat.`),
      h('button.link', { onclick: e => openKeepMenu(e.currentTarget, t, redrawAll) }, 'Change')));

    if (t.earlier) out.push(h('p.im-when', 'Older ones: search for a word in them.'));
    ms.forEach((m, i) => {
      const cutBefore = gap(ms[i - 1], m), cutAfter = !ms[i + 1] || gap(m, ms[i + 1]);
      if (cutBefore) out.push(h('p.im-when', h('b', dayName(ymd(new Date(m.at)))), ' ' + clock(m.at)));
      out.push(snapLine(m, cutBefore || !near(ms[i - 1], m), cutAfter || !near(m, ms[i + 1]), t, lastMine));
    });

    // Snapchat-style presence chips peeking at the foot of the stream
    const speakers = t.group ? [...new Set(ms.filter(m => !m.mine && m.who).map(m => m.who))].slice(-4) : [t.title];
    const presence = ms.length > 0 && h('div.im-presence', { 'aria-hidden': 'true' }, speakers.map(name => h('span.im-presence-pill', { class: tone(name) }, face(name, false, true), h('span', name.split(' ')[0]))));

    fill(log, h('div.im-in', ms.length ? [...out, presence] : [out[0], h('p.im-none', t.keep === 'view' ? 'Messages disappear after viewing. Start a new chat below.' : 'No saved messages in this chat yet.')]));

    const renameChat = run(async () => {
      const v = await promptBox(t.group ? 'Name of this group' : 'Name of this person', { value: t.given || (t.title === t.address ? '' : t.title), note: 'Only in Golem. An empty name brings back your synced contact name or the one from your iPhone.' });
      if (v !== null) { await call('messages:name', { key: t.key, name: v }); redrawAll(); }
    });
    const more = e => menu(e.currentTarget, [
      { label: t.given ? 'Change the name' : 'Give a name', icon: 'edit', run: renameChat },
      { label: `Saved for: ${keepLabel}`, icon: 'clock', run: () => openKeepMenu(talk.querySelector('.im-keep-btn') || talk, t, redrawAll) },
      { label: 'Sync contact names', icon: 'loop', run: () => syncContactsDialog(redrawAll) },
      t.address && { label: 'Copy ' + (t.to.includes('@') ? 'the address' : 'the number'), icon: 'copy', run: () => { navigator.clipboard.writeText(t.to); toast('Copied.'); } }
    ]);

    fill(talk,
      h('header.im-head',
        back(),
        face(t.title, t.group),
        h('div.grow.im-title-wrap',
          h('h2', t.title),
          h('div.im-subhead.muted.small',
            t.address && t.address !== t.title ? t.address : t.group ? 'Group chat' : !t.given && !t.syncedName ? h('button.link', { onclick: () => syncContactsDialog(redrawAll) }, 'Sync contact name') : 'Direct chat')),
        h('button.im-pill-btn.im-keep-btn', {
          title: 'Choose how long messages in this chat stay saved on the app',
          'aria-label': `Messages saved for: ${keepLabel}. Change retention`,
          onclick: e => openKeepMenu(e.currentTarget, t, redrawAll)
        }, icon(t.keep === 'forever' ? 'lock' : t.keep === 'view' ? 'eye' : 'clock', 14), h('span', keepShort)),
        !t.key.startsWith('n:') && iconBtn('more', 'More', more, 'im-circle')),
      h('div.im-card', log, can ? pen : h('p.im-only.muted', icon(t.group ? 'team' : 'phone', 16), t.group ? 'Golem can read a group chat, but not write into it. Answer this one on your iPhone.' : 'Your iPhone gave only the name, not the number. Answer this one there.')));

    if (can) { fill(to, t.sure ? null : `If this came from a group chat, your answer still goes only to ${t.title}.`); to.hidden = t.sure; text.placeholder = view.status === 'on' ? `Send a chat to ${t.title}` : 'You can send as soon as your iPhone is connected'; size(); }
    if (state.messageAt) { const id = state.messageAt; state.messageAt = ''; point(id); } else if (begin || bottom) log.scrollTop = log.scrollHeight; if (begin && can && !frozen() && document.hasFocus()) text.focus({ preventScroll: true });
  }

  const point = id => { const el = document.getElementById('im-' + id); if (!el) { toast('That one is older than what is shown here.'); return; } el.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' }); el.classList.add('found'); setTimeout(() => el.classList.remove('found'), 2200); };
  const back = () => iconBtn('back', 'All conversations', () => { leaveActive(''); nav.go('messages'); }, 'im-back');
  const person = h('input.input', { placeholder: 'Name, phone number or email', 'aria-label': 'To', autocomplete: 'off', oninput: () => people() }), known = h('div.im-known');

  const people = () => {
    const w = person.value.trim().toLowerCase(), digits = w.replace(/\D/g, ''), seen = new Set(), items = [];
    for (const t of view.threads) {
      if (!t.key.startsWith('a:')) continue;
      if (!w || (t.title + ' ' + t.key).toLowerCase().includes(w) || (digits.length >= 3 && t.key.includes(digits))) {
        seen.add(t.key.slice(2));
        items.push({ key: t.key, title: t.title, sub: t.key.slice(2) !== t.title ? t.key.slice(2) : '' });
      }
      if (items.length >= 10) break;
    }
    for (const c of view.contacts || []) {
      if (items.length >= 14 || seen.has(c.address)) continue;
      if (!w || (c.name + ' ' + c.pretty + ' ' + c.address).toLowerCase().includes(w) || (digits.length >= 3 && c.address.includes(digits))) {
        seen.add(c.address);
        items.push({ key: 'a:' + c.address, title: c.name, sub: c.pretty || c.address });
      }
    }
    fill(known,
      items.map(item => h('button.im-row', { onclick: () => { if (text.value.trim()) drafts.set(encodeURIComponent(item.key), text.value); drafts.delete('new'); open(item.key); } },
        face(item.title),
        h('span.im-what', h('b', item.title), item.sub && h('span.muted.small', item.sub)))),
      !view.contactsCount && h('div.im-sync-card', h('span.muted.small', 'Want to pick people by name?'), h('button.btn.sm', { onclick: () => syncContactsDialog(() => people()) }, icon('loop', 14), 'Sync contact names')));
  };

  function drawNew() {
    if (!talk.contains(person)) {
      fill(talk,
        h('header.im-head', back(), h('label.im-toline', h('span', 'To'), person), h('button.im-pill-btn', { onclick: () => syncContactsDialog(() => people()) }, icon('loop', 14), h('span', 'Sync contacts'))),
        h('div.im-card', h('div.im-log', known), pen));
      to.hidden = true; setTimeout(() => person.focus(), 0);
    }
    people(); text.placeholder = view.status === 'on' ? 'Send a chat' : 'You can send as soon as your iPhone is connected'; size();
  }

  const seen = () => { if (alive && thread && key && document.hasFocus() && !frozen() && view.threads.some(t => t.key === key && t.unread)) call('messages:read', { key }).catch(() => {}); };
  let busy = false, more = false;
  async function draw() {
    if (busy) { more = true; return; } busy = true; try { do { more = false; const v = await call('messages:get'), t = key ? await call('messages:thread', { key }) : null; if (!alive) return; view = v; thread = t; count(v);
      if (v.guide) { guide(main); return; } if (!v.settings.phone && !v.total) { const w = main.querySelector('.im-welcome:not(.im-guide)'), sum = v.status + v.available; if (w?.dataset.now !== sum) { welcome(main); main.firstChild.dataset.now = sum; } return; } if (!box.isConnected) fill(main, box); drawList(); if (fresh) drawNew(); else if (key && !t) { leaveActive(''); nav.go('messages'); return; } else if (key) drawTalk(); else if (!talk.firstChild) fill(talk, h('div.im-pick', h('div.im-hero-mark', icon('ghost', 28)), h('b', 'Select a chat'), h('p.muted.small', 'Choose how long each conversation stays saved, tap any line to keep it, or sync your contact names.'))); seen(); } while (more); } catch (e) { if (alive && e.code !== 'locked') toast(e.message, { bad: true }); } finally { busy = false; }
  }
  text.value = drafts.get(part) || ''; const focus = () => seen(); addEventListener('focus', focus); s.add(() => removeEventListener('focus', focus)); s.on('messages', draw); s.every(30000, () => { if (view && box.isConnected) { lastList = ''; draw(); } }); draw(); if (words) find(); return s.end;
}
function count(v) { const next = { unread: v.unread, status: v.status }; if (next.unread === state.messages.unread && next.status === state.messages.status) return; state.messages = next; emit('messages-count'); }
export function installMessages(addView) { addView('messages', messagesView); on('messages', v => { state.messages = v; emit('messages-count'); }); call('messages:get').then(count).catch(() => {}); }
