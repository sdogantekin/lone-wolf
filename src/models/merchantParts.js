// Fittings for the merchant ships: houses, funnels, masts, derricks, boats, guns, deck cargo.
import { outline, ring, lerp, clamp, norm } from './merchantKit.js';

const PI = Math.PI;
export function partsFor(k, r, { lit = false } = {}) {
  const P = {}, glow = (p = 0.7) => (lit && r() < p ? 'light' : 'glass');
  // ---- openings
  P.port = (p, n, rad = 0.24) => { const q = [p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, p[2] + n[2] * 0.03]; k.cyl('metal', q, [q[0] + n[0] * 0.06, q[1] + n[1] * 0.06, q[2] + n[2] * 0.06], rad * 1.3, rad * 1.15, 8, 0); k.disc(glow(), [q[0] + n[0] * 0.035, q[1] + n[1] * 0.035, q[2] + n[2] * 0.035], n, rad * 1.18); };
  P.window = (p, n, w, h, mat) => { const o = d => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d]; k.pane('dark', o(0.04), n, w + 0.16, h + 0.16); k.pane(mat || glow(), o(0.08), n, w, h); };
  P.door = (x, y, z, nx, nz) => { const n = [nx, 0, nz]; k.at(x, y, z, Math.atan2(nx, nz), () => { k.box('dark', 0, 0.2, 0, 0.95, 1.95, 0.06); k.box('upper', 0, 0.3, 0.03, 0.75, 1.75, 0.08); k.box('metal', 0.3, 1.1, 0.08, 0.08, 0.2, 0.08); }); return n; };
  // openings along an outline. type port|window|bridge, faces: string of f,a,s (front, after, sides)
  P.openings = (o, y, { type = 'port', pitch = 2.4, w = 0.75, h = 0.85, faces = 'fas', skip = 0.08, margin = 0.7 } = {}) => {
    let A = 0; o.forEach((p, i) => { const q = o[(i + 1) % o.length]; A += p[0] * q[1] - q[0] * p[1]; });
    const put = (x, z, n) => { if (r() < skip) return; type === 'port' ? P.port([x, y, z], n) : P.window([x, y, z], n, w, h); };
    // group consecutive edges by face so curved fronts get an even pitch
    const runs = []; o.forEach((p, i) => { const q = o[(i + 1) % o.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-3) return; const s = (A > 0 ? 1 : -1) / l, n = [(q[1] - p[1]) * s, 0, -(q[0] - p[0]) * s], f = n[2] < -0.5 ? 'f' : n[2] > 0.5 ? 'a' : 's'; const last = runs[runs.length - 1]; if (last && last.f === f) last.e.push([p, q, l, n]); else runs.push({ f, e: [[p, q, l, n]] }); });
    for (const run of runs) {
      if (!faces.includes(run.f)) continue; const T = run.e.reduce((s, e) => s + e[2], 0) - margin * 2, c = Math.floor(T / pitch); if (T < 0) continue;
      for (let i = 0; i <= c; i++) { let d = margin + (T - c * pitch) / 2 + i * pitch; for (const [p, q, l, n] of run.e) { if (d <= l + 1e-6) { const t = d / l; put(lerp(p[0], q[0], t), lerp(p[1], q[1], t), n); break; } d -= l; } }
    }
  };
  // one storey of superstructure; returns the y of its roof deck
  P.tier = ({ z0, z1, w, y, h = 2.5, fb = 0, ab = 0, over = 0.5, overF = over, win = {}, rail = true, mat = 'upper', deckMat = 'deck', doors = true, posts = over > 0.9, dy = 0.3, cx = 0 }) => {
    const Y = y + h; k.at(cx, 0, 0, 0, () => {
      const o = outline(z0, z1, w, fb, ab), O = outline(z0 - overF, z1 + over, w + over, fb, ab); k.prism(mat, o, y - dy, Y - 0.05, null); k.prism(mat, O, Y - 0.14, Y, deckMat, { bottom: true });
      if (win) P.openings(o, y + h * 0.62, win);
      if (doors) { for (const s of [-1, 1]) P.door(s * w, y, lerp(z0 + fb, z1 - ab, 0.3 + r() * 0.35), s, 0); if (!ab) P.door(w * 0.45, y, z1, 0, 1); }
      if (rail) { const pts = O.map(([x, z]) => [x * 0.985, Y, z]); k.rail([...pts, pts[0]], { step: 1.9 }); }
      if (posts) for (const s of [-1, 1]) { const n = Math.max(2, Math.round((z1 - z0) / 3.2)); for (let i = 0; i <= n; i++) k.line('upper', [s * (w + over * 0.92), y - 0.3, lerp(z0 + fb, z1 - ab, i / n)], [s * (w + over * 0.92), Y - 0.1, lerp(z0 + fb, z1 - ab, i / n)], 0.055); }
    }); return Y;
  };
  // wheelhouse with an all-round window band and open bridge wings
  P.wheelhouse = ({ z0, z1, w, y, h = 2.5, fb = 0.8, wing = 0, mat = 'upper', roofRail = true }) => {
    const o = outline(z0, z1, w, fb), Y = y + h; k.prism(mat, o, y - 0.3, Y, null); k.prism(mat, outline(z0 - 0.35, z1 + 0.3, w + 0.35, fb), Y - 0.02, Y + 0.12, 'deck', { bottom: true });
    P.openings(o, y + 1.62, { type: 'window', pitch: 1.0, w: 0.72, h: 0.8, faces: 'fs', skip: 0, margin: 0.5 }); P.door(0, y, z1, 0, 1);
    if (wing > w) for (const s of [-1, 1]) {
      const a = z0 + fb * 0.7, b = a + 2.6, x0 = s * w, x1 = s * wing; k.box(mat, (x0 + x1) / 2, y - 0.16, (a + b) / 2, Math.abs(x1 - x0), 0.16, b - a);
      k.wall(mat, [[x0, a], [x1, a], [x1, b]], y, 1.15); k.rail([[x1, y, b], [x0, y, b]]); k.box('wood', x1 - s * 0.4, y + 1.15, (a + b) / 2, 0.9, 0.08, b - a);
      k.line('upper', [x1 - s * 0.2, y, b - 0.3], [x1 - s * 0.2, y - 2.6, b - 0.3], 0.07); k.line('upper', [x1 - s * 0.2, y, a + 0.3], [x1 - s * 0.2, y - 2.6, a + 0.3], 0.07);
      k.box(lit ? 'light' : 'glass', x1 + s * 0.02, y + 0.55, a + 0.5, 0.22, 0.32, 0.4);
    }
    if (roofRail) { const e = outline(z0 - 0.2, z1 + 0.15, w + 0.2, fb).map(([x, z]) => [x, Y + 0.12, z]); k.rail([...e, e[0]], { step: 1.6 }); k.cyl('brass', [0, Y + 0.12, z0 + 1.4], [0, Y + 1.25, z0 + 1.4], 0.18, 0.14); k.sphere('brass', 0, Y + 1.35, z0 + 1.4, 0.2); k.cyl('metal', [w * 0.6, Y + 0.1, z0 + 1.6], [w * 0.6, Y + 1.3, z0 + 1.6], 0.05); k.cyl('metal', [w * 0.6, Y + 1.5, z0 + 1.25], [w * 0.6, Y + 1.5, z0 + 1.75], 0.24, 0.24, 8, 2); }
    return Y + 0.12;
  };
  // ---- funnel: rx / rz radii, rake in m aft over the height, bands [[from, to, mat], ...]
  P.funnel = ({ z, y, h, rx, rz = rx, rake = 0, bands = [], mat = 'funnel', cap = true, stays = true, cowl = 0 }) => {
    const n = 22, sec = (t, g = 1) => ring(rx * g, n, 0, z + rake * t, rz * g).concat([[rx * g, z + rake * t]]), at = (t, g) => sec(t, g).map(p => [p[0], y + h * t, p[1]]), wrap = (m, a, b, g, f) => k.grid(m, [at(a, g), at(b, f ?? g)], { closed: true, flip: true });
    wrap(mat, -0.05, 1, 1); for (const [a, b, m] of bands) wrap(m, a, b, 1.012);
    if (cap) { wrap('dark', 0.93, 1.0, 1.02); } const rim = at(1, 1.05), inn = at(1, 0.9), low = at(0.86, 0.9);
    k.grid('dark', [at(0.985, 1.05), rim, inn, low], { closed: true, flip: true }); k.poly('dark', low.slice(0, n).reverse());
    k.at(0, 0, 0, 0, () => { k.path('metal', [[0, y, z - rz - 0.25], [0, y + h * 1.06, z + rake - rz - 0.25]], 0.13, 6); k.cyl('brass', [0, y + h * 0.72, z + rake * 0.72 - rz - 0.5], [0, y + h * 0.8, z + rake * 0.78 - rz - 0.5], 0.13, 0.13); });
    for (const s of [-1, 1]) k.line('metal', [s * 0.22, y, z + rz + 0.12], [s * 0.22, y + h, z + rz + rake + 0.12], 0.03); for (let i = 1; i < h / 0.6; i++) { const t = i * 0.6 / h; k.line('metal', [-0.22, y + h * t, z + rz + rake * t + 0.12], [0.22, y + h * t, z + rz + rake * t + 0.12], 0.025); }
    if (stays) for (const [a, b] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) k.line('metal', [a * rx * 0.75, y + h * 0.84, z + rake * 0.84 + b * rz * 0.6], [a * (rx + 2.6), y, z + b * (rz + 2.8)], 0.035);
    if (cowl) for (const s of [-1, 1]) P.cowl(s * (rx + 0.9), y, z - rz * 0.6, cowl, 0.5);
    return [0, y + h, z + rake];
  };
  P.cowl = (x, y, z, h = 2.2, rad = 0.35, ry = 0) => k.at(x, y, z, ry, () => {
    k.cyl('upper', [0, -0.2, 0], [0, h, 0], rad, rad, 10, 0); const rows = [], N = 5;
    for (let i = 0; i <= N; i++) { const a = i / N * PI / 2, g = rad * (1 + 0.95 * Math.pow(i / N, 1.6)), cz = -(1 - Math.cos(a)) * rad * 1.5, cy = h + Math.sin(a) * rad * 1.5; rows.push(Array.from({ length: 11 }, (_, j) => { const t = j / 10 * PI * 2, c = Math.cos(t) * g, d = Math.sin(t) * g; return [c, cy + d * Math.sin(a), cz + d * Math.cos(a)]; })); }
    k.grid('upper', rows, { closed: true, flip: true }); const l = rows[N]; k.poly('dark', l.slice(0, 10).map(p => [p[0] * 0.97, h + rad * 1.5 + (p[1] - h - rad * 1.5) * 0.97, p[2] + 0.06]), [0, 0, -1]);
  });
  P.mushroom = (x, y, z, h = 1, rad = 0.3) => { k.cyl('upper', [x, y - 0.1, z], [x, y + h, z], rad * 0.6, rad * 0.6, 8, 0); k.cyl('upper', [x, y + h, z], [x, y + h + 0.25, z], rad, rad * 0.5, 8, 2); };
  // ---- cargo gear
  P.hatch = (z0, z1, w, y, h = 0.95) => {
    const o = outline(z0, z1, w); k.prism('upper', o, y - 0.3, y + h, null); k.prism('metal', outline(z0 - 0.12, z1 + 0.12, w + 0.12), y + h - 0.22, y + h - 0.06, 'metal', { bottom: true });
    const c = [[-w, 0], [-w * 0.5, 0.17], [0, 0.24], [w * 0.5, 0.17], [w, 0]], n = Math.max(2, Math.round((z1 - z0) / 1.5)); k.grid('canvas', Array.from({ length: n * 2 + 1 }, (_, i) => c.map(([x, d]) => [x, y + h + d + (i % 2 ? 0 : 0.05), lerp(z0, z1, i / n / 2)])), { flip: true });
    for (const z of [z0, z1]) k.poly('canvas', (z === z0 ? c.slice().reverse() : c).map(([x, d]) => [x, y + h + d, z]).concat([z === z0 ? [-w, y + h - 0.1, z] : [w, y + h - 0.1, z], z === z0 ? [w, y + h - 0.1, z] : [-w, y + h - 0.1, z]]), [0, 0, z === z0 ? -1 : 1]);
    for (let i = 1; i < n; i += 2) { const z = lerp(z0, z1, i / n); k.box('metal', 0, y + h + 0.24, z, w * 1.1, 0.05, 0.14); k.line('metal', [-w - 0.1, y + h - 0.1, z], [0, y + h + 0.28, z], 0.03); k.line('metal', [w + 0.1, y + h - 0.1, z], [0, y + h + 0.28, z], 0.03); }
    for (const s of [-1, 1]) for (let i = 0; i <= n; i++) k.box('metal', s * (w + 0.1), y, lerp(z0 + 0.2, z1 - 0.2, i / n), 0.16, h - 0.1, 0.1);
  };
  P.winch = (x, y, z, ry = 0) => k.at(x, y, z, ry, () => {
    k.box('dark', 0, -0.15, 0, 2.1, 0.3, 1.5); for (const s of [-1, 1]) { k.box('metal', s * 0.7, 0.1, 0, 0.12, 0.95, 1.1, 1, 0.6); k.cyl('metal', [s * 0.78, 0.75, 0.05], [s * 1.25, 0.75, 0.05], 0.2, 0.3, 8, 2); k.cyl('metal', [s * 0.5, 0.45, -0.75], [s * 0.5, 0.45, -0.1], 0.2, 0.2, 7, 2); }
    k.cyl('dark', [-0.66, 0.75, 0.05], [0.66, 0.75, 0.05], 0.3, 0.3, 10, 2); k.cyl('metal', [0.5, 0.75, 0.05], [0.62, 0.75, 0.05], 0.52, 0.52, 12, 2);
  });
  P.windlass = (y, z) => { k.box('dark', 0, y - 0.2, z, 4.4, 0.4, 1.8); k.cyl('metal', [-2.3, y + 0.85, z], [2.3, y + 0.85, z], 0.16, 0.16, 8, 2); for (const s of [-1, 1]) { k.cyl('metal', [s * 0.7, y + 0.85, z], [s * 1.2, y + 0.85, z], 0.55, 0.55, 12, 2); k.cyl('metal', [s * 1.8, y + 0.85, z], [s * 2.4, y + 0.85, z], 0.28, 0.4, 10, 2); k.box('metal', s * 1.5, y, z, 0.2, 1.2, 1.2, 1, 0.5); } k.box('metal', 0, y, z + 0.6, 0.9, 1.0, 0.8); };
  P.bitts = (x, y, z) => { k.box('dark', x, y - 0.12, z, 0.45, 0.18, 1.3); for (const s of [-0.4, 0.4]) { k.cyl('metal', [x, y, z + s], [x, y + 0.6, z + s], 0.16, 0.16, 8, 0); k.cyl('metal', [x, y + 0.55, z + s], [x, y + 0.68, z + s], 0.21, 0.21, 8, 2); } };
  // boom from its heel on a mast / post; elev above horizontal, az 0 = bow, PI = stern
  P.derrick = ({ from, len, az, elev, topping, rad = 0.17, crutchY = null }) => {
    const c = Math.cos(elev), t = [from[0] + Math.sin(az) * c * len, from[1] + Math.sin(elev) * len, from[2] - Math.cos(az) * c * len], m = from.map((v, i) => lerp(v, t[i], 0.5));
    k.cyl('metal', from, m, rad * 0.7, rad, 7, 2); k.cyl('metal', m, t, rad, rad * 0.6, 7, 1); k.sphere('dark', t[0], t[1] - 0.2, t[2], 0.22, 6);
    if (topping) { k.line('metal', topping, t, 0.03); k.line('dark', [t[0], t[1] - 0.2, t[2]], [from[0], from[1] - 0.4, from[2]], 0.028); }
    if (crutchY !== null && t[1] - crutchY > 0.4 && t[1] - crutchY < 7) k.line('metal', [t[0], crutchY - 0.2, t[2]], [t[0], t[1], t[2]], 0.1); return t;
  };
  P.mast = ({ z, y, h, rad = 0.36, x = 0, rake = 0, top = 0, table = 0, nest = 0, shroud = 0, mat = 'mast', lights = false, yard = 0 }) => {
    const hd = [x, y + h, z + rake * h]; k.cyl(mat, [x, y - 0.6, z - rake * 0.6], hd, rad, rad * 0.62, 10, 1); let tip = hd;
    if (top) { tip = [x, y + h + top, z + rake * (h + top)]; k.cyl(mat, [x, y + h - 1.2, z + rake * (h - 1.2) - rad * 0.8], tip, rad * 0.42, rad * 0.2, 7, 1); k.cyl('metal', [x, y + h - 0.5, z + rake * h], [x, y + h - 0.2, z + rake * h], rad * 1.4, rad * 1.4, 8, 2); }
    if (table) k.box('metal', x, y + table, z + rake * table, rad * 9, 0.14, rad * 4.4);
    if (nest) { const c = [z + rake * nest - rad - 0.4]; k.prism('upper', ring(0.62, 10, x, c[0]), y + nest, y + nest + 1.15, null, { bottom: true }); k.prism('upper', ring(0.56, 10, x, c[0]), y + nest + 0.05, y + nest + 1.15, null, { inward: true }); }
    if (yard) { const Y = y + h * 0.88, Z = z + rake * h * 0.88; k.cyl(mat, [x - yard, Y, Z], [x + yard, Y, Z], 0.09, 0.09, 6, 2); for (const s of [-1, 1]) { k.line('metal', [x + s * yard, Y, Z], [x, Y + 1.8, Z], 0.025); k.line('metal', [x + s * yard * 0.9, Y, Z], [x + s * yard * 0.7, y + 1, Z + 1.2], 0.02); } }
    if (shroud) for (const s of [-1, 1]) { const a = [x, y + h * 0.9, z + rake * h * 0.9], f = [-0.4, 1.1, 2.6].map(d => [x + s * shroud, y, z + d]); for (const p of f) k.line('metal', a, p, 0.035); for (let i = 1; i < h * 0.7 / 0.8; i++) { const t = i * 0.8 / (h * 0.9), g = p => p.map((v, j) => lerp(v, a[j], t)); k.line('metal', g(f[0]), g(f[2]), 0.018); } }
    for (let i = 1; i < h / 0.9; i++) k.line('metal', [x - 0.2, y + i * 0.9, z + rad + 0.08 + rake * i * 0.9], [x + 0.2, y + i * 0.9, z + rad + 0.08 + rake * i * 0.9], 0.025);
    if (lights) { const Y = y + h * 0.8, Z = z + rake * h * 0.8 - rad - 0.25; k.box('metal', x, Y - 0.25, Z, 0.4, 0.1, 0.5); k.cyl(lit ? 'light' : 'glass', [x, Y - 0.15, Z], [x, Y + 0.22, Z], 0.17, 0.17, 8, 1); k.cyl('metal', [x, Y + 0.22, Z], [x, Y + 0.35, Z], 0.2, 0.08, 8, 1); }
    return tip;
  };
  // goalpost: pair of kingposts joined by a beam. returns the two heads
  P.goalpost = ({ z, y, h, gap, rad = 0.33, beam = true, vent = true }) => { const o = []; for (const s of [-1, 1]) { k.cyl('mast', [s * gap, y - 0.6, z], [s * gap, y + h, z], rad, rad * 0.78, 10, 1); if (vent) k.cyl('mast', [s * gap, y + h, z], [s * gap, y + h + 0.35, z], rad * 1.25, rad * 0.6, 10, 2); o.push([s * gap, y + h - 0.3, z]); for (let i = 1; i < h / 0.9; i++) k.line('metal', [s * gap - 0.2, y + i * 0.9, z + rad + 0.06], [s * gap + 0.2, y + i * 0.9, z + rad + 0.06], 0.025); } if (beam) { k.box('mast', 0, y + h - 1.3, z, gap * 2, 0.55, 0.45); for (const s of [-1, 1]) k.cyl('mast', [s * gap, y + h - 2.8, z], [s * (gap - 1.7), y + h - 1.1, z], 0.13, 0.13, 6); } return o; };
  // ---- boats and life saving
  P.boatHull = (L, B, D, cover) => { // origin: keel amidships, bow -z
    const N = 10, M = 5, w = t => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 2.6)), 0.75), sh = t => D * (1 + 0.28 * Math.pow(Math.abs(t * 2 - 1), 2.2)), kl = t => D * 0.35 * Math.pow(Math.abs(t * 2 - 1), 4);
    for (const s of [1, -1]) k.grid('boat', Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N, v = j / M; return [s * B / 2 * w(t) * Math.pow(Math.sin(v * PI / 2), 0.75), lerp(kl(t), sh(t), v * v * 0.55 + v * 0.45), (t - 0.5) * L]; })), { flip: s > 0 });
    const X = [-1, -0.5, 0, 0.5, 1]; k.grid(cover ? 'canvas' : 'wood', Array.from({ length: N + 1 }, (_, i) => X.map(x => [x * B / 2 * w(i / N) * 1.01, sh(i / N) * (cover ? 1 : 0.72) + (cover ? 0.32 * (1 - x * x) : 0), (i / N - 0.5) * L])), { flip: true });
    for (const s of [1, -1]) k.path('wood', Array.from({ length: N + 1 }, (_, i) => [s * B / 2 * w(i / N), sh(i / N), (i / N - 0.5) * L]), 0.05, 4);
    if (!cover) for (const z of [-0.25, 0, 0.25]) k.box('wood', 0, D * 0.8, z * L, B * 0.9, 0.06, 0.25);
  };
  // lifeboat with radial davits; side +1 starboard; x = boat centreline; out = swung outboard
  P.boat = (x, y, z, side, { L = 7.6, B = 2.3, D = 1.0, cover = true, up = 0.45, out = 0 } = {}) => {
    const X = x + side * out; k.at(X, y + up, z, 0, () => P.boatHull(L, B, D, cover)); if (!out) for (const d of [-0.28, 0.28]) k.box('wood', X, y - 0.05, z + d * L, B * 0.6, up + 0.2, 0.2);
    for (const d of [-0.36, 0.36]) { const Z = z + d * L, bx = X + (out ? -side * 1.7 : side * (B / 2 + 0.25)), H = up + D + 1.9; k.path('metal', [[bx, y - 0.2, Z], [bx, y + H * 0.7, Z], [lerp(bx, X, 0.25), y + H * 0.92, Z], [lerp(bx, X, 0.62), y + H, Z], [X, y + H * 0.98, Z]], 0.11, 6, 0.07); for (const e of [-0.07, 0.07]) k.line('canvas', [X + e, y + H * 0.98, Z], [X + e, y + up + D * 1.05, Z], 0.03); k.box('wood', X, y + up + D * 1.1 + 0.25, Z, 0.16, 0.3, 0.16); }
  };
  P.raft = (x, y, z, side, tilt = 0.75) => k.at(x, y, z, 0, () => { for (let i = -2; i <= 2; i++) k.box('wood', i * 0.36, 0, 0, 0.26, 0.14, 2.6); for (const d of [-0.95, 0, 0.95]) k.box('wood', 0, 0.14, d, 1.75, 0.12, 0.16); for (const d of [-0.6, 0.6]) k.cyl('cargo', [0, -0.28, d - 0.42], [0, -0.28, d + 0.42], 0.28, 0.28, 8, 2); }, 1, 0, side * tilt);
  P.carley = (x, y, z, ry = 0) => k.at(x, y, z, ry, () => { const rows = Array.from({ length: 13 }, (_, i) => { const a = -i / 12 * PI * 2; return Array.from({ length: 7 }, (_, j) => { const b = j / 6 * PI * 2; return [(0.62 + 0.2 * Math.cos(b)) * Math.cos(a), 0.2 + 0.2 * Math.sin(b), (1.15 + 0.2 * Math.cos(b)) * Math.sin(a)]; }); }); k.grid('canvas', rows); k.box('wood', 0, 0.1, 0, 0.9, 0.06, 1.9); });
  // ---- armament
  P.tub = (x, y, z, rad = 1.5, gun = true, ry = 0) => { k.prism('upper', ring(rad, 14, x, z), y - 0.15, y + 1.15, null, { bottom: true }); k.prism('upper', ring(rad - 0.1, 14, x, z), y, y + 1.15, null, { inward: true }); k.prism('upper', ring(rad, 14, x, z), y - 0.1, y + 0.02, 'deck'); if (gun) k.at(x, y, z, ry, () => { k.cyl('metal', [0, 0, 0], [0, 1.15, 0], 0.26, 0.12, 8); k.cyl('dark', [0, 1.3, 0.7], [0, 1.75, -0.9], 0.09, 0.09, 6, 2); k.cyl('dark', [0, 1.75, -0.9], [0, 2.05, -1.95], 0.045, 0.035, 6, 1); k.cyl('dark', [0, 1.62, -0.1], [0, 1.8, -0.06], 0.2, 0.2, 8, 2); k.box('metal', 0, 1.15, -0.28, 1.0, 0.8, 0.05); }); };
  // ---- deck cargo, each centred at x,z on y
  P.crate = (x, y, z, sx, sy, sz, ry = 0) => k.at(x, y, z, ry, () => { k.box('cargo', 0, 0, 0, sx, sy, sz); for (const s of [-1, 1]) { for (const t of [-0.46, 0, 0.46]) { k.box('wood', s * (sx / 2 + 0.03), 0, t * sz, 0.07, sy, 0.16); k.box('wood', t * sx, 0, s * (sz / 2 + 0.03), 0.16, sy, 0.07); } } for (const t of [-0.42, 0.42]) k.box('wood', 0, sy, t * sz, sx, 0.06, 0.18); });
  const tarp = (w, h, l, e = 4, bump = null) => { const N = 14, M = 12, f = (u, v) => { const a = Math.max(0, 1 - Math.pow(Math.abs(u), e)) * Math.max(0, 1 - Math.pow(Math.abs(v), e)); let y = h * Math.pow(a, 0.28); if (bump) y += bump(u, v) * (a > 0.05 ? 1 : 0); return Math.max(0, y); }; k.grid('canvas', Array.from({ length: N + 1 }, (_, i) => { const v = i / N * 2 - 1; return Array.from({ length: M + 1 }, (_, j) => { const u = j / M * 2 - 1; return [u * w / 2, f(u, v), v * l / 2]; }); }), { flip: true }); for (const v of [-0.6, 0, 0.6]) for (const s of [-1, 1]) k.line('metal', [s * w * 0.42, h * 0.8, v * l / 2], [s * (w / 2 + 0.35), 0.02, v * l / 2 + 0.2], 0.025); };
  P.truck = (x, y, z, ry = 0) => k.at(x, y, z, ry, () => {
    k.box('dark', 0, 0.55, 0.1, 1.0, 0.22, 5.8); for (const s of [-1, 1]) for (const d of [-2.05, 1.05, 2.15]) k.cyl('dark', [s * 0.72, 0.46, d], [s * 1.04, 0.46, d], 0.46, 0.46, 10, 2);
    k.box('truck', 0, 0.75, -2.35, 1.45, 0.85, 1.3, 0.85, 0.96); k.box('truck', 0, 0.75, -1.05, 1.95, 1.55, 1.35, 0.9, 0.85); k.pane('glass', [0, 1.95, -1.72], norm([0, 0.14, -1]), 1.4, 0.5); for (const s of [-1, 1]) { k.box('truck', s * 0.88, 0.95, -2.15, 0.42, 0.1, 1.25); k.pane('glass', [s * 0.98, 1.85, -1.05], [s, 0.1, 0], 0.7, 0.45); }
    k.box('truck', 0, 0.8, 1.35, 2.1, 0.6, 3.3); const a = Array.from({ length: 9 }, (_, i) => { const t = PI * i / 8; return [-Math.cos(t) * 1.04, 1.4 + Math.pow(Math.sin(t), 0.55) * 1.35]; }); k.grid('canvas', [-0.3, 0.8, 1.9, 3.0].map(d => a.map(p => [p[0], p[1], d])), { flip: true }); k.poly('canvas', a.map(p => [p[0], p[1], 3]).reverse(), [0, 0, 1]); k.poly('canvas', a.map(p => [p[0], p[1], -0.3]), [0, 0, -1]);
  });
  P.tank = (x, y, z, ry = 0, cover = false) => k.at(x, y, z, ry, () => {
    if (cover) { tarp(2.9, 1.75, 6.0, 6, (u, v) => (Math.hypot(u * 1.1, v * 2.2 + 0.1) < 0.72 ? 0.75 : 0)); k.cyl('dark', [0, 2.05, -1.4], [0, 2.15, -3.4], 0.1, 0.08, 7); return; }
    for (const s of [-1, 1]) { k.box('dark', s * 1.12, 0, 0, 0.48, 0.95, 5.4, 1, 1); for (let i = 0; i < 6; i++) k.cyl('metal', [s * 1.34, 0.36, -2 + i * 0.8], [s * 1.42, 0.36, -2 + i * 0.8], 0.3, 0.3, 8, 1); }
    k.box('truck', 0, 0.45, 0, 2.5, 1.15, 5.3, 0.92, 0.72); k.prism('truck', ring(1.05, 12, 0, -0.1, 1.2), 1.58, 2.35, 'truck', { o1: ring(0.85, 12, 0, 0, 1) }); k.cyl('truck', [0.25, 2.3, 0.2], [0.25, 2.55, 0.2], 0.35, 0.33, 8); k.cyl('dark', [0, 1.98, -1], [0, 2.02, -3.3], 0.1, 0.075, 7);
  });
  P.plane = (x, y, z, ry = 0) => k.at(x, y, z, ry, () => { // fighter shipped without wings, nose and cockpit under canvas
    const pr = [[-4.1, 0.25], [-3.9, 0.62], [-2.9, 0.78], [-1.2, 0.82], [0.6, 0.76], [2.4, 0.48], [4.0, 0.2]], sec = (d, g, m = 1) => Array.from({ length: 11 }, (_, j) => { const t = j / 10 * PI * 2; return [Math.cos(t) * g * 0.85 * m, 1.75 + Math.sin(t) * g * m + (d > 1 ? (d - 1) * 0.08 : 0), d]; });
    k.grid('truck', pr.map(([d, g]) => sec(d, g)), { closed: true }); k.poly('truck', sec(4, 0.2).slice(0, 10), [0, 0, 1]); k.grid('canvas', [[-4.25, 0.05], [-4.2, 0.5], [-3.9, 0.72], [-2.9, 0.86], [-1.2, 1.0], [0.3, 1.05], [0.9, 0.8]].map(([d, g]) => sec(d, g)), { closed: true });
    k.prism('truck', [[-0.06, 3.0], [0.06, 3.0], [0.04, 4.35], [-0.04, 4.35]], 2.0, 3.55, 'truck', { o1: [[-0.03, 3.7], [0.03, 3.7], [0.02, 4.35], [-0.02, 4.35]] }); k.box('truck', 0, 2.05, 3.7, 3.2, 0.09, 0.9, 0.9, 0.8); for (const s of [-1, 1]) { k.box('truck', s * 0.95, 1.05, -1.2, 0.7, 0.24, 2.0); k.line('metal', [s * 1.1, 1.1, -1.4], [s * 1.2, 0.35, -1.6], 0.08); k.cyl('dark', [s * 1.12, 0.36, -1.6], [s * 1.3, 0.36, -1.6], 0.36, 0.36, 10, 2); } k.box('wood', 0, 0, 2.6, 1.4, 1.55, 0.3, 0.5, 1); k.box('wood', 0, 0, -1.4, 2.0, 0.95, 0.5, 0.7, 1);
  });
  P.timber = (x, y, z, w, h, l) => { const n = Math.max(2, Math.round(h / 0.45)); for (let i = 0; i < n; i++) { const m = Math.max(2, Math.round(w / 1.3)); for (let j = 0; j < m; j++) k.box(j % 3 === (i % 2) ? 'wood' : 'cargo', x + lerp(-w / 2, w / 2, (j + 0.5) / m), y + i * h / n, z + (r() - 0.5) * 0.4, w / m - 0.07, h / n - 0.05, l - r() * 0.5); } for (const s of [-1, 1]) for (let d = -l / 2 + 0.8; d < l / 2; d += 2.4) k.line('metal', [x + s * (w / 2 + 0.1), y - 0.2, z + d], [x + s * (w / 2 + 0.1), y + h + 0.5, z + d], 0.09); for (let d = -l / 2 + 2; d < l / 2; d += 2.4) k.box('metal', x, y + h, z + d, w, 0.05, 0.08); };
  P.drums = (x, y, z, nx, nz) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { k.cyl(r() < 0.3 ? 'metal' : 'truck', [x + (i - nx / 2 + 0.5) * 0.64, y, z + (j - nz / 2 + 0.5) * 0.64], [x + (i - nx / 2 + 0.5) * 0.64, y + 0.88, z + (j - nz / 2 + 0.5) * 0.64], 0.29, 0.29, 8); } };
  P.barge = (x, y, z, ry = 0) => k.at(x, y, z, ry, () => { k.box('wood', 0, -0.1, -3, 2, 0.5, 0.4); k.box('wood', 0, -0.1, 3, 2, 0.5, 0.4); k.at(0, 0.3, 0, 0, () => P.boatHull(12, 3.3, 1.5, true)); });
  // fill a deck rectangle with cargo of one kind
  P.cargo = (kind, z0, z1, w, y) => {
    const L = z1 - z0, c = (z0 + z1) / 2, rows = (len, fn) => { const n = Math.max(1, Math.floor(L / (len + 0.5))); for (let i = 0; i < n; i++) fn(c + (i - (n - 1) / 2) * (len + 0.5), i); }, cols = (wd, fn) => { const n = Math.max(1, Math.floor(w * 2 / (wd + 0.4))); for (let i = 0; i < n; i++) fn((i - (n - 1) / 2) * (wd + 0.4), i); };
    if (kind === 'trucks') rows(6.2, z => cols(2.4, x => r() < 0.93 && P.truck(x, y, z, r() < 0.5 ? 0 : PI)));
    else if (kind === 'tanks') rows(6.6, z => cols(3.1, x => P.tank(x, y, z, r() < 0.5 ? 0 : PI, r() < 0.65)));
    else if (kind === 'planes') rows(8.8, z => cols(3.3, (x, i) => P.plane(x, y, z, i % 2 ? PI : 0)));
    else if (kind === 'timber') P.timber(0, y, c, w * 2, 1.9 + r() * 1.3, L);
    else if (kind === 'drums') rows(3.2, z => P.drums(0, y, z, Math.floor(w * 2 / 0.64), 5));
    else if (kind === 'barge') P.barge(0, y, c);
    else if (kind === 'crates') rows(3.6, z => cols(2.9, x => { if (r() < 0.12) return; const h = 1.5 + r() * 1.5; P.crate(x, y, z, 2.5 + r() * 0.4, h, 2.9 + r() * 0.7, (r() - 0.5) * 0.06); if (r() < 0.35) P.crate(x + 0.1, y + h + 0.06, z, 1.7, 1.1, 2, 0.1); }));
  };
  // ---- hull fittings
  P.rudderProp = (H, { propR = 2.5, screws = 1 } = {}) => {
    const { T } = H, f = T / 7.5, zp = H.za(-T * 0.5), xs = screws === 1 ? [0] : [-H.B * 0.2, H.B * 0.2], zs = zp + 0.6 * f; let top = -T * 0.7; while (top < 3 && H.za(top) < zp + 4 * f) top += 0.05; top += 0.25;
    k.box('hull', 0, -T + 0.25, zp + 2.9 * f, 0.4 * f, T + top - 0.25, 2.2 * f, 0.7, 0.9); k.box('hull', 0, -T, zp + 0.9 * f, 0.5 * f, 0.35, 4.4 * f); k.box('hull', 0, -T, zp + 1.7 * f, 0.45 * f, T + top, 0.5 * f);
    for (const x of xs) { const y = -T * 0.56, z = screws === 1 ? zs : zp - 2.5; k.cyl('hull', [x, y, z - (screws === 1 ? 2.5 : 9)], [x, y, z], 0.55, 0.4, 8, 1); k.cyl('brass', [x, y, z - 0.1], [x, y, z + 0.75], 0.45, 0.12, 8, 1); for (let i = 0; i < 4; i++) k.at(x, y, z + 0.3, 0, () => k.grid('brass', [0.12, 0.35, 0.65, 0.9, 1].map((t, j) => { const c = [0.35, 0.75, 0.95, 0.7, 0.2][j] * propR * 0.42, a = lerp(1.1, 0.45, t); return [-1, 0, 1].map(s => [s * c * Math.cos(a), t * propR, s * c * Math.sin(a) * 0.6]); })), 1, 0, i * PI / 2); }
  };
  P.anchor = (H, z, y) => { const q = Math.min(0.8, H.L / 90); for (const s of [-1, 1]) { const x = H.hb(z, y), n = H.normal(z, y); k.cyl('metal', [s * (x - 0.2), y, z], [s * (x + 0.14), y, z], 0.55, 0.5, 10, 1); k.at(s * (x + 0.16), y, z, 0, () => { k.box('dark', 0, -2.0, 0, 0.26, 2.2, 0.3); k.box('dark', 0, -2.35, 0, 0.36, 0.42, 1.9); for (const d of [-0.8, 0.8]) k.box('dark', 0, -2.1, d, 0.3, 1.15, 0.36, 0.7, 0.3); }, q, 0, -s * Math.atan2(-n[1], n[0]) * 0.9); } };
  P.hullPorts = (H, z0, z1, y, pitch, rad = 0.22, skip = 0.1) => { for (const s of [-1, 1]) for (let z = z0; z <= z1; z += pitch) { if (r() < skip) continue; const Y = typeof y === 'function' ? y(z) : y, n = H.normal(z, Y); P.port([s * H.hb(z, Y), Y, z], [n[0] * s, n[1], n[2]], rad); } };
  P.discharge = (H, z, y) => { const n = H.normal(z, y); for (const s of [-1, 1]) k.disc('dark', [s * (H.hb(z, y) + 0.05), y, z], [n[0] * s, n[1], n[2]], 0.2); };
  P.ladder = (H, z, side, y0) => { const y = H.y(z) + y0, a = [side * (H.w(z, y0) + 0.5), y, z], b = [side * (H.w(z, y0) + 0.5), y + 0.15, z + 9]; k.box('wood', a[0], y - 0.1, z + 4.5, 0.75, 0.16, 9); k.rail([[a[0] + side * 0.35, y, z], [b[0] + side * 0.35, y, b[2]]], { bars: 2, h: 0.8 }); for (const d of [0.5, 8.5]) k.line('metal', [a[0], y + 0.1, z + d], [side * (H.w(z + d, y0) - 0.1), y + 1.6, z + d], 0.05); };
  P.companion = (x, y0, z0, y1, z1) => { for (const s of [-0.4, 0.4]) { k.line('metal', [x + s, y0, z0], [x + s, y1, z1], 0.06); k.line('metal', [x + s, y0 + 0.95, z0], [x + s, y1 + 0.95, z1], 0.03); } const n = Math.round((y1 - y0) / 0.3); for (let i = 1; i < n; i++) k.box('metal', x, lerp(y0, y1, i / n), lerp(z0, z1, i / n), 0.8, 0.04, 0.24); };
  return P;
}
