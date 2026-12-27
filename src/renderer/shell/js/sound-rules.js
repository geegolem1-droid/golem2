// Which of the menu sounds comes, and when none does. Without the window, so that it can be tested by itself.
// One sound at a time: a stronger one takes the place of a weaker one, so a click that opens a menu is heard as the menu alone.
export const RANK = { hover: 0, click: 1, open: 2, close: 2, on: 2, off: 2, done: 3, error: 3 }, NAMES = Object.keys(RANK);
const SWEEP = 85, SAME = 40, TOGETHER = 60;
// last: { name, at, ms } of the sound before, tick: when the last hover came. Returns '' for none, or 'play'.
export function next(last, tick, name, now) {
  if (!(name in RANK)) return ''; const gone = last ? now - last.at : Infinity;
  if (name === 'hover') return now - tick < SWEEP || (last && RANK[last.name] > 0 && gone < last.ms) ? '' : 'play';
  if (last && ((name === last.name && gone < SAME) || (RANK[last.name] > RANK[name] && gone < TOGETHER))) return ''; return 'play';
}
// The menus: only there the mouse is heard when it comes onto a button.
export const MENUS = '#rail button, #sidebar button, #top button, .popmenu button, .syspage';
const PRESS = 'button, summary, a[href], [role="button"], [role="tab"], [role="menuitem"], input[type="radio"]';
// What a click on this is. '' for text, fields and switches; a switch is heard when it has changed.
export function pressed(target) {
  const el = target?.closest?.(PRESS); if (!el || el.disabled || el.closest('.switch, [data-mute]')) return ''; const wide = el.getAttribute('aria-expanded');
  if (wide === 'true' || wide === 'false') return wide === 'true' ? 'close' : 'open'; if (el.matches('summary')) return el.parentElement?.open ? 'close' : 'open'; return 'click';
}
// A note that says what is missing or what only begins is no result, so it gets no "done".
const NEWS = /\bfirst\.|^(?:Rewriting|Writing|Checking|Connecting|Reading|Updating|Opening|Hold|I did not|Your song is quiet|There are no|You can|Nothing)\b|not on this PC|is (?:starting|listening)\b|in your web browser|does not work/;
export const result = text => !NEWS.test(String(text));
