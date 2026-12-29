// The 3D dice always stop on the numbers the engine rolled, lying flat, apart, and inside the dome.
import { ROLLS } from '../../engine/odds.js';
import { FLOOR_R, FPS, DOME_H, land, rehearse, resting, topOf, spin, FACE } from '../../scene/shake.js';
import { seeded, check, same, done } from '../helpers.js';

const rnd = seeded(11), tops = d => d.map(x => topOf(x.q).top);
// the die itself: opposite sides add up to 7
for (const n of [1, 2, 3]) check(FACE[n].every((v, i) => v === -FACE[7 - n][i] || v + FACE[7 - n][i] === 0), `${n} is opposite ${7 - n}`);
for (const r of ROLLS) same(tops(resting(r, rnd)), r, `resting ${r}`);
let at = resting([1, 2, 3], rnd), tries = 0, longest = 0, most = 0, ms = 0, short = 99; const order = ROLLS.map(r => [rnd(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
for (const r of order) {
  const t0 = performance.now(), run = rehearse(at, rnd); ms += performance.now() - t0; check(run, 'a shake was found'); if (!run) continue;
  tries += run.tries; most = Math.max(most, run.tries); const f = land(run.frames, r), end = f.at(-1);
  same(tops(end), r, `lands on ${r}`); check(end.every(d => topOf(d.q).flat > 1 - 1e-6 && Math.abs(d.p[1] - .5) < 1e-6), `flat on ${r}`);
  for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) check(Math.hypot(end[i].p[0] - end[j].p[0], end[i].p[2] - end[j].p[2]) > .97, `dice apart on ${r}`);
  check(f[0].every((d, i) => d.p.every((v, k) => Math.abs(v - at[i].p[k]) < 1e-9) && Math.abs(d.q.reduce((s, v, k) => s + v * at[i].q[k], 0)) > 1 - 1e-9), 'starts where the dice were lying');
  let jump = 0, out = 0; for (let k = 1; k < f.length; k++) for (let i = 0; i < 3; i++) { jump = Math.max(jump, 2 * Math.acos(Math.min(1, Math.abs(f[k][i].q.reduce((s, v, j) => s + v * f[k - 1][i].q[j], 0))))); if (Math.hypot(f[k][i].p[0], f[k][i].p[2]) > FLOOR_R || f[k][i].p[1] > DOME_H) out++; }
  check(jump < .6, `no sudden jump on ${r}: ${jump.toFixed(2)} radians in one step`); check(!out, `inside the dome on ${r}`);
  longest = Math.max(longest, f.length / FPS); short = Math.min(short, f.length / FPS); at = end;
}
check(longest < 4.7, 'not too long');
done(`All 216 rolls land right. ${(tries / 216).toFixed(2)} tries each (most ${most}), ${short.toFixed(1)} to ${longest.toFixed(1)} s long, ${(ms / 216).toFixed(0)} ms to work out.`);
