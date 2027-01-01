'use strict';
// Electron keeps one watcher for the requests of a session, and a second one silently takes the place of the first. Golem's Browser and the
// agents' Canvas windows share a session, so both put their rule here. A request passes only when every rule lets it, and a rule that fails stops it.
const sessions = new WeakMap();
// name: whose rule it is, so that adding it again replaces it. lets(details) gives true or false, now or later.
function addRule(ses, name, lets) {
  let rules = sessions.get(ses); if (rules) { rules.set(name, lets); return; }
  rules = new Map([[name, lets]]); sessions.set(ses, rules);
  ses.webRequest.onBeforeRequest((d, cb) => { (async () => { for (const rule of rules.values()) if (!await rule(d)) return false; return true; })().then(ok => cb({ cancel: !ok }), () => cb({ cancel: true })); });
}
module.exports = { addRule };
