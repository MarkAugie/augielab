// The coach's numbers, worked out again here a different way, and 10,000 rounds that always add up.
import { BETS, bet, hits } from '../../engine/bets.js';
import { playMany } from '../../engine/many.js';
import { odds, ROLLS } from '../../engine/odds.js';
import { roll } from '../../engine/roll.js';
import { PARTS, TABLES, winParts } from '../../engine/tables.js';
import { facts, shortLine, story, usual } from '../../ui/coach.js';
import { seeded, check, same, throws, done } from '../helpers.js';

for (const t of Object.keys(TABLES)) for (const b of BETS) {
  const f = facts(b.id, t), won = ROLLS.filter(r => hits(b, r)), back = won.reduce((s, r) => s + PARTS + winParts(t, b, hits(b, r)), 0), edge = 100 * (1 - back / (216 * PARTS));
  check(f.chance.startsWith(`${won.length} of the 216`), `${b.id} chance`); check(!/undefined|NaN/.test(Object.values(f).join()), `${b.id} words`);
  check(t === 'fair' ? f.house.startsWith('Nothing') : f.house.startsWith(`${+edge.toFixed(1)} of every 100`), `${t} ${b.id}: ${f.house} / ${edge}`);
  if (t !== 'fair') check(f.verdict.startsWith('No bet') === ['small', 'big'].includes(b.id), `${t} ${b.id}: ${f.verdict}`);
}
same(facts('small', 'ac').chance, '105 of the 216 ways three dice can land. That is about 49 times in 100.', 'small'); same(facts('t2', 'ac').chance, '1 of the 216 ways three dice can land. That is about 1 time in 216.', 'triple');
same([facts('small', 'ac').house, facts('t2', 'macau').house], ['2.8 of every 100 chips you bet, in the long run', '30.1 of every 100 chips you bet, in the long run'], 'the house');
same([facts('n3', 'ac').pays, facts('n3', 'ac').fair, facts('any', 'ac').fair], ['1, 2 or 3 for each chip', '1, 3 or 5 for each chip (one fair way to pay)', '35 for each chip'], 'pays'); same(shortLine('small', 'ac'), 'Small wins 49% of rolls', 'short'); same(shortLine('t1', 'ac'), 'Triple 1 wins 0.5% of rolls', 'short');

// the same bytes, played round by round here, give the same chips
const bytes = seed => { const r = seeded(seed); return () => Math.floor(r() * 256); };
for (let s = 0; s < 60; s++) {
  const b = BETS[s * 7 % 50], chips = [1, 5, 25, 100][s % 4], table = Object.keys(TABLES)[s % 3], r = playMany({ id: b.id, chips, table, every: 50, nextByte: bytes(s) }), next = bytes(s); let p = 1000 * PARTS, wins = 0, high = p, low = p;
  for (let n = 1; n <= r.rounds; n++) { check(p >= chips * PARTS, 'enough chips to bet'); const h = hits(b, roll(next)); if (h) { wins++; p += chips * winParts(table, b, h); } else p -= chips * PARTS; high = Math.max(high, p); low = Math.min(low, p); if (n % 50 === 0) same(r.line[n / 50], [n, p], `line at ${n}`); }
  same([r.parts, r.wins, r.high, r.low, r.bet], [p, wins, high, low, r.rounds * chips], `run ${s}`); check(p >= 0 && Number.isInteger(p), 'whole parts'); check(r.broke ? r.rounds < 10000 && p < chips * PARTS : r.rounds === 10000, 'stops for the right reason'); same(r.line.at(-1), [r.rounds, p], 'ends at the end');
  check(!/undefined|NaN/.test(story(r, { id: b.id, chips, table })), 'story');
}
// on average it costs what the odds say (1-chip bets on Small never go broke in practice)
let sum = 0; const N = 40; for (let i = 0; i < N; i++) sum += 1000 - playMany({ id: 'small', chips: 1, table: 'ac', nextByte: bytes(900 + i) }).parts / PARTS;
const want = odds(bet('small'), 'ac').edge * 10000; check(Math.abs(sum / N - want) < 4 * 100 / Math.sqrt(N), `average loss ${sum / N}, the odds say ${want}`);
const real = playMany({ id: 'big', chips: 1, table: 'ac' }); check(real.rounds === 10000 && Math.abs(real.wins - 4861) < 300, `the browser generator: ${real.wins} wins`); throws(() => playMany({ id: 'nope', chips: 1, table: 'ac' }), 'no such bet');
// what the story calls usual is what runs really do: "most" = more than half of them, "often" = at least 4 in 10
for (const [id, chips, table] of [['t1', 100, 'ac'], ['s4', 100, 'macau'], ['t1', 25, 'ac'], ['any', 100, 'ac'], ['small', 100, 'ac'], ['small', 5, 'ac'], ['n3', 25, 'ac'], ['t2', 5, 'ac'], ['p12', 5, 'macau'], ['s5', 1, 'macau'], ['s7', 1, 'ac'], ['t1', 100, 'fair']]) {
  const how = { id, chips, table }, text = usual(how), ends = Array.from({ length: 600 }, (_, i) => playMany({ ...how, nextByte: bytes(5000 + i) }).rounds), num = +(text.match(/(?:just|about) ([\d,]+)/)?.[1] || '0').replace(/,/g, '');
  if (/^Most runs/.test(text)) check(ends.filter(n => n === num).length > 300, `${id} ${chips}: ${text}`); else if (/Often it is fewer/.test(text)) check(ends.filter(n => n < num).length >= 240, `${id} ${chips}: ${text} (${ends.filter(n => n < num).length} of 600 sooner)`); else check(false, `${id} ${chips} ${table}: ${text}`);
}
for (const [id, table] of [['small', 'ac'], ['n3', 'ac'], ['big', 'macau']]) { const text = usual({ id, chips: 1, table }), says = +text.match(/cost ([\d,]+)/)[1].replace(/,/g, ''), mean = Array.from({ length: 300 }, (_, i) => 1000 - playMany({ id, chips: 1, table, nextByte: bytes(9000 + i) }).parts / PARTS).reduce((a, b) => a + b) / 300; check(Math.abs(mean - says) < 40, `${id}: says ${says}, really ${mean}`); }
for (const [id, chips] of [['small', 25], ['small', 100], ['n3', 25], ['p12', 25], ['s10', 100], ['any', 5], ['d1', 5], ['t1', 5]]) { const out = Array.from({ length: 300 }, (_, i) => playMany({ id, chips, table: 'fair', nextByte: bytes(7000 + i) }).broke).filter(Boolean).length; check(/most runs still run out/.test(usual({ id, chips, table: 'fair' })) && out > 150, `fair ${id} ${chips}: ${out} of 300 ran out`); }
for (const [id, chips] of [['small', 5], ['n3', 5], ['p12', 5], ['s10', 1], ['any', 1]]) { const out = Array.from({ length: 300 }, (_, i) => playMany({ id, chips, table: 'fair', nextByte: bytes(8000 + i) }).broke).filter(Boolean).length; check(/bad luck can still/.test(usual({ id, chips, table: 'fair' })) && out < 165, `fair ${id} ${chips}: ${out} of 300 ran out`); }
const tell = (parts, rounds, table = 'ac') => story({ rounds, wins: 5, parts, broke: rounds < 10000 }, { id: 'small', chips: 100, table }); check(tell(0, 80).startsWith('<b>Out of chips after 80'), 'out'); check(/^<b>Too few chips.*25\.71 left/.test(tell(9000, 80, 'fair')), `too few: ${tell(9000, 80, 'fair')}`); check(/just what you started/.test(tell(349920, 10000, 'fair')), 'a hair less is the same');
done('The coach agrees with a second count, and 10,000 rounds add up.');
