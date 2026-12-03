// Threatcon: one JSON feed for the security wall at /threatcon/.
//   GET /api/threatcon  ->  { ok, generated, ticker[], queue[], kev[], cves[], news[], advisories[], radar{}, feeds[] }
//
// Pulls public sources, ranks them P1..P4 and caches each source on its own schedule so the upstream
// sites are asked only every few minutes no matter how many people have the page open.
//
// Sources (all public, read-only):
//   CISA Known Exploited Vulnerabilities (JSON), CISA advisories (RSS), NVD CVE API 2.0 (critical CVEs, last 72 h),
//   FIRST EPSS (exploit-likelihood scores), security news RSS feeds (headline + link only), Cloudflare Radar
//   (attack origins/targets, outages, attack volume; uses the RADAR_TOKEN secret, Radar Read only).
// Optional secret: NVD_API_KEY (higher NVD rate limit). Nothing is stored except Cloudflare's cache.

const UA = 'AugieLab-Threatcon/1.0 (+https://augielab.dev/threatcon/)';
const H = 3600e3, D = 24 * H;

// Hand-picked priority items (Mark asks Claude to add/remove these). Shown until "until".
const PINNED = [
  { id: 'pin-nsa-pqc-2026-12', p: 1, time: '2026-12-02T21:00:00Z', until: '2026-12-17T00:00:00Z', src: 'NSA',
    title: 'NSA: national security systems should move to post-quantum cryptography immediately, after AI companies privately disclosed discoveries affecting some encryption in use. Eight tech companies backed the call the same day.',
    url: 'https://breakingdefense.com/2026/12/nsa-urges-immediate-shift-to-post-quantum-encryption-for-national-security-systems/' },
];

const NEWS = [
  { name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/' },
  { name: 'The Hacker News', url: 'https://feeds.feedburner.com/TheHackersNews' },
  { name: 'SecurityWeek', url: 'https://www.securityweek.com/feed/' },
  { name: 'The Record', url: 'https://therecord.media/feed' },
  { name: 'Krebs on Security', url: 'https://krebsonsecurity.com/feed/' },
  { name: 'Dark Reading', url: 'https://www.darkreading.com/rss.xml' },
];
const CISA_RSS = 'https://www.cisa.gov/cybersecurity-advisories/all.xml';
const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const NVD_URL = 'https://services.nvd.nist.gov/rest/json/cves/2.0';
const EPSS_URL = 'https://api.first.org/data/v1/epss';
const RADAR = 'https://api.cloudflare.com/client/v4/radar';

const json = (o, maxAge = 0) => new Response(JSON.stringify(o), {
  headers: { 'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
});

// ---------- cached fetch: each source has its own lifetime ----------
async function cached(key, seconds, origin, loader) {
  const cache = caches.default;
  const ck = new Request(new URL('/__threatcon/' + encodeURIComponent(key), origin).toString());
  const hit = await cache.match(ck);
  if (hit) return hit.json();
  let out;
  try { out = { ok: true, fetched: new Date().toISOString(), data: await loader() }; }
  catch (e) { out = { ok: false, fetched: new Date().toISOString(), error: String(e && e.message || e).slice(0, 160) }; }
  // failures are remembered briefly so a down site isn't hammered
  const life = out.ok ? seconds : 120;
  try { await cache.put(ck, new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${life}` } })); } catch (e) {}
  return out;
}
async function get(url, opts = {}) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: opts.accept || '*/*', ...(opts.headers || {}) }, signal: AbortSignal.timeout(opts.timeout || 9000), cf: { cacheTtl: 60 } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return opts.text ? r.text() : r.json();
}

// ---------- tiny RSS / Atom reader (no DOM in Workers) ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m))
    .replace(/\s+/g, ' ').trim();
}
function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}
function parseFeed(xml, limit = 25) {
  const out = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks.slice(0, limit)) {
    const title = decode(tag(b, 'title'));
    let link = decode(tag(b, 'link'));
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
    if (!/^https?:\/\//.test(link)) { const g = decode(tag(b, 'guid')); if (/^https?:\/\//.test(g)) link = g; }
    const when = decode(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const t = Date.parse(when);
    if (title && /^https?:\/\//.test(link)) out.push({ title: title.slice(0, 260), url: link, time: isFinite(t) ? new Date(t).toISOString() : null });
  }
  return out;
}

// ---------- sources ----------
const loadKEV = () => get(KEV_URL, { accept: 'application/json', timeout: 12000 }).then(j => (j.vulnerabilities || [])
  .sort((a, b) => (b.dateAdded || '').localeCompare(a.dateAdded || '')).slice(0, 40)
  .map(v => ({ cve: v.cveID, vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, added: v.dateAdded, due: v.dueDate,
    ransomware: /^known$/i.test((v.knownRansomwareCampaignUse || '').trim()), desc: (v.shortDescription || '').slice(0, 300) })));

function nvdDate(ms) { return new Date(ms).toISOString().replace('Z', ''); }
const loadNVD = env => {
  const now = Date.now();
  const q = `${NVD_URL}?pubStartDate=${nvdDate(now - 72 * H)}&pubEndDate=${nvdDate(now)}&cvssV3Severity=CRITICAL&resultsPerPage=200`;
  return get(q, { accept: 'application/json', timeout: 12000, headers: env.NVD_API_KEY ? { apiKey: String(env.NVD_API_KEY).trim() } : {} }).then(j => (j.vulnerabilities || []).map(x => {
    const c = x.cve || {};
    const m = c.metrics || {};
    const v3 = (m.cvssMetricV31 || m.cvssMetricV30 || [])[0], v4 = (m.cvssMetricV40 || [])[0];
    const score = (v3 && v3.cvssData && v3.cvssData.baseScore) || (v4 && v4.cvssData && v4.cvssData.baseScore) || null;
    const desc = ((c.descriptions || []).find(d => d.lang === 'en') || {}).value || '';
    return { cve: c.id, published: c.published ? c.published + (c.published.endsWith('Z') ? '' : 'Z') : null, score, desc: desc.slice(0, 300), status: c.vulnStatus };
  }).filter(x => x.cve).sort((a, b) => (b.published || '').localeCompare(a.published || '')).slice(0, 80));
};
async function loadEPSS(ids, origin) {
  if (!ids.length) return { ok: true, data: {} };
  const key = 'epss:' + ids.slice().sort().join(',');
  return cached(key.slice(0, 1500), 6 * 3600, origin, async () => {
    const j = await get(`${EPSS_URL}?cve=${ids.slice(0, 100).join(',')}`, { accept: 'application/json' });
    const map = {}; (j.data || []).forEach(d => { map[d.cve] = { epss: +d.epss, pct: +d.percentile }; });
    return map;
  });
}
// Cloudflare Radar: be tolerant about the exact shape, take the first list in result.*
function firstList(result, prefer) {
  if (!result) return [];
  if (prefer && Array.isArray(result[prefer])) return result[prefer];
  for (const v of Object.values(result)) if (Array.isArray(v) && v.length && typeof v[0] === 'object') return v;
  return [];
}
async function radar(path, env) {
  const j = await get(RADAR + path, { accept: 'application/json', headers: { authorization: 'Bearer ' + String(env.RADAR_TOKEN).trim() } });
  if (!j.success) throw new Error((j.errors && j.errors[0] && j.errors[0].message) || 'Radar error');
  return j.result;
}
async function loadRadar(env) {
  const [org, tgt, out, ts] = await Promise.allSettled([
    radar('/attacks/layer7/top/locations/origin?dateRange=1d&limit=10', env),
    radar('/attacks/layer7/top/locations/target?dateRange=1d&limit=10', env),
    radar('/annotations/outages?dateRange=7d&limit=25', env),
    radar('/attacks/layer7/timeseries?dateRange=2d&aggInterval=1h', env),
  ]);
  const loc = (list, kind) => list.map(x => ({
    code: x[kind + 'CountryAlpha2'] || x.clientCountryAlpha2 || x.alpha2 || x.code || '',
    name: x[kind + 'CountryName'] || x.clientCountryName || x.name || '',
    value: parseFloat(x.value) || 0,
  })).filter(x => x.code);
  const outages = out.status === 'fulfilled' ? firstList(out.value, 'annotations').map(a => ({
    id: a.id, start: a.startDate, end: a.endDate || null, scope: a.scope || '', desc: (a.description || '').slice(0, 200),
    cause: a.outage && a.outage.outageCause || '', type: a.outage && a.outage.outageType || '',
    where: (a.locationsDetails || []).map(l => l.name).join(', ') || (a.locations || []).join(', '), codes: a.locations || [], url: a.linkedUrl || '',
  })).slice(0, 25) : [];
  let series = null;
  if (ts.status === 'fulfilled') {
    const s = ts.value && (ts.value.serie_0 || Object.values(ts.value).find(v => v && v.timestamps));
    if (s && s.timestamps) series = { t: s.timestamps, v: (s.values || []).map(Number) };
  }
  const errs = [org, tgt, out, ts].filter(r => r.status === 'rejected').map(r => String(r.reason && r.reason.message || r.reason).slice(0, 80));
  if (errs.length === 4) throw new Error(errs[0]);
  return {
    origins: org.status === 'fulfilled' ? loc(firstList(org.value, 'top_0'), 'origin') : [],
    targets: tgt.status === 'fulfilled' ? loc(firstList(tgt.value, 'top_0'), 'target') : [],
    outages, series, partial: errs,
  };
}

// ---------- ranking ----------
const P1_WORDS = /\b(emergency directive|zero[- ]day|0[- ]day|actively exploited|exploited in the wild|in[- ]the[- ]wild exploitation|under active (attack|exploitation))\b/i;
const P2_WORDS = /\b(critical (flaw|vulnerability|bug)|emergency (patch|update|fix)|ransomware|supply[- ]chain attack|backdoor(ed)?|wormable)\b/i;
const age = t => t ? Date.now() - Date.parse(t) : Infinity;
const words = s => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(w => w.length > 3));
function similar(a, b) { const A = words(a), B = words(b); let n = 0; A.forEach(w => B.has(w) && n++); return n / Math.max(1, Math.min(A.size, B.size)); }

export async function onRequestGet({ request, env }) {
  const origin = request.url;
  const main = new Request(new URL('/__threatcon/all-v1', origin).toString());
  const hit = await caches.default.match(main);
  if (hit) return json(await hit.json(), 60);

  const [kev, nvd, cisa, radarR, ...news] = await Promise.all([
    cached('kev', 30 * 60, origin, loadKEV),
    cached('nvd', 15 * 60, origin, () => loadNVD(env)),
    cached('cisa', 10 * 60, origin, () => get(CISA_RSS, { text: true }).then(x => parseFeed(x, 30))),
    env.RADAR_TOKEN ? cached('radar', 15 * 60, origin, () => loadRadar(env)) : Promise.resolve({ ok: false, error: 'no RADAR_TOKEN' }),
    ...NEWS.map(f => cached('news:' + f.name, 5 * 60, origin, () => get(f.url, { text: true }).then(x => parseFeed(x, 20)))),
  ]);

  const kevList = kev.ok ? kev.data : [];
  const cveList = nvd.ok ? nvd.data : [];
  const ids = [...new Set([...kevList.slice(0, 20).map(k => k.cve), ...cveList.map(c => c.cve)])].filter(Boolean);
  const epss = await loadEPSS(ids, origin);
  const E = epss.ok ? epss.data : {};
  const kevSet = new Set(kevList.map(k => k.cve));
  kevList.forEach(k => { k.epss = E[k.cve] ? E[k.cve].epss : null; });
  cveList.forEach(c => { c.epss = E[c.cve] ? E[c.cve].epss : null; c.kev = kevSet.has(c.cve); });

  const queue = [];
  const push = it => queue.push(it);
  // pinned
  PINNED.filter(p => Date.now() < Date.parse(p.until)).forEach(p => push({ id: p.id, p: p.p, kind: 'pinned', src: p.src, title: p.title, url: p.url, time: p.time }));
  // actively exploited
  kevList.forEach(k => {
    const a = age(k.added + 'T12:00:00Z');
    if (a > 14 * D) return;
    push({ id: 'kev-' + k.cve, p: a <= 3 * D ? 1 : 2, kind: 'kev', src: 'CISA KEV', time: k.added + 'T12:00:00Z',
      title: `Actively exploited: ${k.vendor} ${k.product} (${k.cve})${k.ransomware ? ', used by ransomware' : ''}. ${k.name}.`,
      url: 'https://nvd.nist.gov/vuln/detail/' + k.cve, cve: k.cve });
  });
  // critical CVEs
  cveList.forEach(c => {
    if (c.kev) return;                                   // already listed as exploited
    const p = c.epss != null && c.epss >= 0.1 ? 2 : 3;
    push({ id: 'cve-' + c.cve, p, kind: 'cve', src: 'NVD', time: c.published, title: `${c.cve} (CVSS ${c.score ?? '?'}${c.epss != null ? `, EPSS ${(c.epss * 100).toFixed(c.epss < 0.1 ? 1 : 0)}%` : ''}): ${c.desc}`,
      url: 'https://nvd.nist.gov/vuln/detail/' + c.cve, cve: c.cve });
  });
  // government advisories
  const advisories = cisa.ok ? cisa.data : [];
  advisories.forEach((a, i) => {
    if (age(a.time) > 7 * D) return;
    const p = P1_WORDS.test(a.title) ? 1 : /^(AA\d|.*cybersecurity advisory|.*joint|.*known exploited vulnerabilit)/i.test(a.title) ? 2 : 3;
    push({ id: 'cisa-' + a.url, p, kind: 'gov', src: 'CISA', time: a.time, title: a.title, url: a.url });
  });
  // news, merged when several outlets cover the same story
  const newsAll = [];
  news.forEach((n, i) => { if (n.ok) n.data.forEach(x => newsAll.push({ ...x, src: NEWS[i].name })); });
  newsAll.sort((a, b) => (b.time || '').localeCompare(a.time || ''));
  const stories = [];
  for (const n of newsAll) {
    if (age(n.time) > 3 * D) continue;
    const same = stories.find(s => similar(s.title, n.title) >= 0.6);
    if (same) { if (!same.also.includes(n.src) && same.src !== n.src) same.also.push(n.src); continue; }
    stories.push({ ...n, also: [] });
  }
  stories.slice(0, 60).forEach(s => {
    const p = P1_WORDS.test(s.title) ? 2 : P2_WORDS.test(s.title) || s.also.length >= 2 ? 3 : 4;
    push({ id: 'news-' + s.url, p, kind: 'news', src: s.src + (s.also.length ? ` +${s.also.length}` : ''), also: s.also, time: s.time, title: s.title, url: s.url });
  });
  // internet outages from Radar
  const rd = radarR.ok ? radarR.data : null;
  if (rd) rd.outages.forEach(o => {
    if (age(o.start) > 2 * D) return;
    const national = /country|nation/i.test(o.scope) || (o.codes.length && !o.scope);
    push({ id: 'out-' + o.id, p: national ? 3 : 4, kind: 'outage', src: 'Cloudflare Radar', time: o.start,
      title: `Internet outage${o.where ? ' in ' + o.where : ''}${o.cause ? ` (${o.cause.replace(/_/g, ' ').toLowerCase()})` : ''}${o.end ? '' : ', ongoing'}${o.desc ? ': ' + o.desc : ''}`, url: o.url || 'https://radar.cloudflare.com/outage-center' });
  });

  queue.sort((a, b) => a.p - b.p || (b.time || '').localeCompare(a.time || ''));
  const ticker = queue.filter(q => q.p <= 2 && age(q.time) < 3 * D).slice(0, 12);

  const feeds = [
    { name: 'CISA KEV', ok: kev.ok, fetched: kev.fetched, n: kevList.length, error: kev.error },
    { name: 'NVD critical', ok: nvd.ok, fetched: nvd.fetched, n: cveList.length, error: nvd.error },
    { name: 'EPSS', ok: epss.ok, fetched: epss.fetched, n: Object.keys(E).length, error: epss.error },
    { name: 'CISA advisories', ok: cisa.ok, fetched: cisa.fetched, n: advisories.length, error: cisa.error },
    { name: 'Cloudflare Radar', ok: radarR.ok, fetched: radarR.fetched, n: rd ? rd.origins.length + rd.outages.length : 0, error: radarR.error || (rd && rd.partial.length ? 'partial: ' + rd.partial[0] : undefined) },
    ...news.map((n, i) => ({ name: NEWS[i].name, ok: n.ok, fetched: n.fetched, n: n.ok ? n.data.length : 0, error: n.error })),
  ];

  const body = { ok: true, generated: new Date().toISOString(), ticker, queue: queue.slice(0, 120), kev: kevList.slice(0, 30), cves: cveList.slice(0, 50),
    advisories: advisories.slice(0, 20), news: stories.slice(0, 50), radar: rd, feeds };
  try { await caches.default.put(main, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=90' } })); } catch (e) {}
  return json(body, 60);
}
