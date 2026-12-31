'use strict';
const { s } = require('../core/schema.cjs');
function install({ core, on }) {
  const none = s.none(), px = () => s.num({ min: 0, max: 10000 }), { x } = core; // tests without a window have no X tab, and the channels are there all the same
  const need = () => { if (!core.prefs.get().xTab) throw new Error('The X.com tab is off. You switch it on in Systems, Browser.'); };
  on('x:open', none, () => { need(); x.start(); return x.view(); });
  on('x:back', none, () => x.goBack());
  on('x:home', none, () => { need(); x.goHome(); });
  on('x:reload', none, () => x.reload());
  on('x:stop', none, () => x.stop());
  on('x:picture', none, () => x.picture());
  on('x:bounds', s.obj({ x: px(), y: px(), width: px(), height: px(), visible: s.bool({ optional: true }) }), b => x.place(b));
  on('x:leave', none, () => { x.hide(); x.leave(); });
  on('x:signed', none, () => x.signedIn());
  on('x:forget', none, () => x.forget());
  // Switched off, it closes at once. The sign-in stays for the next time, unless the owner clears it.
  core.prefs.listeners.add((_all, patch) => { if (patch?.xTab === false) x?.end(); });
}
module.exports = { install };
