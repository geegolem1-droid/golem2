'use strict';
// The X tab: x.com on a page of its own, which only shows while its switch in Systems, Browser is on. It is the browser of Golem without tabs,
// address field and side chat. Where it goes is held in memory only, so the store, the session history and the activity log never hear of it.
// Only the sign-in to X stays on this PC, like in any browser. A link to another website opens on top, in a storage that is never saved.
const { GolemBrowser, partition } = require('../browser.cjs');
const HOME = 'https://x.com/home', MAIN = 'main', AWAY = 'away', KEEP = 'persist:golem-x', PASSING = 'golem-x-away';
const hostOf = url => { try { return new URL(url).hostname; } catch { return ''; } };
// t.co is X's own shortener. It only leads to other websites, so it counts as one.
const isX = url => /(^|\.)(x|twitter)\.com$/.test(hostOf(url));
// Has what the browser asks of the store, and forgets it all when Golem closes.
function memoryStore() {
  const all = new Map(), copy = v => v === undefined ? v : structuredClone(v);
  return { get: (k, d) => copy(all.has(k) ? all.get(k) : d), set: (k, v) => { all.set(k, copy(v)); }, update(k, d, fn) { const v = this.get(k, d), next = fn(v); this.set(k, next === undefined ? v : next); return this.get(k); } };
}
class XTab extends GolemBrowser {
  constructor({ session, send = () => {}, home = HOME, ...rest }) {
    // Without a cache on the disk, so no pictures or pages stay behind there.
    const own = { fromPartition: name => session.fromPartition(name === partition(AWAY) ? PASSING : KEEP, { cache: false }) };
    super({ ...rest, home, session: own, store: memoryStore(), show: () => {}, send: (type, data) => send(type === 'browser-state' ? 'x-state' : type, data) });
  }
  mine(url) { return isX(url) || hostOf(url) === hostOf(this.home); }
  addTab(value, options = {}) { return super.addTab(value, { ...options, behind: false, account: !value || this.mine(value) ? MAIN : AWAY }); }
  wake(tab) {
    const had = tab.view; super.wake(tab); if (had || !tab.view || tab.account !== MAIN) return;
    tab.view.webContents.on('will-navigate', (event, target) => { if (event.defaultPrevented || this.mine(target)) return; event.preventDefault(); try { this.addTab(target); } catch { /* not a web page */ } });
  }
  // Back in the page, or from a link that opened on top to the page under it.
  goBack() { const nav = this.tab().view?.webContents.navigationHistory; if (nav?.canGoBack()) nav.goBack(); else if (this.tabs.length > 1) this.closeTab(); }
  goHome() { for (const t of this.tabs.slice(1)) this.drop(t); const first = this.tabs[0]; if (!first) return this.start(); this.active = first.id; return this.navigate(this.home, first.id); }
  view() { const s = this.state(), t = s.tabs.find(x => x.id === s.active); return { canBack: s.canBack || s.tabs.length > 1, loading: !!t?.loading, error: t?.error || '', host: hostOf(t?.url), away: t?.account === AWAY }; }
  emit() { this.send('browser-state', this.view()); }
  async signedIn() { try { return (await this.ses(MAIN).cookies.get({ url: this.home, name: 'auth_token' })).length > 0; } catch { return false; } }
  // Closes everything and clears the sign-in, the cookies and what websites stored.
  async forget() { this.end(); await this.clear(MAIN); await this.clear(AWAY); return { signedIn: await this.signedIn() }; }
}
module.exports = { XTab, isX, KEEP, PASSING };
