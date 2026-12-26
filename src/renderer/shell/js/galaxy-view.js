// The owner's point of view on the galaxy: drag to turn and tilt it, scroll to come closer, drag with the right button or with Shift to move it.
// The picture follows softly and coasts a little when you let go. How you left it stays until Golem closes.
import { START, LIMITS } from './galaxy.js';
const goal = { ...START }, cur = { ...START }, KEYS = Object.keys(START), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FAR = 0.3; // the stars turn less than the galaxy
export const moved = () => Math.abs(cur.yaw % 360) + Math.abs(cur.pitch) > 0.5 || Math.abs(cur.zoom - START.zoom) > 0.01 || Math.hypot(cur.x, cur.y) > 1;
// area: what you drag. box(): the window in points, with s, W, H, cx and cy. calm(): no gliding. off(): not now. paint(view, dt, turning): draw it.
export function steer(area, { box, calm, off, paint, used = () => {}, home = () => {} }) {
  let frame = 0, last = 0, hold = null, swallow = false, sway = [0, 0], turning = false; const down = new Map();
  const fit = () => { const { W, H } = box(); goal.pitch = clamp(goal.pitch, ...LIMITS.pitch); goal.zoom = clamp(goal.zoom, ...LIMITS.zoom); const far = Math.max(0.42, goal.zoom * 0.42); goal.x = clamp(goal.x, -W * far, W * far); goal.y = clamp(goal.y, -H * far, H * far); };
  const go = () => { fit(); if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function tick(now) {
    frame = 0; const dt = clamp(now - last, 4, 60), k = calm() ? 1 : 1 - Math.exp(-dt / (hold ? 38 : 95)); last = now; let left = 0; for (const n of KEYS) { const d = goal[n] - cur[n]; cur[n] += d * k; left = Math.max(left, Math.abs(d * (1 - k)) * (n === 'zoom' ? 400 : 1)); }
    if (left < 0.04) for (const n of KEYS) cur[n] = goal[n]; turning = left >= 0.04 || !!hold; paint(cur, dt, true); if (left >= 0.04) frame = requestAnimationFrame(tick); else if (!hold) paint(cur, dt, false);
  }
  const turn = (dx, dy) => { goal.yaw += dx; goal.sky += dx * FAR; goal.pitch += dy; go(); }, shift = (dx, dy) => { goal.x += dx; goal.y += dy; go(); };
  // Comes closer to what is under the pointer, or to the middle.
  const near = (by, px, py) => { const { cx, cy } = box(), z = clamp(goal.zoom * by, ...LIMITS.zoom), k = z / goal.zoom; px ??= cx + goal.x; py ??= cy + goal.y; goal.x = px - cx - (px - cx - goal.x) * k; goal.y = py - cy - (py - cy - goal.y) * k; goal.zoom = z; go(); };
  const reset = () => { const yaw = Math.round(cur.yaw / 360) * 360; Object.assign(goal, START, { yaw }); home(); go(); };
  const spread = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

  const on = { pointerdown(e) {
    if (off() || e.button > 2 || e.target.closest?.('.menu, input')) return; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 2) { hold = { two: spread() }; for (const id of down.keys()) area.setPointerCapture(id); return; } if (down.size > 2) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, going: false, move: e.button > 0 || e.shiftKey, t: performance.now() }; sway = [0, 0];
  }, pointermove(e) {
    const p = down.get(e.pointerId); if (!p || !hold) return; if (off()) { on.pointerup(e); return; } const { s } = box(); if (hold.two) { Object.assign(p, { x: e.clientX, y: e.clientY }); if (down.size < 2) return; const a = hold.two, b = hold.two = spread(); shift((b.x - a.x) / s, (b.y - a.y) / s); near(b.d / a.d, b.x / s, b.y / s); return; }
    if (!hold.going) { if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 5) return; hold.going = true; area.setPointerCapture(e.pointerId); area.classList.add('held'); used(); } // a click with a shaky hand is still a click
    const dx = e.clientX - p.x, dy = e.clientY - p.y, now = performance.now(), dt = Math.max(4, now - hold.t); hold.t = now; p.x = e.clientX; p.y = e.clientY; if (hold.move) shift(dx / s, dy / s); else { turn(dx * 0.3, dy * 0.26); const k = Math.min(1, dt / 60); sway = [sway[0] * (1 - k) + dx * 0.3 / dt * k, sway[1] * (1 - k) + dy * 0.26 / dt * k]; }
  }, pointerup(e) {
    if (!down.delete(e.pointerId) || !hold) return; const h = hold; hold = null; area.classList.remove('held'); if (h.two || h.going) { swallow = true; setTimeout(() => { swallow = false; }); } if (h.going && !h.move && !calm() && performance.now() - h.t < 60) turn(clamp(sway[0] * 220, -40, 40), clamp(sway[1] * 160, -20, 20)); else if (h.two || h.going) go(); if (down.size) down.clear();
  }, wheel(e) { if (off() || !e.deltaY) return; e.preventDefault(); const { s } = box(); near(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.006 : 0.0015)), e.clientX / s, e.clientY / s); used(); }, contextmenu(e) { e.preventDefault(); } }; on.pointercancel = on.pointerup;
  // The end of a drag is no click on what happens to be under the pointer.
  const eat = e => { if (swallow) { e.stopImmediatePropagation(); e.preventDefault(); swallow = false; } }, keys = e => {
    if (off() || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], .popmenu') || e.target.closest?.('input, textarea, select, [contenteditable], #panel')) return; const step = { ArrowLeft: () => turn(-12, 0), ArrowRight: () => turn(12, 0), ArrowUp: () => turn(0, -8), ArrowDown: () => turn(0, 8), '+': () => near(1.2), '=': () => near(1.2), '-': () => near(1 / 1.2), 0: reset }[e.key]; if (step) { e.preventDefault(); step(); used(); }
  };
  for (const [n, fn] of Object.entries(on)) area.addEventListener(n, fn, n === 'wheel' ? { passive: false } : undefined); area.addEventListener('click', eat, true); addEventListener('keydown', keys); fit();
  return { view: cur, near, reset, turning: () => turning && !!frame || !!hold?.going, stop() { cancelAnimationFrame(frame); removeEventListener('keydown', keys); Object.assign(cur, goal); } };
}
