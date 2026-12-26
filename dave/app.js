// The page: menus, buttons, pace and saving. The rules of the game live in engine/, not here.
import { quantumShuffle, parseRank, rankName, rankPlural, SUITS, cardName, parseCard } from './engine/deck.js';
import { PRESETS, wildText, wildNews, queensToo } from './engine/rules.js';
import { Hand } from './engine/game.js';
import { PLAYERS, decide, line, pickGame, betAmount } from './ai/players.js';
import { advice, review, price, pct } from './coach/coach.js';
import { showsCards, readSeat, readMiddle, whyDown } from './coach/read.js';
import { countOdds, strip, more, reviewList, idle, resting, seatMore, middleMore } from './ui/coach-panel.js';
import { scoresHtml, readChart } from './ui/scores.js';
import { otherSeat, mySeat, boardHtml, lookAt, resultText, tipList, middleHtml } from './ui/table.js';

document.fonts?.load('600 17px "IBM Plex Sans Condensed"').catch(() => {});      // here before the coach's first line, so nothing moves
const $ = id => document.getElementById(id);
const ME = 0;
const SPEEDS = { slow: ['Relaxed', 1.7], normal: ['Normal', 1], fast: ['Fast', .35] };
const ONE_CARDS = [['KD', 'K♦\uFE0E, the man with the axe'], ['JS', 'J♠\uFE0E, one-eyed Jack'], ['JH', 'J♥\uFE0E, one-eyed Jack']];

const load = id => fetch(`games/${id}.json`).then(r => { if (!r.ok) throw new Error('no recipe'); return r.json(); });
// HOUSE: the rules for every game (ante, limit, chips). GAMES: the recipes.
// {hand} in a text = the number of cards in the recipe's first deal, so that number stands in one place only.
const filled = g => JSON.parse(JSON.stringify(g).replaceAll('{hand}', g.steps.find(s => s.type === 'deal').count));
const [HOUSE, GAMES] = await load('house').then(async h => [h, (await Promise.all(h.games.map(load))).map(filled)]).catch(e => {
  $('msg').textContent = "The game didn't load. Check your connection and try again.";
  document.querySelector('.menu').hidden = true;
  buttons([['Try again', () => location.reload(), 'gold']]);
  throw e;
});

const START = HOUSE.start, anteOf = g => g.ante ?? HOUSE.ante;

// ---------- saved in this browser ----------
const KEY = 'dave-cards';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
// Saved wild cards, tidied; null if they make no sense. Only No Peek has a rule that moves the wild card, and only Criss Cross a wild middle card (as the recipe says).
const tidyWild = (w, g) => { try { return { ...(g.wild.middle && w.middle ? { middle: g.wild.middle } : {}), ...(g.wild.rule && w.rule === g.wild.rule ? { rule: w.rule } : {}), ranks: [...new Set(w.ranks.map(r => rankName(parseRank(r))))], cards: [...new Set(w.cards.map(c => { parseCard(c); return String(c).toUpperCase(); }))] }; } catch (e) { return null; } };
const okChips = n => Number.isInteger(n) && n >= 0 && n < 1e9;
const set = {
  game: GAMES.some(g => g.id === saved.game) ? saved.game : GAMES[0].id,
  wilds: Object.fromEntries(GAMES.map(g => [g.id, tidyWild(saved.wild?.[g.id], g) || structuredClone(g.wild)])),
  naturals: Object.fromEntries(GAMES.map(g => { const was = saved.sevens?.[g.id]; return [g.id, typeof was === 'boolean' ? was : g.special.on !== false]; })),      // the older saved.natural is left out on purpose
  payFor4: saved.payFor4 === true,       // Baseball option: the extra card for a 4 costs chips
  amount: HOUSE.amounts.includes(saved.amount) ? saved.amount : HOUSE.amounts[1],      // your last bet
  coach: saved.coach === true,
  choice: saved.choice === true,         // dealer's choice: whoever deals picks the game
  history: (Array.isArray(saved.history) ? saved.history : []).filter(h => h && GAMES.some(g => g.id === h.game) && Number.isInteger(h.change) && typeof h.winner === 'string' && h.winner.split(' and ').every(w => ['You', ...PLAYERS.map(p => p.name)].includes(w))).slice(-50),
  speed: Object.hasOwn(SPEEDS, saved.speed) ? saved.speed : 'normal',
  people: PLAYERS.filter(p => (Array.isArray(saved.people) ? saved.people : ['sam', 'betty', 'chuck']).includes(p.id)).map(p => p.id),
  chips: Object.fromEntries(['you', ...PLAYERS.map(p => p.id)].map(id => [id, okChips(saved.chips?.[id]) ? saved.chips[id] : START])),
  dealer: typeof saved.dealer === 'string' ? saved.dealer : 'you',
};
if (!set.people.length) set.people = ['sam', 'betty', 'chuck'];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...set, wilds: undefined, naturals: undefined, wild: set.wilds, sevens: set.naturals })); } catch (e) {} };
const coachOn = () => set.coach || !!teaching;
const picked = () => GAMES.find(g => g.id === set.game);              // the game you chose, for the next hand
// the rules in force: those of the hand being played (or of a lesson just finished), otherwise the ones you picked
const handRules = () => hand && (playing || teaching || (hand.over && hand.recipe.id !== set.game));
const rulesNow = (id = handRules() ? hand.recipe.id : set.game) => (handRules() && hand.recipe.id === id ? { recipe: hand.recipe, wild: hand.wild, seven: hand.naturalRank > 0 } : { recipe: GAMES.find(g => g.id === id), wild: set.wilds[id], seven: set.naturals[id] });

// ---------- the hand on the table ----------
let hand = null, who = [], playing = false, status = [], turn = -1, fresh = null, answer = null, nextDeck = null;
let asked = null, notes = [], turnNow = null;          // the coach: the question on the table, and what you did so far this hand
const names = () => who.map(p => p.name);
const wait = ms => new Promise(r => setTimeout(r, ms * SPEEDS[set.speed][1] * (hand?.seats[ME].folded ? .4 : 1))).then(() => { if (teaching && stopping) throw STOP; });

function draw() {
  paintWild();
  if (!hand) return drawEmpty();
  const tips = tipsNow();
  const focus = document.activeElement?.closest?.('[data-seat]')?.dataset.seat;
  $('others').innerHTML = who.map((p, i) => (i === ME ? '' : otherSeat(hand, i, p, { status: status[i], turn: turn === i, fresh, me: ME, tip: tips && tips.seats[i] }))).join('');
  $('board').innerHTML = boardHtml(hand, ME, fresh); $('board').hidden = !hand.shared.length;
  if (focus) $('others').querySelector(`[data-seat="${focus}"]`)?.focus();
  $('mine').innerHTML = mySeat(hand, ME, { status: status[ME], turn: turn === ME, fresh, best: !!tips?.mine });
  $('tips').innerHTML = tips ? tipList(tips.seats, who) : ''; drawMiddle();
  $('pot').innerHTML = hand.over ? '' : `Pot <b>${hand.pot}</b>`;
}
function drawEmpty() {
  $('tips').innerHTML = $('midnote').innerHTML = '';
  $('board').hidden = true;
  $('others').innerHTML = set.people.map(id => PLAYERS.find(p => p.id === id)).map(p => `<div class="seat"><span class="who"><span aria-hidden="true">${p.face}</span> ${p.name}</span><span class="chips">${set.chips[p.id]} chips</span></div>`).join('');
  $('mine').innerHTML = `<div class="mehead"><span class="who">You</span><span class="chips">${set.chips.you} chips</span></div>`;
  $('pot').textContent = '';
}
function paintWild() {
  const { recipe, wild, seven } = rulesNow();
  $('gameName').textContent = set.choice && !handRules() ? "Dealer's choice" : recipe.name; $('table').dataset.layout = recipe.layout; $('table').toggleAttribute('data-shared', recipe.steps.some(s => s.type === 'shared'));
  tipLayout(recipe);
  $('gameNote').textContent = (!set.choice || handRules()) && recipe.note || '';
  if (set.choice && !handRules() && !hand) { $('wildbar').innerHTML = '<b>Wild: depends on the game the dealer picks</b>'; return; }
  let follow = hand && (playing || (hand.recipe === recipe && sameWild(hand.wild, wild))) ? hand.follow : 0;     // stays up until you change something
  const middle = hand && (playing || (hand.recipe === recipe && sameWild(hand.wild, wild))) ? hand.middle : null;
  if (follow === 1 && !playing) follow = 0;                // the last card was a queen: no card like that is wild
  $('wildbar').innerHTML = `<b>${follow === 1 ? `Queen! The next card is wild${queensToo(wild)}` : (hand?.over && hand.follow === 1 ? wildText(wild).replace(' yet', '') : wildText(wild, follow, middle)).replace(/^(?!Nothing$)/, 'Wild: ').replace(/^Nothing$/, 'No wild cards')}</b>${wild.middle && middle ? '<span>The middle card is wild</span>' : ''}${wild.rule ? '<span>The card after a queen is wild</span>' : ''}${seven && !(wild.ranks || []).includes('7') ? '<span>A natural pair of 7s takes the pot</span>' : ''}`;
}
function say(text) { $('msg').textContent = text; const li = document.createElement('li'); li.textContent = text; $('log').append(li); }

function buttons(list) {
  if (!list.length && teaching) list = [['Stop', () => { stopping = true; }, 'dark']];      // a lesson can stop at any time
  $('actions').innerHTML = '';
  for (const [text, fn, cls = ''] of list) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.textContent = text; b.onclick = fn; $('actions').append(b); }
}
const nextDealer = () => (['you', ...set.people].includes(set.dealer) ? set.dealer : 'you');
const SHORT = { axe: 'The Axe', holdem: "Hold'em", 'showdown-7': 'Showdown', 'no-peek': 'No Peek' };
function dealButton() {
  const need = set.choice ? HOUSE.ante : anteOf(picked());
  if (set.chips.you < need && set.chips.you > 0) $('msg').textContent = `${picked().name} costs ${need} chips and you have ${set.chips.you}. Buy more, or pick another game.`;
  if (set.chips.you < need) return buttons([[`Rebuy ${START} chips`, () => { set.chips.you += START; save(); hand = null; $('banner').hidden = true; say(`You bought ${START} more play chips.`); draw(); dealButton(); }, 'gold']]);
  if (set.choice && nextDealer() === 'you') { if (!hand) $('msg').textContent = `${/bought/.test($('msg').textContent) ? $('msg').textContent + ' ' : ''}You deal, so you pick the game.`; return buttons(GAMES.filter(g => set.chips.you >= anteOf(g)).map(g => [SHORT[g.id] || g.name, () => { set.game = g.id; play(); }, 'gold pick'])); }
  buttons([[!hand ? 'Deal' : !set.choice && hand.recipe.id !== set.game ? `Deal ${SHORT[set.game] || picked().name}` : 'Deal the next hand', () => play(), 'gold']]);
}
function ask({ legal, toCall, max }) {
  const all = n => (n === hand.seats[ME].chips ? ' (all in)' : '');
  return new Promise((done, stop) => {
    const go = a => () => { if (answer !== done) return; answer = null; buttons([]); done([a, ['bet', 'raise'].includes(a) ? amount : undefined]); };
    const can = HOUSE.amounts.filter(n => n <= max), safe = can.filter(n => toCall + n < hand.seats[ME].chips); let amount = safe.includes(set.amount) ? set.amount : safe.at(-1) ?? can.at(-1) ?? max;
    if (max && max < HOUSE.limit && !can.includes(max)) can.push(max);      // all your chips: there to pick, never picked for you
    answer = done;
    const b = [];
    if (legal.flip) b.push(['Turn over a card', go('flip'), 'gold']);
    if (legal.fold) b.push(['Fold', go('fold'), 'dark']);
    if (legal.check) b.push(['Check', go('check'), 'dark']);
    if (legal.call) b.push([`Call ${toCall}${all(toCall)}`, go('call')]);
    if (legal.buy) b.push(['No, thanks', go('pass'), 'dark'], [`Pay ${toCall} for the card`, go('buy'), 'gold']);
    const up = () => (legal.bet ? `Bet ${amount}${all(amount)}` : `Raise ${amount}, pay ${toCall + amount}${all(toCall + amount)}`);
    if (legal.bet || legal.raise) b.push([up(), go(legal.bet ? 'bet' : 'raise'), 'gold up']);
    if (teaching) b.unshift(['Stop', () => { if (answer !== done) return; answer = null; stop(STOP); }, 'dark']);
    buttons(b);
    if (legal.bet || legal.raise) {                             // pick how many chips: white 1, red 5, blue 25
      const row = document.createElement('div'), list = can.length ? can : [max]; row.className = 'amounts'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', legal.bet ? 'How much to bet' : 'How much to raise');
      pickButtons(row, list.map(n => [String(n), n === amount, n]), n => { amount = n; if (HOUSE.amounts.includes(n)) { set.amount = n; save(); } [...row.children].forEach((x, i) => x.setAttribute('aria-pressed', list[i] === n)); $('actions').querySelector('.up').textContent = up(); });
      [...row.children].forEach((x, i) => { x.className = 'chip ' + (HOUSE.chips.filter(c => c.value <= list[i]).at(-1)?.color || 'white'); });
      $('actions').prepend(row);
    }
    showMyHand();
  });
}

// On a phone, scroll just enough that the button bar doesn't cover your cards and the coach.
function showMyHand() {
  const low = !$('lesson').hidden ? $('lesson') : coachOn() ? $('coach') : $('mine'), covered = low.getBoundingClientRect().bottom - $('actions').getBoundingClientRect().top;
  if (covered > 0) scrollBy({ top: covered + 4, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ---------- the coach ----------
// One count serves the whole table: your chance and everybody else's. It is made again when a card or a fold changes the picture, never for a bet.
let counted = null, waiting = '', last = null;      // waiting: the coach's text between your turns. last: your chances at your last turn, for "Down from 48% to 15%"
const picture = v => JSON.stringify([v.stepIndex, v.shared, v.flip, v.follow, v.seats.map(s => [s.folded, s.cards])]);
// keep: go on showing the old numbers until the new ones are there (a card turned over or a fold, not a new round of cards)
function countFor(view, keep = false) {
  const key = picture(view); if (counted?.key === key) return counted.ready;
  const c = { key, n: null, old: keep ? counted && (counted.n || counted.old) : null }; counted = c;
  c.ready = countOdds(view, { toCall: 0 }).then(n => { c.n = n; if (counted === c && hand && !hand.over && picture(hand.viewFor(ME)) === key) { paintTips(); rest(); } return n; });
  return c.ready;
}
// New numbers: change only the coach's lines, so a card that just landed doesn't drop again.
function paintTips() {
  const tips = tipsNow(); if (!tips) return;
  const make = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
  for (const el of $('others').querySelectorAll('[data-seat]')) { const i = Number(el.dataset.seat), now = make(otherSeat(hand, i, who[i], { me: ME, tip: tips.seats[i] })).firstChild; el.querySelector('.read').innerHTML = now.querySelector('.read').innerHTML; el.setAttribute('aria-label', now.getAttribute('aria-label')); }
  $('mine').querySelector('.mehead').replaceWith(make(mySeat(hand, ME, { status: status[ME], turn: turn === ME, best: tips.mine })).querySelector('.mehead'));
  $('tips').innerHTML = tipList(tips.seats, who);
}
const countOthers = keep => { if (coachOn() && !hand.seats[ME].folded && hand.live().length > 1) countFor(hand.viewFor(ME), keep); };
const numbersNow = view => (counted && !hand.seats[ME].folded && counted.key === picture(view) ? counted.n || counted.old : null);
// The line for each player: { seats: [tip or ''], mine: is the best chance yours }. null = the coach has nothing to say about the players here.
function tipsNow() {
  if (!coachOn() || hand.over || !showsCards(hand)) return null;
  const view = hand.viewFor(ME), n = numbersNow(view), all = n && n.others.map((o, i) => (i === ME ? n.win : o ? o.win : 0)).map(p => Math.round(p * 100)), top = all ? Math.max(...all) : 0, best = all && all.filter(p => p === top).length === 1 ? all.indexOf(top) : -1;
  return { mine: best === ME, seats: hand.seats.map((s, i) => { const r = i === ME ? null : readSeat(view, i); return i === ME ? null : r ? { ...r, pct: n?.others[i] ? pct(n.others[i].win) : hand.seats[ME].folded ? '' : '…', best: best === i } : ''; }) };
}
let down = '';                                         // the 'Down from 48% to 15%' line of this turn
function drawMiddle() { $('table').toggleAttribute('data-mine', turn === ME && !hand.over); $('midnote').innerHTML = coachOn() && !showsCards(hand) ? `<span class="mid">${middleHtml(readMiddle(hand.viewFor(ME)))}</span>${down && turn === ME ? `<span class="down">${down}</span>` : ''}` : ''; }
// Two phone layouts to choose from: the lines in a list between your cards and the coach, or (?tips=rows) a row for each player at the top.
const TIPS = new URLSearchParams(location.search).get('tips') === 'rows' ? 'rows' : 'list';
function tipLayout(recipe) { const on = coachOn() && !(set.choice && !handRules()), cards = showsCards({ recipe }); $('table').dataset.tips = on && cards ? TIPS : ''; $('midnote').hidden = !(on && !cards && hand); }
// Between your turns the coach shows only your own chance. Not read out loud each time it changes.
function rest(text) { if (text !== undefined) waiting = text; if (coachOn()) $('coach').setAttribute('aria-live', waiting ? 'off' : 'polite'); if (waiting && coachOn()) $('coach').innerHTML = resting(hand && numbersNow(hand.viewFor(ME)), waiting); }

// On your turn: count the odds and show them. The numbers are also kept for the look back after the hand.
function coachTurn(e) {
  asked = null; down = ''; rest(''); if (!coachOn()) { last = null; return; }
  if (e.legal.buy) { $('coach').innerHTML = idle(`An extra card is one more chance to improve your hand. It costs ${e.toCall}, and the pot is ${hand.pot}: as a rule, pay when the pot is more than ${e.toCall * 2}.`); return; }
  const view = hand.viewFor(ME), q = asked = { legal: e.legal, raises: hand.raises, round: 'Round ' + hand.round, n: null };
  const before = last?.turn === e ? last.before : last;
  if (!numbersNow(view)) $('coach').innerHTML = idle('Counting your chances…');
  q.ready = countFor(view).then(got => {
    const n = got && { ...got, ...price(view, e) }, why = n && before ? whyDown(before, { ...n, view }, names()) : '', drop = why && `Down from ${pct(before.win)} to ${pct(n.win)}: ${why}.`;
    if (n && turnNow === e) last = { turn: e, before, win: n.win, others: n.others, view };
    q.n = n; if (asked === q && coachOn()) { down = drop; drawMiddle(); }
    if (asked !== q || !coachOn()) return;
    if (!n) { $('coach').innerHTML = idle("The coach couldn't count this one."); return; }
    const a = q.legal.flip ? null : advice(n, q.legal, q.raises); $('coach').innerHTML = strip(n, a, drop); showMyHand();
    $('coachMore').onclick = () => { $('coachTitle').textContent = 'The coach'; $('coachBody').innerHTML = more(n, a, drop) + (showsCards(view) ? '' : `<h3>The middle cards</h3><p>${middleHtml(readMiddle(view))}</p>`); $('coachBox').showModal(); $('coachBox').scrollTop = 0; };
  });
}
function coachDone(action) {
  if (asked && !['flip', 'buy', 'pass'].includes(action)) notes.push({ ...asked, q: asked, action }); asked = null;
  if (action !== 'fold') rest('Waiting for your next turn.'); else if (coachOn()) $('coach').innerHTML = idle('You folded. After the hand we look back at your choices.');
}
async function coachReview() {
  const mine = notes, h = hand; await Promise.all(mine.map(x => x.q.ready));
  if (hand !== h || notes !== mine || !hand?.over || !coachOn()) return;                  // the next hand has started
  const list = review(mine.filter(x => x.q.n).map(x => ({ ...x, n: x.q.n })));
  if (!list.length) { $('coach').innerHTML = idle(hand.recipe.steps.some(s => s.type === 'turn-up') ? 'No choices to look back at: this game is all luck.' : 'No choices to look back at in this hand.'); return; }
  const good = list.filter(x => x.good).length;
  $('coach').innerHTML = `<p><b>Looking back:</b> ${good} of your ${list.length === 1 ? '1 choice was' : `${list.length} choices were`} good, by the odds you had at the time.</p><button type="button" class="plain" id="coachMore">See each choice</button>`;
  $('coachMore').onclick = () => { $('coachTitle').textContent = 'Looking back'; $('coachBody').innerHTML = `<p>This is about the odds you had when you chose, not about who won. A good choice can still lose.</p>${reviewList(list)}`; $('coachBox').showModal(); $('coachBox').scrollTop = 0; };
}
function paintCoach() { $('coachSwitch').setAttribute('aria-pressed', set.coach); $('coachSwitch').textContent = set.coach ? 'Coach: on' : 'Coach: off'; $('coach').hidden = !coachOn(); if (hand) tipLayout(hand.recipe); }
$('coachSwitch').onclick = () => {
  set.coach = !set.coach; save(); paintCoach();
  draw();
  if (set.coach) { if (answer && turnNow) coachTurn(turnNow); else if (hand?.over && notes.length) coachReview(); else if (playing) rest('Waiting for your next turn.'); else $('coach').innerHTML = idle( 'Deal a hand. On your turn the coach shows your chances and the best move.'); } else if (!teaching) asked = null;
};

const DID = { fold: ['folds', 'Folded'], check: ['checks', 'Checked'], call: ['calls', 'Called'], bet: ['bets', 'Bet'], raise: ['raises', 'Raised'], buy: ['pays for an extra card,', 'Paid'], pass: ['does not pay for the extra card', 'No extra card'], short: ["can't pay for the extra card", 'No extra card'] };

// Whatever goes wrong, the table must never freeze without a button.
async function play(lesson = null) {
  if (playing) return; playing = true;
  const mine = set.chips.you;
  try { await playHand(lesson); } catch (e) {
    if (e === STOP) { playing = false; hand = null; turn = -1; asked = turnNow = null; answer = null; endLesson(); if (set.coach) $('coach').innerHTML = idle('Ready for the next hand.'); later(); $('msg').textContent = 'Lesson stopped. Press Deal to play for real.'; draw(); return dealButton(); }
    console.error(e); endLesson();
    set.chips.you = mine; save();                    // a broken hand costs nothing
    playing = false; hand = null; nextDeck = null; turn = -1; asked = turnNow = null; paintCoach(); if (set.coach) $('coach').innerHTML = idle('Ready for the next hand.'); later(); draw();
    say('Something went wrong with that hand. You have your chips back. Please deal again.'); dealButton();
  }
}
// A lesson is a hand like any other, with a text before each new step. Its chips are not kept.
const STOP = new Error('lesson stopped'); let teaching = null, stopping = false;
const endLesson = () => { teaching = null; $('lesson').hidden = true; paintCoach(); };
function teach(text, button = 'Go on') {
  if (stopping) throw STOP;
  $('lesson').textContent = text; $('lesson').hidden = false; $('coach').hidden = true;      // the coach makes room while you read
  return new Promise((go, stop) => { buttons([['Stop', () => stop(STOP), 'dark'], [button, () => { buttons([]); $('lesson').hidden = true; paintCoach(); go(); }, 'gold']]); showMyHand(); });
}
async function playHand(lesson) {
  teaching = lesson; stopping = false; if (lesson) { paintCoach(); $('coach').innerHTML = idle('The coach speaks on your turn.'); }
  buttons([]); $('banner').hidden = true; $('log').innerHTML = ''; later(); notes = []; asked = null; counted = last = null; rest('');
  if (set.coach && !lesson) rest('Waiting for your turn.');
  if (!lesson && set.choice && nextDealer() !== 'you') set.game = pickGame(PLAYERS.find(p => p.id === nextDealer()), GAMES.filter(g => !g.last).map(g => g.id));      // the last game of the night is for you to call
  const recipe = lesson || picked();
  who = [{ id: 'you', name: 'You' }, ...(lesson ? ['sam', 'chuck'] : set.people).map(id => PLAYERS.find(p => p.id === id))];
  const broke = lesson ? [] : who.slice(1).filter(p => set.chips[p.id] < anteOf(recipe)); for (const p of broke) set.chips[p.id] += START;
  $('msg').textContent = 'Shuffling…';
  const { deck, source } = await (nextDeck || quantumShuffle()); nextDeck = null;
  $('source').classList.toggle('quantum', source === 'quantum');
  $('sourceText').textContent = source === 'quantum' ? "This deck was shuffled by the lab's quantum random number generator." : "The quantum generator is offline, so your browser's own generator shuffled this deck.";
  const dealer = lesson ? 0 : Math.max(0, who.findIndex(p => p.id === set.dealer));
  hand = new Hand({ recipe, players: who.map(p => ({ chips: lesson ? START : set.chips[p.id] })), dealer, deck, ante: anteOf(recipe), bet: HOUSE.ante, limit: HOUSE.limit, raises: HOUSE.raises, extraPrice: set.payFor4 && !lesson ? recipe.triggers?.[0]?.otherPrice : undefined, wild: structuredClone(lesson ? recipe.wild : set.wilds[recipe.id]), natural: !lesson && set.naturals[recipe.id] });
  hand.open = !!lesson; const before = set.chips.you;
  status = who.map(() => ''); fresh = null; turn = -1;
  say(broke.map(p => `${p.name} bought ${START} more chips. `).join('') + `${dealer === ME ? 'You deal' : who[dealer].name + ' deals'}${set.choice && !lesson ? (dealer === ME ? ` and pick ${recipe.name}` : ` and picks ${recipe.name}`) : ''}. Everyone puts in ${anteOf(recipe)}.`);
  if (lesson) { draw(); await teach(lesson.learn.intro, 'Start'); }

  let move, e;
  for (;;) {
    e = hand.next(...(move || [])); move = undefined;
    if (e.type === 'end') break;
    if (e.type === 'step') { const text = lesson?.learn.steps[e.index]; if (text) { fresh = null; draw(); await teach(text); } continue; }
    if (!lesson && e.seat === ME && e.type !== 'deal') { set.chips.you = hand.seats[ME].chips; save(); }     // leaving mid-hand doesn't give your bets back
    if (e.type === 'deal') {
      if (status.some(Boolean)) status = status.map((s, i) => (hand.seats[i].folded ? 'Folded' : hand.seats[i].chips === 0 ? 'All in' : ''));
      fresh = hand.seats[e.seat].cards.at(-1);
      if (e.extra) { say(`${e.seat === ME ? 'You get' : who[e.seat].name + ' gets'} an extra card for the 4: ${cardName(e.card)}.`); status[e.seat] = 'Extra card!'; }
      draw(); await wait(e.extra ? 900 : hand.recipe.layout === 'no-peek' ? 60 : 230);
    } else if (e.type === 'shared') { fresh = hand.shared.at(-1); draw(); await wait(110);
    } else if (e.type === 'reveal') {
      status = status.map((s, i) => (hand.seats[i].folded ? 'Folded' : hand.seats[i].chips === 0 ? 'All in' : ''));
      fresh = hand.shared.find(c => c.slot === e.slot); say(`${e.slot === 'E' ? 'The elevator card is' : e.slot === hand.recipe.middle ? 'The middle card is' : 'Turned over in the middle:'} ${cardName(e.card)}.${e.slot === hand.recipe.middle && hand.wild.middle ? (hand.wild.middle === 'rank' ? ` All ${rankPlural(e.card.r)} are wild now!` : ' It is wild!') : ''}`); draw(); await wait(e.more ? 450 : 1000);
    } else if (e.type === 'turnup') {
      const mine = e.seat === ME; fresh = hand.seats[e.seat].cards.filter(c => c.up).at(-1); turn = -1;
      say(`${mine ? 'You turn' : who[e.seat].name + ' turns'} over ${cardName(e.card)}: ${hand.handOf(e.seat).name}.`); countOthers(true); draw(); await wait(mine ? 700 : 600);
    } else if (e.type === 'flip') {
      const mine = e.seat === ME, name = mine ? 'You' : who[e.seat].name, now = hand.handOf(e.seat).name, out = !e.beat && e.last && e.front >= 0;
      fresh = hand.seats[e.seat].cards.filter(c => c.up).at(-1); turn = e.beat || e.last || e.front < 0 ? -1 : e.seat;
      const text = e.ends && e.card.r === 12 ? '' : wildNews(hand.wild, e.was, e.follow, e.card), news = text && ' ' + text;
      const front = i => (i === ME ? 'you' : who[i].name), moved = !e.beat && e.front >= 0 && e.leader !== e.front && hand.leader >= 0 ? ` That puts ${front(e.leader)} in front.` : '';
      status[e.seat] = e.beat ? 'Took the lead' : out ? 'Out of cards' : '';
      say(`${name} ${mine ? 'turn' : 'turns'} over ${cardName(e.card)}: ${now}.${e.beat ? ` ${mine ? 'You beat' : 'That beats'} ${front(e.front)}!` : e.front < 0 ? ' That is the hand to beat.' : out ? ' Out of cards.' : ''}${news}${moved}`);
      countOthers(true); draw(); await wait(mine ? 700 : e.beat || e.last || news ? 1500 : 900);
    } else if (e.type === 'turn') {
      turn = e.seat; fresh = null;
      if (e.seat === ME) { $('msg').textContent = e.legal.flip ? (hand.turnUp === ME ? 'Your turn. Turn over a card.' : hand.leader < 0 ? 'You start. Turn over a card.' : `Your turn. Beat ${who[hand.leader].name}: ${hand.handOf(hand.leader).name}.`) : e.legal.buy ? `You got a 4! Pay ${e.toCall} for an extra card?` : e.toCall ? `Your turn. It costs ${e.toCall} to stay in.` : hand.recipe.layout === 'no-peek' ? 'Your turn to bet or check.' : 'Your turn.'; draw(); turnNow = e; coachTurn(e); move = await ask(e); turnNow = null; coachDone(move[0]); }
      else { if (!e.legal.buy) countOthers(); draw(); await wait(e.legal.flip ? 250 : 450); const view = hand.viewFor(e.seat); let a = decide(who[e.seat], view, e); if (lesson && a === 'fold') a = 'call'; move = [a, ['bet', 'raise'].includes(a) ? betAmount(who[e.seat], view, e.max, HOUSE.amounts) : undefined]; }      // nobody leaves a lesson
    } else if (e.type === 'action') {
      const p = who[e.seat], [does, did] = DID[e.action], cost = e.paid ? ' ' + e.paid : '';
      status[e.seat] = e.allIn ? 'All in' : did + cost; turn = -1;
      const chat = e.seat === ME ? '' : line(p, e.action);
      say((e.seat === ME ? `You ${{ buy: 'pay for an extra card,', pass: 'do not pay for the extra card', short: "can't pay for the extra card" }[e.action] || e.action}` : `${p.name} ${does}`) + (e.action === 'raise' ? `, putting in${cost}` : cost) + (e.allIn ? ', all in' : '') + '.' + (chat ? ` “${chat}”` : ''));
      if (e.action === 'fold') countOthers(true); draw(); await wait(e.seat === ME ? 350 : chat ? 1300 : 800);
    }
  }

  const winner = e.pots[0].winners[0];
  if (!lesson) {
    who.forEach((p, i) => { set.chips[p.id] = hand.seats[i].chips; });
    set.dealer = who[(dealer + 1) % who.length].id;
    set.history = [...set.history, { game: recipe.id, change: set.chips.you - before, winner: !e.pots[0].winners.includes(ME) && set.chips.you > before ? 'You' : e.pots[0].winners.map(i => who[i].name).join(' and ') }].slice(-50); save();
  }
  turn = -1; fresh = null; playing = false; rest('');
  status = status.map((s, i) => (hand.seats[i].folded ? 'Folded' : ''));
  const r = resultText(hand, names(), ME);
  $('log').append(Object.assign(document.createElement('li'), { textContent: r.head }));
  $('msg').textContent = '';
  $('banner').innerHTML = `<b>${r.head}</b>${r.lines.map(l => `<span>${l}</span>`).join('')}${winner !== ME && Math.random() < .6 ? `<span>${who[winner].name}: “${who[winner].says.win[Math.floor(Math.random() * who[winner].says.win.length)]}”</span>` : ''}`;
  $('banner').hidden = false; $('banner').classList.toggle('mewin', e.pots[0].winners.includes(ME));
  later(); draw();
  if (lesson) { if (set.coach || teaching) coachReview(); $('lesson').textContent = `${lesson.learn.end} That's the whole game!`; $('lesson').hidden = false; buttons([['Once more', () => play(lesson), 'dark'], ['Play for real', () => { hand = null; $('banner').hidden = true; endLesson(); const was = set.choice; set.choice = false; set.game = lesson.id; save(); $('msg').textContent = was ? `Dealer's choice is off now. Press Deal to play ${lesson.name}.` : 'Press Deal to start.'; draw(); dealButton(); }, 'gold']]); showMyHand(); return; }
  dealButton(); if (set.coach) coachReview();
  nextDeck = quantumShuffle();       // shuffled while you read the result, so the next deal doesn't wait
  window.labTrack?.('hand');
}

// ---------- menus ----------
const later = () => document.querySelectorAll('[data-later]').forEach(n => { n.hidden = !playing; });
for (const d of document.querySelectorAll('dialog')) {
 const outside = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
 let began = false; d.addEventListener('pointerdown', e => { began = outside(e); });      // a drag from inside to outside doesn't count
 d.addEventListener('click', e => {
  if ((began && outside(e)) || e.target.closest('[data-close]')) d.close();
 });
}

// a row of buttons to look at another game's rules or wild cards
const gameTabs = (box, now, go) => pickButtons(box, GAMES.map(g => [SHORT[g.id] || g.name, g.id === now, g.id]), go);
$('openRules').onclick = () => { drawRules(); $('rules').showModal(); $('rules').scrollTop = 0; };
function drawRules(id) {
  const { recipe, wild, seven: on } = rulesNow(id), seven = on && !wild.ranks.includes('7');
  gameTabs($('rulesTabs'), recipe.id, drawRules);
  $('rulesTitle').textContent = recipe.name;
  $('rulesBody').innerHTML = `<ol>${recipe.rules.map(r => `<li>${r}</li>`).join('')}</ol>
    <h3>${wild.rule ? `The card after a queen is wild${wild.ranks.includes('Q') ? ', and so are the queens' : ''}` : wildText(wild) === 'Nothing' ? 'No wild cards' : `Wild now: ${wildText(wild)}`}</h3><p>${!wild.rule && wildText(wild) === 'Nothing' ? 'You can pick some under Wild cards. ' : ''}${wild.rule ? `When anyone turns over a queen, the very next card turned over is wild, and so are all the cards like it, for everybody. A new queen ends that and starts again. If the last card turned over is a queen, ${wild.ranks.includes('Q') ? 'only the queens are' : 'no card like that is'} wild.${wild.ranks.some(r => r !== 'Q') || wild.cards.length ? ` Always wild: ${wildText(wild)}.` : ''} ` : ''}A wild card can stand in for any card.${wild.middle ? (wild.middle === 'rank' ? ' When the middle card is turned over, all the cards like it are wild too, also the ones in your hand.' : ' Only the middle card itself is wild, not the other cards like it.') : ''}</p>
    ${seven ? `<h3>Natural pair of 7s</h3><p>Two 7s of your own, with no wild card, beat everything.${recipe.use?.lines ? ' Cards in the middle don\'t count.' : ''} The hand ends at once and you take the pot. ${recipe.layout === 'no-peek' ? 'Both must be turned over.' : 'The cards going around are finished first.'} If two players have it, the highest suit wins: ${SUITS.join(' ')}.</p>` : ''}
    ${recipe.triggers ? `<p>${set.payFor4 ? `<b>Option on:</b> the extra card for a ${recipe.triggers[0].rank} costs ${recipe.triggers[0].otherPrice} chips. You may say no. If you have fewer chips than that, you don't get the card. In the practice hand it is free.` : `The extra card for a ${recipe.triggers[0].rank} is free.`}</p>` : ''}
    ${recipe.note ? `<p><b>${recipe.note}</b></p>` : ''}
    <h3>Betting</h3><p>The ante is ${anteOf(recipe)}. ${recipe.steps.some(s => s.type === 'bet' || s.type === 'flip-until-beat') ? `A bet or a raise can be ${HOUSE.amounts.slice(0, -1).join(', ')} or ${HOUSE.limit} chips, or all you have left if that is less. Never more than ${HOUSE.limit} (the quarter limit). After a bet there can be ${HOUSE.raises} raises in a round. You can check first and raise later, but you can't raise yourself: when everyone has called, the round is over.` : 'There is no betting after that.'} Chips: ${HOUSE.chips.map(c => `${c.color} is ${c.value}`).join(', ')}. The pot is only split on a tie. If you run out of chips you are all in: you stay to the end, and can win what you matched from each player.</p>
    <h3>What beats what</h3><ol class="ranking"><li>Five of a kind</li><li>Straight flush</li><li>Four of a kind</li><li>Full house</li><li>Flush</li><li>Straight</li><li>Three of a kind</li><li>Two pair</li><li>One pair</li><li>High card</li></ol>`;
  $('learn').disabled = playing; $('learnNote').hidden = !playing; $('learn').onclick = () => { $('rules').close(); play(recipe); };
}

const sameWild = (a, b) => a.rule === b.rule && a.middle === b.middle && ['ranks', 'cards'].every(k => [...(a[k] || [])].sort().join() === [...(b[k] || [])].sort().join());
const toggle = (list, x) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);
function pickButtons(box, items, click) {
  box.innerHTML = '';
  for (const [text, on, value, label] of items) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-pressed', on); if (label) b.setAttribute('aria-label', label); b.onclick = () => { const i = [...box.children].indexOf(b); click(value); box.children[i]?.focus(); }; box.append(b); }
}
let houseGame = null;
function drawHouse() {
  const recipe = GAMES.find(g => g.id === houseGame), wild = set.wilds[recipe.id];
  gameTabs($('houseTabs'), recipe.id, id => { houseGame = id; drawHouse(); });
  $('houseTitle').textContent = `Wild cards in ${recipe.name}`;
  const changed = w => { set.wilds[recipe.id] = structuredClone({ ranks: w.ranks || [], cards: w.cards || [], ...(w.rule ? { rule: w.rule } : {}), ...(w.middle ? { middle: w.middle } : {}) }); save(); drawHouse(); draw(); };
  const sets = [...(recipe.wildSets ? recipe.wildSets.map(x => [x.name, x.wild]) : [[`${SHORT[recipe.id] || recipe.name}'s own (${wildText(recipe.wild) === 'Nothing' ? 'no wild cards' : wildText(recipe.wild)})`, recipe.wild]]), [PRESETS.dave.name, PRESETS.dave.wild], [PRESETS.none.name, PRESETS.none.wild]].filter(([, w], i) => !i || !sameWild(w, recipe.wild));
  pickButtons($('presets'), sets.map(([t, w]) => [t, sameWild(wild, w), w]), changed);
  const all = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  pickButtons($('ranks'), all.map(r => [r, wild.ranks.includes(r), r]), r => changed({ ...wild, ranks: toggle(wild.ranks, r) }));
  pickButtons($('singles'), ONE_CARDS.map(([c, t]) => [t, wild.cards.includes(c) || wild.ranks.includes(rankName(parseCard(c).r)), c]),
    c => { const r = rankName(parseCard(c).r); if (!wild.ranks.includes(r)) changed({ ...wild, cards: toggle(wild.cards, c) }); else { $('singleNote').textContent = `All ${rankPlural(parseCard(c).r)} are wild already.`; } });
  $('singleNote').textContent = recipe.wild.rule && !wild.rule ? 'With this set, the card after a queen is not wild.' : recipe.wild.middle && !wild.middle ? 'With this set, the middle card is not wild.' : '';
  const four = recipe.triggers?.[0]; $('payBox').hidden = !four; $('payFor4').checked = set.payFor4; if (four) $('payText').textContent = `The extra card for a ${four.rank} costs ${four.otherPrice} chips`;
  $('natural').checked = set.naturals[recipe.id];
  $('naturalNote').textContent = wild.ranks.includes('7') ? '7s are wild now, so a natural pair of 7s is not possible.' : 'Two 7s of your own, no wild card. It beats everything and ends the hand at once.';
}
$('payFor4').onchange = () => { set.payFor4 = $('payFor4').checked; save(); };
$('natural').onchange = () => { set.naturals[houseGame] = $('natural').checked; save(); draw(); };
$('openHouse').onclick = () => { houseGame = rulesNow().recipe.id; drawHouse(); $('house').showModal(); $('house').scrollTop = 0; };

function drawGames() {
  const list = [...GAMES.map(g => ({ name: g.name, text: g.short, note: g.note, on: !set.choice && g.id === set.game, pick: () => { set.choice = false; set.game = g.id; } })),
    { name: "Dealer's choice", text: 'Whoever deals picks the game. The deal goes around the table, and everyone has a favourite.', on: set.choice, pick: () => { set.choice = true; } }];
  $('games').innerHTML = '';
  list.forEach((g, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', g.on);
    b.innerHTML = `<span><b>${g.name}</b>${g.text}${g.note ? ` ${g.note}` : ''}</span><span class="tick" aria-hidden="true">${g.on ? '✓' : ''}</span>`;
    b.onclick = () => { if (!g.on) { g.pick(); tableChanged(); } drawGames(); $('games').children[i].focus(); };
    $('games').append(b);
  });
}
$('openGame').onclick = () => { drawGames(); $('game').showModal(); $('game').scrollTop = 0; };

function drawPlayers() {
  $('people').innerHTML = '';
  for (const p of PLAYERS) {
    const on = set.people.includes(p.id), b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-pressed', on);
    b.innerHTML = `<span class="face" aria-hidden="true">${p.face}</span><span><b>${p.title}</b>${p.about}</span><span class="tick" aria-hidden="true">${on ? '✓' : ''}</span>`;
    b.onclick = () => {
      const next = PLAYERS.map(x => x.id).filter(id => (id === p.id ? !on : set.people.includes(id)));
      if (!next.length) return;                       // somebody has to stay
      set.people = next; tableChanged(); drawPlayers(); $('people').children[PLAYERS.indexOf(p)].focus();
    };
    $('people').append(b);
  }
  pickButtons($('speeds'), Object.entries(SPEEDS).map(([k, [t]]) => [t, set.speed === k, k]), k => { set.speed = k; save(); drawPlayers(); });
  $('reset').disabled = playing;
}
function tableChanged() { save(); if (!playing) { if (teaching) endLesson(); hand = null; $('banner').hidden = true; $('msg').textContent = 'Press Deal to start.'; draw(); dealButton(); } }
$('reset').onclick = () => { if (playing) return; for (const k of Object.keys(set.chips)) set.chips[k] = START; set.history = []; tableChanged(); $('msg').textContent = `Everyone has ${START} chips again.`; $('players').close(); };
$('openScores').onclick = () => { $('scoresBody').innerHTML = scoresHtml(set.history, set.chips.you, id => GAMES.find(g => g.id === id).name); $('scores').showModal(); $('scores').scrollTop = 0; };
for (const ev of ['pointerdown', 'pointermove']) $('scoresBody').addEventListener(ev, e => { const c = e.target.closest('.chart'); if (c) readChart(c, e.clientX); });
$('share').onclick = async () => {
  const url = location.origin + '/dave/';
  try { if (navigator.share) return await navigator.share({ title: document.title, url }); await navigator.clipboard.writeText(url); $('shareNote').textContent = 'Link copied. Paste it in a message.'; }
  catch (e) { if (e.name !== 'AbortError') $('shareNote').textContent = url; }
};
$('openPlayers').onclick = () => { drawPlayers(); $('players').showModal(); $('players').scrollTop = 0; };

$('mine').onclick = e => { if (answer && e.target.closest('.next')) [...$('actions').children].find(b => b.textContent === 'Turn over a card')?.click(); };
// Coach on: the longer story under the player's cards
function coachLook(i) {
  if (!coachOn() || hand.over || hand.seats[i].folded) return '';
  const view = hand.viewFor(ME); if (!showsCards(view)) return middleMore(who[i].name, readMiddle(view));
  const n = numbersNow(view); return seatMore(who[i].name, readSeat(view, i), n?.others[i], n, tipsNow().seats[i].best);
}
$('others').onclick = e => {
  const b = e.target.closest('button[data-seat]'); if (!b || !hand) return;
  const i = Number(b.dataset.seat);
  $('lookTitle').textContent = who[i].title; $('lookBody').innerHTML = `<p>${who[i].about}</p>` + lookAt(hand, i, ME) + coachLook(i);
  $('look').showModal();
};

paintCoach(); if (set.coach) $('coach').innerHTML = idle('Deal a hand. On your turn the coach shows your chances and the best move.');
draw(); dealButton();
