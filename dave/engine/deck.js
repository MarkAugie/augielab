// Cards, the quantum shuffle and card names. No screen code here.
// A card is { r, s, id }: r = 2..14 (11 Jack, 12 Queen, 13 King, 14 Ace), s = 0..3, id = 0..51.
// Suits are listed high to low (spades, hearts, diamonds, clubs): that order settles two pairs of natural 7s.
// The hidden \uFE0E mark asks phones to draw a plain suit sign, not a picture (emoji).
export const SUITS = ['♠\uFE0E', '♥\uFE0E', '♦\uFE0E', '♣\uFE0E'];
export const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
const LETTERS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const WORDS = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };

export const DECK = [];
for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) DECK.push(Object.freeze({ r, s, id: s * 13 + r - 2 }));
Object.freeze(DECK);

export const rankName = r => LETTERS[r] || String(r);                     // 'K', '10'
export const rankWord = r => WORDS[r] || String(r);                       // 'King', '10'
export const rankPlural = r => (WORDS[r] || String(r)) + 's';             // 'Kings', '10s'
export const cardName = c => rankName(c.r) + SUITS[c.s];                  // 'K♦'
export const cardWords = c => `${rankWord(c.r)} of ${SUIT_NAMES[c.s]}`;   // 'King of diamonds'

// '7' or 'K' -> 7 or 13. Throws on anything else, so a typo in a recipe is noticed.
export function parseRank(text) {
  const t = String(text).toUpperCase();
  const r = { J: 11, Q: 12, K: 13, A: 14, T: 10 }[t] || (/^([2-9]|10)$/.test(t) ? Number(t) : 0);
  if (!r) throw new Error(`Not a card rank: ${text}`);
  return r;
}
// 'KD' or '10H' -> the card
export function parseCard(text) {
  const t = String(text).toUpperCase(), s = 'SHDC'.indexOf(t.slice(-1));
  if (t.length < 2 || s < 0) throw new Error(`Not a card: ${text}`);
  return DECK[s * 13 + parseRank(t.slice(0, -1)) - 2];
}

// ---------- shuffling ----------
function browserByte() { const a = new Uint8Array(1); globalThis.crypto.getRandomValues(a); return a[0]; }

// Fisher-Yates. nextByte gives 0..255. Bytes that would favour some cards are thrown away, so every order is equally likely.
export function shuffle(nextByte = browserByte) {
  const d = DECK.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const n = i + 1, limit = 256 - (256 % n);
    let b; do b = nextByte(); while (b >= limit);
    const j = b % n; [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const BYTES = 512;   // a shuffle uses about 60; 512 makes running out practically impossible
// Shuffles with quantum bytes from /api/qrng. If the stick is offline, slow or sends something odd,
// the whole shuffle uses the browser's own generator, and `source` says so.
export async function quantumShuffle({ endpoint = '/api/qrng', timeoutMs = 5000, fetcher = globalThis.fetch } = {}) {
  try {
    const res = await fetcher(`${endpoint}?n=${BYTES}`, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
    const j = await res.json(), v = j.values;
    if (!j.ok || !Array.isArray(v) || v.length < BYTES || !v.every(b => Number.isInteger(b) && b >= 0 && b <= 255)) throw new Error('bad reply');
    let i = 0;
    return { deck: shuffle(() => { if (i >= v.length) throw new Error('ran out of bytes'); return v[i++]; }), source: 'quantum' };
  } catch (e) {
    return { deck: shuffle(), source: 'browser' };
  }
}
