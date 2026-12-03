// "Is this website post-quantum?" for the Key Forge page (/keyforge/).
//   GET /api/pqcheck?host=example.com  ->  {"ok":true,"host":"example.com","pq":true,"kexName":"X25519MLKEM768"}
// Cloudflare Radar does the real TLS handshake with the site; this function only asks Radar and passes the answer on.
// Answers are cached for 6 hours per host, so a popular site is only asked about a few times a day.
//
// Setting (Cloudflare Pages → Settings → Variables and Secrets):
//   RADAR_TOKEN  (secret)  a Cloudflare API token with the "Account → Radar → Read" permission.
// Without it the page says the checker is still being hooked up and points people to Cloudflare Radar.

const RADAR = 'https://api.cloudflare.com/client/v4/radar/post_quantum/tls/support';
const CACHE_SECONDS = 6 * 3600;
const json = (o, status = 200, maxAge = 0) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
});

// Hostnames only (optionally :port), like "chase.com" or "www.irs.gov:443". No IP addresses, no paths.
function cleanHost(raw) {
  let h = String(raw || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '');
  if (h.length > 260) return null;
  const m = h.match(/^((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})(?::(\d{1,5}))?$/);
  if (!m) return null;
  if (m[2] && (+m[2] < 1 || +m[2] > 65535)) return null;
  return m[2] && m[2] !== '443' ? `${m[1]}:${m[2]}` : m[1];
}

export async function onRequestGet({ request, env }) {
  const host = cleanHost(new URL(request.url).searchParams.get('host'));
  if (!host) return json({ ok: false, error: 'please type a website name like example.com' }, 400);
  if (!env.RADAR_TOKEN) return json({ ok: false, error: 'checker not configured' }, 503);

  const cache = caches.default;
  const ck = new Request(new URL('/__pqcheck/' + encodeURIComponent(host), request.url).toString());
  const hit = await cache.match(ck);
  if (hit) { const old = await hit.json(); old.host = String(old.host || host).replace(/:443$/, ''); return json(old, 200, 300); }

  try {
    const r = await fetch(`${RADAR}?host=${encodeURIComponent(host)}`, {
      headers: { authorization: `Bearer ${String(env.RADAR_TOKEN).trim()}`, accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json();
    if (!j || !j.success || !j.result) {
      const msg = (j && j.errors && j.errors[0] && j.errors[0].message) || `Radar answered ${r.status}`;
      return json({ ok: false, error: /token|auth/i.test(msg) ? 'checker not configured' : "couldn't reach that site" }, 502);
    }
    const res = j.result;
    const body = { ok: true, host: String(res.host || host).replace(/:443$/, ''), pq: !!res.pq, kexName: res.kexName || '', bugs: res.bugs || {}, checked: new Date().toISOString() };
    try { await cache.put(ck, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${CACHE_SECONDS}` } })); } catch (e) {}
    return json(body, 200, 300);
  } catch (e) {
    return json({ ok: false, error: "couldn't reach that site" }, 504);
  }
}
