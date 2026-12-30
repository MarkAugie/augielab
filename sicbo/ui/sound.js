// Sounds made on the spot, no files: dice knocking, a chip going down, a small chime for a win. Off until you turn them on.
let ctx = null, out = null, noise = null, on = false, playing = [];
export function setSound(yes) { on = yes; if (!yes) hush(); }
export function wake() {                                       // browsers only allow sound after a tap, so this is called from taps
  if (!on) return false;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * .2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); return true;
  } catch { on = false; return false; }                        // no sound here: play on in silence
}
function knock(at, loud, pitch) {                              // a short burst of noise through a filter sounds like a die on wood
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 3;
  g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(.001, at + .07); s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + .08); playing.push(s); s.onended = () => { playing = playing.filter(x => x !== s); };
}
function bell(at, pitch, loud, long) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = pitch; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + long); o.connect(g).connect(out); o.start(at); o.stop(at + long + .02);
}
// When a die changes direction suddenly, it hit something. Works on the steps from shake.js. Returns [{ at, loud }].
export function knocksIn(frames, fps) {
  const list = []; for (let k = 2; k < frames.length; k++) { let most = 0; for (let i = 0; i < 3; i++) { const a = frames[k - 2][i].p, b = frames[k - 1][i].p, c = frames[k][i].p; most = Math.max(most, Math.hypot(...c.map((v, j) => v - 2 * b[j] + a[j])) * fps); }
    if (most > 1.2 && (!list.length || k / fps - list.at(-1).at > .045)) list.push({ at: k / fps, loud: Math.min(1, most / 12) }); }
  return list;
}
export function shakeSound(knocks) { if (!wake()) return; hush(); const t = ctx.currentTime + .03; for (const k of knocks) knock(t + k.at, .25 + 1.6 * k.loud, 1300 + Math.random() * 1500); }
export function hush() { for (const s of playing) { try { s.stop(); } catch { /* it had ended */ } } playing = []; }
export function chipSound() { if (!wake()) return; const t = ctx.currentTime; knock(t, 1.1, 3400); knock(t + .035, .5, 4300); }
export function winSound(big) { if (!wake()) return; const t = ctx.currentTime + .05; (big ? [523, 659, 784, 1047] : [659, 880]).forEach((f, i) => bell(t + i * .1, f, .22, .6)); }
