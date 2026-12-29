// Chips always add up: by hand, on all 216 rolls, and over thousands of random rounds.
import { BETS, bet, hits } from '../../engine/bets.js';
import { PARTS, TABLES, winParts } from '../../engine/tables.js';
import { ROLLS } from '../../engine/odds.js';
import { CHIPS, SPOT_LIMIT, START, newGame, place, undo, clear, same as again, settle, rebuy, worth, inHand, staked, isBroke, winners, pack, unpack } from '../../engine/round.js';
import { seeded, check, same, throws, done } from '../helpers.js';

// by hand
let g = newGame(); same([g.table, inHand(g)], ['ac', 1000], 'a new player');
place(g, 'small', 25); place(g, 's6', 5); place(g, 'n2', 1); place(g, 'd5', 5); same(inHand(g), 964, 'chips leave your hand');
let r = settle(g, [1, 2, 3]);                                    // small +25, total 6 +85, one 2 +1, double 5 loses 5
same([r.total, r.triple, r.staked, r.net / PARTS, inHand(g), r.wins.map(w => w.id), r.losses.map(w => w.id)], [6, false, 36, 106, 1106, ['small', 's6', 'n2'], ['d5']], 'roll 1-2-3');
same(again(g), '', 'same bets'); r = settle(g, [2, 2, 2]);         // a triple: small loses, total 6 +85, three 2s +3, double 5 loses
same([r.triple, r.net / PARTS, r.losses.map(w => w.id)], [true, -25 + 85 + 3 - 5, ['small', 'd5']], 'roll 2-2-2');
// undo, clear, same again
g = newGame(); same([undo(g), clear(g), again(g)], ['nothing', 'nothing', 'nothing'], 'nothing to do yet');
place(g, 'big', 100); place(g, 'big', 5); undo(g); same(g.bets, { big: 100 }, 'undo'); clear(g); same([g.bets, inHand(g)], [{}, 1000], 'clear'); undo(g); same([g.bets, inHand(g)], [{ big: 100 }, 900], 'undo a clear');
settle(g, [1, 1, 2]); same([undo(g), g.bets], ['nothing', {}], 'no undo after the roll'); place(g, 'any', 1); again(g); same([g.bets, inHand(g)], [{ big: 100 }, 800], 'same again replaces what is there'); undo(g); same([g.bets, inHand(g)], [{ any: 1 }, 899], 'undo same again');
// limits
g = newGame(); for (let i = 0; i < 10; i++) same(place(g, i % 2 ? 'small' : 'big', 100), '', 'bet it all'); same([place(g, 'any', 1), inHand(g)], ['chips', 0], 'no chips left');
g.parts = 5000 * PARTS; same([place(g, 'small', 1), g.bets.small], ['limit', SPOT_LIMIT], 'the spot is full');
g.bets = {}; g.last = { small: 500 }; g.parts = 499 * PARTS + 349; same(again(g), 'chips', 'same again needs enough chips');
throws(() => place(g, 'small', 7), 'a 7 chip'); throws(() => place(g, 'nope', 5), 'a bet that does not exist'); throws(() => settle(newGame(), [1, 2, 3]), 'a roll with no bets');
for (const d of [null, '123', [1, 2], [0, 1, 2], [1, 2, 7], [1, 2, 2.5]]) { const x = newGame(); place(x, 'small', 1); throws(() => settle(x, d), `roll ${d}`); same(inHand(x), 999, 'a bad roll changes nothing'); }
g = newGame(); g.parts = 349; check(isBroke(g), 'less than one chip is broke'); rebuy(g); same(inHand(g), START, 'free chips');
// every bet, every roll, every table
for (const t in TABLES) for (const b of BETS) for (const roll of ROLLS) {
  const x = newGame(t); place(x, b.id, 5); const s = settle(x, roll), h = hits(b, roll), want = h ? 5 * winParts(t, b, h) : -5 * PARTS;
  check(s.net === want && x.parts === START * PARTS + want && winners(roll).includes(b.id) === h > 0, `${t} ${b.id} on ${roll}`);
}
// random play
const rnd = seeded(2026), pick = a => a[Math.floor(rnd() * a.length)]; let rounds = 0;
for (let n = 0; n < 60; n++) {
  g = newGame(pick(Object.keys(TABLES)));
  for (let k = 0; k < 100; k++) {
    if (isBroke(g)) rebuy(g);
    const before = worth(g);
    for (let i = 0; i < 12; i++) { const a = rnd(); if (a < .75) place(g, pick(BETS).id, pick(CHIPS)); else if (a < .87) undo(g); else if (a < .92) clear(g); else again(g); check(worth(g) === before && g.parts >= 0 && Object.values(g.bets).every(v => v > 0 && v <= SPOT_LIMIT), 'moving chips changes nothing'); }
    if (rnd() < .2) g = unpack(JSON.parse(JSON.stringify(pack(g)))); check(worth(g) === before, 'saving keeps every chip');
    if (!staked(g.bets)) continue;
    const s = settle(g, pick(ROLLS)); rounds++; check(worth(g) === before + s.net && Number.isSafeInteger(g.parts) && s.staked === staked(g.last), 'the round adds up');
  }
}
// odd saves
for (const s of [null, 5, 'x', [], {}, { parts: -5 }, { parts: 1.5 }, { parts: '9' }, { parts: Number.MAX_SAFE_INTEGER }, { table: 'constructor' }, { bets: 'x', last: 4 }, { bets: { small: -5, big: 1.5, nope: 5, any: 5000 } }]) { const x = unpack(s); same([x.parts, x.bets, x.last, x.table], [START * PARTS, {}, {}, 'ac'], `odd save ${JSON.stringify(s)}`); }
done(`${rounds} random rounds, no chip lost.`);
