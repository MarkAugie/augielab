// The 3D shaker: three ivory dice on a felt plate under a glass dome. Draws only while something moves.
import * as THREE from '/lab/vendor/three.module.min.js';
import { DOME_H, FACE, FLOOR_R, FPS, thumps } from './shake.js';

const IVORY = '#f3e8cf', INK = '#080606', RED = '#b01a0a';
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function faceTextures(n, aniso) {
  const S = 256, [c, g] = canvasOf(S, S), [bc, b] = canvasOf(S, S);
  g.fillStyle = IVORY; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(150,110,60,${Math.random() * .05})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); const y = Math.random() * S; g.moveTo(0, y); g.bezierCurveTo(S * .3, y + 14, S * .6, y - 14, S, y + 6); g.stroke(); }
  b.fillStyle = '#fff'; b.fillRect(0, 0, S, S);
  for (const [x, y] of PIPS[n]) {
    const X = S / 2 + x * S * .235, Y = S / 2 + y * S * .235, R = S * (n === 1 ? .155 : .088);
    g.fillStyle = n === 1 || n === 4 ? RED : INK; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill();
    const s = g.createRadialGradient(X, Y - R * .5, R * .1, X, Y, R); s.addColorStop(0, 'rgba(0,0,0,.4)'); s.addColorStop(.7, 'rgba(0,0,0,.05)'); s.addColorStop(1, 'rgba(255,255,255,.12)'); g.fillStyle = s; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill();
    const d = b.createRadialGradient(X, Y, 0, X, Y, R * 1.12); d.addColorStop(0, '#000'); d.addColorStop(.6, '#333'); d.addColorStop(1, '#fff'); b.fillStyle = d; b.beginPath(); b.arc(X, Y, R * 1.12, 0, 7); b.fill();
  }
  const map = new THREE.CanvasTexture(c), bumpMap = new THREE.CanvasTexture(bc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = bumpMap.anisotropy = aniso; return { map, bumpMap };
}
// A cube with rounded edges: push the points of a fine box onto a smaller box plus a radius.
function roundedCube(r = .13) {
  const g = new THREE.BoxGeometry(1, 1, 1, 14, 14, 14), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), m = .5 - r;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(Math.max(-m, Math.min(m, v.x)), Math.max(-m, Math.min(m, v.y)), Math.max(-m, Math.min(m, v.z))); v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); }
  return g;
}
// What the glass and lacquer reflect: a dark room with a few soft lamps.
function room(renderer) {
  const s = new THREE.Scene(), add = (color, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color('#1a2a2e'); add('#fff1d6', 9, 0, 9, 1, 7, 4); add('#ffd9a0', 5, -8, 5, 4, 2, 5); add('#cfeaf2', 4, 8, 4, 3, 2, 6); add('#ffffff', 2.5, 0, 3, -9, 9, 1.4);
  const gen = new THREE.PMREMGenerator(renderer), t = gen.fromScene(s, .035).texture; gen.dispose(); return t;
}
function feltTexture() {
  const S = 256, [c, g] = canvasOf(S, S); g.fillStyle = '#12626a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { g.strokeStyle = Math.random() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; const x = Math.random() * S, y = Math.random() * S, a = Math.random() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t;
}

export function createDome(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 60); scene.environment = room(renderer);
  scene.add(new THREE.HemisphereLight('#dff3f2', '#3a1a10', .35));
  const lamp = new THREE.SpotLight('#ffedcf', 420, 30, .42, .7, 2); lamp.position.set(-3.4, 10.5, 3.6); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 5; lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .02; lamp.shadow.camera.near = 5; lamp.shadow.camera.far = 18; scene.add(lamp, lamp.target);

  // the shaker, bottom to top
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .42 })); shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = -.92; shadowPlane.receiveShadow = true; scene.add(shadowPlane);
  const turned = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96), mat); scene.add(m); return m; };
  const R = FLOOR_R + .12, lacquer = new THREE.MeshPhysicalMaterial({ color: '#7d1a0d', roughness: .38, clearcoat: .8, clearcoatRoughness: .08 }), brass = new THREE.MeshStandardMaterial({ color: '#d9a548', metalness: 1, roughness: .24 });
  const base = turned([[0, -.9], [R + .62, -.9], [R + .72, -.82], [R + .74, -.66], [R + .62, -.42], [R + .42, -.2], [R + .36, -.06], [R + .3, .02], [R + .14, .05], [R + .1, .02], [R + .1, -.2]], lacquer); base.castShadow = base.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + .12, .055, 14, 110), brass); ring.rotation.x = Math.PI / 2; ring.position.y = .07; ring.castShadow = true; scene.add(ring);
  const foot = new THREE.Mesh(new THREE.TorusGeometry(R + .73, .05, 12, 110), brass); foot.rotation.x = Math.PI / 2; foot.position.y = -.72; scene.add(foot);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(R + .08, R + .08, .16, 90), new THREE.MeshStandardMaterial({ map: feltTexture(), roughness: .96, envMapIntensity: .35 })); plate.position.y = -.08; plate.receiveShadow = true; scene.add(plate);
  const inlay = new THREE.Mesh(new THREE.RingGeometry(R - .3, R - .255, 90), new THREE.MeshStandardMaterial({ color: '#d9a548', metalness: .7, roughness: .4, transparent: true, opacity: .75 })); inlay.rotation.x = -Math.PI / 2; inlay.position.y = .083; plate.add(inlay);

  const H = DOME_H + .35, wall = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI / 2; wall.push([Math.pow(Math.cos(a), .72) * (R + .1), .08 + Math.sin(a) * H]); }
  const glass = new THREE.MeshPhysicalMaterial({ color: '#eafcff', transparent: true, opacity: .1, roughness: .03, envMapIntensity: 1.1, side: THREE.FrontSide, depthWrite: false });
  // glass looks thicker at its edge: more opaque where you look along it
  const clear = { value: 1 };                                 // the glass clears a little when we look closer
  const clearer = s => { s.uniforms.clear = clear; s.fragmentShader = 'uniform float clear;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.2); diffuseColor.a = clamp(.035 + rim * .5 + max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b) * .16, 0., .7) * clear;\n#include <opaque_fragment>'); };
  glass.onBeforeCompile = clearer;
  const dome = turned(wall, glass); dome.renderOrder = 2; const inner = new THREE.Mesh(dome.geometry, glass.clone()); inner.material.onBeforeCompile = clearer; inner.material.side = THREE.BackSide; inner.material.opacity = .06; inner.renderOrder = 1; scene.add(inner);

  const aniso = renderer.capabilities.getMaxAnisotropy(), at = f => +Object.keys(FACE).find(n => FACE[n].every((v, i) => v === f[i]));
  const sides = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(f => new THREE.MeshPhysicalMaterial({ ...faceTextures(at(f), aniso), bumpScale: .9, roughness: .46, clearcoat: .22, clearcoatRoughness: .3, envMapIntensity: .5 }));
  const cube = roundedCube(), dice = [0, 1, 2].map(() => { const m = new THREE.Mesh(cube, sides); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });

  // ---------- camera: a wide look for the shake, then closer to read the dice ----------
  let near = 0, mid = [0, 0], room3 = [2.4, 2.4]; const pos = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  // mid = the middle of the dice, room3 = how far they spread from it
  function aim() {
    const portrait = Math.max(1, 1.35 / camera.aspect), e = near * near * (3 - 2 * near);
    pos.set(0, 10.2, 9.2).multiplyScalar(portrait); look.set(0, .72, 0);
    const far = Math.max(7.4, room3[1] / .268, room3[0] / (.268 * camera.aspect));   // close, but every die stays in the picture
    tmp.set(mid[0], .5 + far * .88, mid[1] + far * .475); pos.lerp(tmp, e); tmp.set(mid[0], .5, mid[1]); look.lerp(tmp, e); clear.value = 1 - .6 * e;
    camera.position.copy(pos); camera.lookAt(look);
  }
  let pose = null, ratio = Math.min(2, window.devicePixelRatio || 1), size = [0, 0];
  const put = f => f.forEach(({ p, q }, i) => { dice[i].position.set(...p); dice[i].quaternion.set(...q); });
  const draw = () => { if (!pose || !size[0]) return; aim(); renderer.render(scene, camera); };
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; size = [w, h]; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); }
  new ResizeObserver(resize).observe(canvas);
  const gather = f => { const x = f.map(d => d.p[0]), z = f.map(d => d.p[2]), half = a => (Math.max(...a) - Math.min(...a)) / 2, m = a => (Math.max(...a) + Math.min(...a)) / 2; mid = [m(x), m(z)]; room3 = [half(x) + 1, half(z) + 1]; };
  canvas.addEventListener('webglcontextrestored', draw);

  let stop = null;
  return {
    kind: '3d',
    set(f, close = false) { pose = f; put(f); gather(f); near = close ? 1 : 0; draw(); },
    skip() { stop?.(); },
    // Plays the steps from shake.js, then moves in. Resolves when the dice have stopped, not after the camera move.
    play(frames) {
      stop?.();
      return new Promise((resolve, reject) => {
        const from = near, last = frames.length - 1, endAt = last / FPS, closer = .55; let t0 = 0, slow = 0, seen = 0, prev = 0, told = false, raf = 0;
        const tell = () => { if (!told) { told = true; pose = frames[last]; resolve(); } };
        const finish = () => { cancelAnimationFrame(raf); stop = null; pose = frames[last]; put(pose); plate.position.y = -.08; gather(pose); near = 1; draw(); tell(); };
        const step = now => {
          t0 ||= now; const t = (now - t0) / 1000;
          if (prev) { seen++; if (now - prev > 30) slow++; if (seen === 24 && slow > 14 && ratio > 1) { ratio = Math.max(1, ratio * .7); resize(); } } prev = now;   // a slow phone gets a softer picture, not a jerky one
          const k = Math.min(last, t * FPS), a = Math.floor(k), b = Math.min(last, a + 1), u = k - a;
          dice.forEach((m, i) => { const A = frames[a][i], B = frames[b][i]; m.position.set(A.p[0] + (B.p[0] - A.p[0]) * u, A.p[1] + (B.p[1] - A.p[1]) * u, A.p[2] + (B.p[2] - A.p[2]) * u); m.quaternion.set(...A.q).slerp(tmpQ.set(...B.q), u); });
          let dip = 0; for (const h of thumps) { const s = t - h; if (s > 0 && s < .3) dip = Math.sin(s / .3 * Math.PI) * .12; } plate.position.y = -.08 - dip;
          if (t < endAt) near = Math.max(0, from * (1 - t / .4)); else { if (!told) { gather(frames[last]); near = 0; } tell(); near = Math.min(1, (t - endAt) / closer); if (near >= 1) return finish(); }
          pose = frames[a]; draw(); raf = requestAnimationFrame(safe);
        };
        const safe = now => { try { step(now); } catch (e) { cancelAnimationFrame(raf); stop = null; reject(e); } };   // never leave the table waiting
        stop = finish; raf = requestAnimationFrame(safe);
      });
    },
  };
}
const tmpQ = new THREE.Quaternion();
