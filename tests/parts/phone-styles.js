// The styles for shorter phones must come after the ones for taller phones, or the browser ignores them (review of e6ba8d0).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../../dave/app.css', import.meta.url), 'utf8');
const heights = [...css.matchAll(/@media \(max-width: 600px\) and \(max-height: (\d+)px\) and \(orientation: portrait\)/g)].map(m => +m[1]);
assert.ok(heights.length >= 4, 'the short-phone styles are missing');
assert.deepEqual(heights, [...heights].sort((a, b) => b - a), `tallest first, got ${heights}`);
console.log(`Short-phone styles in order: ${heights.join(', ')} px.`);
