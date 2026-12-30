// POST /api/hit  {page, kind, n, ref}  -> adds to a daily counter in D1 (binding: DB).
// Stores only: day, page, kind, country, referring website, count, and for page views the network's
// organization name (from Cloudflare). No IP addresses, nothing personal.
const PAGES = ['/', '/split/', '/darts/', '/passwords/', '/dice/', '/pomodoro/', '/opscon/', '/jukebox/', '/monkeys/', '/future/', '/glitch/', '/train/', '/nopeek/', '/dave/', '/sicbo/', '/mexican/', '/dominoes/', '/benford/', '/fibonacci/', '/refinery/', '/muons/', '/gps/', '/chaos/', '/coast/', '/lightning/', '/mt/', '/showdown/', '/puzzle/', '/bridge/', '/ss/', '/triplets/', '/feelings/', '/norad/', '/cluster/', '/triage/', '/bkm/', '/redfish/', '/scanner/', '/traverse/', '/inside/', '/chess/', '/dots/', '/radar/', '/gpumem/', '/vllm/', '/broken/', '/credits/', '/keyforge/', '/scaleout/', '/threatcon/', '/sched/', '/linerate/', '/scc/', '/news/', '/8ball/', '/drill/', '/virt/', '/runbook/', '/casestudy/', '/drift/'];
const KINDS = ['view', 'split', 'darts', 'password', 'roll', 'flip', 'lotto', 'round', 'minute', 'kkeys', 'phrase', 'guess', 'deal', 'hand', 'draw', 'kdigits', 'kbytes', 'muon', 'fix', 'kdots', 'flame', 'measure', 'growth', 'kparticles', 'solve', 'count', 'kbits', 'puzzle', 'solved', 'klives', 'named', 'photo', 'run', 'shift', 'analyze', 'bkm', 'bkmsave', 'quiz', 'cmd', 'demo', 'guide', 'drive', 'blunder', 'traverse', 'export', 'look', 'proof', 'share', 'dots', 'calc', 'hint', 'coach', 'launch', 'story', 'forge', 'seal', 'check', 'infer', 'ring', 'nccl', 'nccluse', 'open', 'alerts', 'listen', 'podcast', 'mute', 'shake', 'observe', 'fairrun', 'reply', 'drill', 'pick', 'copy', 'mark', 'script', 'note', 'paste', 'sample', 'report', 'learn', 'order', 'rollout', 'csv', 'rack', 'simulate', 'fixall'];
// The family site (aughenbaugh.com) reports here too, with pages kept apart under "fam:".
const FAM_PAGES = ['fam:/', 'fam:tree', 'fam:person', 'fam:album', 'fam:esmond', 'fam:trail', 'fam:about', 'fam:a', 'fam:museum', 'fam:amail', 'fam:send'];
const FAM_ORIGIN = /^https:\/\/((www\.)?aughenbaugh\.com|([a-z0-9-]+\.)?aughenbaugh-family\.pages\.dev)$/;
const OWN_HOST = /(augielab\.(dev|pages\.dev)|aughenbaugh\.com|aughenbaugh-family\.pages\.dev)$/;
let ready = false, netsReady = false;

export async function ensureTable(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS hits (
    day TEXT, page TEXT, kind TEXT, country TEXT, ref TEXT, n INTEGER,
    PRIMARY KEY (day, page, kind, country, ref))`).run();
  ready = true;
}

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());

export const dbOf = env => env.DB || env['augielab--stats'] || env['augielab-stats'] || env.augielab_stats;

export async function onRequestPost({ request, env }) {
  const DB = dbOf(env);
  const done = new Response(null, { status: 204 });
  try {
    if (!DB) return done;
    const b = await request.json().catch(() => ({}));
    const origin = request.headers.get('origin') || '';
    const fam = FAM_ORIGIN.test(origin);
    const page = fam ? (FAM_PAGES.includes(b.page) ? b.page : null) : (PAGES.includes(b.page) ? b.page : null);
    const kind = KINDS.includes(b.kind) ? b.kind : null;
    if (!page || !kind) return done;
    // Only our own pages may count, and each beacon (sent every 8 s at most) gets a sensible ceiling.
    const sameSite = request.headers.get('sec-fetch-site') === 'same-origin';
    if (!fam && !sameSite && !/^https:\/\/([a-z0-9-]+\.)?augielab\.(dev|pages\.dev)$/.test(origin)) return done;
    const ceiling = kind === 'view' ? 1 : kind[0] === 'k' ? 5000 : 500;
    const n = Math.min(ceiling, Math.max(1, parseInt(b.n, 10) || 1));
    const country = page === 'fam:amail' ? '' : (request.cf && request.cf.country) || '??';   // the family message board: totals only, no country
    let ref = '';
    if (kind === 'view' && b.ref && page !== 'fam:amail') {
      try { const h = new URL(b.ref).hostname.replace(/^www\./, ''); if (!OWN_HOST.test(h)) ref = h.slice(0, 60); } catch (e) {}
    }
    await ensureTable(DB);
    await DB.prepare(`INSERT INTO hits (day, page, kind, country, ref, n) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      ON CONFLICT (day, page, kind, country, ref) DO UPDATE SET n = n + excluded.n`)
      .bind(today(), page, kind, country, ref, n).run();
    // Which network the visit came from (Cloudflare's name for the IP owner, e.g. "Comcast Cable" or a company).
    // Only the organization name is kept: no IP address, nothing about the person.
    // Its own try, after the page view is saved, so a problem here never loses the view.
    if (kind === 'view' && !fam) {
      try {
        const org = String((request.cf && request.cf.asOrganization) || 'unknown').slice(0, 80);
        if (!netsReady) { await DB.prepare('CREATE TABLE IF NOT EXISTS nets (day TEXT, page TEXT, org TEXT, n INTEGER, PRIMARY KEY (day, page, org))').run(); netsReady = true; }
        await DB.prepare('INSERT INTO nets (day, page, org, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, page, org) DO UPDATE SET n = n + 1').bind(today(), page, org).run();
      } catch (e) {}
    }
  } catch (e) {}
  return done;
}
