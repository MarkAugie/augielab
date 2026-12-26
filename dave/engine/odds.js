// Chance to win, by dealing the unseen cards out at random many times (Monte Carlo).
// Works from a player's view (Hand.viewFor), so it can't peek at hidden cards.
// It doesn't guess anything from how people bet: every unseen card is equally likely.
import { DECK } from './deck.js';
import { scoreWith } from './use.js';
import { naturalPair, bySuit, compileWild } from './rules.js';
import { score } from './evaluate.js';
import { nextFollow, afterFlip, nextToFlip } from './flip.js';

// Deals the rest of the hand `tries` times and calls each(share, myScore) after every one:
// share = the part of the pot this player won (a two-way tie is a half), myScore = the final hand,
// or NATURAL / BEATEN_BY_NATURAL when a natural pair of 7s ended it.
// In No Peek there is a third one: beat = this player took the lead in the turn being played now.
// With all: true there is a fourth one, table = { shares, scores }: the same two things for every seat, from the same deal,
// so the chances of all the players add up to 1. It is one object, filled in again for each deal.
export const NATURAL = Infinity, BEATEN_BY_NATURAL = -Infinity;
export function playOut(view, { tries = 300, random = Math.random, maxMs = 150, all = false } = {}, each) {
  if (view.flip) return flipOut(view, { tries, random, maxMs, all }, each);
  // Showdown 7: nobody knows their own face-down cards. They turn up one round at a time, and a natural pair ends the hand after a round.
  const { recipe } = view, blind = recipe.steps.some(s => s.type === 'turn-up'), rounds = blind ? Math.max(...view.seats.map(s => s.cards.filter(c => c.up).length)) : 0;
  const middle = view.wild?.middle && !view.middle ? recipe.middle : null;      // a wild card that is still face down
  const { me, stepIndex, naturalRank, extraRanks, seats } = view;
  const live = seats.map((_, i) => i).filter(i => !seats[i].folded);
  const seen = new Set(); let hidden = 0;
  for (const s of seats) for (const c of s.cards) if (c.card) seen.add(c.card.id);
  for (const i of live) hidden += seats[i].cards.filter(c => !c.card).length;
  const slots = recipe.steps.filter(s => s.type === 'shared').flatMap(s => s.slots), up = {};
  for (const c of view.shared || []) if (c.card) { up[c.slot] = c.card; seen.add(c.card.id); }
  const rest = DECK.filter(c => !seen.has(c.id));
  const deals = recipe.steps.map((s, i) => ({ ...s, more: recipe.steps[i + 1]?.type === 'deal' })).slice(stepIndex + 1).filter(s => s.type === 'deal');
  const order = live.slice().sort((a, b) => ((a - view.dealer - 1 + seats.length) % seats.length) - ((b - view.dealer - 1 + seats.length) % seats.length));
  const pairs = (hands, isWild = view.isWild) => (naturalRank ? live.map(seat => ({ seat, pair: naturalPair(hands[seat], naturalRank, isWild) })).filter(x => x.pair).sort(bySuit) : []);

  const table = all ? { shares: seats.map(() => 0), scores: seats.map(() => 0) } : undefined;
  const started = Date.now(); let done = 0;
  for (let guard = tries * 4; done < tries && guard > 0; guard--) {
    if ((guard & 15) === 0 && done >= 30 && Date.now() - started > maxMs) break;
    let left = rest.length;                      // draw without putting back
    const draw = () => { const j = Math.floor(random() * left--); const c = rest[j]; rest[j] = rest[left]; rest[left] = c; return c; };
    const hands = [];
    for (const i of live) hands[i] = seats[i].cards.map(c => c.card || draw());
    if (hidden && !blind && pairs(hands).length) continue;  // impossible: the hand would already be over
    let natural = [];
    if (blind && naturalRank) for (let k = Math.max(1, rounds); k <= seats[me].cards.length && !natural.length; k++) natural = pairs(hands.map(h => h.slice(0, k)));
    for (const step of deals) {
      for (let k = 0; k < step.count; k++) for (const i of order) {
        let c; do { c = draw(); hands[i].push(c); } while (step.face === 'up' && extraRanks.includes(c.r) && left > 0);
      }
      if (!step.more && (natural = pairs(hands)).length) break;
    }
    done++;
    if (natural.length) { const mine = natural[0].seat === me; if (all) onlyWinner(table, natural[0].seat); each(mine ? 1 : 0, mine ? NATURAL : BEATEN_BY_NATURAL, undefined, table); continue; }
    const board = {}; for (const s of slots) board[s] = up[s] || draw();
    const isWild = middle ? compileWild(view.wild, view.follow, board[middle]) : view.isWild;
    if (all) {
      let top = -1, ties = 0; for (const i of live) { const v = table.scores[i] = scoreWith(recipe, hands[i], board, isWild); if (v > top) { top = v; ties = 1; } else if (v === top) ties++; }
      for (const i of live) table.shares[i] = table.scores[i] === top ? 1 / ties : 0;
      each(table.shares[me], table.scores[me], undefined, table); continue;
    }
    const mine = scoreWith(recipe, hands[me], board, isWild); let ties = 1, beaten = false;
    for (const i of live) if (i !== me) { const v = scoreWith(recipe, hands[i], board, isWild); if (v > mine) { beaten = true; break; } if (v === mine) ties++; }
    each(beaten ? 0 : 1 / ties, mine);
  }
  return done;
}

// One seat takes everything: a natural pair, or the player in front in No Peek.
function onlyWinner(table, seat) { table.shares.fill(0); table.shares[seat] = 1; table.scores.fill(BEATEN_BY_NATURAL); table.scores[seat] = NATURAL; }

// The same for No Peek: everyone turns cards over until nobody can beat the best hand showing.
function flipOut(view, { tries, random, maxMs, all }, each) {
  const { me, wild, naturalRank, seats, flip, dealer } = view, n = seats.length;
  const live = seats.map((_, i) => (dealer + 1 + i) % n).filter(i => !seats[i].folded), up0 = seats.map(s => s.cards.filter(c => c.up).map(c => c.card)), left0 = seats.map(s => s.cards.filter(c => !c.up).length);
  const seen = new Set(up0.flat().map(c => c.id)), rest = DECK.filter(c => !seen.has(c.id));
  const tests = Array.from({ length: 15 }, (_, f) => (wild?.rule || !f ? compileWild(wild, f) : null));      // one for every wild card there can be
  const table = all ? { shares: seats.map(() => 0), scores: seats.map(() => 0) } : undefined;
  const started = Date.now(); let done = 0;
  for (; done < tries; done++) {
    if ((done & 15) === 0 && done >= 30 && Date.now() - started > maxMs) break;
    let pool = rest.length; const draw = () => { const j = Math.floor(random() * pool--), c = rest[j]; rest[j] = rest[pool]; rest[pool] = c; return c; };
    const up = up0.map(u => u.slice()), left = left0.slice(); let { leader } = flip, follow = view.follow, seat = flip.turning ? flip.seat : nextToFlip(flip.seat, n, live, leader, left), first = flip.turning && flip.seat === me, beat = false, natural = null;
    while (seat >= 0 && !natural) {
      for (let stop = false; !stop && left[seat] > 0;) {
        const c = draw(); up[seat].push(c); left[seat]--; if (wild?.rule) follow = nextFollow(follow, c);
        ({ leader, done: stop } = afterFlip(up, live, seat, leader, tests[follow]));
        if (naturalRank) { const p = live.map(i => ({ seat: i, pair: naturalPair(up[i], naturalRank, tests[follow]) })).filter(x => x.pair).sort(bySuit); if (p.length) { natural = p[0]; break; } }
      }
      if (first) { beat = leader === me; first = false; }
      seat = nextToFlip(seat, n, live, leader, left);
    }
    if (natural) { const mine = natural.seat === me; if (all) onlyWinner(table, natural.seat); each(mine ? 1 : 0, mine ? NATURAL : BEATEN_BY_NATURAL, beat, table); continue; }
    if (all) { onlyWinner(table, leader); for (const i of live) table.scores[i] = score(up[i], tests[follow]); }
    each(leader === me ? 1 : 0, score(up[me], tests[follow]), beat, table);
  }
  return done;
}

// Returns { win, tries }: win = share of the pot won on average, 0 to 1.
export function chanceToWin(view, opts) {
  const live = view.seats.filter(s => !s.folded).length;
  if (live === 1) return { win: 1, tries: 0 };
  let won = 0; const tries = playOut(view, opts, share => { won += share; });
  return { win: tries ? won / tries : 1 / live, tries };
}

// The pot odds. Only the chips this player could win count: someone short of chips can't win the rest.
// Returns { pot, need }: need = the chance to win at which paying toCall breaks even.
export function potOdds(view, toCall) {
  const most = view.seats[view.me].inPot + toCall;
  const pot = view.seats.reduce((t, s, i) => t + (i === view.me ? s.inPot : Math.min(s.inPot, most)), view.dead || 0);
  return { pot, need: toCall / (pot + toCall) };
}
