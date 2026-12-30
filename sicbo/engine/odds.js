// Exact odds, by simply going through all 216 rolls.
import { hits } from './bets.js';
import { PARTS, winParts } from './tables.js';

export const ROLLS = [];
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) ROLLS.push(Object.freeze([a, b, c]));
Object.freeze(ROLLS);

// { ways, chance, lost, edge }: ways out of 216, and what the house keeps of each chip in the long run.
// lost = what 216 one-chip bets lose in all, one on every roll, in parts. It is a whole number, so 0 really means fair.
export function odds(b, tableId) {
  let ways = 0, lost = 0;
  for (const r of ROLLS) { const h = hits(b, r); if (h) { ways++; lost -= winParts(tableId, b, h); } else lost += PARTS; }
  return { ways, chance: ways / 216, lost, edge: lost / (216 * PARTS) };
}
