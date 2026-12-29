// The beginner lesson: what each step says, and which boxes it lights up. Played on the real table with practice chips.
// text: before the bet. after: what to learn from it, shown under the reason you won or lost. No `boxes` = just read, then Next.
const six = k => [1, 2, 3, 4, 5, 6].map(n => k + n);
export const STEPS = [
  { tab: 'main', text: 'Three dice shake under the glass. <b>You guess what they will show.</b> That is the whole game. Let’s try it with practice chips, which don’t count.' },
  { tab: 'main', boxes: ['small', 'big'], text: 'Add up the three dice. <b>4 to 10 is Small. 11 to 17 is Big.</b> Which will it be? Tap one of the two bright boxes.', after: 'Small and Big each win almost half the time. Bet 5 and you win 5.' },
  { tab: 'main', boxes: six('n'), text: 'Now pick <b>one number</b>. You win if any of the three dice shows it. Tap a die.', after: 'Bet 5: if your number shows once you win 5, twice 10, three times 15.' },
  { tab: 'totals', boxes: Array.from({ length: 14 }, (_, i) => `s${i + 4}`), text: 'Now guess the <b>exact total</b>. That is harder, so it pays more: ×60 means you win 60 for each chip. Tap a total.', after: '4 and 17 pay the most because they almost never come. 10 and 11 come most often.' },
  { tab: 'alike', boxes: six('d'), text: 'A <b>double</b> means at least two dice show the same number. Tap the pair you want.', after: 'A double pays 10 for each chip, but the one you pick comes only about 1 time in 14.' },
  { tab: 'alike', boxes: [...six('t'), 'any'], text: 'A <b>triple</b> means all three dice are alike. Pick one, or <b>Any triple</b>. It almost never comes, so it pays a lot.', after: 'Any triple comes 1 time in 36, one exact triple 1 time in 216. On a triple, Small and Big both lose.' },
  { tab: 'main', text: '<b>That’s it, you know the game.</b> Now you play with your own chips. Pick a chip at the bottom, tap a box, press Roll. Small and Big are the best bets to start with. Not sure about a bet? Ask the <b>Coach</b>.' },
];
