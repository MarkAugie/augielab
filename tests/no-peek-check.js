// No Peek against a second play-through, written straight from the rules on augielab.dev/nopeek/.
import { Hand } from '../dave/engine/game.js';
import { slowBest, literalBest, compare } from './slow-checker.js';
import { recipe, seeded, mixed, check, same, done } from './helpers.js';

const game = recipe('no-peek'), DAVE = game.wildSets[0].wild, DON = game.wildSets[1].wild, PLAIN = { ranks: [], cards: [] }, HOUSE = { ranks: ['2', 'J'], cards: ['KD'] };
const quiet = e => (e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call');
function play(deck, { n, dealer, wild }) {
  const h = new Hand({ recipe: game, players: Array.from({ length: n }, () => ({ chips: 500 })), dealer, deck, natural: false, wild }), flips = []; let a;
  for (;;) { const e = h.next(a); a = undefined; if (e.type === 'flip') flips.push(e); if (e.type === 'end') return { h, end: e, flips }; if (e.type === 'turn') a = quiet(e); }
}
// ---- the second play-through: nobody folds ----
const RANK = { 2: '2', 11: 'J', 13: 'K' };
// 1 to 4 cards: let all the wild cards copy the same rank, and try every rank
const small = (cards, isWild) => { let best = null; for (let r = 2; r <= 14; r++) { const v = literalBest(cards.map(c => (isWild(c) ? { r, s: 0 } : c)), () => false); if (!best || compare(v, best) > 0) best = v; } return best; };
function reference(deck, n, dealer, wild) {
  const d = deck.slice(), hands = Array.from({ length: n }, () => []), up = hands.map(() => []); for (let k = 0; k < 7; k++) for (let i = 1; i <= n; i++) hands[(dealer + i) % n].push(d.pop());
  let after = null, last = null, lead = null; const flips = [];                      // after: the rank made wild by a queen; last: the card turned over just before
  const isWild = c => (wild.ranks || []).includes(RANK[c.r] || (c.r === 12 ? 'Q' : '')) || (wild.cards?.length > 0 && c.r === 13 && c.s === 2) || (after !== null && c.r === after);
  const worth = cards => (cards.length < 5 ? small(cards, isWild) : slowBest(cards, isWild)), beats = (a, b) => compare(worth(up[a]), worth(up[b])) > 0;
  let p = dealer;
  while (Array.from({ length: n }, (_, i) => i).some(i => i !== lead && up[i].length < 7)) {
    p = (p + 1) % n; if (p === lead || up[p].length === 7) continue;
    for (;;) {
      const c = hands[p][up[p].length]; up[p].push(c); flips.push([p, c.id]);
      if (wild.rule) { if (c.r === 12) after = null; else if (last?.r === 12) after = c.r; } last = c;
      if (lead === null) { lead = p; break; }
      for (let i = 0; i < n; i++) { const q = (dealer + 1 + i) % n; if (q !== p && q !== lead && up[q].length && beats(q, lead)) lead = q; }      // a new wild card can change who is in front
      if (beats(p, lead)) { lead = p; break; }
      if (up[p].length === 7) break;
    }
  }
  return { flips, lead };
}
export function secondPlay(seed, HANDS) {
const rnd = seeded(seed); let wilds = 0, longest = 0;
for (let g = 0; g < HANDS; g++) {
  const deck = mixed(rnd), n = 2 + g % 6, dealer = g % n, wild = [DAVE, DON, DAVE, PLAIN, HOUSE][g % 5], r = play(deck, { n, dealer, wild }), want = reference(deck, n, dealer, wild);
  same(r.flips.map(e => [e.seat, e.card.id]), want.flips, `hand ${g}: the same cards turned over in the same order`); same(r.end.pots[0].winners, [want.lead], `hand ${g}: the same winner`);
  wilds += r.h.follow > 1; longest = Math.max(longest, r.flips.length); if (process.exitCode) break;
}
check(wilds > HANDS / 5 && longest > 40, 'long hands and wild ranks were tried');
done(`${HANDS} hands match (${wilds} ended with a wild rank, up to ${longest} cards turned over)`);
}
