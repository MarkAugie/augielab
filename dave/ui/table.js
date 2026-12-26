// Draws the table. Only turns the engine's state into HTML; it decides nothing.
import { SUITS, SUIT_NAMES, rankName, rankWord, rankPlural, cardWords, cardName } from '../engine/deck.js';
import { evaluate } from '../engine/evaluate.js';
import { evaluateWith } from '../engine/use.js';

const red = c => (c.s === 1 || c.s === 2 ? ' red' : '');
const an = r => (r === 14 || r === 8 ? 'an ' : 'a ') + rankWord(r);

// wild cards that play as something other than themselves
const explained = ev => ev.stands.filter(s => s.r !== s.card.r || (s.s !== undefined && s.s !== s.card.s));
// 'Your 3♠ plays as a King.' for each wild card in the hand
export function standText(hand, whose = 'Your', shared = []) {
  const ev = { stands: explained(hand) }, mid = ev.stands.filter(s => shared.includes(s.card));
  if (mid.length) return [standText({ stands: ev.stands.filter(s => !mid.includes(s)) }, whose), ...mid.map(s => `The ${cardName(s.card)} in the middle plays as ${an(s.r)}${s.s === undefined ? '' : ' of ' + SUIT_NAMES[s.s]}${whose === 'Your' ? '' : ` for ${whose.slice(0, -2)}`}.`)].filter(Boolean).join(' ');
  if (ev.stands.length > 1 && ev.stands.every(s => s.s === undefined && s.r === ev.stands[0].r)) return `${whose} ${join(ev.stands.map(s => cardName(s.card)))} play as ${rankPlural(ev.stands[0].r)}.`;
  return ev.stands.map(s => `${whose} ${cardName(s.card)} plays as ${an(s.r)}${s.s === undefined ? '' : ' of ' + SUIT_NAMES[s.s]}.`).join(' ');
}

export function bigCard({ card, up }, { wild = false, hit = false, fresh = false, tagDown = false } = {}) {
  const label = cardWords(card) + (wild ? ', wild' : '') + (tagDown && !up ? ', hidden from the others' : '');
  return `<span class="card${red(card)}${wild ? ' wild' : ''}${hit ? ' hit' : ''}${fresh ? ' fresh' : ''}" role="img" aria-label="${label}">
    <b>${rankName(card.r)}</b><i>${SUITS[card.s]}</i>${wild ? '<em>WILD</em>' : ''}${tagDown && !up ? '<small>hidden</small>' : ''}</span>`;
}
const mini = (c, o) => `<span class="mini${red(c)}${o.wild ? ' wild' : ''}${o.hit ? ' hit' : ''}${o.fresh ? ' fresh' : ''}${o.down ? ' down' : ''}" role="img" aria-label="${cardWords(c)}${o.wild ? ', wild' : ''}${o.down ? ', face down in a real game' : ''}"><b>${rankName(c.r)}</b><i>${SUITS[c.s]}</i></span>`;

// Cards the viewer may see for seat i: all of them at a showdown or in a lesson (hand.open), otherwise only the face-up ones.
export function visible(hand, i, me) {
  const shown = hand.open || i === me || (hand.over && (hand.result.hands[i] || hand.result.pairs.some(p => p.seat === i)));
  return hand.seats[i].cards.filter(c => c.up || (shown && !c.blind));
}
const used = (hand, i) => {
  if (!hand.over) return [];
  const p = hand.result.pairs.find(x => x.seat === i);
  return p ? p.pair.cards : hand.result.hands[i]?.cards || [];
};

// The line this player's hand really needs: null while their own cards are just as good without it.
export function neededLine(hand, i) {
  const h = hand.handOf(i), alone = evaluateWith(hand.recipe, hand.held(i), {}, hand.isWild);
  return h.line?.name && (hand.over || h.cat > alone.cat || h.tb[0] !== alone.tb[0] || ([2, 6].includes(h.cat) && h.tb[1] !== alone.tb[1])) ? h.line : null;
}

// The shared cards. Your best line so far is marked; at the showdown it is the winner's line, and the elevator rides to it.
const FLOORS = { 'the top row': -1, 'the bottom row': 1 };
export function boardHtml(hand, me, fresh) {
  const over = hand.over && hand.result.reason === 'showdown', win = over ? hand.result.pots[0].winners[0] : -1, h = over ? hand.result.hands[win] : null;
  const line = (h ? h.line?.name && h.line : hand.over || hand.seats[me].folded || !hand.seats[me].cards.length ? null : neededLine(hand, me))?.slots || [];
  return hand.shared.map(c => {
    const cls = `slot ${c.slot}${line.includes(c.slot) ? ' online' : ''}`, floor = c.slot === 'E' && h ? FLOORS[h.line.name] || 0 : 0;
    return `<div class="${cls}"${floor ? ` data-floor="${floor}"` : ''}>${c.up ? bigCard(c, { wild: hand.isWild(c.card), hit: !!h && h.cards.includes(c.card), fresh: fresh === c }) : `<span class="card back${fresh === c ? ' fresh' : ''}" role="img" aria-label="${c.slot === 'E' ? 'The elevator card, face down' : 'A face-down card'}">${c.slot === 'E' ? '<b class="lift">⇅</b>' : ''}</span>`}</div>`;
  }).join('');
}

const unturned = (hand, i) => (!hand.seats[i].cards[0].blind ? 'hidden' : hand.seats[i].folded || hand.over ? 'not turned' : 'to go');
// No Peek: a crown for the best hand showing
const front = (hand, i) => (!hand.over && hand.leader === i ? ' <span class="crown" role="img" aria-label="Best hand showing">👑</span>' : '');

// The coach's line about one player: what they show and their chance. tip: { text, danger, pct, best }, or null when the coach is off.
const WARN = '<span class="warn" aria-hidden="true">⚠\uFE0E</span> ';
export const tipHtml = t => `${t.danger ? WARN : ''}${t.text.replace(/^(\d \w+) showing$/, '$1<span class="opt"> showing</span>')}${t.pct ? ` · <b class="odds">${t.pct.replace('under ', '&lt;').replace('over ', '&gt;')}</b>` : ''}${t.best ? ' <span class="best" aria-hidden="true">★</span>' : ''}`;
const tipWords = t => ` ${t.danger ? 'Careful: ' : ''}${t.text}${/\d/.test(t.pct) ? `, chance to win ${t.pct}` : ''}${t.best ? ', the best chance' : ''}.`;
export const middleHtml = m => `${m.danger ? `${WARN}<span class="sr">Careful: </span>` : ''}${m.text}`;
// The same lines as a list, for the phone. A folded player keeps the line, so nothing moves.
export const tipList = (tips, who) => tips.map((t, i) => (t === '' ? `<li class="out"><span aria-hidden="true">${who[i].face}</span> <b>${who[i].name}</b> <span>Folded</span></li>` : t ? `<li><span aria-hidden="true">${who[i].face}</span> <b>${who[i].name}</b> <span>${tipHtml(t)}</span></li>` : '')).join('');

export function otherSeat(hand, i, who, { status, turn, fresh, me, tip = null }) {
  const s = hand.seats[i], see = visible(hand, i, me), hid = s.cards.length - see.length, hit = used(hand, i);
  const won = hand.over && hand.result.payout[i] > 0, name = hand.over && hand.result.hands[i]?.name;
  return `<button type="button" class="seat${turn ? ' turn' : ''}${s.folded ? ' folded' : ''}${won ? ' won' : ''}" data-seat="${i}" aria-label="${who.title}, ${s.chips} chips.${tip ? tipWords(tip) : ''} See the cards big.">
    <span class="who"><span aria-hidden="true">${who.face}</span> ${who.name}${hand.dealer === i ? ' <span class="dealer" title="Dealer">D</span>' : ''}${front(hand, i)}</span>${tip === null ? '' : `
    <span class="read">${tip ? tipHtml(tip) : '&nbsp;'}</span>`}
    <span class="chips">${s.chips} chips</span>
    <span class="minis">${see.map(c => mini(c.card, { down: !!tip && hand.open && !c.up, wild: hand.isWild(c.card), hit: hit.includes(c.card), fresh: fresh === c })).join('')}</span>
    ${hid ? `<span class="hid">${hid} ${unturned(hand, i)}</span>` : ''}
    <span class="status">${name || status || '&nbsp;'}</span></button>`;
}

export function mySeat(hand, me, { status, turn, fresh, best = false }) {
  const s = hand.seats[me], ev = hand.handOf(me), line = s.cards.length && hand.shared.length ? neededLine(hand, me) : null, hit = used(hand, me), open = hand.recipe.steps.some(x => x.face === 'up');
  const nextUp = turn && (hand.turnUp === me || (hand.flip?.turning && hand.flip.seat === me)) ? s.cards.find(c => !c.up) : null;
  const text = !hand.held(me).length ? '' : `You have: <b>${ev.name}</b>${line ? `, with ${line.name}` : ''}${explained(ev).length ? `<span class="stands">${standText(ev, 'Your', hand.shared.map(c => c.card))}</span>` : ''}`;
  return `<div class="mehead${turn ? ' turn' : ''}"><span class="who">You${hand.dealer === me ? ' <span class="dealer" title="Dealer">D</span>' : ''}${front(hand, me)}${best ? ' <span class="best" role="img" aria-label="Best chance">★</span>' : ''}</span><span class="chips">${s.chips} chips</span><span class="status">${s.folded ? 'Folded' : status || ''}</span></div>
    <div class="cards${s.folded ? ' folded' : ''}">${s.cards.map(c => (c.blind && !c.up ? `<span class="card back${c === nextUp ? ' next' : ''}" role="img" aria-label="Face-down card"></span>` : bigCard(c, { wild: hand.isWild(c.card), hit: hit.includes(c.card), fresh: fresh === c, tagDown: open && !hand.over }))).join('')}</div>
    <p class="have">${text}</p>`;
}

// The big look at one player
export function lookAt(hand, i, me) {
  const see = visible(hand, i, me), hid = hand.seats[i].cards.length - see.length;
  const end = hand.over && hand.result.hands[i], ev = end || evaluate(see.map(c => c.card), hand.isWild), line = end?.line;
  return `<div class="cards">${see.map(c => bigCard(c, { wild: hand.isWild(c.card), hit: used(hand, i).includes(c.card) })).join('')}</div>
    ${line ? `<h3>Cards from the middle${line.name ? `: ${line.name}` : ''}</h3><div class="cards">${line.slots.map(x => hand.shared.find(c => c.slot === x)).map(c => bigCard(c, { wild: hand.isWild(c.card), hit: ev.cards.includes(c.card) })).join('')}</div>` : ''}
    <p>${see.length ? `${hid ? 'Showing' : 'Has'}: <b>${ev.name}</b>` : 'Nothing showing yet.'}${hid ? ` · ${hid} ${unturned(hand, i)}` : ''}</p>`;
}

const join = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
// The result in plain words: a headline and the smaller lines under it.
export function resultText(hand, names, me) {
  const r = hand.result, main = r.pots[0], lines = [], who = l => join(l.map(i => (i === me ? 'You' : names[i])));
  const verb = (l, one, many) => (l.length > 1 || l[0] === me ? many : one);
  // side pots won by the same people are added together
  const pots = []; for (const p of r.pots) { const q = pots.find(x => x.winners.join() === p.winners.join()); if (q) q.amount += p.amount; else pots.push({ ...p }); }
  const say = (p, side) => {
    const w = p.winners, pot = side ? `the side pot of ${p.amount}` : `${p.amount} chips`;
    if (w.length > 1) return `${who(w)} split ${pot}`;
    return `${who(w)} ${verb(w, 'wins', 'win')} ${pot}`;
  };
  const first = pots[0], w = main.winners;
  let head;
  if (r.reason === 'natural') head = `${who(w)} ${verb(w, 'has', 'have')} a natural pair of ${rankPlural(hand.naturalRank)} and ${verb(w, 'takes', 'take')} the pot: ${first.amount} chips`;
  else if (r.reason === 'folds') head = `Everyone else folded. ${say(first)}`;
  else head = `${say(first)}: ${w.length > 1 ? r.hands[w[0]].name.replace(/ in \w+$/, '') : r.hands[w[0]].name}`;
  if (r.reason === 'showdown' && r.hands[w[0]].line?.name) lines.push(`${w.length > 1 ? `${w[0] === me ? 'You' : names[w[0]]} used` : 'With'} ${r.hands[w[0]].line.name}.`);
  if (r.reason === 'natural' && r.pairs.length > 1) lines.push(`${who(r.pairs.map(p => p.seat))} both had ${rankPlural(hand.naturalRank)}. The highest suit wins: ${SUITS[r.pairs[0].pair.suit]}.`);
  for (const i of w) if (r.hands[i] && explained(r.hands[i]).length) lines.push(standText(r.hands[i], i === me ? 'Your' : `${names[i]}'s`, hand.shared.map(c => c.card)));
  const level = hand.leader >= 0 && r.reason === 'showdown' ? main.able.filter(i => i !== w[0] && r.hands[i].score === r.hands[w[0]].score) : [];
  if (level.length) lines.push(`${who(level)} matched it, but a tie doesn't beat the player in front.`);
  for (const p of pots.slice(1)) lines.push(say(p, true) + (r.reason === 'showdown' ? `: ${r.hands[p.winners[0]].name}` : '') + '.');
  if (r.reason === 'showdown' && !w.includes(me) && r.hands[me]) lines.push(`Your hand: ${r.hands[me].name}${r.hands[me].line?.name ? `, with ${r.hands[me].line.name}` : ''}.`);
  r.refund.forEach((n, i) => { if (n) lines.push(`${n} chips nobody matched went back to ${i === me ? 'you' : names[i]}.`); });
  return { head: head + '.', lines };
}
