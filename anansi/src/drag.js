// Click and drag, the way a hand does it. Windows only starts a drag after the mouse has moved a little with the
// button down, and the thing below only accepts a drop after the mouse has rested on it. So this presses, pulls
// slowly at first, travels, rests, and lets go. If it is stopped on the way it presses Escape first, so nothing is
// dropped in the wrong place.
var { inside, middle } = require('./aim');
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));

var PULL = [2, 5, 9, 14, 20]; // The first pixels, one small step at a time.
var HOLD = { copy: 'ctrl', move: 'shift', shortcut: 'alt' };

// Points between two places, slower at both ends.
function travel(p, q) {
  const far = Math.hypot(q.x - p.x, q.y - p.y);
  const n = Math.min(48, Math.max(8, Math.round(far / 28)));
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    out.push({ x: Math.round(p.x + (q.x - p.x) * ease), y: Math.round(p.y + (q.y - p.y) * ease) });
  }
  return out;
}

// hand: { to(x, y), down(button), up(button, x, y), key(name, down), escape() }
// middle(): called once the drag has begun, to bring the window below to the front. rest: how long to wait over the target.
async function drag(hand, p, q, { button = 'left', as, middle: between, rest = 120, stopped = () => false, pause = sleep } = {}) {
  const far = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const dir = { x: (q.x - p.x) / far, y: (q.y - p.y) / far };
  const key = HOLD[as];
  let holding = false, pressed = false, at = p;
  const go = (x, y) => { at = { x, y }; hand.to(x, y); };
  const stop = () => { if (stopped()) throw Object.assign(new Error('Stopped'), { halted: true }); };
  go(p.x, p.y);
  await pause(45);
  stop();
  try {
    pressed = true;
    hand.down(button);
    await pause(110);
    for (const d of PULL) {
      if (d >= far) break;
      stop();
      go(Math.round(p.x + dir.x * d), Math.round(p.y + dir.y * d));
      await pause(16);
    }
    await pause(50);
    // Held from here on, because Ctrl before the press would only add to a selection.
    if (key) { holding = true; hand.key(key, true); }
    if (between) { await between(); await pause(60); }
    for (const s of travel(at, q)) { stop(); go(s.x, s.y); await pause(9); }
    // A small move on the spot, because some apps only look at the mouse while it moves.
    go(q.x + (dir.x > 0 ? -2 : 2), q.y); await pause(25);
    go(q.x, q.y); await pause(rest);
    stop();
    pressed = false;
    hand.up(button, q.x, q.y);
    await pause(rest > 200 ? 160 : 30);
  } catch (e) {
    if (pressed) { hand.escape(); await pause(40); hand.up(button, at.x, at.y); }
    throw e;
  } finally {
    if (holding) hand.key(key, false);
  }
  return q;
}

var ROWS = new Set(['ListItem', 'DataItem', 'TreeItem']);
// Where to take hold of something. In a list of files only the icon and the name can be dragged, not the empty rest of the row.
function grip(c) {
  const m = middle(c);
  if (ROWS.has(c.type) && c.w > 3 * c.h) return { x: Math.round(c.x + Math.min(c.w / 2, 1.5 * c.h)), y: Math.round(m.y) };
  if (ROWS.has(c.type) && c.h > 60) return { x: Math.round(m.x), y: Math.round(c.y + c.h * 0.4) };
  if (c.type === 'TabItem') return { x: Math.round(c.x + Math.min(c.w / 2, 40)), y: Math.round(m.y) };
  return { x: Math.round(m.x), y: Math.round(m.y) };
}

// A free place in a window to drop something, away from the files, folders and buttons in it.
// reach(x, y): whether that place can be seen. Null when nothing can.
function freeSpot(rect, controls, reach = () => true) {
  const page = controls.filter((c) => c.type === 'Document' && c.w > 200 && c.h > 150).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (page) {
    const m = { x: Math.round(page.x + page.w / 2), y: Math.round(page.y + page.h / 2) };
    if (reach(m.x, m.y)) return m;
  }
  const area = page ? { x: page.x, y: page.y, width: page.w, height: page.h } : { x: rect.x + rect.width * 0.06, y: rect.y + rect.height * 0.2, width: rect.width * 0.9, height: rect.height * 0.7 };
  const things = controls.filter((c) => c.w && c.type !== 'Document' && c.w * c.h < rect.width * rect.height * 0.5);
  // The files show which part of the window is the folder itself, so the list of places beside it is left alone.
  const files = things.filter((c) => c.type === 'ListItem' || c.type === 'DataItem');
  const fromX = files.length ? Math.min(...files.map((c) => c.x)) : area.x + area.width * 0.35;
  let best = null;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 14; j++) {
    const x = Math.round(area.x + area.width * (i + 0.5) / 16), y = Math.round(area.y + area.height * (j + 0.5) / 14);
    if (x < fromX || !reach(x, y)) continue;
    let away = 60;
    for (const c of things) away = Math.min(away, inside(c, x, y) ? (files.includes(c) ? 0 : -1) : Math.hypot(Math.max(c.x - x, 0, x - c.x - c.w), Math.max(c.y - y, 0, y - c.y - c.h)));
    if (away >= 0 && (!best || away > best.away)) best = { x, y, away };
  }
  return best && { x: best.x, y: best.y };
}
module.exports = { drag, travel, grip, freeSpot, HOLD, ROWS };
