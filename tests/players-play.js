// The computer players finish hands and keep to their personality.
import { Hand } from '../dave/engine/game.js';
import { PLAYERS, decide, betAmount } from '../dave/ai/players.js';
import { recipe, seeded, mixed, check, done } from './helpers.js';

export function playersPlay(id, HANDS, seed) {
const game = recipe(id), rnd = seeded(seed);
// a table with every personality
const HOUSE = recipe('house'), sizes = {}, stat = PLAYERS.map(() => ({ asked: 0, fold: 0, up: 0, called: 0 })), ends = {};
let chips = PLAYERS.map(() => 500), bought = 0; const t0 = Date.now(); let turns = 0;
for (let g = 0; g < HANDS; g++) {
  chips = chips.map(c => (c < 5 ? (bought += 500, c + 500) : c));
  const h = new Hand({ recipe: game, players: chips.map(c => ({ chips: c })), dealer: g % 5, deck: mixed(rnd), ante: game.ante ?? HOUSE.ante, bet: 1, limit: HOUSE.limit, natural: game.special.on !== false }); let e, a, amount;
  for (;;) {
    e = h.next(a, amount); a = amount = undefined; if (e.type === 'end') break;
    if (e.type !== 'turn') continue;
    turns++; a = decide(PLAYERS[e.seat], h.viewFor(e.seat), e, { random: rnd, tries: 40, maxMs: 1e9 });
    if (a === 'bet' || a === 'raise') { amount = betAmount(PLAYERS[e.seat], h.viewFor(e.seat), e.max, HOUSE.amounts, rnd); sizes[amount] = (sizes[amount] || 0) + 1; }
    const s = stat[e.seat]; if (e.legal.fold) { s.asked++; if (a === 'fold') s.fold++; if (a === 'call') s.called++; } if (a === 'bet' || a === 'raise') s.up++;
  }
  ends[e.reason] = (ends[e.reason] || 0) + 1; chips = h.seats.map(s => s.chips);
  check(chips.reduce((t, c) => t + c, 0) === 2500 + bought, `hand ${g}: chips don't add up`);
}
const folds = Object.fromEntries(PLAYERS.map((pl, i) => [pl.id, stat[i].fold / stat[i].asked]));
if (id !== 'showdown-7') check(folds.carl > folds.sam && folds.sam > folds.chuck, `Carl should fold most and Chuck least: ${JSON.stringify(folds)}`);
check(ends.showdown > HANDS * .3 && (id === 'showdown-7' || ends.folds > (id === 'baseball' ? HANDS * .03 : 0)), `hands should end in different ways: ${JSON.stringify(ends)}`);
done(`${HANDS} hands of ${game.name}, ${JSON.stringify(ends)}. Folds when asked to pay: ${PLAYERS.map((pl, i) => `${pl.name} ${(folds[pl.id] * 100).toFixed(0)}%, bets ${stat[i].up}`).join('; ')}. ${((Date.now() - t0) / turns).toFixed(2)} ms a decision. Bets: ${JSON.stringify(sizes)}`);
}
