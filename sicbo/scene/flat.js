// The same stage without 3D, for browsers that can't draw it: three flat dice that wobble and stop.
import { die } from '../ui/draw.js';
export function createFlat(box) {
  let stop = null; const show = dice => { box.innerHTML = dice.map(n => die(n, 'big')).join(''); };
  return {
    kind: 'flat', show, skip() { stop?.(); },
    play(dice) { stop?.(); return new Promise(resolve => {
      const spin = setInterval(() => show(dice.map(() => 1 + Math.floor(Math.random() * 6))), 110); box.classList.add('shaking');
      const end = () => { clearInterval(spin); clearTimeout(timer); box.classList.remove('shaking'); stop = null; show(dice); resolve(); }, timer = setTimeout(end, 1700); stop = end;
    }); },
  };
}
