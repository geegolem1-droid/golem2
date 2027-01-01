// Finds one thing in Golem by the name somebody said out loud. It never picks between two that fit equally well: then High John asks.
const FILLER = new Set('a an the my me our to of for on in at is it that this please open show go golem page pages screen tab called named one make change turn set find see le la les mon ma'.split(' '));
const KINDS = { page: ['Page', 'Settings page'], setting: ['Setting', 'Settings page'], chat: ['Chat'], assignment: ['Assignment'], project: ['Project'], agent: ['Agent'], locker: ['Locker'], 'group chat': ['Group chat'], email: ['Email'], event: ['Event'], 'mail folder': ['Mail folder'], creation: ['Creation'], automation: ['Automation'], research: ['Research'], note: ['Note'], college: ['College'], class: ['Class'], plugin: ['Plugin', 'Skill'] };
// Between two with exactly the same name: a page of the menu comes before what is on it.
const FIRST = ['Page', 'Settings page', 'Agent', 'Setting'];
export const split = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/wi-fi/g, 'wifi').replace(/colour/g, 'color').split(/[^a-z0-9]+/).filter(Boolean);
// One letter more, less or different, so that a word the microphone got slightly wrong is still found.
function near(a, b) { if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false; let i = 0, j = 0, off = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++off > 1) return false; if (a.length >= b.length) i++; if (b.length >= a.length) j++; } return off + (a.length - i) + (b.length - j) <= 1; }
const like = (x, w) => x === w ? 1 : w.length > 2 && x.startsWith(w) || x.length > 3 && w.startsWith(x) && w.length - x.length < 3 ? 0.8 : near(x, w) ? 0.6 : 0, best = (list, w) => list.reduce((m, x) => Math.max(m, like(x, w)), 0);
function score(x, q, real) {
  const name = split(x.label), words = split(x.words), short = name.filter(w => !FILLER.has(w)); if (name.join(' ') === q.join(' ') || (short.length && short.join(' ') === real.join(' '))) return 100;
  const hit = real.map(w => best(name, w)), all = hit.reduce((a, b) => a + b, 0) / real.length; if (hit.every(n => n > 0)) return 60 * all + 10 * Math.min(1, real.length / Math.max(1, short.length)); // every word is in its name
  const wide = real.map((w, i) => Math.max(hit[i], 0.65 * best(words, w))), sum = wide.reduce((a, b) => a + b, 0) / real.length; return wide.every(n => n > 0) ? 40 * sum : hit.some(n => n > 0) && all >= 0.5 ? 20 * all : hit.some(n => n > 0.7) ? 8 * all : 0;
}
// { one } when it is clear, { many } when somebody has to choose, else { near }: the closest there are.
export function pick(rows, name, kind = '') {
  const q = split(name), real = q.filter(w => !FILLER.has(w)), kinds = KINDS[kind]; if (!real.length) real.push(...q); if (!real.length) return { near: [] };
  // "The browser settings" means the page of that name in Systems, however many single settings have the word in their name too.
  if (real.length > 1 && /^settings?$/.test(real.at(-1)) && (!kinds || kinds.includes('Settings page'))) { const rest = real.slice(0, -1).join(' '), own = rows.filter(x => x.kind === 'Settings page' && split(x.label).filter(w => !FILLER.has(w)).join(' ') === rest); if (own.length === 1) return { one: own[0] }; }
  const seen = new Set(), found = rows.filter(x => !kinds || kinds.includes(x.kind)).map(x => { const n = score(x, q, real); return { x, n: n && n + (x.lift || 0) }; }).filter(r => r.n > 4).sort((a, b) => b.n - a.n).filter(({ x }) => { const k = x.to || x.kind + x.label; if (seen.has(k)) return false; seen.add(k); return true; }), top = found[0]; if (!top) return kind ? pick(rows, name) : { near: [] };
  const same = found.filter(r => r.n >= 100); if (same.length) { for (const k of FIRST) { const f = same.filter(r => r.x.kind === k); if (f.length === 1) return { one: f[0].x }; if (f.length) break; } return same.length === 1 ? { one: same[0].x } : { many: same.slice(0, 6).map(r => r.x) }; }
  if (top.n < 24) return kind && !kinds.includes('Page') && top.n < 12 ? pick(rows, name) : { near: found.slice(0, 5).map(r => r.x) }; const close = found.filter(r => top.n - r.n < 7); return close.length === 1 ? { one: top.x } : { many: close.slice(0, 6).map(r => r.x) };
}
