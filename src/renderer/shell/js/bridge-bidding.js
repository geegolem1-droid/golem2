// How the bots bid: a plain list of rules, a simple form of Standard American. No AI is asked, and it works offline.
// options() lists what each call would mean right now, best first. A bot makes the first one that fits its own cards.
// The same list tells what the calls of the others mean, also the owner's, so nobody ever looks into another hand.
import { SUIT_NAMES, NT, suitOf, rankOf, partner, side, bid, levelOf, strainOf, isBid, bidder, standing, mayCall } from './bridge-rules.js';
const MAJORS = [3, 2], MINORS = [1, 0], GAME = [4, 4, 3, 3, 2]; // GAME: the level of a game bid is one more than this
const honors = cards => cards.reduce((n, c) => n + Math.max(0, rankOf(c) - 8), 0);

export function weigh(hand) {
  const suits = [0, 1, 2, 3].map(s => hand.filter(c => suitOf(c) === s)), len = suits.map(s => s.length), hcp = honors(hand), long = len.reduce((n, l) => n + Math.max(0, l - 4), 0);
  // With a fit, short suits are worth more than long ones.
  const short = t => len.reduce((n, l, s) => n + (s === t || l > 2 ? 0 : [5, 3, 1][l]), 0);
  return { hcp, len, pts: hcp + long, fit: s => hcp + Math.max(long, len[s] > 2 ? short(s) : 0), balanced: Math.min(...len) >= 2 && len.filter(l => l === 2).length < 2, inSuit: suits.map(honors), stops: s => s === NT || suits[s].some(c => rankOf(c) + suits[s].length >= 13 && rankOf(c) >= 9) };
}
const fits = (o, w) => { const p = o.count === 'hcp' ? w.hcp : o.count === 'fit' ? w.fit(strainOf(o.call)) : w.pts; return p >= o.min && p <= o.max && (!o.balanced || w.balanced) && Object.entries(o.len).every(([s, n]) => w.len[s] >= n) && Object.entries(o.most).every(([s, n]) => w.len[s] <= n) && (!o.ok || o.ok(w)); };
const make = (call, min, max, len = {}, more = {}) => ({ call, min, max, len, most: {}, count: call === 'P' || (isBid(call) && strainOf(call) === NT) ? 'hcp' : 'pts', ...more });
const unknown = () => ({ min: 0, max: 37, len: [0, 0, 0, 0] });

function openings(passed) {
  const o = [make(bid(2, 0), 22, 37, {}, { forcing: true, says: 'very strong, says nothing about clubs' }), make(bid(2, NT), 20, 21, {}, { balanced: true }), make(bid(1, NT), 15, 17, {}, { balanced: true })];
  const one = (s, n, ok) => make(bid(1, s), 12, 21, { [s]: n }, { ok: w => w.hcp >= 10 && (w.pts >= 13 || w.hcp >= 12) && ok(w.len) });
  o.push(one(3, 5, l => l[3] >= l[2] && l[3] >= Math.max(l[0], l[1])), one(2, 5, l => l[2] >= Math.max(l[0], l[1])), one(1, 4, l => l[1] >= l[0]), one(0, 3, l => l[0] > l[1] || l[1] < 4), one(1, 3, () => true));
  if (passed < 3) for (const s of [3, 2, 1, 0]) o.push(make(bid(4, s), 5, 11, { [s]: 8 }), make(bid(3, s), 5, 11, { [s]: 7 }), s > 0 && make(bid(2, s), 6, 11, { [s]: 6 }, { ok: w => w.inSuit[s] >= 3 }));
  return [...o.filter(Boolean), make('P', 0, 12)];
}
// The answer to a partner who opened.
function answer(first, up) {
  const level = levelOf(first), x = strainOf(first), o = [];
  if (first === bid(1, NT)) {
    o.push(make(bid(6, NT), 18, 21), ...MAJORS.map(s => make(bid(4, s), 9, 16, { [s]: 6 })), ...MAJORS.map(s => make(bid(3, s), 10, 37, { [s]: 5 }, { forcing: true })), make(bid(2, 0), 8, 37, {}, { forcing: true, asks: true, ok: w => (w.len[2] === 4 || w.len[3] === 4) && w.hcp <= 17 && Math.min(...w.len) < 4, says: 'asks for a major suit of 4 cards' }), make(bid(4, NT), 16, 17, {}, { says: 'invites to a slam' }), make(bid(3, NT), 10, 15), make(bid(2, NT), 8, 9));
    return [...o, ...[3, 2, 1].map(s => make(bid(2, s), 0, 7, { [s]: 5 }, { says: 'wants to stop here' })), make('P', 0, 9)];
  }
  if (first === bid(2, NT)) return [make(bid(6, NT), 13, 16), ...MAJORS.map(s => make(bid(4, s), 3, 12, { [s]: 6 })), ...MAJORS.map(s => make(bid(3, s), 5, 37, { [s]: 5 }, { forcing: true })), make(bid(3, NT), 4, 12), make('P', 0, 4)];
  if (first === bid(2, 0)) return [...MAJORS.map(s => make(bid(2, s), 8, 37, { [s]: 5 }, { forcing: true })), ...MINORS.map(s => make(bid(3, s), 8, 37, { [s]: 5 }, { forcing: true })), make(bid(2, NT), 8, 37, {}, { forcing: true }), make(bid(2, 1), 0, 7, {}, { forcing: true, says: 'waiting, says nothing about diamonds' }), make('P', 0, 5)];
  if (level > 1) { // partner has a weak hand and a long suit
    const more = level === 2 ? [make(up(x), 5, 14, { [x]: 3 }, { count: 'fit', says: 'keeps the others out' })] : [];
    return [x > 1 && level < 4 && make(bid(4, x), 15, 21, { [x]: 2 }, { count: 'fit' }), level < 4 && make(bid(3, NT), 16, 21, {}, { ok: w => [0, 1, 2, 3].every(s => s === x || w.stops(s)) }), x < 2 && level < 4 && make(bid(5, x), 17, 21, { [x]: 3 }, { count: 'fit' }), ...more, make('P', 0, 16)].filter(Boolean);
  }
  const major = x > 1, need = major ? 3 : x + 4 - (x === 1 ? 1 : 0), news = [3, 2, 1, 0].filter(s => s !== x);
  const raise = (b, min, max) => make(b, min, max, { [x]: need }, { count: 'fit' }), base = up(x);
  // The longest new suit first; with two suits of 4 cards the cheaper one, with two of 5 the higher one.
  const best = s => w => news.every(t => t === s || w.len[t] < w.len[s] || (w.len[t] === w.len[s] && (w.len[s] > 4 ? t < s : up(t) > up(s)))), one = news.filter(s => levelOf(up(s)) === 1), two = news.filter(s => levelOf(up(s)) > 1);
  o.push(...news.map(s => make(up(s) + 5, 18, 37, { [s]: 5 }, { forcing: true, ok: best(s) })));
  if (major) o.push(make(bid(4, x), 13, 16, { [x]: 3 }, { count: 'fit' }), raise(base + 5, 10, 12), raise(base, 6, 9));
  o.push(...one.map(s => make(up(s), 6, 37, { [s]: 4 }, { forcing: true, ok: w => best(s)(w) || (s > 1 && w.pts < 10 && one.every(t => t === s || w.len[t] < 4 || t < 2 || up(t) > up(s) || w.len[t] < w.len[s])) })));
  o.push(make(bid(3, NT), 13, 16, {}, { balanced: true }), make(bid(2, NT), 10, 12, {}, { balanced: true }), ...two.map(s => make(up(s), 10, 37, { [s]: s === 2 ? 5 : 4 }, { forcing: true, ok: best(s) })));
  if (!major) o.push(make(bid(5, x), 17, 21, { [x]: need + 1 }, { count: 'fit' }), raise(base + 5, 10, 16), raise(base, 6, 9));
  o.push(make(up(NT), 6, levelOf(up(NT)) === 1 ? 10 : 12, {}, { ok: w => levelOf(up(NT)) === 1 || w.hcp >= 10 }), raise(base, 6, 12), ...two.map(s => make(up(s), 11, 37, { [s]: 4 }, { forcing: true })), make('P', 0, 6)); return o;
}
// The second bid of the one who opened in a suit, after a new suit or 1NT from partner.
function again(first, reply, up) {
  const x = strainOf(first), y = strainOf(reply), o = [], news = [3, 2, 1, 0].filter(s => s !== x && s !== y), mine = up(x);
  if (y !== NT) o.push(make(y > 1 ? bid(4, y) : up(y) + 10, 19, 21, { [y]: 4 }, { count: 'fit' }), make(up(y) + 5, 16, 18, { [y]: 4 }, { count: 'fit' }), make(up(y), 12, 15, { [y]: 4 }, { count: 'fit' }));
  if (x > 1) o.push(make(bid(4, x), 19, 37, { [x]: 6 }));
  if (y === NT) o.push(make(bid(3, NT), 18, 21, {}, { balanced: true }));
  else o.push(...(levelOf(up(NT)) === 1 ? [make(bid(2, NT), 18, 19, {}, { balanced: true })] : [make(bid(3, NT), 18, 19, {}, { balanced: true })]));
  o.push(...news.map(s => make(up(s) + 5, 19, 21, { [s]: 4 }, { forcing: true })), make(mine + 5, 16, 18, { [x]: 6 }));
  // A higher new suit at the second level takes partner to the third, so it needs a strong hand.
  o.push(...news.filter(s => levelOf(up(s)) === 1).map(s => make(up(s), 12, 18, { [s]: 4 })), ...news.filter(s => levelOf(up(s)) > 1).map(s => make(up(s), s > x ? 16 : 12, 18, { [s]: 4, [x]: x > 1 ? 5 : 4 }, { ok: w => !w.balanced, forcing: s > x || (y !== NT && levelOf(reply) === 2) })), make(mine, 12, 15, { [x]: 6 }));
  if (y !== NT) o.push(make(up(NT), 12, 14, {}, { ok: w => w.balanced || w.len[y] < 2 }), make(up(y), 12, 15, { [y]: 3 }, { count: 'fit' }));
  o.push(make(mine, 12, 18, { [x]: 5 })); return o;
}
// The others opened and nobody on our side has bid.
function compete(theirs, up, last) {
  const x = strainOf(theirs), o = [], free = [3, 2, 1, 0].filter(s => s !== x), low = levelOf(last);
  if (x !== NT && low === 1) o.push(make(up(NT), 15, 18, {}, { balanced: true, ok: w => w.stops(x) && levelOf(up(NT)) === 1 }));
  o.push(make('X', 17, 37, {}, { asks: true, says: 'strong, asks partner to bid', ok: () => x !== NT && low < 4 }));
  for (const s of free) { const b = up(s), n = levelOf(b); if (n < 4) o.push(make(b, n === 1 ? 8 : n === 2 ? 11 : 13, 17, { [s]: n === 3 ? 6 : 5 }, { ok: w => w.inSuit[s] >= (n === 1 ? 3 : 4) && free.every(t => w.len[t] <= w.len[s]) })); if (n < 3) o.push(make(b + 5, 5, 10, { [s]: n === 1 ? 6 : 7 }, { ok: w => w.inSuit[s] >= 3 })); }
  if (x !== NT && low < 4) o.push(make('X', low === 3 ? 14 : 12, 16, Object.fromEntries(free.map(s => [s, 3])), { most: { [x]: 2 }, asks: true, says: 'asks partner to bid the best other suit' }));
  return [...o, make('P', 0, 16)];
}
// Partner overcalled or doubled after the others had opened.
function support(theirs, his, up, forced) {
  const x = strainOf(theirs), o = [], free = [3, 2, 1, 0].filter(s => s !== x);
  if (his === 'X') {
    const best = s => w => free.every(t => t === s || w.len[t] < w.len[s] || (w.len[t] === w.len[s] && t < s));
    o.push(...MAJORS.filter(s => s !== x).map(s => make(bid(4, s), 12, 25, { [s]: 4 }, { ok: w => best(s)(w) || w.len[s] > 4 })), make(bid(3, NT), 13, 25, {}, { ok: w => x !== NT && w.stops(x) }), ...free.filter(s => levelOf(up(s)) < 3).map(s => make(up(s) + 5, 9, 11, { [s]: 4 }, { ok: best(s) })));
    o.push(...free.map(s => make(up(s), 0, 8, { [s]: 4 }, { ok: w => best(s)(w) && (forced || w.pts > 5) })), levelOf(up(NT)) < 3 && make(up(NT), 6, 12, {}, { ok: w => w.stops(x) }), forced && make('P', 6, 25, { [x]: 5 }, { says: 'wants to play against it doubled' }));
    if (forced) o.push(...free.map(s => make(up(s), 0, 25, { [s]: 3 }, { ok: best(s) }))); return [...o.filter(Boolean), make('P', 0, 8)];
  }
  const y = strainOf(his); if (y === NT) return [make(bid(3, NT), 9, 20), ...MAJORS.map(s => make(bid(4, s), 9, 20, { [s]: 6 })), make(bid(2, NT), 8, 8), ...free.map(s => make(bid(2, s), 0, 7, { [s]: 5 }, { says: 'wants to stop here' })), make('P', 0, 8)];
  const b = up(y), n = levelOf(b); if (y > 1) o.push(make(bid(4, y), 14, 25, { [y]: 3 }, { count: 'fit' })); if (n < 3) o.push(make(b + 5, 11, 13, { [y]: 3 }, { count: 'fit' })); if (n < 4) o.push(make(b, n === 2 ? 6 : 9, n === 2 ? 10 : 13, { [y]: 3 }, { count: 'fit' }));
  if (x !== NT) o.push(make(bid(3, NT), 15, 25, {}, { ok: w => w.stops(x) }), levelOf(up(NT)) < 3 && make(up(NT), 9, 14, {}, { ok: w => w.stops(x) }));
  return [...o.filter(Boolean), ...free.filter(s => s !== y && levelOf(up(s)) < 3).map(s => make(up(s), 10, 25, { [s]: 5 }, { ok: w => w.inSuit[s] >= 4 })), make('P', 0, 14)];
}
// Later on: add the own points to what partner has shown, and find the right height and suit.
function later(ctx, s, up) {
  const me = ctx.info[s.turn], p = ctx.info[partner(s.turn)], his = ctx.notes.at(-2), ours = s.last !== null && side(s.by) === side(s.turn), level = s.last === null ? 0 : levelOf(s.last), strain = s.last === null ? -1 : strainOf(s.last), o = [];
  const must = ours && s.by === partner(s.turn) && !!his?.forcing, invited = ours && s.by === partner(s.turn) && !!his?.invites, mid = invited ? Math.min(p.max, p.min + 1) : p.min, need = t => Math.max(2, 8 - p.len[t]), inGame = ours && (level > GAME[strain] || (level === 3 && strain === NT));
  const suits = [...MAJORS, ...MINORS].filter(t => need(t) < 7), fit = (t, b, total, max, more) => make(b, Math.max(0, total), max, { [t]: need(t) }, { count: 'fit', ...more });
  // Asked for a major suit after 1NT: this answer is about cards, not points.
  if (must && his.asks && ctx.calls.at(-2) === bid(2, 0)) return [make(bid(2, 2), 0, 37, { 2: 4 }), make(bid(2, 3), 0, 37, { 3: 4 }), make(bid(2, 1), 0, 37, {}, { says: 'has no major suit of 4 cards' })];
  if (ours && ctx.calls.at(-2) === bid(4, NT)) o.push(make(bid(6, NT), 33 - mid, 37));
  if (level < 6) { for (const t of suits) o.push(fit(t, bid(6, t), 34 - mid, 37, { ok: w => w.hcp >= 30 - mid })); o.push(make(bid(6, NT), 33 - mid, 37)); }
  if (!inGame) {
    for (const t of MAJORS.filter(t => suits.includes(t))) o.push(fit(t, bid(4, t), 26 - mid, 33 - mid)); o.push(make(bid(3, NT), 25 - mid, 33 - mid, {}, { ok: w => s.last === null || ours || w.stops(strain) || strain === NT })); for (const t of MINORS.filter(t => suits.includes(t))) o.push(fit(t, bid(5, t), 28 - mid, 33 - mid));
    if (!invited && p.max < 30) { const from = Math.max(25 - p.max, 23 - p.min); for (const t of MAJORS.filter(t => suits.includes(t))) if (up(t) <= bid(3, t)) o.push(fit(t, bid(3, t), from, 24 - p.min, { invites: true })); if (up(NT) === bid(2, NT)) o.push(make(bid(2, NT), from, 24 - p.min, {}, { invites: true })); }
  }
  if (!ours && s.last !== null) { // the others are winning the bidding
    for (const t of suits) { const b = up(t), n = levelOf(b); if (n < 3) o.push(fit(t, b, 19 - p.min, 37)); else if (n === 3) o.push(make(b, Math.max(0, 21 - p.min), 37, { [t]: Math.max(2, 9 - p.len[t]) }, { count: 'fit' })); }
    if (!s.doubled) o.push(make('X', Math.max(8, 25 - p.min), 37, {}, { says: 'thinks they are too high', ok: w => level > 2 && w.hcp >= 25 - p.min && (strain === NT || w.len[strain] > 3 || (level > 3 && w.len[strain] > 2)) }));
  }
  if (must) {
    for (const t of [3, 2, 1, 0]) if (me.len[t] && p.len[t] < 4 && levelOf(up(t)) < 4) o.push(make(up(t), 0, 37, { [t]: Math.max(6, me.len[t] + 1) }));
    for (const t of suits) if (up(t) <= bid(4, t)) o.push(fit(t, up(t), 0, 37)); for (const t of [3, 2, 1, 0]) if (!me.len[t] && !p.len[t] && levelOf(up(t)) < 3) o.push(make(up(t), 0, 37, { [t]: 5 }));
    // Better a suit of partner's than no trump at a great height.
    if (levelOf(up(NT)) > 3) for (const t of [3, 2, 1, 0]) if (p.len[t] >= 4) o.push(make(up(t), 0, 37, { [t]: 2 }));
    o.push(make(up(NT), 0, 37)); return o.map(x => ({ ...x, max: Math.max(x.max, x.min) }));
  }
  // First a double, then a suit of its own: that shows a strong hand.
  const own = ctx.calls.filter((c, i) => bidder(ctx.dealer, i) === s.turn && c !== 'P');
  if (ours && !inGame && own.length === 1 && own[0] === 'X') for (const t of [3, 2, 1, 0]) if (t !== strain && levelOf(up(t)) < 4) o.push(make(up(t), 17, 37, { [t]: 5 }, { ok: w => w.len[t] >= Math.max(...w.len) }));
  // Stay low: go back to the suit that fits better.
  if (ours && !inGame && s.by !== s.turn && strain !== NT) for (const t of suits) if (t !== strain && p.len[t] >= 4 && levelOf(up(t)) <= Math.max(2, level)) o.push(make(up(t), 0, 37, { [t]: need(t) - (p.len[t] >= 5 ? 1 : 0) }, { ok: w => w.len[t] + p.len[t] > w.len[strain] + p.len[strain], says: 'prefers this suit' }));
  if (ours && s.by !== s.turn && !inGame && level < 3) for (const t of [3, 2]) if (up(t) <= bid(2, t) && t !== strain) o.push(make(up(t), 0, 24 - p.min, { [t]: 6 }, { says: 'wants to stop here' }));
  o.push(make('P', 0, 37)); return o;
}
// What every sensible call would mean now, best first. Only what everybody at the table knows goes in.
function options(ctx) {
  const s = standing(ctx), me = s.turn, pa = partner(me), up = strain => s.last === null ? bid(1, strain) : s.last + 1 + (strain - strainOf(s.last + 1) + 5) % 5;
  const acts = ctx.calls.map((call, i) => ({ call, seat: bidder(ctx.dealer, i) })).filter(a => a.call !== 'P'), mine = acts.filter(a => a.seat === me), his = acts.filter(a => a.seat === pa), first = acts[0]; let o;
  if (!first) o = openings(ctx.calls.length);
  else if (!mine.length && his.length === 1 && first.seat === pa) o = answer(first.call, up);
  else if (mine.length === 1 && first.seat === me && his.length === 1 && s.by === pa && levelOf(first.call) === 1 && strainOf(first.call) !== NT && isBid(his[0].call) && strainOf(his[0].call) !== strainOf(first.call) && his[0].call < bid(2, NT) && ctx.notes.at(-2) && (ctx.notes.at(-2).forcing || his[0].call === bid(1, NT)) && ctx.info[pa].min < 17) o = [...again(first.call, his[0].call, up), ...(his[0].call === bid(1, NT) ? [make('P', 12, 17)] : []), ...later(ctx, s, up)];
  else if (first.call === bid(2, 0) && first.seat === me && mine.length === 1 && s.last === bid(2, 1)) o = [make(bid(2, NT), 22, 24, {}, { balanced: true }), ...MAJORS.map(t => make(bid(2, t), 22, 37, { [t]: 5 }, { forcing: true, ok: w => w.len[t] >= Math.max(...w.len) })), ...MINORS.map(t => make(bid(3, t), 22, 37, { [t]: 5 }, { forcing: true })), make(bid(3, NT), 22, 37)];
  else if (!mine.length && !his.length) o = compete(first.call, up, s.last);
  else if (!mine.length && his.length === 1 && side(first.seat) !== side(me) && (his[0].call === 'X' || isBid(his[0].call))) o = support(first.call, his[0].call, up, his[0].call === 'X' && s.doubled === 1 && ctx.calls.at(-1) === 'P');
  else o = later(ctx, s, up);
  return o.filter(x => x.min <= x.max && mayCall(ctx, x.call));
}
// What a call says that is not in the list: the owner may bid as they like.
function plain(ctx, call) {
  const s = standing(ctx), p = ctx.info[partner(s.turn)], opened = s.last !== null; if (call === 'P') return make('P', 0, opened ? 37 : 12); if (!isBid(call)) return make(call, 10, 37);
  const n = levelOf(call), t = strainOf(call), min = Math.max(opened || n < 2 ? 6 : 5, [0, 6, 10, 11, 12, 14, 16, 18][n] - Math.floor(p.min / 3)); return t === NT ? make(call, Math.max(min, 6), 37) : make(call, min, 37, { [t]: p.len[t] >= 4 ? 3 : opened ? 5 : 4 });
}
// Goes through the bidding call by call and keeps what each seat has told so far.
export function listen({ dealer, calls }) {
  let ctx = { dealer, calls: [], notes: [], info: [0, 1, 2, 3].map(unknown) };
  for (const call of calls) {
    const seat = bidder(dealer, ctx.calls.length), same = options(ctx).filter(o => o.call === call), note = same.length ? { ...same[0], min: Math.min(...same.map(o => o.min)), max: Math.max(...same.map(o => o.max)), len: Object.fromEntries([0, 1, 2, 3].map(t => [t, Math.min(...same.map(o => o.len[t] || 0))]).filter(x => x[1])), balanced: same.every(o => o.balanced) } : plain(ctx, call);
    const old = ctx.info[seat], min = Math.max(old.min, note.min), max = Math.min(old.max, note.max), fine = min <= max; const now = { min: fine ? min : note.min, max: fine ? max : Math.max(note.min, note.max), len: old.len.map((l, t) => Math.max(l, note.len[t] || 0, note.balanced || (isBid(call) && strainOf(call) === NT) ? 2 : 0)) };
    ctx = { dealer, calls: [...ctx.calls, call], notes: [...ctx.notes, note], info: ctx.info.map((x, i) => i === seat ? now : x) };
  }
  return ctx;
}
export const infoOf = auction => listen(auction).info;
export function chooseCall(auction, hand) { const w = weigh(hand); return options(listen(auction)).find(o => fits(o, w))?.call ?? 'P'; }

// In words, for the owner: "15 to 17 points, balanced".
export function explain(note) {
  if (!note) return ''; const { min, max } = note, out = [];
  if (min > 0 || max < 37) out.push(max >= 30 ? `${min} or more points` : min <= 0 ? `at most ${max} points` : min === max ? `${min} points` : `${min} to ${max} points`);
  for (const [t, n] of Object.entries(note.len).reverse()) out.push(`${n} or more ${SUIT_NAMES[t]}`); if (note.balanced) out.push('balanced'); if (note.says) out.push(note.says); if (note.invites) out.push('partner may bid on to a game'); if (note.forcing) out.push('partner must answer');
  return out.join(', ') || (note.call === 'P' ? 'nothing to add' : 'no special meaning');
}
