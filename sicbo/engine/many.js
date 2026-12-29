// Thousands of rounds of one bet in a row, without drawing the dice. The numbers come from your browser, not from the quantum generator.
import { bet, hits } from './bets.js';
import { roll } from './roll.js';
import { PARTS, winParts } from './tables.js';

// A bigger bite of random bytes at a time: asking for them one by one would be slow.
function byteMaker() { const a = new Uint8Array(4096); let i = a.length; return () => { if (i === a.length) { globalThis.crypto.getRandomValues(a); i = 0; } return a[i++]; }; }

// Starts with `start` chips and bets `chips` on `id` every round, until the rounds or the chips run out.
// line = your chips (in parts) every `every` rounds, first at 0 rounds, last at the final round.
export function playMany({ id, chips, table, rounds = 10000, start = 1000, every = 1, nextByte = byteMaker() }) {
  const b = bet(id), cost = chips * PARTS, pays = [0, 1, 2, 3].map(h => (h && (h === 1 || b.kind === 'number') ? chips * winParts(table, b, h) : 0));
  let parts = start * PARTS, n = 0, wins = 0, high = parts, low = parts; const line = [[0, parts]];
  while (n < rounds && parts >= cost) {
    const h = hits(b, roll(nextByte)); n++; if (h) { wins++; parts += pays[h]; } else parts -= cost;
    if (parts > high) high = parts; if (parts < low) low = parts; if (n % every === 0) line.push([n, parts]);
  }
  if (line.at(-1)[0] !== n) line.push([n, parts]);
  return { rounds: n, wins, parts, high, low, line, broke: n < rounds, bet: n * chips };
}
