// The one-line reason after a roll never says the wrong thing: read back and compared with the engine, for every bet and roll.
import { BETS, bet, hits } from '../../engine/bets.js';
import { ROLLS } from '../../engine/odds.js';
import { why } from '../../engine/why.js';
import { STEPS, where3and18, words } from '../../ui/lesson.js';
import { seeded, check, same, done } from '../helpers.js';

const say = (d, ...ids) => why(d, ids);
same(say([6, 2, 2], 'small'), '6 + 2 + 2 = 10. That is Small, so Small pays.', 'Mark’s example');
same(say([6, 5, 2], 'small'), '6 + 5 + 2 = 13. That is Big, so Small loses.', 'small loses');
same(say([2, 2, 2], 'small'), '2 + 2 + 2 = 6, but that is a triple, so Small loses.', 'triple');
same(say([5, 1, 5], 'n5'), 'Two dice show 5, so Number 5 pays.', 'number'); same(say([5, 1, 5], 'n2'), 'No die shows 2, so Number 2 loses.', 'no number');
same(say([4, 4, 1], 's9'), '4 + 4 + 1 = 9, so Total 9 pays.', 'total'); same(say([4, 4, 2], 's9'), '4 + 4 + 2 = 10, not 9, so Total 9 loses.', 'not that total');
same(say([4, 4, 2], 'd2'), 'Only one die shows 2, so Double 2 loses.', 'double'); same(say([4, 4, 2], 't4'), 'Only two dice show 4, so Triple 4 loses.', 'triple 4'); same(say([4, 4, 4], 'any'), 'All three dice show 4, so Any triple pays.', 'any');
same(say([1, 2, 5], 'p25'), 'There is a 2 and a 5, so 2 and 5 pays.', 'two'); same(say([1, 5, 5], 'p25'), 'There is a 5 but no 2, so 2 and 5 loses.', 'one of two'); same(say([1, 1, 3], 'p25'), 'There is no 2 and no 5, so 2 and 5 loses.', 'none of two');
same(say([1, 2, 5], 'small', 'big'), '1 + 2 + 5 = 8. That is Small. Small pays, Big loses.', 'two bets'); same(say([1, 2, 5], 'big', 'n6'), '1 + 2 + 5 = 8. That is Small. Both of your bets lose.', 'both lose');
same(say([1, 2, 5], 'small', 'p25', 's8', 'big'), '1 + 2 + 5 = 8. That is Small. 3 bets pay, Big loses.', 'many'); same(say([3, 3, 3], 'n3', 'any'), '3 + 3 + 3 = 9. Number 3 and Any triple pay.', 'both pay');
for (const b of BETS) for (const r of ROLLS) {
  const s = why(r, [b.id]), won = hits(b, r) > 0; check(s.endsWith(won ? `so ${b.name} pays.` : `so ${b.name} loses.`) && !/undefined|NaN/.test(s), `${b.id} on ${r}: ${s}`);
  const sum = s.match(/^(\d) \+ (\d) \+ (\d) = (\d+)/); if (sum) check(+sum[1] + +sum[2] + +sum[3] === +sum[4], `sum: ${s}`);
}
const rnd = seeded(5); for (let i = 0; i < 4000; i++) {
  const ids = BETS.map(b => b.id).filter(() => rnd() < .02 + rnd() * .3), r = ROLLS[Math.floor(rnd() * 216)]; if (ids.length < 2) continue; const s = why(r, ids), won = ids.filter(id => hits(bet(id), r)).length;
  check(won ? /pays?[.,]/.test(s) : /of your bets lose\.$/.test(s), `${ids} on ${r}: ${s}`); check(/undefined|NaN/.test(s) === false && s.length < 80, `short: ${s}`); const m = s.match(/(\d+) bets pay/); if (won > 2) check(m && +m[1] === won, `count: ${s}`);
}
// the lesson: real boxes, on the right tab, and the numbers it teaches are true
for (const st of STEPS) for (const id of st.boxes || []) { const b = bet(id); check(st.tab === { small: 'main', big: 'main', number: 'main', total: 'totals' }[b.kind] || st.tab === 'alike' && ['double', 'triple', 'any'].includes(b.kind), `${id} is on tab ${st.tab}`); }
const ways = id => ROLLS.filter(r => hits(bet(id), r)).length; same([Math.round(216 / ways('d3')), 216 / ways('any'), 216 / ways('t2')], [14, 36, 216], 'the lesson’s "1 time in"');
for (const [t, triple, four, double, once] of [['ac', '180', '60', '10', '5, twice 10, three times 15'], ['macau', '150', '50', '8', '5, twice 10, three times 15'], ['fair', '215', '71', '12.5', '5, twice 15, three times 25']]) {
  check(where3and18(t).endsWith(`they pay ${triple}.`), `3 and 18 on ${t}`); const all = STEPS.map(s => words(s.text, t) + words(s.after || '', t)); check(all[3].includes(`×${four} wins ${four} for each chip`) && all[3].includes(`they pay ${triple}.`), `totals step on ${t}`); check(all[4].includes(`pays ${double} for`) && all[2].includes(`you win ${once}.`), `numbers on ${t}`); check(!/undefined|NaN|=>/.test(all.join()), 'words');
}
same([ROLLS.filter(r => r[0] + r[1] + r[2] === 3), ROLLS.filter(r => r[0] + r[1] + r[2] === 18)], [[[1, 1, 1]], [[6, 6, 6]]], '3 and 18'); for (const t of ['ac', 'macau']) check(words(STEPS[1].after, t).endsWith('you win 5.'), `small on ${t}`); check(/bottom of the full table, and they pay 180\.$/.test(where3and18('ac', 'full')) && /<b>Alike<\/b> tab/.test(where3and18('ac')), 'where to look');
for (const place of ['tabs', 'tabsSoon', 'tabsButton', 'full', 'soon', 'button', 'lesson', 'unknown']) check(/triples\b.* they pay 180\.$/.test(where3and18('ac', place)) && !/undefined/.test(where3and18('ac', place)), `place ${place}`);
check(words(STEPS[3].text, 'ac').includes('tab (step 6), and they pay 180.') && STEPS[5].tab === 'alike', 'a phone lesson names the step');
check(words(STEPS[3].text, 'ac', true).includes('two steps from now') && !/tab<|full table/.test(words(STEPS[3].text, 'ac', true)) && STEPS[5].boxes.includes('t1'), 'a wide lesson never points at boxes it hides'); check(words(STEPS[1].after, 'fair').endsWith('you win 5.29.'), 'small on fair');
done('Every reason matches the engine.');
