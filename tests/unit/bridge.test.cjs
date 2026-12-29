'use strict';
// Bridge: the rules, the score, and bots that play a whole hand without breaking a rule or looking into hidden cards.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const mod = n => import(pathToFileURL(path.join(__dirname, '../../src/renderer/shell/js', n))), all = Promise.all(['bridge-rules.js', 'bridge-bidding.js', 'bridge-play.js'].map(mod));
const dice = seed => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
// '♠AKQ ♥...' as "AKQ.T98.765.4321": spades, hearts, diamonds, clubs.
const cards = text => text.split('.').flatMap((s, i) => [...s].map(r => (3 - i) * 13 + '23456789TJQKA'.indexOf(r)));
const call = t => ({ P: 'P', X: 'X', XX: 'XX' })[t] ?? (+t[0] - 1) * 5 + 'CDHSN'.indexOf(t[1]), calls = t => t.split(' ').filter(Boolean).map(call);

test('the score of well-known results', async () => {
  const [{ score }] = await all, s = (what, tricks, vul = false, doubled = 0) => score({ level: +what[0], strain: 'CDHSN'.indexOf(what[1]), doubled }, tricks, vul);
  assert.equal(s('1N', 7), 90); assert.equal(s('2S', 9), 140); assert.equal(s('3N', 9), 400); assert.equal(s('3N', 10, true), 630); assert.equal(s('4H', 10), 420); assert.equal(s('5C', 11, true), 600); assert.equal(s('6S', 12), 980); assert.equal(s('6N', 12, true), 1440); assert.equal(s('7N', 13, true), 2220);
  assert.equal(s('2S', 8, false, 1), 470); assert.equal(s('1C', 7, false, 1), 140); assert.equal(s('2H', 9, true, 1), 870); assert.equal(s('1N', 7, false, 2), 560);
  assert.equal(s('4S', 8), -100); assert.equal(s('4S', 8, true), -200); assert.deepEqual([1, 2, 3, 4].map(n => s('3N', 9 - n, false, 1)), [-100, -300, -500, -800]); assert.deepEqual([1, 2, 3].map(n => s('3N', 9 - n, true, 1)), [-200, -500, -800]); assert.equal(s('3N', 8, true, 2), -400);
});
test('what may be bid, and who becomes declarer', async () => {
  const [R] = await all, a = (t, dealer = 0) => ({ dealer, calls: calls(t) });
  assert.ok(!R.mayCall(a('1H'), call('1D'))); assert.ok(R.mayCall(a('1H'), call('1S'))); assert.ok(R.mayCall(a('1H'), 'X')); assert.ok(!R.mayCall(a('1H P'), 'X'), 'not partner'); assert.ok(!R.mayCall(a('P'), 'X')); assert.ok(R.mayCall(a('1H X'), 'XX')); assert.ok(!R.mayCall(a('1H X P'), 'XX')); assert.ok(!R.mayCall(a('1H X 1S'), 'XX')); assert.ok(!R.mayCall(a('1H P P P'), 'P'), 'it is over');
  assert.equal(R.standing(a('P P P')).over, false); assert.equal(R.standing(a('P P P P')).over, true); assert.equal(R.contractOf(a('P P P P')), null);
  assert.deepEqual(R.contractOf(a('1H P 2H P 4H X P P P')), { level: 4, strain: 2, doubled: 1, declarer: 0 }); assert.equal(R.contractOf(a('1C 1S 2C 2S P P P')).declarer, 1); assert.equal(R.contractOf(a('P P 1N P 3N P P P', 3)).declarer, 1);
});
test('following suit, trumps and who is vulnerable', async () => {
  const [R] = await all, trick = t => t.split(' ').map((c, seat) => ({ seat, card: cards({ S: '', H: '.', D: '..', C: '...' }[c[0]] + c[1])[0] }));
  assert.deepEqual(R.mayPlay(cards('A2.K.3.4'), trick('S5')), cards('A2')); assert.equal(R.mayPlay(cards('A2..3.4'), trick('H5')).length, 4); assert.equal(R.winner(trick('H5 HK HA H2'), 4), 2); assert.equal(R.winner(trick('H5 HK S2 HA'), 3), 2); assert.equal(R.winner(trick('H5 DA SA CA'), 4), 0);
  assert.deepEqual([1, 2, 3, 4].map(n => [0, 1, 2, 3].map(s => +R.vulnerable(n, s)).join('')), ['0000', '0101', '1010', '1111']);
});
test('the bots bid what they learned', async () => {
  const [, B] = await all, says = (t, hand, dealer = 0) => { const c = cards(hand); assert.equal(c.length, 13, hand); return B.chooseCall({ dealer, calls: calls(t) }, c); }, is = (t, hand, want) => assert.equal(says(t, hand), call(want), `${t || 'opening'}: ${hand}`);
  is('', 'AK4.KQ5.J976.Q83', '1N'); is('', 'AKJ84.KQ5.976.83', '1S'); is('', 'AQ4.J5.KQ976.983', '1D'); is('', 'KQJ984.65.976.83', '2S'); is('', 'AKQ4.AKQ5.AK6.83', '2C'); is('', '8743.Q65.K76.983', 'P'); is('', '4.65.976.KQJ9853', '3C');
  is('1N P', 'KJ84.75.AJ76.832', '2C'); is('1N P 2C P', 'AK4.KQ52.J976.Q8', '2H'); is('1N P', '984.75.8762.8432', 'P'); is('1N P', 'KQ4.J7.AQ762.843', '3N'); is('1N P', '4.QJ9763.76.8432', '2H');
  is('1S P', 'Q94.75.KJ76.8432', '2S'); is('1S P', 'Q942.75.AKJ6.K43', '4S'); is('1H P', 'KJ84.75.8762.Q43', '1S'); is('1H P', 'J84.75.8762.J432', 'P'); is('1H', 'KQJ84.75.A762.43', '1S'); is('1H', 'AJ84.7.KQ62.K943', 'X'); is('1H X P', '9843.752.862.943', '1S'); is('1N P 3N P', 'AK4.KQ5.J976.Q83', 'P');
  is('1S P 1N P', 'AKJ98762.43.A.A6', '4S');
  assert.match(B.explain(B.listen({ dealer: 0, calls: calls('1N') }).notes[0]), /^15 to 17 points, balanced$/);
});
test('any bidding of the owner is understood, and the bots always end it with allowed calls', async () => {
  const [R, B] = await all, random = dice(9); let longest = 0;
  for (let n = 0; n < 1500; n++) {
    let g = R.startDeal(R.newGame(random), 1 + n % 4, random);
    while (g.stage === 'bid') { let c = B.chooseCall(R.auctionOf(g), g.hands[g.turn]); if (g.turn === 2 && n % 2 && random() < 0.6) { const can = ['P', 'P', 'X', 'XX', ...Array.from({ length: 35 }, (_, i) => i)].filter(x => R.mayCall(R.auctionOf(g), x)); c = can[Math.floor(random() ** 3 * can.length)]; } g = R.makeCall(g, c); } // makeCall refuses what is not allowed
    longest = Math.max(longest, g.calls.length); for (const x of B.listen(R.auctionOf(g)).notes) assert.ok(B.explain(x));
  }
  assert.ok(longest < 45, `one bidding took ${longest} calls`);
});
test('whole games: 13 tricks, the points add up, and no bot sees a hidden hand', async () => {
  const [R, B, P] = await all, random = dice(4); let g = R.newGame(random), deals = 0;
  for (;;) {
    const start = g.hands;
    while (g.stage === 'bid') g = R.makeCall(g, B.chooseCall(R.auctionOf(g), g.hands[g.turn]));
    while (g.stage === 'play') {
      if (g.trick.length === 4) { g = R.clearTrick(g); continue; } const v = P.view(g), me = R.decides(g); v.known.forEach((h, s) => assert.equal(!!h, s === me || (R.dummyOpen(g) && s === R.dummyOf(g))));
      g = R.playCard(g, P.chooseCard(v, { random, deals: 6 })); // playCard refuses what breaks a rule
    }
    if (g.contract) { assert.equal(g.tricks.length, 13); assert.equal(g.won[0] + g.won[1], 13); assert.deepEqual(R.dealtHands(g), start); } assert.equal(JSON.stringify(JSON.parse(JSON.stringify(g))), JSON.stringify(g)); deals++; if (g.no === R.DEALS) break; g = R.startDeal(g, g.no + 1, random);
  }
  assert.equal(deals, 4); assert.equal(g.total[0] - g.total[1], g.results.reduce((n, r) => n + r.ours, 0));
});
test('a bot finds the winning card at the end', async () => {
  const [R, , P] = await all, base = { contract: { level: 1, strain: 4, doubled: 0, declarer: 2 }, dealer: 2, calls: calls('1N P P P'), stage: 'play', no: 1, results: [], total: [0, 0], won: [5, 5] };
  // South leads towards AQ in the dummy after West played the king: the ace takes it, the queen would lose.
  const hands = [cards('AQ..2.'), cards('43.2..'), cards('5.A..'), cards('J..3.')], out = new Set([...hands.flat(), ...cards('6K')]), rest = Array.from({ length: 52 }, (_, i) => i).filter(c => !out.has(c)), tricks = Array.from({ length: 10 }, (_, i) => rest.slice(i * 4, i * 4 + 4).map((card, seat) => ({ seat, card })));
  const g = { ...base, hands, tricks, trick: [{ seat: 2, card: cards('6')[0] }, { seat: 3, card: cards('K')[0] }], turn: 0 }; assert.equal(P.chooseCard(P.view(g), { random: dice(2) }), cards('A')[0]);
});
