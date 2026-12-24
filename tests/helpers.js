// Shared by the test parts.
import { readFileSync } from 'node:fs';
import { DECK, parseCard } from '../dave/engine/deck.js';

export const recipe = id => JSON.parse(readFileSync(new URL(`../dave/games/${id}.json`, import.meta.url)));
export const cards = text => text.trim().split(/\s+/).filter(Boolean).map(parseCard);

// A random generator with a seed, so a failing test fails the same way every time.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function mixed(rnd) { const d = DECK.slice(); for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
// A deck that deals these cards first, in this order (the engine takes cards from the end).
export function stacked(text) { const first = cards(text), ids = new Set(first.map(c => c.id)); return [...DECK.filter(c => !ids.has(c.id)), ...first.reverse()]; }

let count = 0;
export function check(ok, what) { count++; if (!ok) { console.log('FAILED: ' + what); process.exitCode = 1; if (++fails > 15) { console.log('too many failures, stopping'); process.exit(1); } } }
let fails = 0;
export const same = (got, want, what) => check(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
export function throws(fn, what) { try { fn(); } catch (e) { count++; return; } check(false, `${what}: should have been refused`); }
export const done = text => console.log(`${count} checks. ${text}`);
