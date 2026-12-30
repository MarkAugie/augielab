// GET /api/stats?key=...  -> summary for the private stats page. Key lives in the STATS_KEY secret.
import { ensureTable, today, dbOf } from './hit.js';
import { tooManyFails, countFail } from './drill.js';

function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0;
}
// Dollars per million tokens [input, output], from Anthropic's pricing page (checked 2026-12-02).
// Matched by prefix, so dated model IDs (e.g. claude-sonnet-5-5-2026...) still get a price. Unknown models show no cost.
const PRICES = {
  'claude-fable-5-2': [8, 40], 'claude-mythos-5-2': [8, 40],
  'claude-opus-5-5': [4, 20], 'claude-opus-5': [5, 25],
  'claude-sonnet-5-5': [2, 10], 'claude-sonnet-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5], 'claude-haiku-4-5': [1, 5],
};
const priceOf = m => { m = String(m || '').split('|')[0]; const k = Object.keys(PRICES).sort((a, b) => b.length - a.length).find(k => m === k || (m || '').startsWith(k + '-')); return k ? PRICES[k] : null; };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// The database's free plan counts every row a query reads (5 million a day), so this page is careful:
//   the hits table is read once and added up here, and the result is saved and shared for 5 minutes.
const KEEP = 5 * 60e3, KEEP_FRESH = 30e3;   // the Refresh button (?fresh=1) accepts a copy up to 30 seconds old

// Adds up n per group. cols: the columns to group by. top: the biggest first, at most that many.
function group(rows, cols, top) {
  const m = new Map();
  rows.forEach(r => { const k = cols.map(c => r[c]).join('\u0001'); let g = m.get(k); if (!g) { g = { n: 0 }; cols.forEach(c => { g[c] = r[c]; }); m.set(k, g); } g.n += r.n; });
  const out = [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(e => e[1]);
  return top ? out.sort((a, b) => b.n - a.n).slice(0, top) : out;
}
export function summarize(hits, t, since) {
  const isFam = r => String(r.page || '').toLowerCase().startsWith('fam:');
  const lab = hits.filter(r => !isFam(r)), view = r => r.kind === 'view', labV = lab.filter(view), famV = hits.filter(r => isFam(r) && view(r));
  return {
    totals: group(lab, ['page', 'kind']), todayRows: group(lab.filter(r => r.day === t), ['page', 'kind']),
    daily: group(labV.filter(r => r.day >= since), ['day', 'page']), countries: group(labV, ['country'], 60), refs: group(labV.filter(r => r.ref), ['ref'], 12),
    fam: { totals: group(famV, ['page']), today: group(famV.filter(r => r.day === t), ['page']), daily: group(famV.filter(r => r.day >= since), ['day']),
      countries: group(famV.filter(r => r.country), ['country'], 12), refs: group(famV.filter(r => r.ref), ['ref'], 12) },
  };
}

export async function onRequestGet({ request, env }) {
  const DB = dbOf(env), url = new URL(request.url);
  if (!env.STATS_KEY || !DB) return json({ ok: false, error: 'setup', missing: [!DB && 'DB', !env.STATS_KEY && 'STATS_KEY'].filter(Boolean) }, 503);
  const key = url.searchParams.get('key') || '';
  if (await tooManyFails(env, request)) return json({ ok: false, error: 'locked' }, 429);
  if (!sameKey(key.trim(), String(env.STATS_KEY).trim())) { if (key.trim()) await countFail(env, request); return json({ ok: false, error: 'key' }, 401); }   // ignores stray spaces; a request with no password isn't a wrong try
  try { return json(await build(DB, url.searchParams.get('fresh') === '1')); }
  catch (e) { return json({ ok: false, error: /daily\b.*\brow|\brow.*\bdaily/i.test(String(e && e.message)) ? 'limit' : 'db' }, 503); }
}

export const cacheTable = DB => DB.prepare('CREATE TABLE IF NOT EXISTS stats_cache (k TEXT PRIMARY KEY, made INTEGER, body TEXT)').run();

async function build(DB, fresh) {
  const t = today(), q = (sql, ...args) => DB.prepare(sql).bind(...args).all().then(r => r.results);
  await cacheTable(DB);
  const old = await DB.prepare("SELECT made, body FROM stats_cache WHERE k = 'stats'").first();
  if (old && Date.now() - old.made < (fresh ? KEEP_FRESH : KEEP)) { try { const d = JSON.parse(old.body); if (d.today === t) return d; } catch (e) {} }
  await ensureTable(DB);
  const since = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const sums = summarize(await q('SELECT day, page, kind, country, ref, n FROM hits'), t, since);
  let api = [];
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS api_use (day TEXT, model TEXT, photos INTEGER, tin INTEGER, tout INTEGER, PRIMARY KEY (day, model))').run();
    api = (await q(`SELECT day, model, photos, tin, tout FROM api_use`)).map(r => {
      const p = priceOf(r.model); return Object.assign(r, { cost: p ? (r.tin * p[0] + r.tout * p[1]) / 1e6 : null });
    });
  } catch (e) {}
  let nets = [];
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS nets (day TEXT, page TEXT, org TEXT, n INTEGER, PRIMARY KEY (day, page, org))').run();
    // one row per page and network, with its last day: the page shows nothing finer, and it keeps the saved copy small
    nets = await q(`SELECT MAX(day) AS day, page, org, SUM(n) AS n FROM nets WHERE day >= ?1 GROUP BY page, org ORDER BY 1 DESC`, since);
  } catch (e) {}
  const out = { ok: true, made: Date.now(), today: t, since, nets, ...sums, api };
  try { await DB.prepare("INSERT INTO stats_cache (k, made, body) VALUES ('stats', ?1, ?2) ON CONFLICT (k) DO UPDATE SET made = excluded.made, body = excluded.body").bind(out.made, JSON.stringify(out)).run(); } catch (e) {}
  return out;
}
