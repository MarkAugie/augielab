// Known hands, and what the wild cards play as.
import { readFileSync } from 'node:fs';
import { evaluate, score } from '../../dave/engine/evaluate.js';
import { compileWild, wildText as wildWords, naturalPair, bySuit, PRESETS } from '../../dave/engine/rules.js';
import { cardName, parseCard, parseRank } from '../../dave/engine/deck.js';
import { cards, check, same, throws, done } from '../helpers.js';

const plain = t => t.replaceAll('\uFE0E', ''), wildText = w => plain(wildWords(w));
const table = JSON.parse(readFileSync(new URL('../hands.json', import.meta.url)));
for (const h of table.names) same(evaluate(cards(h.cards), compileWild(h.wild)).name, h.is, h.cards);
for (const h of table.beats) {
  const w = compileWild(h.wild), a = score(cards(h.better), w), b = score(cards(h.worse), w);
  check(h.tie ? a === b : a > b, `${h.better} against ${h.worse}: ${h.why}`);
}

const plays = (text, wild) => evaluate(cards(text), compileWild(wild)).stands.map(s => `${plain(cardName(s.card))}=${s.r}${s.s === undefined ? '' : 'SHDC'[s.s]}`);
const ball = { ranks: ['3', '9'] };
same(plays('3S 9D KC KH KS 5D 2C', ball), ['3♠=13', '9♦=13'], 'wilds play as kings');
same(plays('3D AS KS QS JS 5D 2C', ball), ['3♦=10S'], 'the wild is the 10 of spades');
same(plays('3S AD QD 8D 7D 5C KC', ball), ['3♠=13D'], 'the flush wild is the missing king');
same(plays('3S 9H 8H 7H 6H 5H KC', ball), ['3♠=10H', '9♥=9H'], 'a wild 9 already in its place stays a 9');
same(plays('9H 9S 8H 7H 6H KC 2D', ball).filter(x => x !== '9♥=9H'), ['9♠=10H'], 'the 9 of hearts stays itself, the other 9 moves');
same(plays('9S 4S 8D 5S 9D 10D JC 6D', ball).filter(x => x !== '9♦=9D'), ['9♠=7D'], 'the 9 of diamonds stays itself');
same(plays('KS KD KC KH QS 5D 2C', ball), [], 'no wilds, nothing to explain');

const dave = compileWild(PRESETS.dave.wild);
same(wildText(PRESETS.dave.wild), '2s, Jacks and K♦', 'house text');
same(wildText({ ranks: ['K'], cards: ['KD'] }), 'Kings', 'a card already covered by its rank is not listed twice');
same(wildText({ cards: ['KD', 'KD'] }), 'K♦', 'the same card twice');
same(wildText(null), 'Nothing', 'nothing saved');
same(wildText({}), 'Nothing', 'no wilds');
check(dave(parseCard('KD')) && !dave(parseCard('KH')) && dave(parseCard('2C')) && dave(parseCard('JS')) && !dave(parseCard('AS')), "Dave's house wilds");

const pair = (text, w = dave) => naturalPair(cards(text), 7, w);
check(pair('7S 7C')?.suit === 0, 'natural 7s, best suit spades');
check(pair('7D 7C KS')?.suit === 2, 'natural 7s, best suit diamonds');
check(!pair('7S 2C') && !pair('7S KD') && !pair('7S 8S'), 'a 7 with a wild card is not a natural pair');
check(!pair('7S 7C', compileWild({ ranks: ['7'] })), 'wild 7s are not natural');
check(!pair('7S 7C', compileWild({ cards: ['7C'] })), 'one wild 7 spoils the pair');
same([{ seat: 1, pair: pair('7H 7C') }, { seat: 2, pair: pair('7S 7D') }].sort(bySuit).map(x => x.seat), [2, 1], 'the 7 of spades wins the tie');

for (const t of ['1', '11', '', 'X', '7.0']) throws(() => parseRank(t), `rank "${t}"`);
for (const t of ['K', 'D', '1D', 'KX', '']) throws(() => parseCard(t), `card "${t}"`);
done('Known hands, natural 7s, wild card text');
