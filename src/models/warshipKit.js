// Geometry kit for the warship models: triangle accumulator per material, hull lofting and the small fittings every ship shares.
// Ship space: bow -Z, starboard +X, y = 0 waterline. Everything is emitted in ship space (also turrets, see finishShip).
import * as THREE from 'three';
const { ShapeUtils, Vector2, Vector3, Matrix4 } = THREE;
export const V = (x, y, z) => new Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed = 1) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// monotone cubic through [[x, y], ...]
export function curve(p) {
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return x => {
    if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

const _a = V(), _b = V(), _c = V(), _n = V();
export class Kit {
  constructor() { this.parts = {}; this.M = new Matrix4(); this.stack = []; this.bone = -1; this.bones = []; this.col = [1, 1, 1]; this.skinMap = { glass: 'dark', wood: 'metal' }; }
  buf(mat) { const key = this.bone >= 0 ? (this.skinMap[mat] || mat) + '@' : mat; return (this.parts[key] ??= { p: [], n: [], s: [], c: [] }); }
  // --- transforms
  with(m, fn) { this.stack.push(this.M); this.M = this.M.clone().multiply(m); fn(); this.M = this.stack.pop(); }
  at(x, y, z, ry, fn) { this.with(new Matrix4().makeRotationY(ry).setPosition(x, y, z), fn); }
  rot(axis, ang, p, fn) { this.with(new Matrix4().makeTranslation(p[0], p[1], p[2]).multiply(new Matrix4().makeRotationAxis(axis, ang)), fn); }
  mirror(fn) { fn(1); this.with(new Matrix4().makeScale(-1, 1, 1), () => fn(-1)); }
  world(x, y, z) { return V(x, y, z).applyMatrix4(this.M); }
  // --- raw output. Triangles are CCW seen from outside; normals optional
  tri(mat, a, b, c, na, nb, nc) {
    const o = this.buf(mat), flip = this.M.determinant() < 0;
    const P = [a, b, c].map(v => V(v[0], v[1], v[2]).applyMatrix4(this.M));
    _n.subVectors(P[1], P[0]).cross(_a.subVectors(P[2], P[0])); if (_n.lengthSq() < 1e-12) return;
    _n.normalize(); if (flip) _n.negate();
    const N = na ? [na, nb, nc].map(v => V(v[0], v[1], v[2]).transformDirection(this.M)) : [_n, _n, _n];
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) { o.p.push(P[i].x, P[i].y, P[i].z); o.n.push(N[i].x, N[i].y, N[i].z); o.s.push(this.bone); o.c.push(...this.col); }
  }
  quad(mat, a, b, c, d) { this.tri(mat, a, b, c); this.tri(mat, a, c, d); }
  // rows[i][j] = [x,y,z]; closed: wrap j. Smooth normals from the grid. auto: flip so that the solid has positive volume
  grid(mat, rows, { closed = false, auto = true, flip = false, flat = false, capStart = false, capEnd = false, capMat = null } = {}) {
    const R = rows.length, C = rows[0].length, cj = closed ? C : C - 1;
    let sign = flip ? -1 : 1;
    const tris = [];
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < cj; j++) { const j1 = (j + 1) % C; tris.push([i, j, i + 1, j, i + 1, j1], [i, j, i + 1, j1, i, j1]); }
    const caps = [], g = (i, j) => rows[i][j];
    const cap = (i, rev) => { const c = [0, 0, 0]; for (const p of rows[i]) for (let k = 0; k < 3; k++) c[k] += p[k] / C; for (let j = 0; j < C; j++) { const a = g(i, j), b = g(i, (j + 1) % C); caps.push(rev ? [c, b, a] : [c, a, b]); } };
    if (capStart) cap(0, false); if (capEnd) cap(R - 1, true);
    if (auto) {
      let vol = 0; const o = rows[0][0]; const f = (a, b, c) => { _a.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); _b.set(b[0] - o[0], b[1] - o[1], b[2] - o[2]); _c.set(c[0] - o[0], c[1] - o[1], c[2] - o[2]); vol += _a.dot(_b.cross(_c)); };
      for (const t of tris) f(g(t[0], t[1]), g(t[2], t[3]), g(t[4], t[5])); for (const t of caps) f(...t);
      if (vol < 0) sign = -1;
    }
    let N;
    if (!flat) {
      N = rows.map(r => r.map(() => [0, 0, 0]));
      for (const t of tris) {
        const a = g(t[0], t[1]), b = g(t[2], t[3]), c = g(t[4], t[5]);
        _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _a.cross(_b).multiplyScalar(sign);
        for (let k = 0; k < 6; k += 2) { const n = N[t[k]][t[k + 1]]; n[0] += _a.x; n[1] += _a.y; n[2] += _a.z; }
      }
    }
    const put = (m, a, b, c, na, nb, nc) => sign > 0 ? this.tri(m, a, b, c, na, nb, nc) : this.tri(m, a, c, b, na, nc, nb);
    for (const t of tris) put(mat, g(t[0], t[1]), g(t[2], t[3]), g(t[4], t[5]), N?.[t[0]][t[1]], N?.[t[2]][t[3]], N?.[t[4]][t[5]]);
    for (const t of caps) put(capMat || mat, ...t);
  }
  // --- solids
  box(mat, x, y, z, w, h, d, { tw = 1, td = 1, sz = 0, sx = 0, top = null } = {}) { // y = bottom; tw/td taper of the top; sz/sx shift of the top
    const a = w / 2, b = d / 2, A = a * tw, B = b * td, y1 = y + h, X = x + sx, Z = z + sz;
    const p = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [X - A, y1, Z - B], [X + A, y1, Z - B], [X + A, y1, Z + B], [X - A, y1, Z + B]];
    this.quad(mat, p[0], p[4], p[5], p[1]); this.quad(mat, p[1], p[5], p[6], p[2]); this.quad(mat, p[2], p[6], p[7], p[3]); this.quad(mat, p[3], p[7], p[4], p[0]);
    this.quad(top || mat, p[4], p[7], p[6], p[5]); this.quad(mat, p[0], p[1], p[2], p[3]);
  }
  // plan outline [[x,z],...] extruded; scale/shift of the top; smooth walls for round plans
  prism(mat, pts, y0, y1, { scale = 1, shift = [0, 0], top = null, round = false, bottom = true } = {}) {
    let v = pts.map(p => new Vector2(p[0], p[1])); if (ShapeUtils.isClockWise(v)) v = v.reverse(); // now CCW in (x,z) = clockwise seen from above
    const n = v.length; let cx = 0, cz = 0; for (const p of v) { cx += p.x / n; cz += p.y / n; }
    const lo = v.map(p => [p.x, y0, p.y]), hi = v.map(p => [cx + (p.x - cx) * scale + shift[0], y1, cz + (p.y - cz) * scale + shift[1]]);
    const en = lo.map((p, i) => { const q = lo[(i + 1) % n], l = Math.hypot(q[2] - p[2], q[0] - p[0]) || 1; return [(q[2] - p[2]) / l, 0, -(q[0] - p[0]) / l]; });
    const vn = en.map((e, i) => { const f = en[(i + n - 1) % n]; return [e[0] + f[0], 0, e[2] + f[2]]; });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = lo[i], b = lo[j], c = hi[j], d = hi[i];
      if (round) { this.tri(mat, a, d, c, vn[i], vn[i], vn[j]); this.tri(mat, a, c, b, vn[i], vn[j], vn[j]); } else this.quad(mat, a, d, c, b);
    }
    for (const t of ShapeUtils.triangulateShape(v, [])) { const [a, b, c] = t; this.tri(top || mat, hi[a], hi[c], hi[b]); if (bottom) this.tri(mat, lo[a], lo[b], lo[c]); }
  }
  // tapered tube between two points
  cyl(mat, p0, p1, r0, r1 = r0, seg = 8, { caps = true } = {}) {
    const d = V(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); if (d.lengthSq() < 1e-9) return; d.normalize();
    const u = Math.abs(d.y) < 0.99 ? V(0, 1, 0).cross(d).normalize() : V(1, 0, 0), w = d.clone().cross(u);
    const ring = (p, r) => Array.from({ length: seg }, (_, i) => { const t = i / seg * 6.283185, c = Math.cos(t), s = Math.sin(t); return [[p[0] + (u.x * c + w.x * s) * r, p[1] + (u.y * c + w.y * s) * r, p[2] + (u.z * c + w.z * s) * r], [u.x * c + w.x * s, u.y * c + w.y * s, u.z * c + w.z * s]]; });
    const A = ring(p0, r0), B = ring(p1, r1);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      this.tri(mat, A[i][0], A[j][0], B[j][0], A[i][1], A[j][1], B[j][1]); this.tri(mat, A[i][0], B[j][0], B[i][0], A[i][1], B[j][1], B[i][1]);
      if (caps) { if (r0 > 0.05) this.tri(mat, p0, A[j][0], A[i][0]); if (r1 > 0.05) this.tri(mat, p1, B[i][0], B[j][0]); }
    }
  }
  vcyl(mat, x, y0, y1, z, r0, r1 = r0, seg = 12) { this.cyl(mat, [x, y0, z], [x, y1, z], r0, r1, seg); }
  wire(mat, a, b, r = 0.035) { this.cyl(mat, a, b, r, r, 3, { caps: false }); }
  path(mat, pts, r = 0.035) { for (let i = 0; i < pts.length - 1; i++) this.wire(mat, pts[i], pts[i + 1], r); }
  // sagging cable
  stay(mat, a, b, r = 0.035, sag = 0.02, n = 5) { const L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 4 * t * (1 - t) * sag * L, lerp(a[2], b[2], t)]); } this.path(mat, p, r); }
  ball(mat, x, y, z, rx, ry = rx, rz = rx, seg = 10, { half = false } = {}) {
    const rows = [], n = Math.max(3, seg >> 1), t0 = half ? 0 : -Math.PI / 2;
    for (let i = 0; i <= n; i++) { const t = lerp(t0, Math.PI / 2, i / n), c = Math.cos(t), s = Math.sin(t); rows.push(Array.from({ length: seg }, (_, j) => { const f = j / seg * 6.283185; return [x + rx * c * Math.cos(f), y + ry * s, z + rz * c * Math.sin(f)]; })); }
    this.grid(mat, rows, { closed: true, capStart: half });
  }
  // stack of superellipse rings [y, cx, cz, rx, rz]; hollow top gives a dark mouth
  stackRings(mat, rings, { seg = 20, pow = 2, mouth = null } = {}) {
    const e = 2 / pow, sp = v => Math.sign(v) * Math.abs(v) ** e;
    const rows = rings.map(([y, cx, cz, rx, rz, slope = 0]) => Array.from({ length: seg }, (_, j) => { const f = j / seg * 6.283185, c = sp(Math.cos(f)), s = sp(Math.sin(f)); return [cx + rx * c, y + slope * s, cz + rz * s]; }));
    this.grid(mat, rows, { closed: true, capEnd: true, capStart: true, capMat: mouth || mat });
  }
  // thin flat plate (both faces) through a list of points in a plane
  fin(mat, pts, t = 0.06) { // pts [z,y] in the x = 0 plane, thickness along x
    const v = pts.map(p => new Vector2(p[0], p[1])), cw = ShapeUtils.isClockWise(v), q = cw ? pts.slice().reverse() : pts, w = q.map(p => new Vector2(p[0], p[1])), h = t / 2, n = q.length;
    for (const [a, b, c] of ShapeUtils.triangulateShape(w, [])) { const f = (i, x) => [x, q[i][1], q[i][0]]; this.tri(mat, f(a, h), f(c, h), f(b, h)); this.tri(mat, f(a, -h), f(b, -h), f(c, -h)); }
    for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n]; this.quad(mat, [h, a[1], a[0]], [h, b[1], b[0]], [-h, b[1], b[0]], [-h, a[1], a[0]]); }
  }
  disc(mat, p, nrm, r, seg = 7) { // small round plate facing nrm
    const d = V(...nrm).normalize(), u = (Math.abs(d.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0)).cross(d).normalize(), w = d.clone().cross(u);
    const q = i => { const t = i / seg * 6.283185, c = Math.cos(t) * r, s = Math.sin(t) * r; return [p[0] + u.x * c + w.x * s, p[1] + u.y * c + w.y * s, p[2] + u.z * c + w.z * s]; };
    for (let i = 1; i < seg - 1; i++) this.tri(mat, q(0), q(i), q(i + 1));
  }
  // --- walls: outline walkers. pts as for prism (any winding); calls fn(p, outwardNormal) every `gap` metres
  walk(pts, gap, fn, { margin = 0.5, from = 0, to = 1e9 } = {}) {
    let v = pts.map(p => new Vector2(p[0], p[1])); if (ShapeUtils.isClockWise(v)) v = v.reverse();
    for (let i = 0; i < v.length; i++) {
      if (i < from || i > to) continue;
      const a = v[i], b = v[(i + 1) % v.length], L = a.distanceTo(b), n = Math.floor((L - 2 * margin) / gap + 1e-6) + 1; if (L < 2 * margin) continue;
      const t = (b.x - a.x) / L, u = (b.y - a.y) / L; // outward = (u, -t)
      const st = (L - (n - 1) * gap) / 2; for (let k = 0; k < n; k++) fn([a.x + t * (st + k * gap), a.y + u * (st + k * gap)], [u, -t], [t, u]);
    }
  }
  ports(pts, y, gap = 2.2, r = 0.2, o = {}) { this.walk(pts, gap, (p, n) => this.disc('glass', [p[0] + n[0] * 0.05, y, p[1] + n[1] * 0.05], [n[0], 0, n[1]], r, 6), o); }
  windows(pts, y, w = 0.8, h = 0.8, gap = 1.05, o = {}) { // square windows with a drip ledge above
    this.walk(pts, gap, (p, n, t) => { const x = p[0] + n[0] * 0.05, z = p[1] + n[1] * 0.05, a = t[0] * w / 2, b = t[1] * w / 2; this.quad('glass', [x + a, y, z + b], [x - a, y, z - b], [x - a, y + h, z - b], [x + a, y + h, z + b]); }, { margin: w * 0.6, ...o });
  }
  doors(pts, y, gap = 7, o = {}) { this.walk(pts, gap, (p, n) => { this.at(p[0], y, p[1], Math.atan2(-n[0], -n[1]), () => { this.box('metal', 0, 0.15, -0.03, 0.8, 1.75, 0.1); this.box('dark', 0.25, 0.95, -0.09, 0.12, 0.1, 0.06); }); }, { margin: 1.4, ...o }); }
  // guard rail along [x,y,z] points
  rail(pts, { h = 1.05, gap = 1.8, wires = 3, r = 0.028, mat = 'metal' } = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / gap));
      for (let k = 0; k < n + (i === pts.length - 2 ? 1 : 0); k++) { const t = k / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); this.wire(mat, [x, y, z], [x, y + h, z], r * 1.3); }
      for (let w = 1; w <= wires; w++) this.wire(mat, [a[0], a[1] + h * w / wires, a[2]], [b[0], b[1] + h * w / wires, b[2]], r);
    }
  }
  railRing(pts, y, o) { this.rail([...pts, pts[0]].map(p => [p[0], y, p[1]]), { wires: 2, ...o }); }
  // solid splinter shield (thin wall with both faces) along plan points
  screen(mat, pts, y, h, { t = 0.08, closed = false } = {}) {
    const n = pts.length, m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * t / 2, nz = (b[0] - a[0]) / L * t / 2, c = [[a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]]; this.prism(mat, c, y, y + h, { bottom: false }); }
  }
  // deckhouse: walls, deck on top with small overhang, portholes, doors, rail
  house(pts, y0, y1, { mat = 'upper', deck = 'deck', ports = 2.4, doors = 9, rail = true, over = 0.25, round = false, ph = 1.65, r = 0.2, scale = 1 } = {}) {
    this.prism(mat, pts, y0, y1, { round, bottom: false, scale });
    if (over) { const o = offset(pts, over); this.prism(mat, o, y1 - 0.02, y1 + 0.12, { top: deck, round }); if (rail) this.railRing(offset(pts, over - 0.08), y1 + 0.12); }
    if (ports) this.ports(pts, y0 + ph, ports, r); if (doors) this.doors(pts, y0, doors);
  }
}
// grow (d > 0) or shrink a convex-ish outline
export function offset(pts, d) {
  let v = pts.map(p => new Vector2(p[0], p[1])); if (ShapeUtils.isClockWise(v)) v = v.reverse(); const n = v.length;
  return v.map((p, i) => { const a = v[(i + n - 1) % n], b = v[(i + 1) % n], u = p.clone().sub(a).normalize(), w = b.clone().sub(p).normalize(), k = d / Math.max(0.35, 1 + u.dot(w)); return [p.x + (u.y + w.y) * k, p.y - (u.x + w.x) * k]; });
}
// plan outlines, centred on x, from z0 (front) to z1 (back)
export const rect = (x, z0, z1, w) => [[x - w / 2, z0], [x + w / 2, z0], [x + w / 2, z1], [x - w / 2, z1]];
export const chamfer = (x, z0, z1, w, c = 1, cb = 0) => { const a = w / 2, p = [[x - a + c, z0], [x + a - c, z0], [x + a, z0 + c]]; if (cb) p.push([x + a, z1 - cb], [x + a - cb, z1], [x - a + cb, z1], [x - a, z1 - cb]); else p.push([x + a, z1], [x - a, z1]); p.push([x - a, z0 + c]); return p; };
export const bullet = (x, z0, z1, w, nose = w / 2, seg = 8, tail = 0) => { const p = []; for (let i = 0; i <= seg; i++) { const t = Math.PI * (1 - i / seg); p.push([x + Math.cos(t) * w / 2, z0 + nose - Math.sin(t) * nose]); } if (tail) for (let i = 0; i <= seg; i++) { const t = Math.PI * i / seg; p.push([x + Math.cos(t) * w / 2, z1 - tail + Math.sin(t) * tail]); } else p.push([x + w / 2, z1], [x - w / 2, z1]); return p; };
export const circle = (x, z, r, seg = 14, rz = r) => Array.from({ length: seg }, (_, i) => { const t = i / seg * 6.283185; return [x + Math.cos(t) * r, z + Math.sin(t) * rz]; });

// ---------------------------------------------------------------- hull
// spec: L, B, draft, sheer[[s,y]] reference deck edge, drops[[s, dy]] deck steps down going aft, wl / dk [[s, fraction of B/2]],
// full[[s,n]] section fullness, flare[[s,exp]], bow[[y,offset aft]], stern[[y,offset fwd]], keel[[s,y]], cam deck camber
export function makeHull(k, spec) {
  const { L, B, draft, drops = [], N = 64, deckMat = 'deck', cam = 0.02, mat = 'hull' } = spec, h = B / 2;
  const sheer = curve(spec.sheer), wl = curve(spec.wl), dk = curve(spec.dk), full = curve(spec.full), flare = curve(spec.flare), bow = curve(spec.bow), stern = curve(spec.stern), keel = curve(spec.keel || [[0, -draft], [1, -draft]]);
  const deckS = s => { let y = sheer(s); for (const [b, d] of drops) if (s > b) y -= d; return y; };
  const kn = spec.knuckle; // optional straight upper strake
  const half = (s, y) => {
    const w = wl(s) * h, d = dk(s) * h;
    if (y >= 0) { const u = clamp(y / sheer(s), 0, 1.2); return kn ? lerp(w, d, clamp(u / kn) ** flare(s)) : lerp(w, d, u ** flare(s)); }
    const n = full(s), kz = keel(s); if (y <= kz) return 0;
    return w * Math.max(0, 1 - clamp(y / kz) ** n) ** (1 / n);
  };
  const W = spec.rakeZone || 0.24;
  const zAt = (s, y) => -L / 2 + s * L + bow(y) * clamp(1 - s / W) ** 2 - stern(y) * clamp(1 - (1 - s) / W) ** 2;
  let st = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return 0.62 * (0.5 - 0.5 * Math.cos(Math.PI * t)) + 0.38 * t; });
  for (const [b] of drops) st.push(b, b + 1e-5); st.push(0.985, 0.991, 0.995, 0.998, 0.9995, ...(spec.extra || [])); st = [...new Set(st)].sort((a, b) => a - b);
  const nu = 9, na = spec.rowsAbove || 8;
  const rows = st.map(s => {
    const r = [], n = full(s), kz = keel(s), w = wl(s) * h, dy = deckS(s);
    for (let i = 0; i <= nu; i++) { const t = i / nu * Math.PI / 2, y = kz * Math.cos(t) ** (2 / n), b = w * Math.sin(t) ** (2 / n); r.push([i ? b : 0, i === nu ? 0 : y, 0]); }
    for (let i = 1; i <= na; i++) { const y = dy * i / na; r.push([half(s, y), y, 0]); }
    for (const p of r) p[2] = zAt(s, p[1]); return r;
  });
  k.grid(mat, rows, { auto: false, flip: true }); k.grid(mat, rows.map(r => r.map(p => [-p[0], p[1], p[2]])), { auto: false, flip: false });
  const last = rows[rows.length - 1]; // transom
  if (last[last.length - 1][0] > 0.01) for (let i = 0; i < last.length - 1; i++) { const a = last[i], b = last[i + 1]; k.quad(mat, [-a[0], a[1], a[2]], [a[0], a[1], a[2]], [b[0], b[1], b[2]], [-b[0], b[1], b[2]]); }
  const H = { L, B, draft, spec, half, zAt, deckS, S: z => clamp((z + L / 2) / L), stations: st, Z: s => -L / 2 + s * L };
  H.deck = z => deckS(H.S(z)); H.w = (z, y = null) => half(H.S(z), y ?? H.deck(z));
  if (deckMat) {
    const dr = st.map(s => { const y = deckS(s), b = half(s, y), z = zAt(s, y); return [-1, -0.5, 0, 0.5, 1].map(u => [b * u, y + cam * b * (1 - u * u), z]); });
    for (let i = 0; i < dr.length - 1; i++) for (let j = 0; j < 4; j++) { const a = dr[i][j], b = dr[i][j + 1], c = dr[i + 1][j + 1], d = dr[i + 1][j]; const wall = st[i + 1] - st[i] < 2e-5; k.quad(wall ? 'upper' : typeof deckMat === 'function' ? deckMat(st[i]) : deckMat, a, d, c, b); }
  }
  // point + normal on the shell
  H.shell = (z, y) => { const s = H.S(z), b = half(s, y), e = 0.004, b2 = half(clamp(s + e), y), b0 = half(clamp(s - e), y), by = half(s, y + 0.1); const dz = zAt(clamp(s + e), y) - zAt(clamp(s - e), y); return { p: [b, y, zAt(s, y)], n: V(1, -(by - b) / 0.1, -(b2 - b0) / dz).normalize() }; };
  H.ports = (z0, z1, y, gap = 2.4, r = 0.2) => k.mirror(() => { for (let z = z0; z <= z1; z += gap) { const yy = typeof y === 'function' ? y(z) : y, q = H.shell(z, yy), o = 0.05; k.disc('glass', [q.p[0] + q.n.x * o, q.p[1] + q.n.y * o, q.p[2] + q.n.z * o], [q.n.x, q.n.y, q.n.z], r, 6); } });
  H.edge = (z0, z1, step = 4, inset = 0.12, dy = 0) => { const p = [], n = Math.max(1, Math.ceil((z1 - z0) / step)); for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n), y = H.deck(z); p.push([Math.max(0, H.w(z) - inset), y + dy, z]); } return p; };
  H.rail = (z0, z1, o) => k.mirror(() => k.rail(H.edge(z0, z1, 3.6), o));
  // bulwark standing on the deck edge
  H.bulwark = (z0, z1, hgt, step = 1.5) => k.mirror(() => { const p = H.edge(z0, z1, step, 0.0), f = typeof hgt === 'function' ? hgt : () => hgt; const lean = z => 0.12 * f(z) * (z < 0 ? 1 : 0.2);
    const o = p.map(q => [q, [q[0] + lean(q[2]), q[1] + f(q[2]), q[2]]]), inn = o.map(([a, b]) => [[Math.max(0, a[0] - 0.12), a[1], a[2] + 0.05], [Math.max(0, b[0] - 0.12), b[1], b[2] + 0.05]]);
    k.grid(mat, o, { auto: false, flip: true }); k.grid('upper', inn, { auto: false }); k.grid('upper', o.map((q, i) => [q[1], inn[i][1]]), { auto: false, flip: true }); });
  H.anchor = (z, y, sc = 1) => k.mirror(() => { const q = H.shell(z, y), n = q.n, P = (a, b, c) => [q.p[0] + n.x * a, q.p[1] + b, q.p[2] + n.z * a + c]; const m = 'metal';
    k.cyl(m, P(-0.2, 0.5 * sc, 0), P(0.25, 0.3 * sc, 0), 0.42 * sc, 0.5 * sc, 10); k.cyl('dark', P(0.24, 0.32 * sc, 0), P(0.27, 0.3 * sc, 0), 0.36 * sc, 0.36 * sc, 8);
    k.cyl(m, P(0.28, 0.5 * sc, 0), P(0.3, -1.3 * sc, 0), 0.13 * sc); for (const u of [-1, 1]) { k.cyl(m, P(0.3, -1.3 * sc, 0), P(0.38, -1.1 * sc, u * 0.75 * sc), 0.17 * sc, 0.12 * sc, 6); k.cyl(m, P(0.38, -1.1 * sc, u * 0.75 * sc), P(0.42, -0.3 * sc, u * 0.9 * sc), 0.2 * sc, 0.04, 5); } });
  // shafts, brackets, propellers; list of x offsets
  H.props = (xs, z, y, r, { blades = 3 } = {}) => { for (const x of xs) {
    const zf = z - L * 0.1; k.cyl('metal', [x, y, z + 0.5], [x * 0.92, y * 0.92, zf], 0.045 * r + 0.1, 0.045 * r + 0.1, 8); k.cyl('metal', [x, y, z + 0.6], [x, y, z - 1.2], r * 0.17, r * 0.2, 10); k.cyl('metal', [x, y, z + 0.6], [x, y, z + 0.6 + r * 0.35], r * 0.17, 0.03, 10);
    const top = Math.min(-0.4, y + r * 1.6), sx = Math.sign(x) * Math.min(Math.abs(x), H.w(z - 1.5, top) * 0.8); k.cyl('metal', [x, y, z - 0.9], [sx, top, z - 1.6], 0.14, 0.18, 6); if (x) k.cyl('metal', [x, y, z - 0.9], [sx * 0.25, top, z - 1.6], 0.14, 0.18, 6);
    for (let b = 0; b < blades; b++) { const a = b / blades * 6.283185, rows = []; for (let i = 0; i <= 4; i++) { const t = i / 4, rr = lerp(r * 0.12, r, t), c = r * 0.42 * Math.sin(Math.PI * clamp(t * 0.85 + 0.12)), tw = lerp(1.0, 0.35, t); const q = u => { const g = a + u * c * Math.cos(tw) / Math.max(rr, 0.2) * 0.8; return [x + Math.cos(g) * rr, y + Math.sin(g) * rr, z + u * c * Math.sin(tw)]; }; const f = q(-0.5), e = q(0.5), g = q(0); rows.push([f, [g[0], g[1], g[2] + 0.05], e, [g[0], g[1], g[2] - 0.05]]); } k.grid('brass', rows, { closed: true }); } } };
  H.rudder = (x, z, y0, y1, len, t = 0.35) => { const f = y => [[x, y, z - len * 0.4], [x + t, y, z - len * 0.1], [x, y, z + len * 0.6], [x - t, y, z - len * 0.1]]; k.grid(mat, [f(y0), f(y1)], { closed: true, capStart: true, capEnd: true, flat: true }); };
  // forecastle gear: capstans, chains, bollards, jackstaff
  H.fcGear = (z0, { len = 14, sc = 1, x = 1.2 } = {}) => { k.mirror(() => { const y = z => H.deck(z) + 0.05, z1 = z0 + len; k.vcyl('metal', x * 1.1, y(z1), y(z1) + 0.9 * sc, z1, 0.55 * sc, 0.38 * sc, 10); k.vcyl('metal', x * 1.1, y(z1) + 0.9 * sc, y(z1) + 1.05 * sc, z1, 0.55 * sc, 0.55 * sc, 10); const n = Math.round(len / 0.55 / sc); for (let i = 0; i < n; i++) { const z = lerp(z0, z1, i / n); k.box('metal', lerp(x * 0.8, x * 1.1, i / n), y(z), z, (i % 2 ? 0.3 : 0.12) * sc, (i % 2 ? 0.1 : 0.22) * sc, 0.5 * sc); } k.box('metal', x * 0.95, y(z0 + len * 0.45), z0 + len * 0.45, 0.7 * sc, 0.5 * sc, 0.9 * sc); k.vcyl('metal', x * 0.8, y(z0) - 0.1, y(z0) + 0.2, z0, 0.4 * sc, 0.36 * sc, 8); }); };
  H.bitts = (zs, inset = 0.8, sc = 1) => k.mirror(() => { for (const z of zs) { const x = H.w(z) - inset, y = H.deck(z); k.box('metal', x, y, z, 0.5 * sc, 0.12, 1.5 * sc); for (const u of [-0.45, 0.45]) k.vcyl('metal', x, y, y + 0.6 * sc, z + u * sc, 0.17 * sc, 0.2 * sc, 8); } });
  H.staff = (z, hgt, lean = 0) => k.cyl('metal', [0, H.deck(z), z], [0, H.deck(z) + hgt, z + lean], 0.06, 0.03, 5);
  return H;
}

// ---------------------------------------------------------------- fittings
export const F = {
  boat(k, x, y, z, len = 8, w = 2.3, { mat = 'upper', cover = 'canvas', keel = true } = {}) {
    const rows = [], n = 12, hgt = w * 0.5; for (let i = 0; i <= n; i++) { const t = 0.5 - 0.5 * Math.cos(i / n * Math.PI), b = w / 2 * Math.max(0.02, 1 - Math.abs(2 * t - 1) ** 2.4) ** 0.8, sh = 0.25 * hgt * (2 * t - 1) ** 2, zz = z - len / 2 + t * len; rows.push([[x - b, y + hgt + sh, zz], [x - b * 0.92, y + hgt * 0.55 + sh * 0.6, zz], [x - b * 0.5, y + hgt * 0.12, zz], [x, y, zz], [x + b * 0.5, y + hgt * 0.12, zz], [x + b * 0.92, y + hgt * 0.55 + sh * 0.6, zz], [x + b, y + hgt + sh, zz]]); }
    k.grid(mat, rows, { auto: false, flip: true }); const top = rows.map(r => [r[0], [x, r[0][1] + hgt * 0.35, r[0][2]], r[6]]); k.grid(cover, top, { auto: false });
    if (keel) for (const u of [-0.28, 0.28]) k.box('metal', x, y - 0.3, z + u * len, w * 0.7, 0.4, 0.15);
  },
  davits(k, x, y, z, len, out = 1.2, h = 3.6) { const s = Math.sign(x) || 1; for (const u of [-0.42, 0.42]) { const zz = z + u * len, p = [[x + s * 0.9, y, zz], [x + s * 0.9, y + h * 0.7, zz], [x + s * 0.55, y + h * 0.95, zz], [x + s * 0.1, y + h, zz]]; for (let i = 0; i < 3; i++) k.cyl('metal', p[i], p[i + 1], 0.13, 0.11, 6); k.wire('metal', p[3], [x, y + h * 0.35, zz], 0.04); } },
  boatInDavits(k, x, y, z, len = 7.5, w = 2.1, h = 3.8) { F.boat(k, x, y + 0.9, z, len, w); for (const u of [-0.28, 0.28]) k.box('metal', x, y, z + u * len, 0.25, 0.75, 0.25); F.davits(k, x, y, z, len, 1.2, h); },
  cowl(k, x, y, z, h = 2, r = 0.35, face = 0) { k.at(x, y, z, face, () => { k.vcyl('upper', 0, 0, h, 0, r, r * 0.9, 9); const rows = []; for (let i = 0; i <= 4; i++) { const t = i / 4 * Math.PI / 2, rr = lerp(r * 0.9, r * 1.65, i / 4), cy = h + Math.sin(t) * r * 1.1, cz = -(1 - Math.cos(t)) * r * 1.3; rows.push(Array.from({ length: 9 }, (_, j) => { const f = j / 9 * 6.283185, a = Math.cos(f) * rr, b = Math.sin(f) * rr; return [a, cy + b * Math.sin(t), cz + b * Math.cos(t)]; })); } k.grid('upper', rows, { closed: true, capStart: true, capEnd: true, capMat: 'dark' }); }); },
  mushroom(k, x, y, z, h = 0.9, r = 0.35) { k.vcyl('upper', x, y, y + h, z, r * 0.6, r * 0.6, 7); k.ball('upper', x, y + h, z, r * 1.1, r * 0.6, r * 1.1, 8, { half: true }); },
  raft(k, x, y, z, ry = 0, l = 2.6, w = 1.5, tilt = 0) { k.at(x, y, z, ry, () => k.with(new Matrix4().makeRotationZ(tilt), () => { const rows = [], n = 12; for (let i = 0; i <= n; i++) { const t = i / n * 6.283185, c = Math.cos(t), s = Math.sin(t); rows.push(Array.from({ length: 5 }, (_, j) => { const f = j / 5 * 6.283185, q = 1 + Math.cos(f) * 0.2; return [Math.sign(c) * Math.abs(c) ** 0.6 * w / 2 * q, 0.22 + Math.sin(f) * 0.2, Math.sign(s) * Math.abs(s) ** 0.6 * l / 2 * (1 + Math.cos(f) * 0.13)]; })); } k.grid('canvas', rows, { closed: true }); k.box('wood', 0, 0.1, 0, w * 0.7, 0.06, l * 0.75); })); },
  searchlight(k, x, y, z, r = 0.6, ry = 0) { k.at(x, y, z, ry, () => { k.vcyl('metal', 0, 0, 0.5, 0, 0.3, 0.25, 8); for (const u of [-1, 1]) k.box('metal', u * (r + 0.08), 0.4, 0, 0.08, r * 1.2, 0.25); const cy = 0.55 + r; k.cyl('upper', [0, cy, 0.5 * r], [0, cy, -0.7 * r], r * 0.9, r, 12); k.disc('glass', [0, cy, -0.72 * r], [0, 0, -1], r * 0.9, 12); k.disc('light', [0, cy, -0.74 * r], [0, 0, -1], r * 0.28, 8); }); return k.world(x, y + 0.55 + r, z); },
  aa(k, x, y, z, { n = 2, len = 2, ry = 0, shield = false, el = 0.5, tub = 0 } = {}) { k.at(x, y, z, ry, () => { k.vcyl('metal', 0, 0, 0.8, 0, 0.5, 0.25, 8); k.box('metal', 0, 0.75, 0.15, 0.3 * n + 0.3, 0.45, 0.9); if (shield) k.box('upper', 0, 0.7, -0.4, 0.45 * n + 0.8, 1.1, 0.06); for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * 0.34; k.cyl('metal', [X, 1.1, 0], [X, 1.1 + Math.sin(el) * len, -Math.cos(el) * len], 0.07, 0.045, 5); k.box('dark', X, 1.25, 0.05, 0.14, 0.35, 0.3); } if (tub) k.screen('upper', circle(0, 0, tub, 12), 0, 1.0, { closed: true }); }); },
  // single/open gun with shield, static
  torpedoTubes(k, x, y, z, { n = 4, len = 8.5, ry = 0, shield = true, r = 0.33 } = {}) { k.at(x, y, z, ry, () => { k.vcyl('metal', 0, 0, 0.55, 0, 1.3, 1.1, 14); const w = n * r * 2.25; for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * r * 2.25; k.cyl('upper', [X, 0.95, len / 2], [X, 0.95, -len / 2 + 0.7], r, r, 9); k.cyl('metal', [X, 0.95, -len / 2 + 0.7], [X, 0.95, -len / 2], r * 1.12, r * 1.12, 9); k.disc('dark', [X, 0.95, -len / 2 - 0.02], [0, 0, -1], r * 0.9, 8); } for (const u of [-0.25, 0.1, 0.35]) k.box('metal', 0, 0.55, u * len, w + 0.1, 0.85, 0.2); if (shield) { const p = chamfer(0, -1.5, 1.6, Math.max(2.6, w + 0.5), 0.7, 0.4); k.prism('upper', p, 0.6, 2.5, { scale: 0.88 }); k.windows(p, 1.75, 0.35, 0.25, 0.8, { margin: 0.4 }); } else k.box('upper', 0, 1.3, 0.4, 1.0, 0.8, 1.0); }); },
  torpedoDavit(k, x, y, z, h = 3) { k.cyl('metal', [x, y, z], [x, y + h, z], 0.11, 0.09, 6); k.cyl('metal', [x, y + h, z], [x, y + h + 0.5, z - 1.8], 0.08, 0.06, 5); k.wire('metal', [x, y + 1.2, z], [x, y + h + 0.5, z - 1.8], 0.03); },
  dcRack(k, x, y, z, len = 5, n = 7) { for (const u of [-0.55, 0.55]) { for (const v of [0.25, 1.0]) k.cyl('metal', [x + u, y + v + 0.35, z - len / 2], [x + u, y + v, z + len / 2], 0.05, 0.05, 4); for (let i = 0; i <= 4; i++) { const zz = z - len / 2 + i / 4 * len; k.wire('metal', [x + u, y, zz], [x + u, y + 1.35 - i * 0.07, zz], 0.05); } } for (let i = 0; i < n; i++) { const zz = z - len / 2 + 0.35 + i * (len - 0.6) / n, yy = y + 0.72 - i / n * 0.3; k.cyl('dark', [x - 0.42, yy, zz], [x + 0.42, yy, zz], 0.3, 0.3, 9); } },
  kgun(k, x, y, z) { const s = Math.sign(x) || 1; k.box('metal', x, y, z, 0.8, 0.3, 0.8); k.cyl('metal', [x, y + 0.3, z], [x + s * 0.5, y + 1.0, z], 0.17, 0.15, 8); k.cyl('dark', [x + s * 0.55, y + 1.25, z - 0.42], [x + s * 0.55, y + 1.25, z + 0.42], 0.3, 0.3, 9); k.wire('metal', [x - s * 0.9, y, z - 0.8], [x - s * 0.9, y + 1.1, z - 0.8], 0.05); for (let i = 0; i < 3; i++) k.cyl('dark', [x - s * 1.1, y + 0.32, z + 1.1 + i * 0.66 - 0.4], [x - s * 0.25, y + 0.32, z + 1.1 + i * 0.66 - 0.4], 0.3, 0.3, 8); },
  dcStow(k, x, y, z, n = 5) { for (let i = 0; i < n; i++) k.cyl('dark', [x - 0.42, y + 0.32, z + i * 0.66], [x + 0.42, y + 0.32, z + i * 0.66], 0.3, 0.3, 8); },
  rangefinder(k, x, y, z, w = 4, r = 0.35, ry = 0) { k.at(x, y, z, ry, () => { k.vcyl('metal', 0, 0, 0.5, 0, 0.5, 0.45, 8); k.cyl('upper', [-w / 2, 0.5 + r, 0], [w / 2, 0.5 + r, 0], r, r, 10); k.box('upper', 0, 0.45, 0.1, 1.1, r * 2.3, 1.0); for (const u of [-1, 1]) { k.cyl('metal', [u * (w / 2 - 0.45), 0.5 + r, 0], [u * w / 2 + u * 0.02, 0.5 + r, 0], r * 1.12, r * 1.12, 10); k.disc('glass', [u * (w / 2 - 0.22), 0.5 + r, -r * 1.14], [0, 0, -1], r * 0.5, 7); } }); },
  // yard with halyards down to a point
  yard(k, x, y, z, w, { to = null, r = 0.1 } = {}) { k.cyl('metal', [x, y, z], [x - w / 2, y + 0.02 * w, z], r, r * 0.45, 5); k.cyl('metal', [x, y, z], [x + w / 2, y + 0.02 * w, z], r, r * 0.45, 5); if (to) for (const u of [-0.45, -0.3, 0.3, 0.45]) k.wire('metal', [x + u * w, y, z], [x + u * to[0], to[1], to[2]], 0.022); },
  tripod(k, x, y0, z, y1, spread, back, r = 0.35, dir = 1) { k.cyl('upper', [x, y0, z], [x, y1, z], r, r * 0.75, 9); for (const u of [-1, 1]) k.cyl('upper', [x + u * spread, y0, z + dir * back], [x, y1 - 0.4, z + dir * 0.15], r * 0.8, r * 0.6, 8); },
  ladder(k, x, y0, y1, z, ry = 0) { k.at(x, 0, z, ry, () => { for (const u of [-0.2, 0.2]) k.wire('metal', [u, y0, 0], [u, y1, 0], 0.03); for (let y = y0 + 0.3; y < y1; y += 0.4) k.wire('metal', [-0.2, y, 0], [0.2, y, 0], 0.02); }); },
  // inclined ship's ladder with stringers and treads
  stair(k, x, y0, z0, y1, z1, w = 0.8) { for (const u of [-1, 1]) { k.cyl('metal', [x + u * w / 2, y0, z0], [x + u * w / 2, y1, z1], 0.05, 0.05, 4); k.wire('metal', [x + u * w / 2, y0 + 1, z0], [x + u * w / 2, y1 + 1, z1], 0.025); } const n = Math.round((y1 - y0) / 0.28); for (let i = 1; i < n; i++) k.box('metal', x, lerp(y0, y1, i / n), lerp(z0, z1, i / n), w, 0.03, 0.22); },
  lattice(k, p0, p1, w0, w1, n = 6, { r = 0.06, mat = 'metal' } = {}) { // 4-leg truss
    const d = V(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(), u = (Math.abs(d.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1)); u.addScaledVector(d, -u.dot(d)).normalize(); const v = d.clone().cross(u), c = (i, j) => { const t = i / n, w = lerp(w0, w1, t) / 2, a = [1, 1, -1, -1][j % 4] * w, b = [1, -1, -1, 1][j % 4] * w; return [lerp(p0[0], p1[0], t) + u.x * a + v.x * b, lerp(p0[1], p1[1], t) + u.y * a + v.y * b, lerp(p0[2], p1[2], t) + u.z * a + v.z * b]; };
    for (let j = 0; j < 4; j++) { k.cyl(mat, c(0, j), c(n, j), r, r * 0.8, 4); for (let i = 0; i < n; i++) { k.wire(mat, c(i, j), c(i + 1, j + 1), r * 0.6); k.wire(mat, c(i + 1, j), c(i + 1, j + 1), r * 0.6); } } },
  // raked funnel: profile rings, cap, steam pipes, rungs, dark mouth. rake = metres aft over the height
  funnel(k, x, y0, z, h, rx, rz, { rake = 0, cap = true, pow = 2, pipes = 2, base = 1.15, capMat = 'dark', seg = 22, cant = 0, band = 0.12, slope = 0 } = {}) {
    const c = t => [x + cant * t, z + rake * t], ring = (t, m, sl = 0) => { const [cx, cz] = c(t); return [y0 + h * t, cx, cz, rx * m, rz * m, sl]; };
    k.stackRings('upper', [ring(0, base), ring(0.1, 1.02 + (base - 1) * 0.3), ring(0.5, 1), ring(cap ? 1 - band : 1, 0.98, slope * 0.8)], { seg, pow });
    if (cap) { k.stackRings(capMat, [ring(1 - band, 1.0, slope * 0.8), ring(1, 1.0, slope)], { seg, pow }); k.stackRings(capMat, [ring(0.995, 1.05, slope), ring(1.015, 1.05, slope)], { seg, pow }); }
    { const [cx, cz] = c(1.018); k.stackRings('dark', [[y0 + h * 1.01, cx, cz, rx * 0.93, rz * 0.93, slope], [y0 + h * 1.022, cx, cz, rx * 0.93, rz * 0.93, slope]], { seg, pow }); for (const u of [-0.5, 0, 0.5]) { const X = rx * 1.02 * (1 - Math.abs(u) ** pow) ** (1 / pow), Y = y0 + h * 1.018 + slope * u; k.wire('metal', [cx - X, Y, cz + u * rz], [cx + X, Y, cz + u * rz], 0.05); } }
    for (let i = 0; i < pipes; i++) { const u = i % 2 ? 1 : -1, f = i < 2 ? -1 : 1, [ax, az] = c(0.05), [bx, bz] = c(1.04); k.cyl('metal', [ax + u * 0.25 * rx, y0 + 0.05 * h, az + f * rz * 1.12], [bx + u * 0.25 * rx, y0 + h * 1.04, bz + f * rz * 1.08], 0.13, 0.13, 6); }
    for (const t of [0.35, 0.7]) { const r = ring(t, 1.015), r2 = ring(t + 0.012, 1.015); k.stackRings('upper', [r, r2], { seg, pow }); }
    return V(...[c(1.03)[0], y0 + h * 1.03, c(1.03)[1]]).applyMatrix4(k.M);
  },
  ensignStaff(k, H, z, h = 5) { H.staff(z, h, h * 0.25); },
};

// ---------------------------------------------------------------- turrets (skinned: one draw call for all of them, bind pose in ship space)
// g: {body(k) drawn in turret space (y=0 at the yaw pivot, gun forward -Z), barrels(k) in pitch space, trunnion:[y,z], muzzle: length}
export function addTurret(k, out, x, y, z, g, { aft = false, train = null, arc = null, el = 0 } = {}) {
  const base = train ?? (aft ? Math.PI : 0), yaw = k.bones.length; const p = k.world(x, y, z);
  // bones: rest pose = trained at `base` with rotation.y = base so that yaw.rotation.y is always relative to the bow
  k.bones.push({ parent: -1, pos: [p.x, p.y, p.z], ry: base }, { parent: yaw, pos: [0, g.trunnion[0], g.trunnion[1]], ry: 0, rx: el });
  const save = [k.M, k.bone]; k.M = new Matrix4().makeRotationY(base).setPosition(p.x, p.y, p.z);
  k.bone = yaw; g.body(k); k.bone = yaw + 1; k.with(new Matrix4().makeTranslation(0, g.trunnion[0], g.trunnion[1]), () => g.barrels(k));
  [k.M, k.bone] = save; out.push({ yaw, muzzle: g.muzzle, arc: arc || (Math.abs(base) > 2 ? [Math.PI - 2.4, Math.PI + 2.4] : [base - 2.4, base + 2.4]), el });
}
export const gunTube = (k, x, len, r, { back = 0.8, mat = 'upper', bag = true, seg = 10, muzzle = true, bagMat = 'canvas' } = {}) => {
  k.cyl(mat, [x, 0, back], [x, 0, -len * 0.35], r * 1.55, r * 1.35, seg); k.cyl(mat, [x, 0, -len * 0.35], [x, 0, -len], r * 1.3, r * 0.92, seg);
  if (muzzle) { k.cyl(mat, [x, 0, -len + r * 1.6], [x, 0, -len - 0.02], r * 0.95, r * 1.12, seg); k.disc('dark', [x, 0, -len - 0.04], [0, 0, -1], r * 0.62, 8); }
  if (bag) k.ball(bagMat, x, 0, -r * 3.0, r * 2.2, r * 2.4, r * 3.6, 10);
};

// ---------------------------------------------------------------- assembling
const cache = new Map();
export function cached(key, make) { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); }
export function toGeometries(k) {
  const out = {}; for (const [key, o] of Object.entries(k.parts)) {
    // weld identical vertices to keep buffers small
    const map = new Map(), idx = [], p = [], n = [], s = [], c = [], cnt = o.p.length / 3, sk = key.endsWith('@'), col = key.startsWith('paint');
    for (let i = 0; i < cnt; i++) {
      const a = o.p[i * 3], b = o.p[i * 3 + 1], d = o.p[i * 3 + 2], e = o.n[i * 3], f = o.n[i * 3 + 1], g = o.n[i * 3 + 2];
      const h = `${Math.round(a * 500)},${Math.round(b * 500)},${Math.round(d * 500)},${Math.round(e * 60)},${Math.round(f * 60)},${Math.round(g * 60)},${o.s[i]}` + (col ? o.c.slice(i * 3, i * 3 + 3) : '');
      let j = map.get(h); if (j === undefined) { j = p.length / 3; map.set(h, j); p.push(a, b, d); n.push(e, f, g); s.push(o.s[i]); if (col) c.push(o.c[i * 3], o.c[i * 3 + 1], o.c[i * 3 + 2]); } idx.push(j);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setIndex(p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    if (sk) { const m = s.length, si = new Uint16Array(m * 4), sw = new Float32Array(m * 4); for (let i = 0; i < m; i++) { si[i * 4] = s[i]; sw[i * 4] = 1; } geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
    geo.computeBoundingSphere(); geo.computeBoundingBox(); out[key] = geo;
  } return out;
}
const twin = m => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.defines = { ...m.defines }; return c; };
// data = {geos, bones, turrets, meta}; materials from createShipMaterials (plus optional paint)
export function finishShip(data, materials, name) {
  const object = new THREE.Group(); object.name = name; const extra = [];
  for (const [key, geo] of Object.entries(data.geos)) if (!key.endsWith('@')) { const mesh = new THREE.Mesh(geo, materials[key]); mesh.name = key; mesh.castShadow = mesh.receiveShadow = true; object.add(mesh); }
  const nodes = [], inv = [];
  for (const b of data.bones) { const o = new THREE.Object3D(); o.position.set(...b.pos); o.rotation.y = b.ry; (b.parent < 0 ? object : nodes[b.parent]).add(o); nodes.push(o); }
  for (const [i, b] of data.bones.entries()) { nodes[i].updateMatrix(); const m = nodes[i].matrix.clone(); if (b.parent >= 0) m.premultiply(nodes[b.parent].matrix); inv.push(m.invert()); }
  if (nodes.length) { const sk = new THREE.Skeleton(nodes, inv);
    for (const [key, geo] of Object.entries(data.geos)) if (key.endsWith('@')) { const m = twin(materials[key.slice(0, -1)]); extra.push(m); const mesh = new THREE.SkinnedMesh(geo, m); mesh.name = key; mesh.castShadow = mesh.receiveShadow = true; mesh.bind(sk, new Matrix4()); mesh.boundingSphere = geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.15; object.add(mesh); } }
  const turrets = data.turrets.map(t => { const pitch = nodes[t.yaw + 1], muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -t.muzzle); pitch.add(muzzle); pitch.rotation.x = t.el; return { yaw: nodes[t.yaw], pitch, muzzle, arc: t.arc }; });
  const dispose = materials.dispose; materials.dispose = () => { for (const m of extra) m.dispose(); dispose?.call(materials); };
  const c = v => v.map(p => p.clone()), m = data.meta;
  return { object, length: m.length, beam: m.beam, draft: m.draft, height: m.height, deckY: m.deckY, materials, turrets, funnels: c(m.funnels), fires: c(m.fires), searchlights: c(m.searchlights || []), racks: c(m.racks || []) };
}
