// Counts the odds away from the page, so a slow phone stays smooth.
import { compileWild } from '../engine/rules.js';
import { numbers } from './coach.js';

onmessage = ({ data: { id, view, turn } }) => {
  try { postMessage({ id, n: numbers({ ...view, isWild: compileWild(view.wild, view.follow, view.middle) }, turn) }); } catch (e) { postMessage({ id, error: String(e) }); }
};
