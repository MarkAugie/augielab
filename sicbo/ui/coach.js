// The coach: what one bet is really worth, and 10,000 rounds of it as a line. Every number comes from the engine.
import { bet, BETS } from '../engine/bets.js';
import { odds } from '../engine/odds.js';
import { chipText, PARTS, paysText, TABLES } from '../engine/tables.js';

const round = (x, d) => (+x.toFixed(d)).toLocaleString('en-US');
export const percent = x => `${round(x * 100, x < .1 ? 1 : 0)}%`;
export const often = o => (o.ways * 4 > 216 ? `about ${Math.round(o.chance * 100)} times in 100` : `about 1 time in ${Math.round(1 / o.chance)}`);
export const shortLine = (id, table) => `${bet(id).name} wins ${percent(odds(bet(id), table).chance)} of rolls`;

export function facts(id, table) {
  const b = bet(id), o = odds(b, table), all = BETS.map(x => odds(x, table).lost), best = o.lost === Math.min(...all), keeps = round(o.edge * 100, 1);
  return {
    chance: `${o.ways} of the 216 ways three dice can land. That is ${often(o)}.`,
    pays: `${paysText(table, b)} for each chip`, fair: `${paysText('fair', b)} for each chip${b.kind === 'number' ? ' (one fair way to pay)' : ''}`,
    house: o.lost ? `${keeps} of every 100 chips you bet, in the long run` : 'Nothing. Nobody has an edge here.',
    verdict: !o.lost ? 'This is the Fair table, so every bet is an even deal. You still win and lose by luck.'
      : best ? 'No bet on this table is cheaper. You will still lose slowly if you play for a long time.'
        : o.edge < .1 ? 'So-so. Small and Big cost you less.'
          : `An expensive bet. The house keeps about ${Math.round(o.edge / (Math.min(...all) / (216 * PARTS)))} times as much as on Small or Big.`,
  };
}
export const betChoices = () => [['Small and Big', ['small', 'big']], ['One number', ['number']], ['Exact total', ['total']], ['Two dice', ['two']], ['Double', ['double']], ['Triple', ['triple', 'any']]]
  .map(([name, kinds]) => `<optgroup label="${name}">${BETS.filter(b => kinds.includes(b.kind)).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}</optgroup>`).join('');

const two = n => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return (Math.round(n / p) * p).toLocaleString('en-US'); };   // 7,234 -> '7,200'
// What usually happens to 1,000 chips at this bet. The plain average alone would mislead: on long shots a few lucky runs pull it far up.
export function usual({ id, chips, table }) {
  const o = odds(bet(id), table), cost = o.edge * chips, tries = Math.floor(1000 / chips);
  if ((1 - o.chance) ** tries > .5) return `Most runs of this bet end after just ${tries} rounds, without one win.`;
  if (!o.lost) return chips * Math.sqrt((1 - o.chance) / o.chance) > 15 ? 'On average nobody gains or loses here, but with this bet most runs still run out of chips.' : 'On average nobody gains or loses here, but bad luck can still empty your pile.';
  return cost * 10000 > 900 ? `On average, 1,000 chips last about ${two(1000 / cost)} rounds at this bet. Often it is fewer, because a few lucky runs go on much longer.` : `On average, 10,000 rounds of this bet cost ${Math.round(cost * 10000).toLocaleString('en-US')} chips. The rest is luck.`;
}
export function story(r, how) {                                // what happened this time, and what usually happens
  const n = r.rounds.toLocaleString('en-US'), left = Math.round(r.parts / PARTS), gain = left - 1000;
  const end = r.broke ? r.parts < PARTS ? `<b>Out of chips after ${n} rounds.</b>` : `<b>Too few chips for another bet after ${n} rounds.</b> You have ${chipText(r.parts, { down: true })} left.`
    : `<b>You end with ${left.toLocaleString('en-US')} chips.</b> That is ${gain ? `${Math.abs(gain).toLocaleString('en-US')} ${gain > 0 ? 'more' : 'fewer'} than you started with` : 'just what you started with'}.`;
  return `${end} You won ${r.wins.toLocaleString('en-US')} of ${n} rounds. ${usual(how)}`;
}
const nice = x => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(k => k >= x); };
const tick = n => (n >= 1e6 ? `${round(n / 1e6, 1)}M` : n >= 1e4 ? `${round(n / 1000, 1)}k` : n.toLocaleString('en-US'));
// One line: your chips. The dashed line is what the odds expect. Drawn at its real size, so the text stays 17 px.
const span = r => (r.broke && r.rounds <= 5000 ? [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(n => n >= r.rounds) : 10000);   // how many rounds the picture is wide
export function drawChart(box, r, { id, chips, table }) {
  const far = span(r), step = Math.max(1, far / 200), line = r.line.filter(([n], k) => n % step === 0 || k === r.line.length - 1), W = Math.max(240, Math.floor(box.clientWidth)), H = 230, L = 62, R = 10, T = 14, B = 34, top = nice(Math.max(1000, r.high / PARTS)), o = odds(bet(id), table);
  const x = n => L + (W - L - R) * n / far, y = c => H - B - (H - T - B) * c / top, at = ([n, p]) => `${x(n).toFixed(1)},${y(p / PARTS).toFixed(1)}`, cost = o.edge * chips, zero = cost > 0 ? Math.min(far, 1000 / cost) : far;
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="Your chips over ${r.rounds.toLocaleString('en-US')} rounds, from 1,000 to ${chipText(r.parts)}. Use the left and right arrow keys to read it, or the table below.">
    ${[0, top / 2, top].map(c => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(c)}" y2="${y(c)}"/><text x="${L - 7}" y="${y(c) + 6}" text-anchor="end">${tick(c)}</text>`).join('')}
    <text x="${L}" y="${H - 8}">0</text><text x="${x(far / 2)}" y="${H - 8}" text-anchor="middle">${(far / 2).toLocaleString('en-US')}</text><text x="${W - R}" y="${H - 8}" text-anchor="end">${far.toLocaleString('en-US')}</text>
    <line class="expect" x1="${x(0)}" y1="${y(1000)}" x2="${x(zero)}" y2="${y(1000 - cost * zero)}"/><polyline class="mine" points="${line.map(at).join(' ')}"/><circle class="end" cx="${x(r.rounds)}" cy="${y(r.parts / PARTS)}" r="5"/>
    <g class="cross" visibility="hidden"><line y1="${T}" y2="${H - B}"/><circle r="5"/></g></svg>
    <p class="keys"><span class="key"><i class="solid"></i>Your chips</span><span class="key"><i class="dash"></i>What the odds expect</span></p><p class="read" aria-live="polite">Slide over the line to read it.</p>`;
  const svg = box.querySelector('svg'), g = box.querySelector('.cross'), read = box.querySelector('.read'); let i = line.length - 1;
  const point = k => { i = Math.max(0, Math.min(line.length - 1, k)); const [n, p] = line[i]; g.setAttribute('visibility', 'visible'); g.firstElementChild.setAttribute('x1', x(n)); g.firstElementChild.setAttribute('x2', x(n)); g.lastElementChild.setAttribute('cx', x(n)); g.lastElementChild.setAttribute('cy', y(p / PARTS)); read.innerHTML = `<b>${chipText(p)}</b> chips after ${n.toLocaleString('en-US')} rounds`; };
  const move = e => { const n = (e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * far; point(line.reduce((a, q, k) => (Math.abs(q[0] - n) < Math.abs(line[a][0] - n) ? k : a), 0)); };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('keydown', e => { const d = { ArrowRight: 4, ArrowLeft: -4, Home: -1e9, End: 1e9 }[e.key]; if (d) { e.preventDefault(); point(i + d); } });
}
export const rowsOf = r => r.line.filter(([n], k) => n % (span(r) / 10) === 0 || k === r.line.length - 1).map(([n, p]) => `<tr><td>${n.toLocaleString('en-US')}</td><td>${chipText(p)}</td></tr>`).join('');
