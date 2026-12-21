// /api/pifeed: Mark's Raspberry Pi fetches Google News searches for Threatcon's Money panel (Google News refuses
// Cloudflare's servers) and posts them here.
//   GET  (Bearer PI_FEED_KEY)  -> { ok, feeds: [{ name, url }] }   which searches to fetch
//   POST (Bearer PI_FEED_KEY)  { feeds: [{ name, xml }] } -> { ok, saved: { name: count } }
// The key lives only in Cloudflare (secret PI_FEED_KEY) and in ~/.augielab-feed-key on the Pi.
// Wrong keys have their own counter (10 a day per address), separate from the stats/drill/lambda lockout, so a
// bad key file on the Pi can't lock Mark out of his other tools and mistyped passwords can't stop the Pi.
import { dbOf, today } from './hit.js';
import { PI_FEEDS, parseFeed } from './threatcon.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const MAX_BODY = 3e6;

async function same(a, b) {       // compare hashes so the time taken says nothing about the key
  const h = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const FAIL_CAP = 10;
async function failKey(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pifeedfail|' + today() + '|' + ip));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function tooManyFails(env, request) {
  const DB = dbOf(env); if (!DB) return false;
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS ai_cap (day TEXT, name TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, name, who))').run();
    const r = await DB.prepare("SELECT n FROM ai_cap WHERE day = ?1 AND name = 'pifeedfail' AND who = ?2").bind(today(), await failKey(request)).first();
    return !!r && r.n >= FAIL_CAP;
  } catch (e) { return false; }
}
async function countFail(env, request) {
  const DB = dbOf(env); if (!DB) return;
  try { await DB.prepare("INSERT INTO ai_cap (day, name, who, n) VALUES (?1, 'pifeedfail', ?2, 1) ON CONFLICT (day, name, who) DO UPDATE SET n = n + 1").bind(today(), await failKey(request)).run(); } catch (e) {}
}
// read at most MAX_BODY bytes, even when the sender leaves out Content-Length
async function readCapped(request) {
  if (!request.body) return '';
  const rd = request.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    n += value.length; if (n > MAX_BODY) { try { await rd.cancel(); } catch (e) {} return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n); let o = 0; parts.forEach(p => { all.set(p, o); o += p.length; });
  return new TextDecoder().decode(all);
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
  const text = await readCapped(request);
  if (text === null) return json({ ok: false, error: 'too big' }, 413);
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
