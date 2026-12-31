// The free space on a page where the main process draws a web page on top of the window. The web page steps aside whenever a menu or question
// of Golem lies over it, and a still picture stands in for it. `name`: whose channels to use, 'browser' or 'x'.
import { call, $ } from './lib.js';
export function webSpace(area, sc, name) {
  let gone = false, covered = false, turn = 0;
  // Anything of Golem that lies over the page. Messages are moved to the top bar instead (see browser.css).
  const over = () => [...document.body.children].some(el => { if (el.matches('dialog[open]')) return true; if (el.matches('#sky, #frost, #app, #toasts, #voice, .lenses, script, [hidden]')) return false; const a = el.getBoundingClientRect(), b = area.getBoundingClientRect(); return a.width > 0 && a.height > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; });
  const place = () => {
    if (gone) return; const r = area.getBoundingClientRect(), p = $('#panel'), right = !p.hidden && getComputedStyle(p).position === 'fixed' ? Math.max(r.left, Math.min(r.right, p.getBoundingClientRect().left - 6)) : r.right;
    call(name + ':bounds', { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.max(0, right - r.left), height: Math.max(0, r.height), visible: !covered }).catch(() => {});
  };
  const cover = async () => {
    const is = over(), me = ++turn; if (is === covered) return;
    if (is) { const pic = await Promise.race([call(name + ':picture').catch(() => ''), new Promise(r => setTimeout(r, 300, ''))]); if (gone || me !== turn) return; area.style.backgroundImage = pic ? `url("${pic}")` : ''; }
    covered = is; place(); if (!is) setTimeout(() => { if (!covered) area.style.backgroundImage = ''; }, 200);
  };
  const seen = new MutationObserver(() => { void cover(); }), sized = new ResizeObserver(place); seen.observe(document.body, { childList: true }); sized.observe(area); addEventListener('resize', place); sc.on('panel', place);
  return { place, cover, end() { gone = true; seen.disconnect(); sized.disconnect(); removeEventListener('resize', place); call(name + ':bounds', { x: 0, y: 0, width: 0, height: 0, visible: false }).catch(() => {}); } };
}
