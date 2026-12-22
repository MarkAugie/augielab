// Threatcon: several CISA KEV flaws in one product share one row, and none is lost.
// The rows are real CISA entries from December 2026. Nothing here calls the network.
// Run from the repo folder:  node scripts/tests/threatcon-kev-groups.test.mjs
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const api = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'functions', 'api'), tmp = mkdtempSync(join(tmpdir(), 'tc-kev-'));
for (const f of ['threatcon.js', 'keep.js', 'hit.js', 'read-tiles.js']) copyFileSync(join(api, f), join(tmp, f));
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
const { kevGroups, foldKev } = await import(pathToFileURL(join(tmp, 'threatcon.js')).href);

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
rmSync(tmp, { recursive: true, force: true });
console.log(`${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
