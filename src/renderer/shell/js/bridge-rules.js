// The rules of bridge: cards, bidding, tricks and scoring. No bots and no window here, so the tests can use it as it is.
// Seats go clockwise: 0 North, 1 East, 2 South, 3 West. The owner is South and plays with North.
// A card is a number: suit * 13 + rank, suits from clubs to spades, ranks from 0 (the two) to 12 (the ace).
// A call is 'P' (pass), 'X' (double), 'XX' (redouble) or a number: (level - 1) * 5 + strain, where strain 4 is no trump.
export const SEATS = ['North', 'East', 'South', 'West'], SUITS = ['♣', '♦', '♥', '♠'], SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'], RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], NT = 4;
export const suitOf = c => Math.floor(c / 13), rankOf = c => c % 13, left = seat => (seat + 1) % 4, partner = seat => (seat + 2) % 4, side = seat => seat % 2;
export const bid = (level, strain) => (level - 1) * 5 + strain, levelOf = b => Math.floor(b / 5) + 1, strainOf = b => b % 5, isBid = c => typeof c === 'number';
export const cardName = c => `${RANKS[rankOf(c)]} of ${SUIT_NAMES[suitOf(c)]}`;
export const callText = c => c === 'P' ? 'Pass' : c === 'X' ? 'Double' : c === 'XX' ? 'Redouble' : levelOf(c) + (strainOf(c) === NT ? 'NT' : SUITS[strainOf(c)]);
export const callName = c => isBid(c) ? `${levelOf(c)} ${strainOf(c) === NT ? 'no trump' : SUIT_NAMES[strainOf(c)].slice(0, levelOf(c) === 1 ? -1 : undefined)}` : callText(c);
export const inOrder = hand => [...hand].sort((a, b) => b - a);

export function shuffle(list, random = Math.random) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function deal(random) { const pack = shuffle(Array.from({ length: 52 }, (_, i) => i), random); return [0, 1, 2, 3].map(s => inOrder(pack.slice(s * 13, s * 13 + 13))); }

// ---- the bidding ----
export const bidder = (dealer, i) => (dealer + i) % 4;
// Where the bidding stands: whose turn it is, the last bid, and whether it is over.
export function standing({ dealer, calls }) {
  let last = null, by = -1, doubled = 0, passes = 0;
  calls.forEach((c, i) => { if (c === 'P') { passes++; return; } passes = 0; if (c === 'X') doubled = 1; else if (c === 'XX') doubled = 2; else { last = c; by = bidder(dealer, i); doubled = 0; } });
  return { turn: bidder(dealer, calls.length), last, by, doubled, over: passes >= (last === null ? 4 : 3) };
}
export function mayCall(auction, call) {
  const s = standing(auction); if (s.over) return false; if (call === 'P') return true;
  if (call === 'X') return s.last !== null && !s.doubled && side(s.by) !== side(s.turn);
  if (call === 'XX') return s.doubled === 1 && side(s.by) === side(s.turn);
  return Number.isInteger(call) && call >= 0 && call < 35 && (s.last === null || call > s.last);
}
// What is played after the bidding, or null when everybody passed. The declarer is the first of the side who named the suit.
export function contractOf({ dealer, calls }) {
  const s = standing({ dealer, calls }); if (s.last === null) return null; const strain = strainOf(s.last);
  const first = calls.findIndex((c, i) => isBid(c) && strainOf(c) === strain && side(bidder(dealer, i)) === side(s.by)); return { level: levelOf(s.last), strain, doubled: s.doubled, declarer: bidder(dealer, first) };
}
export const contractText = c => c ? `${callText(bid(c.level, c.strain))}${['', ' doubled', ' redoubled'][c.doubled]} by ${SEATS[c.declarer]}` : 'Passed out';

// ---- the play ----
export const mayPlay = (hand, trick) => { if (!trick.length) return [...hand]; const same = hand.filter(c => suitOf(c) === suitOf(trick[0].card)); return same.length ? same : [...hand]; };
export const beats = (a, b, trump) => suitOf(a) === suitOf(b) ? a > b : suitOf(a) === trump;
export const winner = (trick, trump) => trick.reduce((w, p) => beats(p.card, w.card, trump) ? p : w).seat;

// ---- the score, as in Chicago and duplicate bridge ----
// Points for the declarer's side; below zero they go to the other side.
export function score({ level, strain, doubled }, tricks, vulnerable) {
  const over = tricks - level - 6, times = [1, 2, 4][doubled];
  if (over < 0) { const n = -over; if (!doubled) return -n * (vulnerable ? 100 : 50); let lost = 0; for (let i = 1; i <= n; i++) lost += vulnerable ? i === 1 ? 200 : 300 : i === 1 ? 100 : i <= 3 ? 200 : 300; return -lost * (doubled === 2 ? 2 : 1); }
  const each = strain < 2 ? 20 : 30, below = (level * each + (strain === NT ? 10 : 0)) * times;
  return below + (below >= 100 ? vulnerable ? 500 : 300 : 50) + (level === 6 ? vulnerable ? 750 : 500 : level === 7 ? vulnerable ? 1500 : 1000 : 0) + [0, 50, 100][doubled] + over * (doubled ? (vulnerable ? 200 : 100) * doubled : each);
}

// ---- one game: four deals, each player deals once ----
// First deal: nobody is vulnerable. Second and third: the dealer's side. Fourth: both.
export const DEALS = 4;
export const vulnerable = (no, seat) => no === 4 || ((no === 2 || no === 3) && side(seat) === side(no - 1));
export const newGame = random => startDeal({ total: [0, 0], results: [] }, 1, random);
export const startDeal = (game, no, random) => ({ ...game, no, dealer: no - 1, hands: deal(random), calls: [], stage: 'bid', contract: null, tricks: [], trick: [], turn: no - 1, won: [0, 0], result: null });
export const auctionOf = g => ({ dealer: g.dealer, calls: g.calls });
// Who decides for the seat whose turn it is: the declarer also plays the cards of the dummy.
export const dummyOf = g => g.contract ? partner(g.contract.declarer) : -1;
export const dummyOpen = g => g.stage !== 'bid' && !!g.contract && (g.tricks.length > 0 || g.trick.length > 0);
export const decides = g => g.stage === 'play' && g.turn === dummyOf(g) ? g.contract.declarer : g.turn;
// The owner also plays both hands when North is the declarer, because South would only watch.
export const ownersTurn = g => (g.stage === 'bid' && g.turn === 2) || (g.stage === 'play' && (g.turn === 2 || (g.turn === 0 && side(g.contract.declarer) === 0)));

export function makeCall(g, call) {
  if (g.stage !== 'bid' || !mayCall(auctionOf(g), call)) throw new Error('That call is not allowed now.');
  const calls = [...g.calls, call], s = standing({ dealer: g.dealer, calls }); if (!s.over) return { ...g, calls, turn: s.turn };
  const contract = contractOf({ dealer: g.dealer, calls }); if (!contract) return finish({ ...g, calls, contract: null }); return { ...g, calls, contract, stage: 'play', turn: left(contract.declarer) };
}
// The fourth card stays on the table until clearTrick, so everybody can see it.
export function playCard(g, card) {
  if (g.stage !== 'play' || g.trick.length === 4) throw new Error('No card can be played now.'); if (!mayPlay(g.hands[g.turn], g.trick).includes(card)) throw new Error('That card cannot be played now.');
  const trick = [...g.trick, { seat: g.turn, card }], hands = g.hands.map((h, s) => s === g.turn ? h.filter(c => c !== card) : h); return { ...g, hands, trick, turn: trick.length === 4 ? winner(trick, g.contract.strain) : left(g.turn) };
}
export function clearTrick(g) {
  if (g.trick.length !== 4) return g; const won = [...g.won]; won[side(g.turn)]++; const next = { ...g, tricks: [...g.tricks, g.trick], trick: [], won }; return next.tricks.length === 13 ? finish(next) : next;
}
function finish(g) {
  const c = g.contract, tricks = c ? g.won[side(c.declarer)] : 0, points = c ? score(c, tricks, vulnerable(g.no, c.declarer)) : 0, ours = c && side(c.declarer) === 1 ? -points : points;
  const result = { no: g.no, contract: c, tricks, ours }; return { ...g, stage: 'done', result, results: [...g.results, result], total: [g.total[0] + Math.max(0, ours), g.total[1] + Math.max(0, -ours)] };
}
// All 13 cards each player got, put together again from the tricks.
export const dealtHands = g => [0, 1, 2, 3].map(s => inOrder([...g.hands[s], ...[...g.tricks, g.trick].flat().filter(p => p.seat === s).map(p => p.card)]));
export function resultText(r) {
  if (!r.contract) return 'Everybody passed. No points.'; const need = r.contract.level + 6, diff = r.tricks - need; return `${contractText(r.contract)}: ${diff === 0 ? 'made exactly' : diff > 0 ? `made with ${diff} extra` : `down ${-diff}`}.`;
}
