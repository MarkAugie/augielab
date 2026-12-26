// Reads the table in a few words: what the others show, what is dangerous, and why your chance dropped.
// Like the rest of the coach it only gets the player's own view, so it can't know or hint at a hidden card.
import { DECK, SUIT_NAMES, rankPlural, rankWord, cardName, parseRank } from '../engine/deck.js';
import { evaluate, STRAIGHTS } from '../engine/evaluate.js';
import { evaluateWith } from '../engine/use.js';

// Do the others show cards in this game? Not when everybody shares cards in the middle.
export const showsCards = view => !view.recipe.steps.some(s => s.type === 'shared');

const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const upCards = (view, i) => view.seats[i].cards.filter(c => c.up).map(c => c.card);
const toCome = (view, i) => view.seats[i].cards.filter(c => !c.up).length + view.recipe.steps.slice(view.stepIndex + 1).filter(s => s.type === 'deal').reduce((t, s) => t + s.count, 0);
const lower = name => name[0].toLowerCase() + name.slice(1);
// 'Full house, Kings over 9s' -> 'Full house': short enough for one line
const shortName = e => (e.cat === 2 || (e.cat >= 4 && e.cat !== 7 && e.cat !== 9) ? e.name.replace(/,.*| in .*/, '') : e.name);
// 'three 8s', 'a pair of Kings', 'two pair', 'a flush'
const spoken = e => ([1, 4, 5, 6, 8].includes(e.cat) ? 'a ' : '') + (e.cat === 1 ? 'pair of ' + rankPlural(e.tb[0]) : lower(shortName(e)));

// The cards by suit and rank, wild cards apart.
function count(cards, isWild) {
  const suits = [0, 0, 0, 0], n = cards.filter(c => !isWild(c)); let ranks = 0;
  for (const c of n) { suits[c.s]++; ranks |= 1 << c.r; }
  const s = suits.indexOf(Math.max(...suits)); return { wilds: cards.length - n.length, suit: s, suited: suits[s], ranks, natural: n };
}

// One player's face-up cards. Returns null for a folded player, or
// { cat, name, text, danger, says, more }: text = the short line, says = the same inside a sentence, more = the longer story, one sentence each.
export function readSeat(view, i) {
  if (view.seats[i].folded) return null;
  const up = upCards(view, i), e = evaluate(up, view.isWild), left = toCome(view, i), more = [];
  if (!up.length) return { cat: -1, name: '', text: 'Nothing showing', danger: false, says: '', more };
  const { wilds, suit, suited, ranks, natural } = count(up, view.isWild), withWild = wilds ? `, counting ${wilds === 1 ? 'a wild card' : `${wilds} wild cards`}` : '';
  const only = natural.length ? '' : `${wilds} wild card${wilds === 1 ? '' : 's'}`;      // 'Ace high' would be odd for a lone wild 3
  const made = e.cat >= 3, suit4 = e.cat < 5 && left > 0 && suited + wilds >= 4;
  const line4 = e.cat < 4 && left > 0 && up.length >= 4 && STRAIGHTS.some(m => bits(m & ranks) + wilds >= 4);
  if (made) more.push(`${e.name} already${withWild}.${e.cat >= 8 ? '' : ' You need something better to win.'}`);
  if (suit4) more.push(`4 ${SUIT_NAMES[suit]}${withWild}: one more makes a flush.`);
  if (line4) more.push(`4 cards to a straight${withWild}: one more can fill it in.`);
  const seven = view.naturalRank && left > 0 && natural.filter(c => c.r === view.naturalRank).length === 1;
  if (seven) more.push(`One ${rankPlural(view.naturalRank).slice(0, -1)} is showing. A second one takes the pot at once.`);
  const text = made ? shortName(e) : suit4 ? `4 ${SUIT_NAMES[suit]} showing` : line4 ? '4 to a straight' : only ? only : shortName(e);
  return { cat: e.cat, name: e.name, text, danger: made || suit4 || line4, says: made ? spoken(e) : suit4 ? `4 ${SUIT_NAMES[suit]}` : line4 ? '4 cards to a straight' : only ? only.replace('1', 'a') : e.cat > 0 ? spoken(e) : '', more };
}

// The cards in the middle, for the games where the others show nothing. Returns { text, danger }.
// danger: only for the strong ones, so the warning sign keeps its meaning. A pair or 3 cards to a straight is there most of the time.
// Everything it calls possible really is: the cards needed must fit in a hand and must not all be in sight.
export function readMiddle(view) {
  const { recipe, isWild } = view, up = Object.fromEntries(view.shared.filter(c => c.card).map(c => [c.slot, c.card]));
  if (!Object.keys(up).length) return { text: view.shared.length ? 'The middle cards are still face down.' : 'No cards in the middle yet.', danger: false };
  const lines = recipe.use?.lines || [{ name: 'the middle', slots: view.shared.map(c => c.slot) }], own = recipe.use?.fromHand || view.seats[view.me].cards.length;
  const seen = new Set([...view.seats.flatMap(s => s.cards), ...view.shared].filter(c => c.card).map(c => c.card.id)), unseen = DECK.filter(c => !seen.has(c.id)), spare = unseen.filter(isWild).length;
  const found = [];
  for (const { name, slots } of lines) {
    const cards = slots.map(s => up[s]).filter(Boolean); if (!cards.length) continue;
    const soon = view.wild?.middle && slots.includes(recipe.middle) && !up[recipe.middle] ? 1 : 0;      // everybody knows that card will be wild
    const one = !name || name === 'the middle', where = one ? ' in the middle' : `, ${/diagonal/.test(name) ? 'diagonal' : name.replace('the ', '')}`, may = x => (one ? `a ${x} is possible` : `${x} possible`),      // short: it has to fit on one line of a phone
      { suit, suited, ranks, natural, wilds: w0 } = count(cards, isWild), wilds = w0 + soon;
    const plus = !wilds ? '' : wilds === 1 ? ' + wild' : ` + ${wilds} wilds`, e = evaluate(cards, isWild);
    const same = Math.max(0, ...natural.map(c => natural.filter(x => x.r === c.r).length)), top = Math.max(0, ...natural.filter(c => natural.filter(x => x.r === c.r).length === same).map(c => c.r));
    if (cards.length >= 5 && e.cat >= 4) { found.push([10, `${shortName(e)}${where}, for everybody`]); continue; }
    const all = Math.min(5, same + wilds), many = n => ['', '', 'Two', 'Three', 'Four', 'Five'][n];
    if (all >= 3) found.push([8, !same ? `${wilds} wild cards${where}: ${lower(many(Math.min(5, wilds + 1)))} of a kind for all` : wilds ? `${same === 1 ? rankWord(top) : `${many(same)} ${rankPlural(top)}`}${plus}${where}: ${lower(many(all))} ${rankPlural(top)} for all` : `${many(same)} ${rankPlural(top)}${where}, for everybody`]);
    const flush = 5 - suited - wilds;
    if (suited >= 2 && suited + wilds >= 3 && flush <= own && unseen.filter(c => c.s === suit && !isWild(c)).length + spare >= flush) found.push([flush <= 1 ? 7 : 5, `${suited} ${SUIT_NAMES[suit]}${plus}${where}: ${flush <= 1 ? 'one more is a flush' : may('flush')}`]);
    let gap = 9; for (const m of STRAIGHTS) { const has = bits(m & ranks), missing = m & ~ranks; if (!m || has + wilds < 3) continue; const open = [...Array(15).keys()].filter(r => missing >> r & 1 && unseen.some(c => c.r === r && !isWild(c))).length; if (bits(missing) - wilds <= own && open + spare + wilds >= bits(missing)) gap = Math.min(gap, 5 - has - wilds); }
    if (gap < 9) found.push([gap <= 1 ? 6 : 3, `${5 - gap} to a straight ${one ? 'in the middle' : /diagonal/.test(name) ? 'on a diagonal' : `in ${name}`}`]);
    if (!wilds && new Set(natural.filter(c => natural.some(x => x !== c && x.r === c.r)).map(c => c.r)).size > 1) found.push([5.5, `Two pair${where}: full house possible`]);
    if (same === 2 && !wilds && unseen.some(c => c.r === top)) found.push([4, `Two ${rankPlural(top)}${where}: watch for three`]);
  }
  found.sort((a, b) => b[0] - a[0]);
  return found.length ? { text: found[0][1], danger: found[0][0] >= 5 } : { text: `Nothing dangerous in the middle${view.shared.every(c => c.card) ? '' : ' yet'}.`, danger: false };
}

// Rounded the same way as on the screen, so 48% to 38% always counts as 10 points.
const points = p => Math.round(p * 100);
export const dropped = (before, now) => points(before.win) - points(now.win) >= 10;

// Why did your chance drop? before, now: { win, others, view } at two of your turns. Returns a few words, or '' if it didn't drop by 10 points.
export function whyDown(before, now, names) {
  if (!dropped(before, now)) return '';
  const a = before.view, b = now.view, mine = v => evaluateWith(v.recipe, v.seats[v.me].cards.map(c => c.card).filter(Boolean), Object.fromEntries(v.shared.filter(c => c.card).map(c => [c.slot, c.card])), v.isWild), was = mine(a), is = mine(b);
  if (!showsCards(b)) {
    const fresh = b.shared.filter((c, i) => c.card && !a.shared[i]?.card); if (!fresh.length) return 'the others have more to win with';
    return fresh.length > 1 ? 'the new cards hurt you' : `the ${cardName(fresh[0].card)} hurts you`;
  }
  // a wild card that stopped being wild, in No Peek
  const moved = r => r > 1 && b.follow !== a.follow && !(b.wild?.ranks || []).some(x => parseRank(x) === r);      // not for a rank that is always wild by the house rules
  if (moved(a.follow) && is.cat < was.cat) return `${rankPlural(a.follow)} are not wild any more`;
  const gains = b.seats.map((s, i) => ({ i, up: s.folded || i === b.me ? 0 : now.others[i].win - before.others[i].win })).filter(x => x.up >= .03).sort((x, y) => y.up - x.up);
  for (const { i } of gains) {
    const x = readSeat(a, i), y = readSeat(b, i), fresh = upCards(b, i).slice(upCards(a, i).length);
    if (!fresh.length) { if (moved(a.follow) || moved(b.follow)) return moved(a.follow) ? `${rankPlural(a.follow)} are not wild any more` : `${rankPlural(b.follow)} are wild now`; continue; }      // the wild card changed, not this player's cards
    if (y.says && (y.says !== x.says)) return `${names[i]} now shows ${y.says}`;
    const wild = fresh.find(b.isWild); if (wild) return `${names[i]} now shows a wild ${rankWord(wild.r)}`;
  }
  const got = b.seats[b.me].cards.filter(c => c.card).length - a.seats[a.me].cards.filter(c => c.card).length;
  if (got > 0 && is.cat <= was.cat) return got > 1 ? "your new cards didn't help" : "your new card didn't help";
  return "the others' new cards help them more";
}
