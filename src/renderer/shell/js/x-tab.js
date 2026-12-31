// The X tab: x.com without an address field, tabs or history. It is in the menu only while its switch in Systems, Browser is on (app.js).
import { h, fill, icon, iconBtn, call, run, row, toggle, toast, confirmBox, $ } from './lib.js';
import { state, scope } from './state.js';
import { setPref } from './settings.js';
import { webSpace } from './web-space.js';

function xPage(root) {
  const sc = scope(), app = $('#app'), hidMenu = !app.classList.contains('side-off'); let now = {}, gone = false;
  const area = h('div.bx-area', { data: { error: '' } }), space = webSpace(area, sc, 'x'), where = h('b.grow.oneline');
  const back = iconBtn('back', 'Back on this page', run(() => call('x:back'))), again = iconBtn('retry', 'Reload', run(() => call(now.loading ? 'x:stop' : 'x:reload'))), home = iconBtn('home', 'X home', run(() => call('x:home')));
  root.append(h('div.bx.xt', h('div.bx-bar', back, again, home, where), h('div.bx-body', area)));
  const take = v => {
    if (gone || !v) return; now = v; back.disabled = !v.canBack; where.textContent = v.away ? v.host : 'X';
    const label = v.loading ? 'Stop loading' : 'Reload'; if (again.title !== label) { again.title = label; again.setAttribute('aria-label', label); fill(again, icon(v.loading ? 'close' : 'retry')); }
    if (area.dataset.error !== v.error) { area.dataset.error = v.error; fill(area, v.error ? h('div.bx-error', icon('warning', 28), h('h2', v.error), h('p.muted', v.host), h('button.btn', { onclick: run(() => call('x:reload')) }, 'Try again')) : []); }
    space.place();
  };
  sc.on('x-state', take); document.body.classList.add('browsing'); if (hidMenu) app.classList.add('side-off');
  void run(async () => { take(await call('x:open')); void space.cover(); })();
  return () => { gone = true; space.end(); sc.end(); document.body.classList.remove('browsing'); if (hidMenu && innerWidth > 820) app.classList.remove('side-off'); call('x:leave').catch(() => {}); };
}
// Its part of Systems, Browser.
export function xSettings() {
  const said = h('span.muted.small'), out = h('button.btn.sm', { onclick: run(async () => { if (!await confirmBox('Sign out of X here?', 'This clears the sign-in and cookies of the X tab on this PC. Your X account itself stays as it is.', 'Sign out', true)) return; await call('x:forget'); toast('The X tab is signed out.'); await look(); }) }, 'Sign out');
  const look = run(async () => { said.textContent = await call('x:signed') ? 'Signed in' : 'Not signed in'; }); void look();
  return h('section.group', h('h2', 'X'), row('X.com tab', 'Puts X in the menu on the left. Off, it is not in the menu or the search, and its page closes.', toggle(!!state.prefs.xTab, v => setPref({ xTab: v }), 'X.com tab')),
    row('X sign-in', 'You sign in on X\'s own page, and stay signed in until you sign out', h('div.row', said, out)),
    h('p.muted.small', 'Golem keeps no history of what you open there, and no AI reads it. It hides nothing from X itself, your internet provider, or a school or family that manages this PC or its Wi-Fi.'));
}
export function installXTab(addView) { addView('x', xPage); }
