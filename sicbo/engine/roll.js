// Fair dice from random bytes. Quantum bytes from /api/qrng, with the browser's own generator as the backup.
function browserByte() { const a = new Uint8Array(1); globalThis.crypto.getRandomValues(a); return a[0]; }

// A byte is 0..255. 252 is the last multiple of 6, so 252..255 are thrown away: keeping them would favour 1 to 4.
export function die(nextByte = browserByte) { let b; do { b = nextByte(); if (!Number.isInteger(b) || b < 0 || b > 255) throw new Error(`Not a byte: ${b}`); } while (b >= 252); return b % 6 + 1; }
export const roll = nextByte => [die(nextByte), die(nextByte), die(nextByte)];

const BYTES = 32;   // a roll uses 3, or a few more; running out of 32 is practically impossible
// If the generator is offline, slow or sends something odd, the whole roll comes from the browser, and `source` says so.
export async function quantumRoll({ endpoint = '/api/qrng', timeoutMs = 2000, fetcher = globalThis.fetch } = {}) {
  try {
    const res = await fetcher(`${endpoint}?n=${BYTES}`, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
    const j = await res.json(), v = j.values;
    if (!j.ok || !Array.isArray(v) || v.length < BYTES || !v.every(b => Number.isInteger(b) && b >= 0 && b <= 255)) throw new Error('bad reply');
    let i = 0;
    return { dice: roll(() => { if (i >= v.length) throw new Error('ran out of bytes'); return v[i++]; }), source: 'quantum' };
  } catch (e) {
    return { dice: roll(), source: 'browser' };
  }
}
