// The coach's line about each player: one count for the whole table, only from cards you can see, and words that are true.
import { Hand } from '../../dave/engine/game.js';
import { numbers } from '../../dave/coach/coach.js';
import { readSeat, readMiddle, whyDown, showsCards } from '../../dave/coach/read.js';
import { compileWild } from '../../dave/engine/rules.js';
import { evaluate } from '../../dave/engine/evaluate.js';
import { scoreWith } from '../../dave/engine/use.js';
import { DECK } from '../../dave/engine/deck.js';
import { otherSeat, tipList, middleHtml } from '../../dave/ui/table.js';
import { seatMore, middleMore, strip } from '../../dave/ui/coach-panel.js';
import { recipe, seeded, mixed, cards, check, same, done } from '../helpers.js';

const rnd = seeded(2612), names = ['You', 'Carl', 'Betty', 'Chuck', 'Sam', 'Rosie'], games = ['baseball', 'axe', 'holdem', 'criss-cross', 'elevator', 'no-peek', 'showdown-7'];
const start = (id, n, deck, more = {}) => new Hand({ recipe: recipe(id), players: Array(n).fill({ chips: 500 }), deck, natural: recipe(id).special?.on !== false, ...more });
const move = (e, r) => (e.legal.flip ? 'flip' : e.legal.fold && r() < .15 ? 'fold' : e.legal.check ? 'check' : 'call');
// Everything the coach says at this moment, as text
function said(h, before = null) {
  const view = h.viewFor(0), n = numbers(view, { toCall: 5 }, { tries: 25, random: seeded(5), maxMs: 1e9 }), seats = view.seats.map((_, i) => readSeat(view, i)), out = [n, seats];
  if (showsCards(view)) { const tips = seats.map((r, i) => (r && i ? { ...r, pct: String(n.others[i].win), best: false } : '')); out.push(tipList(tips, names.map(name => ({ name, face: '' }))), seats.map((r, i) => (r && i ? seatMore(names[i], r, n.others[i], n, false) : ''))); }
  else out.push(middleHtml(readMiddle(view)), middleMore('Carl', readMiddle(view)));
  const now = { win: n.win, others: n.others, view }; if (before) out.push(whyDown({ ...before, win: 1 }, { ...now, win: 0 }, names), strip(n, null, 'x'));
  return { text: JSON.stringify(out), now };
}

// ---- swapping hidden cards never changes a word or a number ----
let looks = 0;
for (const id of games) for (let g = 0; g < 9; g++) {
  const n = 2 + g % 5, h = start(id, n, mixed(rnd)); let e, a, before = null;
  for (;;) {
    e = h.next(a); a = undefined; if (!e || e.type === 'end') break; if (e.type !== 'turn') continue;
    if (!h.seats[0].folded && h.live().length > 1) {
      const one = said(h, before), hidden = [];                          // every card I can't see: the others' down cards, the middle, my own blind ones, the deck
      h.seats.forEach((s, i) => s.cards.forEach(c => { if (!c.up && (i || c.blind)) hidden.push([c, 'card']); })); h.shared.forEach(c => { if (!c.up) hidden.push([c, 'card']); }); h._deck.forEach((_, i) => hidden.push([h._deck, i]));
      const was = hidden.map(([o, k]) => o[k]), order = was.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      hidden.forEach(([o, k], i) => { o[k] = order[i]; }); const two = said(h, before); hidden.forEach(([o, k], i) => { o[k] = was[i]; });
      check(one.text === two.text, `${id} hand ${g}: the coach changed its words when hidden cards were swapped`); looks++;
      check(!/undefined|NaN|null,"text|Infinity|\b[01]s\b/.test(one.text), `${id}: ${one.text.slice(0, 300)}`); before = one.now;
    }
    a = e.seat ? move(e, rnd) : e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call';
  }
}
check(looks > 250, `enough looks: ${looks}`);

// ---- everybody's chances come from one count and add up; each one is right for a player who really knows only that ----
for (const id of games) for (let g = 0; g < 8; g++) {
  const h = start(id, 2 + g % 5, mixed(rnd)); let e, a, k = 0, stop = 1 + g * 2;
  for (;;) { e = h.next(a); a = undefined; if (e.type === 'end') break; if (e.type !== 'turn') continue; if (++k === stop && !h.seats[0].folded) {
    const v = h.viewFor(0), all = numbers(v, e, { tries: 400, random: seeded(g), maxMs: 1e9 });
    if (!showsCards(v)) { same(all.others, null, `${id}: no chances for players who show nothing`); break; }
    check(Math.abs(all.win + all.others.reduce((t, o) => t + (o ? o.win : 0), 0) - 1) < 1e-9, `${id}: the chances add up to 1`);
    all.others.forEach((o, i) => check(!!o === (i > 0 && !h.seats[i].folded) && (!o || o.end.every((p, c) => !c || p <= o.end[c - 1])), `${id}: a chance for everyone still in`));
    break; } a = e.seat ? move(e, rnd) : e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call'; }
}

// ---- the words, by hand ----
const seatOf = (up, { wild = {}, left = 2, naturalRank = 0 } = {}) => ({ me: 0, naturalRank, stepIndex: 0, recipe: { steps: [{}] }, wild, isWild: compileWild(wild), shared: [], seats: [{ cards: [], folded: false }, { folded: false, cards: [...cards(up).map(card => ({ card, up: true })), ...Array(left).fill({ card: null, up: false })] }] });
const says = (up, o) => { const r = readSeat(seatOf(up, o), 1); return [r.text, r.danger]; }, ball = { ranks: ['3', '9'], cards: [] };
same(says('9S 9D'), ['Pair of 9s', false], 'a pair'); same(says(''), ['Nothing showing', false], 'no cards'); same(says('KS 9D 4C'), ['King high', false], 'high card');
same(says('2H 7H JH KH'), ['4 hearts showing', true], 'four hearts'); same(says('2H 7H JH KH', { left: 0 }), ['King high', false], 'four hearts with no card to come are harmless');
same(says('5S 6D 8C 9H'), ['4 to a straight', true], 'four to a straight'); same(says('AS 2D 3C 5H'), ['4 to a straight', true], 'the ace is low too'); same(says('5S 6D 8C 10H'), ['10 high', false], 'too far apart');
same(says('8S 8D 8C'), ['Three 8s', true], 'three 8s'); same(says('8S 3D 9C', { wild: ball }), ['Three 8s', true], 'wild cards count'); same(says('2H 7H JH 3S', { wild: ball }), ['4 hearts showing', true], 'three hearts and a wild card');
same(says('5S 6D 8C 3H', { wild: ball }), ['4 to a straight', true], 'three close cards and a wild card'); same(says('KS KD 9S 9D'), ['Two pair', false], 'two pair, short'); same(says('KS KD KC 9S 9D'), ['Full house', true], 'full house, short');
same(readSeat(seatOf('7S KD', { naturalRank: 7 }), 1).more.length, 1, 'a 7 showing is mentioned'); same(readSeat(seatOf('7S KD', { naturalRank: 7, wild: { ranks: ['7'], cards: [] } }), 1).more.length, 0, 'not when 7s are wild');
// the warnings against a slow check: does one more card make it?
for (let g = 0; g < 4000; g++) { const wild = g % 3 ? ball : {}, isWild = compileWild(wild), up = mixed(rnd).slice(0, 4), r = readSeat({ ...seatOf('', { wild }), seats: [{ cards: [] }, { folded: false, cards: [...up.map(card => ({ card, up: true })), { card: null, up: false }] }] }, 1), one = DECK.filter(c => !up.includes(c)).map(c => evaluate([...up, c], isWild).cat);
  const threat = evaluate(up, isWild).cat >= 3 || one.some((c, i) => c === 4 || c === 5 || c === 8); check(r.danger === threat, `${up.map(c => c.r + 'SHDC'[c.s]).join(' ')}: ${r.text}`); }

// ---- the cards in the middle ----
const mid = (id, up, own, wild = recipe(id).wild) => { const rec = recipe(id), slots = rec.steps.find(s => s.type === 'shared').slots, order = rec.steps.filter(s => s.type === 'reveal').flatMap(s => s.slots || [s.slot]), open = Object.fromEntries(cards(up).map((c, i) => [order[i], c])), middle = open[rec.middle] || null; return { me: 0, recipe: rec, wild, isWild: compileWild(wild, 0, middle), stepIndex: 0, shared: slots.map(slot => ({ slot, card: open[slot] || null })), seats: [{ folded: false, cards: cards(own).map(card => ({ card, up: false })) }] }; };
same(readMiddle(mid('holdem', '2H 7H JH', 'AS KD')), { text: '3 hearts in the middle: a flush is possible', danger: true }, "Mark's example");
same(readMiddle(mid('holdem', '', 'AS KD')).danger, false, 'nothing turned over'); same(readMiddle(mid('holdem', '2H 7S KD', 'AS KD')).text, 'Nothing dangerous in the middle yet.', 'a quiet flop');
same(readMiddle(mid('holdem', '2H 7S KD QC 7D', 'AS KH')).text, 'Two 7s in the middle: watch for three', 'a pair'); same(readMiddle(mid('holdem', '2H 7H JH KH', 'AS KD')).text, '4 hearts in the middle: one more is a flush', 'four hearts');
same(readMiddle(mid('holdem', '6H 7S 8D', 'AS KD')).text, '3 to a straight in the middle', 'close cards'); const dave = { ranks: ['2', 'J'], cards: ['KD'] };      // the reviewer's examples (7041db2)
same(readMiddle(mid('holdem', '2H JS KD', 'AS 4D', dave)).text, '3 wild cards in the middle: four of a kind for all', 'only wild cards'); same(readMiddle(mid('holdem', '10H 10S 10D 2C', 'AS 4D', dave)).text, 'Three 10s + wild in the middle: four 10s for all', 'three and a wild card'); same(readMiddle(mid('holdem', '8H 8S 8D 8C', 'AS 4D')).text, 'Four 8s in the middle, for everybody', 'four 8s');
same([readMiddle(mid('holdem', '6H 7S 8D', 'AS KD')).danger, readMiddle(mid('holdem', '2H 7S 7D', 'AS KD')).danger, readMiddle(mid('elevator', '2S 9S 5S', 'AS KD 4C 7H')).danger], [false, false, false], 'no warning sign for what is there most of the time');
for (const id of ['holdem', 'criss-cross', 'elevator']) for (let g = 0; g < 3000; g++) { const d = mixed(rnd), n = c => ['', '', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A'][c.r] + 'SHDC'[c.s], most = id === 'elevator' ? 7 : 5, r = readMiddle(mid(id, d.slice(0, 1 + g % most).map(n).join(' '), d.slice(7, 11).map(n).join(' '), { ...recipe(id).wild, ...dave })); check(!/\b0s|\b1 (hearts|spades|clubs|diamonds)|undefined|NaN/.test(r.text), `${id}: ${r.text}`); }
same(/better/.test(readSeat(seatOf('10H JH QH KH AH'), 1).more[0]), false, 'nothing is better than a royal flush');
same(readMiddle(mid('holdem', '6H 7H 8H 9H 10H', 'AS KD')).text, 'Straight flush in the middle, for everybody', 'everybody has it');
// whatever the coach calls possible, some pair of hidden cards really makes it (Hold'em and Criss Cross, all pairs tried)
for (const id of ['holdem', 'criss-cross']) for (let g = 0; g < 260; g++) {
  const d = mixed(rnd), text = d.map(c => 'x'), own = id === 'holdem' ? 2 : 5, all = id === 'holdem' ? [3, 4, 5][g % 3] : 5, name = c => ['', '', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A'][c.r] + 'SHDC'[c.s], v = mid(id, d.slice(0, all).map(name).join(' '), d.slice(5, 5 + own).map(name).join(' '), g % 2 ? { ...recipe(id).wild, ranks: ['3', '9'] } : undefined), r = readMiddle(v);
  const want = /flush/.test(r.text) ? 5 : /straight/i.test(r.text) ? 4 : /three/i.test(r.text) ? 3 : 0; if (/Nothing/.test(r.text) || !want) continue;
  const board = Object.fromEntries(v.shared.filter(c => c.card).map(c => [c.slot, c.card])), rest = d.slice(5 + own); let best = 0;
  for (let i = 0; i < rest.length && !best; i++) for (let j = i + 1; j < rest.length; j++) { const c = Math.floor(scoreWith(v.recipe, [rest[i], rest[j]], board, v.isWild) / 15 ** 5); if (want === 5 ? c === 5 || c === 8 : want === 4 ? c === 4 || c === 8 || c === 5 : c >= 3) { best = 1; break; } }
  check(best, `${id}: "${r.text}" is not possible with ${d.slice(0, all).map(name).join(' ')}`);
}

// ---- why it went down ----
const at = (win, up, them, mine = 'AS KD') => { const v = seatOf(up); v.seats[0].cards = cards(mine).map(card => ({ card, up: false })); return { win, others: [null, { win: them }], view: v }; }, chuck = ['You', 'Chuck'];
same(whyDown(at(.48, '2H 7H JH', .52), at(.15, '2H 7H JH KH', .85), chuck), 'Chuck now shows 4 hearts', "Mark's example");
same(whyDown(at(.48, '8S 8D', .52), at(.38, '8S 8D 8C', .62), chuck), 'Chuck now shows three 8s', '10 points is enough'); same(whyDown(at(.48, '8S 8D', .52), at(.39, '8S 8D 8C', .61), chuck), '', '9 points is not');
{ const b = at(.2, '8S KD', .8), a = at(.5, '8S KD', .5); a.view.follow = 0; b.view.follow = 13; b.view.isWild = c => c.r === 13; same(whyDown(a, b, chuck), 'Kings are wild now', 'the wild card changed, not the cards'); }
same(whyDown(at(.48, '8S 8D', .5), at(.3, '8S 8D 2C', .5), chuck), "the others' new cards help them more", 'nothing to point at'); same(whyDown(at(.48, '8S', .5), at(.3, '8S', .5, 'AS KD 4C'), chuck), "your new card didn't help", 'my own card');
// the second review's examples (29f09b4)
same(readMiddle(mid('holdem', '2H JS KD 2S', 'AS 4D', dave)).text, '4 wild cards in the middle: five of a kind for all', 'four wild cards'); same(readMiddle(mid('holdem', 'KS KD 8S 8D 2C', 'AS 4D')).text, 'Two pair in the middle: full house possible', 'two pair');
same([says('3D', { wild: ball })[0], says('3D 9C', { wild: ball })[0]], ['1 wild card', '2 wild cards'], 'only wild cards showing');
{ const v = (w, o, follow) => { const x = at(w, '2C 4C 3C QC 9H', o); x.view.follow = follow; x.view.isWild = c => follow > 1 && c.r === follow; return x; }; same(whyDown(v(.18, .23, 9), v(.08, .39, 1), chuck), '9s are not wild any more', 'a queen ended the wild card'); }
// the third review's example (47911a4): a queen was just turned over, so no rank is wild yet
{ const b = at(.25, '9H', .2), a = at(.15, '9H', .3); a.view.follow = 1; b.view.follow = 0; same(whyDown(b, a, chuck), "the others' new cards help them more", 'a queen just came'); }
// the fourth review's example (eea78f2): 9s are wild by the house rules, so a queen doesn't change that
for (const [f, g] of [[9, 1], [1, 9]]) { const b = at(.4, '2C 4C', .3, '9H KD'), a = at(.2, '2C 4C', .5, '9H KD QS'); for (const [x, y] of [[b, f], [a, g]]) { x.view.follow = y; x.view.wild = { rule: 'follow-the-queen', ranks: ['9'], cards: [] }; x.view.isWild = c => c.r === 9; } same(whyDown(b, a, chuck), "your new card didn't help", `9s stay wild, ${f} to ${g}`); }
{ let drops = 0; for (let g = 0; g < 500; g++) { const h = start('no-peek', 4, mixed(rnd)); let e, a, before = null; for (;;) { e = h.next(a); a = undefined; if (e.type === 'end') break; if (e.type !== 'turn') continue; if (e.seat === 0) { const view = h.viewFor(0), n = numbers(view, e, { tries: 60, random: rnd, maxMs: 1e9 }), now = { win: n.win, others: n.others, view }, why = before && whyDown(before, now, names); if (why) { drops++; check(!/\b[01]s\b|undefined|NaN/.test(why), `No Peek: ${why}`); } before = now; } a = e.legal.flip ? 'flip' : e.legal.check ? 'check' : 'call'; } } check(drops > 200, `enough drops: ${drops}`); }
// what the coach says everybody has, everybody has: all the worst hands tried
for (const id of ['holdem', 'criss-cross']) for (let g = 0; g < 3000; g++) { const d = mixed(rnd), n = c => ['', '', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A'][c.r] + 'SHDC'[c.s], v = mid(id, d.slice(0, 5).map(n).join(' '), d.slice(5, 7).map(n).join(' '), { ...recipe(id).wild, ...dave }), m = readMiddle(v).text.match(/(three|four|five).* for all|^(Three|Four).* for everybody/i); if (!m) continue; const want = { three: 3, four: 7, five: 9 }[(m[1] || m[2]).toLowerCase()], board = Object.fromEntries(v.shared.map(c => [c.slot, c.card])), rest = d.slice(5); for (let i = 0; i < 40; i += 2) check(scoreWith(v.recipe, [rest[i], rest[i + 1]], board, v.isWild) / 15 ** 5 >= want, `${id}: not for all: ${m.input}`); }

// ---- coach off: the seat is drawn exactly as before ----
{ const h = start('baseball', 3, mixed(rnd)); let e; do e = h.next(); while (e.type !== 'turn'); const who = { title: 'Careful Carl', name: 'Carl', face: '' }, off = otherSeat(h, 1, who, { me: 0 }); check(!/class="read"|chance/.test(off), 'nothing from the coach'); check(/chance to win 22%, the best chance/.test(otherSeat(h, 1, who, { me: 0, tip: { text: 'Pair of 9s', danger: false, pct: '22%', best: true } })), 'read out loud too'); }
done(`One count for the table, ${looks} looks with hidden cards swapped, warnings against a slow check`);
