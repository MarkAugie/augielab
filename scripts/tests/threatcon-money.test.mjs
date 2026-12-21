// Threatcon Money panel: every example headline and outlet name from the Fable review rounds of 2026-12-20,
// with the answer each should get. Made-up stories only; nothing here calls the network.
// Run from the repo folder:  node scripts/tests/threatcon-money.test.mjs
// (in WSL without Node:  "/mnt/c/Program Files/nodejs/node.exe" scripts/tests/threatcon-money.test.mjs)
// A case marked open:true is a known problem not fixed yet: it is listed as OPEN, and doesn't fail the run.
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// functions/api has no package.json, so Node can't import it as a module in place: copy it to a temp folder
const api = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'functions', 'api');
const tmp = mkdtempSync(join(tmpdir(), 'tc-test-'));
for (const f of ['threatcon.js', 'keep.js', 'hit.js', 'read-tiles.js']) copyFileSync(join(api, f), join(tmp, f));
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
const M = await import(pathToFileURL(join(tmp, 'threatcon.js')).href);

let fail = 0, pass = 0, open = 0;
const check = (got, want, label, isOpen) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else if (isOpen) open++; else fail++;
  if (!ok) console.log(isOpen ? 'OPEN' : 'FAIL', label, '| got', JSON.stringify(got), 'want', JSON.stringify(want));
};

// ---- 1. priority of one headline: 2 = breach (ticker level), 3 = denial, claim, lawsuit or other
const PRIORITY = [
  ['Chase data breach exposes 2 million customers', 2],
  ['Chase data breach exposes 2 million customers, no passwords stolen', 2],
  ['Chase data breach exposes 2 million customers — no passwords stolen', 2],
  ['Chase data breach exposes 2 million customers - no passwords stolen', 2],
  ['Chase data breach exposes 2 million customers. No passwords stolen', 2],
  ['Chase data breach exposes 2 million customers and no passwords were stolen', 2],
  ['Chase data breach exposes 2 million customers and no passwords stolen', 2],
  ['Chase data breach exposes 2 million customers (no passwords stolen)', 2],
  ['Chase customer data exposed, no passwords stolen', 2],
  ['Chase breach: no card numbers stolen', 2],
  ['Chase confirms data breach', 2],
  ['Chase confirms breach, denies passwords were stolen', 2],
  ['Chase confirms data breach after it denied hack last week', 2],
  ['Chase confirms no data breach', 3],
  ['Chase confirms there was no breach', 3],
  ['Chase confirms it was not breached', 3],
  ['Chase confirms that no breach occurred', 3],
  ['Chase confirmed it found no evidence of a breach', 3],
  ['Chase confirms systems were not hacked', 3],
  ['Chase denies breach', 3],
  ['Hack rumor: Chase denies breach', 3],
  ['Chase says customer data was not stolen', 3],
  ['Chase: "We were not hacked"', 3],
  ['U.S. Bank says customer data was not stolen', 3],
  ['Chase customer data and passwords not stolen', 3],
  ['Chase says customer data and accounts were not compromised', 3],
  ['Is Chase hacked? No breach, says bank', 3],
  ['Chase hack? Bank says accounts not compromised', 3],
  ['Chase says hack did not expose customer data', 3],
  ['Chase confirms no data breach', 3],
  ['Chase settles data breach lawsuit for $5 million', 3],
  ['Hackers claim Chase payment processor breach', 3],
  // known open (nice to have, not fixed): "no evidence" more than 3 words before the harm word; "without exposing"
  ['Chase says no evidence customer data was stolen', 3, true],
  ['Chase says there is no evidence that customer data was exposed', 3, true],
  ['Chase breach hits customers without exposing card numbers', 2, true],
];
for (const [t, want, isOpen] of PRIORITY) check(M.moneyPriority(t, ['Chase'], false), want, 'priority: ' + t, isOpen);

// ---- 2. same event? (two headlines about the same company)
const PAIRS = [
  // identical and paraphrased stories merge
  ['Chase confirms data breach', 'Chase confirms data breach', ['Chase'], true],
  ['Chase Bank breach exposed customers', 'Chase Bank breach exposed customers', ['Chase'], true],
  ['Chase confirms data breach', 'Chase confirms data breach affecting customers', ['Chase'], true],
  ['Chase confirms data breach', 'Chase confirms data breach, customers warned', ['Chase'], true],
  ['Wells Fargo warns customers', 'Wells Fargo warns customers about text scam', ['Wells Fargo'], true],
  ['Fidelity warns customers about phishing texts', 'Fidelity alerts customers to phishing texts', ['Fidelity'], true],
  ['Equifax breach affects 147 million Americans', 'Equifax data breach: 147 million Americans affected', ['Equifax'], true],
  ['Capital One hack exposes 100 million credit applications', 'Capital One: hacker accessed 100 million credit applications', ['Capital One'], true],
  ['Wells Fargo customers report fraudulent charges', 'Wells Fargo customers see fraudulent charges on cards', ['Wells Fargo'], true],
  ['Chase data breach exposes 2 million customers', 'Chase data breach exposes 2 million customers, no passwords stolen', ['Chase'], true],
  ['Chase data breach exposes 2 million customers — no passwords stolen', 'Chase data breach exposes 2 million customers, no passwords stolen', ['Chase'], true],
  ['Chase data breach exposes 2 million customers', 'Chase breach: 2 million customers not told hack exposed card numbers', ['Chase'], true],
  ['Chase data breach exposes 2 million customers', 'Oregon attorney general warns Chase data breach exposed 2 million customers', ['Chase'], true],
  ['Attorney general warns Chase cardholders after breach of payment processor', 'Chase warns cardholders after breach of payment processor', ['Chase'], true],
  ['Chase settles data breach lawsuit for $5 million', 'Chase agrees to settle data breach lawsuit for $5 million', ['Chase'], true],
  ['Skimmers found at Portland Costco gas pumps', 'Portland police find card skimmers on Costco gas pumps', ['Costco'], true],
  ['Skimmers found at Portland Costco gas pumps', 'Card skimmers discovered on Costco gas pumps', ['Costco'], true],
  ['Skimmers found at Portland Costco gas pumps', 'Card skimmers found at Oregon Costco gas pumps, police say', ['Costco'], true],
  ['Skimmers found at Seattle Costco gas pumps', 'Skimmers found at Washington Costco gas pumps', ['Costco'], true],
  ['Wells Fargo breach exposes card numbers', 'Wells Fargo breach exposes card numbers, Washington Post reports', ['Wells Fargo'], true],
  ['Seattle Times investigation: skimmers found at Costco gas pumps', 'Skimmers found at Tacoma Costco gas pumps', ['Costco'], true],
  ['Bend the rules: Costco skimmers found at gas pumps', 'Skimmers found at Salem Costco gas pumps', ['Costco'], true],
  // a denial, claim, rumour or lawsuit is never the same event as the breach
  ['Chase confirms data breach', 'Chase confirms no data breach', ['Chase'], false],
  ['Chase confirms there was no breach of customer card numbers', 'Chase breach hits customer card numbers', ['Chase'], false],
  ['Chase data breach exposes 2 million customers', 'Chase denies data breach exposed 2 million customers', ['Chase'], false],
  ['PayPal accounts hacked', 'PayPal says accounts were not hacked, blames outage', ['PayPal'], false],
  ['Chase says customer data was not stolen', 'Chase says customer data was stolen', ['Chase'], false],
  ['Chase: hackers did not breach customer accounts', 'Chase hackers breach customer accounts', ['Chase'], false],
  ['Hack rumor: Chase denies breach', 'Chase hack exposes customers', ['Chase'], false],
  ['Chase says leaked files are not from a breach of its systems', 'Chase leaked files from breach of its systems', ['Chase'], false],
  ['Chase says hack did not expose customer data', 'Chase hack exposed customer data', ['Chase'], false],
  ['Hackers claim Chase payment processor breach', 'Chase confirms payment processor breach', ['Chase'], false],
  ['Unconfirmed rumor of Chase payment processor breach', 'Chase confirms payment processor breach', ['Chase'], false],
  ['Costco data breach', 'Costco sued over 2019 pharmacy data breach', ['Costco'], false],
  ['Chase faces suit over payment processor breach', 'Chase payment processor breach', ['Chase'], false],
  // different places are different events
  ['Skimmer found at Portland Costco', 'Skimmer found at Salem Costco', ['Costco'], false],
  ['Skimmers found at Portland Costco gas pumps', 'Skimmers found at Salem Costco gas pumps', ['Costco'], false],
  ['Card skimmers found at three Portland Costco stores', 'Card skimmers found at three Salem Costco stores', ['Costco'], false],
  ['Costco warns members of card skimmers at Oregon stores', 'Costco warns members of card skimmers at Washington stores', ['Costco'], false],
  ['Skimmers found at Portland Costco gas pumps', 'Skimmers found at Seattle Costco gas pumps', ['Costco'], false],
  ['Skimmers found at PORTLAND Costco gas pumps', 'SKIMMERS FOUND AT SALEM COSTCO GAS PUMPS', ['Costco'], false],
  ['Skimmers found at Costco gas pumps in Washington, D.C.', 'Skimmers found at Seattle Costco gas pumps', ['Costco'], false],
  ['Bend police warn of card skimmers at Costco gas stations', 'Salem police warn of card skimmers at Costco gas stations', ['Costco'], false],
  ['Police in Bend warn of card skimmers at Costco gas stations', 'Police in Salem warn of card skimmers at Costco gas stations', ['Costco'], false],
  ['Thieves hit Portland post office mailboxes in Costco check washing scheme', 'Thieves hit Salem post office mailboxes in Costco check washing scheme', ['Costco'], false],
  ['Portland Post Office skimmers hit Chase cards', 'Salem Post Office skimmers hit Chase cards', ['Chase'], false],
  // different stories, different companies
  ['Chase data breach', 'Chase data breach hits 2 million Oregon customers', ['Chase'], false],
  ['PayPal hacked', 'Venmo hacked', ['PayPal'], false],
  // known open (nice to have): worded differently, only stock words in common
  ['Chase confirms data breach', 'Chase data breach exposed customers accounts', ['Chase'], true, true],
  ['Chase warns customers', 'Chase alerts customers', ['Chase'], true, true],
];
for (const [a, b, w, want, isOpen] of PAIRS) {
  check(M.sameEvent({ title: a, watch: w }, { title: b, watch: w }), want, `same event: "${a}" / "${b}"`, isOpen);
  check(M.sameEvent({ title: b, watch: w }, { title: a, watch: w }), want, `same event (reversed): "${b}" / "${a}"`, isOpen);
}

// ---- 3. places found in a headline (cities, and states incl. a city's own state)
const PLACES = [
  ['Bend police warn of card skimmers', ['Bend']],
  ['Police in Bend warn of card skimmers', ['Bend']],
  ['Bend Costco skimmer found', ['Bend']],
  ['Bend the rules: Costco skimmers found at gas pumps', []],
  ['Banks Bend To Pressure', []],
  ['Bend It Like Chase', []],
  ['Banks Bend Rules For Fraud Victims', []],
  ['Banks Bend Their Rules', []],
  ["Banks Won't Bend On Fees", []],
  ['Banks Bend as fraud rises', []],
  ['South Bend bank breach', []],
  ['North Bend credit union', []],
  ['Thieves hit Portland post office mailboxes', ['Portland']],
  ['Portland Post Office skimmers hit Chase cards', ['Portland']],
  ['Denver Post Office skimmers hit Chase cards', ['Denver']],
  ['Skimmers found at PORTLAND Costco', ['Portland']],
  ['Seattle Times investigation: skimmers found at Costco gas pumps', []],
  ['Chase skimmers found, Los Angeles Times reports', []],
  ['Portland Press Herald: skimmers found', []],
  ['San Diego Union-Tribune: skimmers found', []],
  ['Chase cardholders at risk, Washington Examiner reports', []],
  ['Wells Fargo breach exposes card numbers, Washington Post reports', []],
  ['George Washington University card breach', []],
  ['Skimmers found in Washington, D.C.', ['D.C.']],
  // known open (nice to have)
  ['Skimmers found in Bend the day after', ['Bend'], true],
  ['WASHINGTON POST: Chase breach', [], true],
  ['Albany Times Union: skimmers found', [], true],
  ['Chicago Sun-Times: skimmers found', [], true],
];
for (const [t, want, isOpen] of PLACES) { const p = M.places(t); check([...p.c, ...[...p.st].filter(s => s === 'D.C.')], want, 'places: ' + t, isOpen); }

// ---- 4. known outlets (their word alone is enough for the ticker)
const OUTLETS = [
  ...['KING 5', 'KING5', 'KING5.com', 'KING 5 News', 'KING 5 Seattle', 'KIRO 7 News Seattle', 'ABC7 Los Angeles', 'FOX 5 New York', 'NBC Bay Area', 'KGW', 'KGW 8', 'KOIN 6 News',
    'KOIN 6 News - Portland', 'KXL 101', 'KXL 101 FM News', 'Financial Times', 'Consumer Reports', 'Reuters', 'FTC Consumer Alerts (.gov)', 'Money Smart - FDIC (.gov)', 'SEC.gov'].map(o => [o, true]),
  ...['KING 5 Credit', 'KING Credit Union', 'KOIN 6 Reviews', 'KGW Review', 'ABC7 Credit Reviews', 'WFAA Credit Card Reviews', 'KING Arthur Flour', 'KING Arthur Flour Reviews', 'KING', 'King County',
    'KING 55', 'KING 5 5', 'KING 5 7', 'KING 5 12 News', 'KGW 8 12', 'KGW News Portland - Shop Now', 'KGW 8 Sales', 'KOIN 6 Sales', 'NBC 5 Sales', 'KGW Shop', 'KGW Shops', 'KGW Partners', 'KGW 8 Partner',
    'KGW Store', 'KGW Offers', 'KOIN 6 Scam Central', 'KGW Shopping', 'CBS 8 Sponsored Content', 'Consumer Reports Deals', 'FT', 'ft.com', 'Credit Karma', 'NerdWallet', 'Yahoo Finance',
    'Credit Union Times', 'WOKE', 'KFC', 'Money Tips Blog'].map(o => [o, false]),
  // known open (nice to have)
  ...['KGW Storefront', 'KATU Marketplace', 'KGW Brand Studio', 'KGW Paid Content', 'KOIN Rewards', 'KGW 8 News 12', 'KING 5 7News'].map(o => [o, false, true]),
];
for (const [o, want, isOpen] of OUTLETS) check(M.KNOWN_OUTLET.test(o), want, 'known outlet: ' + o, isOpen);

// ---- 5. the whole panel, with made-up Pi stories and every network call failing
const store = new Map();
globalThis.caches = { default: { match: async r => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); }, delete: async r => store.delete(r.url) } };
globalThis.fetch = async () => { throw new Error('offline'); };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const it = (title, outlet, h) => ({ title, outlet, url: 'https://e.test/' + encodeURIComponent(title + outlet), time: ago(h) });
async function panel(items) {
  store.clear();
  const body = JSON.stringify(items);
  const DB = { prepare: sql => ({ bind() { return this; }, all: async () => ({ results: /pi_feed/.test(sql) ? [{ name: 'cards', made: ago(0.1), body }] : [] }), first: async () => null, run: async () => ({}) }) };
  const j = await (await M.onRequestGet({ request: new Request('https://x.test/api/threatcon'), env: { PI_FEED_KEY: 'k', DB } })).json();
  return { money: (j.money || []).map(m => `P${m.p} ${m.src}: ${m.title}${m.related ? ` [+${m.related.length}]` : ''}`), ticker: j.ticker.filter(t => t.money).map(t => t.title) };
}
const PANEL = [
  ['a denial is its own row', [it('Chase confirms data breach', 'KGW', 3), it('Chase confirms no data breach', 'Reuters', 1)],
    { money: ['P2 KGW: Chase confirms data breach', 'P3 Reuters: Chase confirms no data breach'], ticker: ['Chase confirms data breach'] }],
  ['a "confirms there was no breach" denial is its own row', [it('Chase breach hits customer card numbers', 'KGW', 3), it('Chase confirms there was no breach of customer card numbers', 'Reuters', 1)],
    { money: ['P2 KGW: Chase breach hits customer card numbers', 'P3 Reuters: Chase confirms there was no breach of customer card numbers'], ticker: ['Chase breach hits customer card numbers'] }],
  ['PayPal denial is its own row', [it('PayPal accounts hacked', 'KGW', 3), it('PayPal says accounts were not hacked, blames outage', 'Reuters', 1)],
    { money: ['P2 KGW: PayPal accounts hacked', 'P3 Reuters: PayPal says accounts were not hacked, blames outage'], ticker: ['PayPal accounts hacked'] }],
  ['a lawsuit is its own row', [it('Costco data breach', 'KGW', 3), it('Costco sued over 2019 pharmacy data breach', 'Reuters', 1)],
    { money: ['P2 KGW: Costco data breach', 'P3 Reuters: Costco sued over 2019 pharmacy data breach'], ticker: ['Costco data breach'] }],
  ['two cities, two rows', [it('Skimmers found at Portland Costco gas pumps', 'KGW', 3), it('Skimmers found at Salem Costco gas pumps', 'Statesman Journal', 1)],
    { money: ['P2 Statesman Journal: Skimmers found at Salem Costco gas pumps', 'P3 KGW: Skimmers found at Portland Costco gas pumps'], ticker: ['Skimmers found at Salem Costco gas pumps'] }],
  ['one story from two outlets is one row', [it('Chase confirms data breach', 'KGW', 3), it('Chase confirms data breach', 'Reuters', 1)],
    { money: ['P2 Reuters: Chase confirms data breach [+1]'], ticker: ['Chase confirms data breach'] }],
  ['a sales-style outlet alone stays off the ticker', [it('PayPal accounts hacked', 'KING 5 Credit', 1)],
    { money: ['P3 KING 5 Credit: PayPal accounts hacked'], ticker: [] }],
  ['"..., no passwords stolen" is a breach on the ticker', [it('Chase data breach exposes 2 million customers, no passwords stolen', 'Reuters', 1)],
    { money: ['P2 Reuters: Chase data breach exposes 2 million customers, no passwords stolen'], ticker: ['Chase data breach exposes 2 million customers, no passwords stolen'] }],
  ['a claim stays apart from three sites confirming', [it('Hackers claim Chase payment processor breach', 'Reuters', 5), it('Chase confirms payment processor breach', 'Site One', 2), it('Chase confirms payment processor breach', 'Site Two', 1.5), it('Chase confirms payment processor breach', 'Site Three', 1)],
    { money: ['P2 Site Three: Chase confirms payment processor breach [+2]', 'P4 Reuters: Hackers claim Chase payment processor breach'], ticker: ['Chase confirms payment processor breach'] }],
];
for (const [name, items, want] of PANEL) check(await panel(items), want, 'panel: ' + name);

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} pass, ${fail} fail, ${open} known open`);
process.exit(fail ? 1 : 0);
