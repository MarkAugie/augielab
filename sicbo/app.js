// Sic Bo: ties the engine, the betting table and the dome together.
import { BETS, bet, isBet } from './engine/bets.js';
import { TABLES, chipText, holdText, paysText } from './engine/tables.js';
import { quantumRoll } from './engine/roll.js';
import * as R from './engine/round.js';
import { why } from './engine/why.js';
import { buildBoard, drawBoard, groupOf } from './ui/board.js';
import { chip as chipPic, die } from './ui/draw.js';
import { STEPS, where3and18, words } from './ui/lesson.js';
import { betChoices, drawChart, facts, rowsOf, shortLine, story } from './ui/coach.js';
import { playMany } from './engine/many.js';
import { addRound, kindOf, newRecord, readRecord, tally } from './engine/record.js';
import { chipSound, hush, knocksIn, setSound, shakeSound, wake, winSound } from './ui/sound.js';
import { createFlat } from './scene/flat.js';

const $ = id => document.getElementById(id), KEY = 'sic-bo';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = load(), own = R.unpack(saved);                  // own = your chips and bets
let game = own;                                              // what the table plays with: your own chips, or practice chips in the lesson
let asked = 'small';                                         // the bet the coach talks about: the last box you tapped
let lesson = null;                                           // { step, done, chip } while the lesson runs
let all = saved.all === true, learned = saved.learned === true;   // all = every bet is shown, not only the Main tab
let chip = R.CHIPS.includes(saved.chip) ? saved.chip : 5, tab = 'main', shake = saved.shake === 'calm' ? 'calm' : 'full';
let dice = Array.isArray(saved.dice) && saved.dice.length === 3 && saved.dice.every(d => [1, 2, 3, 4, 5, 6].includes(d)) ? saved.dice : [2, 5, 6];
let phase = 'bet', result = null, view = null;                // view = what the table shows while the dice are still in the air
if (!all) {                                                  // an older save can hold bets on boxes that are hidden now: give those chips back
  const shown = b => Object.fromEntries(Object.entries(b).filter(([id]) => groupOf(id) === 'main')), left = shown(own.bets); own.parts += (R.staked(own.bets) - R.staked(left)) * R.PARTS; own.bets = left; own.last = shown(own.last);
}
let record = readRecord(saved.record, R.worth(own), isBet), sound = saved.sound === true;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...R.pack(own), chip: lesson ? lesson.chip : chip, shake, dice, all, learned, sound, record })); } catch { /* private window: play on without saving */ } };
const noTabs = matchMedia('(min-width: 1000px) and (min-height: 521px)');   // the same line as in app.css
const quiet = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => shake === 'calm' || quiet.matches;
const chips = n => `${n.toLocaleString('en-US')} chip${n === 1 ? '' : 's'}`;

// ---------- the stage: 3D if it can, flat dice if not ----------
let dome = null, shakes = null, ready = null; const flat = createFlat($('flat'));
flat.show(dice); $('flat').hidden = false;
const stage = Promise.all([import('./scene/dome.js'), import('./scene/shake.js')]).then(([d, s]) => {
  const made = d.createDome($('dome')); made.set(s.resting(dice), false); dome = made; shakes = s; document.body.classList.add('has3d'); $('flat').hidden = true; if (phase !== 'rolling') plan();
}).catch(() => { dome = null; });
let pose = null;                                              // where the dice lie now
function plan() {                                             // works out the next shake ahead of time, when nothing else is going on
  if (!dome || ready || calm() || phase === 'rolling') return; pose ||= shakes.resting(dice); dome.set(pose, phase === 'paid');
  setTimeout(() => { if (!ready && dome) ready = shakes.rehearse(pose); }, 900);
}
async function show(numbers) {
  if (dome) {
    pose ||= shakes.resting(dice);
    const run = calm() ? null : ready || shakes.rehearse(pose); ready = null;
    if (!run) { pose = shakes.resting(numbers); dome.set(pose, true); return; }
    const frames = shakes.land(run.frames, numbers); pose = frames.at(-1); if (sound) shakeSound(knocksIn(frames, shakes.FPS)); await dome.play(frames); return;
  }
  if (calm()) flat.show(numbers); else { if (sound) shakeSound(Array.from({ length: 22 }, (_, i) => ({ at: i * .075, loud: .5 }))); await flat.play(numbers); }
}

// ---------- drawing ----------
const say = html => { if (lesson) $('lessonText').innerHTML = `<p>${html}</p>`; else $('msg').innerHTML = html.startsWith('<span') ? html : `<span>${html}</span>`; };
function draw() {
  dim();
  const locked = phase === 'rolling', v = view || { parts: game.parts, bets: phase === 'paid' && result ? result.bets : game.bets }, down = R.staked(v.bets);
  drawBoard({ table: game.table, bets: v.bets, tab, result: phase === 'paid' ? result : null, locked });
  $('hand').textContent = holdText(v.parts); $('hand').classList.toggle('long', $('hand').textContent.length > 6); $('bet').textContent = (phase === 'paid' ? 0 : down).toLocaleString('en-US'); $('tableName').textContent = TABLES[game.table].name;
  for (const b of $('chips').children) b.setAttribute('aria-pressed', +b.dataset.chip === chip);
  const can = R.staked(game.last) > 0 && R.staked(game.last) <= R.inHand(game) + R.staked(game.bets);
  $('undo').disabled = locked || !game.undo.length; $('clear').disabled = locked || !R.staked(game.bets); $('same').disabled = locked || !can;
  const again = phase === 'paid' && !R.staked(game.bets) && can; $('roll').textContent = locked ? 'Skip' : R.isBroke(game) ? 'Free chips' : again ? 'Roll again' : 'Roll';
  $('roll').classList.toggle('wait', !locked && !R.isBroke(game) && !again && !R.staked(game.bets)); document.body.dataset.phase = phase;
  $('teach').hidden = !!lesson || learned || (all && record.rounds >= 10); $('openCoach').hidden = !!lesson; $('coachLine').textContent = $('teach').hidden ? shortLine(asked, game.table) : ''; $('showAll').hidden = all || !!lesson; $('tabs').hidden = !all || !!lesson;
  document.body.classList.toggle('simple', !all || !!lesson); document.body.classList.toggle('learning', !!lesson); $('purseName').textContent = lesson ? 'Practice' : 'Chips';
  drawLesson(); drawPast();
}
noTabs.addEventListener('change', () => { if (lesson && phase === 'bet') hello(); });   // the lesson's words follow a turned tablet
function hello() { if (lesson) say(R.staked(game.bets) ? 'Your chips are down. Now press <b>Roll</b>.' : words(STEPS[lesson.step].text, game.table, noTabs.matches)); else say(R.isBroke(game) ? '<b>Out of chips.</b> Press <b>Free chips</b> for 1,000 more.' : R.staked(game.bets) ? 'Your bets are down. Press <b>Roll</b>.' : `To bet, ${where()}.`); }
// Shows where a chip can go: says it, and makes those boxes glow for a moment.
const where = () => (lesson ? 'tap a <b>bright box</b>' : tab === 'main' || $('tabs').offsetParent === null ? 'tap the box <b>Small</b> or <b>Big</b>' : 'tap any <b>box</b>');
let hintTimer = 0;
function dim() { clearTimeout(hintTimer); for (const b of document.querySelectorAll('.hint')) b.classList.remove('hint'); }
function hint(text) {
  say(text); if (lesson) return;                              // in the lesson the boxes are already bright
  const boxes = document.querySelectorAll(tab === 'main' || $('tabs').offsetParent === null ? '.halves .spot' : '.panel.on .spot');
  dim(); void document.body.offsetWidth; for (const b of boxes) b.classList.add('hint'); hintTimer = setTimeout(dim, 2400);
}
function tooBig() { const left = R.inHand(game); say(left ? `You have ${chips(left)} left. <b>Pick a smaller chip.</b>` : 'All your chips are down. Press <b>Roll</b>.'); }
function fresh() { if (phase === 'paid') { phase = 'bet'; result = null; } }

function fly(id, spot) {                                      // the chip slides from your row to the spot
  if (calm() || !spot.animate) return; const a = (lesson ? $('bet') : $('chips').querySelector(`[data-chip="${chip}"]`)).getBoundingClientRect(), pile = spot.querySelector('.pile'); if (!pile) return; const b = pile.getBoundingClientRect();
  const c = document.createElement('div'); c.className = 'flying'; c.innerHTML = chipPic(chip); document.body.append(c);
  const x = b.left + b.width / 2 - 22, y = b.top + b.height / 2 - 22; pile.style.opacity = 0;
  c.animate([{ transform: `translate(${a.left + a.width / 2 - 22}px, ${a.top}px) scale(1.1)` }, { transform: `translate(${(a.left + x) / 2}px, ${Math.min(a.top, y) - 26}px) scale(1.2) rotate(120deg)`, offset: .55 }, { transform: `translate(${x}px, ${y}px) scale(.72) rotate(200deg)` }], { duration: 260, easing: 'cubic-bezier(.3,.6,.4,1)' }).onfinish = () => { c.remove(); pile.style.opacity = ''; };
}

// ---------- playing ----------
const pressNext = () => (lesson.step ? 'Press <b>Start playing</b>. Then you can bet and roll.' : 'First press <b>Next</b>. Then you get to bet and roll.');
function tapSpot(id, spot) {
  if (phase === 'rolling') return;
  if (R.isBroke(game)) { fresh(); draw(); hello(); return; }
  if (lesson && performance.now() - lesson.since < 450) return;   // the second half of a double tap on Next
  if (lesson && !STEPS[lesson.step].boxes?.includes(id)) { say(!STEPS[lesson.step].boxes ? pressNext() : lesson.done ? 'Press <b>Next</b>, or tap one of the clear boxes to try again.' : 'Not that one yet. Tap a <b>bright box</b>.'); return; }
  fresh(); if (!lesson) asked = id; const no = R.place(game, id, chip);
  if (no === 'chips') tooBig();
  else if (no === 'limit') say(`${bet(id).name} is full: ${chips(R.SPOT_LIMIT)} at most in one box.`);
  else if (lesson) say(`You put ${chips(game.bets[id])} on <b>${bet(id).name}</b>. Now press <b>Roll</b>.`);
  else say(`${chips(game.bets[id])} on <b>${bet(id).name}</b>, pays ${paysText(game.table, bet(id))}. Now press <b>Roll</b>, or bet more.`);
  save(); draw(); if (!no) { chipSound(); fly(id, spot); }
}
async function roll() {
  wake(); if (performance.now() - began < 450) return;                // a double tap on Roll is not a Skip, and one on Skip is not a new roll
  if (phase === 'rolling') { skipped = true; hush(); dome?.skip(); flat.skip(); return; }
  if (R.isBroke(game)) { R.rebuy(game); if (!lesson) record.refills++; fresh(); save(); draw(); say('Here are <b>1,000 free chips</b>. Good luck!'); return; }
  if (lesson && !STEPS[lesson.step].boxes) { say(pressNext()); return; }
  if (!R.staked(game.bets)) { if (phase !== 'paid' || R.same(game)) { fresh(); draw(); if (!lesson && chip > R.inHand(game)) tooBig(); else hint(`No chips down yet. First, ${where()}.`); return; } }
  fresh(); phase = 'rolling'; skipped = false; began = performance.now(); if ($('stage').getBoundingClientRect().top < 0) scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); view = { parts: game.parts, bets: game.bets }; draw(); say('Asking the quantum generator…');
  const got = await quantumRoll();                            // the roll is fixed and paid here, before anything moves
  const bets = game.bets, r = R.settle(game, got.dice), from = dice; dice = got.dice; if (!lesson) addRound(record, r, own.parts); save();
  say('The dice are shaking…');
  try { if (skipped) await showNow(got.dice); else await show(got.dice); } catch (e) { console.error(e); dome = null; document.body.classList.remove('has3d'); $('flat').hidden = false; flat.show(got.dice); }
  phase = 'paid'; if (lesson) lesson.done = true; began = performance.now(); view = null; result = { bets, lit: new Set(R.winners(got.dice)), wins: new Map(r.wins.map(w => [w.id, w.win])) };
  $('sourceText').textContent = got.source === 'quantum' ? 'Rolled with quantum random numbers.' : 'The quantum generator is offline, so your browser rolled the dice.';
  draw(); if (r.net > 0) winSound(r.net >= 10 * r.staked * R.PARTS); if (lesson) $('lessonText').innerHTML = `${outcome(r)}<p>${words(STEPS[lesson.step].after, game.table)}</p>`; else say(outcome(r)); window.labTrack?.('roll'); plan(); unlock(); if (wanted) { wanted = false; startLesson(); say(`Your own roll first: ${netText(r)}. Now the lesson.<br>${words(STEPS[0].text, game.table)}`); }
}
let skipped = false, began = -1e9, ended = -1e9;               // ended = when the lesson closed: the second half of a double tap there does nothing
async function showNow(numbers) { ready = null; if (dome) { pose = shakes.resting(numbers); dome.set(pose, true); } else flat.show(numbers); }
const netText = r => (r.net > 0 ? `You won ${chipText(r.net)}` : r.net < 0 ? `You lost ${chipText(-r.net)}` : 'You broke even');
function outcome(r) {
  const net = netText(r);
  return `<span class="rolled"><span class="mini" role="img" aria-label="${r.dice.join(', ')}">${r.dice.map(n => die(n)).join('')}</span></span><span class="net ${r.net > 0 ? 'up' : ''}">${R.isBroke(game) ? 'Out of chips. Press Free chips.' : net}</span><span class="why">${why(r.dice, Object.keys(game.last))}</span>`;
}
const act = (fn, text) => () => { if (phase === 'rolling') return; fresh(); const no = fn(game); save(); draw(); if (!no && text) say(text()); else hello(); };

// ---------- the lesson ----------
function drawLesson() {                                       // the card, its buttons, and which boxes are bright
  $('lesson').hidden = !lesson; $('msg').hidden = !!lesson; const boxes = lesson ? STEPS[lesson.step].boxes || [] : null;
  for (const s of document.querySelectorAll('.spot')) { const here = boxes?.includes(s.dataset.bet); s.classList.toggle('here', !!here && phase === 'bet' && !R.staked(game.bets)); s.classList.toggle('off', !!boxes && !here); }
  $('roll').classList.toggle('call', !!lesson && phase === 'bet' && R.staked(game.bets) > 0); if (!lesson) return;
  const last = lesson.step === STEPS.length - 1; $('lessonStep').textContent = `Step ${lesson.step + 1} of ${STEPS.length} · practice chips`;
  $('lessonNext').hidden = phase === 'rolling' || !(lesson.done || !boxes.length); $('lessonNext').textContent = last ? 'Start playing' : 'Next'; $('lessonQuit').hidden = last; $('lessonQuit').disabled = phase === 'rolling';
}
function goTo(step) {
  lesson.step = step; lesson.done = false; lesson.since = performance.now(); fresh(); R.clear(game); game.undo = []; game.last = {}; if (R.inHand(game) < 100) R.rebuy(game);
  tab = STEPS[step].tab; draw(); hello(); $('lesson').focus({ preventScroll: true });
  const low = Math.max(0, ...[...document.querySelectorAll('.here')].map(b => b.getBoundingClientRect().bottom)) + scrollY + 10 - $('bar').getBoundingClientRect().top;   // on a small screen, move down just enough to see the bright boxes
  scrollTo({ top: getComputedStyle($('bar')).position === 'static' ? 0 : Math.max(0, Math.min(low, $('lesson').getBoundingClientRect().top + scrollY - 6)), behavior: calm() ? 'auto' : 'smooth' });
}
let wanted = false;                                           // Teach me was pressed in mid-roll
function startLesson() {
  if (lesson) return; if (phase === 'rolling') { wanted = skipped = true; hush(); dome?.skip(); flat.skip(); return; }   // let the roll finish first
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  fresh(); lesson = { step: 0, done: false, chip }; chip = 5; game = R.newGame(own.table); goTo(0); unlock(); window.labTrack?.('learn');
}
function endLesson() {                                        // back to your own chips, just as you left them
  if (phase === 'rolling' || !lesson) return; fresh(); chip = lesson.chip; lesson = null; ended = performance.now(); game = own; all = learned = true; tab = 'main'; save(); draw(); unlock(); hello(); scrollTo({ top: 0 });
}
document.addEventListener('click', e => { if (e.target.closest('[data-teach]')) { document.querySelector('.lab-x')?.click(); startLesson(); } });   // the button in "What's happening?"
document.addEventListener('click', e => { if (performance.now() - ended < 450) { e.stopPropagation(); e.preventDefault(); } }, true);   // whatever slid under the finger when the lesson closed
$('teach').onclick = startLesson; $('teachAgain').onclick = () => { $('rules').close(); startLesson(); }; $('lessonQuit').onclick = endLesson;
$('lessonNext').onclick = () => { if (phase === 'rolling' || performance.now() - lesson.since < 450) return; if (lesson.step === STEPS.length - 1) endLesson(); else goTo(lesson.step + 1); };
$('showAll').onclick = () => { all = true; save(); draw(); hello(); $('tab-main').focus({ preventScroll: true }); };

// ---------- the last rolls, and scores ----------
const NAME = { small: 'Small', big: 'Big', triple: 'Triple' }, sum = d => d[0] + d[1] + d[2];
function drawPast() {                                         // not while the dice are in the air: that would give the roll away
  if (phase === 'rolling') return; $('past').hidden = !!lesson || !record.rolls.length;
  $('pastRolls').innerHTML = record.rolls.slice(-8).reverse().map(d => `<li class="${kindOf(d)}"><b>${sum(d)}</b><span>${NAME[kindOf(d)]}</span></li>`).join('');
}
function drawScores() {
  const r = record, n = r.rolls.length, t = tally(r.rolls), tile = (a, b, c = '') => `<div><dt>${a}</dt><dd>${b}${c && `<span>${c}</span>`}</dd></div>`;
  $('tiles').innerHTML = tile('Rounds played', r.rounds.toLocaleString('en-US')) + tile('Rounds won', r.rounds ? `${Math.round(100 * r.won / r.rounds)}%` : '0%', `${r.won.toLocaleString('en-US')} of ${r.rounds.toLocaleString('en-US')}`)
    + tile('Biggest win', holdText(r.bestWin), r.bestOn && `${r.bestBets > 1 ? 'mostly' : 'won'} on ${bet(r.bestOn).name}`) + tile('Most chips', holdText(r.most)) + tile('Longest winning run', r.bestStreak, r.bestStreak === 1 ? 'round' : 'rounds') + tile('Free refills', r.refills);
  $('tallyTitle').textContent = n ? `Your last ${n === 1 ? 'roll' : `${n} rolls`}` : 'No rolls yet'; const odds = { small: 105 / 216, big: 105 / 216, triple: 6 / 216 }, most = Math.max(...Object.values(t), .55 * n, 1);
  $('tally').innerHTML = n ? Object.keys(t).map(k => `<div class="bar-row"><span>${NAME[k]}</span><span class="track"><i style="width:${100 * t[k] / most}%"></i><u style="left:${100 * odds[k] * n / most}%"></u></span><b>${t[k]}</b></div>`).join('') + '<p class="keys"><span class="key"><i class="solid"></i>What you rolled</span><span class="key"><u></u>What the odds expect</span></p>' : '';
  $('log').innerHTML = [...r.rolls].reverse().map(d => `<li><span class="mini" role="img" aria-label="${d.join(', ')}">${d.map(x => die(x)).join('')}</span><b>${sum(d)}</b> ${NAME[kindOf(d)]}</li>`).join(''); $('wipe').disabled = !r.rounds || phase === 'rolling';
}
$('openScores').onclick = () => { if (phase === 'rolling') return; $('wipeNote').textContent = ''; $('wipe').textContent = 'Clear my rolls and scores'; delete $('wipe').dataset.sure; drawScores(); $('scores').showModal(); };
$('wipe').onclick = () => {                                   // asks once more, on the same button
  if (!$('wipe').dataset.sure) { $('wipe').dataset.sure = performance.now(); $('wipe').textContent = 'Really clear them? Tap again'; return; }
  if (performance.now() - $('wipe').dataset.sure < 700) return;  // a double tap is not an answer
  record = newRecord(R.worth(own)); delete $('wipe').dataset.sure; $('wipe').textContent = 'Clear my rolls and scores'; save(); drawScores(); draw(); $('wipeNote').textContent = 'Cleared. Your chips are still yours.';
};
$('scores').addEventListener('close', () => { if ($('past').hidden) $('roll').focus({ preventScroll: true }); });

// ---------- the coach ----------
let stake = 5, ran = null;                                    // ran = the last 10,000 rounds, to draw again if the screen turns
function drawCoach() {
  const f = facts(asked, game.table); $('coachBet').value = asked;
  $('facts').innerHTML = [['It wins', f.chance], [`${TABLES[game.table].name} pays`, f.pays], ['A fair table would pay', f.fair], ['The house keeps', f.house]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('') + `<div class="verdict"><dt>In short</dt><dd>${f.verdict}</dd></div>`;
  $('stakes').innerHTML = R.CHIPS.map(v => `<button type="button" data-stake="${v}" aria-pressed="${v === stake}">${v} chip${v === 1 ? '' : 's'}</button>`).join('');
}
const forget = () => { ran = null; $('many').hidden = true; $('runMany').textContent = 'Play 10,000 rounds'; };
$('coachBet').innerHTML = betChoices(); $('coachBet').onchange = () => { asked = $('coachBet').value; forget(); drawCoach(); draw(); };
$('openCoach').onclick = () => { stake = chip; forget(); drawCoach(); $('coach').showModal(); window.labTrack?.('coach'); };
$('stakes').addEventListener('click', e => { const b = e.target.closest('[data-stake]'); if (!b) return; stake = +b.dataset.stake; forget(); drawCoach(); $('stakes').querySelector(`[data-stake="${stake}"]`).focus(); });
$('runMany').onclick = () => {
  const how = { id: asked, chips: stake, table: game.table }; ran = [playMany(how), how]; $('many').hidden = false; $('manyStory').innerHTML = story(...ran); $('manyRows').innerHTML = rowsOf(ran[0]); drawChart($('chart'), ...ran);
  $('runMany').textContent = 'Play 10,000 more'; $(innerHeight < 520 ? 'chart' : 'runMany').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); window.labTrack?.('simulate');
};
addEventListener('resize', () => { if (ran && $('coach').open) drawChart($('chart'), ...ran); });

// ---------- setting up the page ----------
buildBoard($('tabs'), $('panels'), tapSpot, t => { tab = t; draw(); if (phase === 'bet' && !R.staked(game.bets)) hello(); });
$('chips').innerHTML = R.CHIPS.map(v => `<button type="button" data-chip="${v}" aria-label="${v} chip">${chipPic(v)}</button>`).join('');
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-chip]'); if (!b) return; chip = +b.dataset.chip; save(); draw(); if (phase !== 'bet' || R.isBroke(game)) return;   // after a roll the result stays
  if (chip > R.inHand(game)) tooBig(); else if (R.staked(game.bets)) say(`You hold a <b>${chip}</b> chip. Tap a box to bet more, or press <b>Roll</b>.`); else hint(`You hold a <b>${chip}</b> chip. Now ${where()}.`); });
$('stage').addEventListener('click', () => { if (phase !== 'bet' || R.isBroke(game)) return; if (R.staked(game.bets)) hello(); else if (lesson && !STEPS[lesson.step].boxes) say(`This is where the dice roll. ${pressNext()}`); else hint(`This is where the dice roll. To bet, ${where()}.`); });
$('undo').onclick = act(R.undo); $('clear').onclick = act(R.clear, () => 'The table is clear.'); $('same').onclick = act(R.same, () => `Same bets again: ${chips(R.staked(game.bets))}. Press <b>Roll</b>.`); $('roll').onclick = roll;

const WHAT = { small: ['Small', 'The total is 4 to 10, but not a triple'], big: ['Big', 'The total is 11 to 17, but not a triple'], n1: ['One number', 'It shows on one, two or three dice'], s4: ['Total', 'The exact total of the three dice'], p12: ['Two dice', 'Both of these numbers show'], d1: ['Double', 'At least two dice show this number'], t1: ['Triple', 'All three dice show this number'], any: ['Any triple', 'All three dice are alike, any number'] };
function drawRules() { $('edges').innerHTML = where3and18(game.table, lesson ? 'lesson' : noTabs.matches ? (all ? 'full' : 'button') : all ? 'tabs' : 'tabsButton'); $('teachAgain').disabled = phase === 'rolling' || !!lesson; $('betList').innerHTML = Object.entries(WHAT).map(([id, [name, when]]) => `<div><dt>${name}</dt><dd>${when}. <b>Pays ${id === 's4' ? `${paysText(game.table, bet('s10'))} to ${paysText(game.table, bet('s4'))}` : paysText(game.table, bet(id))}</b></dd></div>`).join(''); }
function drawSetup() {
  $('tables').innerHTML = Object.values(TABLES).map(t => `<button type="button" data-table="${t.id}" aria-pressed="${t.id === game.table}"><b>${t.name}</b><span>${t.note}</span></button>`).join('');
  $('shakes').innerHTML = [['full', 'Full shake', 'The dice tumble under the dome.'], ['calm', 'Calm', 'No shaking: the dice are just there.']].map(([id, n, t]) => `<button type="button" data-shake="${id}" aria-pressed="${id === (calm() ? 'calm' : 'full')}"><b>${n}</b><span>${t}</span></button>`).join('');
  $('sounds').innerHTML = [[false, 'Off', 'Quiet. This is how it starts.'], [true, 'On', 'Dice, chips, and a chime when you win.']].map(([v, n, t]) => `<button type="button" data-sound="${v}" aria-pressed="${v === sound}"><b>${n}</b><span>${t}</span></button>`).join('');
  $('setupNote').textContent = [quiet.matches && 'Your device asks for less motion, so the shake stays calm.', lesson && 'You can change the pay table and your chips after the lesson.'].filter(Boolean).join(' '); unlock();
}
function unlock() { const no = phase === 'rolling' || !!lesson; $('rebuy').disabled = no; for (const b of $('tables').children) b.disabled = no; $('teachAgain').disabled = no; }   // not in mid-roll, not in the lesson
$('openRules').onclick = () => { drawRules(); $('rules').showModal(); }; $('openSetup').onclick = () => { drawSetup(); $('setup').showModal(); };
$('setup').addEventListener('click', e => {
  const t = e.target.closest('[data-table]'), s = e.target.closest('[data-shake]'), q = e.target.closest('[data-sound]');
  if (q) { sound = q.dataset.sound === 'true'; setSound(sound); save(); drawSetup(); if (sound) chipSound(); $('sounds').querySelector(`[data-sound="${sound}"]`).focus(); return; }
  if (t && phase !== 'rolling' && !lesson) { game.table = t.dataset.table; fresh(); hello(); } else if (s && !quiet.matches) { shake = s.dataset.shake; ready = null; plan(); }
  else if (e.target.id === 'rebuy' && phase !== 'rolling' && !lesson) { R.rebuy(game); record.refills++; fresh(); hello(); save(); draw(); $('setupNote').textContent = 'Done. You have 1,000 chips.'; return; } else return;
  save(); draw(); drawSetup(); $('setup').querySelector(t ? `[data-table="${t.dataset.table}"]` : `[data-shake="${s.dataset.shake}"]`)?.focus();
});
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target.closest('[data-close]')) return d.close(); if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close(); });
setSound(sound); draw(); hello();
window.__sicbo = { get record() { return record; }, get game() { return game; }, own, stage, get lesson() { return lesson; }, get phase() { return phase; }, get kind() { return dome ? '3d' : 'flat'; } };   // for the tests
