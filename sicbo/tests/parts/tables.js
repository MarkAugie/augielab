// The pay tables, typed in a second time from the sources, and the house edge of each.
import { BETS, bet } from '../../engine/bets.js';
import { PARTS, TABLES, winParts, chipText, paysText, shortText, holdText } from '../../engine/tables.js';
import { odds } from '../../engine/odds.js';
import { check, same, throws, done } from '../helpers.js';

const pays = (t, id, h) => winParts(t, bet(id), h) / PARTS;
//         small n×1 n×2 n×3 two double any triple | totals 4 to 10
const want = { ac: [1, 1, 2, 3, 5, 10, 30, 180, 60, 30, 17, 12, 8, 6, 6], macau: [1, 1, 2, 3, 5, 8, 24, 150, 50, 18, 14, 12, 8, 6, 6] };
for (const [t, w] of Object.entries(want)) {
  same([pays(t, 'small'), pays(t, 'n3', 1), pays(t, 'n3', 2), pays(t, 'n3', 3), pays(t, 'p25'), pays(t, 'd4'), pays(t, 'any'), pays(t, 't6'), ...[4, 5, 6, 7, 8, 9, 10].map(s => pays(t, 's' + s))], w, t);
}
for (const t in TABLES) { same(pays(t, 'big'), pays(t, 'small'), 'big pays like small'); for (let s = 4; s <= 10; s++) same(pays(t, 's' + (21 - s)), pays(t, 's' + s), `total ${21 - s} pays like ${s}`); }
for (const t in TABLES) for (const b of BETS) for (const h of b.kind === 'number' ? [1, 2, 3] : [1]) {
  const p = b.kind === 'number' ? TABLES[t].number[h - 1] : b.kind === 'total' ? TABLES[t].total[Math.min(b.total, 21 - b.total)] : TABLES[t][b.kind];
  check(Math.abs(p * PARTS - Math.round(p * PARTS)) < 1e-9, `${t} ${b.id}: payout is not a whole number of parts`);
}
for (const b of BETS) { same(odds(b, 'fair').lost, 0, `fair table, ${b.id}`); for (const t of ['ac', 'macau']) check(odds(b, t).lost > 0, `${t}, ${b.id}: the house should have an edge`); check(odds(b, 'macau').edge >= odds(b, 'ac').edge, `Macau is never better on ${b.id}`); }
// published house edges, in percent (Atlantic City, then Macau)
const edges = { small: [2.78, 2.78], n1: [7.87, 7.87], p12: [16.67, 16.67], d1: [18.52, 33.33], any: [13.89, 30.56], t1: [16.20, 30.09], s4: [15.28, 29.17], s5: [13.89, 47.22], s6: [16.67, 30.56], s7: [9.72, 9.72], s8: [12.5, 12.5], s9: [18.98, 18.98], s10: [12.5, 12.5] };
for (const [id, [a, m]] of Object.entries(edges)) { same((odds(bet(id), 'ac').edge * 100).toFixed(2), a.toFixed(2), `Atlantic City edge ${id}`); same((odds(bet(id), 'macau').edge * 100).toFixed(2), m.toFixed(2), `Macau edge ${id}`); }
same([350, 370, 0, -350, 1234 * 350, -371].map(p => chipText(p)), ['1', '1.06', '0', '−1', '1,234', '−1.06'], 'chip amounts');
same([349, 349999, 350, 370, 0, 350 * 1234 + 175].map(p => chipText(p, { down: true })), ['0.99', '999.99', '1', '1.05', '0', '1,234.50'], 'chips you hold are rounded down');
same([paysText('ac', bet('n1')), paysText('fair', bet('n1')), paysText('fair', bet('small')), paysText('fair', bet('d1')), paysText('ac', bet('s4'))], ['1, 2 or 3', '1, 3 or 5', '1.06', '12.5', '60'], 'what it pays');
same([1, 1.06, 9.29, 9.96, 46.43, 999.4, 999.6, 1500, 9949, 9951, 90000].map(n => shortText(n * PARTS)), ['1', '1', '9.2', '9.9', '46', '999', '999', '1.5k', '9.9k', '9.9k', '90k'], 'short amounts');
same([349, 1234.5 * PARTS, 24814857 * 3.5, 12399999 * PARTS].map(holdText), ['0.99', '1,234.50', '248,148', '12.3M'], 'chips in the bar');
throws(() => winParts('vegas', bet('small')), 'unknown table');
done('Atlantic City and Macau match the sources; Fair has no edge at all.');
