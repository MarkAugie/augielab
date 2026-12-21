// /api/pifeed: Mark's Raspberry Pi fetches Google News searches for Threatcon's Money panel (Google News refuses
// Cloudflare's servers) and posts them here.
//   GET  (Bearer PI_FEED_KEY)  -> { ok, feeds: [{ name, url }] }   which searches to fetch
//   POST (Bearer PI_FEED_KEY)  { feeds: [{ name, xml }] } -> { ok, saved: { name: count } }
// The key lives only in Cloudflare (secret PI_FEED_KEY) and in ~/.augielab-feed-key on the Pi.
// Wrong keys count toward the same per-address lockout as the other private tools.
import { dbOf } from './hit.js';
import { tooManyFails, countFail } from './drill.js';
import { PI_FEEDS, parseFeed } from './threatcon.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const MAX_BODY = 3e6;

async function same(a, b) {       // compare hashes so the time taken says nothing about the key
  const h = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function gate(request, env) {
  const key = String(env.PI_FEED_KEY || '').trim();
  if (!key) return json({ ok: false, error: 'not set up' }, 503);
  if (await tooManyFails(env, request)) return json({ ok: false, error: 'locked' }, 429);
  const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!got || !(await same(got, key))) { await countFail(env, request); return json({ ok: false, error: 'key' }, 401); }
  return null;
}

export async function onRequestGet({ request, env }) {
  const no = await gate(request, env); if (no) return no;
  return json({ ok: true, feeds: PI_FEEDS.map(f => ({ name: f.name, url: f.url })) });
}

export async function onRequestPost({ request, env }) {
  const no = await gate(request, env); if (no) return no;
  const DB = dbOf(env);
  if (!DB) return json({ ok: false, error: 'no database' }, 503);
  if (+(request.headers.get('content-length') || 0) > MAX_BODY) return json({ ok: false, error: 'too big' }, 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ ok: false, error: 'too big' }, 413);
  let body; try { body = JSON.parse(text); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  const names = new Set(PI_FEEDS.map(f => f.name));
  const saved = {};
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS pi_feed (name TEXT PRIMARY KEY, made TEXT, body TEXT)').run();
    for (const f of Array.isArray(body && body.feeds) ? body.feeds.slice(0, PI_FEEDS.length) : []) {
      if (!f || !names.has(f.name) || typeof f.xml !== 'string') continue;
      const items = parseFeed(f.xml, 40);
      if (!items.length) { saved[f.name] = 0; continue; }          // an empty answer doesn't wipe the last good one
      await DB.prepare('INSERT INTO pi_feed (name, made, body) VALUES (?1, ?2, ?3) ON CONFLICT (name) DO UPDATE SET made = excluded.made, body = excluded.body')
        .bind(f.name, new Date().toISOString(), JSON.stringify(items)).run();
      saved[f.name] = items.length;
    }
  } catch (e) { return json({ ok: false, error: 'database: ' + String(e.message || e).slice(0, 100) }, 500); }
  return json({ ok: true, saved });
}
