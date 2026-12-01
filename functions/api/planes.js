// GET /api/planes?lat=&lon=&dist=      -> live aircraft near a point (ADS-B, a few seconds old)
// GET /api/planes?route=CALL&lat=&lon=  -> where a flight is coming from / going to
// GET /api/planes?photo=HEX              -> a photo of that aircraft (Planespotters.net)
// Free community feeds, personal non-commercial use, credited on the page. Answers are cached a few
// seconds at Cloudflare, so many people watching the same area cost the feeds one request.
const UA = { 'user-agent': 'augielab.dev radar scope (personal, non-commercial)', accept: 'application/json' };
const SOURCES = [
  { name: 'adsb.fi', home: 'https://adsb.fi', url: (a, o, d) => `https://opendata.adsb.fi/api/v3/lat/${a}/lon/${o}/dist/${d}` },
  { name: 'airplanes.live', home: 'https://airplanes.live', url: (a, o, d) => `https://api.airplanes.live/v2/point/${a}/${o}/${d}` },
  { name: 'adsb.lol', home: 'https://adsb.lol', url: (a, o, d) => `https://api.adsb.lol/v2/lat/${a}/lon/${o}/dist/${d}` },
];
const out = (o, ttl = 0, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json', 'cache-control': ttl ? `public, max-age=${ttl}` : 'no-store' },
});
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);

async function cached(ctx, key, ttl, make) {
  const cache = caches.default; const req = new Request('https://cache.augielab.dev/' + key);
  const hit = await cache.match(req); if (hit) return hit;
  const res = await make(); if (res.status === 200) ctx.waitUntil(cache.put(req, res.clone()));
  return res;
}
async function getJson(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 80).replace(/\s+/g, ' '));
  return r.json();
}

export async function onRequestGet(ctx) {
  const u = new URL(ctx.request.url); const p = u.searchParams;
  // only our own radar page may ask (browsers send this header on every request; scripts usually don't)
  if (ctx.request.headers.get('sec-fetch-site') !== 'same-origin') return out({ ok: false, error: 'origin' }, 0, 403);

  if (p.has('photo')) {
    const hex = (p.get('photo') || '').toLowerCase();
    if (!/^[0-9a-f]{6}$/.test(hex)) return out({ ok: false }, 0, 400);
    return cached(ctx, 'photo/' + hex, 86400, async () => {
      try {
        const d = await getJson(`https://api.planespotters.net/pub/photos/hex/${hex}`);
        const ph = d && d.photos && d.photos[0];
        if (!ph) return out({ ok: true, photo: null }, 86400);
        const https = v => (typeof v === 'string' && /^https:\/\//.test(v) ? v : '');
        const src = https((ph.thumbnail_large || ph.thumbnail || {}).src);
        if (!src) return out({ ok: true, photo: null }, 86400);
        return out({ ok: true, photo: { src, link: https(ph.link) || 'https://www.planespotters.net/', by: String(ph.photographer || '').slice(0, 80) } }, 86400);
      } catch (e) { return out({ ok: false }, 0, 502); }
    });
  }

  if (p.has('route')) {
    const call = (p.get('route') || '').toUpperCase().trim(); const lat = +p.get('lat'), lon = +p.get('lon');
    if (!/^[A-Z0-9]{2,8}$/.test(call) || !isFinite(lat) || !isFinite(lon)) return out({ ok: false }, 0, 400);
    return cached(ctx, 'route/' + call, 3600, async () => {
      try {
        const d = await getJson('https://api.adsb.lol/api/0/routeset', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ planes: [{ callsign: call, lat: +lat.toFixed(2), lng: +lon.toFixed(2) }] }),
        });
        const r = Array.isArray(d) ? d[0] : null;
        if (!r || !Array.isArray(r._airports) || r._airports.length < 2) return out({ ok: true, route: null }, 3600);
        const aps = r._airports.map(a => ({ iata: a.iata || a.icao || '', name: a.name || '', city: a.location || '' }));
        return out({ ok: true, route: { airports: aps, plausible: r.plausible !== 0 && r.plausible !== false } }, 3600);
      } catch (e) { return out({ ok: true, route: null }, 300); }
    });
  }

  // live aircraft: round the center (privacy + shared cache) and pad the radius to cover the scope
  let lat = +p.get('lat'), lon = +p.get('lon'), want = +p.get('dist') || 10;
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return out({ ok: false, error: 'where' }, 0, 400);
  lat = (Math.round(lat * 20) / 20).toFixed(2); lon = (Math.round(lon * 20) / 20).toFixed(2);
  const dist = [12, 18, 30, 55, 105].find(d => d >= want + 4) || 105;
  const why = [];
  const slim = (d, s) => {
        const list = d.ac || d.aircraft || [];
        const ac = list.filter(a => num(a.lat) != null && num(a.lon) != null && /^~?[0-9a-f]{6}$/i.test(String(a.hex || ''))).map(a => ({
          hex: String(a.hex).replace(/^~/, '').toLowerCase(), flight: String(a.flight || '').trim(), r: a.r || '', t: a.t || '', desc: a.desc || '', op: a.ownOp || '', year: a.year || '',
          alt: a.alt_baro === 'ground' ? 'ground' : num(a.alt_baro) ?? num(a.alt_geom), gs: num(a.gs), trk: num(a.track) ?? num(a.true_heading) ?? num(a.mag_heading),
          vr: num(a.baro_rate) ?? num(a.geom_rate), sq: a.squawk || '', em: a.emergency && a.emergency !== 'none' ? a.emergency : '',
          lat: a.lat, lon: a.lon, cat: a.category || '', seen: num(a.seen_pos) ?? num(a.seen) ?? 0, mil: !!(a.dbFlags & 1),
        }));
        return out({ ok: true, src: s.name, home: s.home, via: s.via || '', now: Date.now(), ac }, 4);
  };
  return cached(ctx, `planes/${lat}/${lon}/${dist}`, 4, async () => {
    // 1) through the home Raspberry Pi (the feeds refuse cloud servers but accept a home connection)
    const env = ctx.env || {};
    if (env.QRNG_KEY) {
      try {
        const base = (env.QRNG_URL || 'https://qrng.augielab.dev').replace(/\/$/, '');
        const d = await getJson(`${base}/planes?lat=${lat}&lon=${lon}&dist=${dist}`, { headers: { 'X-QRNG-Key': String(env.QRNG_KEY).trim() } });
        if (d.ok && d.data) { const s = SOURCES.find(x => x.name === d.src) || SOURCES[0]; return slim(d.data, { ...s, via: 'home lab' }); }
        why.push('home lab: ' + (d.error || 'no data') + (d.why ? ' (' + d.why.join('; ') + ')' : ''));
      } catch (e) { why.push('home lab: ' + e.message); }
    }
    // 2) straight to the feeds
    for (const s of SOURCES) {
      try { return slim(await getJson(s.url(lat, lon, dist)), s); }
      catch (e) { why.push(`${s.name}: ${e.message}`); }
    }
    return out({ ok: false, error: 'feeds', why }, 0, 503);
  });
}
