// The betting table: four groups of spots. On a phone they are tabs, on a wide screen they are all there at once.
import { BETS } from '../engine/bets.js';
import { chipText, paysText, shortText } from '../engine/tables.js';
import { chipFor, die } from './draw.js';

const of = kind => BETS.filter(b => b.kind === kind);
const GROUPS = [
  { id: 'main', tab: 'Main', rows: [['', 'halves', [...of('small'), ...of('big')]], ['One number, on any die', 'six', of('number')]] },
  { id: 'totals', tab: 'Totals', rows: [['The exact total', 'seven', of('total')]] },
  { id: 'two', tab: 'Two dice', rows: [['Both numbers show', 'five', of('two')]] },
  { id: 'alike', tab: 'Alike', rows: [['Double: at least two alike', 'six', of('double')], ['Triple: all three alike', 'six', of('triple')], ['', 'one', of('any')]] },
];
export const groupOf = id => GROUPS.find(g => g.rows.some(r => r[2].some(b => b.id === id))).id;

const HALF = { small: ['小', '4 to 10'], big: ['大', '11 to 17'] };
function face(b) {
  if (HALF[b.kind]) return `<span class="han" lang="zh" aria-hidden="true">${HALF[b.kind][0]}</span><b class="word">${b.name}</b><span class="range">${HALF[b.kind][1]}</span>`;
  if (b.kind === 'number') return die(b.n, 'm'); if (b.kind === 'total') return `<b class="sum">${b.total}</b>`;
  if (b.kind === 'two') return `<span class="pair">${die(b.a)}${die(b.b)}</span>`; if (b.kind === 'double') return `<span class="pair">${die(b.n)}${die(b.n)}</span>`;
  if (b.kind === 'triple') return `<span class="tri">${die(b.n)}${die(b.n)}${die(b.n)}</span>`;
  return `<b class="word">Any triple</b>`;
}
const shared = ['number', 'two', 'double', 'triple'];           // these say what they pay once, in the heading
export function buildBoard(tabs, panels, onSpot, onTab) {
  tabs.innerHTML = GROUPS.map(g => `<button type="button" role="tab" id="tab-${g.id}" aria-controls="panel-${g.id}" data-tab="${g.id}"><span>${g.tab}</span><i class="mark" aria-hidden="true"></i></button>`).join('');
  panels.innerHTML = GROUPS.map(g => `<section class="panel" role="tabpanel" id="panel-${g.id}" aria-labelledby="tab-${g.id}">${g.rows.map(([title, cls, bets]) =>
    `${title ? `<h2>${title}${shared.includes(bets[0].kind) ? `<span class="rowpays" data-pays="${bets[0].id}"></span>` : bets[0].kind === 'total' ? '<span class="rowpays">pays × your bet</span>' : ''}</h2>` : ''}<div class="spots ${cls}">${bets.map(b =>
      `<button type="button" class="spot ${b.kind}" data-bet="${b.id}">${face(b)}${shared.includes(b.kind) ? '' : `<span class="pays" data-pays="${b.id}"></span>`}<span class="slot"></span></button>`).join('')}</div>`).join('')}</section>`).join('');
  panels.addEventListener('click', e => { const s = e.target.closest('.spot'); if (s) onSpot(s.dataset.bet, s); });
  tabs.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) onTab(t.dataset.tab); });
  tabs.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const i = GROUPS.findIndex(g => g.id === document.activeElement.dataset.tab), n = GROUPS[(i + d + GROUPS.length) % GROUPS.length].id; onTab(n); tabs.querySelector(`[data-tab="${n}"]`).focus(); });
}

// result = null while betting; after a roll { lit: Set of winning spots, wins: Map id -> parts won }
export function drawBoard({ table, bets, tab, result, locked }) {
  for (const e of document.querySelectorAll('[data-pays]')) { const p = paysText(table, BETS.find(b => b.id === e.dataset.pays)); e.textContent = e.classList.contains('rowpays') || e.closest('.halves, .one') ? `pays ${p}` : `×${p}`; }
  for (const g of GROUPS) {
    const ids = g.rows.flatMap(r => r[2].map(b => b.id)), t = document.getElementById(`tab-${g.id}`), on = g.id === tab, money = ids.reduce((s, id) => s + (bets[id] || 0), 0), won = result && ids.some(id => result.wins.has(id));
    t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; document.getElementById(`panel-${g.id}`).classList.toggle('on', on);
    t.querySelector('.mark').textContent = won ? '★' : money ? '●' : ''; t.setAttribute('aria-label', g.tab + (won ? ', you won here' : money ? `, ${money} chips here` : ''));
  }
  for (const b of BETS) {
    const e = document.querySelector(`[data-bet="${b.id}"]`), n = bets[b.id] || 0, win = result?.wins.get(b.id), lit = !!result?.lit.has(b.id);
    e.classList.toggle('lit', lit); e.classList.toggle('won', win !== undefined); e.classList.toggle('lost', !!result && n > 0 && win === undefined);
    e.querySelector('.slot').innerHTML = win !== undefined ? `<span class="win">+${shortText(win)}</span>` : n ? `<span class="pile c${chipFor(n)}">${n}</span>` : '';
    e.setAttribute('aria-label', `${b.name}, pays ${paysText(table, b)}${n ? `, ${n} chip${n === 1 ? '' : 's'} on it` : ''}${win !== undefined ? `, won ${chipText(win)}` : result && n ? ', lost' : lit ? ', winning spot' : ''}`);
    e.setAttribute('aria-disabled', !!locked);
  }
}
