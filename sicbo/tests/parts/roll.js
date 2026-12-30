// The dice are fair, and the backup works.
import { die, roll, quantumRoll } from '../../engine/roll.js';
import { seeded, check, same, throws, done } from '../helpers.js';

// every byte once: 42 of each number, and 252 to 255 are thrown away
const seen = Array(7).fill(0); for (let b = 0; b < 256; b++) { let used = 0; const d = die(() => (used++ ? 0 : b)); if (used === 1) seen[d]++; else check(b >= 252, `byte ${b} was thrown away`); }
same(seen, [0, 42, 42, 42, 42, 42, 42], 'each number from the same count of bytes');
same(roll((v => () => v.shift())([255, 0, 254, 5, 251])), [1, 6, 6], 'thrown-away bytes are skipped');
for (const x of [undefined, 3.7, -1, 256, '5']) throws(() => die(() => x), `byte ${x}`);
// all 216 rolls come up equally often, with a seeded generator and with the browser's own
const rnd = seeded(7), N = 216 * 1000;
for (const [name, byte] of [['seeded', () => Math.floor(rnd() * 256)], ['browser', undefined]]) {
  const c = new Uint32Array(216); for (let i = 0; i < N; i++) { const [a, b, d] = roll(byte); c[(a - 1) * 36 + (b - 1) * 6 + d - 1]++; }
  let chi = 0; for (const x of c) chi += (x - 1000) ** 2 / 1000; check(Math.abs(chi - 215) < 6 * Math.sqrt(430), `${name}: uneven, chi-square ${chi.toFixed(0)}, about 215 expected`);
}
const reply = body => async () => ({ json: async () => body }), good = Array.from({ length: 32 }, (_, i) => i), ok = d => d.length === 3 && d.every(x => x >= 1 && x <= 6);
same(await quantumRoll({ fetcher: reply({ ok: true, values: good }) }), { dice: [1, 2, 3], source: 'quantum' }, 'quantum bytes decide the roll');
const bad = { offline: reply({ ok: false }), 'no network': async () => { throw new Error('down'); }, 'too few bytes': reply({ ok: true, values: [1, 2, 3] }), 'odd values': reply({ ok: true, values: good.map(() => 300) }), 'not numbers': reply({ ok: true, values: good.map(() => '1') }),
  'all thrown away': reply({ ok: true, values: good.map(() => 255) }), 'not JSON': async () => ({ json: async () => JSON.parse('<') }), 'empty reply': reply(null), hangs: (_, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('timeout')))) };
const keepAlive = setTimeout(() => {}, 5000);
for (const [what, fetcher] of Object.entries(bad)) { const r = await quantumRoll({ fetcher, timeoutMs: 50 }); check(r.source === 'browser' && ok(r.dice), `backup when: ${what}`); }
clearTimeout(keepAlive);
done('Fair dice, quantum and backup.');
