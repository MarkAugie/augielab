// The second checker: slow, simple, and written without looking at evaluate.js. Used only in tests.
// It lists every five-card hand there can be (repeats allowed, because wild cards can copy), best first,
// and takes the first one these cards can make.
const NAMES = { five: 9, sflush: 8, four: 7, full: 6, flush: 5, straight: 4, three: 3, twopair: 2, pair: 1, high: 0 };

function judge(ranks, flush) {
  const groups = Object.entries(ranks.reduce((m, r) => ((m[r] = (m[r] || 0) + 1), m), {})).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const shape = groups.map(g => g[0]).join(''), tie = groups.map(g => g[1]);
  const sorted = ranks.slice().sort((a, b) => a - b).join();
  let top = 0;
  for (let h = 6; h <= 14; h++) if (sorted === [h - 4, h - 3, h - 2, h - 1, h].join()) top = h;
  if (sorted === '2,3,4,5,14') top = 5;
  if (shape === '5') return [NAMES.five, ...tie];
  if (top && flush) return [NAMES.sflush, top];
  if (shape === '41') return [NAMES.four, ...tie];
  if (shape === '32') return [NAMES.full, ...tie];
  if (flush) return [NAMES.flush, ...tie];
  if (top) return [NAMES.straight, top];
  if (shape === '311') return [NAMES.three, ...tie];
  if (shape === '221') return [NAMES.twopair, ...tie];
  if (shape === '2111') return [NAMES.pair, ...tie];
  return [NAMES.high, ...tie];
}
export const compare = (a, b) => { for (let i = 0; i < 6; i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };

const ALL = [];
for (let a = 2; a <= 14; a++) for (let b = a; b <= 14; b++) for (let c = b; c <= 14; c++) for (let d = c; d <= 14; d++) for (let e = d; e <= 14; e++) {
  const ranks = [a, b, c, d, e];
  ALL.push({ ranks, suit: -1, value: judge(ranks, false) });
  if (new Set(ranks).size === 5) for (let s = 0; s < 4; s++) ALL.push({ ranks, suit: s, value: judge(ranks, true) });
}
ALL.sort((x, y) => compare(y.value, x.value));

// Five or more cards.
export function slowBest(cards, isWild) {
  const wilds = cards.filter(isWild).length, naturals = cards.filter(c => !isWild(c));
  for (const { ranks, suit, value } of ALL) {
    const left = naturals.filter(c => suit < 0 || c.s === suit).map(c => c.r); let need = 0;
    for (const r of ranks) { const i = left.indexOf(r); if (i >= 0) left.splice(i, 1); else if (++need > wilds) break; }
    if (need <= wilds) return value;
  }
}

// The most literal way: put every one of the 52 cards in place of each wild card, and try every group of five.
// Also handles 1 to 4 cards. Only for a few wild cards.
export function literalBest(cards, isWild) {
  let best = null;
  const five = hand => {
    if (hand.length < 5) {        // no straights, flushes or full houses yet
      const g = Object.entries(hand.reduce((m, c) => ((m[c.r] = (m[c.r] || 0) + 1), m), {})).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
      const shape = g.map(x => x[0]);
      const cat = shape[0] === 4 ? NAMES.four : shape[0] === 3 ? NAMES.three : shape[0] === 2 ? (shape[1] === 2 ? NAMES.twopair : NAMES.pair) : NAMES.high;
      return [cat, ...g.map(x => x[1])];
    }
    return judge(hand.map(c => c.r), hand.every(c => c.s === hand[0].s) && new Set(hand.map(c => c.r)).size === 5);
  };
  const groups = (hand, from, pick) => {
    if (pick.length === Math.min(5, hand.length)) { const v = five(pick); if (!best || compare(v, best) > 0) best = v; return; }
    for (let i = from; i < hand.length; i++) groups(hand, i + 1, [...pick, hand[i]]);
  };
  const fill = (i, hand) => {
    if (i === cards.length) return groups(hand, 0, []);
    if (!isWild(cards[i])) return fill(i + 1, [...hand, cards[i]]);
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) fill(i + 1, [...hand, { r, s }]);
  };
  fill(0, []);
  return best;
}
