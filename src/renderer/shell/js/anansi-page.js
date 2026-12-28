import { h, fill, icon, call, run, toast, page, row, toggle, confirmBox, dialog, plural, stamp } from './lib.js';
import { nav, scope } from './state.js';

const MODES = { asleep: 'Asleep until you say its name', listening: 'Listening to you', 'in a conversation': 'In a conversation with you', working: 'Working', talking: 'Talking', paused: 'Waiting, because you have the mouse', 'needs your OK': 'Needs your OK. Press the mouse against the top edge of your screen', 'no key': 'Needs a Gemini key in its settings' };
// What the one on this PC is, compared to the one that came with Golem.
function versionLine(p, s) {
  if (!p) return ['Golem can look after Athena on Windows only.', ''];
  const have = p.here && `Version ${p.here}`;
  if (p.busy) return [`${p.step || 'Working on Athena'}${p.percent ? `, ${p.percent}%` : ''}`, 'Leave Golem open until this is done.'];
  if (p.how === 'none') return [have || 'Not on this PC', 'This copy of Golem has no Athena with it.'];
  if (p.how === 'absent') return ['Not on this PC yet', `Golem has Athena ${p.offered} with it.`];
  if (p.bad) return [`${have || 'Not working'}`, `Athena ${p.offered} did not start on this PC, so ${p.here && p.here !== p.offered ? `${p.here} is back` : 'it is not in use'}. You can try again.`];
  if (p.held) return [have, `You went back from ${p.offered}. It stays like this until Golem brings a newer one.`];
  if (p.how === 'same') return [`${have}, the newest`, s.linked ? 'Connected to Golem.' : 'Not running now.'];
  if (p.how === 'newer') return [have, `This one did not come from Golem. Golem has ${p.offered} and leaves yours alone.`];
  return [have, p.auto ? `Golem puts ${p.offered} in place by itself when Athena is not busy.` : `Athena ${p.offered} is ready.`];
}
function anansiPage(root) {
  const out = h('div.cards'), live = scope(); let last = '';
  const act = (channel, input, done) => run(async () => { const r = await call(channel, input); if (done) toast(typeof done === 'function' ? done(r) : done); await reload(true); });
  const put = act('anansi:install', undefined, r => r.waiting ? `Not now, because ${r.waiting}.` : `Athena ${r.done} is on your PC.`);
  const removing = run(async () => {
    const box = h('input', { type: 'checkbox', 'aria-label': 'Also delete its settings and keys' });
    const yes = await dialog({ title: 'Remove Athena?', body: h('div', h('p', 'This takes the Athena app and its shortcuts off this PC. You can install it again from this page.'), h('label.row', box, h('span', 'Also delete its keys, settings, notes and schedules'))), actions: [{ label: 'Cancel', value: false }, { label: 'Remove', value: true, danger: true }] });
    if (yes) { await call('anansi:remove', { data: box.checked }); toast('Athena was removed.'); await reload(true); }
  });
  const goBack = before => run(async () => { if (await confirmBox('Go back to the Athena from before?', `Version ${before} comes back, with the settings you have now.`, 'Go back')) { await call('anansi:back'); toast(`Athena ${before} is back.`); await reload(true); } });
  function draw(s) {
    const p = s.place, [title, note] = versionLine(p, s), offer = p && !p.busy && ['absent', 'older', 'other', 'newer'].includes(p.how) || p?.bad, now = s.now;
    const app = h('section.card.anansi-app',
      h('div.row', h('span.node-ic', icon('eye', 20)), h('div.grow', h('b', 'Athena'), h('p.muted.small', { role: 'status' }, now ? MODES[now.mode] || now.mode : s.available ? 'Not running' : 'Your assistant for the whole screen'))),
      h('div.row',
        s.available && h('button.btn.primary', { onclick: act('anansi:open', undefined, r => r.talking ? 'Athena is listening.' : 'Athena is starting.') }, s.linked ? 'Talk to Athena' : 'Start Athena'),
        s.available && h('button.btn', { onclick: act('anansi:settings') }, 'Athena\'s settings'),
        offer && h('button.btn', { class: s.available ? '' : 'primary', onclick: put }, p.how === 'absent' ? 'Install Athena' : p.how === 'newer' ? `Use ${p.offered} instead` : p.bad ? 'Try again' : `Update to ${p.offered}`)),
      now && h('p.muted.small', [now.listens ? 'It hears its name.' : 'It does not listen for its name now.', now.watches ? `Watching for ${plural(now.watches, 'thing')}.` : '', now.prompts ? `${plural(now.prompts, 'scheduled prompt')}.` : ''].filter(Boolean).join(' ')));
    const versions = h('section.card', row(title, note, p && h('div')), p && p.how !== 'none' && row('Keep Athena up to date', 'A new Athena comes with Golem\'s own updates. Golem copies its settings first and brings the old one back if the new one does not start.', toggle(p.auto, on => act('anansi:auto', { on })(), 'Keep Athena up to date')),
      p?.old && p.how !== 'absent' && h('p.muted.small', 'An Athena from long before is also on this PC, as an app of its own. Golem leaves it alone. When both answer you, close the old one from its icon by the clock.'),
      p?.last && h('p.muted.small', `${p.last.from ? `Updated from ${p.last.from} to ${p.last.version}` : `Installed ${p.last.version}`}: ${stamp(p.last.at)}.`),
      h('div.row', p?.before && !p.busy && h('button.btn.sm', { onclick: goBack(p.before) }, `Go back to ${p.before}`), h('button.btn.sm', { onclick: act('anansi:choose') }, 'Change app location'), s.available && p && !p.busy && h('button.btn.sm', { onclick: removing }, 'Remove')));
    const shares = !s.supermemory ? 'Supermemory is not connected. Athena does not need it for this.' : s.guidePrivate ? 'The guide is private in Knowledge, so Supermemory does not get it.' : !s.librarySync ? 'Knowledge is not shared with Supermemory.' : s.error ? `Supermemory needs attention: ${s.error}` : 'Supermemory gets the guide too.';
    const knows = h('section.card',
      h('div.row', h('span.node-ic', icon('memory', 20)), h('div.grow', h('b', 'What Athena knows about Golem'), h('p.muted.small', 'How to find things in Golem, and a note about each project your agents finish. It only uses the notes while Golem is open and unlocked. It cannot press anything in Golem through this, and Golem cannot make it click, type or send.'))),
      s.waiting ? h('p.muted.small', `${plural(s.waiting, 'note')} will go over when Athena is open.`) : null, h('p.muted.small', shares),
      h('div.row', h('button.btn.sm', { onclick: act('anansi:sync', undefined, r => r.error ? 'The guide was refreshed. Supermemory reported a problem.' : 'The guide was refreshed.') }, 'Refresh the guide'), h('button.btn.sm', { 'data-go': '', onclick: () => nav.go('settings/keys') }, 'Supermemory settings')));
    fill(out, app, versions, knows);
  }
  async function reload(force) { try { const s = await call('anansi:get'), text = JSON.stringify(s); if (!force && text === last) return; last = text; if (root.isConnected || force) draw(s); } catch (error) { toast(error.message || 'Golem could not look at Athena.', { bad: true }); } }
  root.append(page('Athena', 'Your assistant for the whole screen. It runs beside Golem, also when Golem is closed or locked.', out));
  void reload(true); live.on('anansi', () => void reload()); live.every(5000, () => void reload());
  return () => live.end();
}

export function installAnansiPage(addView) { addView('anansi', anansiPage); }
