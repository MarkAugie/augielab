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

export async function onRequestGet({ request, env }) {
  const DB = dbOf(env);
  if (!env.STATS_KEY || !DB) return json({ ok: false, error: 'setup', missing: [!DB && 'DB', !env.STATS_KEY && 'STATS_KEY'].filter(Boolean) }, 503);
  const key = new URL(request.url).searchParams.get('key') || '';
  if (await tooManyFails(env, request)) return json({ ok: false, error: 'locked' }, 429);
  if (!sameKey(key.trim(), String(env.STATS_KEY).trim())) { if (key.trim()) await countFail(env, request); return json({ ok: false, error: 'key' }, 401); }   // a request with no password isn't a wrong try   // ignore stray spaces or line breaks
  await ensureTable(DB);
  const t = today();
  const since = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const q = (sql, ...args) => DB.prepare(sql).bind(...args).all().then(r => r.results);
  const LAB = "page NOT LIKE 'fam:%'", FAM = "page LIKE 'fam:%'";
  const [totals, todayRows, daily, countries, refs, famTotals, famToday, famDaily, famCountries, famRefs] = await Promise.all([
    q(`SELECT page, kind, SUM(n) AS n FROM hits WHERE ${LAB} GROUP BY page, kind`),
    q(`SELECT page, kind, SUM(n) AS n FROM hits WHERE ${LAB} AND day = ?1 GROUP BY page, kind`, t),
    q(`SELECT day, page, SUM(n) AS n FROM hits WHERE ${LAB} AND kind = 'view' AND day >= ?1 GROUP BY day, page ORDER BY day`, since),
    q(`SELECT country, SUM(n) AS n FROM hits WHERE ${LAB} AND kind = 'view' GROUP BY country ORDER BY n DESC LIMIT 60`),
    q(`SELECT ref, SUM(n) AS n FROM hits WHERE ${LAB} AND kind = 'view' AND ref <> '' GROUP BY ref ORDER BY n DESC LIMIT 12`),
    q(`SELECT page, SUM(n) AS n FROM hits WHERE ${FAM} AND kind = 'view' GROUP BY page`),
    q(`SELECT page, SUM(n) AS n FROM hits WHERE ${FAM} AND kind = 'view' AND day = ?1 GROUP BY page`, t),
    q(`SELECT day, SUM(n) AS n FROM hits WHERE ${FAM} AND kind = 'view' AND day >= ?1 GROUP BY day ORDER BY day`, since),
    q(`SELECT country, SUM(n) AS n FROM hits WHERE ${FAM} AND kind = 'view' GROUP BY country ORDER BY n DESC LIMIT 12`),
    q(`SELECT ref, SUM(n) AS n FROM hits WHERE ${FAM} AND kind = 'view' AND ref <> '' GROUP BY ref ORDER BY n DESC LIMIT 12`)
  ]);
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
    nets = await q(`SELECT day, page, org, n FROM nets WHERE day >= ?1 ORDER BY day DESC`, since);
  } catch (e) {}
  return json({ ok: true, today: t, since, nets, totals, todayRows, daily, countries, refs, api,
    fam: { totals: famTotals, today: famToday, daily: famDaily, countries: famCountries, refs: famRefs } });
}
