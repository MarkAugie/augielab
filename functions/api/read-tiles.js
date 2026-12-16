// POST /api/read-tiles  {image: base64 JPEG, style: 'dots'|'nums'}
//   -> {ok, tiles: [{a, b, sure}], note}
// Sends the photo to Claude to read the dominoes. The key lives in the ANTHROPIC_API_KEY secret
// (Cloudflare Pages > Settings > Variables and Secrets). Photos are not stored anywhere.
// A daily cap (MT_DAILY_CAP, default 150 photos) protects the prepaid credit.
import { dbOf, today } from './hit.js';

const MODEL_DEFAULT = 'claude-fable-5-2';   // strongest at reading small numbers and dots
const MODEL_BACKUP = 'claude-opus-5-5';    // used if the key can't use the main model
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const TOOL = {
  name: 'report_tiles',
  description: 'Report every domino tile visible in the photo.',
  input_schema: {
    type: 'object',
    properties: {
      tiles: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            a: { type: 'integer', minimum: 0, maximum: 12, description: 'Number on one half (0 = blank)' },
            b: { type: 'integer', minimum: 0, maximum: 12, description: 'Number on the other half (0 = blank)' },
            a_rows: { type: 'string', description: 'Dot sets only: dots in each row of half a, top to bottom, like "3,2,3" (empty for a blank half or a numeral set)' },
            b_rows: { type: 'string', description: 'Dot sets only: same for half b' },
            sure: { type: 'boolean', description: 'false if glare, blur, an angle or a hidden half makes either number uncertain' },
          },
          required: ['a', 'b', 'sure'],
        },
      },
      note: { type: 'string', description: 'One short sentence for the player if something made the photo hard to read; empty otherwise' },
    },
    required: ['tiles', 'note'],
  },
};

function prompt(style) {
  return `This is a photo of a player's dominoes from a Double-12 set (each half shows 0 to 12; 0 is blank).
First look closely and decide whether this set shows dots (pips) or numerals. Tiles may be scattered, tilted or upside down; read each one in its own orientation.
If NUMERALS: numbers may be upside down. Watch 6 vs 9 closely: on many sets only the 6 has a mark under it (a line or a small smiley-face curve; upside down it looks like a curve ABOVE a "9"), and the 9 has no mark; on others both are underlined. A digit with that curve/line is a 6 even if it looks like a 9 from your angle; an unmarked one that pairs with a marked 6 on the same set is a 9. Use the marks and the direction the other numbers on that tile face. If you cannot tell, set sure to false. Leave a_rows and b_rows empty.
If DOTS: work tile by tile, left to right, row by row of tiles. For each half, write the dots in each row from top to bottom in a_rows / b_rows (for example 8 is often "3,2,3", 10 is "3,2,2,3" or "4,2,4" read by rows, 12 is "3,3,3,3"), then add them up for a and b. Count every dot carefully, one half at a time; dot colors may differ by number but do not rely on color alone. A half is 0 (blank) ONLY if it has no dots at all: if you see any dots on a half, it is not blank, so count them again. Blanks are rare; double-check any 0 before reporting it, and set sure to false if a half might have faint or glared dots.
List every tile you can see exactly once, with the numbers on its two halves. A full Double-12 set has only one of each tile, so the same pair should never appear twice.
If a tile is only partly visible, or glare or blur makes a count uncertain, give your best reading and set sure to false.
Ignore anything that isn't a domino. When you are done, call the report_tiles tool with the result (if you can't use the tool, reply with only JSON like {"tiles":[{"a":12,"b":9,"sure":true}],"note":""}).`;
}

export async function recordUse(env, model, usage) {      // tokens per day+model, for the stats page
  const DB = dbOf(env); if (!DB || !usage) return;
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS api_use (day TEXT, model TEXT, photos INTEGER, tin INTEGER, tout INTEGER, PRIMARY KEY (day, model))').run();
    const tin = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
    await DB.prepare(`INSERT INTO api_use (day, model, photos, tin, tout) VALUES (?1, ?2, 1, ?3, ?4)
      ON CONFLICT (day, model) DO UPDATE SET photos = photos + 1, tin = tin + excluded.tin, tout = tout + excluded.tout`)
      .bind(today(), model, tin, usage.output_tokens || 0).run();
  } catch (e) {}
}

async function underCap(env) {
  const DB = dbOf(env);
  if (!DB) return true;
  const cap = parseInt(env.MT_DAILY_CAP, 10) || 150;
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS photo_use (day TEXT PRIMARY KEY, n INTEGER)').run();
    const row = await DB.prepare(`INSERT INTO photo_use (day, n) VALUES (?1, 1)
      ON CONFLICT (day) DO UPDATE SET n = n + 1 RETURNING n`).bind(today()).first();
    return !row || row.n <= cap;
  } catch (e) { return false; }  // if the counter fails, stop rather than spend
}

export async function onRequestPost({ request, env }) {
  if (!env.ANTHROPIC_API_KEY) return json({ ok: false, error: 'setup' }, 503);

  const origin = request.headers.get('origin') || '';
  if (!/^https:\/\/([a-z0-9-]+\.)?augielab\.(dev|pages\.dev)$/.test(origin)) return json({ ok: false, error: 'origin' }, 403);

  const body = await request.json().catch(() => null);
  const image = body && typeof body.image === 'string' ? body.image.replace(/^data:image\/\w+;base64,/, '') : '';
  if (!image || image.length > 6_000_000) return json({ ok: false, error: 'image' }, 400);
  const style = body.style === 'nums' ? 'nums' : 'dots';

  if (!(await underCap(env))) return json({ ok: false, error: 'cap' }, 429);

  // The model may think first (good for counting dots), so: generous max_tokens, tool_choice auto,
  // and a fallback that reads JSON from plain text if it answers without the tool.
  const main = String(env.MT_MODEL || '').trim() || MODEL_DEFAULT;   // trimmed: a stray space would silently fail over
  let model = main;
  const ask = extra => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': String(env.ANTHROPIC_API_KEY).trim(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({
      model,
      max_tokens: 16000,
      tools: [TOOL],
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
        { type: 'text', text: prompt(style) + (style === 'nums'
          ? '\nThe player says this set shows NUMERALS. Leave a_rows and b_rows empty.'
          : '\nThe player says this set shows DOTS (pips).') },
      ] }],
    }, extra)),
  });

  let r;
  try {
    r = await ask({ tool_choice: { type: 'auto' } });
    // Fall back to the backup model once, only when the main model can't be used: not available to this key
    // (403, 404, or a 400 whose error is not_found or starts with "model:"), or busy (429 rate limit, 529 overloaded).
    const modelProblem = async res => {
      if ([403, 404, 429, 529].includes(res.status)) return true;
      if (res.status !== 400) return false;
      const e = await res.clone().json().catch(() => null), er = (e && e.error) || {};
      return er.type === 'not_found_error' || /^model:/i.test(String(er.message || ''));
    };
    if (model !== MODEL_BACKUP && await modelProblem(r)) { model = MODEL_BACKUP; r = await ask({ tool_choice: { type: 'auto' } }); }
    else if (r.status === 400) r = await ask({});     // other 400s (older/odd model settings): one plain request
  } catch (e) { return json({ ok: false, error: 'network' }, 502); }

  if (!r.ok) {
    const detail = await r.text().catch(() => '');
    const error = r.status === 401 ? 'key' : /credit|billing/i.test(detail) ? 'credit' : 'api';
    return json({ ok: false, error, status: r.status }, 502);
  }
  const data = await r.json().catch(() => null);
  await recordUse(env, ((data && data.model) || model) + '|Mexican Train photos', data && data.usage);
  const content = (data && data.content) || [];
  let input = (content.find(c => c.type === 'tool_use') || {}).input;
  if (!input) {                                       // answered in text instead: look for {"tiles": ...}
    const text = content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    const m = text.match(/\{[\s\S]*"tiles"[\s\S]*\}/);
    try { input = m && JSON.parse(m[0]); } catch (e) {}
  }
  if (!input || !Array.isArray(input.tiles)) return json({ ok: false, error: 'read', stop: data && data.stop_reason }, 502);
  const use = { input };

  const seen = new Set(), tiles = [];
  const rowSum = r => { if (typeof r !== 'string' || !/\d/.test(r)) return null; const n = (r.match(/\d+/g) || []).reduce((x, y) => x + +y, 0); return n <= 12 ? n : null; };
  for (const t0 of use.input.tiles || []) {
    const t = Object.assign({}, t0);
    if (style === 'dots') {                           // dot photos: trust the row-by-row count; disagreement means "check"
      const ra = rowSum(t.a_rows), rb = rowSum(t.b_rows);
      if (ra !== null && ra !== t.a) { t.a = ra; t.sure = false; }
      if (rb !== null && rb !== t.b) { t.b = rb; t.sure = false; }
    }
    const a = Math.max(t.a, t.b), b = Math.min(t.a, t.b);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a > 12 || b < 0) continue;
    const k = `${a}-${b}`; if (seen.has(k)) continue; seen.add(k);
    tiles.push({ a, b, sure: t.sure !== false });
  }
  return json({ ok: true, tiles, note: String(use.input.note || '').slice(0, 200), model: (data && data.model) || model, backup: model !== main });
}
