// The shake, worked out before it is shown. No screen code here, so the tests can run it.
// Three dice are thrown around under a round dome with real physics, and every step is written down.
// The roll is already fixed by then. A die looks the same to the physics whichever number is on which side,
// so each die is given one extra turn while it is in the air, and that brings the rolled number up on top.
import { Body, Box, ContactMaterial, Material, Plane, Quaternion, Vec3, World } from '../vendor/cannon-es.min.js';

export const FPS = 120, FLOOR_R = 2.35, DOME_H = 3.5;
const KICKS = [0, .62, 1.2], TURN = .5;              // when the floor thumps (seconds), and how long the extra turn takes
// Which way each number faces on a die: 1 up, 2 front, 3 right. Opposite sides add up to 7.
export const FACE = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] };

// ---------- turning ----------  a turn is a quaternion [x, y, z, w]
export const mul = ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g];
const inv = ([x, y, z, w]) => [-x, -y, -z, w];
export const spin = (q, [x, y, z]) => mul(mul(q, [x, y, z, 0]), inv(q)).slice(0, 3);
export function between(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.min(1, d * s);
  const o = Math.acos(d), k = Math.sin(o), p = k < 1e-6 ? 1 - t : Math.sin((1 - t) * o) / k, r = (k < 1e-6 ? t : Math.sin(t * o) / k) * s;
  const q = a.map((v, i) => v * p + b[i] * r), l = Math.hypot(...q); return q.map(v => v / l);
}
const about = (axis, a) => { const s = Math.sin(a / 2), l = Math.hypot(...axis); return [...axis.map(v => v / l * s), Math.cos(a / 2)]; };
// the number on top, and how flat the die lies (1 = perfectly)
export function topOf(q) { let top = 0, best = -2; for (const n in FACE) { const y = spin(q, FACE[n])[1]; if (y > best) { best = y; top = +n; } } return { top, flat: best }; }
// the shortest quarter turn(s) that bring side `from` to where side `to` is
function sideTurn(from, to) {
  const d = from[0] * to[0] + from[1] * to[1] + from[2] * to[2]; if (d > .5) return [0, 0, 0, 1];
  if (d < -.5) return about(from[0] ? [0, 1, 0] : [1, 0, 0], Math.PI);
  return about([from[1] * to[2] - from[2] * to[1], from[2] * to[0] - from[0] * to[2], from[0] * to[1] - from[1] * to[0]], Math.PI / 2);
}

// Three dice lying still, showing these numbers. Used for the first look at the table and as a last resort.
export function resting(dice, rnd = Math.random) {
  const a0 = rnd() * 6.28;
  return dice.map((n, i) => { const a = a0 + i * 2.094; return { p: [Math.cos(a) * 1.05, .5, Math.sin(a) * 1.05], q: mul(about([0, 1, 0], rnd() * 6.28), sideTurn(FACE[n], [0, 1, 0])) }; });
}

// ---------- the throw ----------
function attempt(start, rnd) {
  const world = new World({ gravity: new Vec3(0, -38, 0) }); world.allowSleep = false; world.solver.iterations = 14;
  const dieM = new Material(), feltM = new Material(), glassM = new Material();
  world.addContactMaterial(new ContactMaterial(dieM, feltM, { friction: .38, restitution: .34 }));
  world.addContactMaterial(new ContactMaterial(dieM, glassM, { friction: .04, restitution: .5 }));
  world.addContactMaterial(new ContactMaterial(dieM, dieM, { friction: .12, restitution: .4 }));
  const wall = (x, y, z, nx, ny, nz, material) => { const b = new Body({ mass: 0, material, shape: new Plane() }); b.position.set(x, y, z); b.quaternion.setFromVectors(new Vec3(0, 0, 1), new Vec3(nx, ny, nz)); world.addBody(b); };
  wall(0, 0, 0, 0, 1, 0, feltM);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); wall(c * FLOOR_R, 0, s * FLOOR_R, -c, 0, -s, glassM); if (i % 2) wall(c * FLOOR_R * .8, DOME_H * .78, s * FLOOR_R * .8, -c * .64, -.77, -s * .64, glassM); }
  wall(0, DOME_H, 0, 0, -1, 0, glassM);
  const r = (a, b) => a + rnd() * (b - a);
  const dice = start.map(({ p, q }) => { const b = new Body({ mass: 1, material: dieM, shape: new Box(new Vec3(.5, .5, .5)), linearDamping: .05, angularDamping: .12 }); b.position.set(...p); b.quaternion.set(...q); world.addBody(b); return b; });
  const frames = [], snap = () => frames.push(dice.map(b => ({ p: [b.position.x, b.position.y, b.position.z], q: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w] })));
  snap(); let kick = 0, still = 0;
  for (let i = 1; i <= 4.6 * FPS; i++) {
    if (kick < KICKS.length && i >= KICKS[kick] * FPS) {
      for (const b of dice) { if (kick && b.position.y > 1.3) continue; const up = [12.5, 11.5, 9.5][kick]; b.velocity.set(-b.position.x * r(.4, 1.6) + r(-3, 3), r(up - 1.5, up + 1), -b.position.z * r(.4, 1.6) + r(-3, 3)); b.angularVelocity.set(r(-15, 15), r(-7, 7), r(-15, 15)); }
      kick++;
    }
    world.step(1 / FPS); snap();
    if (kick === KICKS.length) { still = dice.every(b => b.velocity.length() < .08 && b.angularVelocity.length() < .12) ? still + 1 : 0; if (still > 10) break; }
  }
  const end = frames.at(-1), sides = Object.values(FACE);
  const flat = still > 10 && end.every(({ p, q }) => Math.abs(p[1] - .5) < .03 && Math.hypot(p[0], p[2]) < FLOOR_R && sides.some(f => spin(q, f)[1] > .999));
  return flat ? frames : null;                       // leaning on the glass or on another die: not a fair stop, throw again
}

// Works out one shake from where the dice lie now. It doesn't know the roll: that comes in `land`.
export function rehearse(start, rnd = Math.random, tries = 25) {
  for (let i = 0; i < tries; i++) { const frames = attempt(start, rnd); if (frames) return { frames, tries: i + 1 }; }
  return null;
}

// Turns a rehearsed shake into the real one: at every step each die gets its extra turn, and it ends on `dice`.
export function land(frames, dice) {
  const last = frames.at(-1), n = frames.length, settle = .12 * FPS;
  const extra = dice.map((d, i) => { const down = inv(last[i].q); const u = spin(down, [0, 1, 0]); return sideTurn(FACE[d], u.map(Math.round)); });
  // the physics stops a hair off flat: ease into exactly flat over the last steps
  const end = last.map(({ p, q }, i) => { const f = mul(q, extra[i]), up = spin(f, FACE[dice[i]]), fix = [up[2], 0, -up[0]], l = Math.hypot(...fix), a = Math.asin(Math.min(1, l)); return { p: [p[0], .5, p[2]], q: l > 1e-9 ? mul(about([-fix[0], 0, -fix[2]], a), f) : f }; });
  return frames.map((f, k) => f.map(({ p, q }, i) => {
    const t = Math.min(1, k / (TURN * FPS)), turned = mul(q, between([0, 0, 0, 1], extra[i], t * t * (3 - 2 * t))), e = Math.max(0, (k - (n - 1 - settle)) / settle);
    return e ? { p: p.map((v, j) => v + (end[i].p[j] - v) * e), q: between(turned, end[i].q, e) } : { p, q: turned };
  }));
}
export const thumps = KICKS;
