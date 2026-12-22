// Analytic coast height fields. No DOM and no three.js here: the simulation and node tools import this file too.
// heightAt(x,z): metres, negative = depth. shoreAt(x,z): approximate signed distance to the shoreline, + inland.

export function prng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const P = new Uint8Array(512), V = new Float32Array(512);
{ const r = prng(1939); const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) { P[i] = p[i & 255]; V[i] = P[i] / 127.5 - 1; } }

let nx = 0, nz = 0; // derivatives of the last noise() call
function noise(x, z) { // value noise, -1..1
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, X = ix & 255, Z = iz & 255;
  const a = V[P[X] + Z], b = V[P[X + 1] + Z], c = V[P[X] + Z + 1], d = V[P[X + 1] + Z + 1];
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  nx = 30 * fx * fx * (fx * (fx - 2) + 1) * (k1 + k4 * v); nz = 30 * fz * fz * (fz * (fz - 2) + 1) * (k2 + k4 * u);
  return a + k1 * u + k2 * v + k4 * u * v;
}
function fbm(x, z, o) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, z); a *= 0.5; const t = 1.6 * x - 1.2 * z + 17.3; z = 1.2 * x + 1.6 * z + 5.1; x = t; } return s; }
// Slope-damped fbm: octaves fade on steep ground, which leaves smooth valleys and crisp ridges. About -1..1.
function eroded(x, z, o) {
  let s = 0, a = 0.5, dx = 0, dz = 0;
  for (let i = 0; i < o; i++) { const n = noise(x, z); dx += nx * 0.55; dz += nz * 0.55; s += (a * n) / (1 + dx * dx + dz * dz); a *= 0.5; const t = 1.6 * x - 1.2 * z + 3.7; z = 1.2 * x + 1.6 * z + 9.2; x = t; }
  return s * 1.5;
}
const ridge = (x, z, o) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, z)); n *= n; s += a * n * w; w = Math.min(1, n * 1.4); a *= 0.48; const t = 1.6 * x - 1.2 * z + 11.9; z = 1.2 * x + 1.6 * z + 2.3; x = t; } return s; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
const ellipse = (x, z, a, b) => { // first-order distance to the ellipse, + outside
  const e = Math.sqrt((x / a) ** 2 + (z / b) ** 2); if (e < 0.05) return -b;
  return ((e - 1) * e) / Math.sqrt((x / (a * a)) ** 2 + (z / (b * b)) ** 2);
};
const box = (x, z, cx, cz, hx, hz) => { const a = Math.abs(x - cx) - hx, b = Math.abs(z - cz) - hz; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); };

/* ---------------- Scapa Flow ---------------- */
function scapaShore(x, z) {
  const el = ellipse(x, z, 3200, 2500);
  if (el < -400) return el - 170;
  const wob = 45 * noise(x / 210, z / 210) + 14 * noise(x / 60 + 9, z / 60);
  const big = Math.max(0, fbm(x / 1500 + 4.2, z / 1500 + 1.7, 2) + 0.28) * 1100;
  const flow = el - 235 - big - wob;
  const chan = Math.abs(z - 800) - 372 - 90 * noise(x / 500, 3.3) * ss(5200, 3000, x) - wob * 0.45 - Math.max(0, x - 5000) * 0.35;
  const dc = x > 2300 ? chan : 1e5;
  const east = 6150 + 420 * noise(z / 900 + 7, 1.5) - x + wob;
  return Math.min(flow, dc, east);
}
function scapa(x, z) {
  const d = scapaShore(x, z), r = Math.hypot(x, z);
  if (d <= 0) {
    const ch = ss(3300, 3700, x) * ss(6600, 5600, x) * ss(620, 400, Math.abs(z - 800));
    const D = (40.2 + 4.2 * noise(x / 800, z / 800)) * (1 - ch) + (18.6 + noise(x / 200, z / 200)) * ch;
    return -D * ss(0, 150, -d);
  }
  const cliff = ss(-0.25, 0.25, noise(x / 620 + 31, z / 620)) * ss(500, 900, Math.abs(z - 800) + Math.max(0, 3000 - x));
  let hills = 20 + 100 * Math.max(0, 0.42 + eroded(x / 1300 + 2.2, z / 1300 + 8, 5))
    + 400 * gauss(x, z, -6100, 4300, 1900) * (0.75 + 0.5 * eroded(x / 1500, z / 1500, 5))   // Hoy
    + 190 * gauss(x, z, -2300, -5600, 1900) * (0.8 + 0.4 * eroded(x / 1200 + 5, z / 1200, 4)) // Orphir
    + 70 * gauss(x, z, 2600, -4600, 1300);
  hills *= ss(0, 1000, d) * 0.85 + 0.15 * ss(0, 160, d);
  const lip = Math.min(d * 0.055, 2.6) + cliff * (17 + 9 * noise(x / 90, z / 90)) * ss(0, 26, d);
  const h = lip + hills + 0.5 * noise(x / 23, z / 23) * ss(10, 60, d);
  return h * ss(9000, 7700, r) - 14 * ss(8300, 9000, r);
}

/* ---------------- New York ---------------- */
export const MANHATTAN = { x: -4950, z: -7050, ax: 0.2425, az: -0.9701, length: 4300, half: 640 }; // Battery, unit axis up the avenues
function newyorkShore(x, z) {
  const wob = 55 * noise(x / 900 + 2, 0.5) + 14 * noise(x / 170, z / 170);
  if (z > -2900) return -(z + 3400) + wob;
  let d = -(z + 3400) + wob + 60 * Math.exp(-(((x + 900) / 1500) ** 2));
  const hx = 640 + 1100 * ss(-4600, -7000, z), harbour = box(x, z, -4750, -8300, hx, 5200) + wob * 0.8;
  d = Math.min(d, harbour);
  const mx = x - MANHATTAN.x, mz = z - MANHATTAN.z, u = mx * MANHATTAN.ax + mz * MANHATTAN.az, v = -mx * MANHATTAN.az + mz * MANHATTAN.ax;
  const taper = MANHATTAN.half * (0.45 + 0.55 * ss(0, 900, u));
  d = Math.max(d, Math.min(taper - Math.abs(v), u, MANHATTAN.length - u) + 6 * noise(x / 120, z / 120), 95 - Math.hypot(x + 5750, z + 6350)); // + Bedloe's Island
  return Math.min(d, 11600 - Math.abs(x) + wob * 3, z + 13000);
}
function newyork(x, z) {
  const d = newyorkShore(x, z);
  if (d <= 0) {
    if (z < -3450) return -14 * ss(0, 120, -d);
    return -(26.5 * ss(0, 250, -d) + 0.0036 * Math.max(0, Math.min(z, 9000) + 3000) + 1.2 * noise(x / 500, z / 500) * ss(300, 600, -d));
  }
  const dune = 1.6 * ss(40, 75, d) * ss(130, 85, d) * (0.6 + 0.4 * noise(x / 40, z / 40));
  const hills = (7 + 7 * noise(x / 1500, z / 1500)) * ss(100, 1500, d) + 48 * gauss(x, z, -7600, -5600, 1500) * ss(0, 700, d) + 26 * gauss(x, z, 1500, -7800, 3000) * ss(0, 900, d);
  return Math.min(d * 0.05, 3.2) + dune + hills;
}

/* ---------------- Wewak ---------------- */
const ISLES = [ // x, z, radius, peak
  [-2700, -3050, 1000, 150], [2780, -2980, 930, 120], [-4250, -1500, 330, 34], [4500, -1100, 380, 40], [-5700, -4700, 1050, 330], [4300, -5400, 650, 210], [1500, -3850, 210, 20], [-1330, -4550, 190, 16],
];
let isleH = 0;
function wewakShore(x, z) {
  const el = ellipse(x, z, 3000, 2100); isleH = 0;
  if (el < -300) return el - 185;
  const wob = 42 * noise(x / 260, z / 260) + 12 * noise(x / 70, z / 70 + 4);
  const near = Math.exp(-(((x - 400) / 550) ** 2)), ax = Math.abs(x);
  let d = z - (2400 - 850 * ss(3300, 4700, ax) + 1300 * ss(5800, 9800, ax) + (1 - near) * (110 + 260 * noise(x / 1300 + 3.1, 0.7))) + wob * (1 - near * 0.8);
  if (z < 900) for (const [ix, iz, R, pk] of ISLES) {
    const dx = x - ix, dz = z - iz, r = Math.hypot(dx, dz); if (r > R * 1.9 + 400) continue;
    const di = R * (1 + 0.3 * noise(dx / (R * 0.75) + ix, dz / (R * 0.75))) - r * (1 + 0.25 * Math.abs(dz) / (r + 1)) + wob;
    if (di > d) { d = di; isleH = pk; }
  }
  const chan = z < -1500 && z > -6400 ? Math.abs(x) - 785 : 1e5;
  return Math.min(d, el - 185, chan, 10050 - ax + wob * 3, 13800 - z);
}
function wewak(x, z) {
  const d = wewakShore(x, z), pk = isleH;
  if (d <= 0) {
    const s = -d, reef = 2.1 + 1.3 * noise(x / 45, z / 45) - 1.3 * Math.exp(-(((s - 74) / 11) ** 2)) * ss(-0.1, 0.3, noise(x / 240 + 5, z / 240));
    const D = 58 + 9 * noise(x / 900, z / 900);
    return -(Math.max(0.3, reef) * ss(0, 45, s) + (D - 3) * ss(84, 182, s)) - (s > 182 ? 0.6 : 0);
  }
  const beach = Math.min(d * 0.07, 2.4);
  if (pk) return beach + pk * ss(20, 620, d) * (0.62 + 0.6 * eroded(x / 520, z / 520, 4)) + 3 * ss(30, 90, d);
  const g = z - 2450;
  const m = ridge(x / 3100 + 0.4, z / 2300 + 1.1, 6);
  const h = 34 * ss(250, 1300, g) * (0.7 + 0.9 * eroded(x / 900, z / 900, 4)) + 190 * ss(1100, 3000, g) * Math.pow(ridge(x / 1900 + 7, z / 1700, 5), 1.7) * (0.35 + 0.9 * ss(-0.5, 0.5, noise(x / 2600 + 3, 0.7)))
    + 2250 * ss(3300, 7600, g) * (0.12 + Math.min(0.62, Math.pow(m, 1.25))) * ss(10000, 8000, Math.abs(x)) * (0.72 + 0.4 * noise(x / 3600 + 1.7, 2.2));
  return beach + 2 * ss(60, 300, d) + Math.max(0, h) * ss(40, 700, d) * ss(13900, 12200, z);
}

export const COASTS = {
  scapa: { heightAt: scapa, shoreAt: scapaShore, domain: { cx: 0, cz: 0, size: 18432 }, minCell: 18, play: 2600 },
  newyork: { heightAt: newyork, shoreAt: newyorkShore, domain: { cx: 0, cz: -7000, size: 24576 }, minCell: 24, play: 3000 },
  wewak: { heightAt: wewak, shoreAt: wewakShore, domain: { cx: 0, cz: 3700, size: 20480 }, minCell: 20, play: 2300 },
};

// Marching squares on a coarse grid, then Douglas-Peucker until the whole chart has <= maxPoints vertices.
export function buildOutline(id, maxPoints = 380, n = 224) {
  const { heightAt, domain: { cx, cz, size } } = COASTS[id], s = size / n, x0 = cx - size / 2, z0 = cz - size / 2, m = n + 1;
  const H = new Float32Array(m * m).fill(-1);
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) H[j * m + i] = heightAt(x0 + i * s, z0 + j * s) || -1e-3;
  const next = new Map(), pts = new Map();
  const cut = (i, j, k, l) => { // crossing on the grid edge (i,j)-(k,l)
    const key = Math.min(j * m + i, l * m + k) * 2 + (j === l ? 0 : 1);
    if (!pts.has(key)) { const a = H[j * m + i], b = H[l * m + k], t = a / (a - b); pts.set(key, [Math.round(x0 + (i + (k - i) * t) * s), Math.round(z0 + (j + (l - j) * t) * s)]); }
    return key;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = H[j * m + i] > 0, b = H[j * m + i + 1] > 0, c = H[(j + 1) * m + i + 1] > 0, d = H[(j + 1) * m + i] > 0;
    if (a === b && b === c && c === d) continue;
    // walk the cell corners in order; every water->land crossing links to the following land->water crossing
    const C = [[i, j, a], [i + 1, j, b], [i + 1, j + 1, c], [i, j + 1, d]];
    for (let k = 0; k < 4; k++) {
      const p = C[k], q = C[(k + 1) & 3]; if (p[2] || !q[2]) continue;
      for (let e = 1; e < 4; e++) { const u = C[(k + e) & 3], v = C[(k + e + 1) & 3]; if (u[2] && !v[2]) { next.set(cut(p[0], p[1], q[0], q[1]), cut(u[0], u[1], v[0], v[1])); break; } }
    }
  }
  const loops = [];
  while (next.size) { const start = next.keys().next().value, loop = []; let k = start; while (next.has(k)) { loop.push(pts.get(k)); const q = next.get(k); next.delete(k); k = q; } if (loop.length > 3) loops.push(loop); }
  const rdp = (L, tol) => {
    let far = 0, fd = -1; L.forEach((p, i) => { const q = Math.hypot(p[0] - L[0][0], p[1] - L[0][1]); if (q > fd) { fd = q; far = i; } });
    const C = [...L, L[0]], keep = new Uint8Array(C.length); keep[0] = keep[far] = 1;
    const st = [[0, far], [far, C.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let mi = -1, md = tol; const [ax, az] = C[a], dx = C[b][0] - ax, dz = C[b][1] - az, l = Math.hypot(dx, dz) || 1; for (let i = a + 1; i < b; i++) { const q = Math.abs((C[i][0] - ax) * dz - (C[i][1] - az) * dx) / l; if (q > md) { md = q; mi = i; } } if (mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    return L.filter((_, i) => keep[i]);
  };
  for (let tol = 8; ; tol *= 1.3) { const out = loops.map(l => rdp(l, tol)).filter(l => l.length > 2); if (out.reduce((a, l) => a + l.length, 0) <= maxPoints) return out; }
}
