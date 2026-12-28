'use strict';
// Fixing something that was made: which creation is meant, what an agent hears when its change could not be saved, and checks that need no AI.
const { clip } = require('../core/util.cjs');
const TRIES = 3; // how often a change that could not be saved is asked for again, before Golem keeps the version it has
const BROKEN = /\b(fix|repair|broken|bugs?|errors?|problems?|crash\w*|does ?n[o']?t work|not working)\b/i;
const GAME_3D = /golem3d\.js/i;
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Which creation a message wants repaired. Gid Bot names its id, the button at a page and the owner name its title.
// Only things from this chat or its project count, so a name in a text cannot reach anything else.
function target(creations, chat, text) {
  if (!creations || !BROKEN.test(text)) return null; const mine = creations.list({ hidden: true }).filter(c => c.chatId === chat.id || (chat.project && c.project === chat.project)); if (!mine.length) return null; // the newest comes first
  const id = /\((cr[\w-]+)\) did not pass its test/.exec(text)?.[1]; if (id) return mine.find(c => c.id === id) || null;
  const task = /Your task: ([\s\S]*)/.exec(text)?.[1] || text; for (const [, title] of task.matchAll(/["\u201c]([^"\u201c\u201d\n]{1,100})["\u201d]/g)) { const c = mine.find(x => same(x.title, title)); if (c) return c; } return null;
}
// The same thing made again in a project is its next version, not a second copy that has to be repaired as well.
const twin = (creations, { title, kind, project }) => project && ['page', 'picture', 'code'].includes(kind) ? creations.list().find(c => c.project === project && c.kind === kind && same(c.title, title)) || null : null;
// What is asked after a change that was not saved. miss: how many times that happened already.
const again = (miss, why) => `Your last change was NOT saved, and the text above is still exactly what is in it. Why: ${clip(why, 300)}\n${miss < 2 ? 'Call change_creation again. Copy every "find" letter for letter out of the text above, as one short piece that is in it only once.' : 'Do not use edits this time. Call change_creation with "content": the complete new text from the first line to the last, with everything repaired.'}\n`;
const cutOff = 'The answer was cut off before it was complete, so nothing was saved. Make it shorter: less text, fewer extras, small functions. Or change only the parts that are wrong, with edits.';

// ---- checks without an AI ----
// Used when no model wrote any, which is always so offline. They only say what is sure: something throws, or a game stands still.
const WATCH = 'const bad = []; addEventListener("error", e => bad.push(e.message)); addEventListener("unhandledrejection", e => bad.push(String(e.reason && e.reason.message || e.reason)));';
const PRESS_ALL = `for (const b of $$('button, [role=button], input[type=button]').slice(0, 12)) { if (b.isConnected && !b.disabled) { b.click(); await wait(60); } }`;
const KEYS = { ' ': 'Space', Spacebar: 'Space', w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', r: 'KeyR', p: 'KeyP' };
function basics(code) {
  const out = [], buttons = /<button|role=["']?button|type=["']?button|createElement\(\s*['"`]button/i.test(code), keyed = /keydown|keyup|keypress/i.test(code), all = ['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'w', 'a', 's', 'd'];
  const press = `for (const k of ${JSON.stringify(all)}) { const o = { key: k, code: ${JSON.stringify(KEYS)}[k] || k, bubbles: true, cancelable: true }, at = document.activeElement || document.body; at.dispatchEvent(new KeyboardEvent('keydown', o)); await wait(90); at.dispatchEvent(new KeyboardEvent('keyup', o)); }`;
  if (buttons) out.push({ name: 'Every button can be pressed without an error', script: `${WATCH} ${PRESS_ALL} await wait(200); return bad.length ? bad[0] : true;`, after: '' });
  if (keyed) out.push({ name: 'The keys work without an error', script: `${WATCH} const b = $$('button').find(x => /start|play|begin|go/i.test(x.textContent)); if (b) b.click(); ${press} await wait(200); return bad.length ? bad[0] : true;`, after: '' });
  // Only for a game that draws on a flat canvas by the clock. What a 3D canvas shows cannot be read back, and a board game may stand still.
  if (keyed && /requestAnimationFrame|setInterval/.test(code) && /getContext\(\s*['"`]2d/.test(code) && !/webgl/i.test(code) && !GAME_3D.test(code)) out.push({ name: 'The game moves when it is played', script: `const c = $$('canvas').sort((x, y) => y.width * y.height - x.width * x.height)[0]; if (!c) return 'There is no canvas in the page'; const look = () => c.toDataURL(), seen = new Set([look()]); const b = $$('button').find(x => /start|play|begin|go/i.test(x.textContent)); if (b) b.click(); else c.click(); await wait(200); seen.add(look()); ${press.replace('await wait(90);', 'await wait(90); seen.add(look());')} return seen.size > 1 ? true : 'nothing in the picture changes, whatever is pressed';`, after: '' });
  return out;
}
module.exports = { TRIES, GAME_3D, target, twin, again, cutOff, basics };
