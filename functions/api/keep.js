// Last good copies, for when the database doesn't answer (used by news.js, threatcon.js, hot.js and lambda.js).
// They sit in Cloudflare's cache, not in the database, so they still work when the database is down.
// The cache is separate in each Cloudflare city. A visitor in a city with no copy sees the page without its AI text.
// This file has no request handler, so it isn't a page or an API of its own.
const ref = (name, origin) => new Request(new URL('/__keep/' + name, origin).toString());
export async function keep(name, origin, value, seconds = 3 * 86400) {
  try { await caches.default.put(ref(name, origin), new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` } })); } catch (e) {}
}
export async function kept(name, origin) {
  try { const hit = await caches.default.match(ref(name, origin)); return hit ? await hit.json() : null; } catch (e) { return null; }
}
export async function unkeep(name, origin) { try { await caches.default.delete(ref(name, origin)); } catch (e) {} }
