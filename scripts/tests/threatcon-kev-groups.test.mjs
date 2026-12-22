// Threatcon: several CISA KEV flaws in one product share one row, and none is lost.
// The rows are real CISA entries from December 2026. Nothing here calls the network.
// Run from the repo folder:  node scripts/tests/threatcon-kev-groups.test.mjs
import { mkdtempSync, copyFileSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const api = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'functions', 'api'), tmp = mkdtempSync(join(tmpdir(), 'tc-kev-'));
for (const f of ['threatcon.js', 'keep.js', 'hit.js', 'read-tiles.js']) copyFileSync(join(api, f), join(tmp, f));
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
const { kevGroups, foldKev, flawIn } = await import(pathToFileURL(join(tmp, 'threatcon.js')).href);

let pass = 0, fail = 0;
const check = (got, want, label) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; if (!ok) console.log('FAIL', label, '| got', JSON.stringify(got), 'want', JSON.stringify(want)); };
let n = 0;
const k = (vendor, product, added, cve = 'CVE-T-' + ++n) => ({ cve, vendor, product, added, name: `${vendor} ${product} Test Vulnerability` });
const sizes = list => { const c = {}; kevGroups(list).forEach(g => { c[g.label] = (c[g.label] || 0) + 1; }); return c; };

const D18 = '2026-12-18', D16 = '2026-12-16';
const mitel = ['146888', '146879', '146868', '146859', '146857', '155117', '155111', '155112'].map(x => k('Mitel', x === '146868' ? 'MiCollab and MiVoice' : 'MiCollab', D18, 'CVE-2026-' + x));
check(sizes(mitel), { 'Mitel MiCollab': 8 }, 'all 8 Mitel flaws, also "MiCollab and MiVoice"');
check(sizes([mitel[2], ...mitel.filter((x, i) => i !== 2)]), { 'Mitel MiCollab': 8 }, 'order does not matter');
check(sizes([...mitel, k('Mitel', 'MiCollab', '2026-12-22')]), { 'Mitel MiCollab': 8 }, 'a flaw added later stays on its own');
check(sizes([k('Acronis', 'Acronis Backup', D18), k('Acronis', 'Acronis Backup', D18)]), { 'Acronis Backup': 2 }, 'vendor name not doubled');
check(sizes([k('Liferay', 'Portal and DXP', D16), k('Liferay', 'Portal and DXP', D16), k('Liferay', 'Portal and DXP', D16)]), { 'Liferay Portal and DXP': 3 }, 'same two-product name');
check(sizes([k('Apple', 'Multiple Products', D16), k('Apple', 'Multiple Products', D16)]), {}, '"Multiple Products" is not a product');
check(sizes([k('Apache', 'HTTP Server', D16), k('Apache', 'Tomcat', D16)]), {}, 'two products of one vendor');
check(sizes([k('Veeam', 'Backup and Replication', D16), k('Veeam', 'Backup and Recovery', D16)]), {}, 'names that only share a word');
check(sizes([k('Cisco', 'Manager', D16), k('Citrix', 'Manager', D16)]), {}, 'same product name, two vendors');
check(sizes([k('X', '', D16), k('X', undefined, D16)]), {}, 'no product name');

const g = kevGroups(mitel);
const items = mitel.map((x, i) => ({ id: 'kev-' + x.cve, cve: x.cve, p: i === 3 ? 1 : 2, kind: 'kev', time: D18 + 'T12:00:00Z', due: i ? '2026-12-21' : '2026-12-20', url: 'https://nvd.nist.gov/vuln/detail/' + x.cve, flaw: 'Test', g: g.get(x.cve) }));
const other = { id: 'news-1', p: 2, kind: 'news', title: 'Other' };
items[5].related = [{ src: 'A', title: 'story', url: 'https://example.com' }];
const out = foldKev([items[0], other, ...items.slice(1)]);
check(out.length, 2, 'one row for the group, plus the other item');
check(out[0].members.map(m => m.cve).sort(), mitel.map(x => x.cve).sort(), 'every CVE number kept');
check([out[0].p, out[0].due, out[0].title], [1, '2026-12-20', 'Actively exploited: Mitel MiCollab, 8 separate flaws.'], 'highest priority, earliest date, title');
check([out[0].related.length, out[0].relatedN], [1, 1], 'related news kept');
check(foldKev([items[0], other]).map(x => x.id), [items[0].id, 'news-1'], 'one flaw left on the wall: a normal row');
// a flaw whose product is not the row's label says which product it is in
const mg = kevGroups(mitel), m868 = { ...mitel[2], name: 'Mitel MiCollab and MiVoice Path Traversal Vulnerability' }, m888 = { ...mitel[0], name: 'Mitel MiCollab SQL Injection Vulnerability' };
check(mitel[2].cve, 'CVE-2026-146868', 'test data: the MiVoice flaw');
check(flawIn(m868, mg.get(m868.cve).label), 'MiCollab and MiVoice: Path Traversal', 'CVE-2026-146868 still says "MiCollab and MiVoice"');
check(flawIn(m888, mg.get(m888.cve).label), 'SQL Injection', 'a flaw in the row\'s own product has no prefix');
check(flawIn(m888, undefined), 'SQL Injection', 'a flaw on its own row has no prefix');

// product names that differ only in symbols stay separate rows
const sdk = [k('Acme', 'C++ SDK', D16), k('Acme', 'C++ SDK', D16), k('Acme', 'C# SDK', D16), k('Acme', 'C# SDK', D16)], sg = kevGroups(sdk);
check(sizes(sdk), { 'Acme C++ SDK': 2, 'Acme C# SDK': 2 }, 'C++ SDK and C# SDK are two groups');
check(new Set(sdk.map(x => sg.get(x.cve).id)).size, 2, 'C++ SDK and C# SDK have different ids');
check(foldKev(sdk.map(x => ({ id: 'kev-' + x.cve, cve: x.cve, p: 2, kind: 'kev', time: D16 + 'T12:00:00Z', flaw: 'T', g: sg.get(x.cve) }))).length, 2, 'C++ SDK and C# SDK fold into two rows');

// an open group row shows each flaw's own fix-by date and P1 mark when they differ (the page's own code, run here)
const html = readFileSync(join(api, '..', '..', 'threatcon', 'index.html'), 'utf8');
const cut = (from, to) => { const i = html.indexOf(from), j = html.indexOf(to, i); if (i < 0 || j < 0) throw new Error('not found in page: ' + from); return html.slice(i, j); };
const page = vm.createContext({ Date, Math, Set, Map, String, firstVisit: true, seen: new Map(), NEW_FOR: 0, P: ['', 'P1', 'P2', 'P3', 'P4'], aiOf: new Map(), relOpen: new Set(), ago: () => '1d' });
vm.runInContext([html.match(/^const esc = .*$/m)[0], html.match(/^const safeUrl = .*$/m)[0], html.match(/^const local = .*$/m)[0], html.match(/^const isNew = .*$/m)[0],
  cut('function relAll(', '\nfunction row('), cut('// ids of every flaw', '// fill a pane'), cut('const dueText = ', '\nfunction renderTicker'), 'this.groupRow = groupRow;'].join('\n'), page);
const lr = ['2026-12-19', '2026-12-30', '2026-12-30'].map(due => ({ ...k('Liferay', 'Portal and DXP', D16), due }));
const lg = kevGroups(lr), lq = foldKev(lr.map((x, i) => ({ id: 'kev-' + x.cve, cve: x.cve, p: i ? 2 : 1, kind: 'kev', time: D16 + 'T12:00:00Z', due: x.due, flaw: flawIn(x, lg.get(x.cve).label), url: 'https://nvd.nist.gov/vuln/detail/' + x.cve, g: lg.get(x.cve) })));
const lh = page.groupRow(lq[0], 'q').split('<ul class="fl">')[1];
check(['2026-12-19', '2026-12-30'].map(d => lh.includes(d)), [true, true], 'Liferay Portal and DXP shows both 2026-12-19 and 2026-12-30');
check((lh.match(/class="mp">P1</g) || []).length, 1, 'one P1 mark, on the P1 flaw');
check(/CVE-T-\d+<\/span> /.test(lh), true, 'a space between the CVE number and the flaw text');
const same = page.groupRow(foldKev(lr.map(x => ({ id: 'kev-' + x.cve, cve: x.cve, p: 2, kind: 'kev', time: D16 + 'T12:00:00Z', due: '2026-12-30', flaw: 'T', url: '', g: lg.get(x.cve) })))[0], 'q').split('<ul class="fl">')[1];
check([same.includes('2026-12-30'), same.includes('class="mp"')], [false, false], 'no per-flaw date or mark when they are all the same');
const rq = foldKev(lr.map((x, i) => ({ id: 'kev-' + x.cve, cve: x.cve, p: 2, kind: 'kev', time: D16 + 'T12:00:00Z', flaw: 'T', url: '', g: lg.get(x.cve),
  related: [1, 2].map(j => ({ src: 'S', title: 'story ' + i + j, url: 'https://example.com/' + i + j })) })))[0];
check([rq.related.length, rq.relatedN, page.groupRow(rq, 'q').includes('<details class="rld"')], [6, 6, true], 'related news under a group gets the full list of links');
rmSync(tmp, { recursive: true, force: true });
console.log(`${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
