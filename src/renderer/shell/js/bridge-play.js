// How the bots play their cards. No AI: a bot deals out the cards it cannot see many times, in ways that fit the bidding
// and the play so far, tries each of its cards against them and takes the one that did best.
// view() is all a bot gets: its own cards, the dummy, and what has happened on the table. It never gets the hidden hands.
import { NT, suitOf, rankOf, partner, side, left, mayPlay, beats, winner, dummyOf, dummyOpen, decides, auctionOf, shuffle } from './bridge-rules.js';
import { infoOf } from './bridge-bidding.js';
const HAND = 0x1fff, high = m => 31 - Math.clz32(m), low = m => high(m & -m), bits = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };

export function view(g) {
  const me = decides(g), dummy = dummyOpen(g) ? dummyOf(g) : -1;
  return { me, turn: g.turn, dummy, contract: g.contract, tricks: g.tricks, trick: g.trick, won: g.won, info: infoOf(auctionOf(g)), known: g.hands.map((h, s) => s === me || s === dummy ? [...h] : null), left: g.hands.map(h => h.length) };
}
// Cards that nobody at the seat has seen, and the suits each player is known to be out of.
function unseen(v) {
  const played = [...v.tricks, v.trick].flat(), gone = new Set([...played.map(p => p.card), ...v.known.flatMap(h => h || [])]), out = [0, 1, 2, 3].map(() => new Set());
  for (const t of [...v.tricks, v.trick]) for (const p of t.slice(1)) if (suitOf(p.card) !== suitOf(t[0].card)) out[p.seat].add(suitOf(t[0].card));
  return { cards: Array.from({ length: 52 }, (_, c) => c).filter(c => !gone.has(c)), out, played };
}
// One way the hidden cards could lie. First the cards that fit in the fewest hands, so it hardly ever gets stuck.
function guess(v, u, random) {
  const seats = [0, 1, 2, 3].filter(s => !v.known[s]);
  for (let tries = 0; tries < 60; tries++) {
    const hands = v.known.map(h => h ? [...h] : []), room = v.left.map((n, s) => v.known[s] ? 0 : n), can = c => seats.filter(s => !u.out[s].has(suitOf(c))).length; let ok = true;
    for (const c of shuffle(u.cards, random).sort((a, b) => can(a) - can(b))) {
      const free = seats.filter(s => room[s] > 0 && (tries > 40 || !u.out[s].has(suitOf(c)))); if (!free.length) { ok = false; break; }
      let n = random() * free.reduce((t, s) => t + room[s], 0), to = free[0]; for (const s of free) { to = s; n -= room[s]; if (n < 0) break; } hands[to].push(c); room[to]--;
    }
    if (!ok) continue; if (tries > 25) return hands;
    // Does it fit what each player said in the bidding? After many tries that no longer counts.
    const slack = tries > 12 ? 4 : 2; if (seats.every(s => { const all = [...hands[s], ...u.played.filter(p => p.seat === s).map(p => p.card)], points = all.reduce((n, c) => n + Math.max(0, rankOf(c) - 8), 0), i = v.info[s]; return points >= i.min - slack - 2 && points <= i.max + slack - 1 && i.len.every((n, t) => all.filter(c => suitOf(c) === t).length >= n - (tries > 12 ? 1 : 0)); })) return hands;
  }
  return null;
}

// ---- playing a whole hand to the end, quickly ----
// Here a hand is four numbers, one for each suit, with one bit for each card.
const pack = hands => { const m = new Int32Array(16); hands.forEach((h, s) => h.forEach(c => { m[s * 4 + suitOf(c)] |= 1 << rankOf(c); })); return m; };
// Plays sensibly, not perfectly: last hand wins cheaply, third hand high, second hand low, cash what is good.
function sensible(m, seat, trick, best, trump) {
  const at = seat * 4;
  if (!trick.length) {
    const foe = [left(seat) * 4, left(partner(seat)) * 4], pal = partner(seat) * 4, trumps = trump < 4 ? m[foe[0] + trump] | m[foe[1] + trump] : 0; let pick = -1, worth = -99;
    if (trumps && bits(m[at + trump]) + bits(m[pal + trump]) > bits(trumps) + 1 && high(m[at + trump] | 0) > high(trumps)) return trump * 13 + high(m[at + trump]);
    for (let s = 0; s < 4; s++) { const own = m[at + s]; if (!own) continue; const theirs = m[foe[0] + s] | m[foe[1] + s], safe = !trumps || s === trump || (m[foe[0] + s] && m[foe[1] + s]); if (safe && high(own) > (theirs ? high(theirs) : -1)) return s * 13 + high(own); const w = bits(own) + bits(m[pal + s]) + (safe && m[pal + s] && high(m[pal + s]) > (theirs ? high(theirs) : -1) ? 20 : 0) - (s === trump ? 4 : 0); if (w > worth) { worth = w; pick = s; } }
    return pick * 13 + low(m[at + pick]);
  }
  const led = suitOf(trick[0].card), own = m[at + led], ours = side(best.seat) === side(seat), last = trick.length === 3;
  const next = left(seat) * 4, canBeat = c => !last && (m[next + led] ? suitOf(c) === led && high(m[next + led]) > rankOf(c) : trump < 4 && m[next + trump] > 0 && (suitOf(c) !== trump || high(m[next + trump]) > rankOf(c)));
  if (own) {
    if (ours && (last || !canBeat(best.card) || trick.length === 1)) return led * 13 + low(own); if (suitOf(best.card) !== led) return led * 13 + low(own);
    const over = own & (HAND << (rankOf(best.card) + 1)) & HAND; if (!over) return led * 13 + low(own); if (last) return led * 13 + low(over);
    const cheap = led * 13 + low(over), top = led * 13 + high(over); if (!canBeat(cheap)) return cheap; if (trick.length === 2) return canBeat(top) ? led * 13 + low(own) : top; const pal = m[partner(seat) * 4 + led]; return !canBeat(top) && !(pal && high(pal) > high(m[next + led] | 1)) ? top : led * 13 + low(own);
  }
  if (trump < 4 && m[at + trump] && !(ours && (last || !canBeat(best.card)))) { const over = suitOf(best.card) === trump ? m[at + trump] & (HAND << (rankOf(best.card) + 1)) & HAND : m[at + trump]; if (over) return trump * 13 + low(over); }
  let pick = -1, worth = 99; for (let s = 0; s < 4; s++) { const x = m[at + s]; if (!x) continue; const w = low(x) - bits(x) + (s === trump ? 30 : 0); if (w < worth) { worth = w; pick = s; } } return pick * 13 + low(m[at + pick]);
}
// The last few tricks exactly: how many North and South still win when all four play their best.
// All cards that are still out tell exactly where a deal stands, so they are the key for what is known already.
function exact(m, seat, trick, best, trump, memo, n) { // n: tricks still to win, with the one on the table
  let key = -1; if (!trick.length) { if (!n) return 0; const o = s => m[s] | m[4 + s] | m[8 + s] | m[12 + s]; key = (o(0) | o(1) << 13) * 67108864 + (o(2) | o(3) << 13); const known = memo[seat].get(key); if (known !== undefined) return known; }
  const max = side(seat) === 0, at = seat * 4, led = trick.length ? suitOf(trick[0].card) : -1, only = led >= 0 && m[at + led]; let value = max ? -1 : 99;
  const others = s => m[s] | m[4 + s] | m[8 + s] | m[12 + s];
  for (let s = 0; s < 4; s++) {
    if (only && s !== led) continue; let own = m[at + s], before = -1;
    while (own) {
      const r = high(own); own &= ~(1 << r); const between = before < 0 ? 1 : (others(s) & ~m[at + s] | trick.reduce((x, p) => suitOf(p.card) === s ? x | 1 << rankOf(p.card) : x, 0)) & ((1 << before) - 1) & ~((1 << r + 1) - 1); if (before >= 0 && !between) { before = r; continue; } before = r; // two neighbours are worth the same
      const card = s * 13 + r, play = { seat, card }, now = !trick.length || beats(card, best.card, trump) ? play : best; m[at + s] &= ~(1 << r); trick.push(play);
      const v = trick.length === 4 ? (side(now.seat) === 0 ? 1 : 0) + exact(m, now.seat, [], null, trump, memo, n - 1) : exact(m, left(seat), trick, now, trump, memo, n); trick.pop(); m[at + s] |= 1 << r;
      if (max ? v > value : v < value) value = v; if (value === (max ? n : 0)) { if (key >= 0) memo[seat].set(key, value); return value; } // it cannot get better
    }
  }
  if (key >= 0) memo[seat].set(key, value); return value;
}
// Tricks for North and South from here on, after `card` is played by `seat`.
function outcome(m, seat, trick, card, trump, memo) {
  const t = [...trick]; let best = t.length ? t.reduce((w, p) => beats(p.card, w.card, trump) ? p : w) : null, won = 0, next = card;
  for (;;) {
    const play = { seat, card: next }; m[seat * 4 + suitOf(next)] &= ~(1 << rankOf(next)); if (!best || beats(next, best.card, trump)) best = play; t.push(play);
    if (t.length === 4) { if (side(best.seat) === 0) won++; seat = best.seat; t.length = 0; best = null; const n = bits(m[0]) + bits(m[1]) + bits(m[2]) + bits(m[3]); if (!n) return won; if (n <= 4) return won + exact(m, seat, [], null, trump, memo, n); } else seat = left(seat);
    next = sensible(m, seat, t, best, trump);
  }
}

// ---- the first card, before the dummy is open: by the usual rules ----
export function openingLead(hand, contract, info, me) {
  const suits = [0, 1, 2, 3].map(s => hand.filter(c => suitOf(c) === s).sort((a, b) => b - a)), pal = info[partner(me)].len, foe = info[contract.declarer].len; let best = null;
  for (let s = 0; s < 4; s++) {
    const c = suits[s]; if (!c.length) continue; const r = c.map(rankOf), run = r.length > 1 && r[0] >= 8 && r[0] - r[1] === 1, nt = contract.strain === NT; let worth = 0, card = c[0];
    if (nt) { worth = c.length * 2 + (run ? 2 : 0) + r.filter(x => x > 8).length; card = run && r[0] - (r[2] ?? r[1] - 2) <= 3 ? c[0] : c[3] ?? c[c.length - 1]; }
    else if (s === contract.strain) { worth = r[0] > 9 && !run ? -3 : 2; card = c[c.length - 1]; }
    else { worth = c.length === 1 ? 6 : r[0] === 12 && r[1] === 11 ? 8 : run ? 5 + r[0] / 6 : c.length === 2 && r[0] < 9 ? 3 : r[0] === 12 ? -2 : r[0] > 8 ? 1 : 2; card = c.length < 3 || run || r[0] === 12 ? c[0] : c[3] ?? c[c.length - 1]; }
    if (s !== contract.strain) worth += pal[s] >= 5 ? 7 : pal[s] >= 4 ? 3 : 0; worth -= foe[s] >= 4 && s !== contract.strain ? 4 : 0; if (!best || worth > best.worth) best = { worth, card };
  }
  return best.card;
}

// The card a bot plays. deals: how many ways of lying it looks at; ms: it stops looking after that time, also on a slow PC.
export function chooseCard(v, { random = Math.random, deals = 60, ms = 220 } = {}) {
  const hand = v.known[v.turn], can = mayPlay(hand, v.trick).sort((a, b) => rankOf(a) - rankOf(b)); if (can.length === 1) return can[0]; if (v.dummy < 0) return openingLead(hand, v.contract, v.info, v.me);
  // Of cards that are worth the same, such as the queen and the king, one is enough. The lowest hides nothing from partner and keeps it simple.
  const u = unseen(v), others = new Set([...u.cards, ...v.trick.map(p => p.card), ...v.known.flatMap((h, s) => s === v.turn ? [] : h || [])]), tries = can.filter(c => { for (let x = c - 1; suitOf(x) === suitOf(c) && x >= 0; x--) { if (others.has(x)) return true; if (can.includes(x)) return false; } return true; }); if (tries.length === 1) return tries[0];
  const trump = v.contract.strain, ns = side(v.turn) === 0, declares = side(v.contract.declarer) === 0, goal = v.contract.level + 6, total = tries.map(() => 0), until = Date.now() + ms;
  for (let n = 0; n < deals && (n < 6 || Date.now() < until); n++) {
    const hands = guess(v, u, random); if (!hands) continue; const m = pack(hands), memo = [new Map(), new Map(), new Map(), new Map()];
    tries.forEach((c, i) => { const got = v.won[0] + outcome(m.slice(), v.turn, v.trick, c, trump, memo), made = declares ? got >= goal : 13 - got >= goal; total[i] += (ns ? got : 13 - got) + (made === (declares === ns) ? 3 : 0); });
  }
  let best = 0; total.forEach((x, i) => { if (x > total[best] + 1e-9) best = i; }); return tries[best];
}
