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

// ---- 6. Claude's labels (a fake Claude answers here; nothing is sent anywhere)
// with a label, the label decides; these are round 6's open word-rule cases, which the labels fix
const LABELLED = [
  ["Chase says it wasn't hacked", 'denial', 3],
  ['Chase confirms it was never breached', 'denial', 3],
  ['Chase data breach: are you affected? No passwords stolen, bank says', 'breach', 2],
  ['Chase customer data posted online, bank says no card numbers stolen', 'breach', 2],
  ['Chase says no evidence customer data was stolen', 'denial', 3],
  ['Hackers claim Chase payment processor breach', 'claim', 3],
  ['Chase warns customers about text scam', 'other', 3],
];
for (const [t, l, want] of LABELLED) check(M.moneyPriority(t, ['Chase'], false, l), want, `priority with label ${l}: ${t}`);
// the same headlines without a label: the word rules (known open)
check(M.moneyPriority("Chase says it wasn't hacked", ['Chase'], false), 3, "priority, no label: Chase says it wasn't hacked", true);
check(M.moneyPriority('Chase data breach: are you affected? No passwords stolen, bank says', ['Chase'], false), 2, 'priority, no label: question mid-headline', true);
check(M.moneyPriority('Chase customer data posted online, bank says no card numbers stolen', ['Chase'], false), 2, 'priority, no label: customer data ..., no X stolen', true);
const ev = (a, la, b, lb) => M.sameEvent({ title: a, watch: ['Chase'], label: la }, { title: b, watch: ['Chase'], label: lb });
check(ev("Chase says it wasn't hacked", 'denial', 'Chase hacked', 'breach'), false, 'same event with labels: denial / breach');
check(ev('Chase hacked', 'breach', "Chase says it wasn't hacked", 'denial'), false, 'same event with labels (reversed): breach / denial');
check(ev('Chase confirms data breach', 'breach', 'Chase confirms data breach', 'breach'), true, 'same event with labels: breach / breach');
check(ev('Hackers claim Chase payment processor breach', 'claim', 'Chase confirms payment processor breach', 'breach'), false, 'same event with labels: claim / breach');
check(ev('Chase settles data breach lawsuit', 'lawsuit', 'Chase data breach', 'breach'), false, 'same event with labels: lawsuit / breach');

// the whole panel with a fake Claude and a small in-memory database
function fakeDb(items, brief) {
  const labels = new Map(), use = new Map();
  const st = (sql, args = []) => ({
    bind(...a) { return st(sql, a); },
    async all() {
      if (/pi_feed/.test(sql)) return { results: [{ name: 'cards', made: ago(0.1), body: JSON.stringify(items) }] };
      if (/FROM threatcon_labels/.test(sql)) return { results: args.filter(k => labels.has(k)).map(k => ({ k, label: labels.get(k).label })) };
      if (/FROM threatcon_brief/.test(sql)) return { results: brief ? [{ k: 'latest', hash: 'x', made: new Date().toISOString(), body: JSON.stringify(brief) }] : [] };
      return { results: [] };
    },
    async first() {
      if (/INSERT INTO threatcon_use/.test(sql)) { const n = (use.get(args[0]) || 0) + 1; use.set(args[0], n); return { n }; }
      if (/k = ' last'/.test(sql)) { const r = labels.get(' last'); return r ? { label: r.label, made: r.made } : null; }
      return null; },
    async run() {
      if (/INSERT OR REPLACE INTO threatcon_labels \(k, label, made\) VALUES \(' last', 'ok'/.test(sql)) labels.set(' last', { label: 'ok', made: args[0] });
      else if (/VALUES \(' last'/.test(sql)) labels.set(' last', { label: args[0], made: args[1] });
      else if (/INSERT OR REPLACE INTO threatcon_labels/.test(sql)) labels.set(args[0], { label: args[1], made: args[2] });
      return {}; },
  });
  const real = () => [...labels.keys()].filter(k => k !== ' last');
  return { prepare: sql => st(sql), batch: async list => { for (const x of list) await x.run(); return []; }, labels, use, real };
}
const TRUE_LABELS = { "chase bank says it wasn't hacked": 'denial', 'chase bank hacked': 'breach', 'chase confirms data breach': 'breach',
  'chase data breach: are you affected? no passwords stolen, bank says': 'breach', 'hackers claim chase payment processor breach': 'claim' };
let calls = [];
const claudeOk = async (url, init) => {
  if (!String(url).includes('api.anthropic.com')) throw new Error('offline');
  const body = JSON.parse(init.body); calls.push(body);
  const lines = body.messages[0].content.split('\n').filter(l => /^\d+ \| /.test(l));
  const labels = lines.map(l => { const [i, ...t] = l.split(' | '); return { i: +i, label: TRUE_LABELS[t.join(' | ').toLowerCase()] || 'other' }; });
  return new Response(JSON.stringify({ model: body.model, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ labels }) }], usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200 });
};
async function panel2(items, fetcher, env = {}) {
  store.clear(); calls = [];
  globalThis.fetch = fetcher;
  const DB = env.DB || fakeDb(items), waits = [];
  const j = await (await M.onRequestGet({ request: new Request('https://x.test/api/threatcon'), env: { PI_FEED_KEY: 'k', ANTHROPIC_API_KEY: 'test-key', DB, ...env }, waitUntil: p => waits.push(p) })).json();
  await Promise.all(waits);
  return { money: (j.money || []).map(m => `P${m.p} ${m.src}: ${m.title}${m.related ? ` [+${m.related.length}]` : ''}`), ticker: j.ticker.filter(t => t.money).map(t => t.title), DB,
    dot: (j.feeds || []).find(f => f.name === 'Headline labels') };
}
const denialItems = [it('Chase Bank hacked', 'KGW', 3), it("Chase Bank says it wasn't hacked", 'Reuters', 1)];
const want1 = { money: ['P2 KGW: Chase Bank hacked', "P3 Reuters: Chase Bank says it wasn't hacked"], ticker: ['Chase Bank hacked'] };
{ const r = await panel2(denialItems, claudeOk);
  check({ money: r.money, ticker: r.ticker }, want1, 'panel with labels: a "wasn\'t hacked" denial is its own row, off the ticker');
  check(calls.length, 1, 'panel with labels: one Claude call for the new headlines');
  const b = calls[0] || {};
  check([!!(b.output_config && b.output_config.format && b.output_config.format.type === 'json_schema'), 'tool_choice' in b, b.model], [true, false, 'claude-haiku-5-5'], 'panel with labels: structured output, no forced tool, default model');
  check(r.DB.real().length, 2, 'panel with labels: both labels saved');
  check(r.dot && r.dot.ok, true, 'panel with labels: the Headline labels dot is green');
  // the next build reads the saved labels and doesn't ask Claude again
  const r2 = await panel2(denialItems, claudeOk, { DB: r.DB });
  check([r2.money, calls.length], [want1.money, 0], 'panel with labels: saved labels reused, no second call'); }
{ const r = await panel2([it('Chase data breach: are you affected? No passwords stolen, bank says', 'Reuters', 1)], claudeOk);
  check(r.ticker, ['Chase data breach: are you affected? No passwords stolen, bank says'], 'panel with labels: a breach with a question in it reaches the ticker'); }
{ const r = await panel2([it('Hackers claim Chase payment processor breach', 'Reuters', 5), it('Chase confirms data breach', 'KGW', 1)], claudeOk);
  check(r.ticker, ['Chase confirms data breach'], 'panel with labels: a claim stays off the ticker'); }
// Claude failing, refusing, or over the daily cap: the word rules decide (the denial is then P2: the known open case)
const failing = async () => new Response(JSON.stringify({ error: { message: 'overloaded' } }), { status: 529 });
const refusing = async (url, init) => new Response(JSON.stringify({ model: 'x', stop_reason: 'refusal', content: [] }), { status: 200 });
for (const [name, f] of [['an error', failing], ['a refusal', refusing]]) {
  const r = await panel2([it('Chase confirms data breach', 'KGW', 3), it('Chase confirms no data breach', 'Reuters', 1)], f);
  check({ money: r.money, labels: r.DB.real().length }, { money: ['P2 KGW: Chase confirms data breach', 'P3 Reuters: Chase confirms no data breach'], labels: 0 }, `panel, Claude gives ${name}: the word rules decide, no labels saved`);
  // the next two builds within 15 minutes don't ask again, and the dot is red
  const r2 = await panel2([it('Chase confirms data breach', 'KGW', 3), it('Chase confirms no data breach', 'Reuters', 1)], f, { DB: r.DB });
  const n2 = calls.length;
  const r3 = await panel2([it('Chase confirms data breach', 'KGW', 3), it('Chase confirms no data breach', 'Reuters', 1)], f, { DB: r.DB });
  check([n2, calls.length, r3.dot && r3.dot.ok], [0, 0, false], `panel, Claude gives ${name}: no call for 15 minutes, red dot`);
}
// a headline Claude leaves out is saved as tried, so it isn't asked about again
{ const onlyFirst = async (url, init) => { const b = JSON.parse(init.body); calls.push(b);
    return new Response(JSON.stringify({ model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ labels: [{ i: 1, label: 'breach' }] }) }] }), { status: 200 }); };
  const items = [it('Chase Bank hacked', 'KGW', 3), it("Chase Bank says it wasn't hacked", 'Reuters', 1)];
  const r = await panel2(items, onlyFirst); let n = calls.length;
  await panel2(items, onlyFirst, { DB: r.DB }); n += calls.length;
  await panel2(items, onlyFirst, { DB: r.DB }); n += calls.length;
  check(n, 1, 'panel: a headline Claude skipped is not asked about again (3 builds, 1 call)'); }
// a mistyped cap means the default (200), never "no limit"
for (const bad of ['', 'abc']) {
  const DB = fakeDb(denialItems); DB.use.set('labels ' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()), 500);
  await panel2(denialItems, claudeOk, { DB, THREATCON_LABEL_CAP: bad });
  check(calls.length, 0, `panel, cap "${bad}" with 500 calls used today: Claude is not called`); }
check([M.capOf('', 200), M.capOf('abc', 200), M.capOf('0', 200), M.capOf('25', 200), M.capOf(undefined, 100)], [200, 200, 0, 25, 100], 'capOf: bad values give the default');
// word rules: lawsuit words win over claim words
for (const t of ['Chase settles lawsuit over alleged data breach', 'Chase settles data breach lawsuit', 'Chase pays $5 million to settle data breach claims'])
  check(M.kindOf({ title: t }), 'lawsuit', 'kind (no label): ' + t);
check(M.kindOf({ title: 'Hackers claim Chase payment processor breach' }), 'claim', 'kind (no label): Hackers claim Chase payment processor breach');
check(M.sameEvent({ title: 'Chase settles lawsuit over alleged data breach', watch: ['Chase'] }, { title: 'Chase settles data breach lawsuit', watch: ['Chase'] }), true, 'same event (no label): two copies of one lawsuit, one says "alleged"');
// live check 1: settlement stories about one watched company are one row, the known outlet's copy on top
{ const items = [it('AT&T agrees to $59 million settlement over customer data', 'FOX 10 Phoenix', 5), it('AT&T 고객정보 유출 합의금 5900만 달러 settlement', '매일경제', 2),
    it('AT&T settles for $90 million', 'SC Media', 3), it('Kentucky to get share of AT&T $59 million settlement', 'NEA Report', 1)];
  const r = await panel2(items, async () => { throw new Error('offline'); });
  const rows = r.money.filter(x => /AT&T/.test(x));
  check([rows.length, /^P3 (SC Media|FOX 10 Phoenix):/.test(rows[0] || ''), /\[\+3\]$/.test(rows[0] || '')], [1, true, true], 'panel: four AT&T settlement stories are one row, known outlet on top, 3 related'); }
{ const r = await panel2(denialItems, claudeOk, { THREATCON_LABEL_CAP: '0' });
  check(calls.length, 0, 'panel, label cap 0: Claude is not called'); }
{ const DB = fakeDb(denialItems); for (let n = 0; n < 5; n++) await DB.prepare('INSERT INTO threatcon_use (day, n) VALUES (?1, 1) RETURNING n').bind('labels ' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date())).first();
  await panel2(denialItems, claudeOk, { DB, THREATCON_LABEL_CAP: '5' });
  check(calls.length, 0, 'panel, over the daily cap: Claude is not called'); }

// ---- 7. review round 2 (f7e1649)
const off = async () => { throw new Error('offline'); };
for (const t of ['Costco customers sue over data breach', 'Costco hit with $5 million fine over breach', 'Chase litigation over data breach continues', 'Chase data breach verdict: jury awards $10 million'])
  check(M.kindOf({ title: t }), 'lawsuit', 'kind (no label): ' + t);
for (const t of ['Costco customers sue over data breach', 'Costco members file suit over breach'])
  check(M.moneyPriority(t, ['Costco'], false), 3, 'priority (no label), a lawsuit is never P2: ' + t);
check(M.kindOf({ title: 'Costco says member accounts are safe after outage' }), 'story', 'kind (no label): ordinary story stays a story');
{ const r = await panel2([it('Costco customers sue over data breach', 'KGW', 3), it('Costco settles data breach lawsuit for $2 million', 'KOIN', 2), it('Costco hit with $5 million fine over breach', 'KOMO', 1)], off);
  check(r.money.filter(x => /Costco/.test(x)).length, 1, 'panel, Claude off: three Costco lawsuit stories are one row'); }
{ const titles = ['Costco data breach exposes 2 million members', 'Costco app outage hits Portland members after fraud alert', 'Costco warns of phishing scam texts in Texas',
    'Costco card fraud rises in Ohio', 'Costco settles overdraft fraud lawsuit for $5 million', 'Costco fined $2 million by regulators in Florida over fraud', 'Costco sued over fraud refunds in Nevada'];
  store.clear(); globalThis.fetch = off;
  const DB = fakeDb(titles.map((t, n) => it(t, 'KGW', n + 1)));
  const j = await (await M.onRequestGet({ request: new Request('https://x.test/api/threatcon'), env: { PI_FEED_KEY: 'k', DB }, waitUntil: () => {} })).json();
  const seen = new Set(); (j.money || []).forEach(m => { seen.add(m.title); (m.related || []).forEach(x => seen.add(x.title)); });
  check(titles.filter(t => !seen.has(t)), [], 'panel: no Costco story disappears when the company already has 3 rows'); }
{ const r = await panel2([it('Costco sued over new 2026 data breach of 10 million members', 'Some Blog', 1), it('Costco fined $2 million for 2019 pharmacy fraud', 'KOIN', 150)], off);
  check(r.money.filter(x => /Costco/.test(x)), ['P3 Some Blog: Costco sued over new 2026 data breach of 10 million members [+1]'], 'panel: the lawsuit row shown is the newest, not a 6-day-old known copy'); }
{ const r0 = await panel2(denialItems, failing);
  const r = await panel2(denialItems, failing, { DB: r0.DB });     // the dot shows the last call's result on the next build
  check(r.dot && [r.dot.ok, r.dot.error], [false, 'error 529'], 'panel: the red dot shows only a short error code');
  r.DB.labels.set(' last', { label: 'error: 529 overloaded', made: new Date(Date.now() - 2 * 3600e3).toISOString() });
  const r2 = await panel2(denialItems, failing, { DB: r.DB });
  check(r2.dot && r2.dot.ok, true, 'panel: a failure more than an hour old is not red'); }

// ---- 8. review round 3 (cb69a51)
for (const [t, want] of [['Jury duty scam: Zelle customers report money stolen in Portland', 'story'], ['Chase customer Sue Miller says her account was hacked', 'story'],
  ['Costco shoppers find $1,000 fine wine sold out after card glitch', 'story'], ['Customers sue Costco over data breach', 'lawsuit'],
  ['AT&T agrees to $177 million settlement, denies data breach wrongdoing', 'lawsuit']])
  check(M.kindOf({ title: t }), want, 'kind (no label): ' + t);
check(M.moneyPriority('Jury duty scam: Zelle customers report money stolen in Portland', ['Zelle'], false), 2, 'priority (no label): a jury duty scam with stolen money is still P2');
{ const topics = ['pharmacy pricing', 'gasoline pumps', 'membership renewals', 'bakery labels', 'tire warranties', 'optical exams', 'hearing aids', 'rotisserie chickens', 'executive rewards', 'travel bookings', 'warehouse overtime', 'parking garage'];
  const items = topics.map((x, n) => it(`Costco settles ${x} lawsuit`, 'Outlet ' + (n + 1), n + 1));
  store.clear(); globalThis.fetch = off;
  const DB = fakeDb(items);
  const j = await (await M.onRequestGet({ request: new Request('https://x.test/api/threatcon'), env: { PI_FEED_KEY: 'k', DB }, waitUntil: () => {} })).json();
  const rows = (j.money || []).filter(m => /Costco/.test(m.title));
  check(rows.map(m => [m.related.length, m.relatedN]), [[11, 11]], 'panel: 12 lawsuit stories are one row with all 11 others listed'); }
{ const r = await panel2([it('Costco sued over member fee overcharges', 'Some Blog', 1), it('Costco faces class action over pharmacy prices', 'KOIN', 6)], off);
  check(r.money.filter(x => /Costco/.test(x)), ['P3 KOIN: Costco faces class action over pharmacy prices [+1]'], 'panel: a known copy 5 hours older than the newest is the row shown'); }

// ---- 9. live check after the labels merge (branch B)
// 1. the labels dot is grey while watched headlines have no labels yet
{ const slow = async (url, init) => { await new Promise(r => setTimeout(r, 4000)); return claudeOk(url, init); };   // slower than the 3 s wait
  const r = await panel2(denialItems, slow);
  check(r.dot && [r.dot.ok, r.dot.wait, r.dot.error], [true, true, 'waiting for labels'], 'panel: labels dot is "waiting" (grey) until the first labels arrive');
  const r2 = await panel2(denialItems, claudeOk, { DB: r.DB });
  check(r2.dot && [r2.dot.ok, !!r2.dot.wait], [true, false], 'panel: labels dot is green once labels are in'); }
// 2. every other outlet's copy of a non-breach story is listed as related (Cash App "+18" for about 20)
{ const items = ['KGW', 'KOIN', 'KOMO', 'Reuters', 'Some Blog'].map((o, n) => it('Cash App owner Block agrees to $964 million settlement', o, n + 1));
  const r = await panel2(items, off);
  check(r.money.filter(x => /Cash App/.test(x)), ['P3 KGW: Cash App owner Block agrees to $964 million settlement [+4]'], 'panel: five outlets, one settlement: one row, 4 related'); }
// 5. a story naming no watched company needs a known outlet
{ const r = await panel2([it('Bank of Maharashtra cyberattack: 1,113 fraudulent transactions', 'The Economic Times', 2), it('Hackers breach regional bank in Ohio, card data stolen', 'KGW', 1)], off);
  check(r.money.map(x => x.replace(/^P\d /, '')), ['KGW: Hackers breach regional bank in Ohio, card data stolen'], 'panel: an unwatched story from an unknown (foreign) outlet is dropped'); }
// 6. an unwatched bank's stories are one row
check([M.bankName('Evolve Bank & Trust to pay $1.1 million in data breach settlement'), M.bankName('Bank of Maharashtra cyberattack: police suspect tampering'), M.bankName('Lawsuit alleges Jackson Credit Union fraud'), M.bankName('Hackers breach regional bank in Ohio')],
  ['evolve bank', 'bank of maharashtra', 'jackson credit union', null], 'bankName: finds a named bank, not a generic "bank"');
{ const r = await panel2([it('Evolve Bank to pay $1.1 million in data breach settlement', 'DataBreaches.net', 3), it('Evolve Bank customers get breach payout, card fraud fears linger', 'KGW', 1)], off);
  check(r.money.filter(x => /Evolve/.test(x)).length, 1, 'panel: two Evolve Bank stories are one row'); }
// 7. a watched company's "other" story that mentions the settlement joins the lawsuit row
{ const items = [it('Cash App owner Block agrees to $964 million settlement', 'KGW', 3), it('How Do 3 ETFs Change Your Block Risk After The Cash App Settlement?', 'Yahoo Finance', 1)];
  const L = { 'cash app owner block agrees to $964 million settlement': 'lawsuit', 'how do 3 etfs change your block risk after the cash app settlement?': 'other' };
  const fake = async (url, init) => { const b = JSON.parse(init.body); calls.push(b); const lines = b.messages[0].content.split('\n').filter(l => /^\d+ \| /.test(l));
    return new Response(JSON.stringify({ model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ labels: lines.map(l => { const [i, ...t] = l.split(' | '); return { i: +i, label: L[t.join(' | ').toLowerCase()] || 'other' }; }) }) }] }), { status: 200 }); };
  const r0 = await panel2(items, fake); const r = await panel2(items, fake, { DB: r0.DB });
  check(r.money.filter(x => /Cash App/.test(x)).length, 1, 'panel: an "other" story mentioning the Cash App settlement joins its row'); }
// 8. Claude's briefing can't move a watched company's money row below P3 (AT&T's +26 row was P4)
{ const title = 'AT&T agrees to $59 million settlement over customer data';
  const id = 'money-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 120);
  const DB = fakeDb([it(title, 'FOX 10 Phoenix', 3)], { brief: 'x', money: '', items: { [id]: { s: '', p: 4, dup: null } } });
  const r = await panel2(null, off, { DB });
  check(r.money.filter(x => /AT&T/.test(x)).map(x => x.slice(0, 2)), ['P3'], 'panel: the briefing leaves a watched settlement row at P3, not P4'); }
// 9. Amazon needs a money word
check([M.watchOf('Porch pirate dressed as Amazon driver steals several gifts'), M.watchOf('Amazon customers hit by gift card scam'), M.watchOf('Scam texts pretend to be Amazon refunds'), M.watchOf('Amazon Prime accounts hacked in phishing wave')],
  [[], ['Amazon'], ['Amazon'], ['Amazon']], 'watch: Amazon only with a money word');
// 10. Bing searches are plain words (Bing answers an OR search with an empty list)
{ const src = (await import('node:fs')).readFileSync(join(api, 'threatcon.js'), 'utf8');
  const bing = [...src.matchAll(/BING\('([^']*)'\)/g)].map(m => m[1]);
  check([bing.length >= 1, bing.filter(q => /\bOR\b|"/.test(q))], [true, []], 'Bing searches: no OR, no quotes'); }

// ---- 10. review round 1 of branch B
// Must 1: US local stories from outlets not on the P2 list are kept; foreign ones still go
{ const r = await panel2([it('Card skimmers found at Medford gas stations, police say check your statements', 'KDRV', 2),
    it('Skimmer found on ATM at Bend credit union, police warn', 'The Bulletin', 3),
    it('Credit card skimmers found at Eugene grocery store', 'The Register-Guard', 3),
    it('Sheriff warns of debit card thieves at gas pumps', 'WISN 12 News', 4),
    it('Bank of Maharashtra cyberattack: 1,113 fraudulent transactions', 'The Economic Times', 2)], off);
  check(r.money.map(x => x.replace(/^P\d [^:]+: /, '')).sort(), ['Card skimmers found at Medford gas stations, police say check your statements', 'Credit card skimmers found at Eugene grocery store', 'Sheriff warns of debit card thieves at gas pumps', 'Skimmer found on ATM at Bend credit union, police warn'],
    'panel: US local skimmer stories stay (KDRV, The Bulletin, Register-Guard, WISN); the foreign one goes'); }
check(['Yahoo News', 'Yahoo Finance', 'Bleeping Computer', 'kgw.com', 'News 5 Cleveland WEWS', 'KOBI-TV NBC5 / KOTI-TV NBC2', 'WION', 'The Economic Times', 'Times of India'].map(o => M.US_OUTLET.test(o)),
  [true, true, true, true, true, true, false, false, false], 'US_OUTLET: ordinary US outlets yes, foreign no');
// Should 2: Amazon scam words; not Prime Video or a data center
check(['Amazon scams surge before Christmas', 'Fake Amazon texts steal bank details', 'Amazon fraud warning from Oregon DOJ', 'Scammers pose as Amazon in new wave of calls',
  'Amazon to pay $2.5 billion in FTC settlement', 'Amazon confirms employee info leaked', 'Amazon Prime Video adds new shows', 'Amazon data center planned for Boardman'].map(t => M.watchOf(t).join()),
  ['Amazon', 'Amazon', 'Amazon', 'Amazon', 'Amazon', 'Amazon', '', ''], 'watch: Amazon with scam words, not Prime Video or a data center');
// Should 3: bankName only for a real name
check(['Scammers Target Bank Customers With Fake Fraud Texts in Texas', 'FBI Warns Bank Customers About Texts', 'Your Bank Account Could Be At Risk', 'Data Breach At Bank Exposes Customers',
  'West Bank bank fraud ring arrested', 'Oregon Food Bank warns of scam', 'First National Bank customers hit by fraud', 'Lawsuit Alleges Jackson Credit Union Fraud',
  'OnPoint Community Credit Union warns members', 'OnPoint Credit Union card fraud', 'Evolve Bank & Trust breach settlement'].map(t => M.bankName(t)),
  [null, null, null, null, null, null, null, 'jackson credit union', 'onpoint credit union', 'onpoint credit union', 'evolve bank'], 'bankName: no name from ordinary words; one key per bank');
{ const r = await panel2([it('Scammers Target Bank Customers With Fake Fraud Texts in Texas', 'KGW', 2), it('Scammers Target Bank Accounts of Oregon Seniors Through Phone Calls', 'KOIN', 3)], off);
  check(r.money.length, 2, 'panel: two different "Scammers Target Bank" stories stay two rows'); }
// Should 4: one article found three times is not related to itself
{ const base = it('Chase data breach exposes 2 million customers', 'KGW', 2);
  const r = await panel2(['', '&tid=2', '&tid=3'].map(x => ({ ...base, url: base.url + x })), off);
  check(r.money, ['P2 KGW: Chase data breach exposes 2 million customers'], 'panel: the same KGW article under three links is one row, no related'); }
// nice: a new scam about a settlement doesn't fold into the settlement row
{ const items = [it('Cash App owner Block agrees to $964 million settlement', 'KGW', 3), it('Scammers send fake Cash App settlement emails to steal bank logins', 'KOIN', 1)];
  // (a scam warning was "other" before the 2026-12-21 cleanup; it is "scam" now, and an "other" story makes no row)
  const L = { 'cash app owner block agrees to $964 million settlement': 'lawsuit', 'scammers send fake cash app settlement emails to steal bank logins': 'scam' };
  const fake = async (url, init) => { const b = JSON.parse(init.body); const lines = b.messages[0].content.split('\n').filter(l => /^\d+ \| /.test(l));
    return new Response(JSON.stringify({ model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ labels: lines.map(l => { const [i, ...t] = l.split(' | '); return { i: +i, label: L[t.join(' | ').toLowerCase()] || 'other' }; }) }) }] }), { status: 200 }); };
  const r0 = await panel2(items, fake); const r = await panel2(items, fake, { DB: r0.DB });
  check(r.money.filter(x => /Cash App/.test(x)).length, 2, 'panel: a fake-settlement scam is its own row, not folded into the settlement'); }

// ---- 11. review round 2 of branch B
// Must 1: an unknown outlet is kept when the story names a US place
{ const r = await panel2([it('Card skimmers found at Medford gas stations, police say check your statements', 'Rogue Valley Times', 2), it('Credit card skimmers found at Texas grocery stores', 'Some Local Blog', 3)], off);
  check(r.money.length, 2, 'panel: unknown outlets naming a US place (Medford, Texas) are kept'); }
// Should 7: foreign outlets that look like US ones
check(['News18', 'News24', 'KBS World', 'KUNA', 'WAM', 'KTN News', 'MSN', 'News 5 Cleveland WEWS', 'KDRV'].map(o => M.US_OUTLET.test(o)),
  [false, false, false, false, false, false, false, true, true], 'US_OUTLET: News18, News24, KBS, KUNA, WAM, KTN and MSN are not US outlets');
{ const r = await panel2([it('Bank of Maharashtra cyberattack: 1,113 fraudulent transactions', 'News18', 2), it('Woori Bank fraud: 70 billion won embezzled', 'KBS World', 2), it('HDFC Bank customers hit by phishing texts', 'MSN', 2)], off);
  check(r.money, [], 'panel: foreign bank stories from News18, KBS World and MSN are dropped'); }
// Should 8: Amazon news that isn't about money trouble
check(['Amazon leak reveals new Kindle', 'Amazon Prime members get free Grubhub', 'Amazon driver charged with package theft in Medford', 'Amazon calls off drone deliveries', 'Amazon emails staff about layoffs',
  'Fake Amazon emails ask for your password', 'Amazon customers hit by gift card scam'].map(t => M.watchOf(t).join()),
  ['', '', '', '', '', 'Amazon', 'Amazon'], 'watch: Amazon not for a Kindle leak, Prime perks, package theft, drones or layoffs');
// Should 9 + nice: bank names
check(['Oregon Community Credit Union warns members of card fraud', 'Oregon State Credit Union data breach exposes member accounts', 'Bank of England Warns Of Fraud Wave', 'Bank of England fraud warning', 'New York Community Bank breach', 'Republic Bank card fraud'].map(t => M.bankName(t)),
  ['oregon credit union', 'oregon state credit union', 'bank of england', 'bank of england', 'new york bank', 'republic bank'], 'bankName: State stays in a name; Bank of England; New York');
{ const r = await panel2([it('Oregon Community Credit Union warns members of card fraud', 'KEZI', 2), it('Oregon State Credit Union data breach exposes member accounts', 'KLCC', 3)], off);
  check(r.money.length, 2, 'panel: two different Oregon credit unions are two rows'); }

// ---- 12. review round 3 of branch B
// Must 1: Amazon data theft, both word orders
check(['Amazon customer data stolen, company confirms', 'Amazon says customer details were stolen', 'Stolen Amazon customer records sold online', 'Amazon confirms employee data stolen',
  'Amazon phone calls steal money from Oregon seniors', 'Amazon workers fake injuries, lawsuit says', 'Fake Amazon texts steal bank details'].map(t => M.watchOf(t).join()),
  ['Amazon', 'Amazon', 'Amazon', 'Amazon', 'Amazon', 'Amazon', 'Amazon'], 'watch: Amazon data theft in either word order; phone calls that steal money');
{ const r = await panel2([it('Amazon customer data stolen, company confirms', 'KEZI', 2)], off);
  check(r.money.length, 1, 'panel: "Amazon customer data stolen" is a row'); }
// Must 2 + Should 4: "New" and "State" alone are no bank; "Bank of Hawaii Card Fraud" is Bank of Hawaii
check(['New Bank Scam Hits Oregon Seniors, Police Warn', 'Scam Hits State Bank Customers In Ohio With Fake Texts', 'First State Bank data breach exposes accounts in Texas', 'State Bank Regulators Fine Lender Over Card Fraud',
  'Every State Bank Regulator Warns', 'Secretary of State Bank Fraud Warning', 'Bank of Hawaii Card Fraud Hits Hundreds Of Customers', 'Bank of Hawaii card fraud hits hundreds of customers',
  'Bank of New York Mellon card fraud', 'Bank of Commerce New Scam', 'New York Community Bank breach', 'Oregon State Credit Union data breach'].map(t => M.bankName(t)),
  [null, null, null, null, null, null, 'bank of hawaii', 'bank of hawaii', 'bank of new york', 'bank of commerce', 'new york bank', 'oregon state credit union'], 'bankName: New/State alone are no bank; one word after "Bank of"');
{ const r = await panel2([it('New Bank Scam Hits Oregon Seniors, Police Warn', 'KEZI', 2), it('New Bank Text Scam Drains Accounts In Texas, FBI Says', 'KHOU', 3)], off);
  check(r.money.length, 2, 'panel: two "New Bank Scam" stories in different states stay two rows'); }
{ const r = await panel2([it('Bank of Hawaii Card Fraud Hits Hundreds Of Customers', 'KEZI', 2), it('Bank of Hawaii card fraud hits hundreds of customers', 'KLCC', 3)], off);
  check(r.money.length, 1, 'panel: one Bank of Hawaii story in two cases is one row'); }
// Should 3: foreign places don't count as US places
check(['NatWest bank customers in UK hit by card fraud wave', 'Commonwealth Bank fraud: Australia customers lose millions to card scam', 'Card skimmers found at Vancouver gas stations, police in Canada warn', 'Bank of Georgia hit by card fraud in Tbilisi',
  'Card skimmers found at Medford gas stations', 'Credit card skimmers found at Texas grocery stores', 'Skimmers found at New England gas pumps, Maine police say'].map(t => M.usPlace(t)),
  [false, false, false, false, true, true, true], 'usPlace: UK, Australia, Canada and Tbilisi are not US places');
// Should 5: more foreign outlets
check(['News 9 Australia', '9 News Australia', '7 News Sydney', 'ABC 10 Sydney', 'News 1st', 'KBC', 'KCNA', 'WDR', 'WTO News', 'The KYC Journal', 'News 18 Houston', 'News18'].map(o => M.US_OUTLET.test(o)),
  [false, false, false, false, false, false, false, false, false, false, true, false], 'US_OUTLET: Australian, Kenyan, Korean, German outlets are not US');

// ---- 13. Money panel cleanup (2026-12-21): Claude labels every money headline, with a scam label and a place
// a fake Claude that gives each headline the label and place listed here ('other' and no place for any other)
const claudeWith = L => async (url, init) => {
  if (!String(url).includes('api.anthropic.com')) throw new Error('offline');
  const b = JSON.parse(init.body); calls.push(b);
  const lines = b.messages[0].content.split('\n').filter(l => /^\d+ \| /.test(l));
  return new Response(JSON.stringify({ model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ labels: lines.map(l => { const [i, ...t] = l.split(' | ');
    const [label, place] = L[t.join(' | ').toLowerCase()] || ['other']; return { i: +i, label, ...(place ? { place } : {}) }; }) }) }] }), { status: 200 });
};
check([M.LABELS.includes('scam'), M.PLACES], [true, ['us', 'foreign', 'unclear']], 'labels: a scam label and a place answer');
// item 1: a watched name alone is not a row
const NOT_MONEY = [['How to Buy Bitcoin Using PayPal Funds Safely in 2027', 'Cointribune'], ['Zelle’s Solana Demo Previewed Cross-Border Payments', 'The Defiant'],
  ['Largecap banks, Robinhood, Principal Financial lead gainers: week\'s financials wrap', 'TradingView'], ['Vanguard Asia-Pacific boss Daniel Shrimski exits, successor named', 'AFR'],
  ['Waiter served Dallas influencer $800 worth of food she never ordered, then asked her to Venmo his tip. She was stunned', 'Scoop Upworthy'],
  ['Fidelity Vintage Account offers senior citizens easier, safer banking in retirement', 'The News']];
for (const [t] of NOT_MONEY) check([M.aboutTrouble(t), M.aboutTrouble(t, 'other')], [false, false], 'item 1, not about fraud or security: ' + t);
check([M.aboutTrouble('Cash App owner Block agrees to $964 million settlement'), M.aboutTrouble('Schwab platform unavailable', 'scam'), M.aboutTrouble('Harris County warns of Cash App scam')],
  [true, true, true], 'item 1: a lawsuit (no label), a non-"other" label, or a scam word with no label is enough');
{ const items = NOT_MONEY.map(([t, o], n) => it(t, o, n + 1));
  const r0 = await panel2(items, off);
  const r1 = await panel2(items, claudeOk);
  check([r0.money, r1.money], [[], []], 'item 1, panel: none of the six makes a row, with or without Claude'); }
{ const r = await panel2([it('Harris County Sheriff’s office warns online sellers of Cash App scam', 'WTVM.com', 1), it('Zelle’s Solana Demo Previewed Cross-Border Payments', 'The Defiant', 2)],
    claudeWith({ 'harris county sheriff’s office warns online sellers of cash app scam': ['scam', 'us'] }));
  check(r.money, ['P3 WTVM.com: Harris County Sheriff’s office warns online sellers of Cash App scam'], 'item 1, panel: a Cash App scam warning stays, the Solana demo goes'); }
// item 2: Fidelity Investments, not FIS, Fidelity Bank or Fidelity National
check(['Fidelity Information Services, Inc. Stolen Credit Cards: 15,649 Recovered', 'Fidelity Bank Ghana hit by card fraud', 'Fidelity bank customers report fraud', 'Fidelity National Financial hit by cyberattack',
  'Fidelity Investments confirms customer data breach', 'Fidelity warns customers about phishing texts'].map(t => M.watchOf(t).join()),
  ['', '', '', '', 'Fidelity', 'Fidelity'], 'item 2: Fidelity Investments yes; FIS, Fidelity Bank, Fidelity National no');
// item 3: one SOCRadar batch is one row with one label
const SOC = [['Wells Fargo Bank, N.A.', '270,333', 1.00], ['TD Bank, N.A.', '22,436', 1.02], ['PNC Bank, Global Investment Servicing', '5,579', 1.03], ['U.S. Bank, N.A.', '121,605', 1.05], ['Fidelity Information Services, Inc.', '15,649', 1.06]]
  .map(([who, n, h]) => it(`${who} Stolen Credit Cards: ${n} Recovered`, 'SOCRadar', h));
const socClaude = async (url, init) => { const b = JSON.parse(init.body); calls.push(b); const lines = b.messages[0].content.split('\n').filter(l => /^\d+ \| /.test(l));
  return new Response(JSON.stringify({ model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ labels: lines.map(l => { const [i, ...t] = l.split(' | ');
    return { i: +i, label: /^stolen credit cards recovered/i.test(t.join(' | ')) ? 'breach' : 'other', place: 'us' }; }) }) }] }), { status: 200 }); };
{ const r = await panel2(SOC, socClaude);
  const rows = r.money.filter(x => /SOCRadar/.test(x));
  check([rows.length, /\[\+4\]$/.test(rows[0] || '')], [1, true], 'item 3, panel: five SOCRadar pages from one batch are one row, the other 4 listed');
  check(/Wells Fargo Bank \(270,333\), U\.S\. Bank \(121,605\), TD Bank \(22,436\), Fidelity Information Services \(15,649\), PNC Bank \(5,579\)/.test(rows[0] || ''), true, 'item 3: the row names every issuer, biggest first');
  const sent = calls.flatMap(b => b.messages[0].content.split('\n').filter(l => /^\d+ \| /.test(l)));
  check([sent.filter(l => /Stolen credit cards recovered for 5/.test(l)).length, sent.filter(l => /Stolen Credit Cards: [\d,]+ Recovered/.test(l)).length], [1, 0], 'item 3: Claude labels the batch once, not each page'); }
{ const r = await panel2([...SOC.slice(0, 2), it('Capital One Stolen Credit Cards: 9,001 Recovered', 'SOCRadar', 30)], off);
  check(r.money.filter(x => /SOCRadar/.test(x)).length, 2, 'item 3: a page a day later is its own batch'); }
// item 4: a watched story from an unknown outlet must not be about somewhere else
{ const r = await panel2([it('FCA hits Equifax with £781k fine over failure to protect customer data', 'mpamag.com', 1)], off);
  check(r.money, [], 'item 4, no Claude: a UK fine on Equifax from an unknown outlet is dropped'); }
{ const t1 = 'Equifax data breach exposes customer records', t2 = 'Experian data breach exposes customer records', t3 = 'TransUnion data breach exposes customer records';
  const r = await panel2([it(t1, 'Some Site', 1), it(t2, 'Some Site', 2), it(t3, 'Some Site', 3)],
    claudeWith({ [t1.toLowerCase()]: ['breach', 'foreign'], [t2.toLowerCase()]: ['breach', 'us'], [t3.toLowerCase()]: ['breach', 'unclear'] }));
  check(r.money.map(x => x.replace(/^P\d /, '')), ['Some Site: ' + t2, 'Some Site: ' + t3], 'item 4, with Claude: "foreign" is dropped, "us" and "unclear" (no foreign word) stay'); }
{ const t = 'FCA hits Equifax with £781k fine over failure to protect customer data';
  const r = await panel2([it(t, 'Reuters', 1)], off);
  check(r.money.length, 1, 'item 4: a known outlet is not held to the place rule'); }
// item 5: fake Amazon emails and websites get a row; US towns with foreign names are kept
check(['Fake Amazon emails trick Oregon shoppers', 'Fake Amazon website tricks holiday shoppers'].map(t => M.watchOf(t).join()), ['Amazon', 'Amazon'], 'item 5: fake Amazon emails and websites are Amazon');
{ const r = await panel2([it('Fake Amazon emails trick Oregon shoppers', 'KGW', 1), it('Fake Amazon website tricks holiday shoppers', 'Some Blog', 2)], off);
  check(r.money.length, 2, 'item 5, panel: fake Amazon emails and fake Amazon website are two rows'); }
check(['Card skimmers found at gas station in Ontario, Oregon', 'Bank fraud ring busted in Dublin, Ohio', 'Melbourne, Florida credit union warns of card scam', 'London, Kentucky bank customers hit by skimmers',
  'Card skimmers found in Ontario, Canada', 'London bank fraud wave hits customers', 'Dublin card fraud rises'].map(t => M.usPlace(t)),
  [true, true, true, true, false, false, false], 'item 5: US towns with foreign names are US places when a US state is named');
{ const r = await panel2([it('Card skimmers found at gas station in Ontario, Oregon', 'Argus Observer', 1), it('Bank fraud ring busted in Dublin, Ohio', 'Some Site', 2)], off);
  check(r.money.length, 2, 'item 5, panel: Ontario, Oregon and Dublin, Ohio from unknown outlets are kept'); }

// ---- 14. review of ac90d1f (Should fix 1-5, and Mark's choices: Claude's label wins, more Fidelity companies, top 5 issuers)
// Should 1: a "scam" copy and an "other" copy of one story are one story
check([M.kindOf({ title: 'Wells Fargo warns customers about text scam', label: 'scam' }), M.kindOf({ title: 'x', label: 'other' })], ['story', 'story'], 'Should 1: scam is the same kind of story as other');
check(M.sameEvent({ title: 'Wells Fargo warns customers about text scam', watch: ['Wells Fargo'], label: 'scam' }, { title: 'Wells Fargo warns customers about text message scam', watch: ['Wells Fargo'], label: 'breach' }), true,
  'Should 1: a scam copy and a breach-labelled copy of one story are one event');
{ const a = 'Wells Fargo warns customers about text scam', b = 'Wells Fargo warns customers about text message scam';
  const r = await panel2([it(a, 'KGW', 2), it(b, 'KOIN', 1)], claudeWith({ [a.toLowerCase()]: ['scam', 'us'], [b.toLowerCase()]: ['breach', 'us'] }));
  check(r.money.filter(x => /Wells Fargo/.test(x)).length, 1, 'Should 1, panel: two copies of one scam warning, labelled scam and breach, are one row'); }
// Should 2 + label wins: "fake" next to Amazon is not enough, and Claude's "other" removes a row
check(['Amazon sells fake Christmas trees at a discount', 'Amazon Prime Video adds fake laugh track', 'Fake fur coats on sale at Amazon', 'Fake Amazon emails trick Oregon shoppers', 'Fake Amazon delivery notices steal logins', 'Amazon customers get fake emails asking for passwords'].map(t => M.watchOf(t).join()),
  ['', '', '', 'Amazon', 'Amazon', 'Amazon'], 'Should 2: only fake Amazon messages, websites or notices are Amazon');
check([M.aboutTrouble('Costco hacks: 10 ways to save', 'other'), M.aboutTrouble('Amazon sells fake Christmas trees', 'other'), M.aboutTrouble('Costco hacks: 10 ways to save')], [false, false, true], 'label wins: "other" beats a trouble word; no label, the word decides');
{ const t1 = 'Costco hacks: 10 ways to save', t2 = 'Amazon sells fake Christmas trees';
  const r = await panel2([it(t1, 'KGW', 1), it(t2, 'KOIN', 2)], claudeWith({}));
  check(r.money, [], 'label wins, panel: "Costco hacks" and "Amazon sells fake Christmas trees" labelled other make no row'); }
{ const t = 'Eight Financial Institutions Go Live On Lumin Digital Platform';
  const r0 = await panel2([it(t, 'CU Today', 1)], off), r1 = await panel2([it(t, 'CU Today', 1)], claudeWith({}));
  check([r0.money.length, r1.money.length], [1, 0], 'label wins, panel: an unwatched story Claude calls "other" makes no row (with Claude off it stays)'); }
// Should 3 + top 5: one page found twice counts once; a big batch names 5 issuers and "and N more"
{ const dup = { ...SOC[0], url: SOC[0].url + '&b=2' };
  const r = await panel2([SOC[0], dup, SOC[1]], off);
  const row = r.money.find(x => /SOCRadar/.test(x)) || '';
  check([/for 2 card issuers: Wells Fargo Bank \(270,333\), TD Bank \(22,436\)/.test(row), (row.match(/Wells Fargo/g) || []).length], [true, 1], 'Should 3: the same SOCRadar page from two feeds is counted once'); }
{ const many = ['Chase', 'Citibank', 'Capital One', 'Discover Bank', 'Synchrony Bank', 'Truist Bank', 'Navy Federal Credit Union'].map((x, n) => it(`${x}, N.A. Stolen Credit Cards: ${(n + 1) * 1000} Recovered`, 'SOCRadar', 1 + n / 100));
  const r = await panel2(many, off);
  const row = r.money.find(x => /SOCRadar/.test(x)) || '';
  check([/for 7 card issuers: Navy Federal Credit Union \(7000\), Truist Bank \(6000\), Synchrony Bank \(5000\), Discover Bank \(4000\), Capital One \(3000\), and 2 more/.test(row), /Citibank \(|Chase \(/.test(row)], [true, false], 'top 5: a batch of 7 names the 5 biggest, then "and 2 more"'); }
// Should 4: with a US state or city named, only a country name makes a watched story foreign
check(['Indian River County, Florida deputies warn of Chase Bank scam', 'Chase Bank scam: British man jailed for defrauding Texas retirees', 'Wells Fargo fraud case: Irish national sentenced in New York',
  'Amazon scam run from Indian call center steals from Oregon seniors', 'Chase Bank scam run from India steals from Oregon seniors', 'FCA hits Equifax with £781k fine', 'Vanguard UK clients hit by phishing', 'Chase customers in London hit by fraud'].map(t => M.foreignPlace(t)),
  [false, false, false, false, true, true, true, true], 'Should 4: nationality words are not foreign next to a US place; country names, currency signs and foreign cities are');
{ const ts = ['Indian River County, Florida deputies warn of Chase Bank scam', 'Chase Bank scam: British man jailed for defrauding Texas retirees', 'Wells Fargo fraud case: Irish national sentenced in New York', 'Amazon scam run from Indian call center steals from Oregon seniors'];
  const r = await panel2(ts.map((t, n) => it(t, 'Some Site', n + 1)), off);
  check(r.money.length, 4, 'Should 4, panel, Claude off: the four US stories from an unknown outlet are kept'); }
// Should 5: twin towns with a short state name; New London
check(['London, Ky. bank customers hit by skimmers', 'Card skimmers found in Ontario, Ore.', 'Dublin, OH credit union warns of card scam', 'Melbourne, Fla. bank fraud arrest', 'New London police warn of bank scam', 'London police warn of bank scam', 'Ontario police warn of card fraud'].map(t => M.usPlace(t)),
  [true, true, true, true, true, false, false], 'Should 5: twin towns with a short state name are US; New London is US; London alone is not');
// Fidelity: also not Bancorp, Southern, International, & Guaranty Life, or BANK
check(['Fidelity BANK hit by fraud', 'Fidelity Bancorp reports data breach', 'Fidelity Southern hit by hackers', 'Fidelity International fined by FCA', 'Fidelity & Guaranty Life data breach', 'Fidelity Investments customer accounts hacked'].map(t => M.watchOf(t).join()),
  ['', '', '', '', '', 'Fidelity'], 'Fidelity: not BANK, Bancorp, Southern, International or & Guaranty Life');

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} pass, ${fail} fail, ${open} known open`);
process.exit(fail ? 1 : 0);
