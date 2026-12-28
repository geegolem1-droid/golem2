// Sums for typing in a Doc or on a slide: what changed between two texts, and what that change means once somebody else wrote there too.
// Nothing here touches the window or Google, so all of it can be tested by itself.
const half = (s, i) => i > 0 && i < s.length && /[\ud800-\udbff]/.test(s[i - 1]) && /[\udc00-\udfff]/.test(s[i]); // never between the two halves of an emoji
// The one stretch that differs: letters from..to of `a` become `text`. Null when both are the same.
export function stretch(a, b) {
  if (a === b) return null; let i = 0; const most = Math.min(a.length, b.length); while (i < most && a[i] === b[i]) i++; while (half(a, i) || half(b, i)) i--;
  let n = 0; while (n < most - i && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; while (n > 0 && (half(a, a.length - n) || half(b, b.length - n))) n--; return { from: i, to: a.length - n, text: b.slice(i, b.length - n) };
}
// Every stretch that differs, line by line where the lines still fit together. So two small changes far apart do not write over all that lies between.
export function changes(a, b) {
  if (a === b) return []; const x = a.split('\n'), y = b.split('\n'); let top = 0, end = 0; while (top < x.length && top < y.length && x[top] === y[top]) top++; while (end < x.length - top && end < y.length - top && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
  if (x.length !== y.length) { const one = stretch(a, b); return one ? [one] : []; }
  let at = x.slice(0, top).reduce((n, l) => n + l.length + 1, 0); const out = []; for (let i = top; i < x.length - end; i++) { const d = stretch(x[i], y[i]); if (d) out.push({ from: at + d.from, to: at + d.to, text: d.text }); at += x[i].length + 1; } return out;
}
export const apply = (a, list) => [...list].sort((p, q) => q.from - p.from).reduce((t, c) => t.slice(0, c.from) + c.text + t.slice(c.to), a);
// `list` was made for `was`, and the text is `now` instead. Moves each change to its new place. Where both touched the same words, the owner's go right after the other's and nothing is taken away.
export function moved(list, was, now) {
  const d = stretch(was, now); if (!d) return list; const by = d.text.length - (d.to - d.from);
  return list.map(c => c.to < d.from || (c.to === d.from && d.from !== d.to) ? c : c.from > d.to || (c.from === d.to && d.from !== d.to) || (c.from === d.to && c.from !== c.to) ? { ...c, from: c.from + by, to: c.to + by } : c.to <= d.from ? c : { from: d.from + d.text.length, to: d.from + d.text.length, text: c.text }).filter(c => c.text || c.to > c.from);
}
// Where a place in the old text is in the new one, for the caret.
export function follow(at, was, now) { const d = stretch(was, now); if (!d || at <= d.from) return at; if (at >= d.to) return at + d.text.length - (d.to - d.from); return Math.min(at, d.from + d.text.length); }
// Tab-separated text, as Sheets and Excel copy it. A cell with a tab, a line break or a quote stands in quotes.
export function toTable(text) {
  const rows = [[]]; let cell = '', on = false, i = 0; const t = String(text).replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (; i < t.length; i++) { const c = t[i]; if (on) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else on = false; } else cell += c; } else if (c === '"' && cell === '' && /"(?=[\t\n]|$)/.test(t.slice(i + 1))) on = true; else if (c === '\t') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); } else cell += c; }
  rows.at(-1).push(cell); const wide = Math.max(...rows.map(r => r.length)); return rows.map(r => [...r, ...Array(wide - r.length).fill('')]);
}
export const fromTable = rows => rows.map(r => r.map(c => /[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join('\t')).join('\n');
