// The coach: honest numbers, the right move for the price, and a fair look back.
import { Hand } from '../../dave/engine/game.js';
import { numbers, advice, review, cardList, CLOSE } from '../../dave/coach/coach.js';
import { DECK } from '../../dave/engine/deck.js';
import { potOdds, chanceToWin, playOut, NATURAL } from '../../dave/engine/odds.js';
import { recipe, seeded, mixed, stacked, cards, check, same, done } from '../helpers.js';

const ball = recipe('baseball'), rnd = seeded(4242), opts = { tries: 4000, random: rnd, maxMs: 1e9 };
const near = (a, b, d, what) => check(Math.abs(a - b) <= d, `${what}: got ${a}, wanted about ${b}`);
// Plays a stacked deck until seat `me` has been asked `times` times.
function until(text, { me = 1, times = 1, answer = e => (e.legal.check ? 'check' : 'call'), n = 2, ...rest } = {}) {
  const h = new Hand({ recipe: ball, players: Array.from({ length: n }, () => ({ chips: 500 })), deck: stacked(text), ...rest }); let e, a;
  for (;;) { e = h.next(a); a = undefined; if (e.type === 'end') throw new Error('hand over: ' + text); if (e.type !== 'turn') continue; if (e.seat === me && !--times) return { h, e, view: h.viewFor(me) }; a = answer(e, h); }
}

// ---- known odds, no wild cards ----
{ // a flush in 7 cards from nothing is 3.06% (3.03% flush + 0.03% straight flush); the last card completes a four-flush 9 times in 46 or so
  const base = { ...ball, triggers: [], special: undefined, wild: {} };
  let any = 0, all = 0;
  for (let g = 0; g < 60; g++) { const h = new Hand({ recipe: base, players: [{ chips: 9 }, { chips: 9 }], deck: mixed(rnd) }); let e; do e = h.next(); while (e.type !== 'turn'); const v = h.viewFor(0); v.seats.forEach(s => { s.cards = []; }); v.stepIndex = 0; const n = numbers(v, e, { ...opts, tries: 3000 }); any += n.end[5] - n.end[6]; all += n.end[0]; }
  near(any / 60, .0303, .004, 'chance of exactly a flush in 7 cards'); near(all / 60, 1, 1e-9, 'every hand is at least a high card');
}
{ const { e, view } = until('AS 2D KS 3C 5H 8D 9S 10C 4S QD 6D JD', { wild: {}, natural: false, times: 4 }); // AS KS 9S 4S + two reds, one card to come
  const n = numbers(view, e, opts);
  same([n.now.name, n.left, n.next.cards, n.next.what, n.next.helps], ['Ace high', 1, n.next.cards, 'one pair or better', n.next.helps], 'four spades: any pair or a flush helps');
  check(n.next.cards.includes('spade'), 'a spade is named: ' + n.next.cards); near(n.end[5], n.next.unseen ? (13 - 4) / n.next.unseen : 0, .02, 'the flush comes in 9 of the unseen cards');
}
// ---- outs, checked by hand ----
{ const { e, view } = until('KS 2D KH 8C 5H 7D', { natural: false }); // K K 5, wild 3s and 9s
  const n = numbers(view, e, opts);
  same([n.now.name, n.next.unseen, n.next.helps, n.next.what, n.next.cards], ['Pair of Kings', 48, 2 + 8 + 3, 'two pair or better', 'any King, 9, 5 or 3'], 'a pair of Kings and a 5');
}
{ const { e, view } = until('7S 2D KH 8C 5H 10D'); const n = numbers(view, e, opts); // one natural 7
  check(/any .*7/.test(n.next.cards) && n.natural > .1, 'a second 7 is an out: ' + n.next.cards + ' ' + n.natural); }
{ const { e, view } = until('KS 2D KH 8C 5H 10D 8H 6D 6C JD 10S QD 2H 4C', { natural: false, times: 5 }); const n = numbers(view, e, opts); same([n.next, n.left], [null, 0], 'after the last card nothing can help'); }
same(cardList(cards('KH KD 3S'), DECK.filter(c => c.r !== 14 && c.id !== cards('KS')[0].id && c.id !== cards('KC')[0].id)), 'any King, or 3♠\uFE0E', 'names what is left of a rank');
same(cardList(DECK, DECK), 'any card', 'everything helps');
{ // the list always names exactly the good cards
  for (let i = 0; i < 300; i++) { const d = mixed(rnd), un = d.slice(0, 20 + i % 30), good = un.filter(c => c.s === i % 4 || c.r === 2 + i % 13); const t = cardList(good, un); check(t.length > 0 && !/undefined|NaN/.test(t), 'list ' + t); } }

// ---- the numbers match the odds the players use ----
for (let g = 0; g < 12; g++) { const h = new Hand({ recipe: ball, players: Array(4).fill({ chips: 500 }), deck: mixed(rnd), natural: g % 2 === 0 }); let e, a, k = 0; for (;;) { e = h.next(a); a = undefined; if (e.type === 'end') break; if (e.type !== 'turn') continue; if (++k % 5 === 0) { const v = h.viewFor(e.seat), n = numbers(v, e, opts); near(n.win, chanceToWin(v, opts).win, .035, 'coach and players agree'); check(n.end.every((p, i) => !i || p <= n.end[i - 1]) && (!e.toCall || Math.abs(n.need - e.toCall / (n.pot + e.toCall)) < 1e-9), 'numbers fit together'); } a = e.legal.check ? (k % 3 ? 'check' : e.legal.bet ? 'bet' : 'check') : 'call'; } }

// ---- pot odds ----
{ const v = { me: 0, seats: [{ inPot: 5 }, { inPot: 15 }, { inPot: 20, folded: true }] }; same([potOdds(v, 10).pot, potOdds(v, 10).need], [35, 10 / 45], 'a short caller can only win what they match'); }

// ---- advice ----
const no = { fold: false, check: false, call: false, bet: false, raise: false }, pay = { ...no, fold: true, call: true, raise: true }, free = { ...no, check: true, bet: true };
const N = (win, live, toCall = 0, need = 0) => ({ win, live, toCall, need });
same(advice(N(.34, 4, 10, .2), pay).move, 'call', 'the example in the plan: 34% against 20%');
same(advice(N(.1, 4, 10, .2), pay).move, 'fold', 'too expensive'); same(advice(N(.7, 4, 10, .2), pay).move, 'raise', 'far ahead'); same(advice(N(.7, 4, 10, .2), { ...pay, raise: false }).move, 'call', 'no raise left');
same([advice(N(.21, 4, 10, .2), pay).close, advice(N(.19, 4, 10, .2), pay).move], [true, 'fold'], 'a close call says so');
same([advice(N(.5, 4), free).move, advice(N(.26, 4), free).move, advice(N(.9, 4), { ...free, bet: false }).move], ['bet', 'check', 'check'], 'nothing to pay');
for (let i = 0; i < 4000; i++) { const live = 2 + i % 7, w = rnd(), c = i % 2 ? 10 : 0, need = c ? rnd() * .5 : 0, legal = c ? { ...pay, raise: rnd() < .5 } : { ...free, bet: rnd() < .5 }, a = advice(N(w, live, c, need), legal, i % 4); check(legal[a.move] === true, `advice must be allowed: ${a.move}`); check(!(a.move === 'fold' && w > need + CLOSE) && !(['call', 'raise'].includes(a.move) && w < need - CLOSE), `advice against the price: ${a.move} ${w} ${need}`); check(!/undefined|NaN/.test(a.why), a.why); }

// ---- the look back ----
const look = (action, n, legal = pay) => review([{ round: 'Round 3', action, n, legal, raises: 0 }])[0];
same(look('call', N(.34, 4, 10, .2)), { round: 'Round 3', did: 'called', good: true, text: 'You had about 34% and needed 20%: good call.' }, 'the example in the plan');
same([look('call', N(.1, 4, 10, .2)).good, look('fold', N(.1, 4, 10, .2)).good, look('fold', N(.4, 4, 10, .2)).good, look('raise', N(.1, 4, 10, .2)).good, look('check', N(.6, 4), free).good, look('check', N(.2, 4), free).good, look('bet', N(.6, 4), free).good], [false, true, false, false, false, true, true], 'good and not so good choices');
check(look('raise', N(.57, 2, 10, .13)).good, 'raising a bit ahead is not a bluff');
// the reviewer's examples
same([look('check', N(.37, 4), free), look('check', N(.36, 4), free)].map(x => [x.good, x.text]), [[true, 'You had about 37%, and a fair share was 25%: fine, and a bet was fine too.'], [true, 'You had about 36%, and a fair share was 25%: good check.']], 'a check is not wrong by a hair');
same(look('call', N(.19, 4, 10, .2)).text, 'You had about 19% and needed 20%: a close one, fine either way.', 'a close call');
{ // the share of hands that end with my natural 7s counts every hand, also those ended by somebody else's
  let shown = 0, real = 0; for (let g = 0; g < 12; g++) { const h = new Hand({ recipe: ball, players: Array(4).fill({ chips: 500 }), deck: mixed(rnd) }); let e; do e = h.next(); while (e.type !== 'turn' && e.type !== 'end'); if (e.type === 'end') continue; const v = h.viewFor(1); shown += numbers(v, e, { ...opts, tries: 1500 }).natural; let m = 0; const t = playOut(v, { ...opts, tries: 1500 }, (_, x) => { if (x === NATURAL) m++; }); real += m / t; }
  near(shown, real, .25, 'natural 7s'); }
same(look('raise', N(.26, 4, 20, .3)).good, false, 'a raise is not good at a price that is too high for a call');
same(look('raise', N(.26, 4, 20, .3)).text, 'You had about 26% and needed 30%: the price was too high for that.', 'and the price is named');
// whoever follows the coach's advice is never told off
for (let i = 0; i < 3000; i++) { const c = i % 2 ? 10 : 0, n = N(rnd(), 2 + i % 6, c, c ? rnd() * .5 : 0), legal = c ? pay : free, raises = i % 4; const x = review([{ round: 'Round 1', action: advice(n, legal, raises).move, n, legal, raises }])[0]; check(x.good, `the coach contradicts itself: ${JSON.stringify([n, x])}`); }
done('Known odds, cards that help, pot odds, best move, look back');
