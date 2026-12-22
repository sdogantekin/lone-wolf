// node tools/coastcheck.mjs : checks the open-water guarantees of docs/CONTRACT.md, outline sizes and heightAt speed.
import { COASTS, buildOutline } from '../src/models/coastHeights.js';
import { slot } from './slot.mjs';
const release = await slot('cpu'); let bad = 0;
const check = (name, id, inside, minDepth, maxDepth, x0, x1, z0, z1, step = 20) => {
  const f = COASTS[id].heightAt; let lo = 1e9, hi = -1e9, at = null, n = 0;
  for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) { if (!inside(x, z)) continue; n++; const d = -f(x, z); if (!(d >= lo)) { lo = d; at = [x, z]; } if (d > hi) hi = d; }
  const ok = lo >= minDepth && hi <= maxDepth; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} ${name}: depth ${lo.toFixed(1)}..${hi.toFixed(1)} (want ${minDepth}..${maxDepth}) shallowest at ${at} [${n} samples]`);
};
const land = (id, x, z, r, min) => { let top = -1e9; for (let i = -r; i <= r; i += r / 40) for (let j = -r; j <= r; j += r / 40) top = Math.max(top, COASTS[id].heightAt(x + i, z + j)); const ok = top >= min; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} land near ${x},${z}: top ${top.toFixed(0)} m (want >= ${min})`); };
check('flow', 'scapa', (x, z) => (x / 3200) ** 2 + (z / 2500) ** 2 <= 1, 35, 45.5, -3200, 3200, -2500, 2500);
check('Kirk Sound', 'scapa', (x, z) => Math.abs(z - 800) < 220, 14, 60, 2700, 5200, 580, 1020, 5);
check('sea', 'newyork', () => true, 25, 62, -11000, 11000, -3000, 6000, 40);
check('anchorage', 'wewak', (x, z) => (x / 3000) ** 2 + (z / 2100) ** 2 <= 1, 45, 70.5, -3000, 3000, -2100, 2100);
check('north channel', 'wewak', x => Math.abs(x) < 600, 45, 75, -600, 600, -6000, -1800, 10);
land('scapa', -3800, 0, 900, 8); land('scapa', -6100, 4300, 900, 250); land('newyork', 0, -3900, 300, 3); land('newyork', -4500, -8500, 300, 3);
land('wewak', -2600, -2900, 600, 60); land('wewak', 2700, -2800, 600, 60); land('wewak', 0, 10500, 3000, 700);
for (const id in COASTS) {
  const f = COASTS[id].heightAt, s = COASTS[id].domain; let nan = 0, t = performance.now(); const N = 400;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!Number.isFinite(f(s.cx + (i / N - 0.5) * s.size * 1.6, s.cz + (j / N - 0.5) * s.size * 1.6))) nan++;
  const us = (performance.now() - t) * 1000 / N / N; if (nan) bad++;
  t = performance.now(); const o = buildOutline(id), n = o.reduce((a, l) => a + l.length, 0); if (n > 400 || !o.length) bad++;
  console.log(`${id}: heightAt ${us.toFixed(2)} us, ${nan} non-finite; outline ${o.length} polygons, ${n} points, ${(performance.now() - t).toFixed(0)} ms`);
}
release(); process.exit(bad ? 1 : 0);
