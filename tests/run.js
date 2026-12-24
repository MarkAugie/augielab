// Dave Card's Ultimate Poker tests:  node tests/run.js            (everything, parts run side by side)
//                             node tests/run.js games      (only the parts whose name contains "games")
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';

const dir = fileURLToPath(new URL('./parts/', import.meta.url)), want = process.argv[2] || '';
const parts = readdirSync(dir).filter(f => f.endsWith('.js') && f.includes(want)).sort();
if (!parts.length) { console.log(`No test part is called "${want}"`); process.exit(1); }
let bad = 0; const queue = parts.slice();
async function worker() {
  for (let f; (f = queue.shift());) await new Promise(done => {
    const t = Date.now(), p = spawn(process.execPath, [dir + f]); let out = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', code => {
      if (code !== 0) bad++;
      console.log(`${code === 0 ? 'PASS' : 'FAIL'}  ${f}  (${((Date.now() - t) / 1000).toFixed(1)} s)\n${out.trimEnd().replace(/^/gm, '      ')}`); done();
    });
  });
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism() - 1)) }, worker));
console.log(bad ? `\n${bad} of ${parts.length} parts FAILED` : `\nAll ${parts.length} parts passed`);
process.exit(bad ? 1 : 0);
