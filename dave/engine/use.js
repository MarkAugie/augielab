// Which cards make a player's hand: all their own cards, or their own cards plus one line of shared cards.
// recipe.use.fromHand = 2: exactly two of their own cards count, together with the line (Criss Cross).
import { evaluate, score } from './evaluate.js';

// every way to pick k of these cards
export function choose(cards, k) {
  if (!k || cards.length <= k) return [cards];
  const out = [], go = (from, got) => { if (got.length === k) { out.push(got); return; } for (let i = from; i <= cards.length - (k - got.length); i++) go(i + 1, [...got, cards[i]]); };
  go(0, []); return out;
}

// board: { slot: card }, only the cards that count so far (face up, or all of them at the showdown)
export function scoreWith(recipe, own, board, isWild) {
  const lines = recipe.use?.lines; if (!lines) return score(own, isWild);
  let best = -1; const hands = choose(own, recipe.use.fromHand);
  for (const { slots } of lines) {
    const mid = []; for (const s of slots) if (board[s]) mid.push(board[s]);
    for (const h of hands) { const v = score(h.concat(mid), isWild); if (v > best) best = v; }
  }
  return best;
}

// The same, with everything the screen needs. line = { name, slots }, or null if the game has no lines.
export function evaluateWith(recipe, own, board, isWild) {
  const lines = recipe.use?.lines; if (!lines) return { ...evaluate(own, isWild), line: null };
  let best = null; const hands = choose(own, recipe.use.fromHand);
  for (const line of lines) for (const h of hands) {
    const e = evaluate([...h, ...line.slots.map(s => board[s]).filter(Boolean)], isWild);
    if (!best || e.score > best.score) best = { ...e, line };
  }
  return best;
}
