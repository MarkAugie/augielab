// The best five-card hand, with any number of wild cards.
// Order, high to low: five of a kind, straight flush, four of a kind, full house, flush, straight,
// three of a kind, two pair, one pair, high card.
// Works for 1 to 4 cards too (what a player is showing): straights, flushes and full houses need five cards.
// In a flush a wild card stands for the highest rank that is missing, so there is no "double-ace flush".
import { rankWord, rankPlural, SUIT_NAMES } from './deck.js';

export const CATS = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Five of a kind'];

// Rank sets are bit masks: bit r is on when rank r is there. STRAIGHTS[h] = the five ranks of a straight up to h.
export const STRAIGHTS = [];
for (let h = 6; h <= 14; h++) STRAIGHTS[h] = 0b11111 << (h - 4);
STRAIGHTS[5] = (0b1111 << 2) | (1 << 14);      // 5 4 3 2 A
const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

function pack(cat, tb) { let s = cat; for (let i = 0; i < 5; i++) s = s * 15 + (tb[i] || 0); return s; }

// Looks for the best hand and reports { cat, tb, suit }. tb = the ranks that settle a tie, most important first.
function find(cards, isWild) {
  const n = cards.length, cnt = new Uint8Array(15), suit = [0, 0, 0, 0];
  let w = 0, all = 0;
  for (const c of cards) {
    if (isWild(c)) { w++; continue; }
    cnt[c.r]++; suit[c.s] |= 1 << c.r; all |= 1 << c.r;
  }
  const five = Math.min(5, n);
  const most = k => { for (let r = 14; r >= 2; r--) if (cnt[r] + w >= k) return r; return 0; };
  // the highest natural cards that aren't already used
  const kick = (used, k) => {
    const out = [];
    for (let r = 14; r >= 2 && out.length < k; r--) if (!used.includes(r)) for (let i = 0; i < cnt[r] && out.length < k; i++) out.push(r);
    return out;
  };
  let r;
  if (n >= 5) {
    if ((r = most(5))) return { cat: 9, tb: [r] };
    for (let h = 14; h >= 5; h--) for (let s = 0; s < 4; s++) if (bits(STRAIGHTS[h] & ~suit[s]) <= w) return { cat: 8, tb: [h], suit: s };
  }
  if (n >= 4 && (r = most(4))) return { cat: 7, tb: [r, ...kick([r], five - 4)] };
  if (n >= 5) {
    for (let a = 14; a >= 2; a--) { if (cnt[a] + w < 3) continue;
      for (let b = 14; b >= 2; b--) if (a !== b && Math.max(0, 3 - cnt[a]) + Math.max(0, 2 - cnt[b]) <= w) return { cat: 6, tb: [a, b] }; }
    let best = null;
    for (let s = 0; s < 4; s++) {
      if (bits(suit[s]) + w < 5) continue;
      const tb = []; let left = w;
      for (let x = 14; x >= 2 && tb.length < 5; x--) if (suit[s] >> x & 1) tb.push(x); else if (left) { left--; tb.push(x); }
      if (!best || pack(5, tb) > pack(5, best.tb)) best = { cat: 5, tb, suit: s };
    }
    if (best) return best;
    for (let h = 14; h >= 5; h--) if (bits(STRAIGHTS[h] & ~all) <= w) return { cat: 4, tb: [h] };
  }
  if (n >= 3 && (r = most(3))) return { cat: 3, tb: [r, ...kick([r], five - 3)] };
  if (n >= 4 && !w) {
    const p = []; for (let x = 14; x >= 2 && p.length < 2; x--) if (cnt[x] === 2) p.push(x);
    if (p.length === 2) return { cat: 2, tb: [...p, ...kick(p, five - 4)] };
  }
  if (n >= 2 && (r = most(2))) return { cat: 1, tb: [r, ...kick([r], five - 2)] };
  return { cat: 0, tb: w ? [14] : kick([], five) };     // a lone wild card counts as an ace
}

// Just a number: the higher hand wins, equal numbers tie. For the odds, which need thousands of these.
export function score(cards, isWild) {
  if (!cards.length) return -1;
  const h = find(cards, isWild); return pack(h.cat, h.tb);
}

// Everything the screen needs: { cat, tb, score, name, cards, stands }
// cards = the (up to) five cards used; stands = [{ card, r, s }], what each wild card plays as (s only when the suit matters).
export function evaluate(cards, isWild) {
  if (!cards.length) return { cat: -1, tb: [], score: -1, name: 'No cards yet', cards: [], stands: [] };
  const h = find(cards, isWild), { cat, tb, suit } = h;
  // the ranks the hand is made of, one per card
  const want = cat === 9 ? Array(5).fill(tb[0])
    : cat === 8 || cat === 4 ? (tb[0] === 5 ? [5, 4, 3, 2, 14] : [0, 1, 2, 3, 4].map(i => tb[0] - i))
    : cat === 7 ? [tb[0], tb[0], tb[0], ...tb]
    : cat === 6 ? [tb[0], tb[0], tb[0], tb[1], tb[1]]
    : cat === 3 ? [tb[0], tb[0], ...tb]
    : cat === 2 ? [tb[0], tb[0], tb[1], tb[1], ...tb.slice(2)]
    : cat === 1 ? [tb[0], ...tb] : tb;
  const natural = cards.filter(c => !isWild(c)), wilds = cards.filter(isWild), used = [], stands = [];
  for (const r of want) {
    const i = natural.findIndex(c => c.r === r && (suit === undefined || c.s === suit));
    if (i >= 0) used.push(natural.splice(i, 1)[0]);
    else { const card = wilds.shift(); used.push(card); stands.push({ card, r, s: suit }); }
  }
  // A wild card that is itself the card needed stands for itself: give it that place, so there is nothing to explain.
  for (const a of stands) {
    const fits = x => x.r === a.card.r && (x.s === undefined || x.s === a.card.s), b = !fits(a) && stands.find(x => fits(x) && !(x.card.r === x.r && (x.s === undefined || x.s === x.card.s)));
    if (b) [a.r, b.r] = [b.r, a.r];
  }
  return { cat, tb, score: pack(cat, tb), name: nameOf(h), cards: used, stands };
}

function nameOf({ cat, tb, suit }) {
  const [a, b] = tb;
  switch (cat) {
    case 9: return `Five ${rankPlural(a)}`;
    case 8: return a === 14 ? `Royal flush in ${SUIT_NAMES[suit]}` : `Straight flush, ${rankWord(a)} high`;
    case 7: return `Four ${rankPlural(a)}`;
    case 6: return `Full house, ${rankPlural(a)} over ${rankPlural(b)}`;
    case 5: return `Flush, ${rankWord(a)} high`;
    case 4: return `Straight, ${rankWord(a)} high`;
    case 3: return `Three ${rankPlural(a)}`;
    case 2: return `Two pair, ${rankPlural(a)} and ${rankPlural(b)}`;
    case 1: return `Pair of ${rankPlural(a)}`;
    default: return `${rankWord(a)} high`;
  }
}
