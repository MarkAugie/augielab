// Whole hands with random players: no crashes, chips always add up, no card twice, side pots right.
import { Hand, MAX_RAISES } from '../dave/engine/game.js';
import { PRESETS } from '../dave/engine/rules.js';
import { score } from '../dave/engine/evaluate.js';
import { recipe, seeded, mixed, check, done } from './helpers.js';

// Criss Cross written out: any two of your own, with the column or the row of the cross
function cross(own, m, isWild) { let best = -1; for (const a of own) for (const b of own) if (a.id < b.id) best = Math.max(best, score([a, b, m.up, m.mid, m.dn], isWild), score([a, b, m.lf, m.mid, m.rt], isWild)); return best; }

export function wholeHands(id, HANDS, seed) {
const rnd = seeded(seed), pick = a => a[Math.floor(rnd() * a.length)], game = recipe(id), ball = id === 'baseball', stud = ball || id === 'axe', showdown = id === 'showdown-7', nopeek = id === 'no-peek', blind = nopeek || showdown;
const ends = { natural: 0, folds: 0, showdown: 0 }; let bought = 0, extras = 0, sidePots = 0, most = 0;
for (let g = 0; g < HANDS; g++) {
  const n = 2 + g % (game.players.max - 1), stack = pick([12, 60, 400]);
  const players = Array.from({ length: n }, () => ({ chips: 1 + Math.floor(rnd() * stack) }));
  const before = players.reduce((t, p) => t + p.chips, 0);
  const h = new Hand({ recipe: game, players, dealer: g % n, deck: mixed(rnd), wild: pick([undefined, ...(game.wildSets || []).map(w => w.wild), PRESETS.none.wild, PRESETS.dave.wild, ...(game.wild.middle ? [game.wild, { ...game.wild, middle: 'rank' }, { ranks: ['7'], cards: ['AS'], middle: 'card' }] : [])]), natural: rnd() < .7, ...(g % 2 ? { ante: 1, bet: 1, limit: 25 } : {}), ...(ball && g % 3 === 0 ? { extraPrice: 25 } : {}) });
  const foldy = rnd() * .5, put = players.map(() => 0); let ev, answer, amount, dead = 0, raises = 0, turns = 0, flips = 0, folded = new Set();
  while (true) {
    ev = h.next(answer, amount); answer = amount = undefined;
    if (ev.type === 'end') break;
    check(h.seats.reduce((t, s) => t + s.chips + s.inPot, h.dead) === before, `hand ${g}: chips lost during play`);
    if (nopeek && h.leader >= 0 && h.live().length > 1) check(!h.seats[h.leader].folded, `hand ${g}: a folded player is in front`);
    if (ev.type === 'reveal' || ev.type === 'flip') raises = 0;
    if (ev.type === 'deal') { if (ev.extra) extras++; raises = 0; check(!folded.has(ev.seat), `hand ${g}: card to a folded player`); }
    if (ev.type === 'ante') put[ev.seat] += ev.amount;
    if (ev.type === 'action' && ev.action === 'buy') dead += ev.paid;
    else if (ev.type === 'action') { put[ev.seat] += ev.paid; if (ev.action === 'raise') raises++; if (ev.action === 'fold') folded.add(ev.seat); check(raises <= MAX_RAISES, `hand ${g}: too many raises`); }
    if (ev.type === 'turn') {
      check(++turns < 900, `hand ${g}: betting never ends`);
      const can = Object.keys(ev.legal).filter(a => ev.legal[a]);
      if (blind) h.viewFor(ev.seat).seats.forEach(s => s.cards.forEach(c => check(c.up || c.card === null, `hand ${g}: somebody peeked`)));
      if (can.includes('buy')) { answer = rnd() < .5 ? 'buy' : 'pass'; continue; }
      if (can.includes('flip')) { check(can.length === 1 && !folded.has(ev.seat) && ++flips <= 7 * n, `hand ${g}: only flip`); answer = 'flip'; continue; }
      check(!folded.has(ev.seat) && h.seats[ev.seat].chips > 0, `hand ${g}: asked a player who can't act`);
      check(can.includes('check') !== can.includes('call') && can.includes('call') === can.includes('fold'), `hand ${g}: odd choices ${can}`);
      answer = can.includes('fold') && rnd() < foldy ? 'fold' : pick(can.filter(a => a !== 'fold'));
      if (['bet', 'raise'].includes(answer) && rnd() < .8) amount = 1 + Math.floor(rnd() * ev.max);
      // a player's view never gives away a hidden card
      const v = h.viewFor(ev.seat);
      v.shared.forEach((c, k) => check(c.card === (h.shared[k].up ? h.shared[k].card : null), `hand ${g}: hidden middle card visible`));
      v.seats.forEach((s, i) => s.cards.forEach((c, k) => check((i === ev.seat && !blind) || c.up ? c.card === h.seats[i].cards[k].card : c.card === null, `hand ${g}: hidden card visible`)));
    }
  }
  ends[ev.reason]++;
  const dealt = [...h.seats.flatMap(s => s.cards), ...h.shared].map(c => c.card.id); most = Math.max(most, dealt.length);
  check(new Set(dealt).size === dealt.length, `hand ${g}: a card was dealt twice`);
  check(h.over && h.seats.reduce((t, s) => t + s.chips, 0) === before && h.seats.every(s => s.chips >= 0 && Number.isInteger(s.chips)), `hand ${g}: chips don't add up`);
  if (ev.reason !== 'folds') for (const i of h.live()) check(ev.reason === 'natural' || (stud ? h.seats[i].cards.filter(c => !c.up).length === 3 && h.seats[i].cards.filter(c => c.up).length >= 4 : nopeek ? h.seats[i].cards.length === 7 && (i === h.leader || h.seats[i].cards.every(c => c.up)) : showdown ? h.seats[i].cards.length === 7 && h.seats[i].cards.every(c => c.up) : h.seats[i].cards.length === { elevator: 4, holdem: 2, 'criss-cross': 5 }[id] && h.shared.length === (id === 'elevator' ? 7 : 5) && h.shared.every(c => c.up)), `hand ${g}: wrong number of cards`);
  if (ev.pots.length > 1) sidePots++;

  // what a hand is worth, written out by hand for Elevator: 4 of your own and three in a line through the elevator card
  const mid = Object.fromEntries(h.shared.map(c => [c.slot, c.card])), best = i => (nopeek ? score(h.held(i), h.isWild) + (i === h.leader ? .5 : 0) : stud || showdown ? score(h.held(i), h.isWild) : id === 'holdem' ? score([...h.held(i), mid.c1, mid.c2, mid.c3, mid.c4, mid.c5], h.isWild) : id === 'criss-cross' ? cross(h.held(i), mid, h.isWild) : Math.max(...['14', '25', '36', '16', '34'].map(([a, b]) => score([...h.held(i), mid['s' + a], mid.E, mid['s' + b]], h.isWild))));
  // A second way to pay out: one chip level at a time.
  const live = h.live(), want = put.map(() => 0), value = i => (ev.reason === 'natural' ? 10 - (ev.pairs.find(p => p.seat === i)?.pair.suit ?? 10) : ev.reason === 'folds' ? 0 : best(i));
  let last = null;
  for (let level = 1; level <= Math.max(...put); level++) {
    const inn = put.map((_, i) => i).filter(i => put[i] >= level), able = inn.filter(i => live.includes(i));
    let win = last;
    if (inn.length === 1) win = inn; else if (able.length) { const top = Math.max(...able.map(value)); win = able.filter(i => value(i) === top); last = win; }
    for (const i of win) want[i] += inn.length / win.length;
  }
  if (dead) { const able = live.filter(i => ev.pots[0].winners.includes(i)); for (const i of able) want[i] += dead / able.length; bought++; }
  want.forEach((w, i) => check(Math.abs(w - ev.payout[i] - ev.refund[i]) <= ev.pots.length + 1e-6, `hand ${g} seat ${i}: paid ${ev.payout[i]}+${ev.refund[i]}, expected ${w.toFixed(2)}`));
}
const few = nopeek || id === 'holdem' || id === 'criss-cross';
check(ends.natural > (few ? 5 : 100) && (showdown ? ends.folds === 0 : ends.folds > 100) && ends.showdown > 100 && sidePots > 100 && (!ball || (extras > 100 && bought > 50)), 'every kind of ending was tried');
done(`${HANDS} hands of ${game.name}: ${JSON.stringify(ends)}, ${ball ? `${extras} extra cards from 4s, ` : ''}${sidePots} with side pots, most cards used ${most}`);
}
