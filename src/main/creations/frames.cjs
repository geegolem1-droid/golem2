'use strict';
// A page Golem made can get stuck in an endless loop. It runs in a process of its own, so Golem keeps working, but that process
// would go on using the computer after the page is closed. This ends it. Chromium can give the next page that same process. That page
// cannot start while the old one keeps it busy, so it gets a little longer, and when the process has to end, the next page loads again.
const MADE = 'golem://creation/';
function watchFrames(contents, { fromId, metrics, kill, again = () => {}, every = 1500, soon = 300 }) {
  const known = new Map(), coming = new Map(); let timer = null; // process id: how often it was seen without a page; frame: the page that is on its way to it
  const own = () => { try { return contents.isDestroyed() ? 0 : contents.getOSProcessId(); } catch { return 0; } };
  const all = () => { try { return contents.mainFrame.framesInSubtree; } catch { return []; } };
  const used = () => new Set(all().map(f => { try { return f.osProcessId; } catch { return 0; } }));
  const waiting = () => { const here = new Set(all().map(f => { try { return f.frameTreeNodeId; } catch { return 0; } })); for (const id of coming.keys()) if (!here.has(id)) coming.delete(id); return coming.size; };
  const end = pid => { known.delete(pid); if (pid !== own() && metrics().some(m => m.pid === pid && m.type === 'Tab')) try { kill(pid); return true; } catch { /* it ended by itself */ } return false; };
  const look = () => {
    const now = used(), more = waiting(); let ended = false; for (const [pid, n] of known) if (now.has(pid)) known.set(pid, 0); else if (n >= (more ? 3 : 1)) ended = end(pid) || ended; else known.set(pid, n + 1);
    if (ended && more) setTimeout(() => { if (waiting()) again([...coming.values()]); }, soon).unref?.(); if (!known.size) { clearInterval(timer); timer = null; }
  };
  contents.on('did-start-navigation', e => { if (e.isMainFrame || e.isSameDocument || !String(e.url).startsWith(MADE)) return; try { coming.set(e.frame.frameTreeNodeId, e.url); } catch { /* already gone */ } });
  contents.on('did-frame-navigate', (_e, url, _code, _text, isMain, process, routing) => {
    if (isMain || !String(url).startsWith(MADE)) return; let pid = 0; try { const f = fromId(process, routing); pid = f?.osProcessId; coming.delete(f?.frameTreeNodeId); } catch { /* already gone */ }
    if (!pid || pid === own()) return; known.set(pid, 0); if (!timer) { timer = setInterval(look, every); timer.unref?.(); }
  });
  return { stopAll() { clearInterval(timer); timer = null; for (const pid of [...known.keys()]) end(pid); }, known, coming, look };
}
module.exports = { watchFrames };
