// Roll history and scores: counted again by hand over random games, and broken saves do no harm.
import { BETS, isBet } from '../../engine/bets.js';
import * as R from '../../engine/round.js';
import { addRound, KEEP, kindOf, newRecord, readRecord, tally } from '../../engine/record.js';
import { roll } from '../../engine/roll.js';
import { seeded, check, same, done } from '../helpers.js';

const rnd = seeded(77), byte = () => Math.floor(rnd() * 256);
for (let g = 0; g < 60; g++) {
  const game = R.newGame(['ac', 'macau', 'fair'][g % 3]); let rec = newRecord(game.parts); const all = []; let won = 0, best = 0, most = game.parts, run = 0, longest = 0;
  for (let i = 0; i < 160; i++) {
    if (R.isBroke(game)) R.rebuy(game);
    for (let k = 0; k < 4; k++) R.place(game, BETS[Math.floor(rnd() * 50)].id, [1, 5, 25][Math.floor(rnd() * 3)]); if (!R.staked(game.bets)) continue;
    const r = R.settle(game, roll(byte)); addRound(rec, r, game.parts); all.push(r.dice); if (r.net > 0) { won++; run++; } else run = 0; longest = Math.max(longest, run); best = Math.max(best, r.net); most = Math.max(most, game.parts);
    if (i % 40 === 0) rec = readRecord(JSON.parse(JSON.stringify(rec)), game.parts, isBet);                 // save and load on the way
  }
  same([rec.rounds, rec.won, rec.bestWin, rec.most, rec.bestStreak, rec.streak], [all.length, won, best, most, longest, run], `game ${g}`); same(rec.rolls, all.slice(-KEEP), `rolls ${g}`); check(rec.bestOn ? isBet(rec.bestOn) : best === 0, 'best bet');
  const t = tally(rec.rolls); same(t.small + t.big + t.triple, rec.rolls.length, 'tally'); same(t.triple, rec.rolls.filter(d => new Set(d).size === 1).length, 'triples');
}
same([kindOf([2, 2, 2]), kindOf([4, 3, 3]), kindOf([4, 4, 3])], ['triple', 'small', 'big'], 'kinds');
for (const junk of [null, 5, 'x', [], {}, { rolls: 7 }, { rolls: [[1, 2], [7, 1, 1], ['1', 2, 3], null] }, { rounds: -4, won: 1.5, most: NaN, bestOn: '__proto__' }, { rounds: '9', refills: 1e99 }]) same(readRecord(junk, 350, isBet), newRecord(350), `junk ${JSON.stringify(junk)}`);
same(readRecord({ rolls: Array(500).fill([1, 2, 3]), rounds: 3, won: 9 }, 350, isBet).rolls.length, KEEP, 'long list'); same(readRecord({ rounds: 3, won: 9 }, 350, isBet).won, 3, 'won more than played');
done('History and scores match a second count.');
