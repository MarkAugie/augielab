// House rules: which cards are wild, and the natural pair that takes the pot.
import { parseRank, parseCard, rankName, rankPlural, cardName, SUITS } from './deck.js';

// Wild cards as written in a recipe or saved by the player: { ranks: ['2','J'], cards: ['KD'] }
export const PRESETS = {
  none: { name: 'No wild cards', wild: { ranks: [], cards: [] } },
  dave: { name: "Dave's house (2s, Jacks, K♦)", wild: { ranks: ['2', 'J'], cards: ['KD'] } },
};

// Turns that into a quick test: compileWild(w)(card) -> true or false
export function compileWild(wild = {}) {
  if (wild.rule) throw new Error(`Wild rule not built yet: ${wild.rule}`);
  const yes = new Uint8Array(52), ranks = (wild.ranks || []).map(parseRank);
  for (const r of ranks) for (let s = 0; s < 4; s++) yes[s * 13 + r - 2] = 1;
  for (const c of wild.cards || []) yes[parseCard(c).id] = 1;
  return card => yes[card.id] === 1;
}

// '2s, Jacks and K♦'
export function wildText(wild = {}) {
  const ranks = [...new Set((wild.ranks || []).map(parseRank))].sort((a, b) => a - b);
  const cards = (wild.cards || []).map(parseCard).filter(c => !ranks.includes(c.r));
  const list = [...ranks.map(rankPlural), ...cards.map(cardName)];
  if (!list.length) return 'Nothing';
  return list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
}

// Does this player hold a natural pair of the rank? Only their own cards, and wild cards never count.
// Returns null, or { rank, suit, cards } where suit is the best suit held (0 = spades, the highest).
export function naturalPair(cards, rank, isWild) {
  const got = cards.filter(c => c.r === rank && !isWild(c)).sort((a, b) => a.s - b.s);
  return got.length >= 2 ? { rank, suit: got[0].s, cards: got.slice(0, 2) } : null;
}

// Two players can both have it: the highest suit is first.
export const bySuit = (a, b) => a.pair.suit - b.pair.suit;
export const suitOrderText = SUITS.join(' ');
export const pairText = rank => `natural pair of ${rankName(rank)}s`;
