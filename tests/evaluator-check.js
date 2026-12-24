// Fast evaluator against the slow checkers, on random hands. Three parts with different seeds run side by side.
import { DECK } from '../dave/engine/deck.js';
import { evaluate, score, CATS } from '../dave/engine/evaluate.js';
import { slowBest, literalBest, compare } from './slow-checker.js';
import { seeded, mixed, check, done } from './helpers.js';

const text = h => h.cards.map((c, i) => (h.isWild(c) ? '*' : '') + c.r + 'SHDC'[c.s]).join(' ');
export function compareRandomHands(seed, slowHands = 15000, literalHands = 500) {
  const rnd = seeded(seed * 7919), wildSeen = Array(8).fill(0), cats = Array(10).fill(0);
  // n cards of which w are wild (any cards can be the wild ones, the evaluator only sees the test)
  const make = (n, w) => { const c = mixed(rnd).slice(0, n), ids = new Set(c.slice(0, w).map(x => x.id)); return { cards: c.sort(() => rnd() - .5), isWild: x => ids.has(x.id) }; };
  const test = (h, truth) => {
    const e = evaluate(h.cards, h.isWild);
    check(compare([e.cat, ...e.tb], truth) === 0, `${text(h)}: fast ${[e.cat, ...e.tb]}, slow ${truth}`);
    check(e.score === score(h.cards, h.isWild), `${text(h)}: score and evaluate disagree`);
    // the five cards it shows really make that hand
    check(e.cards.length === Math.min(5, h.cards.length) && new Set(e.cards).size === e.cards.length && e.cards.every(c => h.cards.includes(c)), `${text(h)}: wrong cards shown`);
    const stand = new Map(e.stands.map(s => [s.card, s]));
    check(e.stands.every(s => h.isWild(s.card)) && e.cards.filter(h.isWild).length === stand.size, `${text(h)}: wild cards not explained`);
    const real = e.cards.map(c => { const s = stand.get(c); return s ? { r: s.r, s: s.s ?? 9 } : c; });
    if (e.cat === 5 || e.cat === 8) check(new Set(real.map(c => c.s)).size === 1, `${text(h)}: shown flush has two suits`);
    if (real.length === 5) check(compare(literalBest(real.map(c => ({ r: c.r, s: e.cat === 5 || e.cat === 8 ? c.s : c.s % 4 })), () => false), truth) >= 0, `${text(h)}: the stand-ins don't make the hand`);
    cats[e.cat]++; return e;
  };
  for (let i = 0; i < slowHands; i++) { const w = i % 8, n = Math.max(5, w, 5 + (i >> 3) % 7); wildSeen[w]++; const h = make(n, w); test(h, slowBest(h.cards, h.isWild)); }
  for (let i = 0; i < literalHands; i++) { const w = i % 25 === 0 ? 2 : i % 2, h = make(w === 2 ? 5 : 5 + i % 3, w); test(h, literalBest(h.cards, h.isWild)); }
  // 1 to 4 cards, what a player is showing
  for (let i = 0; i < literalHands; i++) { const n = 1 + i % 4, w = Math.min(n, (i >> 2) % 3), h = make(n, w); test(h, literalBest(h.cards, h.isWild)); }
  // two hands: both checkers name the same winner
  for (let i = 0; i < 300; i++) {
    const d = mixed(rnd), w = c => c.r === 3 || c.r === 9, a = d.slice(0, 7), b = d.slice(7, 14);
    check(Math.sign(score(a, w) - score(b, w)) === Math.sign(compare(slowBest(a, w), slowBest(b, w))), 'winner differs');
  }
  done(`${slowHands + 2 * literalHands} random hands agree with the slow checkers; wild cards 0-7: ${wildSeen.join(' ')}; ${CATS.map((c, i) => `${c} ${cats[i]}`).join(', ')}`);
}
