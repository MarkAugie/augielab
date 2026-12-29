// Newscon podcast: the POST /api/news handler with a real SQL database (in memory), made-up feeds and a stand-in for Claude.
// Nothing here calls the network. Needs Node 22.5 or newer.  Run:  node scripts/tests/newscon-podcast.test.mjs
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const api = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'functions', 'api'), tmp = mkdtempSync(join(tmpdir(), 'nc-pod-'));
for (const f of ['news.js', 'keep.js', 'hit.js', 'read-tiles.js']) copyFileSync(join(api, f), join(tmp, f));
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
let pass = 0, fail = 0;
const ok = (c, label, extra = '') => { c ? pass++ : fail++; if (!c) console.log('FAIL', label, extra); };

// ---- stand-ins: D1, the cache, the feeds and Claude ----
const db = new DatabaseSync(':memory:');
const stmt = (sql, args = []) => { const q = sql.replace(/\?(\d+)/g, '?$1');
  const named = args; const run = m => { const p = db.prepare(q); return p[m](...named.map(x => x === undefined ? null : x)); };
  return { bind: (...a) => stmt(sql, a), run: async () => (run('run'), {}), first: async () => run('get') ?? null, all: async () => ({ results: run('all') }) }; };
const DB = { prepare: sql => stmt(sql), batch: async l => { for (const x of l) await x.run(); } };
globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => {} } };
const rfc = min => new Date(Date.now() - min * 60e3).toUTCString();
let extra = '', calls = 0, sent = null, mode = 'good';
const words = ['Harbor bridge opens', 'Senate votes on budget', 'Comet passes Earth', 'Chip maker expands plant', 'Orchestra finds lost score', 'Glacier study published', 'Airline cancels flights', 'Vaccine trial begins', 'Rover reaches crater', 'Museum returns statue', 'Dam repair finished', 'Whale count rises'];
const rss = host => `<rss><channel>${extra}${words.map((w, i) => `<item><title>${w} ${host.replace(/\W/g, '')}${i}</title><link>https://${host}/${i}</link><description>Teaser ${i} from ${host}.</description><pubDate>${rfc(30 + i * 9)}</pubDate></item>`).join('')}</channel></rss>`;
const script = req => { const n = (req.messages[0].content.match(/^\d+ \| /gm) || []).length;
  return Array.from({ length: n }, (_, k) => ({ i: k + 1, lines: [{ v: 'A', t: `Story ${k + 1}. <b>Costs</b> 3.7 million. See https://x.y/z` }, { v: 'B', t: 'What do the reports leave open?' }] })); };
globalThis.fetch = async (u, o) => { u = String(u.url || u);
  if (!u.includes('api.anthropic.com')) return new Response(rss(new URL(u).hostname));
  calls++; sent = JSON.parse(o.body);
  if (mode === 'down') return new Response('{"error":{"message":"overloaded"}}', { status: 529 });
  let segments = script(sent); if (mode === 'junk') segments = [{ i: 99, lines: [{ v: 'A', t: 'x' }] }, null, { i: 1 }, { i: 1, lines: 'no' }];
  if (mode === 'mixed') segments = [...segments.slice().reverse(), segments[0]];
  return new Response(JSON.stringify({ model: 'claude-haiku-5-5', usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'tool_use', name: 'show', input: { segments } }] })); };
const M = await import(pathToFileURL(join(tmp, 'news.js')).href);
const env = { DB, ANTHROPIC_API_KEY: 'k' };
const press = async (e = env, origin = 'https://augielab.dev') => (await M.onRequestPost({ request: new Request('https://augielab.dev/api/news', { method: 'POST', headers: { origin } }), env: e })).json();
const back = min => db.prepare(`UPDATE news_meta SET made = ? WHERE k = 'podcast'`).run(new Date(Date.now() - min * 60e3).toISOString());

ok((await press(env, 'https://evil.example')).error === 'origin' && calls === 0, 'other sites are refused');
ok((await press({ ...env, NEWS_PODCAST_CAP: '0' })).error === 'off', 'cap 0 turns it off');
const one = await press();
ok(one.ok && one.segs.length === 12 && calls === 1, 'first press writes a show', JSON.stringify(one).slice(0, 200));
const shown = await (await M.onRequestGet({ request: new Request('https://augielab.dev/api/news?podcast=1'), env })).json();
ok(shown.made === one.made && shown.segs.length === 12 && calls === 1, 'the last show can be read without making one');
ok(shown.from.length === 12 && shown.from.every(f => f.src.length && f.src[0][1]) && !one.from, 'the headlines it was written from are kept with it');
ok(!/[<>]|https?:/.test(JSON.stringify(one.segs.map(g => g.lines))) && /3\.7 million/.test(one.segs[0].lines[0].t), 'plain text only');
ok(/teaser: Teaser/.test(sent.messages[0].content) && /<stories>/.test(sent.messages[0].content), 'Claude gets the headlines and teasers');
ok((await press()).made === one.made && calls === 1, 'pressed again: same show, no new call');
back(40); ok((await press()).ok && calls === 1, 'same stories 40 minutes later: no new call');
extra = Array.from({ length: 3 }, () => `<item><title>Volcano erupts near capital city tonight</title><link>https://big.example/v</link><description>Ash cloud.</description><pubDate>${rfc(1)}</pubDate></item>`).join('');
const two = await press();
ok(calls === 2 && two.made !== one.made && /Volcano/.test(sent.messages[0].content.split('\n').slice(1, 3).join()), 'news changed: a new show, led by the new story', sent.messages[0].content.slice(0, 200));
const force = () => { back(200); };
mode = 'mixed'; force(); const mix = await press();
ok(mix.segs.length === 12 && new Set(mix.segs.map(g => g.id)).size === 12 && /^Story 1\./.test(mix.segs[0].lines[0].t), 'reordered and doubled segments put right');
for (const m of ['junk', 'down']) { mode = m; force(); const r = await press(); ok(r.ok && r.old && r.segs.length === 12, `${m}: the last show is given, marked old`); }
ok(db.prepare(`SELECT busy FROM news_meta WHERE k = 'podlock'`).get().busy === null, 'lock released after a failure');
back(60 * 7); ok((await press()).error === 'unavailable', 'a failure with nothing recent: an error');
mode = 'good'; db.prepare(`UPDATE news_meta SET busy = ? WHERE k = 'podlock'`).run(String(Date.now())); ok((await press()).busy === true, 'someone else is making one');
db.prepare(`UPDATE news_meta SET busy = ? WHERE k = 'podlock'`).run(String(Date.now() - 200e3)); ok((await press()).ok, 'a stuck lock expires');
force(); const c0 = calls, used = db.prepare(`SELECT n FROM news_use WHERE day LIKE 'pod %'`).get().n;
ok((await press({ ...env, NEWS_PODCAST_CAP: String(used) })).old && calls === c0, 'daily limit: the last show, no call');
const get = await (await M.onRequestGet({ request: new Request('https://augielab.dev/api/news'), env })).json();
ok(get.ok && get.stories.length >= 12 && get.top.length === 12, 'the normal page still works');
// who gets picked
const S = (id, topic, score, x = {}) => ({ id, topic, score, h: id, ...x });
const pick = M.podPick([...Array.from({ length: 10 }, (_, i) => S('w' + i, 'world', 50 - i)), S('u', 'us', 5), S('t', 'tech', 4), S('s', 'sci', 3, { good: true }), S('b', 'biz', 2), S('o1', 'ore', 1), S('o2', 'ore', .9), S('o3', 'ore', .8)]).map(s => s.id);
ok(['u', 't', 's', 'b', 'o1', 'o2'].every(x => pick.includes(x)) && pick.length <= 12 && pick[0] === 'w0' && pick.at(-1) === 's', 'every topic heard, two from Oregon, good news last', pick.join());
rmSync(tmp, { recursive: true, force: true });
console.log(`${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
