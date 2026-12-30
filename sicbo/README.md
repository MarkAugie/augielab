# Sic Bo

An old Chinese game with three dice, for play chips only. You guess what the dice will show, press Roll, and they tumble under a glass dome.

## Play it

**[augielab.dev/sicbo](https://augielab.dev/sicbo/)**, on your phone or computer.

<img src="table.jpg" width="309" alt="The table on a phone: three dice under a glass dome, the boxes Small and Big, the six numbers, and chips to bet with">

Never heard of it? Press **Teach me**. You learn the game on the real table, one step at a time, with practice chips that don't count.

## What's in it

- **50 bets:** Small and Big, one number, the exact total, two dice, doubles and triples.
- **Three pay tables:** Atlantic City, Macau, and a Fair one where nobody has an edge.
- **A plain reason after every roll:** "6 + 2 + 2 = 10. That is Small, so Small pays."
- **The coach:** how often a bet wins, what it pays, what a fair table would pay, and what the house keeps.
- **Play 10,000 rounds:** what happens to 1,000 chips when you make one bet again and again.
- **Your last 100 rolls and your scores.** They are saved in your browser and nowhere else.
- **Sounds,** off until you turn them on under Setup. There is a calm version without the shaking too.

No money, nothing to buy, no sign-up.

## How it works

- **The roll comes first.** The three numbers are picked and the bets are paid before anything moves. They come from the lab's quantum random number generator, or from your browser if that is offline. The page tells you which.
- **Then the show.** The browser works out how three dice would tumble and bounce, and turns each one in the air so it stops on its number.
- **Chips add up exactly.** They are counted in parts, 350 to a chip, so the Fair table's odd payouts never lose a crumb to rounding.
- **The coach counts.** There are only 216 ways three dice can land, so it goes through all of them.

| Folder | What is in it |
|---|---|
| [`engine/`](engine) | bets, pay tables, odds, the roll, your chips and scores. No screen needed |
| [`scene/`](scene) | the dice: physics, 3D, and flat dice for browsers without 3D |
| [`ui/`](ui) | the betting table, the lesson, the coach and the sounds |
| [`vendor/`](vendor) | cannon-es, the physics library. three.js is shared with the rest of the site |

## Run the tests

You need [Node.js](https://nodejs.org), and nothing else. From the main folder of the repo:

```
node sicbo/tests/run.js
```

They try every bet against all 216 rolls on every table, and play thousands of random rounds to see that no chip goes missing.
