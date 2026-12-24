// The Scores box: how your chips went, hand by hand. history: [{ game, change, winner }], oldest first.
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0');
export function scoresHtml(history, chips, gameName) {
  if (!history.length) return '<p>No hands yet. Play one, and your chips will show up here.</p>';
  let sum = 0; const line = [0, ...history.map(h => (sum += h.change))], won = history.filter(h => h.winner.split(' and ').includes('You')).length;
  const wins = {}; for (const h of history) for (const w of h.winner.split(' and ')) wins[w] = (wins[w] || 0) + 1;
  const n = history.length, best = Math.max(...history.map(h => h.change));
  return `<p>Your last ${n === 1 ? 'hand' : `${n} hands`}: you won <b>${won}</b>, and you are <b>${sum === 0 ? 'even' : `${sum > 0 ? 'up' : 'down'} ${Math.abs(sum)}`}</b>. You have ${chips} chips.${best > 0 ? ` Your best hand brought ${best}.` : ''}</p>
    ${chart(line)}
    <h3>Hands won</h3><ul class="tally">${Object.entries(wins).sort((a, b) => b[1] - a[1]).map(([who, k]) => `<li><span>${who}</span><b>${k}</b></li>`).join('')}</ul>
    <h3>Hand by hand</h3><ul class="tally">${history.slice().reverse().map((h, i) => `<li><span>${n - i}. ${gameName(h.game)}, ${h.winner} won</span><b>${signed(h.change)}</b></li>`).join('')}</ul>`;
}
// One line, up and down from where you started. Tap or move over it to read a hand.
function chart(line) {
  const W = 320, H = 130, pad = 12, top = Math.max(0, ...line), low = Math.min(0, ...line), span = top - low || 1;
  const x = i => pad + i * (W - 2 * pad) / (line.length - 1), y = v => pad + (top - v) * (H - 2 * pad) / span;
  return `<h3>Up and down over these hands</h3><div class="chart" data-line="${line.join()}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Your chips over ${line.length - 1} hand${line.length === 2 ? '' : 's'}, from ${signed(low)} to ${signed(top)}, now ${signed(line.at(-1))}">
    <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="zero"/><polyline points="${line.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/><circle r="5" cx="${x(line.length - 1)}" cy="${y(line.at(-1))}"/></svg></div>
    <p class="read" role="status">Now: ${signed(line.at(-1))}. The thin line is where you were before them. Tap the chart to read a hand.</p>`;
}
export function readChart(box, clientX) {
  const line = box.dataset.line.split(',').map(Number), r = box.getBoundingClientRect(), W = 320, pad = 12, n = line.length - 1;
  const i = Math.max(0, Math.min(n, Math.round(((clientX - r.left) / r.width * W - pad) / (W - 2 * pad) * n))), H = 130, top = Math.max(0, ...line), span = top - Math.min(0, ...line) || 1;
  const dot = box.querySelector('circle'); dot.setAttribute('cx', pad + i * (W - 2 * pad) / n); dot.setAttribute('cy', pad + (top - line[i]) * (H - 2 * pad) / span);
  box.parentNode.querySelector('.read').textContent = i ? `After hand ${i}: ${signed(line[i])} (${signed(line[i] - line[i - 1])} in that hand).` : 'The start.';
}
