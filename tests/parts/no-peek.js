// No Peek: queens, betting, folding leaders, and the odds. The play-through check is in no-peek-check.js.
import { Hand } from '../../dave/engine/game.js';
import { compileWild, wildText, wildNews } from '../../dave/engine/rules.js';
import { chanceToWin } from '../../dave/engine/odds.js';
import { afterFlip } from '../../dave/engine/flip.js';
import { strip } from '../../dave/ui/coach-panel.js';
import { numbers } from '../../dave/coach/coach.js';
import { recipe, seeded, mixed, stacked, check, same, done } from '../helpers.js';

const game = recipe('no-peek'), rnd = seeded(727), DAVE = game.wildSets[0].wild, DON = game.wildSets[1].wild, PLAIN = { ranks: [], cards: [] };
const quiet = e => (e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call');
function play(deck, { n = 3, dealer = 0, answers = quiet, ...rest } = {}) {
  const h = new Hand({ recipe: game, players: Array.from({ length: n }, () => ({ chips: 500 })), dealer, deck, natural: false, ...rest }), log = []; let a;
  for (;;) { const e = h.next(a); a = undefined; log.push(e); if (e.type === 'end') return { h, log, end: e, flips: log.filter(x => x.type === 'flip') }; if (e.type === 'turn') a = answers(e, h); }
}
// ---- the queen ----
// two players, seat 1 starts: seat 1 gets cards 1 3 5 .. 13, seat 0 gets 2 4 .. 14
let g = play(stacked('QS 5D 9C 9H 2D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, wild: DAVE });
same(g.flips.slice(0, 2).map(e => [e.seat, e.follow, e.leader]), [[1, 1, 1], [0, 5, 0]], 'the card after the queen is wild, for whoever turns it over, and a lone wild card counts as an ace');
g = play(stacked('QS KD QH 9H 5D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, wild: DAVE });      // Q, then K wild (beats), then seat 1 turns the second queen
same([g.flips[1].follow, g.flips[2].follow], [13, 1], 'a new queen ends the old wild card');
g = play(stacked('QS KD QH 9H 5D 3C 4S 8D 6H JC 10D KS 3H AS'), { n: 2, wild: DON }); check(g.h.isWild({ r: 12, s: 0, id: 10 }), 'Father Don edition: queens are wild too');
same([wildText(DAVE), wildText(DAVE, 1), wildText(DAVE, 9), wildText(DON, 9), wildText(DON, 12)], ['Nothing yet', 'Nothing yet', '9s', '9s and Queens', 'Queens'], 'wild card text');
// the reviewer's examples: without the queen rule a queen changes nothing, and the last queen ends the changes
const Q = { r: 12 }, C9 = { r: 9 };
same([wildNews(PLAIN, 0, 0, Q), wildNews({ ranks: ['2', 'J'], cards: ['KD'] }, 0, 0, Q), wildNews(DAVE, 0, 0, C9)], ['', '', ''], 'nothing to say');
same([wildNews(DAVE, 0, 1, Q), wildNews(DAVE, 9, 1, Q), wildNews(DON, 1, 1, Q), wildNews(DAVE, 1, 9, C9)], ['The next card is wild.', '9s are not wild any more. The next card is wild.', 'The next card is wild too.', 'All 9s are wild now!'], 'news about the wild card');
same(wildNews({ rule: 'follow-the-queen', ranks: ['9'], cards: [] }, 9, 1, Q), 'The next card is wild.', 'a rank that is always wild stays wild');
{ // a tie for the lead goes to the first player left of the dealer, in the game as in the odds
  const up = [[C9, { r: 4 }], [], [C9, { r: 4 }], [{ r: 2 }]].map(u => u.map((c, i) => ({ s: 0, id: i, ...c }))); same([afterFlip(up, [2, 3, 0, 1], 3, 1, () => false).leader, afterFlip(up, [0, 1, 2, 3], 3, 1, () => false).leader], [2, 0], 'seat order settles a tie'); }
check(/for the rest of the hand/.test(strip({ win: .2, flip: { leader: 1, beat: .5, next: .1, left: 3, target: 'Pair of Kings', queens: 0, soon: false, now: '9s', mine: true } }, null)), 'no queens left');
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
done('Queens, betting, folding leaders, odds against the real game');
