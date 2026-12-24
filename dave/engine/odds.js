// Chance to win, by dealing the unseen cards out at random many times (Monte Carlo).
// Works from a player's view (Hand.viewFor), so it can't peek at hidden cards.
// It doesn't guess anything from how people bet: every unseen card is equally likely.
import { DECK } from './deck.js';
import { score } from './evaluate.js';
import { naturalPair, bySuit } from './rules.js';

// Returns { win, tries }: win = share of the pot won on average, 0 to 1 (a two-way tie counts as a half).
export function chanceToWin(view, { tries = 300, random = Math.random, maxMs = 150 } = {}) {
  const { me, recipe, stepIndex, isWild, naturalRank, extraRanks, seats } = view;
  const live = seats.map((_, i) => i).filter(i => !seats[i].folded);
  if (live.length === 1) return { win: 1, tries: 0 };
  const seen = new Set(); let hidden = 0;
  for (const s of seats) for (const c of s.cards) if (c.card) seen.add(c.card.id);
  for (const i of live) hidden += seats[i].cards.filter(c => !c.card).length;
  const rest = DECK.filter(c => !seen.has(c.id));
  const deals = recipe.steps.slice(stepIndex + 1).filter(s => s.type === 'deal');
  const order = live.slice().sort((a, b) => ((a - view.dealer - 1 + seats.length) % seats.length) - ((b - view.dealer - 1 + seats.length) % seats.length));
  const pairs = hands => (naturalRank ? live.map(seat => ({ seat, pair: naturalPair(hands[seat], naturalRank, isWild) })).filter(x => x.pair).sort(bySuit) : []);

  const started = Date.now(); let won = 0, done = 0;
  for (let guard = tries * 4; done < tries && guard > 0; guard--) {
    if ((guard & 15) === 0 && done >= 30 && Date.now() - started > maxMs) break;
    let left = rest.length;                      // draw without putting back
    const draw = () => { const j = Math.floor(random() * left--); const c = rest[j]; rest[j] = rest[left]; rest[left] = c; return c; };
    const hands = [];
    for (const i of live) hands[i] = seats[i].cards.map(c => c.card || draw());
    if (hidden && pairs(hands).length) continue;  // impossible: the hand would already be over
    let natural = [];
    for (const step of deals) {
      for (let k = 0; k < step.count; k++) for (const i of order) {
        let c; do { c = draw(); hands[i].push(c); } while (step.face === 'up' && extraRanks.includes(c.r) && left > 0);
      }
      if ((natural = pairs(hands)).length) break;
    }
    done++;
    if (natural.length) { if (natural[0].seat === me) won++; continue; }
    const mine = score(hands[me], isWild); let ties = 1, beaten = false;
    for (const i of live) if (i !== me) { const v = score(hands[i], isWild); if (v > mine) { beaten = true; break; } if (v === mine) ties++; }
    if (!beaten) won += 1 / ties;
  }
  return { win: done ? won / done : 1 / live.length, tries: done };
}
