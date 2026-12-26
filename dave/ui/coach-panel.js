// Draws the coach's strip and its "Tell me more" box, and talks to the worker that counts the odds.
import { numbers, pct } from '../coach/coach.js';
import { CATS } from '../engine/evaluate.js';

// ---------- the worker ----------
let worker = null, count = 0; const waiting = new Map();
function direct(id) { const q = waiting.get(id); if (!q) return; waiting.delete(id); clearTimeout(q.timer); try { q.done(numbers(q.view, q.turn)); } catch (e) { console.error(e); q.done(null); } }
function start() {
  try {
    worker = new Worker(new URL('../coach/odds-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const q = waiting.get(data.id); if (!q) return; if (data.error) return direct(data.id); waiting.delete(data.id); clearTimeout(q.timer); q.done(data.n); };
    worker.onerror = () => { worker = false; [...waiting.keys()].forEach(direct); };       // no workers here: count on the page itself
  } catch (e) { worker = false; }
}
// Resolves to the coach's numbers, or null if they can't be had.
export function countOdds(view, turn) {
  if (worker === null) start();
  return new Promise(done => {
    const id = ++count; waiting.set(id, { view, turn, done, timer: setTimeout(() => { worker = false; direct(id); }, 3000) });
    if (!worker) return setTimeout(() => direct(id), 0);
    const { isWild, ...plain } = view;                      // a function can't be sent
    worker.postMessage({ id, view: plain, turn });
  });
}

// ---------- the strip under your cards ----------
export const WORDS = { check: 'Check', bet: 'Bet', call: 'Call', raise: 'Raise', fold: 'Fold' };
export const idle = text => `<p class="cidle">${text}</p>`;
const MORE = '<button type="button" class="plain" id="coachMore">Tell me more</button>';
// No Peek, while you turn cards over: nothing to decide, so just the chances
function flipTip(f) {
  if (f.leader < 0) return 'You go first. Whatever you turn over is the hand to beat.';
  if (f.soon) return "A queen was just turned over. If the next card isn't another queen, it is wild, and so are all the cards like it.";
  if (f.now && !f.queens) return `${f.now} are wild for the rest of the hand. No queens are left.`;
  if (f.now) return `${f.now} are wild for now. The next queen ends that. ${f.queens === 1 ? '1 queen is' : `${f.queens} queens are`} still hiding.`;
  return `You need to beat ${f.target}. You have ${f.left} card${f.left === 1 ? '' : 's'} to go.`;
}
// Between your turns: only your own chance, from the same count as the others' chances
export const resting = (n, text) => (n ? `<div class="cnums"><span>You win <b>${pct(n.win)}</b></span><span class="cidle">${text}</span></div>` : idle(text));

// The longer story when you tap a player. read: readSeat(), o: that player's chances (or null), n: the whole count (or null)
export function seatMore(name, read, o, n, best) {
  const bars = []; if (o) { if (o.natural > 0) bars.push([`Natural pair of ${n.pair}`, o.natural]); for (let c = 9; c > Math.max(0, read.cat); c--) if (o.end[c] >= .005) bars.push([CATS[c] + (c === 9 ? '' : ' or better'), o.end[c]]); }
  return `<h3>What the coach sees</h3><p>${read.name ? `The face-up cards make: <b>${read.name}</b>.` : 'No face-up cards yet.'}</p>${read.more.map(t => `<p>${read.danger ? '⚠\uFE0E ' : ''}${t}</p>`).join('')}${read.name && !read.danger ? '<p>Nothing dangerous showing right now.</p>' : ''}
    ${o ? `<p>${name} wins <b>${pct(o.win)}</b> of the time, and you win <b>${pct(n.win)}</b>.${best ? ` ★ That is the best chance at the table.` : ''} A fair share is ${pct(1 / n.live)}.</p>${bars.length ? `<p>When the hand is over, ${name}'s chance of having:</p><ul class="bars">${bars.map(([t, p]) => `<li><span>${t}</span><b>${pct(p)}</b><i style="width:${Math.max(1, Math.round(p * 100))}%"></i></li>`).join('')}</ul>` : ''}` : ''}
    <p class="small">The coach can't see face-down cards. It deals them out at random, many times, and counts who wins. Everybody's chances come from the same count, so together they make about 100%.</p>`;
}
export const middleMore = (name, middle) => `<h3>What the coach sees</h3><p>In this game ${name} shows no cards, so there is nothing to tell the players apart. Look at the middle instead:</p><p><b>${middle.danger ? '⚠\uFE0E ' : ''}${middle.text}</b></p><p class="small">Everybody can use the middle cards, so what helps you can help ${name} too.</p>`;

export function strip(n, a, drop = '') {
  const down = drop && `<p class="drop">${drop}</p>`;
  if (!a && !n.flip) return `<div class="cnums"><span>You win <b>${pct(n.win)}</b></span><span>Fair share <b>${pct(1 / n.live)}</b></span></div>${down || `<p>Nothing to decide here, it's all luck. You have ${n.left} card${n.left === 1 ? '' : 's'} to turn over.</p>`}${MORE}`;
  if (!a) return `<div class="cnums"><span>Win the hand <b>${pct(n.win)}</b></span>${n.flip.leader < 0 ? '' : `<span>Beat it this turn <b>${pct(n.flip.beat)}</b></span><span>With the next card <b>${pct(n.flip.next)}</b></span>`}</div>${down || `<p>${flipTip(n.flip)}</p>`}${MORE}`;
  return `<div class="cnums"><span>You win <b>${pct(n.win)}</b></span>${n.toCall ? `<span>You need <b>${pct(n.need)}</b></span>` : `<span>Fair share <b>${pct(1 / n.live)}</b></span>`}<span>${a.close ? 'Close:' : 'Best:'} <b class="move">${WORDS[a.move]}</b></span></div>
    ${down || `<p>${a.why}</p>`}${MORE}`;
}

export function more(n, a, drop = '') {
  const bars = [];
  if (n.natural > 0) bars.push([`Natural pair of ${n.pair}`, n.natural]);
  for (let c = 9; c > Math.max(0, n.now.cat); c--) if (n.end[c] >= .005) bars.push([CATS[c] + (c === 9 ? '' : ' or better'), n.end[c]]);
  const next = n.next, f = n.flip, left = f ? f.left : n.left;
  const list = left && bars.length ? `<p>${f ? `When the hand is over,` : a ? 'If you stay to the end,' : 'When the hand is over,'} your chance of ending with:</p><ul class="bars">${bars.map(([t, p]) => `<li><span>${t}</span><b>${pct(p)}</b><i style="width:${Math.max(1, Math.round(p * 100))}%"></i></li>`).join('')}</ul>` : '';
  const price = !a ? '' : n.toCall ? `<h3>The price</h3><p>You pay ${n.toCall} to win the ${n.pot} chips you can win. That is ${n.toCall} out of ${n.pot + n.toCall}, so you need to win ${pct(n.need)} of the time just to break even. This is called the pot odds.</p>` : `<h3>Your fair share</h3><p>With ${n.live} players left, an average hand wins ${pct(1 / n.live)} of the time. Bet when you are well above that.</p>`;
  const better = f ? `<p>${f.left ? `You have ${f.left} card${f.left === 1 ? '' : 's'} left to turn over.` : 'You have no cards left to turn over.'}${f.leader >= 0 ? ` The best hand showing is <b>${f.target}</b>.` : ''}</p>${f.queens ? `<p>${f.queens === 1 ? '1 queen is' : `${f.queens} queens are`} still hiding, and each one changes the wild card. That can wreck the best hand, or put somebody else in front.</p>` : ''}`
    : !next ? (left ? '<p>Your first card is still face down.</p>' : '<p>No more cards are coming.</p>') : next.helps ? `<p>${next.shared ? (next.many > 1 ? `The first of the next ${next.many} cards in the middle` : 'Next card in the middle') : 'Next card'}: ${next.cards} gives you <b>${next.what}</b>. That is ${next.helps} of the ${next.unseen} cards you can't see, or ${Math.round(next.helps / next.unseen * 100)}%.${next.shared ? ' The middle cards can help the others too.' : ''}</p>` : '<p>No single card makes a better kind of hand next time.</p>';
  return `${drop ? `<p class="note">${drop}</p>` : ''}${a ? `<h3>Best move: ${WORDS[a.move]}</h3><p>${a.why}</p>` : `<h3>Your chances</h3><p>You win the whole hand ${pct(n.win)} of the time.${!f || f.leader < 0 ? '' : ` You beat the best hand in this turn ${pct(f.beat)} of the time.`} ${f ? 'In No Peek the cards decide. Your choices come when you bet.' : 'This game is all luck: there is nothing to decide.'}</p>`}
    ${price}
    <h3>What could improve your hand</h3>
    ${n.now.cat < 0 ? '' : `<p>You have now: <b>${n.now.name}</b>.</p>`}${better}${list}
    <h3>What the coach can't see</h3><p>It deals out the cards you can't see up to 3,000 times and counts how often you win, so the numbers are close, not exact. ${a || f ? "It takes it that nobody folds. It doesn't read people either. If a careful player raises, they probably have something, so be a bit more careful than the numbers say." : ''}</p>`;
}

export const reviewList = list => `<ul class="review">${list.map(x => `<li class="${x.good ? 'good' : 'bad'}"><b><span aria-hidden="true">${x.good ? '✓' : '✗'}</span> ${x.round}: you ${x.did}</b>${x.text}</li>`).join('')}</ul>`;
