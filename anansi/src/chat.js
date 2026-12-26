// Reading a chat: whether a reply is still being written, which part of the page is the newest reply, and what in it must not be copied.
// All of this works on plain text that Windows gives for the window. Nothing in a chat is ever taken as an instruction.
var squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
var plain = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
var linesOf = (text) => String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[\u200b\ufeff\ufffc]/g, '').replace(/\s+$/, ''));

// Buttons that chats show while they write, and the one that copies a whole reply.
var STOP = /^(stop|interrupt)( (generating|generation|streaming|response|responding|the response|answering|answer|thinking|reasoning|research|output|message|reply))?( \(.*\))?$|^cancel (response|generation|message)$/i;
var COPY = /^copy( (response|message|answer|reply|text|turn|to clipboard|as markdown))?$/i;
var SENDER = /^send( (message|prompt|reply|now))?$|^submit$/i;
var BUSY_LINE = /^(thinking|searching( the web)?|analy[sz]ing|reading|working|generating|typing|loading|.{1,40} (is|are) typing)\s*(\u2026|\.{2,3})?$/i;
// What screen readers are told between messages, such as "You said:" and "ChatGPT said:".
var MINE = /^you( said| wrote)?\s*:?$/i;
var INLINE = /^(claude|chatgpt|gemini|copilot|grok|perplexity|deepseek|le chat|mistral|meta ai|assistant)\b[^:]{0,20} (said|says|responded|replied): \S/i;
var THEIRS = /^(?!you\b)[\p{L}\p{N}][^:.!?]{0,38}\b(said|says|responded|replied)\s*:?$/iu;
var NOISE = /^(copy|copied!?|edit|share|retry|regenerate|sources|good response|bad response|read aloud|more|more actions|show more|listen|export|rewrite|helpful|not helpful|\d+ ?\/ ?\d+|today|yesterday|just now|now|(a|an|\d+) ?(s|m|h|d|secs?|seconds?|mins?|minutes?|hours?|days?)( ago)?|\d{1,2}:\d{2}( ?[ap]\.?m\.?)?)$/i;

var isWriting = ({ text, buttons = [] }) => buttons.some((b) => STOP.test(squash(b.name))) || linesOf(text).filter((l) => l.trim()).slice(-6).some((l) => BUSY_LINE.test(l.trim()));
var copyButtons = (buttons = []) => buttons.map((b) => squash(b.name)).filter((n) => COPY.test(n));

// The lines that are new since `before`, without what stands below every chat (the text box, small print).
function added(before, now) {
  const a = linesOf(before).filter((l) => l.trim()), b = linesOf(now).filter((l) => l.trim());
  let tail = 0;
  while (tail < a.length && tail < b.length && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const old = a.slice(0, a.length - tail), body = b.slice(0, b.length - tail);
  if (!old.length) return body.length === b.length && a.length ? body.filter((l) => !a.includes(l)) : body;
  let head = 0;
  while (head < old.length && head < body.length && old[head] === body[head]) head++;
  if (head === old.length) return body.slice(head);
  // Something above changed too, such as the list of chats. Find where the old end is now.
  for (let k = Math.min(8, old.length); k >= 1; k--) {
    const end = old.slice(-k);
    if (k === 1 && end[0].trim().length < 12) break;
    for (let i = body.length - k; i >= 0; i--) if (end.every((l, n) => body[i + n] === l)) return body.slice(i + k);
  }
  const known = new Set(a);
  return body.filter((l) => !known.has(l));
}
// The last message on the page, by the names that chats put in front of messages. whose: 'theirs', 'mine' or null without names.
// A reply can hold such a line too, as a story does with "Maria said:", so only the name that answers the person counts.
function lastMessage(text) {
  const all = linesOf(text).map((l) => l.trim());
  const theirs = all.flatMap((l, i) => (THEIRS.test(l) ? [i] : []));
  if (!theirs.length) return lastInline(all);
  const mine = all.findLastIndex((l) => MINE.test(l));
  let name;
  if (mine >= 0) {
    const first = theirs.find((i) => i > mine);
    if (first === undefined) return { whose: 'mine', lines: all.slice(mine + 1) };
    name = all[first];
  } else {
    const count = (i) => theirs.filter((k) => all[k] === all[i]).length;
    name = all[theirs.reduce((best, i) => (count(i) > count(best) ? i : best))];
  }
  return { whose: 'theirs', lines: linesOf(text).slice(all.lastIndexOf(name) + 1) };
}
// Some chats put the beginning of the message behind the name: "Claude responded: The slope is...". Then the message itself follows.
function lastInline(all) {
  const their = all.findLastIndex((l) => INLINE.test(l)), mine = all.findLastIndex((l) => MINE.test(l) || /^you said: \S/i.test(l));
  if (their < 0) return MINE.test(all[mine] || '') ? { whose: 'mine', lines: all.slice(mine + 1) } : { whose: null, lines: [] };
  if (mine > their) return { whose: 'mine', lines: all.slice(mine + 1) };
  const lines = all.slice(their + 1);
  return { whose: 'theirs', lines: lines.some((l) => l && !NOISE.test(l)) ? lines : [all[their].replace(/^[^:]*:\s*/, '')] };
}
// Leaves out the buttons and times around a message. The message itself is never touched.
function trimmed(lines, { below = [], names = [] } = {}) {
  const out = [...lines], foot = new Set(below.map((l) => l.trim())), label = new Set(names.map((n) => squash(n).toLowerCase()).filter(Boolean));
  const noise = (l) => !l.trim() || NOISE.test(l.trim()) || label.has(squash(l).toLowerCase());
  while (out.length && (noise(out.at(-1)) || foot.has(out.at(-1).trim()))) out.pop();
  while (out.length && noise(out[0])) out.shift();
  return out;
}
// What stands under the chat both before and after: the text box and the small print.
function below(before, now) {
  const a = linesOf(before).filter((l) => l.trim()), b = linesOf(now).filter((l) => l.trim());
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n ? b.slice(-n) : [];
}
// The newest reply as it can be read on the page. sure is false when nobody can tell whose words these are.
function newest(before, now, buttons = []) {
  const names = buttons.map((b) => b.name), foot = before === now ? [] : below(before, now).slice(-12);
  const last = lastMessage(now);
  if (last.whose) return { mine: last.whose === 'mine', sure: true, lines: last.whose === 'mine' ? [] : trimmed(last.lines, { below: foot, names }) };
  return { mine: false, sure: false, lines: trimmed(added(before, now), { names }) };
}
// Whether what the chat's own Copy button gave is that reply, and not a piece of code from it or the question.
// sure: the lines are the reply and nothing else. Otherwise the question may stand above it.
function fits(copied, lines, sure = true) {
  const c = plain(String(copied).replace(/\]\([^)\s]*\)/g, ' ').replace(/https?:\/\/\S+/g, ' ')).split(' ').filter(Boolean);
  if (!c.length) return false;
  const words = plain([].concat(lines).join(' ').replace(/https?:\/\/\S+/g, ' ')).split(' ').filter(Boolean);
  if (!words.length) return true;
  const have = new Set(words), got = new Set(c);
  const share = words.filter((w) => got.has(w)).length / words.length;
  if (sure && words.length >= 4 && share >= 0.85) return true; // More than could be read, such as formulas and links.
  if (c.filter((w) => have.has(w)).length / c.length < 0.6) return false;
  // Most of the reply has to be in it. When the question may be there too, the end of the page's new words has to be.
  const part = sure ? words : words.slice(-12);
  return part.filter((w) => got.has(w)).length / part.length >= (sure ? 0.5 : 0.6);
}
// What the person is typing in the chat is not part of the chat yet.
function withoutFields(text, fields = []) {
  const lines = linesOf(text);
  for (const f of fields) {
    const own = linesOf(f).filter((l) => l.trim());
    if (!own.length) continue;
    for (let i = lines.length - 1; i >= 0; i--) {
      let at = i, n = own.length - 1;
      while (at >= 0 && n >= 0 && (lines[at].trim() === own[n].trim() || !lines[at].trim())) { if (lines[at].trim()) n--; at--; }
      if (n < 0) { lines.splice(at + 1, i - at); break; }
    }
  }
  return lines.join('\n');
}

// Passwords, codes and card numbers are left out of anything that is copied from a chat.
var LEFT_OUT = '[left out: looks like a password or code]';
var DULL = /^(required|needed|wrong|incorrect|correct|invalid|missing|empty|input|string|str|text|varchar|none|null|undefined|true|false|your|their|the|that|this|must|should|field|here|optional|hidden|reset|manager|protected|strong|weak|and|or|not|with|from|into)$/i;
var luhn = (n) => { let sum = 0; [...n].reverse().forEach((d, i) => { let v = +d; if (i % 2) { v *= 2; if (v > 9) v -= 9; } sum += v; }); return sum % 10 === 0; };
function withoutSecrets(text) {
  let found = 0;
  const cut = () => { found++; return LEFT_OUT; };
  const out = String(text)
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, cut)
    .replace(/\b(sk|pk|rk|ghp|gho|ghs|github_pat|xox[abposr]|AIza|AKIA|gsk|hf)[-_]?[A-Za-z0-9_-]{16,}\b/g, cut)
    .replace(/\b\d(?:[ -]?\d){12,18}\b/g, (m) => (luhn(m.replace(/\D/g, '')) ? cut() : m))
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, cut)
    .replace(/\b(pass ?word|passcode|pass ?phrase|passwort|pin(?: code| number)?|cvv|cvc|api[ _-]?key|secret(?: key)?|access token)\b(["'*`]*[ \t]*(?::|=|\bis\b)[ \t"'*`]*)([^\s"'*`,;()<>]{3,})/gi, (m, name, mid, value) => {
      const word = value.replace(/[.!?]+$/, '');
      if (DULL.test(word) || /[[({$]|^(process|os|env|self|this|config|req|document)\./.test(value)) return m;
      if (/^\s*is\s*$/i.test(mid.replace(/["'*`]/g, '')) && !/\d|[^\p{L}\p{N}]/u.test(word)) return m;
      return `${name}${mid}${cut()}`;
    })
    .replace(/\b((?:verification|security|sign[ -]?in|log[ -]?in|access|auth\w*|confirmation|one[ -]?time|2fa|sms|your)\s+(?:code|pin|passcode)\b[^\d\n]{0,14})(\d{3}[ -]?\d{3,5}|\d{4,8})\b/gi, (_m, before) => before + cut())
    .replace(/\b(\d{3}[ -]?\d{3}|\d{4,8})\b(?=\s+is (?:your|the)\b[^.\n]{0,40}\b(?:code|pin|passcode)\b)/gi, cut);
  return { text: out, found };
}
// The same page: the same site and address, whatever stands behind the question mark. A chat gets its own address with the first message.
function samePlace(was, now) {
  if (!was || !now) return null;
  let a, b;
  try { a = new URL(was); b = new URL(now); } catch { return was === now; }
  if (a.host !== b.host) return false;
  const path = (u) => u.pathname.replace(/\/u\/\d+(?=\/)/, '').replace(/\/(edit|view|preview)?\/?$/, '');
  if (path(a) === path(b)) return true;
  return isNew(was) && path(b).startsWith(path(a).replace(/\/new$/, ''));
}
// The empty page where a new chat begins.
var isNew = (url) => { try { return /^\/(new|app|chat|chats)?\/?$/.test(new URL(url).pathname); } catch { return false; } };
module.exports = { withoutFields, isWriting, copyButtons, added, lastMessage, trimmed, newest, fits, withoutSecrets, samePlace, isNew, linesOf, plain, squash, STOP, COPY, SENDER, LEFT_OUT };
