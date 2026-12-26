// The coach: turns the odds into plain words. It only gets the player's own view of the table, and it never plays.
// numbers() does the counting (slow, runs in the worker). advice() and review() only choose words.
import { DECK, SUIT_NAMES, rankPlural, cardName } from '../engine/deck.js';
import { CATS } from '../engine/evaluate.js';
import { evaluateWith, scoreWith } from '../engine/use.js';
import { naturalPair, compileWild } from '../engine/rules.js';
import { nextFollow, afterFlip } from '../engine/flip.js';
import { showsCards } from './read.js';
import { playOut, potOdds, NATURAL, BEATEN_BY_NATURAL } from '../engine/odds.js';

const CAT_SIZE = 15 ** 5, catOf = s => Math.floor(s / CAT_SIZE);      // a score back to 0 (high card) .. 9 (five of a kind)
const BET_AT = 1.45;                                                  // bet when you win this many times your fair share
export const CLOSE = .025;                                            // the odds wobble a little: nearer than this is a close call

// view: Hand.viewFor(me). turn: the engine's question { legal, toCall, raiseCost }. Everything returned is plain data.
export function numbers(view, turn, opts = {}) {
  const live = view.seats.filter(s => !s.folded).length;
  const atLeast = Array(10).fill(0); let won = 0, natural = 0, beats = 0;
  const all = showsCards(view), rivals = view.seats.map((s, i) => (all && !s.folded && i !== view.me ? { win: 0, natural: 0, end: Array(10).fill(0) } : null));
  const tries = playOut(view, { tries: 3000, maxMs: 150, ...opts, all }, (share, mine, beat, table) => {
    if (all) rivals.forEach((o, i) => { if (!o) return; o.win += table.shares[i]; const v = table.scores[i]; if (v === NATURAL) o.natural++; else if (v !== BEATEN_BY_NATURAL) for (let c = catOf(v); c >= 0; c--) o.end[c]++; });
    won += share; if (beat) beats++;
    if (mine === BEATEN_BY_NATURAL) return;                           // somebody's 7s ended the hand first: no final hand
    if (mine === NATURAL) natural++; else for (let c = catOf(mine); c >= 0; c--) atLeast[c]++;
  });
  for (const o of rivals) if (o) { o.win = tries ? o.win / tries : 1 / live; o.natural /= tries || 1; o.end = o.end.map(n => n / (tries || 1)); }
  return {
    win: tries ? won / tries : 1 / live, tries, live, ...price(view, turn),
    others: all ? rivals : null,                                      // the other players' chances, counted in the same run (null when nobody shows cards)
    now: nowHand(view), next: nextCard(view), left: cardsToCome(view),
    flip: view.flip ? flipNow(view, tries ? beats / tries : 0) : null,
    natural: tries ? natural / tries : 0, end: atLeast.map(n => (tries ? n / tries : 0)), pair: view.naturalRank ? rankPlural(view.naturalRank) : '',
  };
}

// What it costs to stay in. Quick, so a count made a moment ago can be used again when it is your turn.
export function price(view, turn) { const { pot, need } = potOdds(view, turn.toCall); return { pot, need, toCall: turn.toCall }; }

const own = view => view.seats[view.me].cards.map(c => c.card).filter(Boolean);
const board = view => Object.fromEntries((view.shared || []).filter(c => c.card).map(c => [c.slot, c.card]));
function nowHand(view) { const e = evaluateWith(view.recipe, own(view), board(view), view.isWild); return { cat: e.cat, name: e.name }; }
// the steps still to come that bring this player a card: their own, or one turned over in the middle
const hiding = view => (view.recipe.steps.some(s => s.type === 'turn-up') ? view.seats[view.me].cards.filter(c => !c.card).length : 0);      // Showdown 7: your own cards still to turn over
const coming = view => view.recipe.steps.slice(view.stepIndex + 1).filter(s => s.type === 'deal' || s.type === 'reveal');
const cardsToCome = view => hiding(view) + coming(view).reduce((t, s) => t + (s.count || s.slots?.length || 1), 0);

// No Peek: the hand to beat, the cards you have left, and how many cards would beat it right away.
function flipNow(view, beat) {
  const { me, flip, seats, follow, wild } = view, up = seats.map(s => s.cards.filter(c => c.up).map(c => c.card)), live = seats.map((_, i) => i).filter(i => !seats[i].folded);
  const seen = new Set(up.flat().map(c => c.id)), unseen = DECK.filter(c => !seen.has(c.id)), mine = flip.turning && flip.seat === me; let wins = 0;
  if (mine) for (const c of unseen) { const f = wild?.rule ? nextFollow(follow, c) : follow; if (afterFlip(up.map((u, i) => (i === me ? [...u, c] : u)), live, me, flip.leader, compileWild(wild, f)).done) wins++; }
  return {
    mine, beat, next: wins / unseen.length, left: seats[me].cards.filter(c => !c.up).length,
    leader: flip.leader, target: flip.leader >= 0 ? evaluateWith(view.recipe, up[flip.leader], {}, view.isWild).name : '',
    queens: wild?.rule ? unseen.filter(c => c.r === 12).length : 0, soon: follow === 1, now: follow > 1 ? rankPlural(follow) : '',
  };
}

// Which cards help if one of them comes next? Counts every card the player can't see.
// Returns null when no more cards come, or { helps, unseen, what, cards, shared }.
function nextCard(view) {
  const step = hiding(view) ? { type: 'deal' } : coming(view)[0]; if (!step) return null;
  const slot = step.type === 'reveal' ? step.slots?.[0] || step.slot : null;
  const mine = own(view); if (!mine.length) return null;       // nothing to improve yet
  const up = board(view), value = (h, b, w = view.isWild) => catOf(scoreWith(view.recipe, h, b, w)), now = value(mine, up);
  const seen = new Set([...view.seats.flatMap(s => s.cards), ...(view.shared || [])].filter(c => c.card).map(c => c.card.id)), unseen = DECK.filter(c => !seen.has(c.id));
  const good = [], cats = [];
  for (const c of unseen) {
    const hand = slot ? mine : [...mine, c];
    if (!slot && view.naturalRank && naturalPair(hand, view.naturalRank, view.isWild)) { good.push(c); cats.push(10); continue; }
    const cat = value(hand, slot ? { ...up, [slot]: c } : up, slot && slot === view.recipe.middle ? compileWild(view.wild, view.follow, c) : view.isWild); if (cat > now) { good.push(c); cats.push(cat); }
  }
  const low = Math.min(...cats), same = cats.every(c => c === low);
  return { shared: !!slot, many: step.slots?.length || 1, helps: good.length, unseen: unseen.length, what: good.length ? (low === 10 ? `the natural pair of ${rankPlural(view.naturalRank)}` : (['Straight', 'Flush', 'Full house', 'Straight flush'].includes(CATS[low]) ? 'a ' : '') + CATS[low].toLowerCase() + (same ? '' : ' or better')) : '', cards: good.length ? cardList(good, unseen) : '' };
}

// 'any 3, 9 or King' / 'any heart' / '4♠ or 5♠': the shortest honest way to name these cards
export function cardList(good, unseen) {
  const ok = new Set(good.map(c => c.id)), out = []; let rest = good;
  if (good.length === unseen.length) return 'any card';
  const full = test => { const all = unseen.filter(test); return all.length > 0 && all.every(c => ok.has(c.id)); };
  const suits = [0, 1, 2, 3].filter(s => full(c => c.s === s) && unseen.filter(c => c.s === s).length > 2);
  rest = rest.filter(c => !suits.includes(c.s));
  const ranks = []; for (let r = 14; r >= 2; r--) if (rest.some(c => c.r === r) && full(c => c.r === r)) ranks.push(r);
  rest = rest.filter(c => !ranks.includes(c.r));
  const parts = [...suits.map(s => SUIT_NAMES[s].slice(0, -1)), ...ranks.map(r => rankPlural(r).slice(0, -1))];
  if (parts.length) out.push('any ' + either(parts));
  if (rest.length) out.push(rest.length > 4 ? `${rest.length} other cards` : either(rest.map(cardName)));
  return out.join(', or ');
}
const either = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' or ' + a.at(-1));

// counted by dealing, so never quite 0% or 100%
export const pct = p => (p < .01 ? 'under 1%' : p > .99 ? 'over 99%' : Math.round(p * 100) + '%');
const about = p => (p < .01 || p > .99 ? '' : 'about ') + pct(p);
const HOW_MANY = ['', 'one player', 'two players', 'three players', 'four players', 'five players', 'six players', 'seven players', 'eight players'];

// The best move, the reason in one sentence, and the longer story for "Tell me more".
// raises: how often this round was raised already (each raise says somebody likes their hand).
export function advice(n, legal, raises = 0) {
  const fair = 1 / n.live, strong = n.win * n.live >= BET_AT + (n.toCall ? .15 + .2 * raises : 0), win = about(n.win), need = pct(n.need);
  if (n.toCall) {
    if (Math.abs(n.win - n.need) < CLOSE) return { move: n.win >= n.need ? 'call' : 'fold', close: true, why: `A close one: you win ${win} of the time, and this price needs ${need}. Calling and folding are both fine.` };
    if (n.win < n.need) return { move: 'fold', why: `You win ${win} of the time, but this price needs ${need}. Save your chips.` };
    if (strong && legal.raise) return { move: 'raise', why: `You win ${win} of the time. A fair share with ${HOW_MANY[n.live]} is ${pct(fair)}, so get more chips in.` };
    return { move: 'call', why: `You win ${win} of the time, and this price needs only ${need}. Calling pays off over many hands.` };
  }
  if (strong && legal.bet) return { move: 'bet', why: `You win ${win} of the time. A fair share with ${HOW_MANY[n.live]} is ${pct(fair)}, so make them pay to stay in.` };
  return { move: 'check', why: strong ? 'Checking is all you can do here, and it is free.' : `Checking is free. You win ${win} of the time, ${n.win < fair ? `less than a fair share (${pct(fair)}), so don't put more in` : `not far enough above a fair share (${pct(fair)}) to bet`}.` };
}

// What was good or not so good, using what the player could know at the time. notes: [{ round, action, n }]
export function review(notes) {
  return notes.map(({ round, action, n, legal, raises }) => {
    const best = advice(n, legal, raises), up = action === 'bet' || action === 'raise', dear = up && n.toCall && n.win <= n.need - CLOSE, odds = n.toCall && (!up || dear) ? `You had ${about(n.win)} and needed ${pct(n.need)}` : `You had ${about(n.win)}, and a fair share was ${pct(1 / n.live)}`;
    const near = n.toCall && Math.abs(n.win - n.need) < CLOSE, above = n.win * n.live;
    let good = true, say;
    if (action === 'call' || action === 'fold') {
      if (near) say = 'a close one, fine either way';
      else if (action === 'call') { good = n.win > n.need; say = !good ? 'the price was too high' : best.move === 'raise' ? 'fine, and a raise was worth it too' : 'good call'; }
      else { good = n.win < n.need; say = good ? 'good fold' : 'the price was good enough to stay in'; }
    } else if (action === 'check') {
      // the count wobbles, so only a clear lead makes a check a missed chance
      good = !legal.bet || n.win < BET_AT / n.live + 2 * CLOSE; say = !good ? 'you could have bet' : best.move === 'bet' ? 'fine, and a bet was fine too' : 'good check';
    } else { good = above >= 1 && !dear; say = good && above >= 1.3 ? `good ${action}` : good ? `a brave ${action}, ${above < 1.05 ? 'about an even one' : 'but you were a little ahead'}` : above >= 1 ? 'the price was too high for that' : 'a bluff, which only works if they fold'; }
    return { round, did: { call: 'called', fold: 'folded', check: 'checked', bet: 'bet', raise: 'raised' }[action], good, text: `${odds}: ${say}.` };
  });
}
