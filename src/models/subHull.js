// Lofted submarine hulls: pressure hull + flooded casing, flood slots fitted to the surface, planked deck.
import { grid, curve, lerp, clamp, box, orient_ as orient } from './subKit.js';

// t: {z0, z1, rx, ry, yc, dw (deck half width), dy (deck height), top (deg), rakeB, rakeS} each table [[z, value],...]; rake tables [[depth below deck, dz],...]
export function makeHull(t) {
  const f = {}; for (const k of ['rx', 'ry', 'yc', 'dw', 'dy']) f[k] = curve(t[k]);
  const rb = curve(t.rakeB), rs = curve(t.rakeS), NA = 14, NC = 6, top = t.top * Math.PI / 180;
  const row = (z, j) => { // j in 0..NA+NC -> [x, y]
    if (j <= NA) { const a = lerp(-Math.PI / 2, top, j / NA); return [f.rx(z) * Math.cos(a), f.yc(z) + f.ry(z) * Math.sin(a)]; }
    const x0 = f.rx(z) * Math.cos(top), y0 = f.yc(z) + f.ry(z) * Math.sin(top), v = (j - NA) / NC, e = 1 - (1 - v) ** 2;
    return [lerp(x0, f.dw(z), e), lerp(y0, f.dy(z), v)];
  };
  const shift = (z, y) => { const d = f.dy(z) - y; return rb(d) * clamp((t.z0 + t.lb - z) / t.lb) ** 1.6 - rs(d) * clamp((z - t.z1 + t.ls) / t.ls) ** 1.6; };
  const J = NA + NC;
  // surface point + outward normal at nominal station z, height y (starboard)
  const xAt = (z, y) => { let a = row(z, 0); if (y <= a[1]) return a[0]; for (let j = 1; j <= J; j++) { const b = row(z, j); if (y <= b[1]) return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1)); a = b; } return a[0]; };
  const surf = (z, y, o = 0) => { const x = xAt(z, y), e = 0.05, dy = (xAt(z, y + e) - xAt(z, y - e)) / (2 * e), dz = (xAt(z + e, y) - xAt(z - e, y)) / (2 * e), l = Math.hypot(1, dy, dz); return [x + o / l, y - o * dy / l, z + shift(z, y) - o * dz / l, 1 / l, -dy / l, -dz / l]; };
  return {
    f, xAt, surf, shift, deckHalf: f.dw, deckY: f.dy,
    loft(kit, mat, n = 84, tint) {
      const zs = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, c = 0.5 - 0.5 * Math.cos(Math.PI * u); return lerp(t.z0, t.z1, lerp(u, c, 0.6)); });
      for (const s of [1, -1]) kit.put(mat, grid(zs.map(z => Array.from({ length: J + 1 }, (_, j) => { const p = row(z, j); return [p[0] * s, p[1], z + shift(z, p[1])]; })), (x, y, z, i, j) => j < 3 ? [s * 0.4, -0.6, 0] : [s, 0, 0]), 0, 0, 0, 0, 0, 0, tint);
    },
    // rounded flood slots on both sides, laid on the surface
    slots(kit, mat, { z0, z1, step, w, h, y, skip, r = 0.5, o = 0.012, tint }) {
      const g = { p: [], n: [], i: [] };
      for (let z = z0; z <= z1; z += step) { if (skip?.(z)) continue; const yy = typeof y === 'function' ? y(z) : y;
        for (const s of [1, -1]) { const b = g.p.length / 3, c = [];
          for (let k = 0; k < 8; k++) { const a = Math.PI * 2 * (k + 0.5) / 8, ca = Math.cos(a), sa = Math.sin(a), rr = Math.min(w, h) * r; c.push([Math.sign(ca) * (w / 2 - rr) + ca * rr, Math.sign(sa) * (h / 2 - rr) + sa * rr]); }
          for (const [a, q] of [[0, 0], ...c]) { const P = surf(z + a, yy + q, o); g.p.push(P[0] * s, P[1], P[2]); g.n.push(P[3] * s, P[4], P[5]); }
          for (let k = 0; k < 8; k++) g.i.push(b, b + 1 + k, b + 1 + (k + 1) % 8); } }
      kit.thin(() => kit.put(mat, orient(g), 0, 0, 0, 0, 0, 0, tint));
    },
    // weld seam / strake line along the side
    seam(kit, mat, y, z0, z1, h = 0.03, o = 0.014) { const n = Math.ceil((z1 - z0) / 0.8); for (const s of [1, -1]) kit.thin(() => kit.put(mat, grid([0, 1, 2, 3].map(j => Array.from({ length: n + 1 }, (_, i) => { const z = lerp(z0, z1, i / n), yy = (typeof y === 'function' ? y(z) : y), q = surf(z, yy + [-h, -h * 0.5, h * 0.5, h][j], j % 3 ? o : 0); return [q[0] * s, q[1], q[2]]; })), () => [s, 0, 0]))); },
    // longitudinal planking with real gaps; holes: [[x0,x1,z0,z1],...]
    planks(kit, mat, { z0, z1, w = 0.13, gap = 0.022, margin = 0.14, len = 5.2, seg = 1.4, holes = [], lift = 0.03, tint = [1, 1, 1], rand }) {
      const g = { p: [], n: [], i: [] }, C = [], half = z => f.dw(z) - margin, m = Math.ceil(4 / (w + gap));
      for (let k = -m; k <= m; k++) { const x = k * (w + gap), ax = Math.abs(x) + w / 2;
        let a = z0, off = rand() * len; for (let z = z0 - off; z < z1; z += len) {
          let s = Math.max(z + 0.012, a), e = Math.min(z + len - 0.012, z1); const br = 0.86 + rand() * 0.28, wm = rand() * 0.05;
          while (s < e && half(s) < ax) s += 0.1; while (e > s && half(e) < ax) e -= 0.1; if (e - s < 0.15) continue;
          let runs = [[s, e]]; for (const H of holes) if (x + w / 2 > H[0] && x - w / 2 < H[1]) runs = runs.flatMap(([p, q]) => q <= H[2] || p >= H[3] ? [[p, q]] : [[p, H[2]], [H[3], q]].filter(r => r[1] - r[0] > 0.05));
          for (const [p, q] of runs) { const n = Math.max(1, Math.ceil((q - p) / seg)), b = g.p.length / 3;
            for (let i = 0; i <= n; i++) { const zz = lerp(p, q, i / n), y = f.dy(zz) + lift; for (const xx of [x - w / 2, x + w / 2]) { g.p.push(xx, y, zz); g.n.push(0, 1, 0); C.push(br * tint[0] * (1 + wm), br * tint[1], br * tint[2] * (1 - wm)); } }
            for (let i = 0; i < n; i++) { const o = b + i * 2; g.i.push(o, o + 1, o + 3, o, o + 3, o + 2); } } } }
      const P0 = kit.parts[mat] ? kit.parts[mat].c.length : 0; kit.put(mat, orient(g)); const c = kit.parts[mat].c; for (let i = 0; i < C.length; i++) c[P0 + i] = C[i];
    },
    // dark sub-deck and steel edge stringer
    deckBase(kit, dark, steel, z0, z1, margin = 0.14, lift = 0.035, n = 70) {
      const zs = Array.from({ length: n + 1 }, (_, i) => lerp(z0, z1, i / n));
      kit.put(dark, grid(zs.map(z => [-1, -0.5, 0, 0.5, 1].map(u => [u * Math.max(f.dw(z) - margin * 0.6, 0.004), f.dy(z) - 0.03, z])), () => [0, 1, 0]), 0, 0, 0, 0, 0, 0, [0.6, 0.6, 0.6]);
      for (const s of [1, -1]) kit.put(steel, grid(zs.map(z => { const w = f.dw(z), i = Math.max(w - margin, 0); return [[s * w, f.dy(z) - 0.002, z], [s * (w - 0.01), f.dy(z) + lift, z], [s * i, f.dy(z) + lift, z], [s * i, f.dy(z) - 0.03, z]]; }), (x, y, z, i, j) => j < 1 ? [s, 0.6, 0] : j > 2 ? [-s, 0.2, 0] : [0, 1, 0]));
    },
  };
}

// saddle tank / ballast blister hugging the hull between two heights
export function blister(kit, mat, hull, { z0, z1, yTop, yBot, bulge, n = 56, m = 14, pow = 0.55 }) {
  const mid = (z0 + z1) / 2, L = (z1 - z0) / 2;
  const pt = (z, v) => { const u = Math.abs(z - mid) / L, s = Math.sqrt(Math.max(0, 1 - u ** 3.2)), yc = lerp(yTop, yBot, 0.45), y = yc + (lerp(yTop, yBot, v) - yc) * (0.25 + 0.75 * s); return [hull.xAt(z, y) - 0.04 + bulge * s * Math.sin(Math.PI * clamp(v, 0, 1)) ** pow, y, z]; };
  for (const s of [1, -1]) kit.put(mat, grid(Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1, z = mid + L * Math.sign(u) * (1 - (1 - Math.abs(u)) ** 1.35); return Array.from({ length: m + 1 }, (_, j) => { const v = 0.5 - 0.5 * Math.cos(Math.PI * j / m), p = pt(z, v); return [p[0] * s, p[1], p[2]]; }); }), (x, y, z) => [s, (y + 1) * 0.1, 0]));
  return pt;
}
