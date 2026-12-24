// The odds make sense.
import { Hand } from '../../dave/engine/game.js';
import { chanceToWin } from '../../dave/engine/odds.js';
import { PLAYERS, pickGame } from '../../dave/ai/players.js';
import { recipe, seeded, mixed, stacked, check, done } from '../helpers.js';

const ball = recipe('baseball'), rnd = seeded(77);
const until = (h, n) => { let e; for (let i = 0; i < n;) { e = h.next(e?.type === 'turn' ? (e.legal.check ? 'check' : 'call') : undefined); if (e.type === 'deal') i++; } while (e.type !== 'turn') e = h.next(); return e; };
const odds = (deck, dealt, opts = {}, me = 1) => { const h = new Hand({ recipe: ball, players: [{ chips: 500 }, { chips: 500 }], deck: stacked(deck), natural: false, ...opts }); until(h, dealt); return chanceToWin(h.viewFor(me), { tries: 4000, random: rnd, maxMs: 1e9 }).win; };

// two players: seat 1 gets the odd cards, seat 0 the even ones
let p = odds('AS 2D 3S 5C 9C 8D', 6);
check(p > .8, `an ace and two wilds should win most of the time, got ${p}`);
p = odds('2S AD 5H KC 8C 9D', 6); check(p < .3, `2 5 8 against a wild card showing should lose, got ${p}`);
// all cards out, only the other player's 3 down cards unknown: no wilds, quad aces showing is a sure thing
p = odds('AS 2D KH 5C AH 8D AD 10H AC JC QS QD QH QC', 14, { wild: {} }); check(p > .99, `four aces, got ${p}`);
// fair by symmetry: the two chances add up to about 1 when both only know what is showing
{ let sum = 0; for (let g = 0; g < 200; g++) { const h = new Hand({ recipe: ball, players: Array(4).fill({ chips: 500 }), deck: mixed(rnd), natural: true }); let e; do e = h.next(); while (e.type !== 'turn' && e.type !== 'end'); if (e.type === 'end') { sum += .25; continue; } sum += chanceToWin(h.viewFor(g % 4), { tries: 120, random: rnd, maxMs: 1e9 }).win; }
  check(Math.abs(sum / 200 - .25) < .06, `the average chance with four players should be about 25%, got ${(sum / 2).toFixed(1)}%`); }
// natural 7s count: holding one 7 with a 7 to come is worth something
{ const deck = '7S 2D 6H 5C 8C 10D', a = odds(deck, 6, { natural: true, wild: {} }), b = odds(deck, 6, { natural: false, wild: {} }); check(a > b, `the 7s rule should help a player holding a 7: ${a} against ${b}`); }

// ---- dealer's choice: everyone picks a game that exists, mostly a favourite ----
{ const ids = ['baseball', 'elevator', 'no-peek']; for (const p of PLAYERS) { let fav = 0; for (let i = 0; i < 400; i++) { const g = pickGame(p, ids, rnd); check(ids.includes(g), `${p.name} picked ${g}`); fav += p.loves.includes(g); } check(fav > 300, `${p.name} should mostly pick a favourite: ${fav} of 400`); check(ids.includes(pickGame({ loves: ['gone'] }, ids, rnd)) && p.says.win.length > 1, 'a favourite that does not exist'); } }
// ---- lessons: every text belongs to a step of the recipe ----
for (const id of ['baseball', 'elevator', 'no-peek']) { const r = recipe(id); check(r.learn.intro && r.learn.end && Object.keys(r.learn.steps).every(k => r.steps[k]) && r.learn.steps[r.steps.length - 1], `the lesson for ${id} fits the recipe`); }
done('Odds that must be high, low, or fair');
