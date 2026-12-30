// The beginner lesson: what each step says, and which boxes it lights up. Played on the real table with practice chips.
// text and after can be a function of the pay table; read them with words().
// text: before the bet. after: what to learn from it, shown under the reason you won or lost. No `boxes` = just read, then Next.
import { bet } from '../engine/bets.js';
import { chipText, paysText, winParts } from '../engine/tables.js';

const pays = (table, id) => paysText(table, bet(id)), win5 = (table, id, h) => chipText(5 * winParts(table, bet(id), h));   // the numbers follow the pay table you picked
// Everybody asks. Used here and in the rules.
// place = where the triples are for the reader right now: a wide screen has no tabs, and both hide them until the lesson ends or "Show all bets".
const PLACE = { tabs: ' on the <b>Alike</b> tab, and', tabsSoon: ' on the <b>Alike</b> tab (step 6), and', tabsButton: ' on the <b>Alike</b> tab. Press <b>Show all bets</b> to see it;', full: ' at the bottom of the full table, and', soon: '. You will meet them two steps from now, and', button: '. Press <b>Show all bets</b> to see them;', lesson: ', and' };
export const where3and18 = (table, place = 'tabs') => `<b>Where are 3 and 18?</b> 3 can only be <span class="nb">1-1-1</span> and 18 can only be <span class="nb">6-6-6</span>. Those are the triples${PLACE[place] ?? ', and'} they pay ${pays(table, 't1')}.`;
const six = k => [1, 2, 3, 4, 5, 6].map(n => k + n);
export const STEPS = [
  { tab: 'main', text: 'Three dice shake under the glass. <b>You guess what they will show.</b> That is the whole game. Let’s try it with practice chips, which don’t count.' },
  { tab: 'main', boxes: ['small', 'big'], text: 'Add up the three dice. <b>4 to 10 is Small. 11 to 17 is Big.</b> Which will it be? Tap one of the two bright boxes.', after: t => `Small and Big each win almost half the time. Bet 5 and you win ${win5(t, 'small')}.` },
  { tab: 'main', boxes: six('n'), text: 'Now pick <b>one number</b>. You win if any of the three dice shows it. Tap a die.', after: t => `Bet 5: if your number shows once you win ${win5(t, 'n1', 1)}, twice ${win5(t, 'n1', 2)}, three times ${win5(t, 'n1', 3)}.` },
  { tab: 'totals', boxes: Array.from({ length: 14 }, (_, i) => `s${i + 4}`), text: (t, wide) => `Now guess the <b>exact total</b>. It is harder, so it pays more: ×${pays(t, 's4')} wins ${pays(t, 's4')} for each chip. Tap one.</p><p>${where3and18(t, wide ? 'soon' : 'tabsSoon')}`, after: '4 and 17 pay the most because they almost never come. 10 and 11 come most often.' },
  { tab: 'alike', boxes: six('d'), text: 'A <b>double</b> means at least two dice show the same number. Tap the pair you want.', after: t => `A double pays ${pays(t, 'd1')} for each chip, but the one you pick comes only about 1 time in 14.` },
  { tab: 'alike', boxes: [...six('t'), 'any'], text: 'A <b>triple</b> means all three dice are alike. Pick one, or <b>Any triple</b>. It almost never comes, so it pays a lot.', after: 'Any triple comes 1 time in 36, one exact triple 1 time in 216. On a triple, Small and Big both lose.' },
  { tab: 'main', text: '<b>That’s it, you know the game.</b> Now you play with your own chips. Pick a chip at the bottom, tap a box, press Roll. Small and Big are the easiest bets to start with. Not sure about a bet? Ask the <b>Coach</b>.' },
];
export const words = (part, table, wide) => (typeof part === 'function' ? part(table, wide) : part);
