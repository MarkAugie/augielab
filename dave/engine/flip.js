// No Peek: what one turned-over card does. Used by the game itself and by the odds, so they can't disagree.
import { score } from './evaluate.js';

// follow: 0 = no queen yet, 1 = a queen was just turned over (the next card is wild), 2..14 = that rank is wild.
export const nextFollow = (follow, card) => (card.r === 12 ? 1 : follow === 1 ? card.r : follow);

// Who has the best hand showing? up[i] = the cards player i has turned over. On a tie `keep` stays in front,
// otherwise the first in the list. Returns -1 if nobody in the list has turned over a card.
export function bestShowing(up, seats, isWild, keep = -1) {
  let best = seats.includes(keep) && up[keep].length ? keep : -1, top = best >= 0 ? score(up[best], isWild) : -1;
  for (const i of seats) if (i !== best && up[i].length) { const v = score(up[i], isWild); if (v > top) { best = i; top = v; } }
  return best;
}

// `seat` has just turned a card over. A new wild card can change who was in front, so that is worked out again first.
// Returns { leader, done }: done = this turn is over, because the player beat the best hand (or there was none).
export function afterFlip(up, seats, seat, leader, isWild) {
  if (leader < 0) return { leader: seat, done: true };
  const front = bestShowing(up, seats.filter(i => i !== seat), isWild, leader);
  return front < 0 || score(up[seat], isWild) > score(up[front], isWild) ? { leader: seat, done: true } : { leader: front, done: false };
}

// The next player to turn cards over: still in, not in front, with cards left. -1 = nobody, so the hand is over.
export function nextToFlip(from, n, seats, leader, left) {
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (seats.includes(i) && i !== leader && left[i] > 0) return i; }
  return -1;
}
