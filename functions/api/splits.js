// GET /api/splits -> {"ok":true,"total":N}: how many universes have been split on AugieLab, ever.
// Only the total count of 'split' events; nothing about who split them.
// Anyone can call this, and adding up the total reads the whole hits table, so the answer is saved in the database
// and shared by everyone for 5 minutes. A call then reads one row.
import { dbOf, ensureTable } from './hit.js';
import { cacheTable } from './stats.js';

const KEEP = 5 * 60e3;
let ready = false;

export async function onRequestGet({ env }) {
  const DB = dbOf(env);
  const out = (obj, status = 200) => new Response(JSON.stringify(obj), {
    status, headers: { 'content-type': 'application/json', 'cache-control': status === 200 ? 'public, max-age=60' : 'no-store' } });
  if (!DB) return out({ ok: false }, 503);
  try {
    if (!ready) { await cacheTable(DB); ready = true; }
    const old = await DB.prepare("SELECT made, body FROM stats_cache WHERE k = 'splits'").first();
    if (old && Date.now() - old.made < KEEP) return out({ ok: true, total: Number(old.body) || 0 });
    // Only one visitor adds it up: whoever moves the time forward first. The others get the last total.
    if (old) {
      const won = await DB.prepare("UPDATE stats_cache SET made = ?1 WHERE k = 'splits' AND made = ?2").bind(Date.now(), old.made).run();
      if (won && won.meta && won.meta.changes === 0) return out({ ok: true, total: Number(old.body) || 0 });
    }
    await ensureTable(DB);
    const row = await DB.prepare(`SELECT COALESCE(SUM(n), 0) AS total FROM hits WHERE kind = 'split'`).first();
    const total = row ? row.total : 0;
    await DB.prepare("INSERT INTO stats_cache (k, made, body) VALUES ('splits', ?1, ?2) ON CONFLICT (k) DO UPDATE SET made = excluded.made, body = excluded.body").bind(Date.now(), String(total)).run();
    return out({ ok: true, total });
  } catch (e) {
    return out({ ok: false }, 503);
  }
}
