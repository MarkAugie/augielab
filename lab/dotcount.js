// AugieLab instant domino dot counter. No AI, no internet: the phone finds the dots itself.
// Usage: const dc = DotCount.mount(element, { onCount(n) {}, onPhoto() {} }); dc.count, dc.reset()
// How it works: each pixel is compared with the average brightness around it. Dots are small,
// round patches clearly darker than the light tile face around them. Long thin shapes (tile edges,
// the center bar), big patches (the table) and odd sizes are thrown out. You tap to fix the rest.
(() => {
  const CSS = `
  .dc-btns { display: grid; gap: 8px; }
  .dc-go { width: 100%; font: 800 1.2rem "IBM Plex Sans", system-ui, sans-serif; padding: 16px; border-radius: 14px; cursor: pointer;
    border: 2px solid #1E7F4F; background: #1E7F4F; color: #fff; }
  .dc-pick { width: 100%; font: 700 1rem "IBM Plex Sans", system-ui, sans-serif; padding: 11px; border-radius: 12px; cursor: pointer; border: 2px solid currentColor; background: transparent; color: inherit; }
  .dc-stage { position: relative; margin-top: 12px; border-radius: 12px; overflow: hidden; background: #222; touch-action: manipulation; }
  .dc-stage canvas { display: block; width: 100%; height: auto; cursor: crosshair; }
  .dc-badge { position: absolute; left: 10px; top: 10px; font: 800 1.5rem/1 "IBM Plex Sans", system-ui, sans-serif; color: #fff;
    background: rgba(0,0,0,.72); padding: 8px 12px; border-radius: 10px; pointer-events: none; }
  .dc-tip { margin-top: 8px; font-size: 1rem; font-weight: 600; }
  .dc-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; align-items: center; }
  .dc-row button { font: 700 .95rem "IBM Plex Sans", system-ui, sans-serif; padding: 8px 12px; border-radius: 10px; cursor: pointer; border: 2px solid currentColor; background: transparent; color: inherit; }
  .dc-seg { display: inline-flex; border: 2px solid currentColor; border-radius: 10px; overflow: hidden; }
  .dc-seg button { border: 0 !important; border-radius: 0 !important; }
  .dc-seg button.on { background: #1E7F4F; color: #fff; }
  .dc-msg { margin-top: 8px; font-weight: 600; }
  .dc-msg.bad { color: #B3122B; }`;
  let styled = false;

  // ---------- detection ----------
  function lumOf(img) {
    const d = img.data, n = img.width * img.height, L = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = .299 * d[j] + .587 * d[j + 1] + .114 * d[j + 2];
    return L;
  }
  function boxMean(L, w, h, R) {               // mean brightness in a (2R+1)^2 box, via an integral image
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += L[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
    const M = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1);
        M[y * w + x] = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      }
    }
    return M;
  }
  function pct(L, p) { const s = Array.from(L.filter((_, i) => i % 7 === 0)).sort((a, b) => a - b); return s[Math.floor(s.length * p)] || 0; }
  const SENS = { fewer: { rel: .30, abs: 26 }, normal: { rel: .22, abs: 20 }, more: { rel: .15, abs: 14 } };

  function detectOnce(L, w, h, R, sens) {
    const S = SENS[sens] || SENS.normal;
    const bg = boxMean(L, w, h, R);
    const gate = pct(L, .9) * .55;             // the dot must sit on a light surface (a tile face)
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { const b = bg[i], dlt = b - L[i]; if (b > gate && dlt > Math.max(S.abs, S.rel * b)) mask[i] = 1; }
    const seen = new Uint8Array(w * h), comps = [], stack = new Int32Array(w * h), maxA = w * h / 60;
    for (let s = 0; s < w * h; s++) {
      if (!mask[s] || seen[s]) continue;
      let sp = 0, area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, big = false; stack[sp++] = s; seen[s] = 1;
      while (sp) {
        const p = stack[--sp], x = p % w, y = (p - x) / w; area++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (area > maxA) big = true;
        if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
        if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
        if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[sp++] = p - w; }
        if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[sp++] = p + w; }
      }
      if (big || area < 5) continue;
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      comps.push({ area, x: sx / area, y: sy / area, bw, bh, aspect: Math.max(bw, bh) / Math.min(bw, bh), fill: area / (bw * bh), x0, x1, y0, y1 });
    }
    const round = comps.filter(c => c.aspect < 1.6 && c.fill > .55);
    if (round.length < 2) return { dots: [], pipR: 0, R };
    const areas = round.map(c => c.area).sort((a, b) => a - b);
    // the typical dot size: median of the bigger half (specks are small, so ignore the small tail)
    const med = areas[Math.floor(areas.length * .6)];
    const dots = [];
    for (const c of comps) {
      if (c.aspect < 1.6 && c.fill > .55 && c.area >= med * .35 && c.area <= med * 2.6) dots.push({ x: c.x, y: c.y });
      else if (c.aspect >= 1.6 && c.aspect <= 2.7 && c.fill > .45 && c.area >= med * 1.4 && c.area <= med * 3.2) {   // two dots touching
        if (c.bw >= c.bh) { const q = c.bw / 4; dots.push({ x: c.x - q, y: c.y }, { x: c.x + q, y: c.y }); }
        else { const q = c.bh / 4; dots.push({ x: c.x, y: c.y - q }, { x: c.x, y: c.y + q }); }
      }
    }
    return { dots, pipR: Math.sqrt(med / Math.PI), R };
  }
  function otsu(L) {
    const hist = new Float64Array(256); for (let i = 0; i < L.length; i += 3) hist[Math.min(255, L[i] | 0)]++;
    let tot = 0, sum = 0; for (let i = 0; i < 256; i++) { tot += hist[i]; sum += i * hist[i]; }
    let wB = 0, sB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t];
      const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; thr = t; } }
    return thr;
  }
  // Dots as dark "holes" inside the light tile faces: dark patches that don't reach the table.
  function detectHoles(L, w, h, sens) {
    const S = { fewer: -10, normal: 0, more: 12 }[sens] || 0;
    const thr = otsu(L) + S, dark = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) dark[i] = L[i] < thr ? 1 : 0;
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), comps = [], maxA = w * h / 60;
    for (let s = 0; s < w * h; s++) {
      if (!dark[s] || seen[s]) continue;
      let sp = 0, area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, out = false; stack[sp++] = s; seen[s] = 1;
      while (sp) {
        const p = stack[--sp], x = p % w, y = (p - x) / w; area++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || area > maxA) out = true;
        if (x > 0 && dark[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
        if (x < w - 1 && dark[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
        if (y > 0 && dark[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[sp++] = p - w; }
        if (y < h - 1 && dark[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[sp++] = p + w; }
      }
      if (out || area < 5) continue;
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      comps.push({ area, x: sx / area, y: sy / area, bw, bh, aspect: Math.max(bw, bh) / Math.min(bw, bh), fill: area / (bw * bh) });
    }
    return pickDots(comps);
  }
  function pickDots(comps) {
    const round = comps.filter(c => c.aspect < 1.6 && c.fill > .55);
    if (round.length < 2) return { dots: [], pipR: 0 };
    const areas = round.map(c => c.area).sort((a, b) => a - b);
    const med = areas[Math.floor(areas.length * .6)];
    const dots = [];
    for (const c of comps) {
      if (c.aspect < 1.6 && c.fill > .55 && c.area >= med * .35 && c.area <= med * 2.6) dots.push({ x: c.x, y: c.y });
      else if (c.aspect >= 1.6 && c.aspect <= 2.7 && c.fill > .45 && c.area >= med * 1.4 && c.area <= med * 3.2) {
        if (c.bw >= c.bh) { const q = c.bw / 4; dots.push({ x: c.x - q, y: c.y }, { x: c.x + q, y: c.y }); }
        else { const q = c.bh / 4; dots.push({ x: c.x, y: c.y - q }, { x: c.x, y: c.y + q }); }
      }
    }
    return { dots, pipR: Math.sqrt(med / Math.PI) };
  }
  function detect(img, sens, method) {
    if (method === 'holes') return detectHoles(lumOf(img), img.width, img.height, sens);
    if (method === 'contrast') return detectContrast(img, sens);
    // both ways, merged: a dot found by both counts once
    const a = detectContrast(img, sens), b = detectHoles(lumOf(img), img.width, img.height, sens);
    const pipR = a.pipR && b.pipR ? Math.min(a.pipR, b.pipR) : (a.pipR || b.pipR);
    const dots = a.dots.slice(), near = Math.max(3, pipR * 1.2);
    for (const d of b.dots) if (!dots.some(e => Math.hypot(e.x - d.x, e.y - d.y) < near)) dots.push(d);
    return { dots, pipR };
  }
  function detectContrast(img, sens) {
    const w = img.width, h = img.height, L = lumOf(img);
    let R = Math.max(8, Math.round(Math.min(w, h) / 28));
    let res = detectOnce(L, w, h, R, sens);
    if (res.pipR && res.pipR * 2 > R * 1.1) { R = Math.ceil(res.pipR * 3.6); res = detectOnce(L, w, h, R, sens); }   // big close-up dots: look wider
    return res;
  }

  // ---------- the widget ----------
  function mount(el, opts = {}) {
    if (!styled) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); styled = true; }
    el.innerHTML = `
      <div class="dc-btns">
        <button class="dc-go" type="button">📷 Snap my dominoes</button>
        <button class="dc-pick" type="button">🖼️ Or choose a saved photo</button>
      </div>
      <input type="file" accept="image/*" capture="environment" hidden class="dc-cam">
      <input type="file" accept="image/*" hidden class="dc-gal">
      <div class="dc-msg" aria-live="polite"></div>
      <div class="dc-out" hidden>
        <div class="dc-stage"><canvas></canvas><div class="dc-badge"></div></div>
        <div class="dc-tip">Every dot should have a green ring. <b>Missed one? Tap it.</b> A ring on something that isn't a dot? <b>Tap the ring</b> to remove it.</div>
        <div class="dc-row">
          <button type="button" class="dc-undo">↶ Undo tap</button>
          <span>Finding dots:</span>
          <span class="dc-seg"><button type="button" data-s="fewer">Fewer</button><button type="button" data-s="normal" class="on">Normal</button><button type="button" data-s="more">More</button></span>
        </div>
      </div>`;
    const q = s => el.querySelector(s);
    const cv = q('canvas'), ctx = cv.getContext('2d'), msg = q('.dc-msg');
    let img = null, data = null, dots = [], pipR = 6, hist = [], sens = 'normal';
    const api = { count: 0, active: false, reset };
    const say = (t, bad) => { msg.textContent = t; msg.className = 'dc-msg' + (bad ? ' bad' : ''); };

    q('.dc-go').addEventListener('click', () => q('.dc-cam').click());
    q('.dc-pick').addEventListener('click', () => q('.dc-gal').click());
    [q('.dc-cam'), q('.dc-gal')].forEach(inp => inp.addEventListener('change', () => { const f = inp.files[0]; inp.value = ''; if (f) load(f); }));
    q('.dc-undo').addEventListener('click', () => { if (hist.length) { dots = hist.pop(); draw(); } });
    el.querySelectorAll('.dc-seg button').forEach(b => b.addEventListener('click', () => {
      sens = b.dataset.s; el.querySelectorAll('.dc-seg button').forEach(x => x.classList.toggle('on', x === b)); if (data) run();
    }));

    function load(f) {
      say('Counting…');
      const url = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        const s = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight));
        cv.width = Math.round(im.naturalWidth * s); cv.height = Math.round(im.naturalHeight * s);
        ctx.drawImage(im, 0, 0, cv.width, cv.height); img = im; URL.revokeObjectURL(url);
        data = ctx.getImageData(0, 0, cv.width, cv.height);
        q('.dc-out').hidden = false; run();
        opts.onPhoto && opts.onPhoto();
        window.labTrack && labTrack('dots', 1);
      };
      im.onerror = () => say("Couldn't open that picture. Try another one.", true);
      im.src = url;
    }
    function run() {
      const t0 = performance.now(); const r = detect(data, sens);
      dots = r.dots.map(d => ({ x: d.x, y: d.y })); pipR = r.pipR || Math.max(5, cv.width / 120); hist = [];
      const ms = Math.round(performance.now() - t0);
      say(dots.length ? `Found ${dots.length} dots in ${ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s'}. Check the rings, then tap to fix any misses.`
        : "I couldn't find dots. Shoot from straight above in good light, tiles face up on a darker table, or try “More”.", !dots.length);
      draw();
    }
    function draw() {
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const r = Math.max(pipR * 1.45, 5), lw = Math.max(2, cv.width / 350);
      for (const d of dots) {
        ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.lineWidth = lw + 2; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.stroke();
        ctx.lineWidth = lw; ctx.strokeStyle = d.m ? '#3AA0FF' : '#3DFF7A'; ctx.stroke();
      }
      api.count = dots.length; api.active = true;
      q('.dc-badge').textContent = `${dots.length} dot${dots.length === 1 ? '' : 's'}`;
      opts.onCount && opts.onCount(dots.length);
    }
    cv.addEventListener('click', e => {
      if (!data) return;
      const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) * cv.width / b.width, y = (e.clientY - b.top) * cv.height / b.height;
      const near = Math.max(pipR * 1.8, 12 * cv.width / b.width);
      let bi = -1, bd = 1e9; dots.forEach((d, i) => { const dd = Math.hypot(d.x - x, d.y - y); if (dd < bd) { bd = dd; bi = i; } });
      hist.push(dots.slice());
      if (bi >= 0 && bd <= near) dots.splice(bi, 1); else dots.push({ x, y, m: 1 });
      draw();
    });
    function reset() { data = null; img = null; dots = []; api.count = 0; api.active = false; q('.dc-out').hidden = true; say(''); }
    return api;
  }
  window.DotCount = { mount, detect };
})();
