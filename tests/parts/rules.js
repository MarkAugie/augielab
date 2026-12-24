// Baseball played with stacked decks, so every rule can be checked card by card.
import { Hand } from '../../dave/engine/game.js';
import { recipe, stacked, mixed, seeded, check, same, throws, done } from '../helpers.js';

const ball = recipe('baseball');
// Seat 0 deals, so seat 1 gets the first card. answers: a list of moves, or a function.
function play(deckText, { chips = [500, 500, 500], answers = () => 'check', ...rest } = {}) {
  const h = new Hand({ recipe: ball, players: chips.map(c => ({ chips: c })), dealer: 0, deck: stacked(deckText), ...rest });
  const log = []; let a, i = 0;
  for (;;) {
    const e = h.next(a); a = undefined; log.push(e);
    if (e.type === 'end') return { h, log, end: e, turns: log.filter(x => x.type === 'turn') };
    if (e.type === 'turn') a = Array.isArray(answers) ? answers[i++] ?? (e.legal.check ? 'check' : 'call') : answers(e, h);
  }
}
// ---- the natural pair of 7s ----
let g = play('5S 7S KD 6S 7C KC');                         // two down cards each: seat 2 has 7S 7C
same([g.end.reason, g.end.pots[0].winners, g.h.seats[2].chips], ['natural', [2], 510], 'natural 7s in the first two cards');
check(!g.turns.length, 'natural 7s end the hand before any betting');
g = play('7H 7S KD 7D 7C KC');                            // seat 1: 7H 7D, seat 2: 7S 7C
same(g.end.pots[0].winners, [2], 'two pairs of 7s: spades win');
check(g.log.filter(e => e.type === 'deal').length === 9, 'the round of dealing is finished first');
g = play('5S 7S KD 6S 7C KC', { natural: false });
check(g.end.reason === 'showdown', 'the 7s rule can be switched off');
g = play('5S 7S KD 6S 7C KC', { wild: { ranks: ['7'] } });
check(g.end.reason === 'showdown', 'wild 7s are not a natural pair');
g = play('5S 7S KD 6S 8C KC 10D 7C QD', { answers: ['bet', 'call', 'call'] });
same([g.end.reason, g.end.pots[0].winners, g.turns.length], ['natural', [2], 0], 'a down 7 and an up 7 count together');
g = play('5S 7S KD 6S 8C KC 10D JC QD 2S 7C 2D', { answers: e => e.legal.call ? 'fold' : e.seat === 1 ? 'bet' : 'check' });
check(g.end.reason === 'folds', 'a player who folded can not win with 7s');

// ---- a face-up 4 ----
g = play('4S 5D 6C 8S 10D JC 4H KD QC 4D');                // seat 1 gets 4S down, then 4H up
const deals = g.log.filter(e => e.type === 'deal');
same(deals.slice(6, 8).map(e => [e.seat, e.up, e.extra]), [[1, true, false], [2, true, false]].map((x, i) => i ? [1, true, true] : x), 'a face-up 4 gets another card at once, face up');
check(deals.slice(0, 6).every(e => !e.extra), 'a face-down 4 gets nothing');
g = play('2S 5D 6C 8S 10D JC 4H 4C 4D QS KD AC');          // three 4s in a row
same(g.log.filter(e => e.type === 'deal').slice(6, 10).map(e => [e.seat, e.extra]), [[1, false], [1, true], [1, true], [1, true]], 'an extra card that is a 4 gets another one');

// ---- who bets first ----
g = play('2S 5D 6C 8S 10D JC 5H KD QC');
same(g.turns[0].seat, 2, 'the best card showing bets first');
g = play('2S 5D 6C 8S 10D JC 5H KD 9C');
same(g.turns[0].seat, 0, 'a wild card showing counts as an ace');
g = play('2S 5D 6C 8S 10D JC QH KD KC');
same(g.turns[0].seat, 2, 'a tie goes to the player nearest the dealer\'s left');

// ---- betting ----
const quiet = '2S 5D 6C 8S 10D JC QH KD 10C';
g = play(quiet, { answers: ['bet', 'raise', 'raise', 'raise', 'call', 'call'] });
same(g.turns.slice(0, 6).map(t => [t.seat, t.toCall, t.raiseCost, t.legal.raise]), [[2, 0, 10, false], [0, 10, 20, true], [1, 20, 30, true], [2, 20, 30, true], [0, 20, 30, false], [1, 10, 20, false]], 'a bet, three raises, then only call or fold');
g = play(quiet, { answers: e => e.legal.call ? 'fold' : 'bet' });
same([g.end.reason, g.end.refund[2], g.end.payout[2], g.h.seats.map(s => s.chips)], ['folds', 10, 15, [495, 495, 510]], 'everyone folds: the bet nobody called comes back');
check(g.end.hands.every(h => h === null), 'a hand won by folding is not shown');
g = play(quiet);
check(g.turns.length === 15, 'five rounds of betting for three players');

// ---- all in and side pots ----
g = play('AS AH KS 6D 8S 5C AD 8H KH 10C QD 2C', { chips: [100, 5, 40], wild: {}, natural: false, answers: e => e.legal.bet ? 'bet' : e.legal.raise ? 'raise' : 'call' });
check(g.end.pots.length === 2 && g.end.pots[0].amount === 15 && g.end.pots[1].able.length === 2, 'the player with 5 chips can only win 5 from each');
check(g.h.seats.reduce((t, s) => t + s.chips, 0) === 145, 'side pots add up');
g = play('AS 7H KS 6D 8S 5C 10D 8H KH 2C 7S 2D', { chips: [100, 100, 5], wild: {}, answers: e => e.legal.bet ? 'bet' : 'call' });
same([g.end.reason, g.h.seats.map(s => s.chips)], ['natural', [95, 95, 15]], 'all in with natural 7s: wins the main pot, the rest is shared by those who paid it');

// ---- things the engine refuses ----
const deck = mixed(seeded(1)), two = [{ chips: 50 }, { chips: 50 }];
throws(() => new Hand({ recipe: ball, players: Array(7).fill({ chips: 9 }), deck }), '7 players');
throws(() => new Hand({ recipe: ball, players: [{ chips: 9 }], deck }), '1 player');
for (const bad of [{ bet: 0 }, { bet: 2.5 }, { bet: -10 }, { ante: 2.5 }, { ante: -5 }, { ante: 0 }, { dealer: 1.5 }, { dealer: 2 }, { dealer: -1 }]) throws(() => new Hand({ recipe: ball, players: two, deck, ...bad }), JSON.stringify(bad));
check(new Hand({ recipe: ball, players: two, deck, wild: null }), 'no wild cards given');
throws(() => new Hand({ recipe: ball, players: two, deck: deck.slice(1) }), 'a short deck');
throws(() => new Hand({ recipe: ball, players: two, deck: [deck[1], ...deck.slice(1)] }), 'the same card twice');
throws(() => new Hand({ recipe: ball, players: [{ chips: 0 }, { chips: 5 }], deck }), 'no chips');
const h = new Hand({ recipe: ball, players: two, deck, natural: false });
throws(() => h.next('bet'), 'a bet before anyone was asked');
let e; do e = h.next(); while (e.type !== 'turn');
throws(() => h.next('raise'), 'a raise with nothing to raise'); throws(() => h.next(), 'no answer'); throws(() => h.next('constructor'), 'nonsense');
check(h.next('check').type === 'action', 'a refused move changes nothing');
{ // ---- the quarter limit, check then raise, paying for the extra card ----
  const mk = o => new Hand({ recipe: ball, players: [{ chips: 100 }, { chips: 100 }, { chips: 100 }], dealer: 0, deck: stacked('2S 5D 6C 8S 10D JC QH KD 10C'), ante: 1, bet: 1, limit: 25, natural: false, ...o });
  const to = (h, a, n) => { let e = h.next(a, n); while (!['turn', 'end'].includes(e.type)) e = h.next(); return e; };
  let h = mk(), e = to(h); same([e.seat, e.max, h.pot], [2, 25, 3], 'one chip each'); throws(() => h.next('bet', 26), '26 is over the limit'); throws(() => h.next('bet', 0), 'nothing'); throws(() => h.next('bet', 2.5), 'half chips'); throws(() => h.next('check', 5), 'an amount with a check');
  e = to(h, 'check'); e = to(h, 'bet', 25); same([e.seat, e.toCall, e.max], [1, 25, 25], 'a quarter to call'); e = to(h, 'call'); same([e.seat, e.legal.raise], [2, true], 'check, then raise is allowed'); e = to(h, 'raise', 5); same([e.seat, e.toCall], [0, 5], 'the raise is 5 on top'); e = to(h, 'call'); e = to(h, 'call'); same([h.round, h.pot], [2, 93], 'nobody can raise their own raise: the round is over');
  h = new Hand({ recipe: ball, players: Array(3).fill({ chips: 100 }), dealer: 0, deck: stacked('2S 5D 6C 8S 10D JC 4H KD QC 4D'), ante: 1, bet: 1, limit: 25, natural: false, extraPrice: 25 }); e = to(h); same([e.seat, e.legal.buy, e.toCall], [1, true, 25], 'the extra card can cost 25'); e = to(h, 'buy'); same([h.seats[1].chips, h.pot], [74, 28], 'the chips go to the pot'); }
done('Natural 7s, face-up 4s, who bets first, raises, side pots');
