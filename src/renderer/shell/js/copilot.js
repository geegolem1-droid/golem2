// GitHub Copilot in Systems: connect it, see whether it is on, what is left of the month, and which agents use it.
import { h, fill, icon, call, run, toast, toggle, row, badge, confirmBox, plural, ago } from './lib.js';
import { nav, scope } from './state.js';
import { addSection } from './settings.js';
const MB = n => Math.round(n / 1e6) + ' MB', n = v => Number(v || 0).toLocaleString('en-US'), open = url => run(() => call('app:open', { url })), day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const BENEFITS = 'https://github.com/settings/education/benefits', SETTINGS = 'https://github.com/settings/copilot', APPS = 'https://github.com/settings/applications';
const DOING = { download: 'Downloading GitHub\'s Copilot program', start: 'Starting Copilot', signin: 'Waiting for you on GitHub\'s page', check: 'Asking GitHub whether Copilot is on', signout: 'Signing out' };

function copilotView(root) {
  const sc = scope(), out = h('div.copilot'); let d = null, shape = ''; root.append(out); const take = v => { d = v; draw(); };
  const go = (channel, said) => run(async () => { try { take(await call(channel)); if (said) toast(said()); } catch (e) { take(await call('copilot:get')); if (e.message !== 'Stopped.') throw e; } });
  const connect = go('copilot:connect', () => d.ready ? 'Copilot is connected.' : 'The sign-in worked. Copilot itself is not on yet.'), check = go('copilot:check', () => d.ready ? 'Copilot is on.' : 'Copilot is not on yet.');
  const group = (title, ...kids) => h('section.group', title && h('h2', title), ...kids), btn = (label, fn, main) => h('button.btn' + (main ? '.primary' : ''), { onclick: fn }, label);

  const working = () => { const bar = h('div.usebar', { role: 'progressbar', 'aria-valuenow': d.percent, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': DOING.download }, h('i')); bar.firstChild.style.width = d.percent + '%';
    return group('', h('p', { role: 'status' }, h('b', DOING[d.busy] + (d.busy === 'download' ? `, ${d.percent}%` : ''))), d.busy === 'download' && bar, d.busy === 'signin' && h('p.muted', 'Sign in and allow it in the browser window that opened. Golem goes on by itself when you are done.'),
      h('div.row', d.busy === 'signin' && btn('Open the page again', run(() => call('copilot:reopen'))), ['download', 'signin'].includes(d.busy) && btn('Cancel', run(() => call('copilot:cancel'))))); };
  const first = () => group('', h('p', 'Let the agents of your Development team write code with GitHub Copilot, on the plan of your own GitHub account. Nothing uses it until you pick it.'),
    h('ol.steps-list', h('li', `Golem downloads GitHub's own Copilot program${d.here ? '' : ` (${MB(d.size)})`} and checks it.`), h('li', 'GitHub\'s sign-in page opens in your usual browser. You sign in there, never in Golem.'), h('li', 'You choose which agents use it.')),
    h('p.callout.small', 'GitHub\'s page also asks for access to your repositories and gists. GitHub asks that of everybody who uses its Copilot program. Golem gives Copilot nothing to open or change them with. You can end the access at any time, here or on GitHub.'), h('div.row', btn('Connect GitHub Copilot', connect, true)));
  const notOn = () => group('Copilot is not on yet', h('p', `${d.signedIn ? `You are signed in${d.login ? ' as ' + d.login : ''}, and GitHub` : 'GitHub knows you now, but it'} says this account has no Copilot. With the student plan:`),
    h('ol.steps-list', h('li', 'Open ', h('button.link', { onclick: open(BENEFITS) }, 'your GitHub Education benefits'), '. If you are not verified as a student yet, start there.'), h('li', 'Find Copilot in the list of free tools for students and follow the steps to switch it on.'), h('li', `Come back here and press Check again.${d.signedIn ? '' : ' GitHub\'s sign-in page opens once more.'}`)),
    h('p.muted.small', 'Being approved and getting Copilot are two steps, and the second can take some days. If GitHub only shows plans that cost money, do not buy one: wait and look again.'), d.why && h('p.muted.small', 'GitHub\'s words: ' + d.why), h('div.row', btn('Check again', check, true), btn('Copilot settings on GitHub', open(SETTINGS))));
  const on = () => { const q = d.quota, bar = q && !q.unlimited && q.max > 0 && h('div.usebar', { class: q.left < 10 ? 'full' : '', role: 'img', 'aria-label': `${n(q.used)} of ${n(q.max)} used` }, h('i')); if (bar) bar.firstChild.style.width = Math.min(100, q.used / q.max * 100) + '%';
    return group('', h('div.row', h('b.grow', d.login ? 'Connected as ' + d.login : 'Connected'), badge(d.plan ? `${d.plan} plan` : 'Copilot is on', 'ok')),
      q ? q.unlimited ? h('p.muted', 'Your plan has no limit for this.') : [h('p', `${n(q.used)} of ${n(q.max)} credits used this month${q.reset ? `. They start again on ${day(q.reset)}` : ''}.`), bar] : h('p.muted', 'GitHub did not say how much of the month is left. Its own page shows it.'),
      h('p.muted.small', `Big jobs can use many credits. ${q?.more ? 'Your account allows more than the plan includes, and GitHub charges for that. You can switch it off on GitHub.' : 'When they are gone, Golem\'s own AI carries on and says so.'}${d.checked ? ` Checked ${ago(d.checked)}.` : ''}`), h('div.row', btn('Check again', check), btn('Copilot settings on GitHub', open(SETTINGS)))); };
  const who = () => group('Who uses it', h('p.muted', 'CodeBot writes the code of your projects, so start there. The others keep the AI they have.'), d.agents.map(a => row(a.name, a.other ? `${a.role}. Now: ${a.other}` : a.role, toggle(a.on, v => run(async () => { try { take(await call('copilot:agent', { who: a.id, on: v })); } catch (e) { shape = ''; draw(); throw e; } })(), a.name + ' uses Copilot'))),
    h('p.muted.small', d.projects.length ? `Also used by ${plural(d.projects.length, 'project')}: ${d.projects.map(p => p.title).join(', ')}.` : 'For a single project instead: open it and press its AI button at the top.'));
  const leave = () => group('Disconnect', h('p.muted.small', 'Signs out on this PC and removes the program. To end the access at GitHub too, open ', h('button.link', { onclick: open(APPS) }, 'your GitHub applications'), ' and revoke GitHub Copilot.'), h('div.row', btn('Disconnect', run(async () => { if (await confirmBox('Disconnect GitHub Copilot?', 'The agents that use it go back to what they had before.', 'Disconnect', true)) { take(await call('copilot:disconnect')); toast('Disconnected.'); } }))));
  const safe = () => group('What Copilot can do here', h('p.muted.small', 'It gets the messages and results of the job, like any AI online. It cannot run commands or open files by itself: it only has the tools Golem gives that agent, and every step goes through your permissions.'));

  const draw = () => {
    if (!d || !out.isConnected) return; const key = JSON.stringify(d); if (key === shape) return; shape = key; const at = document.activeElement?.getAttribute?.('aria-label');
    fill(out, d.offline ? group('', h('p', 'Copilot runs on the internet, so it is off while offline mode is on.'), h('div.row', btn('Open Offline mode', () => nav.go('settings/offline')))) : d.busy ? working() : !d.here || !d.signedIn && !d.refused ? first() : d.works ? on() : notOn(), !d.offline && !d.busy && d.ready && who(), safe(), !d.busy && (d.signedIn || d.here) && leave());
    if (at) [...out.querySelectorAll('[aria-label]')].find(x => x.getAttribute('aria-label') === at)?.focus({ preventScroll: true });
  };
  // Opening the page asks GitHub again when the last time is a while ago. That costs nothing.
  sc.on('copilot', take); call('copilot:get').then(async v => { take(v); if (v.signedIn && !v.offline && !v.busy && Date.now() - Date.parse(v.checked || 0) > 10 * 60e3) take(await call('copilot:check')); }).catch(e => toast(e.message, { bad: true })); return () => sc.end();
}
export function installCopilot() { addSection('copilot', 'GitHub Copilot', 'branch', copilotView); }
