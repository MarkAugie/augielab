// Dave's games: known hands, dealt card by card. Also the settings in the recipe files that may still change.
import { readdirSync } from 'node:fs';
import { Hand } from '../../dave/engine/game.js';
import { compileWild, wildText } from '../../dave/engine/rules.js';
import { chanceToWin } from '../../dave/engine/odds.js';
import { choose } from '../../dave/engine/use.js';
import { resultText } from '../../dave/ui/table.js';
import { numbers, advice, review } from '../../dave/coach/coach.js';
import { recipe, cards, stacked, seeded, mixed, check, same, throws, done } from '../helpers.js';

const plain = t => t.replaceAll('\uFE0E', '');
const make = (id, text, o = {}) => new Hand({ recipe: o.recipe || recipe(id), players: (o.chips || [500, 500, 500]).map(chips => ({ chips })), dealer: 0, deck: stacked(text), ante: recipe(id).ante ?? 1, bet: 1, limit: 25, natural: recipe(id).special.on !== false, ...o.opts });
// everybody checks (or turns over a card) until stop(h, e) or the end
const run = (h, stop = () => false, act) => { let move, e; for (;;) { e = h.next(move); move = undefined; if (e.type === 'end' || stop(h, e)) return e; if (e.type === 'turn') move = act?.(h, e) || (e.legal.buy ? 'pass' : e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call'); } };

// ---- the rules for every game ----
const house = recipe('house'), all = house.games.map(recipe);
same([house.ante, house.limit, house.raises, house.chips.map(c => c.value)], [1, 25, 3, [1, 5, 25]], "Dave's betting");
same(all.filter(g => g.special.on !== false).map(g => g.id), ['axe'], 'the pair of 7s belongs to the Axe game only');
same(readdirSync(new URL('../../dave/games', import.meta.url)).filter(f => f !== 'house.json').map(f => f.slice(0, -5)).sort(), [...house.games].sort(), 'every recipe is in the menu');
for (const g of all) {
  const text = JSON.stringify([g.rules, g.learn]);
  check(!/ 10 chips|costs 10|ante of 5|1 to 25/.test(text), `${g.id}: old bet sizes in the texts`);
  for (const k of Object.keys(g.learn.steps)) check(g.steps[k], `${g.id}: lesson text for step ${k}, which does not exist`);
}

// ---- 2s, Jacks and the Axe ----
const isWild = compileWild(recipe('axe').wild); same(plain(wildText(recipe('axe').wild)), '2s, Jacks and K♦', 'wild cards');
let n = 0; for (const c of mixed(seeded(1))) if (isWild(c)) n++; same(n, 9, 'nine wild cards');
// order of dealing: seats 1, 2, 0
let h = make('axe', '7S 3C KH 7C 4C QH'), e = run(h); same([e.reason, e.pots[0].winners, h.seats[1].chips], ['natural', [1], 502], 'two natural 7s in the first two cards');
h = make('axe', '3S 7C KH 4C 5C QH 9S 7D 8H'); e = run(h); same([e.reason, e.pots[0].winners], ['natural', [2]], 'one 7 up and one down counts too');
h = make('axe', '7S 7H 3C 4C 5C QH 7D 7C 8H'); e = run(h); same([e.reason, e.pairs.map(p => p.seat), e.pots[0].winners], ['natural', [1, 2], [1]], 'two pairs at once: spades win');

h = make('axe', '7C 7S 3C 7D 9C 4C KS 7H 5C'); e = run(h); same([e.pots[0].winners, h.seats.flatMap(s => s.cards).length], [[2], 9], 'the first round of dealing is finished before the 7s count');
h = make('baseball', '2S 5D 6C 8S 10D JC 4H KD QC 4D', { chips: [100, 10, 100], opts: { extraPrice: 25 } }); { const acts = []; run(h, (x, ev) => { if (ev.type === 'action') acts.push(ev.action); }); same([acts[0], h.seats[1].cards.length], ['short', 7], 'too few chips for the extra card: it is said out loud'); }

// ---- Texas Hold'em ----
h = make('holdem', '2C 3C AH 7D 8D KD AS KS QS JS 10S'); const seen = [];
e = run(h, (x, ev) => { if (ev.type === 'turn' && ev.seat === 1) seen.push(x.shared.filter(c => c.up).length); });
same(seen, [0, 3, 4, 5], 'a bet before the flop, after 3, after 4 and after 5');
same([e.pots[0].winners, e.payout], [[0, 1, 2], [1, 1, 1]], 'the 5 in the middle are the best hand: split');
h = make('holdem', '2C 3C AH 7D 8D KD AS KS 4C 9D 9H'); e = run(h); same([e.pots[0].winners, e.hands[0].name], [[0], 'Two pair, Aces and Kings'], 'best 5 of 7');

// ---- Criss Cross ---- order: 5 cards each (1, 2, 0), then up, left, right, down, middle
same([choose([1, 2, 3, 4, 5], 2).length, choose([1, 2, 3], 2), choose([1], 2)], [10, [[1, 2], [1, 3], [2, 3]], [[1]]], 'ways to pick two');
const deal = (a, b, c) => { const [x, y, z] = [a, b, c].map(t => t.split(' ')); return x.map((_, i) => [x[i], y[i], z[i]].join(' ')).join(' '); };
const hands = deal('AS AH AD AC 2S', '4H 5H 9C 10D KC', '3D 8C 6S JC QD');
h = make('criss-cross', `${hands} KS 6H 7H 2D 9S`); const order = [];
e = run(h, (x, ev) => { if (ev.type === 'reveal') order.push([ev.slot, x.isWild(ev.card)]); });
same(order, [['up', false], ['lf', false], ['rt', false], ['dn', false], ['mid', true]], 'the middle card comes last and is wild');
same(e.hands.map(x => x.name), ['Three 6s', 'Three Aces', 'Straight flush, 8 high'], 'only two of the four aces count: three with the wild card, not five');
same([e.pots[0].winners, e.hands[2].line.name, h.round], [[2], 'the row', 5], 'five rounds of betting');
// the wild card: only the card, or its whole rank
check(!h.isWild(cards('9C')[0]) && h.isWild(cards('9S')[0]), 'only the middle card itself is wild');
const byRank = { ...recipe('criss-cross'), wild: { ranks: [], cards: [], middle: 'rank' } };
h = make('criss-cross', `${hands} KS 6H 7H 2D 9S`, { recipe: byRank }); run(h); check(h.isWild(cards('9C')[0]) && !h.isWild(cards('8C')[0]), 'or all the cards like it, if the recipe says so');
same([wildText({ middle: 'card' }), wildText({ middle: 'rank' }), plain(wildText({ middle: 'card' }, 0, cards('9S')[0])), wildText({ ranks: ['2'], middle: 'rank' }, 0, cards('9S')[0])], ['the middle card', 'every card like the middle one', '9♠', '2s and 9s'], 'in words'); throws(() => compileWild({ middle: 'all' }), 'an unknown rule');
{ const g = structuredClone(recipe('criss-cross')); g.steps[1].count = 4; const x = new Hand({ recipe: g, players: [{ chips: 9 }, { chips: 9 }], deck: mixed(seeded(5)), ante: 1, bet: 1 }); run(x); check(x.over && x.seats.every(s => s.cards.length === 4), 'four cards in the hand works too'); }

// ---- Showdown 7 ----
h = make('showdown-7', '', {}); let turns = []; e = run(h, (x, ev) => { if (ev.type === 'turn') { turns.push(ev.seat); check(ev.legal.flip && !ev.legal.fold && !ev.legal.check, 'only a card to turn over'); } });
same([turns.length, turns.slice(0, 4), h.round, e.total], [21, [1, 2, 0, 1], 0, 300], 'seven times around, no betting, 100 each');
h = make('showdown-7', '', { chips: [500, 40, 500] }); e = run(h); check(e.payout[1] === 0 || e.payout[1] === 120, 'someone short of chips can only win what they matched');
{ const g = structuredClone(recipe('showdown-7')); g.steps.splice(2, 1, { type: 'turn-up', count: 3 }, { type: 'bet', first: 'left-of-dealer' }, { type: 'turn-up', count: 4 }); const x = make('showdown-7', '', { recipe: g }); run(x); same([x.round, x.over], [1, true], 'betting in between works, if Dave wants it'); }

// ---- the odds: count what really happens from the same point, with the cards nobody can see dealt again ----
function real(id, stopAt, opts, N, seed) {
  const rnd = seeded(seed); let sum = 0, tries = 0, view, turn;
  const base = mixed(rnd), start = () => new Hand({ recipe: recipe(id), players: [{ chips: 500 }, { chips: 500 }, { chips: 500 }], dealer: 0, deck: base, ante: 1, bet: 1, limit: 25, natural: false, ...opts });
  const h0 = start(); turn = run(h0, stopAt); if (h0.over) return null; view = h0.viewFor(turn.seat);
  const known = new Set([...view.seats.flatMap(s => s.cards), ...view.shared].filter(c => c.card).map(c => c.card.id)), free = base.map((c, i) => i).filter(i => !known.has(base[i].id));
  for (; tries < N; tries++) {
    const deck = base.slice(), pool = free.map(i => base[i]); for (const i of free) { const j = Math.floor(rnd() * pool.length); deck[i] = pool[j]; pool[j] = pool.at(-1); pool.pop(); }
    const x = new Hand({ recipe: recipe(id), players: [{ chips: 500 }, { chips: 500 }, { chips: 500 }], dealer: 0, deck, ante: 1, bet: 1, limit: 25, natural: false, ...opts }), end = run(x, stopAt); if (end.type === 'end') { tries--; continue; }      // it ended before this point: not possible
    let move = end.legal.flip ? 'flip' : 'check', ev; do { ev = x.next(move); move = undefined; if (ev.type === 'turn') move = ev.legal.flip ? 'flip' : 'check'; } while (ev.type !== 'end');
    sum += ev.payout[turn.seat] / ev.total;
  }
  const c = chanceToWin(view, { tries: 4000, random: rnd, maxMs: 1e9 }).win; n = numbers(view, turn, { tries: 300, random: rnd, maxMs: 1e9 });
  check(Math.abs(sum / N - c) < .045, `${id}: the odds say ${c.toFixed(3)}, playing it out ${(sum / N).toFixed(3)}`);
  if (!turn.legal.flip) check(['check', 'bet'].includes(advice(n, turn.legal).move), `${id}: advice`);
  check(n.next ? n.next.helps <= n.next.unseen : n.left === 0, `${id}: next card`);
  return n;
}
const round = k => (x, ev) => ev.type === 'turn' && ev.legal.check && x.round === k, turned = k => (x, ev) => ev.type === 'turn' && ev.legal.flip && x.seats.reduce((t, s) => t + s.cards.filter(c => c.up).length, 0) === k;
for (const [id, at, opts] of [['holdem', round(1)], ['holdem', round(3)], ['criss-cross', round(1)], ['criss-cross', round(4)], ['criss-cross', round(4), { wild: byRank.wild }], ['criss-cross', round(5)], ['axe', round(2), { natural: true }], ['showdown-7', turned(4)], ['showdown-7', turned(13), { natural: true }], ['showdown-7', turned(19), { natural: true }]])
  for (const seed of [11, 12, 13]) real(id, at, opts, 2500, seed);

// ---- the coach's next card, in Criss Cross for the wild middle card ----
h = make('criss-cross', `${hands} KS 6H 7H 2D 9S`); e = run(h, (x, ev) => ev.type === 'turn' && x.round === 4); let v = h.viewFor(1), c = numbers(v, e, { tries: 50 });
same([c.next.helps, c.next.unseen, c.next.cards, c.next.what, c.left, c.now.name], [43, 43, 'any card', 'three of a kind', 1, 'Pair of Aces'], 'any middle card is wild, so any card helps');
h = make('holdem', '2C 3C AH 7D 8D KD AS KS 4C 9D 9H'); e = run(h, (x, ev) => ev.type === 'turn' && x.round === 1 && ev.seat === 0); c = numbers(h.viewFor(0), e, { tries: 50 }); same([c.next.many, c.next.cards, c.next.what, c.left], [3, 'any Ace or King', 'one pair', 5], "Hold'em before the flop");
h = make('showdown-7', ''); e = run(h, (x, ev) => ev.type === 'turn' && ev.seat === 1); c = numbers(h.viewFor(1), e, { tries: 50 }); same([c.next, c.left], [null, 7], 'no card yet: nothing to improve');

// ---- words: a split names no suit, an even bet is not "ahead" ----
h = make('holdem', '2C 3C AH 7D 8D KD AS KS QS JS 10S'); run(h); same(resultText(h, ['You', 'Betty', 'Sam'], 0).head, 'You, Betty and Sam split 3 chips: Royal flush.', 'split headline');
check(/about an even one/.test(review([{ round: 'Round 1', action: 'bet', legal: { bet: true }, raises: 0, n: { win: .2, live: 5, need: 0, toCall: 0 } }])[0].text), 'a bet at exactly a fair share');
done("Dave's games: betting, 7s, the Axe, Hold'em, Criss Cross, Showdown 7");
