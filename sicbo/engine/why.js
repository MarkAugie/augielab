// One plain line after a roll: why you won or lost. "6 + 2 + 2 = 10. That is Small, so Small pays."
import { bet, hits, isTriple, total } from './bets.js';

const DICE = ['No die shows', 'One die shows', 'Two dice show', 'All three dice show'];
const count = (dice, n) => dice.filter(d => d === n).length;
const label = b => (b.kind === 'two' ? `${b.a} with ${b.b}` : b.name);          // "Small and 2 and 5" would be hard to read
const list = a => (a.length === 1 ? a[0] : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

function one(b, dice) {
  const t = total(dice), sum = `${dice.join(' + ')} = ${t}`, won = hits(b, dice) > 0, so = `so ${b.name} ${won ? 'pays' : 'loses'}.`, c = count(dice, b.n);
  switch (b.kind) {
    case 'small': case 'big': return isTriple(dice) ? `${sum}, but that is a triple, ${so}` : `${sum}. That is ${t <= 10 ? 'Small' : 'Big'}, ${so}`;
    case 'total': return won ? `${sum}, ${so}` : `${sum}, not ${b.total}, ${so}`;
    case 'number': return `${DICE[c]} ${b.n}, ${so}`;
    case 'double': return `${c === 1 ? 'Only one die shows' : DICE[c]} ${b.n}, ${so}`;
    case 'triple': return `${c === 1 ? 'Only one die shows' : c === 2 ? 'Only two dice show' : DICE[c]} ${b.n}, ${so}`;
    case 'any': return won ? `All three dice show ${dice[0]}, ${so}` : `The three dice are not all alike, ${so}`;
    case 'two': { const a = count(dice, b.a), z = count(dice, b.b); return won ? `There is a ${b.a} and a ${b.b}, ${so}` : a || z ? `There is a ${a ? b.a : b.b} but no ${a ? b.b : b.a}, ${so}` : `There is no ${b.a} and no ${b.b}, ${so}`; }
  }
}
// ids: the bets you had down, one or more
export function why(dice, ids) {
  const bets = ids.map(bet); if (bets.length === 1) return one(bets[0], dice);
  const t = total(dice), won = bets.filter(b => hits(b, dice)), lost = bets.filter(b => !hits(b, dice));
  const part = (a, single, many) => (a.length > 2 || (bets.length > 3 && a.length > 1) ? `${a.length} bets ${many}` : `${list(a.map(label))} ${a.length === 1 ? single : many}`);
  const end = !lost.length ? `${part(won, 'pays', 'pay')}.` : !won.length ? `${bets.length === 2 ? 'Both' : `All ${bets.length}`} of your bets lose.` : `${part(won, 'pays', 'pay')}, ${part(lost, 'loses', 'lose')}.`;
  return `${dice.join(' + ')} = ${t}. ${bets.some(b => b.kind === 'small' || b.kind === 'big') ? `That is ${isTriple(dice) ? 'a triple' : t <= 10 ? 'Small' : 'Big'}. ` : ''}${end}`;
}
