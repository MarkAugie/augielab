// The made-up players. They only get their own view of the table, never the hidden cards.
import { chanceToWin, potOdds } from '../engine/odds.js';

// value: bets or raises when the hand is this many times better than an average one.
// call: how much of the fair price they insist on (1 = exactly the pot odds, lower = calls more, higher = folds more).
// nerve: how big their bets are, as a part of the pot. loves: the games they pick when they deal and it is dealer's choice.
// bluff: how often they bet or raise with nothing much. shy: how often they only call with a raising hand.
export const PLAYERS = [
  { id: 'carl', name: 'Carl', title: 'Careful Carl', face: '🧐', about: 'Folds a lot. When he bets, he has something.', value: 1.75, call: 1.25, bluff: .01, shy: .35, nerve: 0.3, loves: ['elevator', 'holdem'],
    says: { win: ['I waited for that one.', 'Slow and steady.'], fold: ['Not for me.', 'Too rich for me.'], raise: ["I like this one.", 'Up we go.'], bet: ["I'll bet.", 'This is a good one.'], call: ['Hmm. All right.', "I'll see it."] } },
  { id: 'betty', name: 'Betty', title: 'Bluffing Betty', face: '😏', about: 'Bets good hands, and now and then nothing at all.', value: 1.4, call: .9, bluff: .16, shy: .15, nerve: 0.5, loves: ['baseball', 'criss-cross', 'no-peek'],
    says: { win: ['Was I bluffing? Never!', 'Thank you, darling.'], fold: ['Fine, you win.', "I'll get you next time."], raise: ['Raise! Scared?', 'More, please.'], bet: ["Let's make it fun.", 'Who wants in?'], call: ["I'm in.", 'Oh, why not.'] } },
  { id: 'chuck', name: 'Chuck', title: 'Chasing Chuck', face: '🤠', about: 'Stays in, hoping for the card he needs.', value: 1.7, call: .55, bluff: .03, shy: .4, nerve: 0.3, loves: ['no-peek', 'criss-cross'],
    says: { win: ['Yeehaw! It came!', 'Told you it was coming.'], fold: ['Even I give up.', 'Nope.'], raise: ['Giddy up!', 'Got it at last!'], bet: ['Here goes.', 'Feeling lucky.'], call: ['One more card!', "It's coming, I know it."] } },
  { id: 'sam', name: 'Sam', title: 'Steady Sam', face: '🙂', about: 'Plays close to the odds.', value: 1.45, call: 1, bluff: .05, shy: .2, nerve: 0.4, loves: ['holdem', 'axe', 'baseball', 'elevator'],
    says: { win: ['The odds were good.', 'Nice pot.'], fold: ["The odds aren't there.", "I'm out."], raise: ['Raise.', 'Worth a raise.'], bet: ['Bet.', 'Worth a bet.'], call: ['Call.', 'Fair price.'] } },
  { id: 'rosie', name: 'Rosie', title: 'Rowdy Rosie', face: '😄', about: 'Loves to raise. Hard to scare off.', value: 1.15, call: .75, bluff: .1, shy: .05, nerve: 0.6, loves: ['axe', 'baseball'],
    says: { win: ['Woohoo! Come to Rosie!', 'Again! Again!'], fold: ['Boo!', 'Next one is mine.'], raise: ['Raise it up!', 'Woo! More!'], bet: ['Bet! Bet! Bet!', 'Get your chips in!'], call: ["You can't scare me.", "I'm staying."] } },
];

// legal, toCall and raiseCost come from the engine's 'turn' event.
export function decide(player, view, { legal, toCall }, { random = Math.random, tries = 250, maxMs = 60 } = {}) {
  if (legal.buy) return view.pot > toCall * 2 || random() < player.bluff * 2 ? 'buy' : 'pass';      // an extra card, if the pot is worth it
  if (legal.flip) return 'flip';                           // No Peek: nothing to decide
  const { win } = chanceToWin(view, { tries, random, maxMs });
  const live = view.seats.filter(s => !s.folded).length;
  const strength = win * live;                             // 1 = an average hand at this table
  const wobble = 1 + (random() - .5) * .16;                // nobody plays exactly the same every time
  const good = strength * wobble >= player.value + view.raises * .2 && random() >= player.shy;
  const bluff = random() < player.bluff && win > .02;      // no point if everyone can see it's lost
  if (legal.check) return legal.bet && (good || bluff) ? 'bet' : 'check';
  if (legal.raise && (good || (bluff && view.raises === 0))) return 'raise';
  return win * wobble >= potOdds(view, toCall).need * player.call ? 'call' : 'fold';
}

// How much to bet or raise: a bigger pot asks for a bigger bet. nerve: the part of the pot this player likes to bet.
export function betAmount(player, view, max, amounts, random = Math.random) {
  const want = view.pot * player.nerve * (.6 + random() * .8), can = amounts.filter(a => a <= max);
  return can.length ? can.reduce((best, a) => (Math.abs(a - want) < Math.abs(best - want) ? a : best)) : max;
}

// Dealer's choice: mostly a favourite, now and then any game.
export function pickGame(player, ids, random = Math.random) {
  const fav = player.loves.filter(id => ids.includes(id)), from = fav.length && random() < .75 ? fav : ids;
  return from[Math.floor(random() * from.length)];
}

export function line(player, action, random = Math.random) {
  const l = player.says[action]; return l && random() < .45 ? l[Math.floor(random() * l.length)] : '';
}
