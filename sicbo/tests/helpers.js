// Shared by the test parts.
export function seeded(seed) {   // a random generator with a seed, so a failing test fails the same way every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let count = 0, fails = 0;
export function check(ok, what) { count++; if (!ok) { console.log('FAILED: ' + what); process.exitCode = 1; if (++fails > 15) { console.log('too many failures, stopping'); process.exit(1); } } }
export const same = (got, want, what) => check(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
export function throws(fn, what) { try { fn(); } catch (e) { count++; return; } check(false, `${what}: should have been refused`); }
export const done = text => console.log(`${count} checks. ${text}`);
