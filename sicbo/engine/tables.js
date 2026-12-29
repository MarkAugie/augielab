// The three pay tables. "Pays" is what you win for each chip, on top of getting the chip back.
// Atlantic City: wizardofodds.com, lcb.org and pokernews.com agree (read 2026-12-29).
// Macau: wizardofodds.com and Wikipedia agree (read 2026-12-29).
// Fair: worked out from the 216 rolls, so nobody has an edge.
//
// Chips are counted in parts: 350 parts make one chip. That is the smallest number that keeps every
// fair payout (37/35, 31/5, 25/2, 65/7, 191/25...) a whole number, so chips always add up exactly.
export const PARTS = 350;

const low = t => Math.min(t, 21 - t);                  // total 17 pays like 4, 16 like 5, and so on
const table = (id, name, note, p) => Object.freeze({ id, name, note, ...p });
export const TABLES = Object.freeze({
  ac: table('ac', 'Atlantic City', 'The usual American table.', {
    small: 1, big: 1, number: [1, 2, 3], two: 5, double: 10, any: 30, triple: 180,
    total: { 4: 60, 5: 30, 6: 17, 7: 12, 8: 8, 9: 6, 10: 6 } }),
  macau: table('macau', 'Macau', 'Pays less on doubles, triples and most long shots.', {
    small: 1, big: 1, number: [1, 2, 3], two: 5, double: 8, any: 24, triple: 150,
    total: { 4: 50, 5: 18, 6: 14, 7: 12, 8: 8, 9: 6, 10: 6 } }),
  fair: table('fair', 'Fair', 'No house edge. You won’t find this one in a casino.', {
    small: 37 / 35, big: 37 / 35, number: [1, 3, 5], two: 31 / 5, double: 25 / 2, any: 35, triple: 215,
    total: { 4: 71, 5: 35, 6: 103 / 5, 7: 67 / 5, 8: 65 / 7, 9: 191 / 25, 10: 7 } }),
});
export const DEFAULT_TABLE = 'ac';

// What one chip wins, in parts. h = the answer from hits(), 1 or more.
export function winParts(tableId, b, h = 1) {
  const t = TABLES[tableId]; if (!t) throw new Error(`No such table: ${tableId}`);
  const pays = b.kind === 'number' ? t.number[h - 1] : b.kind === 'total' ? t.total[low(b.total)] : t[b.kind];
  return Math.round(pays * PARTS);                     // only clears the dust from 37 / 35 and friends
}

// 350 -> '1', 370 -> '1.06', 21000 -> '60', 1234 chips -> '1,234'
export function chipText(parts) {
  const whole = parts % PARTS === 0, sign = parts < 0 ? '−' : '';
  return sign + (Math.abs(parts) / PARTS).toLocaleString('en-US', whole ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
// What the table says it pays: '60', '1, 2 or 3', '12.5'
export function paysText(tableId, b) {
  const one = h => String(Math.round(winParts(tableId, b, h) / PARTS * 100) / 100);
  return b.kind === 'number' ? `${one(1)}, ${one(2)} or ${one(3)}` : one(1);
}
