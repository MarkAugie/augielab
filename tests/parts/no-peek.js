// No Peek against a second play-through, written straight from the rules on augielab.dev/nopeek/.
import { Hand } from '../../dave/engine/game.js';
import { compileWild, wildText } from '../../dave/engine/rules.js';
import { chanceToWin } from '../../dave/engine/odds.js';
import { numbers } from '../../dave/coach/coach.js';
import { slowBest, literalBest, compare } from '../slow-checker.js';
import { recipe, seeded, mixed, stacked, check, same, done } from '../helpers.js';

const game = recipe('no-peek'), rnd = seeded(727), DAVE = game.wildSets[0].wild, DON = game.wildSets[1].wild, PLAIN = { ranks: [], cards: [] }, HOUSE = { ranks: ['2', 'J'], cards: ['KD'] };
const quiet = e => (e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call');
function play(deck, { n = 3, dealer = 0, answers = quiet, ...rest } = {}) {
  const h = new Hand({ recipe: game, players: Array.from({ length: n }, () => ({ chips: 500 })), dealer, deck, natural: false, ...rest }), log = []; let a;
  for (;;) { const e = h.next(a); a = undefined; log.push(e); if (e.type === 'end') return { h, log, end: e, flips: log.filter(x => x.type === 'flip') }; if (e.type === 'turn') a = answers(e, h); }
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
let wilds = 0, longest = 0;
for (let g = 0; g < 900; g++) {
  const deck = mixed(rnd), n = 2 + g % 6, dealer = g % n, wild = [DAVE, DON, DAVE, PLAIN, HOUSE][g % 5], r = play(deck, { n, dealer, wild }), want = reference(deck, n, dealer, wild);
  same(r.flips.map(e => [e.seat, e.card.id]), want.flips, `hand ${g}: the same cards turned over in the same order`); same(r.end.pots[0].winners, [want.lead], `hand ${g}: the same winner`);
  wilds += r.h.follow > 1; longest = Math.max(longest, r.flips.length); if (process.exitCode) break;
}
check(wilds > 200 && longest > 40, 'long hands and wild ranks were tried');
// ---- the queen ----
// two players, seat 1 starts: seat 1 gets cards 1 3 5 .. 13, seat 0 gets 2 4 .. 14
let g = play(stacked('QS 5D 9C 9H 2D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, wild: DAVE });
same(g.flips.slice(0, 2).map(e => [e.seat, e.follow, e.leader]), [[1, 1, 1], [0, 5, 0]], 'the card after the queen is wild, for whoever turns it over, and a lone wild card counts as an ace');
g = play(stacked('QS KD QH 9H 5D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, wild: DAVE });      // Q, then K wild (beats), then seat 1 turns the second queen
same([g.flips[1].follow, g.flips[2].follow], [13, 1], 'a new queen ends the old wild card');
g = play(stacked('QS KD QH 9H 5D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, wild: DON }); check(g.h.isWild({ r: 12, s: 0, id: 10 }), 'Father Don edition: queens are wild too');
same([wildText(DAVE), wildText(DAVE, 1), wildText(DAVE, 9), wildText(DON, 9), wildText(DON, 12)], ['Nothing yet', 'Nothing yet', '9s', '9s and Queens', 'Queens'], 'wild card text');
// ---- nobody looks ----
{ const h = new Hand({ recipe: game, players: [{ chips: 9 }, { chips: 9 }], deck: mixed(rnd) }); let e; do e = h.next(); while (e.type !== 'turn'); const v = h.viewFor(1); check(v.seats.every(s => s.cards.length === 7 && s.cards.every(c => c.card === null)), 'your own cards are hidden from you too'); same(h.held(1), [], 'and they do not count yet'); }
// ---- betting ----
g = play(mixed(seeded(3)), { n: 4 }); { const L = g.log; L.forEach((e, i) => { if (e.type === 'flip' && L[i + 1]?.type === 'turn' && L[i + 1].legal.check) check(L[i + 1].seat === e.leader, 'the best hand showing bets first'); }); }
g = play(mixed(seeded(4)), { n: 4, answers: (e, h) => (e.legal.flip ? 'flip' : e.legal.bet && h.leader === e.seat ? 'bet' : e.legal.fold ? (h.leader === e.seat ? 'raise' : 'fold') : 'check') }); same(g.end.reason, 'folds', 'everyone folds to the first bet');
{ // the player in front folds: the best of the others takes over
  let seen = 0; for (let k = 0; k < 300; k++) { const r = play(mixed(rnd), { n: 4, wild: PLAIN, answers: (e, h) => (e.legal.flip ? 'flip' : e.legal.fold ? (h.leader === e.seat && h.live().length > 2 ? (seen++, 'fold') : 'call') : e.legal.bet && h.leader !== e.seat && rnd() < .3 ? 'bet' : 'check') }); const best = r.h.live(); check(r.end.reason === 'folds' || best.every(i => r.end.hands[i].score <= r.end.hands[r.end.pots[0].winners[0]].score), 'the best hand still in wins'); } check(seen > 20, 'leaders did fold'); }
// ---- natural 7s, if switched on ----
g = play(stacked('7S 5D 7H 9H 2D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, natural: true, wild: PLAIN }); check(g.end.reason === 'showdown' || g.end.pots[0].winners[0] === 1, 'natural 7s');
g = play(stacked('7S 8D 7H 9H 2D 3C 4S 8C 6H JC 10D KS 3H AS'), { n: 2, natural: true, wild: PLAIN }); same([g.end.reason, g.end.pots[0].winners, g.flips.length], ['natural', [1], 3], 'natural 7s count as soon as both are turned over');
// ---- the odds against playing the real game many times with the same cards showing ----
for (let k = 0; k < 6; k++) {
  const n = 2 + k % 4, deck = mixed(rnd), wild = k % 2 ? DON : DAVE, stopAt = 2 + k * 3, start = () => ({ t: 0 }), run = (dk, stop) => { const h = new Hand({ recipe: game, players: Array.from({ length: n }, () => ({ chips: 500 })), deck: dk, wild, natural: false }); let a, t = 0; for (;;) { const e = h.next(a); a = undefined; if (e.type === 'end') return { h, e }; if (e.type === 'turn') { if (++t === stop) return { h, e, turn: true }; a = quiet(e); } } };
  const at = run(deck, stopAt); if (!at.turn) continue;
  const me = at.e.seat, view = at.h.viewFor(me), p = chanceToWin(view, { tries: 6000, random: rnd, maxMs: 1e9 }).win;
  // shuffle only the cards nobody has seen, keep the rest where they are, and play on
  const shown = new Set(at.h.seats.flatMap(s => s.cards.filter(c => c.up).map(c => c.card.id))); let won = 0; const N = 2500;
  for (let i = 0; i < N; i++) { const hid = mixed(rnd).filter(c => !shown.has(c.id)), dk = deck.map(c => (shown.has(c.id) ? c : hid.pop())), r = run(dk, 0); won += r.e.payout[me] > 0 ? 1 : 0; }
  check(Math.abs(p - won / N) < .035, `odds after ${stopAt} turns with ${n} players: ${p} against ${won / N}`);
  const c = numbers(view, at.e, { tries: 3000, random: rnd, maxMs: 1e9 }); check(Math.abs(c.win - p) < .04 && (!at.e.legal.flip || (c.flip.mine && c.flip.beat >= c.flip.next - .04)), 'the coach agrees');
}
done(`900 hands against a second play-through (${wilds} ended with a wild rank, up to ${longest} cards turned over), queens, folding leaders, odds`);
