// Checks the resolution governor against model machines: frame time = cpu + gpu * scale^2, rounded up to 60 Hz ticks
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/gfx/post.js', import.meta.url), 'utf8'), a = src.indexOf('export function createGovernor'), b = src.indexOf('\n}\n', a) + 2;
const createGovernor = new Function(src.slice(a, b).replace('export ', '') + '; return createGovernor;')();
let bad = 0;
for (const [name, cpu, gpu, lo, hi, jitter = 0] of [['fast', 3, 9, 1, 1], ['mixed 60/30', 3, 12.5, 0.8, 0.95, 0.35], ['needs a little less', 3, 17, 0.8, 0.9], ['slow gpu', 4, 32, 0.6, 0.7], ['cpu bound', 26, 2, 1, 1]]) {
  const g = createGovernor(); let s = 1, t = 0, changes = 0, r = 7; const seen = {};
  while (t < 240) { r = (r * 16807) % 2147483647; const ms = Math.ceil((cpu + gpu * s * s) * (1 + jitter * (r / 2147483647 * 2 - 1)) / 16.67) * 16.67, n = g.step(ms, s); if (n !== s) changes++; s = n; t += ms / 1000; if (t > 30) seen[s] = (seen[s] || 0) + ms / 1000; }
  const main = +Object.entries(seen).sort((x, y) => y[1] - x[1])[0][0], ok = main >= lo && main <= hi && changes < 24; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, 'scale', main, 'changes', changes);
}
process.exit(bad ? 1 : 0);
