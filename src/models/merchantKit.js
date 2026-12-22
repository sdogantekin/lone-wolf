// Geometry kit for the merchant ships: per-material triangle buckets, primitives and the hull loft.
// Every primitive derives its normal from the triangle winding, so front faces always point outwards.
import * as THREE from 'three';

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const rng = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const basis = d => { const w = norm(d), u = norm(cross(Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], w)); return [u, cross(w, u), w]; };

// plan outline of a deckhouse: fb / ab = how far the front / after face bulges at the centreline
export function outline(z0, z1, w, fb = 0, ab = 0) {
  const p = [], N = 10;
  if (fb) for (let i = 0; i <= N; i++) { const s = -1 + 2 * i / N; p.push([s * w, z0 + fb * s * s]); } else p.push([-w, z0], [w, z0]);
  if (ab) for (let i = 0; i <= N; i++) { const s = 1 - 2 * i / N; p.push([s * w, z1 - ab * s * s]); } else p.push([w, z1], [-w, z1]);
  return p;
}
export const ring = (r, n = 16, cx = 0, cz = 0, rz = r) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [cx + Math.cos(a) * r, cz + Math.sin(a) * rz]; });

export class Kit {
  constructor() { this.b = {}; this.m = null; }
  bucket(mat) { return (this.b[mat] ||= { p: [], n: [], i: [] }); }
  // run fn with a local frame
  at(x, y, z, ry, fn, scale = 1, rx = 0, rz = 0) {
    const prev = this.m, e = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(scale, scale, scale));
    this.m = prev ? prev.clone().multiply(e) : e; fn(this); this.m = prev;
  }
  vert(B, p, n) {
    if (this.m) {
      const e = this.m.elements, [x, y, z] = p, [a, b, c] = n;
      p = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      n = norm([e[0] * a + e[4] * b + e[8] * c, e[1] * a + e[5] * b + e[9] * c, e[2] * a + e[6] * b + e[10] * c]);
    }
    B.p.push(p[0], p[1], p[2]); B.n.push(n[0], n[1], n[2]); return B.p.length / 3 - 1;
  }
  // convex planar polygon, counter-clockwise seen from outside
  poly(mat, pts, n) {
    const B = this.bucket(mat); if (!n) n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    else { let d = 0; for (let i = 2; i < pts.length; i++) { const c = cross(sub(pts[i - 1], pts[0]), sub(pts[i], pts[0])); d += c[0] * n[0] + c[1] * n[1] + c[2] * n[2]; } if (d < 0) pts = pts.slice().reverse(); } // an explicit normal decides the winding
    const i0 = B.p.length / 3; for (const p of pts) this.vert(B, p, n);
    for (let i = 2; i < pts.length; i++) B.i.push(i0, i0 + i - 1, i0 + i);
  }
  // smooth shaded surface through rows of points; front side = (along row) x (row to row)
  grid(mat, rows, { flip = false, closed = false } = {}) {
    const B = this.bucket(mat), R = rows.length, C = rows[0].length, N = Array.from({ length: R * C }, () => [0, 0, 0]), T = [];
    const tri = (a, b, c) => {
      if (flip) [b, c] = [c, b];
      const P = i => rows[(i / C) | 0][i % C], n = cross(sub(P(b), P(a)), sub(P(c), P(a)));
      if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-14) return;
      T.push(a, b, c); for (const i of [a, b, c]) { N[i][0] += n[0]; N[i][1] += n[1]; N[i][2] += n[2]; }
    };
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c; tri(a, a + 1, a + C + 1); tri(a, a + C + 1, a + C); }
    if (closed) for (let r = 0; r < R; r++) { const a = N[r * C], b = N[r * C + C - 1]; for (let k = 0; k < 3; k++) a[k] = b[k] = a[k] + b[k]; }
    const i0 = B.p.length / 3; for (let i = 0; i < R * C; i++) this.vert(B, rows[(i / C) | 0][i % C], norm(N[i]));
    for (const i of T) B.i.push(i0 + i);
  }
  // box centred in x and z, y = bottom; tx, tz scale the top face
  box(mat, x, y, z, sx, sy, sz, tx = 1, tz = 1) {
    const a = sx / 2, c = sz / 2, A = a * tx, C = c * tz, Y = y + sy, q = (...p) => this.poly(mat, p);
    const b = [[x - a, y, z - c], [x + a, y, z - c], [x + a, y, z + c], [x - a, y, z + c]], t = [[x - A, Y, z - C], [x + A, Y, z - C], [x + A, Y, z + C], [x - A, Y, z + C]];
    q(t[3], t[2], t[1], t[0]); q(b[0], b[1], b[2], b[3]);
    q(b[1], b[0], t[0], t[1]); q(b[3], b[2], t[2], t[3]); q(b[2], b[1], t[1], t[2]); q(b[0], b[3], t[3], t[0]);
  }
  // tapered cylinder between two points; caps: 0 none, 1 far end, 2 both
  cyl(mat, a, b, r0, r1 = r0, seg = 8, caps = 1) {
    const B = this.bucket(mat), [u, v, w] = basis(sub(b, a)), s = (r0 - r1) / (Math.hypot(...sub(b, a)) || 1), i0 = B.p.length / 3;
    const dir = i => { const t = i / seg * Math.PI * 2, c = Math.cos(t), d = Math.sin(t); return [u[0] * c + v[0] * d, u[1] * c + v[1] * d, u[2] * c + v[2] * d]; };
    const P = (o, d, r) => [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r];
    for (let i = 0; i <= seg; i++) { const d = dir(i), n = norm([d[0] + w[0] * s, d[1] + w[1] * s, d[2] + w[2] * s]); this.vert(B, P(a, d, r0), n); this.vert(B, P(b, d, r1), n); }
    for (let i = 0; i < seg; i++) { const k = i0 + i * 2; B.i.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    const idx = [...Array(seg).keys()];
    if (caps && r1 > 0) this.poly(mat, idx.map(i => P(b, dir(i), r1)), w);
    if (caps > 1) this.poly(mat, idx.map(i => P(a, dir(seg - i), r0)), w.map(q => -q));
  }
  line(mat, a, b, r = 0.035) { this.cyl(mat, a, b, r, r, 3, 0); }
  // rope with sag
  rope(mat, a, b, r = 0.035, sag = 0, n = 6) {
    if (!sag) return this.line(mat, a, b, r);
    let p = a; for (let i = 1; i <= n; i++) { const t = i / n, q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]; this.line(mat, p, q, r); p = q; }
  }
  path(mat, pts, r, seg = 6, r1 = r) { for (let i = 1; i < pts.length; i++) this.cyl(mat, pts[i - 1], pts[i], lerp(r, r1, (i - 1) / (pts.length - 1)), lerp(r, r1, i / (pts.length - 1)), seg, i === pts.length - 1 ? 1 : 0); }
  // vertical extrusion of a star-shaped plan outline [[x,z]...]; topMat null = open
  prism(mat, o, y0, y1, topMat = mat, { o1 = o, bottom = false, inward = false } = {}) {
    let A = 0; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; A += p[0] * q[1] - q[0] * p[1]; }
    const n = o.length, ord = i => (A > 0 ? (i + n) % n : (2 * n - 1 - i) % n), a = i => o[ord(i)], b = i => o1[ord(i)];
    // A > 0 : x->z turn, outward normal of edge (p->q) is (dz, -dx)
    const en = i => { const p = a(i), q = a(i + 1), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; };
    const mix = (e, f) => (e[0] * f[0] + e[1] * f[1] > 0.75 ? norm([e[0] + f[0], 0, e[1] + f[1]]) : [e[0], 0, e[1]]);
    const B = this.bucket(mat), s = inward ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const e = en(i), n0 = mix(e, en((i + n - 1) % n)).map(v => v * s), n1 = mix(e, en((i + 1) % n)).map(v => v * s), p = a(i), q = a(i + 1), P = b(i), Q = b(i + 1), k = B.p.length / 3;
      this.vert(B, [p[0], y0, p[1]], n0); this.vert(B, [q[0], y0, q[1]], n1); this.vert(B, [Q[0], y1, Q[1]], n1); this.vert(B, [P[0], y1, P[1]], n0);
      if (inward) B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else B.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
    const cap = (m, pts, y, up) => { const c = pts.reduce((r, p) => [r[0] + p[0] / n, r[1] + p[1] / n], [0, 0]), K = this.bucket(m), k = K.p.length / 3, N = [0, up ? 1 : -1, 0]; this.vert(K, [c[0], y, c[1]], N); for (let i = 0; i < n; i++) { const p = pts[ord(i)]; this.vert(K, [p[0], y, p[1]], N); } for (let i = 0; i < n; i++) { const j = k + 1 + i, l = k + 1 + (i + 1) % n; up ? K.i.push(k, l, j) : K.i.push(k, j, l); } };
    if (topMat) cap(topMat, o1, y1, true); if (bottom) cap(mat, o, y0, false);
  }
  // thin plate standing on an outline / polyline: both faces + top edge
  wall(mat, pts, y0, h, th = 0.08) {
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1], pts[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-4) continue;
      const nx = (q[1] - p[1]) / l * th / 2, nz = -(q[0] - p[0]) / l * th / 2, a = [p[0] + nx, p[1] + nz], b = [q[0] + nx, q[1] + nz], c = [q[0] - nx, q[1] - nz], d = [p[0] - nx, p[1] - nz], Y = y0 + h;
      this.poly(mat, [[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], Y, a[1]], [b[0], Y, b[1]]]);
      this.poly(mat, [[d[0], y0, d[1]], [c[0], y0, c[1]], [c[0], Y, c[1]], [d[0], Y, d[1]]]);
      this.poly(mat, [[a[0], Y, a[1]], [d[0], Y, d[1]], [c[0], Y, c[1]], [b[0], Y, b[1]]]);
    }
  }
  sphere(mat, x, y, z, r, seg = 8, ry = r) {
    const R = Math.max(4, seg >> 1), rows = []; for (let i = 0; i <= R; i++) { const a = -Math.PI / 2 + Math.PI * i / R; rows.push(Array.from({ length: seg + 1 }, (_, j) => { const t = -j / seg * Math.PI * 2; return [x + Math.cos(a) * Math.cos(t) * r, y + Math.sin(a) * ry, z + Math.cos(a) * Math.sin(t) * r]; })); }
    this.grid(mat, rows, { closed: true });
  }
  // disc or rectangle lying on a surface with outward normal n
  disc(mat, p, n, r, seg = 8) { const [u, v] = basis(n); this.poly(mat, Array.from({ length: seg }, (_, i) => { const t = i / seg * Math.PI * 2, c = Math.cos(t) * r, d = Math.sin(t) * r; return [p[0] + u[0] * c + v[0] * d, p[1] + u[1] * c + v[1] * d, p[2] + u[2] * c + v[2] * d]; }), norm(n)); }
  pane(mat, p, n, w, h) { const [u, v] = basis(n), q = (a, b) => [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b, p[2] + u[2] * a + v[2] * b]; this.poly(mat, [q(-w / 2, -h / 2), q(w / 2, -h / 2), q(w / 2, h / 2), q(-w / 2, h / 2)], norm(n)); }
  // railing along a 3D polyline
  rail(pts, { h = 1.05, bars = 3, step = 2, mat = 'metal', r = 0.03 } = {}) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(...sub(b, a)); if (l < 0.05) continue; const n = Math.max(1, Math.round(l / step));
      for (let j = 1; j <= bars; j++) this.line(mat, [a[0], a[1] + h * j / bars, a[2]], [b[0], b[1] + h * j / bars, b[2]], j === bars ? r * 1.2 : r * 0.8);
      for (let j = i === 1 ? 0 : 1; j <= n; j++) { const t = j / n, p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; this.line(mat, p, [p[0], p[1] + h, p[2]], r); }
    }
  }
  get tris() { return Object.values(this.b).reduce((s, b) => s + b.i.length / 3, 0); }
  build(materials, group = new THREE.Group()) {
    for (const [name, b] of Object.entries(this.b)) {
      if (!b.i.length) continue; if (!materials[name]) throw new Error('no material ' + name);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setIndex(b.i);
      const m = new THREE.Mesh(g, materials[name]); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m);
    }
    return group;
  }
}

// Lofted hull. s: L length, B beam, T draft, D depth (keel to main deck amidships), sheerF, sheerA, top (height of the bow above the deck, used for the stem),
// rake (stem rake, m per m), forefoot, stern 'counter'|'cruiser', overhang, entrance / run (fractions of L), full (bow fullness), R bilge radius
export function makeHull(k, s) {
  s = { sheerF: 2, sheerA: 1, rake: 0.12, forefoot: 3, stern: 'counter', overhang: 6, entrance: 0.24, run: 0.28, full: 1, R: 1.8, top: 2.4, ...s };
  const { L, B, T, D } = s, H = { ...s }, half = B / 2, fb = D - T, yk = s.stern === 'counter' ? -0.12 * T : -T * 0.6, yTopF = fb + s.sheerF + s.top, yTopA = fb + s.sheerA + s.top * 0.4;
  const deck = H.deck = t => fb + (t < 0.5 ? s.sheerF * Math.pow(1 - t * 2, 2.2) : s.sheerA * Math.pow(t * 2 - 1, 2.2));
  const zf = y => -L / 2 + s.rake * (yTopF - y) + s.forefoot * Math.pow(clamp((-T * 0.35 - y) / (T * 0.65)), 2);
  const qa = y => clamp((y - yk) / (yTopA - yk)), za = y => L / 2 - s.overhang * Math.pow(1 - qa(y), s.stern === 'counter' ? 2.6 : 2.2);
  H.zf = zf; H.za = za;
  const zOf = H.zOf = (t, y) => { let z = -L / 2 + L * t; const a = clamp(1 - t / 0.2), b = clamp(1 - (1 - t) / 0.18); if (a) z += (zf(y) + L / 2) * a * a; if (b) z += (za(y) - L / 2) * b * b; return z; };
  const hb = H.hb = (z, y) => {
    const u = clamp((y + T) / (T + yTopF)), q = qa(y);
    const sB = clamp((z - zf(y)) / (L * s.entrance * lerp(1.15, 0.78, u))), fB = 1 - Math.pow(1 - sB, lerp(1.45, 2.3, u) * s.full);
    const sA = clamp((za(y) - z) / lerp(L * s.run, B * 0.95, Math.sqrt(q))), e = 1 - sA, fA = lerp(1 - Math.pow(e, 1.7), Math.sqrt(Math.max(0, 1 - e * e)), q);
    const f = fB * fA, flat = (1 - s.R / half) * f, R = lerp(Math.max(T * 1.1, s.R), s.R, Math.pow(f, 1.5)), g = 1 - clamp((y + T) / R);
    return half * f * (flat + (1 - flat) * Math.sqrt(1 - g * g));
  };
  const P = H.P = (t, y, side = 1) => { const z = zOf(t, y); return [side * hb(z, y), y, z]; };
  H.t = z => clamp((z + L / 2) / L); H.y = z => deck(H.t(z)); H.w = (z, h = 0) => hb(z, H.y(z) + h);
  const N = Math.round(clamp(L / 2.6, 30, 56)), ts = Array.from({ length: N + 1 }, (_, i) => { const x = i / N; return lerp(x, 0.5 - 0.5 * Math.cos(Math.PI * x), 0.82); });
  const range = (a, b) => [a, ...ts.filter(t => t > a + 0.004 && t < b - 0.004), b];
  const V = [0, 0.03, 0.08, 0.15, 0.24, 0.35, 0.46, 0.55, 0.63, 0.71, 0.79, 0.87, 0.94, 1];
  H.shell = () => { for (const sd of [1, -1]) k.grid('hull', [ts.map(t => [0, -T, zOf(t, -T)]), ...V.map(v => ts.map(t => P(t, -T + v * (deck(t) + T), sd)))], { flip: sd > 0 }); };
  const edge = H.edge = (a, b, side, h = 0, inset = 0) => range(a, b).map(t => { const p = P(t, deck(t) + h, side); p[0] = side * Math.max(0, Math.abs(p[0]) - inset); return p; });
  H.deckSurf = (a, b, h = 0, mat = 'deck', camber = 0.18) => { const X = [-1, -0.5, 0, 0.5, 1]; k.grid(mat, range(a, b).map(t => { const p = P(t, deck(t) + h); return X.map(x => [x * p[0], p[1] + camber * (1 - x * x), p[2]]); }), { flip: true }); };
  // side plating carried up from the deck between two stations (island or bulwark)
  H.side = (a, b, h0, h1, mat = 'hull', inset = 0, inner = false) => { const n = inner ? 1 : 3; for (const sd of [1, -1]) k.grid(mat, Array.from({ length: n + 1 }, (_, j) => range(a, b).map(t => { const p = P(t, deck(t) + lerp(h0, h1, j / n), sd); p[0] = sd * Math.max(0, Math.abs(p[0]) - inset); return p; })), { flip: (sd > 0) !== inner }); };
  H.bulwark = (a, b, h0, h, mat = 'hull') => {
    H.side(a, b, h0, h0 + h, mat); H.side(a, b, h0, h0 + h, mat, 0.12, true);
    for (const sd of [1, -1]) { const o = edge(a, b, sd, h0 + h, -0.05), i = edge(a, b, sd, h0 + h, 0.2); k.grid('wood', [o, i], { flip: sd > 0 }); for (const p of i) if (Math.abs(p[0]) > 1 && h > 0.7) k.line('metal', [p[0] + sd * 0.1, p[1] - 0.05, p[2]], [p[0] - sd * 0.55, p[1] - h, p[2]], 0.05); }
  };
  H.bulkhead = (t, h0, h1, dir, mat = 'upper') => { const y = deck(t), p = [P(t, y + h0, -1), P(t, y + h0, 1), P(t, y + h1, 1), P(t, y + h1, -1)]; k.poly(mat, dir > 0 ? p : p.reverse()); };
  // raised island: side plating, bulkheads at interior ends, deck
  H.island = (a, b, h, mat = 'hull', deckMat = 'deck') => { H.side(a, b, 0, h, mat); if (a > 0) H.bulkhead(a, -0.1, h, -1); if (b < 1) H.bulkhead(b, -0.1, h, 1); H.deckSurf(a, b, h, deckMat); };
  H.strake = (a, b, h, r = 0.09, mat = 'hull') => { for (const sd of [1, -1]) k.path(mat, edge(a, b, sd, h), r, 5); };
  H.rail = (a, b, h, o) => { for (const sd of [1, -1]) k.rail(edge(a, b, sd, h, 0.15), o); };
  H.normal = (z, y) => { const e = 0.2, dx = (hb(z + e, y) - hb(z - e, y)) / (2 * e), dy = (hb(z, y + e) - hb(z, y - e)) / (2 * e); return norm([1, -dy, -dx]); };
  return H;
}
