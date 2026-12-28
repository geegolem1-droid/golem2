// The bridge table: the owner sits South, three bots play the other seats. The bots are plain scripts (bridge-bidding.js, bridge-play.js),
// so no AI is asked and it works offline. The game is kept on this PC and goes on where it was left.
import { h, fill, page, run, dialog, confirmBox, still, plural } from './lib.js';
import { scope } from './state.js';
import { SEATS, SUITS, RANKS, NT, suitOf, rankOf, bid, isBid, strainOf, callText, callName, cardName, contractText, resultText, mayCall, mayPlay, vulnerable, DEALS, newGame, startDeal, auctionOf, dummyOf, dummyOpen, ownersTurn, makeCall, playCard, clearTrick, dealtHands, side, standing } from './bridge-rules.js';
import { chooseCall, listen, explain } from './bridge-bidding.js';
import { chooseCard, view } from './bridge-play.js';
const KEEP = 'bridge-game', ROW = [3, 2, 0, 1], RED = s => s === 1 || s === 2; // ROW: black and red suits take turns
const load = () => { try { const g = JSON.parse(localStorage.getItem(KEEP)); return g?.hands?.length === 4 && g.stage ? g : null; } catch { return null; } };
const forShow = hand => ROW.flatMap(s => hand.filter(c => suitOf(c) === s).sort((a, b) => b - a));
const colored = (text, strain) => h('span', { class: RED(strain) ? 'red' : '' }, text), callEl = c => isBid(c) ? colored(callText(c), strainOf(c)) : callText(c);
const face = (c, { small = false, onclick, off = false, tip = false } = {}) => h(onclick ? 'button.bc' : 'span.bc', { class: [RED(suitOf(c)) && 'red', small && 'small', off && 'off', tip && 'tip'].filter(Boolean).join(' '), 'aria-label': cardName(c), role: onclick ? null : 'img', onclick }, h('b', RANKS[rankOf(c)]), h('i', SUITS[suitOf(c)]));
const bySuit = hand => h('div.b-suits', ROW.map(s => h('div', h('b', { class: RED(s) ? 'red' : '' }, SUITS[s]), h('span', hand.filter(c => suitOf(c) === s).sort((a, b) => b - a).map(c => RANKS[rankOf(c)]).join(' ') || '–'))));

const HELP = () => [
  h('p', 'You are South and play with North against East and West. A hand has two parts: first the bidding, then 13 tricks.'),
  h('p', h('b', 'Bidding. '), 'A bid is a promise: 1 means 7 tricks, 4 means 10, always 6 more than the number. The suit you name is trump; NT means no trump. Each bid must be higher than the last one, and three passes in a row end the bidding.'),
  h('p', h('b', 'Points. '), 'Count 4 for an ace, 3 for a king, 2 for a queen, 1 for a jack. With about 25 points together, your side can bid a game: 3NT, 4 of hearts or spades, 5 of clubs or diamonds.'),
  h('p', h('b', 'Playing. '), 'Follow the suit that was led if you can. The highest card of that suit wins, unless somebody without it plays a trump. One hand, the dummy, lies open. When your side has the contract, you play both of your hands.'),
  h('p', h('b', 'How the bots bid. '), 'A simple Standard American: 1♥ and 1♠ show 5 cards, 1NT shows 15 to 17 points, 2♣ is very strong, other bids of 2 are weak with 6 cards. After 1NT, 2♣ asks for a major suit of 4 cards; there are no transfers, and nobody asks for aces. Press any call to read what it says.'),
  h('p', h('b', 'Score. '), 'A game has four deals, scored as in Chicago bridge. "Vulnerable" means bigger rewards and bigger penalties.'),
];

function bridgeView(root) {
  const sc = scope(), out = h('div.bridge'); let g = load(), timer = 0, tip = null, asked = -1, ended = false;
  root.append(page('Bridge', 'You and North against East and West. The bots are scripts on this PC, so it also works offline.', out)); if (!g) g = newGame();
  const next = to => { g = to; tip = null; asked = -1; localStorage.setItem(KEEP, JSON.stringify(g)); draw(); step(); };
  // The bots take their turns one by one, slowly enough to follow.
  const step = () => {
    clearTimeout(timer); if (ended || g.stage === 'done') return; const quick = still() ? 0.6 : 1;
    if (g.trick.length === 4) timer = setTimeout(() => next(clearTrick(g)), 1300 * quick);
    else if (!ownersTurn(g)) timer = setTimeout(run(() => next(g.stage === 'bid' ? makeCall(g, chooseCall(auctionOf(g), g.hands[g.turn])) : playCard(g, chooseCard(view(g))))), 650 * quick);
  };
  const mine = () => ownersTurn(g) && g.trick.length < 4;
  const hint = () => { tip = g.stage === 'bid' ? chooseCall(auctionOf(g), g.hands[2]) : chooseCard(view(g)); draw(); };
  const fresh = run(async () => { if ((g.stage !== 'done' || g.no < DEALS) && (g.results.length || g.calls.length) && !await confirmBox('Start a new game?', 'The score of this game is lost.', 'New game')) return; next(newGame()); });

  const name = s => ['North, your partner', 'East', 'You, South', 'West'][s];
  const label = s => h('div.b-name', { class: g.stage !== 'done' && g.turn === s && g.trick.length < 4 ? 'b-now' : '' }, h('b', name(s)), g.dealer === s && h('small', 'Dealer'), vulnerable(g.no, s) && h('small.vul', 'Vulnerable'), g.contract?.declarer === s && h('small', 'Declarer'), g.stage === 'play' && dummyOf(g) === s && h('small', 'Dummy'));
  // The cards of one seat: open for the owner, for the dummy, and for North when North and South play together.
  function hand(s) {
    const open = s === 2 || (dummyOpen(g) && (dummyOf(g) === s || (s === 0 && side(g.contract.declarer) === 0))), across = side(s) === 0;
    if (!open) return h('div.b-backs', { class: across ? '' : 'pile', role: 'img', 'aria-label': plural(g.hands[s].length, 'hidden card') }, across ? g.hands[s].map(() => h('i')) : [h('i'), h('span', String(g.hands[s].length))]); if (!across) return bySuit(g.hands[s]);
    const turn = mine() && g.stage === 'play' && g.turn === s, can = turn ? mayPlay(g.hands[s], g.trick) : []; return h('div.b-hand', { class: turn ? 'turn' : '' }, forShow(g.hands[s]).map(c => face(c, turn && can.includes(c) ? { onclick: run(() => next(playCard(g, c))), tip: tip === c } : { off: turn })));
  }
  function auction() {
    const heard = listen(auctionOf(g)), show = asked >= 0 ? asked : g.calls.length - 1; return h('div.b-auction', h('div.b-calls', [3, 0, 1, 2].map(s => h('b', SEATS[s])), Array.from({ length: (g.dealer + 1) % 4 }, () => h('span')), g.calls.map((c, i) => h('button', { class: i === show ? 'on' : '', 'aria-label': `${SEATS[(g.dealer + i) % 4]}: ${callName(c)}`, onclick: () => { asked = i; draw(); } }, callEl(c)))),
      h('p.muted.small', show >= 0 ? [`${SEATS[(g.dealer + show) % 4]}, ${callName(g.calls[show])}: ${explain(heard.notes[show])}.`] : 'Nobody has bid yet.'));
  }
  function bidBox() {
    const a = auctionOf(g), note = h('p.muted.small', { 'aria-live': 'polite' }, tip !== null ? `The bots would say ${callName(tip)} with your cards.` : 'Point at a call to read what it would tell the others.');
    const say = c => () => { note.textContent = `${callName(c)}: ${explain(listen({ ...a, calls: [...a.calls, c] }).notes.at(-1))}.`; }, btn = c => { const ok = mayCall(a, c); return h('button', { class: [tip === c && 'tip', !isBid(c) && 'word'].filter(Boolean).join(' '), disabled: !ok, 'aria-label': callName(c), onmouseenter: ok && say(c), onfocus: ok && say(c), onclick: run(() => next(makeCall(g, c))) }, callEl(c)); };
    return h('div.b-box', h('div.b-bids', [1, 2, 3, 4, 5, 6, 7].flatMap(n => [0, 1, 2, 3, NT].map(s => btn(bid(n, s))))), h('div.b-words', ['P', 'X', 'XX'].map(btn)), note);
  }
  const trick = () => h('div.b-trick', { 'aria-live': 'polite' }, g.trick.map(p => h('div', { class: 'at' + p.seat }, face(p.card))));
  function done() {
    const last = g.no === DEALS, [us, them] = g.total, all = dealtHands(g); return h('div.b-done', h('h2', resultText(g.result)), h('p', g.result.ours === 0 ? 'Nobody scores.' : g.result.ours > 0 ? `${g.result.ours} points for you and North.` : `${-g.result.ours} points for East and West.`), last && h('p', h('b', us === them ? 'The game ends in a draw.' : us > them ? `You win the game by ${us - them}.` : `East and West win the game by ${them - us}.`)),
      h('div.b-all', [0, 1, 2, 3].map(s => h('div', h('b', SEATS[s]), bySuit(all[s])))), h('button.btn.primary', { onclick: () => next(last ? newGame() : startDeal(g, g.no + 1)) }, last ? 'New game' : 'Next deal'));
  }
  const status = () => g.stage === 'done' ? 'The deal is over.' : g.trick.length === 4 ? `${SEATS[g.turn]} ${g.turn === 2 ? '(you) wins' : 'wins'} the trick.` : !mine() ? `${SEATS[g.turn]} is thinking.` : g.stage === 'bid' ? 'Your turn to bid.' : g.turn === 0 ? 'Your turn: play a card from North.' : 'Your turn: play a card.';
  const lastTrick = () => g.tricks.length > 0 && h('div.card', h('b', 'Last trick'), h('div.row', g.tricks.at(-1).map(p => h('span.b-last', h('small', SEATS[p.seat][0]), face(p.card, { small: true })))));
  function draw() {
    const playing = g.stage === 'play', s = standing(auctionOf(g)), focus = document.activeElement?.closest?.('.bridge') && document.activeElement.getAttribute('aria-label');
    fill(out, h('section.b-table', { 'aria-label': 'The table' }, g.stage !== 'done' && h('div.b-n', label(0), hand(0)), g.stage === 'done' ? done() : [h('div.b-w', label(3), hand(3)), h('div.b-mid', playing ? trick() : auction()), h('div.b-e', label(1), hand(1))], h('div.b-s', g.stage !== 'done' && [hand(2), label(2)])),
      h('aside.b-side', h('div.card', h('p.b-status', { role: 'status' }, status()), g.stage !== 'done' && h('button.btn.sm', { disabled: !mine(), onclick: run(hint) }, 'Hint'), tip !== null && playing && h('p.muted.small', `The bots would play the ${cardName(tip)}.`)), g.stage === 'bid' && ownersTurn(g) && !s.over && h('div.card', bidBox()),
        playing && h('div.card', h('b', contractText(g.contract)), h('p', `You and North: ${plural(g.won[0], 'trick')}`), h('p', `East and West: ${plural(g.won[1], 'trick')}`), h('p.muted.small', `${SEATS[g.contract.declarer]} needs ${g.contract.level + 6} tricks.`)), playing && lastTrick(), g.stage !== 'bid' && g.calls.length > 0 && h('details.card', h('summary', 'The bidding'), auction()),
        h('div.card', h('b', `Deal ${g.no} of ${DEALS}`), h('div.b-score', h('span', 'You and North'), h('b', String(g.total[0])), h('span', 'East and West'), h('b', String(g.total[1]))), g.results.map(r => h('p.muted.small', `${r.no}. ${resultText(r)} ${r.ours > 0 ? '+' : ''}${r.ours}`))),
        h('div.row', h('button.btn.sm', { onclick: () => dialog({ title: 'How to play', wide: true, body: HELP() }) }, 'How to play'), h('button.btn.sm', { onclick: fresh }, 'New game'))));
    if (focus) [...out.querySelectorAll('button:not(:disabled)')].find(b => b.getAttribute('aria-label') === focus)?.focus();
  }
  draw(); step(); sc.add(() => { ended = true; clearTimeout(timer); }); return () => sc.end();
}
export function installBridge(addView) { addView('bridge', bridgeView); }
