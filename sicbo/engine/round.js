// Your chips and your bets. Every change to them goes through here.
// game = { parts, bets, last, table, undo }: parts = chips in hand (350 parts = 1 chip), bets = { id: whole chips }.
import { BETS, bet, hits, isBet, total, isTriple } from './bets.js';
import { DEFAULT_TABLE, PARTS, TABLES, winParts } from './tables.js';

export { PARTS };
export const START = 1000, CHIPS = [1, 5, 25, 100], SPOT_LIMIT = 500;
export const newGame = (table = DEFAULT_TABLE) => ({ parts: START * PARTS, bets: {}, last: {}, table, undo: [] });

export const staked = bets => Object.values(bets).reduce((a, b) => a + b, 0);
export const inHand = game => Math.floor(game.parts / PARTS);                       // whole chips you can still bet
export const worth = game => game.parts + staked(game.bets) * PARTS;                // hand and table together, in parts
export const isBroke = game => worth(game) < PARTS;

function change(game, bets) {                                                       // swaps the bets, moving chips to match
  game.parts += (staked(game.bets) - staked(bets)) * PARTS; game.bets = bets;
}
// Each returns '' if it worked, or why not: 'chips' (not enough), 'limit' (spot is full), 'nothing'.
export function place(game, id, chips) {
  bet(id); if (!CHIPS.includes(chips)) throw new Error(`No such chip: ${chips}`);
  if (chips > inHand(game)) return 'chips';
  if ((game.bets[id] || 0) + chips > SPOT_LIMIT) return 'limit';
  game.undo.push(game.bets); change(game, { ...game.bets, [id]: (game.bets[id] || 0) + chips }); return '';
}
export function undo(game) { if (!game.undo.length) return 'nothing'; change(game, game.undo.pop()); return ''; }
export function clear(game) { if (!staked(game.bets)) return 'nothing'; game.undo.push(game.bets); change(game, {}); return ''; }
// Puts last round's bets down again, in place of what is there now.
export function same(game) {
  if (!staked(game.last)) return 'nothing';
  if (staked(game.last) > inHand(game) + staked(game.bets)) return 'chips';
  game.undo.push(game.bets); change(game, { ...game.last }); return '';
}

// Pays every bet for this roll and clears the table. Amounts in parts; win is on top of the chips you bet.
export function settle(game, dice) {
  if (!Array.isArray(dice) || dice.length !== 3 || !dice.every(d => Number.isInteger(d) && d >= 1 && d <= 6)) throw new Error(`Not a roll: ${dice}`);
  const chips = staked(game.bets); if (!chips) throw new Error('No bets on the table');
  const wins = [], losses = []; let back = 0;
  for (const [id, n] of Object.entries(game.bets)) {
    const b = bet(id), h = hits(b, dice);
    if (h) { const win = n * winParts(game.table, b, h); wins.push({ id, chips: n, win }); back += n * PARTS + win; } else losses.push({ id, chips: n });
  }
  game.parts += back; game.last = game.bets; game.bets = {}; game.undo = [];
  return { dice: [...dice], total: total(dice), triple: isTriple(dice), staked: chips, wins, losses, back, net: back - chips * PARTS };
}
// Every spot this roll wins on, bet or not.
export const winners = dice => BETS.filter(b => hits(b, dice)).map(b => b.id);

// Free chips. Takes the bets off the table and starts again with 1,000.
export function rebuy(game) { game.parts = START * PARTS; game.bets = {}; game.undo = []; }

// ---------- saving ----------
const MOST = 1e9 * PARTS;                                                           // more than a billion chips is a broken save
export const pack = game => ({ parts: game.parts, bets: game.bets, last: game.last, table: game.table });
const cleanBets = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([id, n]) => isBet(id) && Number.isInteger(n) && n > 0 && n <= SPOT_LIMIT));
// Reads a saved game. Anything odd is dropped, so a broken save can never break the page.
export function unpack(saved) {
  const g = newGame(); if (!saved || typeof saved !== 'object') return g;
  if (Number.isSafeInteger(saved.parts) && saved.parts >= 0 && saved.parts <= MOST) g.parts = saved.parts;
  if (typeof saved.table === 'string' && Object.hasOwn(TABLES, saved.table)) g.table = saved.table;
  g.bets = cleanBets(saved.bets); g.last = cleanBets(saved.last); return g;
}
