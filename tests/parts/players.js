// The computer players finish hands, keep to their personality, and the odds make sense.
import { Hand } from '../../dave/engine/game.js';
import { chanceToWin } from '../../dave/engine/odds.js';
import { PLAYERS, decide } from '../../dave/ai/players.js';
import { recipe, seeded, mixed, stacked, check, done } from '../helpers.js';

const ball = recipe('baseball'), rnd = seeded(77);
const until = (h, n) => { let e; for (let i = 0; i < n;) { e = h.next(e?.type === 'turn' ? (e.legal.check ? 'check' : 'call') : undefined); if (e.type === 'deal') i++; } while (e.type !== 'turn') e = h.next(); return e; };
const odds = (deck, dealt, opts = {}, me = 1) => { const h = new Hand({ recipe: ball, players: [{ chips: 500 }, { chips: 500 }], deck: stacked(deck), natural: false, ...opts }); until(h, dealt); return chanceToWin(h.viewFor(me), { tries: 4000, random: rnd, maxMs: 1e9 }).win; };

// two players: seat 1 gets the odd cards, seat 0 the even ones
let p = odds('AS 2D 3S 5C 9C 8D', 6);
check(p > .8, `an ace and two wilds should win most of the time, got ${p}`);
p = odds('2S AD 5H KC 8C 9D', 6); check(p < .3, `2 5 8 against a wild card showing should lose, got ${p}`);
// all cards out, only the other player's 3 down cards unknown: no wilds, quad aces showing is a sure thing
p = odds('AS 2D KH 5C AH 8D AD 10H AC JC QS QD QH QC', 14, { wild: {} }); check(p > .99, `four aces, got ${p}`);
// fair by symmetry: the two chances add up to about 1 when both only know what is showing
{ let sum = 0; for (let g = 0; g < 200; g++) { const h = new Hand({ recipe: ball, players: Array(4).fill({ chips: 500 }), deck: mixed(rnd), natural: true }); let e; do e = h.next(); while (e.type !== 'turn' && e.type !== 'end'); if (e.type === 'end') { sum += .25; continue; } sum += chanceToWin(h.viewFor(g % 4), { tries: 120, random: rnd, maxMs: 1e9 }).win; }
  check(Math.abs(sum / 200 - .25) < .06, `the average chance with four players should be about 25%, got ${(sum / 2).toFixed(1)}%`); }
// natural 7s count: holding one 7 with a 7 to come is worth something
{ const deck = '7S 2D 6H 5C 8C 10D', a = odds(deck, 6, { natural: true, wild: {} }), b = odds(deck, 6, { natural: false, wild: {} }); check(a > b, `the 7s rule should help a player holding a 7: ${a} against ${b}`); }

// 1,000 hands at a table with every personality
const HANDS = 1000, stat = PLAYERS.map(() => ({ asked: 0, fold: 0, up: 0, called: 0 })), ends = {};
let chips = PLAYERS.map(() => 500), bought = 0; const t0 = Date.now(); let turns = 0;
for (let g = 0; g < HANDS; g++) {
  chips = chips.map(c => (c < 5 ? (bought += 500, c + 500) : c));
  const h = new Hand({ recipe: ball, players: chips.map(c => ({ chips: c })), dealer: g % 5, deck: mixed(rnd) }); let e, a;
  for (;;) {
    e = h.next(a); a = undefined; if (e.type === 'end') break;
    if (e.type !== 'turn') continue;
    turns++; a = decide(PLAYERS[e.seat], h.viewFor(e.seat), e, { random: rnd, tries: 40, maxMs: 1e9 });
    const s = stat[e.seat]; if (e.legal.fold) { s.asked++; if (a === 'fold') s.fold++; if (a === 'call') s.called++; } if (a === 'bet' || a === 'raise') s.up++;
  }
  ends[e.reason] = (ends[e.reason] || 0) + 1; chips = h.seats.map(s => s.chips);
  check(chips.reduce((t, c) => t + c, 0) === 2500 + bought, `hand ${g}: chips don't add up`);
}
const folds = Object.fromEntries(PLAYERS.map((pl, i) => [pl.id, stat[i].fold / stat[i].asked]));
check(folds.carl > folds.sam && folds.sam > folds.chuck, `Carl should fold most and Chuck least: ${JSON.stringify(folds)}`);
check(ends.showdown > HANDS * .3 && ends.folds > HANDS * .03, `hands should end in different ways: ${JSON.stringify(ends)}`);
done(`${HANDS} hands, ${JSON.stringify(ends)}. Folds when asked to pay: ${PLAYERS.map((pl, i) => `${pl.name} ${(folds[pl.id] * 100).toFixed(0)}%, bets ${stat[i].up}`).join('; ')}. ${((Date.now() - t0) / turns).toFixed(2)} ms a decision`);
