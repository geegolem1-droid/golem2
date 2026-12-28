'use strict';
// The small scripts that look at the page of the open tab and fill it in. They run in a world of their own, so the scripts of the page neither see
// nor change them, and only in the page itself: a frame inside it is never looked at, whichever website it comes from.
const WORLD = 7303;
const LIB = `
  const all = (sel, root = document) => { const out = [...root.querySelectorAll(sel)]; for (const e of root.querySelectorAll('*')) if (e.shadowRoot) out.push(...all(sel, e.shadowRoot)); return out; };
  const clear = e => { let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement || n.getRootNode().host) o *= +getComputedStyle(n).opacity; return o; };
  // Something the owner can see: large enough, not see-through, on the page, and with nothing lying over it.
  const shows = e => {
    if (!e.isConnected || e.disabled || e.readOnly || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false; let r = e.getBoundingClientRect(); if (r.width < 20 || r.height < 10 || clear(e) < 0.4) return false;
    if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) { e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); r = e.getBoundingClientRect(); } const x = r.left + Math.min(r.width / 2, 60), y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    const top = e.getRootNode().elementFromPoint(x, y); if (!top) return false; if (top === e || e.contains(top)) return true; const l = top.closest?.('label'); if (l && (l.control === e || l.contains(e))) return true; const t = top.getBoundingClientRect(); return top.contains(e) && t.width < r.width * 3 && t.height < r.height * 4;
  };
  const auto = e => (e.getAttribute('autocomplete') || '').toLowerCase(), called = e => [e.name, e.id, e.placeholder, e.getAttribute('aria-label'), auto(e), ...[...(e.labels || [])].map(l => l.textContent)].join(' ').toLowerCase().replace(/(post(al)?|zip|area|country)[ _-]?code/g, 'postcode');
  const CODE = /one-time|otp|2fa|mfa|verification|\\bcode\\b|\\bpin\\b|cvc|cvv|security code|card/, NAME = /user|e-?mail|log-?in|sign-?in|account|identifier|phone|\\bid\\b/;
  const words = () => { const seen = all('input[type=password]').filter(e => !/new-password|one-time/.test(auto(e)) && !CODE.test(called(e))).filter(shows), now = seen.filter(e => /current-password/.test(auto(e))); return now.length === 1 ? now : seen; };
  const names = word => { const seen = all('input', word?.form || document).filter(e => ['text', 'email', 'tel', ''].includes(e.getAttribute('type') || '')).filter(e => !CODE.test(called(e)) && !/search|coupon/.test(called(e) + ' ' + (e.getAttribute('role') || ''))).filter(shows), sure = seen.filter(e => /username|email|webauthn/.test(auto(e)) || e.type === 'email' || NAME.test(called(e))); if (!word) return sure[0]; const before = seen.filter(e => e.compareDocumentPosition(word) & 4); return sure.filter(e => before.includes(e)).at(-1) || before.at(-1); };
  const goes = e => { try { return e?.form ? new URL(e.form.getAttribute('action') || location.href, location.href) : new URL(location.href); } catch { return new URL(location.href); } };
  const put = (e, v) => { e.focus(); Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' })); e.dispatchEvent(new Event('change', { bubbles: true })); };`;
// What there is to fill in, without touching it. several: a page to make or change a password.
const LOOK = `(() => { ${LIB}
  const w = words(), one = w.length === 1 ? w[0] : null, n = names(one), at = document.activeElement, field = at && at !== document.body && at.matches?.('input,textarea') && !['password', 'checkbox', 'radio', 'button', 'submit', 'file', 'hidden'].includes(at.type) && !CODE.test(called(at)) ? { name: (at.name || at.id || '').slice(0, 80), label: ((at.labels?.[0]?.textContent || at.getAttribute('aria-label') || at.placeholder || at.name || '')).trim().replace(/\\s+/g, ' ').slice(0, 60) } : null;
  return { site: location.origin, several: w.length > 1, password: !!one, name: !!n, plain: location.protocol !== 'https:' || goes(one || n).protocol !== 'https:', field, typing: !!at && (at.isContentEditable || !!field) };
})()`;
// v: { site, user, password }. The page has to be the right one at this very moment.
const fill = v => `(() => { ${LIB}
  const v = ${JSON.stringify(v)}; if (location.origin !== v.site || window !== window.top) return { moved: true }; const w = words(); if (w.length > 1) return { several: true }; const n = names(w[0]), out = { user: false, password: false };
  if (n && v.user) { put(n, v.user); out.user = true; } if (w[0] && shows(w[0])) { put(w[0], v.password); out.password = true; } return out;
})()`;
// The owner's name, address and phone, into the fields that ask for them. Only empty ones, and never a card, a code or a password.
const details = v => `(() => { ${LIB}
  const v = ${JSON.stringify(v)}; if (location.origin !== v.site || window !== window.top) return { moved: true };
  const WANT = [['email', /^email$/, /e-?mail/], ['tel', /^tel/, /phone|mobile/], ['given-name', /^given-name$/, /first.?name|given/], ['family-name', /^family-name$/, /last.?name|surname|family/], ['organization', /^organization$/, /company|organi[sz]ation/], ['address-line2', /^address-line2$/, /address.?(line)?.?2|apartment|\\bapt\\b|suite/], ['address-line1', /^(address-line1|street-address)$/, /address|street/], ['address-level2', /^address-level2$/, /city|town/], ['address-level1', /^address-level1$/, /state|province|region/], ['postal-code', /^postal-code$/, /zip|postal|postcode/], ['country', /^country/, /country/], ['name', /^name$/, /full.?name|your.?name|^name\\b/]];
  let done = 0; for (const e of all('input,select,textarea')) {
    if (['password', 'checkbox', 'radio', 'button', 'submit', 'file', 'hidden', 'search'].includes(e.type) || (e.value && e.tagName !== 'SELECT') || /^cc-/.test(auto(e)) || CODE.test(called(e))) continue; const kind = auto(e).split(/\\s+/).at(-1), hit = WANT.find(w => kind && kind !== 'on' && kind !== 'off' ? w[1].test(kind) : w[2].test(called(e))), value = hit && v.values[hit[0]]; if (!value || !shows(e)) continue;
    if (e.tagName !== 'SELECT') { put(e, value); done++; continue; } const o = [...e.options].find(x => [x.value, x.textContent.trim()].some(t => t.toLowerCase() === value.toLowerCase())); if (o && !o.selected) { e.value = o.value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); done++; }
  } return { done };
})()`;
module.exports = { WORLD, LOOK, fill, details };
