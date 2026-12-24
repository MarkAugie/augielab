// Which cards make a player's hand: all their own cards, or their own cards plus one line of shared cards.
import { evaluate, score } from './evaluate.js';

// board: { slot: card }, only the cards that count so far (face up, or all of them at the showdown)
export function scoreWith(recipe, own, board, isWild) {
  const lines = recipe.use?.lines; if (!lines) return score(own, isWild);
  let best = -1;
  for (const { slots } of lines) {
    const cards = own.slice(); for (const s of slots) if (board[s]) cards.push(board[s]);
    const v = score(cards, isWild); if (v > best) best = v;
  }
  return best;
}

// The same, with everything the screen needs. line = { name, slots }, or null if the game has no lines.
export function evaluateWith(recipe, own, board, isWild) {
  const lines = recipe.use?.lines; if (!lines) return { ...evaluate(own, isWild), line: null };
  let best = null;
  for (const line of lines) {
    const e = evaluate([...own, ...line.slots.map(s => board[s]).filter(Boolean)], isWild);
    if (!best || e.score > best.score) best = { ...e, line };
  }
  return best;
}
