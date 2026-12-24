// House rules: which cards are wild, and the natural pair that takes the pot.
import { parseRank, parseCard, rankPlural, cardName } from './deck.js';

// Wild cards as written in a recipe or saved by the player: { ranks: ['2','J'], cards: ['KD'] }
export const PRESETS = {
  none: { name: 'No wild cards', wild: { ranks: [], cards: [] } },
  dave: { name: "Dave's house (2s, Jacks, K♦\uFE0E)", wild: { ranks: ['2', 'J'], cards: ['KD'] } },
};

// Turns that into a quick test: compileWild(w)(card) -> true or false
// { rule: 'follow-the-queen' } adds a rank that changes during the hand; follow says where it stands (see flip.js).
// { middle: 'card' } makes one shared card wild once it is turned over, { middle: 'rank' } all the cards like it too. middle = that card, or null.
export function compileWild(wild, follow = 0, middle = null) {
  wild = wild || {};
  if (wild.rule && wild.rule !== 'follow-the-queen') throw new Error(`Unknown wild rule: ${wild.rule}`);
  const yes = new Uint8Array(52), ranks = (wild.ranks || []).map(parseRank);
  if (wild.rule && follow > 1) ranks.push(follow);
  if (wild.middle && !['card', 'rank'].includes(wild.middle)) throw new Error(`Unknown middle card rule: ${wild.middle}`);
  if (wild.middle === 'rank' && middle) ranks.push(middle.r);
  for (const r of ranks) for (let s = 0; s < 4; s++) yes[s * 13 + r - 2] = 1;
  for (const c of wild.cards || []) yes[parseCard(c).id] = 1;
  if (wild.middle && middle) yes[middle.id] = 1;
  return card => yes[card.id] === 1;
}

// '2s, Jacks and K♦'
export function wildText(wild, follow = 0, middle = null) {
  wild = wild || {};
  const ranks = [...new Set([...(wild.ranks || []).map(parseRank), ...(wild.rule && follow > 1 ? [follow] : []), ...(wild.middle === 'rank' && middle ? [middle.r] : [])])].sort((a, b) => a - b);
  const cards = [...new Set([...(wild.cards || []).map(parseCard), ...(wild.middle && middle ? [middle] : [])])].filter(c => !ranks.includes(c.r));
  const list = [...ranks.map(rankPlural), ...cards.map(cardName)];
  if (wild.middle && !middle) list.push(wild.middle === 'rank' ? 'every card like the middle one' : 'the middle card');
  if (!list.length) return wild.rule ? 'Nothing yet' : 'Nothing';
  return list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
}

// What a turned-over No Peek card changes about the wild cards, in words ('' if nothing). was, follow: see flip.js.
export function wildNews(wild, was, follow, card) {
  if (!wild?.rule || (follow === was && card.r !== 12)) return '';
  if (follow === 1) return `${was > 1 && !(wild.ranks || []).some(r => parseRank(r) === was) ? `${rankPlural(was)} are not wild any more. ` : ''}The next card is wild${queensToo(wild)}.`;
  return `All ${rankPlural(follow)} are wild now!`;
}
export const queensToo = wild => ((wild.ranks || []).includes('Q') ? ' too' : '');

// Does this player hold a natural pair of the rank? Only their own cards, and wild cards never count.
// Returns null, or { rank, suit, cards } where suit is the best suit held (0 = spades, the highest).
export function naturalPair(cards, rank, isWild) {
  const got = cards.filter(c => c.r === rank && !isWild(c)).sort((a, b) => a.s - b.s);
  return got.length >= 2 ? { rank, suit: got[0].s, cards: got.slice(0, 2) } : null;
}

// Two players can both have it: the highest suit is first.
export const bySuit = (a, b) => a.pair.suit - b.pair.suit;
