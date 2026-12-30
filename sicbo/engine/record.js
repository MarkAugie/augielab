// Your last rolls and your scores. Only real rounds count, never practice ones.
export const KEEP = 100;                                       // how many rolls are remembered
const NUMBERS = ['rounds', 'won', 'bestWin', 'most', 'streak', 'bestStreak', 'refills', 'bestBets'];
export const newRecord = parts => ({ rolls: [], rounds: 0, won: 0, bestWin: 0, bestOn: '', bestBets: 0, most: parts, streak: 0, bestStreak: 0, refills: 0 });

// r = the answer from settle(), parts = the chips you hold after it. won = rounds that left you with more chips than before.
export function addRound(rec, r, parts) {
  rec.rolls.push([...r.dice]); if (rec.rolls.length > KEEP) rec.rolls.shift();
  rec.rounds++; if (r.net > 0) { rec.won++; rec.streak++; } else rec.streak = 0;
  rec.bestStreak = Math.max(rec.bestStreak, rec.streak); rec.most = Math.max(rec.most, parts);
  if (r.net > rec.bestWin) { rec.bestWin = r.net; rec.bestBets = r.wins.length; rec.bestOn = [...r.wins].sort((a, b) => b.win - a.win)[0].id; }
}
export const kindOf = dice => (dice[0] === dice[1] && dice[1] === dice[2] ? 'triple' : dice[0] + dice[1] + dice[2] <= 10 ? 'small' : 'big');
export function tally(rolls) { const t = { small: 0, big: 0, triple: 0 }; for (const d of rolls) t[kindOf(d)]++; return t; }

// Reads a saved record. Anything odd is dropped.
export function readRecord(saved, parts, isBet) {
  const rec = newRecord(parts); if (!saved || typeof saved !== 'object') return rec;
  if (Array.isArray(saved.rolls)) rec.rolls = saved.rolls.filter(d => Array.isArray(d) && d.length === 3 && d.every(n => [1, 2, 3, 4, 5, 6].includes(n))).slice(-KEEP);
  for (const k of NUMBERS) if (Number.isSafeInteger(saved[k]) && saved[k] >= 0) rec[k] = saved[k];
  if (typeof saved.bestOn === 'string' && isBet(saved.bestOn)) rec.bestOn = saved.bestOn;
  if (rec.won > rec.rounds) rec.won = rec.rounds; rec.most = Math.max(rec.most, parts); return rec;
}
