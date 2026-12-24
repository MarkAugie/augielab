// Elevator with stacked decks: the lines through the elevator card, the order of the cards, the 7s, the coach.
import { Hand } from '../../dave/engine/game.js';
import { evaluateWith, scoreWith } from '../../dave/engine/use.js';
import { neededLine } from '../../dave/ui/table.js';
import { chanceToWin } from '../../dave/engine/odds.js';
import { numbers } from '../../dave/coach/coach.js';
import { slowBest, compare } from '../slow-checker.js';
import { recipe, seeded, mixed, stacked, cards, check, same, done } from '../helpers.js';

const lift = recipe('elevator'), rnd = seeded(515), opts = { tries: 4000, random: rnd, maxMs: 1e9 };
// Two players: seat 1 gets cards 1 3 5 7, seat 0 gets 2 4 6 8, then the middle: s1 to s6 and E.
function play(text, { answers = e => (e.legal.check ? 'check' : 'call'), stop = 0, me = 1, ...rest } = {}) {
  const h = new Hand({ recipe: lift, players: [{ chips: 500 }, { chips: 500 }], dealer: 0, deck: stacked(text), ...rest }), log = []; let a, t = 0;
  for (;;) { const e = h.next(a); a = undefined; log.push(e); if (e.type === 'end') return { h, log, end: e }; if (e.type === 'turn') { if (e.seat === me && ++t === stop) return { h, log, e, view: h.viewFor(me) }; a = answers(e, h); } }
}
// ---- the plan's order ----
let g = play('2S 3D 4C 5H 8S 9D JC QH  AS KS QS JS 10S 9S 8D');
same(g.log.filter(e => e.type === 'reveal').map(e => e.slot), ['s5', 's1', 's3', 's2', 's4', 's6', 'E'], 'the cards turn over in this order, the elevator card last');
same([g.log.filter(e => e.type === 'turn').length, g.log.filter(e => e.type === 'turn').every((e, i) => e.seat === (i + 1) % 2)], [16, true], '8 rounds, left of the dealer first');
same(g.h.shared.map(c => c.up), Array(7).fill(true), 'everything is face up at the end');
// ---- each line, one at a time: seat 1 holds K K 2 3, the two other Kings sit in the line ----
const LINES = { 'the top row': ['s1', 's4'], 'the middle row': ['s2', 's5'], 'the bottom row': ['s3', 's6'], 'the diagonal going down': ['s1', 's6'], 'the diagonal going up': ['s3', 's4'] };
for (const [name, [a, b]] of Object.entries(LINES)) {
  const mid = { s1: '4S', s2: '5D', s3: '6C', s4: '8H', s5: '9C', s6: 'JD', E: 'AC' }; mid[a] = 'KD'; mid[b] = 'KC';
  g = play(`KS QH KH 10D 2S 6D 3C 9S ${Object.values(mid).join(' ')}`);
  same([g.end.hands[1].name, g.end.hands[1].line.name, g.end.pots[0].winners], ['Four Kings', name, [1]], name);
}
// ---- what does not count ----
g = play('KS QH KH 10D 2S 6D 3C 9S  KD KC 6C 8H 9C JD AC');
check(g.end.hands[1].name !== 'Four Kings', 'two cards in the same column are not in one line');
g = play('KS QH 7H 10D 2S 6D 3C 9S  7D 7C 6C 8H 9C JD AC'); check(g.end.reason === 'showdown', 'a 7 in the middle does not make the natural pair');
g = play('7S QH 7H 10D 2S 6D 3C 9S'); same([g.end.reason, g.end.pots[0].winners, g.h.shared.length], ['natural', [1], 0], 'two 7s of your own end the hand at once');
// ---- against the slow checker: every line, every kind of wild card ----
for (let i = 0; i < 3000; i++) {
  const d = mixed(rnd), own = d.slice(0, 4), slots = ['s1', 's2', 's3', 's4', 's5', 's6', 'E'], b = Object.fromEntries(slots.map((s, k) => [s, d[4 + k]])), w = i % 3 ? c => c.r === 2 || c.r === 11 || c.id === 37 : () => false;
  const truth = Object.values(LINES).map(([x, y]) => slowBest([...own, b[x], b.E, b[y]], w)).sort(compare).at(-1), e = evaluateWith(lift, own, b, w);
  check(compare([e.cat, ...e.tb], truth) === 0 && e.score === scoreWith(lift, own, b, w), `elevator hand: ${[e.cat, ...e.tb]} against ${truth}`);
  check(e.cards.every(c => own.includes(c) || e.line.slots.some(s => b[s] === c)), 'only cards from the hand and the line are used');
}
// ---- the line that helps you is marked, also when only the second pair changes ----
g = play('2C KS 3D KH 4H 5S 8C 5D 6C 9H 10D JC 9S 2D AS', { me: 0, stop: 5, natural: false }); same([g.h.handOf(0).name, neededLine(g.h, 0)?.name], ['Two pair, Kings and 9s', 'the middle row'], 'where the 9s come from');
g = play('2C KS 3D KH 4H 5S 8C 5D 6C JH 10D JC 9S 2D AS', { me: 0, stop: 2, natural: false }); same(neededLine(g.h, 0), null, 'a card that only fills up the hand is not marked');
// ---- odds and coach ----
g = play('KS 2H KH 4D KD 6D 3C 9S  KC 5D 6C 8H 9C JD AC', { stop: 1 });
let n = numbers(g.view, g.e, opts); check(n.win > .7 && n.now.name === 'Three Kings' && n.next.shared, `three Kings in the hand, got ${n.win}`);
near(n.win, chanceToWin(g.view, opts).win);
g = play('KS 2H KH 4D QD 6D 3C 9S  KC 5D 6C 8H 9C JD KD', { stop: 8 }); n = numbers(g.view, g.e, opts);
same([n.now.name, n.next], ['Four Kings', null], 'everything is face up'); check(n.win > .95, `four Kings, got ${n.win}`);
g = play('KS 2H KH 4D QD 6D 3C 9S  KC 5D 6C 8H 9C JD KD', { stop: 7 }); n = numbers(g.view, g.e, opts);      // one card to come: the elevator
{ let win = 0, all = 0; const seen = new Set([...g.h.held(1), ...g.h.shared.filter(c => c.up).map(c => c.card)].map(c => c.id)); // the same odds, counted another way
  for (let i = 0; i < 6000; i++) { const d = mixed(rnd).filter(c => !seen.has(c.id)), b = { ...g.h.board(), E: d[4] }, a = scoreWith(lift, g.h.held(1), b, () => false), o = scoreWith(lift, d.slice(0, 4), b, () => false); const sevens = d.slice(0, 4).filter(c => c.r === 7).length > 1; if (sevens) continue; all++; win += a > o ? 1 : a === o ? .5 : 0; }
  near(n.win, win / all, .03); }
function near(a, b, d = .03) { check(Math.abs(a - b) <= d, `odds: ${a} against ${b}`); }
done('Order of cards, all five lines, 7s, 3,000 hands against the slow checker, odds');
