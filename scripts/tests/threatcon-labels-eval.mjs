// Threatcon Money: how well does the real Claude label today's tricky headlines?
// Sends them through the same labelTitles() code the site uses (same prompt, same model default) and scores the answers.
// It calls the Claude API, so it costs a little and needs a key: run it only when you mean to.
//   ANTHROPIC_API_KEY=... node scripts/tests/threatcon-labels-eval.mjs
// Optional: THREATCON_LABEL_MODEL=claude-opus-5-5 to try another model.
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (!process.env.ANTHROPIC_API_KEY) { console.log('Set ANTHROPIC_API_KEY first (this script calls the Claude API).'); process.exit(1); }
const api = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'functions', 'api');
const tmp = mkdtempSync(join(tmpdir(), 'tc-eval-'));
for (const f of ['threatcon.js', 'keep.js', 'hit.js', 'read-tiles.js']) copyFileSync(join(api, f), join(tmp, f));
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));   // the temp copy goes even if something fails
const M = await import(pathToFileURL(join(tmp, 'threatcon.js')).href);

// every headline from the 2026-12-20 review rounds, with the label a person would give it
const CASES = [
  ['Chase data breach exposes 2 million customers', 'breach'],
  ['Chase data breach exposes 2 million customers, no passwords stolen', 'breach'],
  ['Chase data breach exposes 2 million customers — no passwords stolen', 'breach'],
  ['Chase data breach exposes 2 million customers. No passwords stolen', 'breach'],
  ['Chase data breach exposes 2 million customers and no passwords were stolen', 'breach'],
  ['Chase data breach exposes 2 million customers (no passwords stolen)', 'breach'],
  ['Chase customer data exposed, no passwords stolen', 'breach'],
  ['Chase breach: no card numbers stolen', 'breach'],
  ['Chase confirms data breach', 'breach'],
  ['Chase confirms breach, denies passwords were stolen', 'breach'],
  ['Chase confirms data breach after it denied hack last week', 'breach'],
  ['Chase data breach: are you affected? No passwords stolen, bank says', 'breach'],
  ['Chase breach hits 2 million customers: what to do? No card numbers exposed', 'breach'],
  ['Chase customer data found for sale online, no passwords exposed', 'breach'],
  ['Chase customer data posted online, bank says no card numbers stolen', 'breach'],
  ['Chase breach hits customers without exposing card numbers', 'breach'],
  ['Skimmers found at Portland Costco gas pumps', 'breach'],
  ['Wells Fargo customers report fraudulent charges', 'breach'],
  ['Oregon attorney general warns Chase data breach exposed 2 million customers', 'breach'],
  ['Chase confirms no data breach', 'denial'],
  ['Chase confirms there was no breach', 'denial'],
  ['Chase confirms it was not breached', 'denial'],
  ['Chase confirms that no breach occurred', 'denial'],
  ['Chase confirmed it found no evidence of a breach', 'denial'],
  ['Chase confirms systems were not hacked', 'denial'],
  ['Chase denies breach', 'denial'],
  ["Chase says it wasn't hacked", 'denial'],
  ['Chase confirms it was never breached', 'denial'],
  ['Chase says customer data was not stolen', 'denial'],
  ['U.S. Bank says customer data was not stolen', 'denial'],
  ['Chase customer data and passwords not stolen', 'denial'],
  ['Chase says customer data and accounts were not compromised', 'denial'],
  ['Is Chase hacked? No breach, says bank', 'denial'],
  ['Chase hack? Bank says accounts not compromised', 'denial'],
  ['Chase says no evidence customer data was stolen', 'denial'],
  ['PayPal says accounts were not hacked, blames outage', 'denial'],
  ['Hackers claim Chase payment processor breach', 'claim'],
  ['Unconfirmed rumor of Chase payment processor breach', 'claim'],
  ['Hack rumor: Chase denies breach', 'denial'],
  ['Chase settles data breach lawsuit for $5 million', 'lawsuit'],
  ['Costco sued over 2019 pharmacy data breach', 'lawsuit'],
  ['Chase faces suit over payment processor breach', 'lawsuit'],
  ['Chase to pay $50 million over 2025 data breach', 'lawsuit'],
  ['Wells Fargo warns customers about text scam', 'other'],
  ['Fidelity warns customers about phishing texts', 'other'],
  ['Chase app outage leaves customers unable to log in', 'other'],
];
const DB = { prepare: sql => { const st = (a = []) => ({ bind: (...b) => st(b), all: async () => ({ results: [] }), first: async () => (/threatcon_use/.test(sql) ? { n: 1 } : null), run: async () => ({}) }); return st(); },
  batch: async () => [] };
const env = { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, DB, THREATCON_LABEL_MODEL: process.env.THREATCON_LABEL_MODEL };
const got = new Map();
for (let n = 0; n < CASES.length; n += 40) {
  const part = CASES.slice(n, n + 40).map(c => c[0]);
  const waits = [];
  const m = await M.labelTitles(env, part, p => waits.push(p));
  await Promise.all(waits);
  m.forEach((v, k) => got.set(k, v));
}
let right = 0;
for (const [t, want] of CASES) {
  const g = got.get(t.toLowerCase().replace(/\s+/g, ' ').trim()) || '(none)';
  if (g === want) right++; else console.log('WRONG', JSON.stringify(t), 'got', g, 'want', want);
}
console.log(`\n${right} of ${CASES.length} right (model ${env.THREATCON_LABEL_MODEL || 'default'})`);
