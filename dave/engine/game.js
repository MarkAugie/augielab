// Runs one hand of any recipe: dealing, betting, the natural pair, side pots and the showdown.
// The engine holds the truth; the screen only draws it. One call to next() does one small thing and returns
// an event to show. When a player has to decide, next() returns { type: 'turn', seat, legal } and the
// answer goes in as next('check' | 'bet' | 'call' | 'raise' | 'fold', amount), or next('flip') to turn over a No Peek card.
import { parseRank } from './deck.js';
import { compileWild, naturalPair, bySuit } from './rules.js';
import { score } from './evaluate.js';
import { evaluateWith } from './use.js';
import { nextFollow, bestShowing, afterFlip, nextToFlip } from './flip.js';

export const MAX_RAISES = 3;      // the usual number, a table can have its own

const NOTHING = { fold: false, check: false, call: false, bet: false, raise: false };
export class Hand {
  // players: [{ chips }], everyone with at least 1 chip. dealer: seat number. deck: 52 shuffled cards.
  // bet: the usual bet or raise, when no amount is given. limit: the most for one bet or raise. raises: how many a round.
  // extraPrice: what the extra card for a face-up 4 costs (0 = free), or leave it out for the recipe's own.
  // wild: { ranks, cards }, or leave it out for the recipe's own. natural: true = the recipe's natural pair takes the pot.
  constructor({ recipe, players, dealer = 0, deck, ante = 5, bet = 10, limit = bet, raises = MAX_RAISES, extraPrice, wild = recipe.wild, natural = true }) {
    const n = players.length;
    if (n < recipe.players.min || n > recipe.players.max) throw new Error(`${recipe.name} is for ${recipe.players.min} to ${recipe.players.max} players`);
    if (deck.length !== 52 || new Set(deck.map(c => c.id)).size !== 52) throw new Error('The deck needs 52 different cards');
    if (players.some(p => !Number.isInteger(p.chips) || p.chips < 1)) throw new Error('Every player needs chips');
    if (!Number.isInteger(ante) || ante < 1 || !Number.isInteger(bet) || bet < 1 || !Number.isInteger(limit) || limit < bet) throw new Error('The ante and the bet must be at least 1 chip, in whole chips, and not over the limit');
    if (!Number.isInteger(dealer) || dealer < 0 || dealer >= n) throw new Error(`No dealer at seat ${dealer}`);
    Object.assign(this, { recipe, dealer, ante, bet, limit, maxRaises: raises, wild });
    this.isWild = compileWild(wild);
    this.naturalRank = natural && recipe.special?.naturalPair ? parseRank(recipe.special.naturalPair) : 0;
    this.extraRanks = (recipe.triggers || []).filter(t => t.when === 'dealt-up' && t.do === 'extra-up-card').map(t => parseRank(t.rank));
    const extra = (recipe.triggers || []).find(t => t.do === 'extra-up-card');
    this.extraUp = extra?.face !== 'down'; this.extraPrice = extraPrice ?? extra?.price ?? 0;
    this.dead = 0;           // chips paid for extra cards: they belong to the pot, not to a bet
    // cards: [{ card, up, blind }], blind = the player may not look at it. inPot: chips put in this hand. inRound: chips put in this betting round.
    this.seats = players.map(p => ({ chips: p.chips, cards: [], folded: false, inPot: 0, inRound: 0 }));
    this.shared = [];        // the cards in the middle: [{ slot, card, up }]
    this.stepIndex = 0;      // which recipe step is being played
    this.currentBet = 0; this.raises = 0; this.round = 0;    // round: how many betting rounds have started
    this.follow = 0;         // follow the queen: 0, 1 = the next card is wild, or the wild rank
    this.middle = null;      // the shared card that is wild (Criss Cross), once it is turned over
    this.turnUp = -1;        // Showdown 7: who is turning over a card
    this.leader = -1;        // No Peek: who has the best hand showing
    this.flip = null;        // No Peek: { seat, turning }, whose turn it is or was
    this.result = null;      // filled in when the hand is over
    this._deck = deck.slice(); this._run = this._play();
    this._waiting = null;
  }

  get pot() { return this.dead + this.seats.reduce((t, s) => t + s.inPot, 0); }
  get over() { return this.result !== null; }
  live() { return this.seats.map((_, i) => i).filter(i => !this.seats[i].folded); }
  // seat numbers starting to the left of the dealer
  order(from = this.dealer + 1) { const n = this.seats.length; return this.seats.map((_, i) => (from + i) % n); }
  showing(i) { return this.seats[i].cards.filter(c => c.up).map(c => c.card); }
  // The shared cards as { slot: card }: the face-up ones, or all of them.
  board(all = false) { return Object.fromEntries(this.shared.filter(c => all || c.up).map(c => [c.slot, c.card])); }
  // Player i's hand right now, from their own cards and the shared cards lying face up.
  handOf(i) { return evaluateWith(this.recipe, this.held(i), this.board(), this.isWild); }
  // The cards player i holds. A No Peek card counts only once it is turned over.
  held(i) { return this.seats[i].cards.filter(c => c.up || !c.blind).map(c => c.card); }

  next(action, amount) {
    if (this._waiting) {
      if (this._waiting.legal[action] !== true) throw new Error(`Not allowed now: ${action}`);
      if (amount !== undefined && (!['bet', 'raise'].includes(action) || !Number.isInteger(amount) || amount < 1 || amount > this._waiting.max)) throw new Error(`Not allowed now: ${action} ${amount}`);
    } else if (action !== undefined) throw new Error('Nobody has to decide now');
    this._waiting = null;
    const { value, done } = this._run.next([action, amount]);
    if (done) return null;
    if (value.type === 'turn') this._waiting = value;
    return value;
  }

  // What one player can honestly know. The computer players and the coach get this and nothing else.
  viewFor(me) {
    return {
      me, recipe: this.recipe, stepIndex: this.stepIndex, dealer: this.dealer, wild: this.wild, isWild: this.isWild, follow: this.follow, middle: this.middle,
      flip: this.flip && { ...this.flip, leader: this.leader },
      naturalRank: this.naturalRank, extraRanks: this.extraPrice ? [] : this.extraRanks,      // when it costs chips most people say no, so the odds leave it out
      pot: this.pot, dead: this.dead, bet: this.bet, currentBet: this.currentBet, raises: this.raises,
      shared: this.shared.map(c => ({ slot: c.slot, card: c.up ? c.card : null })),
      seats: this.seats.map((s, i) => ({
        chips: s.chips, folded: s.folded, inPot: s.inPot, inRound: s.inRound,
        cards: s.cards.map(c => (c.up || (i === me && !c.blind) ? { card: c.card, up: c.up } : { card: null, up: false })),
      })),
    };
  }

  // ---------- playing the recipe ----------
  *_play() {
    for (const [i, step] of this.recipe.steps.entries()) {
      this.stepIndex = i; yield { type: 'step', index: i, step };
      if (step.type === 'ante') {
        for (const s of this.order()) yield { type: 'ante', seat: s, amount: this._pay(s, this.ante) };
      } else if (step.type === 'deal') {
        for (let k = 0; k < step.count; k++) for (const s of this.order()) if (!this.seats[s].folded) yield* this._deal(s, step.face === 'up', step.peek === false);
        if (this.recipe.steps[i + 1]?.type === 'deal') continue;       // more cards in this round of dealing: finish it first
        const pairs = this._naturals();       // checked only after everyone has their cards
        if (pairs.length) { yield this._finish('natural', pairs); return; }
      } else if (step.type === 'shared') {
        for (const slot of step.slots) { this.shared.push({ slot, card: this._take(), up: false }); yield { type: 'shared', slot }; }
      } else if (step.type === 'reveal') {
        for (const [k, slot] of (step.slots || [step.slot]).entries()) {
          const c = this.shared.find(x => x.slot === slot && !x.up); if (!c) throw new Error(`No card to turn over at ${slot}`);
          c.up = true;
          if (slot === this.recipe.middle) { this.middle = c.card; this.isWild = compileWild(this.wild, this.follow, this.middle); }
          yield { type: 'reveal', slot, card: c.card, more: k < (step.slots?.length || 1) - 1 };
        }
      } else if (step.type === 'bet') {
        yield* this._betting(step.first);
        if (this.live().length === 1) { yield this._finish('folds'); return; }
      } else if (step.type === 'turn-up') {
        if (yield* this._turningUp(step)) return;
      } else if (step.type === 'flip-until-beat') {
        if (yield* this._flipping(step)) return;
      } else if (step.type === 'showdown') {
        yield this._finish('showdown'); return;
      } else throw new Error(`Recipe step not built yet: ${step.type}`);
    }
    throw new Error(`${this.recipe.name} has no showdown step`);
  }

  *_deal(seat, up, blind) {
    for (let extra = false; ; extra = true) {
      const card = this._take();
      this.seats[seat].cards.push(blind ? { card, up, blind } : { card, up });
      yield { type: 'deal', seat, card, up, extra };
      if (!up || !this.extraRanks.includes(card.r)) return;
      if (this.extraPrice) {                                    // house option: the extra card has to be paid for
        const s = this.seats[seat]; if (s.chips < this.extraPrice) { yield { type: 'action', seat, action: 'short', paid: 0, allIn: false }; return; }
        const [choice] = yield { type: 'turn', seat, legal: { ...NOTHING, buy: true, pass: true }, toCall: this.extraPrice, raiseCost: 0, max: 0 };
        if (choice === 'pass') { yield { type: 'action', seat, action: 'pass', paid: 0, allIn: false }; return; }
        s.chips -= this.extraPrice; this.dead += this.extraPrice; yield { type: 'action', seat, action: 'buy', paid: this.extraPrice, allIn: s.chips === 0 };
      }
      up = this.extraUp;
    }
  }

  // Showdown 7: around the table, everyone turns over one card. Returns true if the hand ended here.
  *_turningUp(step) {
    for (let k = 0; k < step.count; k++) {
      for (const seat of this.order()) {
        const c = !this.seats[seat].folded && this.seats[seat].cards.find(x => !x.up); if (!c) continue;
        this.turnUp = seat; yield { type: 'turn', seat, legal: { ...NOTHING, flip: true }, toCall: 0, raiseCost: 0, max: 0 };
        this.turnUp = -1; c.up = true; yield { type: 'turnup', seat, card: c.card };
      }
      const pairs = this._naturals(); if (pairs.length) { yield this._finish('natural', pairs); return true; }
    }
    return false;
  }

  // No Peek. Returns true if the hand ended here.
  *_flipping(step) {
    const n = this.seats.length, left = () => this.seats.map(s => s.cards.filter(c => !c.up).length);
    for (let from = this.dealer; ;) {
      const seat = nextToFlip(from, n, this.live(), this.leader, left()); if (seat < 0) return false;
      this.flip = { seat, turning: true };
      for (let done = false; !done && left()[seat] > 0;) {
        yield { type: 'turn', seat, legal: { ...NOTHING, flip: true }, toCall: 0, raiseCost: 0, max: 0 };
        const c = this.seats[seat].cards.find(x => !x.up), was = this.follow, front = this.leader; c.up = true;
        if (this.wild?.rule) { this.follow = nextFollow(was, c.card); this.isWild = compileWild(this.wild, this.follow); }
        ({ leader: this.leader, done } = afterFlip(this.seats.map((_, i) => this.showing(i)), this.order().filter(i => !this.seats[i].folded), seat, front, this.isWild));
        if (done || !left()[seat]) this.flip = { seat, turning: false };
        yield { type: 'flip', seat, card: c.card, was, follow: this.follow, front, leader: this.leader, beat: done && front >= 0, last: !left()[seat],
          ends: !this.flip.turning && nextToFlip(seat, n, this.live(), this.leader, left()) < 0 };
        const pairs = this._naturals(); if (pairs.length) { yield this._finish('natural', pairs); return true; }
      }
      from = seat;
      if (nextToFlip(from, n, this.live(), this.leader, left()) < 0) return false;      // nothing left to turn over: no point in betting
      yield* this._betting(step.first);
      if (this.live().length === 1) { yield this._finish('folds'); return true; }
    }
  }

  _take() { const card = this._deck.pop(); if (!card) throw new Error('The deck ran out'); return card; }

  _pay(seat, amount) {
    const s = this.seats[seat], paid = Math.min(amount, s.chips);
    s.chips -= paid; s.inPot += paid; return paid;
  }

  _naturals() {
    if (!this.naturalRank) return [];
    return this.live().map(seat => ({ seat, pair: naturalPair(this.held(seat), this.naturalRank, this.isWild) }))
      .filter(x => x.pair).sort(bySuit);
  }

  // Who bets first: the best hand showing. A tie goes to the player closest to the dealer's left.
  firstToBet(rule) {
    const order = this.order().filter(i => !this.seats[i].folded);
    if (rule !== 'best-showing') return order[0];
    if (this.leader >= 0) return this.leader;
    let best = order[0], top = -Infinity;
    for (const i of order) { const v = score(this.showing(i), this.isWild); if (v > top) { top = v; best = i; } }
    return best;
  }

  *_betting(rule) {
    const S = this.seats;
    for (const s of S) s.inRound = 0;
    this.currentBet = 0; this.raises = 0; this.round++;
    const canAct = i => !S[i].folded && S[i].chips > 0;
    if (S.filter((_, i) => canAct(i)).length < 2) return;      // everyone else is all in: nothing to bet for
    let queue = this.order(this.firstToBet(rule)).filter(canAct);
    while (queue.length) {
      const seat = queue.shift(), me = S[seat], toCall = this.currentBet - me.inRound;
      const others = S.some((_, i) => i !== seat && canAct(i));
      if (!toCall && !others) continue;
      const more = me.chips > toCall && others && (this.currentBet === 0 || this.raises < this.maxRaises);
      const legal = {
        fold: toCall > 0, check: toCall === 0, call: toCall > 0,
        bet: more && this.currentBet === 0, raise: more && this.currentBet > 0,
      };
      const callCost = Math.min(toCall, me.chips), max = Math.min(this.limit, me.chips - callCost), raiseCost = callCost + Math.min(this.bet, max);
      const [action, amount] = yield { type: 'turn', seat, legal, toCall: callCost, raiseCost, max };      // max: the most this bet or raise can be
      let paid = 0;
      if (action === 'fold') {
        me.folded = true;
        if (this.leader === seat && this.live().length > 1) this.leader = bestShowing(S.map((_, i) => this.showing(i)), this.order().filter(i => !S[i].folded), this.isWild);      // No Peek: someone else is in front now
      }
      else if (action !== 'check') { paid = this._pay(seat, action === 'call' ? callCost : amount ? callCost + amount : raiseCost); me.inRound += paid; }
      if (action === 'bet' || action === 'raise') {
        if (action === 'raise') this.raises++;
        this.currentBet = me.inRound;
        queue = this.order(seat + 1).filter(i => i !== seat && canAct(i));    // everyone else answers
      }
      yield { type: 'action', seat, action, paid, allIn: me.chips === 0 && paid > 0 };
      if (this.live().length === 1) return;
    }
  }

  // ---------- paying out ----------
  // The pot is cut into layers, so a player who is all in can only win what they matched from each other player.
  _finish(reason, pairs = []) {
    const S = this.seats, live = this.live(), payout = S.map(() => 0), refund = S.map(() => 0), pots = [];
    const total = this.pot, put = S.map(s => s.inPot);
    // Chips nobody matched go straight back.
    const top = Math.max(...put), who = put.indexOf(top), second = Math.max(0, ...put.filter((_, i) => i !== who));
    if (top > second) { refund[who] = top - second; put[who] = second; }

    const hands = S.map((s, i) => (reason === 'showdown' && !s.folded ? evaluateWith(this.recipe, this.held(i), this.board(true), this.isWild) : null));
    const winnersOf = able => {
      if (able.length === 1) return able;
      if (reason === 'natural') { const p = pairs.find(x => able.includes(x.seat)); return p ? [p.seat] : able; }
      const best = Math.max(...able.map(i => hands[i].score)), top = able.filter(i => hands[i].score === best);
      return top.includes(this.leader) ? [this.leader] : top;      // No Peek: a tie doesn't beat the player in front
    };
    const levels = [...new Set(live.map(i => put[i]))].sort((a, b) => a - b);
    let floor = 0;
    for (const [k, level] of levels.entries()) {
      const cap = k === levels.length - 1 ? Infinity : level;      // folded chips above the last level join the last pot
      let amount = put.reduce((t, p) => t + Math.max(0, Math.min(p, cap) - floor), 0);
      floor = level; if (!k) amount += this.dead;               // paid-for cards go to the main pot
      if (!amount) continue;
      const able = live.filter(i => put[i] >= level), won = winnersOf(able), share = Math.floor(amount / won.length);
      let odd = amount - share * won.length;                       // odd chips go to the dealer's left first
      for (const i of this.order().filter(x => won.includes(x))) payout[i] += share + (odd-- > 0 ? 1 : 0);
      pots.push({ amount, winners: won, able });
    }
    S.forEach((s, i) => { s.chips += payout[i] + refund[i]; s.inPot = 0; s.inRound = 0; });
    this.currentBet = 0; this.dead = 0;
    this.result = { type: 'end', reason, total, pots, payout, refund, hands, pairs };
    return this.result;
  }
}
