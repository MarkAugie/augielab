// "Is this website post-quantum?" for the Key Forge page (/keyforge/).
//   GET /api/pqcheck?host=example.com  ->  {"ok":true,"host":"example.com","pq":true,"kexName":"X25519MLKEM768"}
// Cloudflare Radar does the real TLS handshake with the site (port 443 only); this function asks Radar and passes the
// answer on. Good answers are cached 6 hours per host, failures 10 minutes, so repeat checks don't reach Radar.
// Only pages on augielab.dev may call it. Errors come back as status 200 with ok:false, so Cloudflare
// never swaps in its own HTML error page.
// Also recommended: a Cloudflare rate-limit rule on /api/* (about 10 requests a minute per visitor).
//
// Setting (Cloudflare Pages → Settings → Variables and Secrets):
//   RADAR_TOKEN  (secret)  a Cloudflare API token with Radar → Read only.

const RADAR = 'https://api.cloudflare.com/client/v4/radar/post_quantum/tls/support';
const GOOD_SECONDS = 6 * 3600, FAIL_SECONDS = 600;
const json = (o, maxAge = 0) => new Response(JSON.stringify(o), {
  status: 200, headers: { 'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
});

// Hostnames only, like "chase.com" or "bücher.de" (sent as xn--bcher-kva.de). Port 443 only; no IPs or paths.
function cleanHost(raw) {
  let h = String(raw || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:443$/, '');
  if (!h || h.length > 253 || h.includes(':') || h.includes('@')) return null;
  try { h = new URL('https://' + h).hostname; } catch (e) { return null; }
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(h) ? h : null;
}

export async function onRequestGet({ request, env }) {
  // Same check as /api/hit: only our own pages (browsers send Sec-Fetch-Site on same-site requests).
  const origin = request.headers.get('origin') || '';
  const sameSite = request.headers.get('sec-fetch-site') === 'same-origin';
  if (!sameSite && !/^https:\/\/([a-z0-9-]+\.)?augielab\.(dev|pages\.dev)$/.test(origin)) return json({ ok: false, error: 'origin' });

  const host = cleanHost(new URL(request.url).searchParams.get('host'));
  if (!host) return json({ ok: false, error: 'please type a website name like example.com' });
  if (!env.RADAR_TOKEN) return json({ ok: false, error: 'checker not configured' });

  const cache = caches.default;
  const ck = new Request(new URL('/__pqcheck/' + encodeURIComponent(host), request.url).toString());
  const hit = await cache.match(ck);
  if (hit) { const old = await hit.json(); if (old.host) old.host = String(old.host).replace(/:443$/, ''); return json(old, old.ok ? 300 : 0); }

  const remember = async (body, seconds) => {
    try { await cache.put(ck, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` } })); } catch (e) {}
  };
  let body;
  try {
    const r = await fetch(`${RADAR}?host=${encodeURIComponent(host)}`, {
      headers: { authorization: `Bearer ${String(env.RADAR_TOKEN).trim()}`, accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    if (r.status === 429) return json({ ok: false, error: 'busy' });          // Radar is rate-limiting us: don't cache
    if (r.status === 401 || r.status === 403) return json({ ok: false, error: 'checker not configured' });
    const j = await r.json().catch(() => null);
    if (!j || !j.success || !j.result) {
      body = { ok: false, host, error: "couldn't reach that site" };
      await remember(body, FAIL_SECONDS);
      return json(body);
    }
    const res = j.result;
    body = { ok: true, host: String(res.host || host).replace(/:443$/, ''), pq: !!res.pq, kexName: res.kexName || '', bugs: res.bugs || {}, checked: new Date().toISOString() };
    await remember(body, GOOD_SECONDS);
    return json(body, 300);
  } catch (e) {
    body = { ok: false, host, error: "couldn't reach that site" };
    await remember(body, FAIL_SECONDS);
    return json(body);
  }
}
