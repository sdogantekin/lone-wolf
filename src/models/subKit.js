// Geometry kit for the submarine models: primitives with position + normal + tint, merged per material, with a voxel AO bake into vertex colours.
import * as THREE from 'three';

const V = THREE.Vector3;
export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// monotone cubic through [[x,y],...]
export function curve(P) {
  const n = P.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => {
    if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1];
    let i = 0; while (x > P[i + 1][0]) i++;
    const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * P[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/* ---------- raw geometry: {p, n, i} plain arrays ---------- */
const raw = () => ({ p: [], n: [], i: [] });
const vert = (g, x, y, z, a, b, c) => { g.p.push(x, y, z); g.n.push(a, b, c); return g.p.length / 3 - 1; };
const quad = (g, a, b, c, d) => g.i.push(a, b, c, a, c, d);
export function fromThree(geo) {
  const g = raw(), P = geo.attributes.position, N = geo.attributes.normal;
  for (let k = 0; k < P.count; k++) vert(g, P.getX(k), P.getY(k), P.getZ(k), N.getX(k), N.getY(k), N.getZ(k));
  if (geo.index) g.i.push(...geo.index.array); else for (let k = 0; k < P.count; k++) g.i.push(k);
  geo.dispose(); return g;
}
// make every triangle's winding agree with its vertex normals
export function orient_(g) {
  const { p, n, i } = g;
  for (let t = 0; t < i.length; t += 3) {
    const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const s = (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]);
    if (s < 0) { const q = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = q; }
  }
  return g;
}
// box with softened edges (24 vertices, normals interpolate over the chamfer)
export function box(w, h, d, b = 0.012) {
  const g = raw(), H = [w / 2, h / 2, d / 2]; b = Math.min(b, H[0] * 0.8, H[1] * 0.8, H[2] * 0.8);
  const id = {};
  for (let k = 0; k < 8; k++) { const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
    for (let a = 0; a < 3; a++) { const v = s.map((q, j) => q * (H[j] - (j === a ? 0 : b))), n = [0, 0, 0]; n[a] = s[a]; id[k * 3 + a] = vert(g, ...v, ...n); } }
  const I = (k, a) => id[k * 3 + a];
  for (let a = 0; a < 3; a++) { const u = 1 << ((a + 1) % 3), v = 1 << ((a + 2) % 3), A = 1 << a;
    for (const o of [0, A]) quad(g, I(o, a), I(o | u, a), I(o | u | v, a), I(o | v, a));
    const a2 = (a + 1) % 3, a3 = (a + 2) % 3; // edges parallel to axis a
    for (const o of [0, u, v, u | v]) quad(g, I(o, a2), I(o | A, a2), I(o | A, a3), I(o, a3)); }
  for (let k = 0; k < 8; k++) g.i.push(I(k, 0), I(k, 1), I(k, 2));
  return orient_(g);
}
// cheap slat: top, sides and ends, no underside
export function slat(w, h, d) {
  const g = raw(), a = w / 2, b = h / 2, c = d / 2, F = (P, n) => { const o = P.map((p, i) => vert(g, ...p, ...n[i])); quad(g, ...o); }, l = [-0.5, 0.85, 0], r = [0.5, 0.85, 0], L = [-1, 0.1, 0], Q = [1, 0.1, 0];
  F([[-a, b, -c], [a, b, -c], [a, b, c], [-a, b, c]], [l, r, r, l].map(q => [q[0] * 0.5, 1, 0]).map(q => { const m = Math.hypot(...q); return q.map(x => x / m); }));
  F([[-a, b, -c], [-a, b, c], [-a, -b, c], [-a, -b, -c]], [L, L, L, L]); F([[a, b, -c], [a, b, c], [a, -b, c], [a, -b, -c]], [Q, Q, Q, Q]);
  F([[-a, b, c], [a, b, c], [a, -b, c], [-a, -b, c]], Array(4).fill([0, 0, 1])); F([[-a, b, -c], [a, b, -c], [a, -b, -c], [-a, -b, -c]], Array(4).fill([0, 0, -1])); return orient_(g);
}
// surface of revolution about Y; profile [[r,y],...]; hard = facet each profile segment
export function lathe(prof, seg = 12, hard = true, arc = TAU) {
  const g = raw(), ring = (r, y, nr, ny) => { const s = g.p.length / 3; for (let k = 0; k <= seg; k++) { const a = arc * k / seg, c = Math.cos(a), q = Math.sin(a); vert(g, r * c, y, r * q, nr * c, ny, nr * q); } return s; };
  const nm = []; for (let k = 0; k < prof.length - 1; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1; nm.push([dy / l, -dr / l]); }
  const up = prof[prof.length - 1][1] >= prof[0][1] ? 1 : -1;
  for (let k = 0; k < prof.length - 1; k++) {
    let a = nm[k], b = nm[k];
    if (!hard) { if (k) a = [(nm[k - 1][0] + a[0]) / 2, (nm[k - 1][1] + a[1]) / 2]; if (k < nm.length - 1) b = [(nm[k + 1][0] + b[0]) / 2, (nm[k + 1][1] + b[1]) / 2]; }
    const A = ring(...prof[k], a[0] * up, a[1] * up), B = ring(...prof[k + 1], b[0] * up, b[1] * up);
    for (let j = 0; j < seg; j++) { if (prof[k][0] > 1e-5) g.i.push(A + j, A + j + 1, B + j); if (prof[k + 1][0] > 1e-5) g.i.push(A + j + 1, B + j + 1, B + j); }
  }
  return orient_(g);
}
export const cyl = (r, h, seg = 12, c = 0.006, r2 = r) => { c = Math.min(c, r * 0.5, r2 * 0.5, h * 0.4); return lathe([[0, 0], [r - c, 0], [r, c], [r2, h - c], [r2 - c, h], [0, h]], seg); };
export const torus = (R, r, s = 24, t = 8, arc = TAU) => fromThree(new THREE.TorusGeometry(R, r, t, s, arc));
export const ball = (r, s = 10, t = 8) => fromThree(new THREE.SphereGeometry(r, s, t));
// extruded outline [[x,y],...] centred on z
export function plate(pts, d, bevel = 0.006) {
  if (d < 0.0205) bevel = 0;
  const sh = new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1])));
  const e = new THREE.ExtrudeGeometry(sh, { depth: Math.max(d - 2 * bevel, 1e-4), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 });
  e.translate(0, 0, -d / 2 + bevel); return fromThree(e);
}
export const flat = pts => fromThree(new THREE.ShapeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1])))));
// swept round bar through points; n > 0 resamples through a Catmull-Rom curve
export function pipe(P, r, seg = 6, n = 0, closed = false) {
  let q = P.map(a => new V(...a));
  if (n) { const c = new THREE.CatmullRomCurve3(q, closed, 'centripetal'); q = c.getPoints(n); if (closed) q.pop(); }
  const g = raw(), L = q.length, T = [], u = new V(), w = new V();
  for (let k = 0; k < L; k++) { const a = q[closed ? (k + L - 1) % L : Math.max(k - 1, 0)], b = q[closed ? (k + 1) % L : Math.min(k + 1, L - 1)]; T.push(b.clone().sub(a).normalize()); }
  u.set(0, 1, 0); if (Math.abs(T[0].y) > 0.9) u.set(1, 0, 0);
  for (let k = 0; k < L; k++) {
    u.addScaledVector(T[k], -u.dot(T[k])).normalize(); w.crossVectors(T[k], u);
    // widen on mitred corners
    const prev = q[Math.max(k - 1, 0)], bend = k && k < L - 1 && !closed ? 1 / Math.max(0.6, Math.abs(T[k].dot(q[k].clone().sub(prev).normalize()))) : 1;
    for (let j = 0; j < seg; j++) { const a = TAU * j / seg, c = Math.cos(a), s = Math.sin(a), x = u.x * c + w.x * s, y = u.y * c + w.y * s, z = u.z * c + w.z * s; vert(g, q[k].x + x * r * bend, q[k].y + y * r * bend, q[k].z + z * r * bend, x, y, z); }
  }
  for (let k = 0; k < (closed ? L : L - 1); k++) for (let j = 0; j < seg; j++) { const a = k * seg, b = ((k + 1) % L) * seg, j2 = (j + 1) % seg; quad(g, a + j, b + j, b + j2, a + j2); }
  if (!closed) for (const [k, s] of [[0, -1], [L - 1, 1]]) { const c = vert(g, q[k].x, q[k].y, q[k].z, T[k].x * s, T[k].y * s, T[k].z * s); for (let j = 0; j < seg; j++) g.i.push(c, k * seg + j, k * seg + (j + 1) % seg); }
  return orient_(g);
}
// smooth surface through a grid of points [row][col]; ref: approximate outward direction (x,y,z) => [x,y,z]
export function grid(R, ref) {
  const g = raw(), m = R.length, n = R[0].length, a = new V(), b = new V(), c = new V();
  const at = (i, j, o) => o.set(...R[clamp(i, 0, m - 1)][clamp(j, 0, n - 1)]);
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    a.copy(at(i + 1, j, a)).sub(at(i - 1, j, b)); const u = a.clone(); a.copy(at(i, j + 1, a)).sub(at(i, j - 1, b)); c.crossVectors(u, a);
    if (c.lengthSq() < 1e-14) c.set(0, 1, 0); c.normalize();
    const p = R[i][j], q = ref(...p, i, j); if (c.x * q[0] + c.y * q[1] + c.z * q[2] < 0) c.negate(); vert(g, ...p, c.x, c.y, c.z);
  }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n - 1; j++) quad(g, i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j);
  return orient_(g);
}

/* ---------- plan path (x,z) with outward normals, arc-length parametrised ---------- */
export class Path {
  constructor(pts, closed = false, n = 240) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new V(p[0], 0, p[1])), closed, 'centripetal');
    this.q = c.getPoints(n); this.closed = closed; this.d = [0];
    for (let k = 1; k <= n; k++) this.d.push(this.d[k - 1] + this.q[k].distanceTo(this.q[k - 1]));
    this.len = this.d[n]; this.sign = 1; const f = this.at(this.len * 0.5); const mid = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    if ((f.x - mid[0]) * f.nx + (f.z - mid[1]) * f.nz < 0) this.sign = -1;
  }
  at(s) {
    const n = this.q.length - 1; if (this.closed) s = ((s % this.len) + this.len) % this.len; else s = clamp(s, 0, this.len);
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.d[m] > s) hi = m; else lo = m; }
    const t = (s - this.d[lo]) / (this.d[hi] - this.d[lo] || 1), T = k => { const a = this.q[this.closed ? (k - 1 + n) % n : Math.max(k - 1, 0)], b = this.q[this.closed ? (k + 1) % n : Math.min(k + 1, n)]; const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
    const A = T(lo), B = T(hi); let tx = lerp(A[0], B[0], t), tz = lerp(A[1], B[1], t); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    return { x: lerp(this.q[lo].x, this.q[hi].x, t), z: lerp(this.q[lo].z, this.q[hi].z, t), tx, tz, nx: -tz * this.sign, nz: tx * this.sign };
  }
  // arc length where the path crosses z on side +1 (starboard) / -1
  s(side, z) { let best = 0, e = 1e9; for (let k = 0; k < this.q.length; k++) { const p = this.q[k]; if (p.x * side < -1e-6) continue; const f = Math.abs(p.z - z); if (f < e) { e = f; best = this.d[k]; } } return best; }
  half(z) { return Math.abs(this.at(this.s(1, z)).x); }
}
// plating along a path: y rows, off(y) outward offset, thickness t, top(s)/bottom(s) height functions
export function wall(path, { s0 = 0, s1 = path.len, y0, y1, off = () => 0, t = 0.02, rows = 4, step = 0.12, inner = true, cap = true }) {
  const n = Math.max(2, Math.ceil((s1 - s0) / step)), Y0 = typeof y0 === 'function' ? y0 : () => y0, Y1 = typeof y1 === 'function' ? y1 : () => y1, O = [], I = [];
  for (let r = 0; r <= rows; r++) { const a = [], b = []; for (let k = 0; k <= n; k++) { const s = lerp(s0, s1, k / n), p = path.at(s), v = r / rows, y = lerp(Y0(s), Y1(s), v), o = off(y, v, s); a.push([p.x + p.nx * o, y, p.z + p.nz * o]); b.push([p.x + p.nx * (o - t), y, p.z + p.nz * (o - t)]); } O.push(a); I.push(b); }
  const nr = Array.from({ length: n + 1 }, (_, k) => { const p = path.at(lerp(s0, s1, k / n)); return [p.nx, 0, p.nz]; });
  const out = [grid(O, (x, y, z, i, j) => nr[j])];
  if (inner) out.push(grid(I, (x, y, z, i, j) => nr[j].map(q => -q)));
  if (cap) { out.push(grid([O[rows], I[rows]], () => [0, 1, 0])); out.push(grid([O[0], I[0]], () => [0, -1, 0])); if (!path.closed) for (const k of [0, n]) out.push(grid([O.map(r => r[k]), I.map(r => r[k])], () => k ? [nr[k][2], 0, -nr[k][0]].map(q => q * path.sign) : [-nr[k][2], 0, nr[k][0]].map(q => q * path.sign))); }
  return out;
}

/* ---------- accumulator ---------- */
const M = new THREE.Matrix4(), v = new V(), eu = new THREE.Euler(), qu = new THREE.Quaternion();
export const X = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V(s, s, s));
export class Kit {
  constructor() { this.parts = {}; this.m = new THREE.Matrix4(); this.stack = []; this.tints = null; this.occ = true; }
  in(m, fn) { this.stack.push(this.m.clone()); this.m.multiply(m); fn(this); this.m = this.stack.pop(); return this; }
  at(x, y, z, fn, rx = 0, ry = 0, rz = 0, s = 1) { return this.in(X(x, y, z, rx, ry, rz, s), fn); }
  // frame on a path: local +Z = outward (or inward with inside), +X tangential, +Y up
  on(path, s, y, off, inside, fn) { const p = path.at(s), k = inside ? -1 : 1; return this.at(p.x + p.nx * off, y, p.z + p.nz * off, fn, 0, Math.atan2(p.nx * k, p.nz * k)); }
  put(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tint = this.tints?.[mat]) {
    if (Array.isArray(g)) { for (const q of g) this.put(mat, q, x, y, z, rx, ry, rz, tint); return this; }
    const P = (this.parts[mat] ||= { p: [], n: [], c: [], i: [], o: [] }), b = P.p.length / 3;
    M.copy(this.m); if (x || y || z || rx || ry || rz) M.multiply(X(x, y, z, rx, ry, rz));
    const N = new THREE.Matrix3().getNormalMatrix(M), flip = M.determinant() < 0, T = tint || [1, 1, 1];
    for (let k = 0; k < g.p.length; k += 3) { v.set(g.p[k], g.p[k + 1], g.p[k + 2]).applyMatrix4(M); P.p.push(v.x, v.y, v.z); v.set(g.n[k], g.n[k + 1], g.n[k + 2]).applyMatrix3(N).normalize(); P.n.push(v.x, v.y, v.z); P.c.push(T[0], T[1], T[2]); }
    for (let k = 0; k < g.i.length; k += 3) { P.i.push(b + g.i[k], b + g.i[k + (flip ? 2 : 1)], b + g.i[k + (flip ? 1 : 2)]); P.o.push(this.occ ? 1 : 0); }
    return this;
  }
  thin(fn) { const o = this.occ; this.occ = false; fn(this); this.occ = o; return this; }
  pipe(mat, P, r, seg, n, closed) { return this.thin(() => this.put(mat, pipe(P, r, seg, n, closed))); }
  // rivet heads: 6-sided domes at pts [[x,y,z, nx,ny,nz],...]
  rivets(mat, pts, r = 0.011) {
    const g = raw(), a = new V(), b = new V(), n = new V();
    for (const q of pts) { n.set(q[3], q[4], q[5]); a.set(0, 1, 0); if (Math.abs(n.y) > 0.8) a.set(1, 0, 0); a.addScaledVector(n, -a.dot(n)).normalize(); b.crossVectors(n, a);
      const c = vert(g, q[0] + n.x * r * 0.65, q[1] + n.y * r * 0.65, q[2] + n.z * r * 0.65, n.x, n.y, n.z);
      for (let j = 0; j < 6; j++) { const t = TAU * j / 6, x = a.x * Math.cos(t) + b.x * Math.sin(t), y = a.y * Math.cos(t) + b.y * Math.sin(t), z = a.z * Math.cos(t) + b.z * Math.sin(t); vert(g, q[0] + x * r, q[1] + y * r, q[2] + z * r, x * 0.9 + n.x * 0.45, y * 0.9 + n.y * 0.45, z * 0.9 + n.z * 0.45); }
      for (let j = 0; j < 6; j++) g.i.push(c, c + 1 + j, c + 1 + (j + 1) % 6); }
    return this.thin(() => this.put(mat, orient_(g)));
  }
  get tris() { let t = 0; for (const k in this.parts) t += this.parts[k].i.length / 3; return t; }
  // voxel ambient occlusion baked into the tint
  bakeAO(strength = 0.72, S = 0.12) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const k in this.parts) { const p = this.parts[k].p; for (let a = 0; a < p.length; a++) { const c = a % 3; if (p[a] < lo[c]) lo[c] = p[a]; if (p[a] > hi[c]) hi[c] = p[a]; } }
    const D = lo.map((l, c) => Math.ceil((hi[c] - l) / S) + 3), G = new Uint8Array(D[0] * D[1] * D[2]);
    const idx = (x, y, z) => { const a = ((x - lo[0]) / S + 1) | 0, b = ((y - lo[1]) / S + 1) | 0, c = ((z - lo[2]) / S + 1) | 0; return a < 0 || b < 0 || c < 0 || a >= D[0] || b >= D[1] || c >= D[2] ? -1 : a + D[0] * (b + D[1] * c); };
    for (const k in this.parts) { const { p, i, o } = this.parts[k];
      for (let t = 0; t < i.length; t += 3) { if (!o[t / 3]) continue; const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
        const e = Math.max(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), Math.hypot(p[a] - p[c], p[a + 1] - p[c + 1], p[a + 2] - p[c + 2]), Math.hypot(p[c] - p[b], p[c + 1] - p[b + 1], p[c + 2] - p[b + 2])), n = Math.max(1, Math.ceil(e / (S * 0.9)));
        for (let u = 0; u <= n; u++) for (let w = 0; w <= n - u; w++) { const f = u / n, g = w / n, h = 1 - f - g, q = idx(p[a] * h + p[b] * f + p[c] * g, p[a + 1] * h + p[b + 1] * f + p[c + 1] * g, p[a + 2] * h + p[b + 2] * f + p[c + 2] * g); if (q >= 0) G[q] = 1; } } }
    const dirs = []; for (let k = 0; k < 14; k++) { const z = 0.42 + 0.58 * (k + 0.5) / 14, a = k * 2.39996, r = Math.sqrt(1 - z * z); dirs.push([r * Math.cos(a), r * Math.sin(a), z]); }
    const st = [0.05, 0.16, 0.3, 0.46, 0.66, 0.92, 1.25];
    for (const k in this.parts) { const { p, n, c } = this.parts[k];
      for (let q = 0; q < p.length; q += 3) {
        const nx = n[q], ny = n[q + 1], nz = n[q + 2], ax = Math.abs(ny) > 0.8 ? 1 : 0, ay = 1 - ax; let d = ax * nx + ay * ny, ux = ax - nx * d, uy = ay - ny * d, uz = -nz * d; const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
        const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux, ox = p[q] + nx * S * 1.45, oy = p[q + 1] + ny * S * 1.45, oz = p[q + 2] + nz * S * 1.45; let occ = 0;
        for (const [a, b, e] of dirs) { const dx = ux * a + wx * b + nx * e, dy = uy * a + wy * b + ny * e, dz = uz * a + wz * b + nz * e; for (const s of st) { const g = idx(ox + dx * s, oy + dy * s, oz + dz * s); if (g >= 0 && G[g]) { occ += 1 - s / 1.7; break; } } }
        const f = Math.pow(1 - occ / 14, 1.3) * strength + 1 - strength; c[q] *= f; c[q + 1] *= f; c[q + 2] *= f;
      } }
    return this;
  }
  build(mats, parent, name = '') {
    for (const k in this.parts) { const P = this.parts[k], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(P.c, 3)); g.setIndex(P.i);
      const m = new THREE.Mesh(g, mats[k] || mats.metal); m.name = name + k; parent.add(m); }
    return parent;
  }
}
// strokes for engraved figures: 0-9 N E S W, unit height, origin centred
const GL = { 0: [[-1, -2, 1, -2, 1, 2, -1, 2, -1, -2]], 1: [[0, -2, 0, 2, -0.7, 1.3]], 2: [[-1, 1.5, -0.5, 2, 0.6, 2, 1, 1.4, 1, 0.7, -1, -2, 1, -2]], 3: [[-1, 2, 1, 2, 0, 0.4, 1, -0.4, 1, -1.5, 0.4, -2, -1, -2]], 4: [[0.5, -2, 0.5, 2, -1, -0.8, 1, -0.8]], 5: [[1, 2, -1, 2, -1, 0.3, 0.6, 0.3, 1, -0.3, 1, -1.5, 0.4, -2, -1, -2]], 6: [[1, 2, -0.6, 1, -1, 0, -1, -2, 1, -2, 1, 0, -1, 0]], 7: [[-1, 2, 1, 2, -0.3, -2]], 8: [[-1, -2, 1, -2, 1, 2, -1, 2, -1, -2], [-1, 0, 1, 0]], 9: [[-1, -2, 0.6, -1, 1, 0, 1, 2, -1, 2, -1, 0, 1, 0]], N: [[-1, -2, -1, 2, 1, -2, 1, 2]], E: [[1, 2, -1, 2, -1, -2, 1, -2], [-1, 0, 0.6, 0]], S: [[1, 2, -1, 2, -1, 0, 1, 0, 1, -2, -1, -2]], W: [[-1, 2, -0.5, -2, 0, 0.8, 0.5, -2, 1, 2]] };
// flat text lying in the local XY plane facing +Z
export function text(str, h, w = 0.12) {
  const g = raw(), k = h / 4, adv = h * 0.72;
  [...String(str)].forEach((ch, c, A) => { for (const L of GL[ch] || []) for (let a = 0; a + 3 < L.length; a += 2) { const x0 = (c - (A.length - 1) / 2) * adv + L[a] * k * 0.9, y0 = L[a + 1] * k, x1 = (c - (A.length - 1) / 2) * adv + L[a + 2] * k * 0.9, y1 = L[a + 3] * k, l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l * h * w / 2, ny = (x1 - x0) / l * h * w / 2; quad(g, vert(g, x0 + nx, y0 + ny, 0, 0, 0, 1), vert(g, x1 + nx, y1 + ny, 0, 0, 0, 1), vert(g, x1 - nx, y1 - ny, 0, 0, 0, 1), vert(g, x0 - nx, y0 - ny, 0, 0, 0, 1)); } });
  return orient_(g);
}
