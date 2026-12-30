// Every spot on the table, and which rolls it wins on. No screen code here.
// A roll is three numbers from 1 to 6, like [2, 5, 5].
// A bet is { id, kind, name, ... }. ids: small, big, n1..n6, p12..p56, d1..d6, t1..t6, any, s4..s17.
const bets = [
  { id: 'small', kind: 'small', name: 'Small' },
  { id: 'big', kind: 'big', name: 'Big' },
];
for (let n = 1; n <= 6; n++) bets.push({ id: `n${n}`, kind: 'number', n, name: `Number ${n}` });
for (let a = 1; a <= 6; a++) for (let b = a + 1; b <= 6; b++) bets.push({ id: `p${a}${b}`, kind: 'two', a, b, name: `${a} and ${b}` });
for (let n = 1; n <= 6; n++) bets.push({ id: `d${n}`, kind: 'double', n, name: `Double ${n}` });
for (let n = 1; n <= 6; n++) bets.push({ id: `t${n}`, kind: 'triple', n, name: `Triple ${n}` });
bets.push({ id: 'any', kind: 'any', name: 'Any triple' });
for (let s = 4; s <= 17; s++) bets.push({ id: `s${s}`, kind: 'total', total: s, name: `Total ${s}` });

export const BETS = Object.freeze(bets.map(b => Object.freeze(b)));
const byId = new Map(BETS.map(b => [b.id, b]));
export const isBet = id => byId.has(id);
export function bet(id) { const b = byId.get(id); if (!b) throw new Error(`No such bet: ${id}`); return b; }

export const total = dice => dice[0] + dice[1] + dice[2];
export const isTriple = dice => dice[0] === dice[1] && dice[1] === dice[2];
const count = (dice, n) => (dice[0] === n) + (dice[1] === n) + (dice[2] === n);

// 0 = the bet loses. 1 = it wins. For one number: on how many dice it shows (1, 2 or 3).
export function hits(b, dice) {
  const t = total(dice);
  switch (b.kind) {
    case 'small': return +(t >= 4 && t <= 10 && !isTriple(dice));
    case 'big': return +(t >= 11 && t <= 17 && !isTriple(dice));
    case 'number': return count(dice, b.n);
    case 'two': return +(count(dice, b.a) > 0 && count(dice, b.b) > 0);
    case 'double': return +(count(dice, b.n) >= 2);
    case 'triple': return +(count(dice, b.n) === 3);
    case 'any': return +isTriple(dice);
    case 'total': return +(t === b.total);            // a triple counts here: 2-2-2 wins on total 6
    default: throw new Error(`Unknown kind: ${b.kind}`);
  }
}
