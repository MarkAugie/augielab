// Every bet against all 216 rolls, checked a second way: with the dice sorted and written as text.
import { BETS, bet, hits } from '../../engine/bets.js';
import { ROLLS, odds } from '../../engine/odds.js';
import { check, same, throws, done } from '../helpers.js';

same(BETS.length, 50, 'spots on the table'); same(new Set(BETS.map(b => b.id)).size, 50, 'ids are unique'); same(ROLLS.length, 216, 'rolls');
throws(() => bet('s3'), 'total 3'); throws(() => bet('s18'), 'total 18'); throws(() => bet('p21'), 'p21');
function slow(id, dice) {
  const s = [...dice].sort().join(''), sum = eval([...s].join('+')), three = /^(.)\1\1$/.test(s), k = id[0], n = id.slice(1);
  if (id === 'small') return !three && sum < 11; if (id === 'big') return !three && sum > 10; if (id === 'any') return three;
  if (k === 'n') return s.split(n).length - 1; if (k === 'p') return new RegExp(`${n[0]}.*${n[1]}`).test(s);
  if (k === 'd') return s.includes(n + n); if (k === 't') return s === n + n + n; if (k === 's') return sum === Number(n);
}
for (const b of BETS) for (const r of ROLLS) check(hits(b, r) === Number(slow(b.id, r)), `${b.id} on ${r}`);
// ways to win, from the plan page
const ways = { small: 105, big: 105, number: 91, two: 30, double: 16, triple: 1, any: 6 }, sums = { 4: 3, 5: 6, 6: 10, 7: 15, 8: 21, 9: 25, 10: 27, 11: 27, 12: 25, 13: 21, 14: 15, 15: 10, 16: 6, 17: 3 };
for (const b of BETS) same(odds(b, 'ac').ways, b.kind === 'total' ? sums[b.total] : ways[b.kind], `ways for ${b.id}`);
done('All 50 bets on all 216 rolls.');
