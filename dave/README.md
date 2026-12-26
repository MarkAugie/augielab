# Dave Card's Ultimate Poker

## Thank you, Dave Card

This app exists because of Dave Card. Dave taught me how to play poker, and he is the one who gave me the idea and reason to make it.

It started with Seven Card No Peek. I had never heard of the game until Dave taught it to my wife and me. The house rules here are Dave's, and so are most of the games: how they are dealt, what is wild, and how you bet. He has given me a ton of input along the way, and he is the main contributor to this project.

Thank you, Dave. Deal me in.

Mark "Augie" Aughenbaugh

## Play it

**[augielab.dev/dave](https://augielab.dev/dave/)**: you against made-up computer players, on your phone or computer.

<img src="table.png" width="309" alt="The table on a phone, in 2s, Jacks and the Axe: three computer players, your cards with two wild 2s, the coach's advice, and chips to bet with">

## The games

- **2s, Jacks and the Axe:** seven-card stud. 2s, Jacks and the King of diamonds are wild, and a natural pair of 7s takes the pot.
- **Baseball:** seven-card stud. 3s and 9s are wild, and a face-up 4 gets you an extra card.
- **Seven Card No Peek:** 7 cards face down, and nobody looks. Turn them over until you beat the best hand showing. The card after a queen is wild.
- **Criss Cross:** use 2 cards from your hand and one line of the cross in the middle. The middle card is wild.
- **Texas Hold'em:** 2 cards in your hand and 5 in the middle for everybody.
- **Elevator:** 4 cards in your hand and 7 in the middle, with an elevator card that stops at one of three floors. This is the common version; Dave's own is coming.
- **Showdown 7:** the last game of the night. Everyone puts in 100 chips and turns over 7 cards.

More of Dave's games are coming.

## How it works

- **Games are recipe files.** Each game is a small file in [`games/`](games) that says how to deal, when to bet and what is wild. The betting rules they all share are in [`house.json`](games/house.json).
- **One engine plays them all.** The code in [`engine/`](engine) deals, takes bets and finds the winner for every game.
- **The coach plays out the hand.** It uses only what you can see. It deals the rest of the cards up to 3,000 times, counts how often you win, and tells you what it would do. From the same count it shows each other player's chance, warns you about dangerous face-up cards, and says why when your own chance drops.

## Run the tests

You need [Node.js](https://nodejs.org), and nothing else. From the main folder of the repo:

```
node tests/run.js
```

The tests check that:

- the shuffle is fair
- hands are ranked right, wild cards included, by comparing with a second, slower checker
- thousands of random hands finish with every chip accounted for and no card dealt twice
- the rules, the coach's odds, the computer players and the scores work as they should

## Credits

1. **Dave Card**, main contributor (games, house rules and poker teacher)
2. **Mark "Augie" Aughenbaugh** (idea, direction and testing)
3. **Claude Opus** (code)
4. **Claude Fable** (reviews)

## Play chips only

There is no real money in this app, and no way to add any.

## License

[MIT](../LICENSE). Anyone may use, copy and change it for free, as long as they keep the license notice.
