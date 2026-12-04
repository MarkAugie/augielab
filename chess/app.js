// AugieLab Chess Replay. Everything runs in the browser: chess.js for the rules,
// Stockfish (WASM, in a Web Worker) for the analysis. Games never leave the device.
import { Chess } from './vendor/chess.js';
import { PIECES } from './vendor/pieces.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const track = (k, n) => { try { window.labTrack && window.labTrack(k, n); } catch (e) {} };

// ---------------------------------------------------------------- move grades
const KINDS = {
  brilliant:  { label: 'Brilliant',  icon: '!!', color: 'var(--brilliant)', nag: '$3', sym: '!!' },
  only:       { label: 'Only move',  icon: '!',  color: 'var(--only)',      nag: '$1', sym: '!' },
  best:       { label: 'Best move',  icon: '★',  color: 'var(--best)',      nag: '',   sym: '' },
  excellent:  { label: 'Excellent',  icon: '👍', color: 'var(--excellent)', nag: '',   sym: '' },
  good:       { label: 'Good',       icon: '✓',  color: 'var(--good)',      nag: '',   sym: '' },
  inaccuracy: { label: 'Inaccuracy', icon: '?!', color: 'var(--inacc)',     nag: '$6', sym: '?!' },
  mistake:    { label: 'Mistake',    icon: '?',  color: 'var(--mistake)',   nag: '$2', sym: '?' },
  blunder:    { label: 'Blunder',    icon: '??', color: 'var(--blunder)',   nag: '$4', sym: '??' },
  forced:     { label: 'Forced',     icon: '→',  color: 'var(--forced)',    nag: '',   sym: '' },
};
const BAD = ['inaccuracy', 'mistake', 'blunder'];
const MOMENT = ['brilliant', 'mistake', 'blunder'];

const PRESETS = {
  quick: { depth: 11, ms: 500,  per: 0.35, label: 'Quick' },
  std:   { depth: 15, ms: 1400, per: 0.9,  label: 'Standard' },
  deep:  { depth: 20, ms: 4000, per: 2.6,  label: 'Deep' },
};
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
const lineCp = l => l.mate != null ? (l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10) : l.cp;

// ---------------------------------------------------------------- PGN reading
function splitPgn(text) {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const games = []; let cur = []; let sawMoves = false;
  for (const ln of lines) {
    const t = ln.trim();
    if (t.startsWith('[') && sawMoves) { games.push(cur.join('\n')); cur = []; sawMoves = false; }
    if (t && !t.startsWith('[') && !t.startsWith('%')) sawMoves = true;
    cur.push(ln);
  }
  if (cur.join('').trim()) games.push(cur.join('\n'));
  return games.filter(g => /[a-hNBRQKO]/.test(g.replace(/\[[^\]]*\]/g, '')));
}
function cleanMoves(pgn) {
  const head = (pgn.match(/^\s*(\[[^\]]*\]\s*)*/) || [''])[0];
  let body = pgn.slice(head.length);
  body = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  let prev; do { prev = body; body = body.replace(/\([^()]*\)/g, ' '); } while (body !== prev);
  body = body.replace(/\$\d+/g, ' ').replace(/[!?]+/g, '')
    .replace(/(^|[\s.])0-0-0(?=[\s+#]|$)/g, '$1O-O-O').replace(/(^|[\s.])0-0(?=[\s+#]|$)/g, '$1O-O')
    .replace(/\be\.p\./gi, '');
  return head + '\n' + body.replace(/\s+/g, ' ').trim();
}
function readGame(pgn) {
  let c = new Chess();
  try { c.loadPgn(pgn, { strict: false }); }
  catch (e) { c = new Chess(); c.loadPgn(cleanMoves(pgn), { strict: false }); }
  const headers = c.getHeaders();
  const moves = c.history({ verbose: true });
  if (!moves.length) throw new Error('no moves');
  const fens = [moves[0].before, ...moves.map(m => m.after)];
  const legal = fens.map(f => { try { return new Chess(f).moves().length; } catch (e) { return 2; } });
  const sans = moves.map(m => m.san).join(' ');
  const key = 'g' + hash([headers.White, headers.Black, headers.Date, sans].join('|'));
  return { headers, moves, fens, legal, key, white: headers.White || 'White', black: headers.Black || 'Black', result: headers.Result || '*' };
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

// ---------------------------------------------------------------- Stockfish
class Engine {
  constructor() { this.w = null; this.wait = null; this.lines = {}; this.ready = null; }
  start() {
    if (this.ready) return this.ready;
    this.ready = new Promise((res, rej) => {
      try { this.w = new Worker('vendor/stockfish-19-lite-single.js'); } catch (e) { rej(e); return; }
      this.w.onerror = e => rej(e);
      this.w.onmessage = e => this.onLine(String(e.data));
      this.waitFor = { re: /^uciok/, res: () => { this.send('setoption name MultiPV value 2'); this.send('setoption name Hash value 32'); this.waitFor = { re: /^readyok/, res }; this.send('isready'); } };
      this.send('uci');
      setTimeout(() => rej(new Error('Stockfish did not start')), 30000);
    });
    return this.ready;
  }
  send(c) { this.w.postMessage(c); }
  onLine(s) {
    if (this.waitFor && this.waitFor.re.test(s)) { const r = this.waitFor.res; this.waitFor = null; r(); return; }
    if (s.startsWith('info') && s.includes(' pv ') && !/ (lower|upper)bound /.test(s)) {
      const t = s.split(' '); const o = { mp: 1 };
      for (let i = 1; i < t.length; i++) {
        if (t[i] === 'depth') o.depth = +t[++i];
        else if (t[i] === 'multipv') o.mp = +t[++i];
        else if (t[i] === 'score') { const k = t[++i]; const v = +t[++i]; if (k === 'cp') o.cp = v; else o.mate = v; }
        else if (t[i] === 'pv') { o.pv = t.slice(i + 1, i + 9); break; }
      }
      this.lines[o.mp] = o;
    } else if (s.startsWith('bestmove') && this.wait) {
      const done = this.wait; this.wait = null;
      const out = [this.lines[1], this.lines[2]].filter(Boolean).map(l => ({ cp: l.cp, mate: l.mate, pv: l.pv, depth: l.depth }));
      if (!out.length) { const bm = s.split(' ')[1]; out.push({ cp: 0, pv: [bm], depth: 0 }); }
      done(out);
    }
  }
  analyse(fen, p) {
    return new Promise(res => { this.lines = {}; this.wait = res; this.send('position fen ' + fen); this.send(`go depth ${p.depth} movetime ${p.ms}`); });
  }
  newGame() { this.send('ucinewgame'); this.send('isready'); }
  stop() { if (this.w && this.wait) this.send('stop'); }
}
const engine = new Engine();

// ---------------------------------------------------------------- state
const S = {
  games: [], g: null, idx: 0, orient: 'w', an: null, grades: [], preset: store.get('chess-preset', 'std'),
  running: false, cancel: false, playing: null, quiz: null, me: store.get('chess-me', ''), sound: store.get('chess-sound', true),
};

// ---------------------------------------------------------------- loading
function loadText(text, label) {
  const err = $('loadErr'); err.classList.add('hidden');
  const parts = splitPgn(text); const games = []; let bad = 0;
  for (const p of parts) { try { games.push(readGame(p)); } catch (e) { bad++; } }
  if (!games.length) {
    err.textContent = 'I couldn\'t find any chess moves in that. It should be a .pgn file, or moves like "1. e4 e5 2. Nf3".';
    err.classList.remove('hidden'); return;
  }
  S.games = games;
  if (bad) toast(`Loaded ${games.length} game${games.length > 1 ? 's' : ''}; ${bad} couldn't be read.`);
  rememberAll();
  if (games.length === 1) openGame(games[0]); else showList(label);
}
function rememberAll() {
  const h = store.get('chess-history', {});
  for (const g of S.games) {
    const o = h[g.key] || {};
    h[g.key] = { ...o, w: g.white, b: g.black, r: g.result, d: g.headers.Date || '', n: g.moves.length };
  }
  store.set('chess-history', h);
}

function showList(label) {
  $('loader').classList.add('hidden'); $('view').classList.add('hidden'); $('listView').classList.remove('hidden');
  $('listTitle').textContent = `${S.games.length} games${label ? ' in ' + label : ''}`;
  fillMe(); renderRecord();
  const box = $('games'); box.innerHTML = '';
  const hist = store.get('chess-history', {});
  S.games.forEach(g => {
    const b = document.createElement('button'); b.className = 'game'; b.type = 'button';
    const done = hist[g.key] && hist[g.key].acc;
    b.innerHTML = `<div><div class="who">${esc(g.white)} <span style="color:var(--dim)">vs</span> ${esc(g.black)}</div>
      <div class="meta">${esc(niceDate(g.headers.Date))} · ${Math.ceil(g.moves.length / 2)} moves${g.headers.Opening ? ' · ' + esc(g.headers.Opening) : ''}</div></div>
      <div><div class="res">${esc(resText(g.result))}</div>${done ? '<div class="done">✓ analyzed</div>' : ''}</div>`;
    b.addEventListener('click', () => openGame(g));
    box.appendChild(b);
  });
}
function fillMe() {
  const counts = {};
  const hist = store.get('chess-history', {});
  for (const k in hist) for (const n of [hist[k].w, hist[k].b]) if (n) counts[n] = (counts[n] || 0) + 1;
  for (const g of S.games) for (const n of [g.white, g.black]) counts[n] = (counts[n] || 0) + 1;
  const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  if (!S.me || !counts[S.me]) S.me = names[0] || '';
  const sel = $('meSel'); sel.innerHTML = names.map(n => `<option${n === S.me ? ' selected' : ''}>${esc(n)}</option>`).join('');
}
function renderRecord() {
  const hist = store.get('chess-history', {});
  const opp = {}; let accSum = 0, accN = 0;
  for (const k in hist) {
    const h = hist[k]; if (h.w !== S.me && h.b !== S.me) continue;
    const meW = h.w === S.me; const o = meW ? h.b : h.w;
    const r = opp[o] || (opp[o] = { w: 0, l: 0, d: 0, live: 0 });
    if (h.r === '1/2-1/2') r.d++; else if (h.r === '1-0') meW ? r.w++ : r.l++; else if (h.r === '0-1') meW ? r.l++ : r.w++; else r.live++;
    if (h.acc) { accSum += meW ? h.acc.w : h.acc.b; accN++; }
  }
  const cards = Object.entries(opp).sort((a, b) => (b[1].w + b[1].l + b[1].d) - (a[1].w + a[1].l + a[1].d)).slice(0, 5).map(([o, r]) =>
    `<div class="rec"><span>you vs ${esc(o)}</span><b>${r.w}–${r.l}${r.d ? '–' + r.d : ''}</b><span>won–lost${r.d ? '–drawn' : ''}${r.live ? ` · ${r.live} still going` : ''}</span></div>`);
  if (accN) cards.push(`<div class="rec"><span>your average accuracy</span><b>${Math.round(accSum / accN)}%</b><span>over ${accN} analyzed game${accN > 1 ? 's' : ''}</span></div>`);
  $('record').innerHTML = cards.join('') || '<span style="color:var(--dim)">Your record shows up here.</span>';
}

// ---------------------------------------------------------------- open a game
function openGame(g) {
  stopPlay(); exitQuiz(true); wodReset();
  S.g = g; S.idx = 0;
  S.orient = (S.me && g.black === S.me) ? 'b' : 'w';
  $('loader').classList.add('hidden'); $('listView').classList.add('hidden'); $('view').classList.remove('hidden');
  $('backList').textContent = S.games.length > 1 ? '← All games' : '← Load another game';
  const cached = store.get('chess-an:' + g.key, null);
  S.an = cached && cached.pos && cached.pos.length === g.fens.length ? cached : { preset: S.preset, pos: [] };
  computeGrades();
  buildBoard(); renderPlayers(); renderMoves(); renderGraph(); renderMoments(); renderStory();
  setIdx(0, false);
  const done = S.an.pos.filter(Boolean).length === g.fens.length;
  $('startCard').classList.toggle('hidden', done); $('prog').classList.add('hidden');
  updateDepthNote();
  scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------------------------------------------------------------- analysis run
async function analyzeGame() {
  const g = S.g; if (!g || S.running || wodBusy) return;
  if (!fairGate($('fairBox'), analyzeGame)) return;
  const p = PRESETS[S.preset];
  if (S.an.preset !== S.preset) S.an = { preset: S.preset, pos: [] };
  S.running = true; S.cancel = false;
  $('startCard').classList.add('hidden'); $('prog').classList.remove('hidden');
  $('progText').textContent = 'Waking up Stockfish…'; $('progBar').style.width = '0%';
  try { await engine.start(); } catch (e) {
    $('progText').textContent = 'Stockfish could not start in this browser. Try Chrome, Edge, Firefox or Safari on a recent device.';
    S.running = false; return;
  }
  engine.newGame();
  const N = g.fens.length; const t0 = performance.now(); let did = 0;
  for (let i = 0; i < N; i++) {
    if (S.cancel) break;
    if (S.an.pos[i]) continue;
    const c = new Chess(g.fens[i]);
    if (c.isCheckmate()) S.an.pos[i] = { term: 'mate' };
    else if (c.isGameOver()) S.an.pos[i] = { term: 'draw' };
    else {
      const lines = await engine.analyse(g.fens[i], p);
      if (S.cancel || S.g !== g) break;
      S.an.pos[i] = { lines };
    }
    did++;
    computeGrades(i);
    const frac = (i + 1) / N; const el = (performance.now() - t0) / 1000; const left = did > 3 ? Math.round(el / did * (N - i - 1)) : null;
    $('progText').textContent = `Stockfish is studying move ${Math.ceil((i + 1) / 2)} of ${Math.ceil((N - 1) / 2)}${left != null ? ` · about ${fmtSec(left)} left` : ''}`;
    $('progBar').style.width = (frac * 100).toFixed(1) + '%';
    if (i % 2 === 0 || i === N - 1) { renderGraph(); renderPlayers(); renderMoves(); }
    if (S.idx === i || S.idx === i + 1) renderComment();
  }
  S.running = false;
  if (S.g !== g) return;
  const complete = S.an.pos.filter(Boolean).length === N;
  if (complete) {
    store.set('chess-an:' + g.key, S.an);
    const acc = accuracies(); const h = store.get('chess-history', {});
    h[g.key] = { ...(h[g.key] || {}), w: g.white, b: g.black, r: g.result, d: g.headers.Date || '', n: g.moves.length, acc: { w: Math.round(acc.w), b: Math.round(acc.b) } };
    store.set('chess-history', h);
    track('analyze');
    $('prog').classList.add('hidden');
    toast('Analysis done. Press ▶ to watch the replay.');
  } else {
    $('progText').textContent = 'Stopped. Press Analyze to finish the rest.';
    $('startCard').classList.remove('hidden'); $('prog').classList.add('hidden');
  }
  renderGraph(); renderPlayers(); renderMoves(); renderMoments(); renderStory(); renderComment(); drawExtras();
}

// ---------------------------------------------------------------- grading
function stm(fen) { return fen.split(' ')[1]; }
function cpSTM(pos) { if (!pos) return null; if (pos.term === 'mate') return -10000; if (pos.term === 'draw') return 0; return lineCp(pos.lines[0]); }
function whiteWin(i) { const pos = S.an.pos[i]; const v = cpSTM(pos); if (v == null) return null; const w = winPct(v); return stm(S.g.fens[i]) === 'w' ? w : 100 - w; }
function whiteCp(i) { const pos = S.an.pos[i]; const v = cpSTM(pos); if (v == null) return null; return stm(S.g.fens[i]) === 'w' ? v : -v; }
function material(fen) {
  let w = 0, b = 0;
  for (const ch of fen.split(' ')[0]) { const l = ch.toLowerCase(); if (VAL[l] != null) { if (ch === l) b += VAL[l]; else w += VAL[l]; } }
  return { w, b };
}
function playLine(fen, ucis, n = 99) {
  const c = new Chess(fen); const out = [];
  for (const u of (ucis || []).slice(0, n)) {
    try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }); out.push({ san: m.san, fen: c.fen(), m }); } catch (e) { break; }
  }
  return out;
}
const uciOf = m => m.from + m.to + (m.promotion || '');

function computeGrades(only) {
  const g = S.g; const N = g.moves.length;
  if (only == null) { S.grades = []; for (let i = 0; i < N; i++) S.grades[i] = grade(i); return; }
  for (const i of [only - 1, only]) if (i >= 0 && i < N) S.grades[i] = grade(i);
}
function grade(i) {
  const g = S.g; const a = S.an.pos[i], b = S.an.pos[i + 1];
  if (!a || !b || !a.lines) return null;
  const m = g.moves[i]; const me = m.color; const fen = g.fens[i];
  const best = a.lines[0]; const second = a.lines[1];
  const Wb = winPct(lineCp(best));
  const Wa = 100 - winPct(cpSTM(b));
  const played = uciOf(m); const isBest = best.pv && best.pv[0] === played;
  let loss = isBest ? 0 : Math.max(0, Wb - Wa);
  if (second && second.pv && second.pv[0] === played) loss = Math.max(0, Wb - winPct(lineCp(second)));
  const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
  let kind;
  if (g.legal[i] === 1) kind = 'forced';
  else if (loss >= 15) kind = 'blunder';
  else if (loss >= 10) kind = 'mistake';
  else if (loss >= 5) kind = 'inaccuracy';
  else if (isBest || loss < 0.5) {
    kind = 'best';
    const W2 = second ? winPct(lineCp(second)) : null;
    if (isSacrifice(i) && Wa >= 45 && Wb < 97) kind = 'brilliant';
    else if (W2 != null && Wb - W2 >= 25 && Wb < 97 && Wb > 25 && g.legal[i] > 3 && !(i > 0 && m.captured && g.moves[i - 1].to === m.to)) kind = 'only';
  } else if (loss < 2) kind = 'excellent';
  else kind = 'good';
  const bestLine = best.pv ? playLine(fen, best.pv, 5) : [];
  return { kind, loss, acc, Wb, Wa, me, isBest, best, bestLine, mateBefore: best.mate, text: null };
}
function isSacrifice(i) {
  const g = S.g; const m = g.moves[i]; const me = m.color; const b = S.an.pos[i + 1];
  if (!b || !b.lines || !b.lines[0].pv) return false;
  const side = x => me === 'w' ? x.w - x.b : x.b - x.w;
  const m0 = side(material(g.fens[i]));
  const after = playLine(g.fens[i + 1], b.lines[0].pv, 4);
  if (after.length < 2) return false;
  // after their best reply and our follow-up, still down 2+ points, and still down after two more plies
  const m2 = side(material(after[1].fen)); const m4 = after[3] ? side(material(after[3].fen)) : m2;
  return m2 - m0 <= -2 && m4 - m0 <= -2;
}

// plain-English notes
function noteFor(i) {
  const gr = S.grades[i]; if (!gr) return '';
  if (gr.text) return gr.text;
  const g = S.g; const m = g.moves[i]; const who = m.color === 'w' ? g.white : g.black; const opp = m.color === 'w' ? g.black : g.white;
  const b = S.an.pos[i + 1]; const parts = [];
  const sideMat = (fen, col) => { const x = material(fen); return col === 'w' ? x.w - x.b : x.b - x.w; };
  if (gr.kind === 'forced') parts.push(`The only legal move, so ${esc(who)} had no choice.`);
  if (gr.kind === 'brilliant') {
    const reply = b && b.lines && b.lines[0].pv ? playLine(g.fens[i + 1], b.lines[0].pv, 4) : [];
    parts.push(`A real sacrifice: ${esc(who)} gives up material on purpose, and Stockfish says it works.${reply.length ? ` Its main line goes on ${lineText(reply, i + 1)}.` : ''}`);
  }
  if (gr.kind === 'only') parts.push(`Every other move was clearly worse here. ${esc(who)} found the one that holds.`);
  if (gr.kind === 'best') parts.push(isCheckmateAfter(i) ? 'Checkmate!' : `Exactly what Stockfish would have played.`);
  if (gr.kind === 'excellent' || gr.kind === 'good') parts.push(`A solid move. Stockfish liked ${gr.bestLine[0] ? `<b>${gr.bestLine[0].san}</b>` : 'another move'} a little better, but this keeps the position about the same.`);
  if (BAD.includes(gr.kind)) {
    let why = '';
    const reply = b && b.lines && b.lines[0].pv ? playLine(g.fens[i + 1], b.lines[0].pv, 4) : [];
    if (b && b.lines && b.lines[0].mate != null && b.lines[0].mate > 0) why = `This lets ${esc(opp)} force checkmate in ${b.lines[0].mate}, starting with <b>${reply[0] ? reply[0].san : '…'}</b>.`;
    else if (gr.mateBefore != null && gr.mateBefore > 0) why = `${esc(who)} had a forced checkmate in ${gr.mateBefore} here and missed it.`;
    else if (reply.length) {
      const r0 = reply[0].m; const m0 = sideMat(g.fens[i + 1], m.color); const mEnd = sideMat(reply[Math.min(reply.length, 3) - 1].fen, m.color);
      if (r0.captured && mEnd - m0 <= -2) why = `It leaves the ${NAME[r0.captured]} on ${r0.to} hanging: ${esc(opp)} can take it with <b>${reply[0].san}</b>.`;
      else if (mEnd - m0 <= -2) why = `${esc(opp)} answers <b>${reply[0].san}</b> and wins material (${lineText(reply.slice(0, 3), i + 1)}).`;
    }
    if (!why && gr.bestLine[0] && gr.bestLine[0].m.captured && VAL[gr.bestLine[0].m.captured] >= 3)
      why = `It misses the chance to win a ${NAME[gr.bestLine[0].m.captured]} with <b>${gr.bestLine[0].san}</b>.`;
    if (!why && gr.Wb >= 80 && gr.Wa <= 60) why = `${esc(who)} was winning, and this lets a lot of it slip away.`;
    if (!why) why = `Stockfish's best reply, <b>${reply[0] ? reply[0].san : '…'}</b>, makes ${esc(who)}'s position worse.`;
    parts.push(why);
  }
  gr.text = parts.join(' ');
  return gr.text;
}
function isCheckmateAfter(i) { return S.an.pos[i + 1] && S.an.pos[i + 1].term === 'mate'; }
function lineText(line, startPly) {
  return line.map((x, k) => { const ply = startPly + k; const n = Math.floor(ply / 2) + 1; return (ply % 2 === 0 ? n + '. ' : (k === 0 ? n + '… ' : '')) + x.san; }).join(' ');
}
function moveLabel(i) { const n = Math.floor(i / 2) + 1; return (i % 2 === 0 ? n + '. ' : n + '… ') + S.g.moves[i].san; }
function evalText(i) {
  const pos = S.an.pos[i]; if (!pos) return '';
  if (pos.term === 'mate') return 'checkmate'; if (pos.term === 'draw') return 'draw';
  const l = pos.lines[0]; const flip = stm(S.g.fens[i]) === 'b' ? -1 : 1;
  if (l.mate != null) { const mm = l.mate * flip; return (mm > 0 ? 'White' : 'Black') + ' mates in ' + Math.abs(mm); }
  const v = l.cp * flip / 100; return (v > 0 ? '+' : '') + v.toFixed(1);
}
function plainEval(i) {
  const w = whiteWin(i); if (w == null) return '';
  const g = S.g; const pos = S.an.pos[i];
  if (pos.term === 'mate') return 'Checkmate.'; if (pos.term === 'draw') return 'The game is a draw.';
  const l = pos.lines[0]; if (l.mate != null) { const wm = (stm(g.fens[i]) === 'w') === (l.mate > 0); return `${esc(wm ? g.white : g.black)} has a forced mate in ${Math.abs(l.mate)}.`; }
  const lead = w >= 50 ? g.white : g.black; const d = Math.abs(w - 50);
  if (d < 8) return 'About even.'; if (d < 20) return `${esc(lead)} is a little better.`; if (d < 35) return `${esc(lead)} is clearly better.`; return `${esc(lead)} is winning.`;
}
function accuracies() {
  let w = 0, wn = 0, b = 0, bn = 0;
  S.grades.forEach((gr, i) => { if (!gr) return; if (S.g.moves[i].color === 'w') { w += gr.acc; wn++; } else { b += gr.acc; bn++; } });
  return { w: wn ? w / wn : null, b: bn ? b / bn : null };
}

// ---------------------------------------------------------------- board
const boardEl = $('board'); let pieceEls = {}; const hl = []; let badgeEl, arrowSvg, tapLayer;
function sqXY(sq) { const f = sq.charCodeAt(0) - 97, r = +sq[1]; return S.orient === 'w' ? [f, 8 - r] : [7 - f, r - 1]; }
function place(el, sq) { const [x, y] = sqXY(sq); el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }
function buildBoard() {
  boardEl.querySelectorAll('.sq,.pc,.hl,.badge,svg.arrows,.tap,.dot').forEach(e => e.remove());
  for (let r = 1; r <= 8; r++) for (let f = 0; f < 8; f++) {
    const sq = String.fromCharCode(97 + f) + r; const d = document.createElement('div');
    d.className = 'sq ' + ((f + r) % 2 === 0 ? 'd' : 'l'); const [x, y] = sqXY(sq);
    d.style.left = x * 12.5 + '%'; d.style.top = y * 12.5 + '%';
    if (y === 7) d.insertAdjacentHTML('beforeend', `<span class="co f">${sq[0]}</span>`);
    if (x === 0) d.insertAdjacentHTML('beforeend', `<span class="co r">${r}</span>`);
    boardEl.appendChild(d);
  }
  for (let k = 0; k < 2; k++) { const h = document.createElement('div'); h.className = 'hl'; h.style.opacity = 0; boardEl.appendChild(h); hl[k] = h; }
  arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); arrowSvg.setAttribute('class', 'arrows'); arrowSvg.setAttribute('viewBox', '0 0 800 800');
  boardEl.appendChild(arrowSvg);
  badgeEl = document.createElement('div'); badgeEl.className = 'badge'; boardEl.appendChild(badgeEl);
  tapLayer = document.createElement('div'); boardEl.appendChild(tapLayer);
  pieceEls = {};
  $('evalbar').classList.toggle('flip', S.orient === 'b');
}
function boardMap(fen) {
  const map = {}; const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, ri) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { map[String.fromCharCode(97 + f) + (8 - ri)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); f++; } } });
  return map;
}
function showFen(fen, animate) {
  const next = boardMap(fen); const old = pieceEls; const keep = {};
  const added = Object.keys(next).filter(s => !(old[s] && old[s].dataset.p === next[s]));
  const removed = Object.keys(old).filter(s => !(next[s] && old[s].dataset.p === next[s]));
  for (const s of Object.keys(old)) if (!removed.includes(s)) keep[s] = old[s];
  const pool = removed.map(s => ({ s, el: old[s] }));
  for (const s of added) {
    let bi = -1, bd = 99;
    pool.forEach((p, k) => { if (p.el && p.el.dataset.p === next[s]) { const [x1, y1] = sqXY(p.s), [x2, y2] = sqXY(s); const d = Math.abs(x1 - x2) + Math.abs(y1 - y2); if (d < bd) { bd = d; bi = k; } } });
    let el;
    if (bi >= 0) { el = pool[bi].el; pool[bi].el = null; if (!animate) el.style.transition = 'none'; place(el, s); if (!animate) { void el.offsetWidth; el.style.transition = ''; } }
    else { el = document.createElement('div'); el.className = 'pc'; el.dataset.p = next[s]; el.style.backgroundImage = `url("${PIECES[next[s]]}")`; el.style.transition = 'none'; place(el, s); boardEl.appendChild(el); void el.offsetWidth; el.style.transition = ''; }
    keep[s] = el;
  }
  for (const p of pool) if (p.el) { const e = p.el; if (animate) { e.classList.add('gone'); setTimeout(() => e.remove(), 300); } else e.remove(); }
  pieceEls = keep;
}
function setIdx(k, animate = true) {
  const g = S.g; k = Math.max(0, Math.min(g.fens.length - 1, k));
  const step = k - S.idx; S.idx = k;
  if (step) wodReset();
  showFen(g.fens[k], animate && Math.abs(step) <= 2);
  if (animate && Math.abs(step) === 1) sound(k > 0 && g.moves[k - 1].captured);
  drawExtras(); renderComment(); markMove(); renderGraphCursor(); updateEvalBar();
}
function drawExtras() {
  const g = S.g; const k = S.idx; arrowSvg.innerHTML = ''; badgeEl.classList.remove('on');
  hl.forEach(h => h.style.opacity = 0);
  if (k === 0 || S.quiz) return;
  const m = g.moves[k - 1]; const gr = S.grades[k - 1];
  const col = gr ? KINDS[gr.kind].color : 'rgba(232,184,92,1)';
  [m.from, m.to].forEach((sq, n) => { const [x, y] = sqXY(sq); hl[n].style.left = x * 12.5 + '%'; hl[n].style.top = y * 12.5 + '%'; hl[n].style.background = col; hl[n].style.opacity = n ? .55 : .35; });
  if (gr) {
    const [x, y] = sqXY(m.to); badgeEl.style.left = (x + 1) * 12.5 + '%'; badgeEl.style.top = y * 12.5 + '%';
    badgeEl.style.background = KINDS[gr.kind].color; badgeEl.textContent = KINDS[gr.kind].icon;
    requestAnimationFrame(() => badgeEl.classList.add('on'));
    if (gr.loss >= 2 && gr.best.pv && gr.best.pv[0]) arrow(gr.best.pv[0], '#7FD35B', true);
  }
}
function arrow(uci, color, dashed) {
  const [x1, y1] = sqXY(uci.slice(0, 2)), [x2, y2] = sqXY(uci.slice(2, 4));
  const ax = x1 * 100 + 50, ay = y1 * 100 + 50, bx = x2 * 100 + 50, by = y2 * 100 + 50;
  const L = Math.hypot(bx - ax, by - ay); const ux = (bx - ax) / L, uy = (by - ay) / L;
  const ex = bx - ux * 34, ey = by - uy * 34; const px = -uy, py = ux;
  arrowSvg.insertAdjacentHTML('beforeend',
    `<line x1="${ax}" y1="${ay}" x2="${ex}" y2="${ey}" stroke="${color}" stroke-width="20" stroke-linecap="round" opacity=".85" ${dashed ? 'stroke-dasharray="1 0"' : ''}/>
     <polygon points="${bx},${by} ${ex + px * 30},${ey + py * 30} ${ex - px * 30},${ey - py * 30}" fill="${color}" opacity=".9"/>`);
}
function updateEvalBar() {
  const k = S.idx; const w = whiteWin(k); const bar = $('evalbar');
  bar.querySelector('.w').style.height = (w == null ? 50 : w) + '%';
  const t = evalText(k).replace(/(White|Black) mates in /, 'M'); const whiteEnd = S.orient === 'w' ? $('evB') : $('evT'); const blackEnd = S.orient === 'w' ? $('evT') : $('evB');
  $('evB').textContent = ''; $('evT').textContent = '';
  if (w == null) return;
  const el = w >= 50 ? whiteEnd : blackEnd; el.textContent = t.replace('checkmate', '#').replace('draw', '½');
  el.style.color = w >= 50 ? '#222' : '#EEE';
}

// ---------------------------------------------------------------- win or draw?
// 7 pieces or fewer: a proven answer from the Syzygy endgame tables (lichess.org's free lookup).
// More pieces: Stockfish's estimate, clearly labelled as not proven.
let wodBusy = false, wodCtl = null, wodGen = 0;
function wodDone() { wodBusy = false; const b = $('wodBtn'); if (b) b.disabled = false; $('goBtn').disabled = false; }
function wodReset() { wodGen++; if (wodCtl) { try { wodCtl.abort(); } catch (e) {} wodCtl = null; } const o = $('wodOut'); if (o) o.innerHTML = ''; if (wodBusy) { engine.stop(); } }
const wodList = (arr) => { const n = 12; return arr.slice(0, n).map(x => `<b>${esc(x)}</b>`).join(', ') + (arr.length > n ? ` and ${arr.length - n} more` : ''); };

// GameKnot fair play: no engines or endgame databases during a game, except unrated games
// where both players agreed beforehand. Asked once per game, for games marked "*" (still being played).
const fairOk = new Set();
function fairGate(box, onOk) {
  const g = S.g;
  if (!g || g.headers.Result !== '*' || fairOk.has(g.key)) return true;
  box.innerHTML = `<div class="warn"><b>This game is still being played.</b> GameKnot doesn't allow engine analysis or endgame databases during a game. The one exception is an unrated game where both players agreed beforehand that outside help is allowed.</div>
    <div class="acts"><button class="btn small" type="button" data-fair>The game is over, or it's unrated and we agreed beforehand</button></div>`;
  box.querySelector('[data-fair]').addEventListener('click', () => { fairOk.add(g.key); box.innerHTML = ''; onOk(); });
  return false;
}

async function winOrDraw() {
  const g = S.g; if (!g || wodBusy) return;
  const out = $('wodOut');
  if (!fairGate(out, winOrDraw)) return;
  const k = S.idx, fen = g.fens[k], gen = ++wodGen;
  const mover = stm(fen) === 'w' ? g.white : g.black, other = stm(fen) === 'w' ? g.black : g.white;
  const c = new Chess(fen);
  const big = (txt, cls) => `<div class="big ${cls}">${txt}</div>`;
  if (c.isCheckmate()) { out.innerHTML = big(`Checkmate. ${esc(other)} won.`, 'w'); return; }
  if (c.isStalemate()) { out.innerHTML = big('Stalemate: a draw.', 'd'); return; }
  if (c.isInsufficientMaterial()) { out.innerHTML = big('Draw', 'd') + '<p>Neither side has enough pieces left to checkmate.</p>'; return; }
  const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  const castling = fen.split(' ')[2] !== '-';
  wodBusy = true; $('wodBtn').disabled = true; $('goBtn').disabled = true;
  out.innerHTML = '<p class="small">Checking…</p>';
  let why = '';
  try {
    if (pieces <= 7 && !castling) {
      wodCtl = new AbortController(); const ctl = wodCtl; const to = setTimeout(() => ctl.abort(), 10000);
      let d = null;
      try { const r = await fetch('https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(fen), { signal: ctl.signal }); if (r.ok) d = await r.json(); } catch (e) {}
      clearTimeout(to); if (wodCtl === ctl) wodCtl = null;
      if (gen !== wodGen) return;
      if (d && d.category) { track('check'); out.innerHTML = tbText(d, mover, other, pieces); return; }
      why = 'db';
    } else if (pieces <= 7) why = 'castle';
    await sfText(fen, k, gen, mover, other, pieces, out, why);
  } finally { wodDone(); }
}
function tbText(d, mover, other, pieces) {
  const big = (txt, cls) => `<div class="big ${cls}">${txt}</div>`;
  const cat = d.category;
  const H = { win: [`${esc(mover)} wins`, 'w'], loss: [`${esc(other)} wins`, 'w'], draw: ['Draw', 'd'],
    'cursed-win': ['Draw (50-move rule)', 'd'], 'blessed-loss': ['Draw (50-move rule)', 'd'],
    'maybe-win': [`Probably ${esc(mover)} wins`, 'w'], 'maybe-loss': [`Probably ${esc(other)} wins`, 'w'], unknown: ['Not known', 'd'] }[cat] || ['Not known', 'd'];
  const proven = ['win', 'loss', 'draw', 'cursed-win', 'blessed-loss'].includes(cat);
  let h = big('With best play: ' + H[0], H[1]) + (proven ? '<span class="proof yes">✓ Proven</span>' : '<span class="proof est">Not certain</span>');
  if (cat === 'cursed-win') h += `<p>${esc(mover)} could force a win, but not before the 50-move rule makes it a draw.</p>`;
  if (cat === 'blessed-loss') h += `<p>${esc(other)} could force a win, but not before the 50-move rule makes it a draw.</p>`;
  if (!proven) h += '<p>The database can\'t give a certain answer here, usually because of the 50-move rule counter.</p>';
  // Each move's category is given from the opponent's side, so "loss" means the move wins for the player moving.
  const G = { win: [], draw: [], draw50: [], lose: [], unsure: [] };
  (d.moves || []).forEach(m => { const c = m.category;
    if (c === 'loss') G.win.push(m.san); else if (c === 'win') G.lose.push(m.san); else if (c === 'draw') G.draw.push(m.san);
    else if (c === 'cursed-win' || c === 'blessed-loss') G.draw50.push(m.san); else G.unsure.push(m.san); });
  const who = esc(mover);
  const winning = cat === 'win' || cat === 'maybe-win';
  if (G.win.length) h += `<div class="grp">✅ Moves that win for ${who}: ${wodList(G.win)}</div>`;
  if (G.draw.length) h += `<div class="grp">${winning ? '⚠️ Moves that throw away the win (only a draw)' : '🤝 Moves that keep the draw'}: ${wodList(G.draw)}</div>`;
  if (G.draw50.length) h += `<div class="grp">🤝 Moves that end in a draw by the 50-move rule: ${wodList(G.draw50)}</div>`;
  if (G.lose.length) h += cat === 'loss' && !G.win.length && !G.draw.length && !G.draw50.length && !G.unsure.length
    ? `<div class="grp">❌ Every legal move loses. Longest resistance first: ${wodList(G.lose)}</div>`
    : `<div class="grp">❌ Moves that would lose: ${wodList(G.lose)}</div>`;
  if (G.unsure.length) h += `<div class="grp">❔ Not certain: ${wodList(G.unsure)}</div>`;
  if (cat === 'draw' && !G.lose.length && !G.unsure.length && G.draw.length) h += `<p>Every legal move for ${who} keeps the draw.</p>`;
  h += `<p class="small">Every position with 7 or fewer pieces has been solved completely by computers. This answer comes from the Syzygy endgame tables through lichess.org. This position has ${pieces} pieces.</p>`;
  return h;
}
const PRESET_NAME = { quick: 'Quick', std: 'Standard', deep: 'Deep' };
async function sfText(fen, k, gen, mover, other, pieces, out, why) {
  let lines = null, src = ''; const pos = S.an && S.an.pos[k];
  if (pos && pos.lines && S.an.preset === 'deep') { lines = pos.lines; src = 'from the game analysis (Deep)'; }
  else if (S.running) {
    if (pos && pos.lines) { lines = pos.lines; src = `from the game analysis (${PRESET_NAME[S.an.preset] || 'Standard'})`; }
    else { out.innerHTML = '<p class="small">Stockfish is busy analyzing the game. Try again when it finishes, or after pressing Stop.</p>'; return; }
  } else {
    out.innerHTML = '<p class="small">Asking Stockfish (about 3 seconds)…</p>';
    try { await engine.start(); lines = await engine.analyse(fen, { depth: 20, ms: 3000 }); } catch (e) { out.innerHTML = '<p class="small">Stockfish could not start in this browser.</p>'; return; }
    if (gen !== wodGen) return;
    src = 'a 3-second check';
  }
  track('check');
  const l = lines[0]; let head, p;
  if (l.mate != null) { head = `${esc(l.mate > 0 ? mover : other)} wins`; p = `Stockfish sees a forced checkmate in ${Math.abs(l.mate)}.`; }
  else {
    const cp = Math.abs(l.cp), lead = l.cp >= 0 ? mover : other, pawns = (cp / 100).toFixed(1);
    if (cp <= 50) { head = 'Probably a draw'; p = 'Stockfish rates it about even, which usually means a draw with best play.'; }
    else if (cp <= 100) { head = `${esc(lead)} slightly better`; p = `${esc(lead)} has a small edge (about ${pawns} pawns). Small edges like this often end in a draw with best play.`; }
    else if (cp <= 250) { head = `${esc(lead)} is clearly better`; p = `${esc(lead)} is ahead by about ${pawns} pawns and has good winning chances, but it isn't certain.`; }
    else { head = `${esc(lead)} should win`; p = `Stockfish thinks ${esc(lead)} is winning (about ${pawns} pawns ahead).`; }
  }
  const note = why === 'db' ? 'The endgame database couldn\'t be reached, so this is Stockfish\'s estimate instead of a proven answer.'
    : why === 'castle' ? 'Castling is still possible in this position, and the endgame database only covers positions without castling, so this is Stockfish\'s estimate.'
    : `With ${pieces} pieces on the board, no one has solved this position. A proven answer is only possible with 7 pieces or fewer.`;
  out.innerHTML = `<div class="big ${/draw/i.test(head) ? 'd' : 'w'}">Best guess: ${head}</div><span class="proof est">Stockfish's estimate, not proven</span><p>${p}</p>
    <p class="small">${note} Estimate ${src}.</p>`;
}
$('wodBtn').addEventListener('click', () => winOrDraw());

// ---------------------------------------------------------------- panels
function renderPlayers() {
  const g = S.g; const acc = accuracies(); const cnt = { w: {}, b: {} };
  S.grades.forEach((gr, i) => { if (gr) { const c = g.moves[i].color; cnt[c][gr.kind] = (cnt[c][gr.kind] || 0) + 1; } });
  [['w', 'plW', g.white, g.headers.WhiteElo], ['b', 'plB', g.black, g.headers.BlackElo]].forEach(([c, id, nm, elo]) => {
    const el = $(id); const a = acc[c];
    el.querySelector('.nm').textContent = nm + (S.me && nm === S.me ? ' (you)' : '');
    el.querySelector('.sd').textContent = (c === 'w' ? '♔ White' : '♚ Black') + (elo && elo !== '?' ? ' · ' + elo : '') + (a != null ? ' · accuracy' : '');
    const ring = el.querySelector('.ring'); ring.style.setProperty('--p', a == null ? 0 : a.toFixed(0)); ring.querySelector('i').textContent = a == null ? '–' : Math.round(a) + '%';
    el.querySelector('.tally').innerHTML = ['brilliant', 'only', 'best', 'inaccuracy', 'mistake', 'blunder'].filter(k => cnt[c][k])
      .map(k => `<span class="chip" style="background:${KINDS[k].color}" title="${KINDS[k].label}">${KINDS[k].icon} ${cnt[c][k]}</span>`).join('');
  });
  $('result').textContent = resText(g.result); $('gameDate').textContent = niceDate(g.headers.Date);
}
function renderMoves() {
  const g = S.g; const box = $('moves'); let h = '';
  for (let i = 0; i < g.moves.length; i += 2) {
    h += `<div class="n">${i / 2 + 1}.</div>` + mvBtn(i) + (g.moves[i + 1] ? mvBtn(i + 1) : '<div></div>');
  }
  box.innerHTML = h; markMove();
}
function mvBtn(i) {
  const gr = S.grades[i]; const k = gr && (MOMENT.includes(gr.kind) || BAD.includes(gr.kind) || gr.kind === 'only') ? KINDS[gr.kind] : null;
  return `<button type="button" data-k="${i + 1}">${esc(S.g.moves[i].san)}${k ? `<span class="m" style="background:${k.color}">${k.icon}</span>` : ''}</button>`;
}
function markMove() {
  const box = $('moves'); box.querySelectorAll('button.cur').forEach(b => b.classList.remove('cur'));
  const b = box.querySelector(`button[data-k="${S.idx}"]`);
  if (b) { b.classList.add('cur'); const top = b.offsetTop - box.offsetTop; if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = top - box.clientHeight / 2; }
}
function renderComment() {
  const g = S.g; const k = S.idx; const box = $('comment');
  if (S.quiz) return;
  if (k === 0) {
    const op = g.headers.Opening ? `${esc(g.headers.Opening)}${g.headers.ECO ? ' (' + esc(g.headers.ECO) + ')' : ''}` : '';
    box.innerHTML = `<div class="head"><div class="ic" style="background:var(--panel2)">♟</div><div><div class="mv">Start</div><div class="kind">${esc(g.white)} vs ${esc(g.black)}</div></div></div>
      <p>${op ? 'Opening: ' + op + '. ' : ''}${Math.ceil(g.moves.length / 2)} moves, result ${esc(resText(g.result))}.</p>
      <p>Press <b>▶</b> to watch the replay, or <b>Next turning point ⚡</b> to jump straight to the action. Arrow keys work too.</p>`;
    return;
  }
  const i = k - 1; const gr = S.grades[i]; const m = g.moves[i];
  const who = m.color === 'w' ? g.white : g.black;
  if (!gr) {
    box.innerHTML = `<div class="head"><div class="ic" style="background:var(--panel2)">${m.color === 'w' ? '♔' : '♚'}</div><div><div class="mv">${esc(moveLabel(i))}</div><div class="kind">${esc(who)}</div></div></div>
      <p style="color:var(--dim)">${S.running ? 'Stockfish hasn\'t reached this move yet…' : 'Not analyzed yet. Press Analyze above.'}</p>`;
    return;
  }
  const K = KINDS[gr.kind];
  const better = gr.loss >= 2 && gr.bestLine.length ? `<div class="better">Better was <b>${esc(gr.bestLine[0].san)}</b>
      <span style="color:var(--dim)">(${esc(lineText(gr.bestLine, i))})</span>, keeping ${esc(who)} at ${Math.round(gr.Wb)}% winning chances.</div>` : '';
  const quizBtn = gr.loss >= 5 && gr.best.pv ? '<button class="btn small" id="quizBtn" type="button">🎯 Can you find the better move?</button>' : '';
  box.innerHTML = `<div class="head"><div class="ic" style="background:${K.color}">${K.icon}</div>
      <div><div class="mv">${esc(moveLabel(i))}</div><div class="kind" style="color:${K.color}">${K.label} · ${esc(who)}</div></div></div>
    <p>${noteFor(i)}</p>
    <div class="swing">${esc(who)}'s winning chances: ${Math.round(gr.Wb)}% → ${Math.round(gr.Wa)}% · eval ${esc(evalText(i))} → ${esc(evalText(k))}</div>
    <p style="margin-top:6px">${plainEval(k)}</p>${better}
    <div class="acts">${quizBtn}</div>`;
  const qb = $('quizBtn'); if (qb) qb.addEventListener('click', () => startQuiz(i));
}
function renderMoments() {
  const g = S.g; const box = $('moments');
  const list = S.grades.map((gr, i) => ({ gr, i })).filter(x => x.gr && MOMENT.includes(x.gr.kind));
  if (!list.length) { box.innerHTML = `<span style="color:var(--dim)">${S.grades.some(Boolean) ? 'No big swings: a clean game!' : 'Shows up after the analysis.'}</span>`; return; }
  box.innerHTML = list.map(({ gr, i }) => {
    const K = KINDS[gr.kind]; const who = g.moves[i].color === 'w' ? g.white : g.black;
    return `<button class="mom" type="button" data-k="${i + 1}" style="--c:${K.color}"><div class="t">${esc(moveLabel(i))}${K.sym}</div>
      <div class="k">${K.label}</div><div class="d">${esc(who)} · ${Math.round(gr.Wb)}% → ${Math.round(gr.Wa)}%</div></button>`;
  }).join('');
}
function renderStory() {
  const g = S.g; const N = g.fens.length; const el = $('story');
  if (S.an.pos.filter(Boolean).length < N) { el.innerHTML = S.running ? 'Stockfish is writing it…' : 'Press <b>Analyze</b> and Stockfish will write it.'; return; }
  const W = []; for (let i = 0; i < N; i++) W.push(whiteWin(i));
  const out = []; const wn = esc(g.white), bn = esc(g.black);
  const early = W.slice(0, Math.min(N, 16)); const em = early.reduce((a, b) => a + b, 0) / early.length;
  out.push(Math.abs(em - 50) < 10 ? 'The opening was even.' : `${em > 50 ? wn : bn} came out of the opening with the better game.`);
  const ahead = c => W.filter(w => c === 'w' ? w > 65 : w < 35).length / N;
  const aw = ahead('w'), ab = ahead('b');
  if (aw > .5) out.push(`${wn} was ahead for most of the game.`); else if (ab > .5) out.push(`${bn} was ahead for most of the game.`);
  else if (aw > .15 && ab > .15) out.push('The lead changed hands: a real fight.');
  let big = -1; S.grades.forEach((gr, i) => { if (gr && (big < 0 || gr.loss > S.grades[big].loss)) big = i; });
  if (big >= 0 && S.grades[big].loss >= 15) {
    const gr = S.grades[big]; const who = g.moves[big].color === 'w' ? wn : bn;
    out.push(`The turning point was <b>${esc(moveLabel(big))}${KINDS[gr.kind].sym}</b>: ${who}'s winning chances fell from ${Math.round(gr.Wb)}% to ${Math.round(gr.Wa)}%.`);
  }
  const maxW = Math.max(...W), minW = Math.min(...W);
  if (g.result === '0-1' && maxW > 80) out.push(`${wn} had it won at one point (${Math.round(maxW)}%) but let it slip.`);
  if (g.result === '1-0' && minW < 20) out.push(`${bn} had it won at one point (${Math.round(100 - minW)}%) but let it slip.`);
  if (g.result === '1/2-1/2' && (maxW > 80 || minW < 20)) out.push(`Someone had a win in hand and it ended in a draw.`);
  const cnt = c => S.grades.filter((gr, i) => gr && g.moves[i].color === c && gr.kind === 'blunder').length;
  const bw = cnt('w'), bb = cnt('b');
  if (bw || bb) out.push(`Blunders: ${wn} ${bw}, ${bn} ${bb}.`);
  const br = S.grades.filter(gr => gr && gr.kind === 'brilliant').length; if (br) out.push(`And ${br} brilliant move${br > 1 ? 's' : ''}!`);
  const acc = accuracies();
  if (acc.w != null) out.push(`Accuracy: ${wn} <b>${Math.round(acc.w)}%</b>, ${bn} <b>${Math.round(acc.b)}%</b>.`);
  const r = g.result === '1-0' ? `${wn} won.` : g.result === '0-1' ? `${bn} won.` : g.result === '1/2-1/2' ? 'It ended in a draw.' : `The game is still going: ${plainEval(N - 1)}`;
  out.push(r);
  el.innerHTML = out.join(' ');
}

// ---------------------------------------------------------------- momentum graph
function renderGraph() {
  const g = S.g; const N = g.fens.length; const svg = $('graph'); const H = 130;
  const X = i => N > 1 ? i / (N - 1) * 1000 : 500; const Y = w => (100 - w) / 100 * H;
  let pts = []; for (let i = 0; i < N; i++) { const w = whiteWin(i); if (w == null) break; pts.push([X(i), Y(w)]); }
  let h = `<rect x="0" y="0" width="1000" height="${H}" fill="#2B2F37"/>`;
  if (pts.length > 1) {
    const d = pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const last = pts[pts.length - 1];
    h += `<defs><linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C9CED8"/></linearGradient></defs>`;
    h += `<path d="${d} L${last[0]} ${H} L0 ${H} Z" fill="url(#gw)" opacity=".92"/>`;
    h += `<path d="${d}" fill="none" stroke="#E8B85C" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
  }
  h += `<line x1="0" y1="${H / 2}" x2="1000" y2="${H / 2}" stroke="#E8B85C" stroke-opacity=".5" stroke-dasharray="6 6" vector-effect="non-scaling-stroke"/>`;
  S.grades.forEach((gr, i) => {
    if (!gr || !MOMENT.includes(gr.kind)) return; const w = whiteWin(i + 1); if (w == null) return;
    h += `<circle cx="${X(i + 1)}" cy="${Y(w)}" r="7" fill="${KINDS[gr.kind].color}" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  });
  h += `<line id="gCur" x1="0" y1="0" x2="0" y2="${H}" stroke="#5AA8FF" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
  svg.innerHTML = h; renderGraphCursor();
  $('gMoves').textContent = `${Math.ceil((N - 1) / 2)} moves`;
  $('gTop').textContent = `${g.white} winning ▲`; $('gBot').textContent = `${g.black} winning ▼`;
}
function renderGraphCursor() {
  const c = document.getElementById('gCur'); if (!c || !S.g) return; const N = S.g.fens.length;
  const x = N > 1 ? S.idx / (N - 1) * 1000 : 500; c.setAttribute('x1', x); c.setAttribute('x2', x);
}
(() => {
  const svg = $('graph'); let down = false;
  const seek = e => { if (!S.g || S.quiz) return; const r = svg.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); const k = Math.round(f * (S.g.fens.length - 1)); if (k !== S.idx) { stopPlay(); setIdx(k, Math.abs(k - S.idx) <= 1); } };
  svg.addEventListener('pointerdown', e => { down = true; svg.setPointerCapture(e.pointerId); seek(e); });
  svg.addEventListener('pointermove', e => { if (down) seek(e); });
  svg.addEventListener('pointerup', () => down = false);
})();

// ---------------------------------------------------------------- replay controls
function step(d) { if (S.quiz) return; setIdx(S.idx + d); flashFor(S.idx); }
function flashFor(k) {
  if (k === 0 || !S.playing) return; const gr = S.grades[k - 1]; if (!gr) return;
  let t = null, c = null;
  if (gr.kind === 'blunder') { t = 'Blunder??'; c = 'var(--blunder)'; }
  else if (gr.kind === 'brilliant') { t = 'Brilliant!!'; c = 'var(--brilliant)'; }
  else if (isCheckmateAfter(k - 1)) { t = 'Checkmate!'; c = 'var(--brass)'; }
  if (!t) return; const f = $('flash'); f.textContent = t; f.style.color = c; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 1100);
}
function play() {
  if (S.playing) { stopPlay(); return; }
  if (S.idx >= S.g.fens.length - 1) setIdx(0, false);
  $('bPlay').textContent = '⏸';
  const tick = () => {
    if (S.idx >= S.g.fens.length - 1) { stopPlay(); return; }
    S.playing = true; step(1);
    const gr = S.grades[S.idx - 1]; const slow = gr && (MOMENT.includes(gr.kind) || isCheckmateAfter(S.idx - 1));
    S.playing = setTimeout(tick, slow ? 2600 : 1100);
  };
  S.playing = true; tick();
}
function stopPlay() { if (S.playing) { clearTimeout(S.playing); S.playing = null; } $('bPlay').textContent = '▶'; }
function nextKey() {
  if (S.quiz) return; stopPlay();
  for (let k = S.idx + 1; k < S.g.fens.length; k++) { const gr = S.grades[k - 1]; if (gr && MOMENT.includes(gr.kind)) { setIdx(k, k - S.idx === 1); return; } }
  toast(S.grades.some(Boolean) ? 'No more turning points. That\'s the end of the drama.' : 'Analyze the game first to find the turning points.');
}

// ---------------------------------------------------------------- quiz: find the better move
function startQuiz(i) {
  stopPlay(); const g = S.g; const gr = S.grades[i];
  S.quiz = { i, tries: 0, sel: null, chess: new Chess(g.fens[i]), best: gr.best.pv[0], alt: S.an.pos[i].lines[1] };
  const savedOrient = S.orient; S.quiz.savedOrient = savedOrient;
  if (S.orient !== g.moves[i].color) { S.orient = g.moves[i].color; buildBoard(); }
  showFen(g.fens[i], false); arrowSvg.innerHTML = ''; badgeEl.classList.remove('on'); hl.forEach(h => h.style.opacity = 0);
  const who = g.moves[i].color === 'w' ? g.white : g.black;
  $('comment').innerHTML = `<div class="head"><div class="ic" style="background:var(--only)">🎯</div><div><div class="mv">Your turn</div><div class="kind">Play ${esc(who)}'s move ${Math.floor(i / 2) + 1}</div></div></div>
    <p>In the game, ${esc(who)} played <b>${esc(g.moves[i].san)}</b> here. Stockfish found something better. Tap a piece, then tap where it should go.</p>
    <div class="quizbar" id="quizMsg">Tries left: 3</div>
    <div class="acts"><button class="btn small" id="qShow" type="button">Show me</button><button class="btn small" id="qExit" type="button">Back to the replay</button></div>`;
  $('qShow').addEventListener('click', () => revealQuiz(false)); $('qExit').addEventListener('click', () => exitQuiz());
  buildTaps();
}
function buildTaps() {
  tapLayer.innerHTML = '';
  for (let r = 1; r <= 8; r++) for (let f = 0; f < 8; f++) {
    const sq = String.fromCharCode(97 + f) + r; const t = document.createElement('div'); t.className = 'tap';
    const [x, y] = sqXY(sq); t.style.left = x * 12.5 + '%'; t.style.top = y * 12.5 + '%';
    t.addEventListener('click', () => tapSq(sq)); tapLayer.appendChild(t);
  }
}
function tapSq(sq) {
  const q = S.quiz; if (!q || q.done) return; const c = q.chess;
  const p = c.get(sq);
  if (q.sel && q.sel !== sq) {
    const mv = c.moves({ square: q.sel, verbose: true }).find(m => m.to === sq);
    if (mv) { checkQuiz(uciOf({ from: mv.from, to: mv.to, promotion: mv.promotion ? 'q' : '' }), mv.san); return; }
  }
  clearDots();
  if (p && p.color === c.turn()) {
    q.sel = sq; const [x, y] = sqXY(sq); hl[0].style.left = x * 12.5 + '%'; hl[0].style.top = y * 12.5 + '%'; hl[0].style.background = 'var(--only)'; hl[0].style.opacity = .5;
    for (const m of c.moves({ square: sq, verbose: true })) { const d = document.createElement('div'); d.className = 'dot' + (m.captured ? ' cap' : ''); const [a, b] = sqXY(m.to); d.style.left = a * 12.5 + '%'; d.style.top = b * 12.5 + '%'; tapLayer.appendChild(d); }
  } else q.sel = null;
}
function clearDots() { tapLayer.querySelectorAll('.dot').forEach(d => d.remove()); hl[0].style.opacity = 0; }
function checkQuiz(uci, san) {
  const q = S.quiz; clearDots(); q.sel = null; q.tries++;
  const gr = S.grades[q.i]; const okAlt = q.alt && q.alt.pv && q.alt.pv[0] === uci && gr.Wb - winPct(lineCp(q.alt)) < 4;
  const msg = $('quizMsg');
  if (uci === q.best || okAlt) {
    q.done = true; const after = playLine(S.g.fens[q.i], [uci], 1); if (after[0]) showFen(after[0].fen, true);
    msg.innerHTML = uci === q.best ? `✓ <b>${esc(san)}</b>! That's Stockfish's top choice.` : `✓ <b>${esc(san)}</b> works too: almost as good as Stockfish's favorite.`;
    msg.style.background = 'rgba(127,211,91,.15)'; msg.style.borderColor = 'rgba(127,211,91,.5)';
    const f = $('flash'); f.textContent = 'Found it!'; f.style.color = 'var(--best)'; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 1100);
    sound(false);
  } else if (q.tries >= 3) revealQuiz(true, san);
  else msg.innerHTML = `<b>${esc(san)}</b> isn't it. Tries left: ${3 - q.tries}`;
}
function revealQuiz(out, san) {
  const q = S.quiz; if (!q) return; q.done = true; clearDots();
  const gr = S.grades[q.i]; arrowSvg.innerHTML = ''; arrow(q.best, '#7FD35B');
  $('quizMsg').innerHTML = `${out ? `<b>${esc(san)}</b> isn't it either. ` : ''}Stockfish wanted <b>${esc(gr.bestLine[0] ? gr.bestLine[0].san : q.best)}</b> (the green arrow). Its line: ${esc(lineText(gr.bestLine, q.i))}`;
}
function exitQuiz(silent) {
  if (!S.quiz) return; const q = S.quiz; S.quiz = null; tapLayer.innerHTML = '';
  if (S.orient !== q.savedOrient) { S.orient = q.savedOrient; buildBoard(); }
  if (!silent) { showFen(S.g.fens[S.idx], false); drawExtras(); renderComment(); }
}

// ---------------------------------------------------------------- annotated PGN out
function annotatedPgn() {
  const g = S.g; const hd = { ...g.headers }; hd.Annotator = 'Stockfish 19 lite via augielab.dev/chess';
  let out = Object.entries(hd).filter(([, v]) => v != null && v !== '').map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n';
  const toks = [];
  g.moves.forEach((m, i) => {
    if (i % 2 === 0) toks.push((i / 2 + 1) + '.'); else if (toks.length && toks[toks.length - 1].endsWith('}')) toks.push(Math.floor(i / 2) + 1 + '...');
    const gr = S.grades[i]; toks.push(m.san + (gr && KINDS[gr.kind].nag ? ' ' + KINDS[gr.kind].nag : ''));
    const ev = evalText(i + 1);
    let c = ev && /^[+-]?\d/.test(ev) ? `[%eval ${ev.replace('+', '')}]` : '';
    if (gr && (BAD.includes(gr.kind) || gr.kind === 'brilliant' || gr.kind === 'only')) {
      c += ` ${KINDS[gr.kind].label}.` + (gr.loss >= 2 && gr.bestLine[0] ? ` Better was ${gr.bestLine[0].san} (${lineText(gr.bestLine, i)}).` : '');
    }
    if (c.trim()) toks.push(`{${c.trim()}}`);
  });
  toks.push(g.result);
  let line = ''; for (const t of toks) { if ((line + ' ' + t).length > 79) { out += line.trim() + '\n'; line = ''; } line += ' ' + t; }
  return out + line.trim() + '\n';
}

// ---------------------------------------------------------------- little things
let actx = null;
function sound(cap) {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const t = actx.currentTime;
    const len = cap ? .09 : .06; const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const src = actx.createBufferSource(); src.buffer = buf; const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = cap ? 900 : 1400; f.Q.value = 3;
    const gn = actx.createGain(); gn.gain.value = cap ? .9 : .55; src.connect(f).connect(gn).connect(actx.destination); src.start(t);
  } catch (e) {}
}
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3200); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function resText(r) { return r === '1/2-1/2' ? '½–½' : r === '*' ? 'in progress' : (r || '').replace('-', '–'); }
function niceDate(d) {
  if (!d || /^\?/.test(d)) return '';
  const [y, m, dd] = d.split('.'); if (!m || m === '??') return y;
  try { return new Date(+y, +m - 1, dd && dd !== '??' ? +dd : 1).toLocaleDateString(undefined, { year: 'numeric', month: 'short', ...(dd && dd !== '??' ? { day: 'numeric' } : {}) }); } catch (e) { return d; }
}
function fmtSec(s) { return s < 60 ? s + ' s' : Math.round(s / 60) + ' min'; }
function updateDepthNote() {
  const p = PRESETS[S.preset]; document.querySelectorAll('#depthSeg button').forEach(b => b.classList.toggle('on', b.dataset.d === S.preset));
  if (!S.g) return; const secs = Math.round(S.g.fens.length * p.per);
  $('depthNote').textContent = `${p.label}: looks ${p.depth} moves deep. About ${fmtSec(Math.max(5, secs))} on a computer, longer on a phone.`;
}

// ---------------------------------------------------------------- wiring
const SAMPLE = `[Event "Paris Opera"]
[Site "Paris"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke and Count"]
[Result "1-0"]
[Opening "Philidor Defense"]
[ECO "C41"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const drop = $('drop');
drop.addEventListener('click', e => { if (e.target.tagName !== 'INPUT') { e.preventDefault(); $('file').click(); } });
drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
['dragenter', 'dragover'].forEach(ev => addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => addEventListener(ev, e => { e.preventDefault(); if (ev === 'dragleave' && e.relatedTarget) return; drop.classList.remove('over'); }));
addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) readFile(f); });
$('file').addEventListener('change', e => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ''; });
function readFile(f) { const r = new FileReader(); r.onload = () => loadText(String(r.result), f.name); r.readAsText(f); }
$('pasteBtn').addEventListener('click', () => { $('pasteBox').classList.toggle('hidden'); $('pgnText').focus(); });
$('loadText').addEventListener('click', () => loadText($('pgnText').value, ''));
$('sampleBtn').addEventListener('click', () => loadText(SAMPLE, ''));
$('newFile').addEventListener('click', () => { $('listView').classList.add('hidden'); $('loader').classList.remove('hidden'); });
$('backList').addEventListener('click', () => {
  S.cancel = true; engine.stop(); stopPlay(); exitQuiz(true);
  if (S.games.length > 1) showList(); else { $('view').classList.add('hidden'); $('loader').classList.remove('hidden'); }
});
$('meSel').addEventListener('change', e => { S.me = e.target.value; store.set('chess-me', S.me); renderRecord(); });
$('goBtn').addEventListener('click', analyzeGame);
$('stopBtn').addEventListener('click', () => { S.cancel = true; engine.stop(); });
document.querySelectorAll('#depthSeg button').forEach(b => b.addEventListener('click', () => { S.preset = b.dataset.d; store.set('chess-preset', S.preset); updateDepthNote(); }));
$('bStart').addEventListener('click', () => { stopPlay(); if (!S.quiz) setIdx(0, false); });
$('bEnd').addEventListener('click', () => { stopPlay(); if (!S.quiz) setIdx(S.g.fens.length - 1, false); });
$('bPrev').addEventListener('click', () => { stopPlay(); step(-1); });
$('bNext').addEventListener('click', () => { stopPlay(); step(1); });
$('bPlay').addEventListener('click', () => { if (!S.quiz) play(); });
$('bKey').addEventListener('click', nextKey);
$('flipBtn').addEventListener('click', () => { if (S.quiz) return; S.orient = S.orient === 'w' ? 'b' : 'w'; buildBoard(); showFen(S.g.fens[S.idx], false); drawExtras(); updateEvalBar(); });
const soundBtn = $('soundBtn'); const showSound = () => { soundBtn.textContent = S.sound ? '🔊 Sound on' : '🔇 Sound off'; }; showSound();
soundBtn.addEventListener('click', () => { S.sound = !S.sound; store.set('chess-sound', S.sound); showSound(); if (S.sound) sound(false); });
$('copyPgn').addEventListener('click', async () => {
  const t = annotatedPgn();
  try { await navigator.clipboard.writeText(t); toast('Annotated PGN copied. Paste it into Lichess, Fritz or an email.'); }
  catch (e) { $('loader').classList.remove('hidden'); $('pasteBox').classList.remove('hidden'); $('pgnText').value = t; $('pgnText').select(); toast('Copy it from the box at the top.'); }
});
$('moves').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b && !S.quiz) { stopPlay(); setIdx(+b.dataset.k, Math.abs(+b.dataset.k - S.idx) <= 1); } });
$('moments').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b && !S.quiz) { stopPlay(); setIdx(+b.dataset.k, false); } });
addEventListener('keydown', e => {
  if (!S.g || $('view').classList.contains('hidden') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); stopPlay(); step(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); stopPlay(); step(-1); }
  else if (e.key === 'Home') { stopPlay(); setIdx(0, false); }
  else if (e.key === 'End') { stopPlay(); setIdx(S.g.fens.length - 1, false); }
  else if (e.key === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); play(); }
});
