// The shuffle is fair, the quantum backup works, and hands come up as often as the maths says.
import { shuffle, quantumShuffle } from '../../dave/engine/deck.js';
import { evaluate } from '../../dave/engine/evaluate.js';
import { seeded, check, same, done } from '../helpers.js';

const rnd = seeded(42), byte = () => Math.floor(rnd() * 256);
const N = 52000, at = Array.from({ length: 52 }, () => new Uint32Array(52));
for (let i = 0; i < N; i++) shuffle(byte).forEach((c, p) => at[p][c.id]++);
// every card should land in every place about 1,000 times
let chi = 0; for (const row of at) for (const x of row) chi += (x - N / 52) ** 2 / (N / 52);
check(Math.abs(chi - 2601) < 5 * Math.sqrt(2 * 2601), `shuffle is uneven, chi-square ${chi.toFixed(0)}, about 2601 expected`);

const reply = (body, ok = true) => async () => ({ ok, json: async () => body });
const good = Array.from({ length: 512 }, byte);
const full = d => new Set(d.map(c => c.id)).size === 52;
let r = await quantumShuffle({ fetcher: reply({ ok: true, values: good }) });
check(r.source === 'quantum' && full(r.deck), 'quantum shuffle');
const again = await quantumShuffle({ fetcher: reply({ ok: true, values: good }) });
same(again.deck.map(c => c.id), r.deck.map(c => c.id), 'the quantum bytes really decide the order');
const bad = {
  offline: reply({ ok: false }), 'no network': async () => { throw new Error('down'); }, 'too few bytes': reply({ ok: true, values: [1, 2] }),
  'odd values': reply({ ok: true, values: good.map(() => 300) }), 'not numbers': reply({ ok: true, values: good.map(() => 'x') }),
  'all thrown away': reply({ ok: true, values: good.map(() => 255) }), 'not JSON': async () => ({ json: async () => JSON.parse('<') }),
  hangs: (_, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('timeout')))),
};
const keepAlive = setTimeout(() => {}, 5000);
for (const [what, fetcher] of Object.entries(bad)) { r = await quantumShuffle({ fetcher, timeoutMs: 50 }); check(r.source === 'browser' && full(r.deck), `backup when: ${what}`); }
clearTimeout(keepAlive);

// 7-card hands with nothing wild: the known chances, in percent
const known = [17.41, 43.82, 23.50, 4.83, 4.62, 3.03, 2.60, 0.168, 0.0311, 0], seen = Array(10).fill(0), M = 150000;
for (let i = 0; i < M; i++) seen[evaluate(shuffle(byte).slice(0, 7), () => false).cat]++;
known.forEach((p, c) => { const q = p / 100, got = seen[c] / M; check(Math.abs(got - q) <= 5 * Math.sqrt(q * (1 - q) / M) + 5e-5, `category ${c}: ${(got * 100).toFixed(2)}%, known ${p}%`); });
done(`Fair shuffle, backup shuffle, flush in 7 cards ${(seen[5] / M * 100).toFixed(2)}% (known 3.03%)`);
