// Ctrl+Shift+L freezes Golem: you can still go through the menus and scroll, and everything else does nothing until the PIN is given.
// This holds back every click and key before a page sees it. src/main/core/frozen.cjs holds back the rest. What may be pressed carries data-go.
import { h, icon, call, dialog, $ } from './lib.js';
import { state, emit } from './state.js';
export const frozen = () => !!state.sentry?.frozen && !state.locked;
const MOVE = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Tab', 'Shift', 'Control', 'Alt', 'Meta']);
const own = t => !!t?.closest?.('dialog.unfreeze'), free = t => own(t) || !!t?.closest?.('[data-go]'), field = t => !!t?.closest?.('input, textarea, select, [contenteditable], [role="slider"], video, audio');
const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
let last = 0; const nudge = () => { const n = $('.frozen-note'); if (!n || Date.now() - last < 400) return; last = Date.now(); n.classList.remove('nudge'); void n.offsetWidth; n.classList.add('nudge'); };
for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'dragstart', 'dragover', 'drop', 'paste', 'cut', 'beforeinput', 'input', 'change', 'submit', 'toggle']) addEventListener(type, e => {
  if (!frozen() || !e.isTrusted || free(e.target)) return; if (['pointerdown', 'dragover', 'input', 'toggle'].includes(type)) { e.stopImmediatePropagation(); return; } stop(e); if (type === 'mousedown') nudge();
}, true);
for (const type of ['keydown', 'keyup', 'keypress']) addEventListener(type, e => {
  if (!frozen() || own(e.target)) return; const c = e.ctrlKey || e.metaKey, k = e.key;
  if (free(e.target) && !c && [' ', 'Enter'].includes(k)) return; if (type === 'keydown' && ((c && !e.altKey && k.toLowerCase() === 'b') || (e.altKey && !c && ['ArrowLeft', 'ArrowRight'].includes(k)))) return; // the menu, back and forward
  if (!c && !e.altKey && !field(e.target)) { if (MOVE.has(k)) return; if (k === ' ' && !e.target.closest?.('button, a, summary')) return; } else if (k === 'Tab' && !c) return; stop(e); if (type === 'keydown' && !MOVE.has(k)) nudge();
}, true);
// A creation runs in a frame of its own and would take the keyboard along.
addEventListener('blur', () => { if (frozen()) setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') document.activeElement.blur(); }); });
addEventListener('golem-frozen', nudge);

export const note = () => h('button.status.frozen-note', { 'data-go': '', title: 'Golem is frozen: you can look around and scroll. Press here or Ctrl+Shift+L to unfreeze it.', onclick: unfreeze }, icon('lock', 15), h('span', 'Frozen'), h('span.how', 'Ctrl+Shift+L to unfreeze'));
export async function unfreeze() {
  if (!frozen() || $('dialog.unfreeze')) return; const pin = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'PIN', 'aria-label': 'PIN', maxLength: 24 }), msg = h('p.badtext', { role: 'alert' });
  const go = async () => { try { if (await call('sentry:unlock', { pin: pin.value })) return true; msg.textContent = 'That is not the PIN.'; } catch (e) { msg.textContent = e.message; } pin.value = ''; pin.focus(); return undefined; }; pin.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('dialog.unfreeze .btn.primary')?.click(); } };
  await dialog({ title: 'Unfreeze Golem', body: [h('p.muted.small', 'Type your PIN. Until then you can look around and scroll.'), pin, msg], actions: [{ label: 'Stay frozen', value: null }, { label: 'Unfreeze', primary: true, value: go }], onopen: d => { d.classList.add('unfreeze'); pin.focus(); } });
}
// Everything that was open closes, and whoever was typing leaves the field, so that nothing half done is lost.
export function frost() { const on = frozen(), was = document.documentElement.classList.contains('frozen'); if (on === was) return; if (on) { if (document.activeElement !== document.body) document.activeElement?.blur(); document.querySelectorAll('dialog').forEach(d => d.close()); $('.popmenu')?.remove(); } else document.querySelector('dialog.unfreeze')?.close(); document.documentElement.classList.toggle('frozen', on); emit('frozen', on); }
