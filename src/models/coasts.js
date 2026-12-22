// Scenario coasts: Scapa Flow 1939, New York 1942, Wewak 1943. Height fields live in coastHeights.js (DOM-free).
import * as THREE from 'three';
import { COASTS, MANHATTAN, buildOutline, prng } from './coastHeights.js';
import { buildTerrain, terrainMaterial, shallowMaterial } from './coastTerrain.js';
import { Batch, place, propsMaterial, lampPoints, crownGeometry, palmGeometry, foliageMaterial } from './coastProps.js';

const PLAIN = [0, 0, 0], RUST = [0, 0, 4], lit = p => [0, p, 3];

/* ---------------- Scapa Flow ---------------- */
function wreck(b, x, z, ry, L, B, { list = 0, trim = 0, sink = 0, masts = true, funnel = true } = {}) {
  // hull loft: stations bow (-z) to stern, origin on the waterline
  b.at(place(x, -sink, z, ry, trim, list));
  const N = 14, half = t => B / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1.04), t < 0.5 ? 3.2 : 4.5)), 0.6), sheer = t => 5.2 + 2.6 * Math.pow(Math.abs(t - 0.52) * 2, 2.4), grey = 0x3b3632;
  for (let i = 0; i < N; i++) {
    const a = i / N, c = (i + 1) / N, za = (a - 0.5) * L, zc = (c - 0.5) * L, wa = half(a), wc = half(c), ya = sheer(a), yc = sheer(c);
    b.quad([wa, ya, za], [wa * 0.9, -6, za], [wc * 0.9, -6, zc], [wc, yc, zc], grey, RUST); b.quad([-wa, ya, za], [-wc, yc, zc], [-wc * 0.9, -6, zc], [-wa * 0.9, -6, za], grey, RUST);
    b.quad([-wa, ya - 0.9, za], [wa, ya - 0.9, za], [wc, yc - 0.9, zc], [-wc, yc - 0.9, zc], 0x2a2420, RUST);
    b.quad([-wa, ya - 0.9, za], [-wc, yc - 0.9, zc], [wc, yc - 0.9, zc], [wa, ya - 0.9, za], 0x2a2420, RUST);
  }
  for (const [t, k] of [[0, -1], [1, 1]]) { const w = half(t) || 0.1, y = sheer(t), z = (t - 0.5) * L; b.quad([-w * k, y, z], [-w * 0.9 * k, -6, z], [w * 0.9 * k, -6, z], [w * k, y, z], grey, RUST); }
  b.box(0, 5, L * 0.02, B * 0.72, 2.6, L * 0.2, 0, 0x4a423a, RUST); b.box(0, 7.6, -L * 0.03, B * 0.6, 2.5, L * 0.07, 0, 0x4a423a, RUST); b.box(0, 5.5, L * 0.38, B * 0.5, 2.3, L * 0.09, 0, 0x4a423a, RUST);
  for (const k of [-0.27, -0.14, 0.2, 0.29]) b.box(0, 4.6, L * k, B * 0.4, 1.3, L * 0.07, 0, 0x37302a, RUST);
  if (funnel) b.tube(0, 7.5, L * 0.045, 1.5, 1.4, 8, 10, 0x40332a, RUST);
  if (masts) for (const [k, h, t] of [[-0.21, 19, 0.03], [0.25, 15, -0.12]]) { b.beam([0, 5, L * k], [t * h, h + 5, L * k + h * 0.06], 0.5, 0x3a2f28, RUST); b.beam([0, 7, L * k], [B * 0.55, 11.5, L * k - 9], 0.32, 0x3a2f28, RUST); b.beam([0, 7, L * k], [-B * 0.3, 12.5, L * k + 9], 0.32, 0x3a2f28, RUST); }
  b.m = null;
}
function scapaProps(b, lamps, rnd, H, D) {
  const obstacles = [];
  const croft = (x, z, ry, k = 1) => {
    const y = H(x, z) - 0.7, w = (9 + rnd() * 6) * k, d = 5.4 * k, h = 3.4 * k, white = rnd() < 0.35, wall = white ? 0x9a978e : 0x4c463d, r = rnd() < 0.5 ? 0x24262a : 0x3c3426;
    b.box(x, y, z, w, h, d, ry, wall, [rnd(), rnd() < 0.3 ? 0.10 : 0, 2]); b.roof(x, y + h, z, w + 0.5, 2.6 * k, d + 0.6, ry, r);
    const c = Math.cos(ry), s = Math.sin(ry); for (const e of [-1, 1]) b.box(x + c * e * w * 0.44, y + h + 1.4 * k, z - s * e * w * 0.44, 1, 2.3 * k, 1, ry, wall);
    if (rnd() < 0.7) { const bx = x + s * 14 + c * 6, bz = z + c * 14 - s * 6, bw = 12 + rnd() * 8; b.box(bx, H(bx, bz) - 0.8, bz, bw, 3.2, 5.5, ry + 1.57, 0x453f37); b.roof(bx, H(bx, bz) + 2.4, bz, bw + 0.4, 2.3, 6, ry + 1.57, 0x2b2a28); }
  };
  for (let n = 0, t = 0; n < 62 && t < 9000; t++) {
    const a = rnd() * 6.2832, r = 2700 + rnd() * 3000, x = Math.cos(a) * r, z = Math.sin(a) * r, d = D(x, z); if (d < 70 || d > 900) continue;
    const y = H(x, z); if (y > 75 || y < 3 || Math.abs(H(x + 12, z) - y) > 3.5 || Math.abs(H(x, z + 12) - y) > 3.5) continue;
    n++; croft(x, z, rnd() * 3.14);
  }
  // St Mary's: a few houses in a row on the north side of the sound
  for (let i = 0; i < 9; i++) { let x = 2950 + i * 34, z = 560; while (D(x, z) < 45 && z > -400) z -= 8; croft(x, z, 0.12, 1.25); }
  // Lyness: oil tanks, sheds and the pier on the west shore
  let px = -3000; const pz = 60; while (D(px, pz) < 0 && px > -6000) px -= 4;
  const wx = px;
  for (let i = 0; i < 12; i++) { const x = wx - 110 - (i % 3) * 62, z = pz - 250 + Math.floor(i / 3) * 62, y = H(x, z) - 1.5; b.tube(x, y, z, 18, 18, 14.5, 22, i % 4 ? 0x4a4d48 : 0x5a5d58); b.tube(x, y + 14.5, z, 18.2, 1, 2.2, 22, 0x3c3e3b, PLAIN, false); b.beam([x + 18, y, z], [x + 13, y + 15, z + 13], 0.7, 0x2c2c2a); }
  for (let i = 0; i < 6; i++) { const x = wx - 60 - (i % 2) * 34, z = pz + 60 + i * 26, y = H(x, z) - 1; b.box(x, y, z, 26, 6, 13, 0, 0x4e453b, [i, 0.05, 2]); b.roof(x, y + 6, z, 27, 3.6, 14, 0, 0x2a2826); }
  b.box(wx - 45, H(wx - 45, pz + 28) - 1, pz + 28, 14, 13, 14, 0, 0x575248, [3, 0.12, 2]); // naval HQ block
  for (const e of [-3.4, 3.4]) b.box(wx + 72, 3.0, pz + e, 164, 0.7, 0.5, 0, 0x3a3128); b.box(wx + 70, 3.1, pz, 168, 0.45, 7, 0, 0x4c4234);
  for (let i = 0; i < 15; i++) for (const e of [-3, 3]) b.tube(wx - 6 + i * 11.3, -9, pz + e, 0.45, 0.45, 13.4, 6, 0x2b241c);
  b.box(wx + 120, 3.5, pz - 0.5, 8, 3.2, 4.5, 0, 0x4a4136); b.beam([wx + 138, 3.5, pz], [wx + 138, 12, pz], 0.7, 0x35332f); b.beam([wx + 138, 11.5, pz], [wx + 150, 17, pz], 0.5, 0x35332f);
  obstacles.push({ x: wx + 72, z: pz, r: 88 });
  lamps.push({ x: wx + 150, y: 6.5, z: pz, color: 0xff3a20, size: 0.7, power: 0.8 }, { x: wx - 40, y: H(wx - 40, pz) + 6, z: pz + 8, color: 0xffa050, size: 0.8, power: 0.6 });
  // blockships at both edges of Kirk Sound
  for (const [x, z, ry, L, B, o] of [
    [3760, 500, 1.35, 96, 13.5, { list: 0.24, trim: 0.035, sink: 2.2 }], [3905, 1092, 1.75, 84, 12, { list: -0.15, trim: -0.05, sink: 2.8, funnel: false }],
    [4210, 512, 1.86, 78, 11.5, { list: -0.42, trim: 0.05, sink: 2.6 }], [4330, 1098, 1.25, 104, 14, { list: 0.1, trim: 0.06, sink: 3.2 }], [4660, 505, 1.2, 70, 11, { list: 0.55, sink: 3.4, masts: false, funnel: false }]]) {
    wreck(b, x, z, ry, L, B, o); for (const k of [-0.32, 0, 0.32]) obstacles.push({ x: x + Math.sin(ry) * L * k, z: z + Math.cos(ry) * L * k, r: L * 0.2 });
  }
  // boom buoys guard the entrance; a gap is left mid-channel
  for (let i = 0; i < 26; i++) { const e = i < 13 ? -1 : 1, k = i % 13, x = 3240 + Math.sin(k * 0.9) * 5, z = 800 + e * (232 + k * 15); if (H(x, z) > -2) continue; b.at(place(x, 0.1, z, rnd() * 6, rnd() * 0.3 - 0.15, rnd() * 0.3 - 0.15)); b.tube(0, -0.9, 0, 1.15, 1.15, 1.7, 9, 0x4a2a1c, RUST); b.tube(0, 0.8, 0, 1.15, 0.3, 0.8, 9, 0x6a3a22, PLAIN); b.m = null; }
  for (const e of [-1, 1]) { const z = 800 + e * 226; b.tube(3240, -1, z, 1.6, 1.3, 3, 10, 0x5a2a1a, RUST); b.beam([3240, 2, z], [3240, 5, z], 0.35, 0x444444); lamps.push({ x: 3240, y: 5.2, z, color: e < 0 ? 0xff3010 : 0x30ff70, size: 0.6, power: 0.7, blink: 4 }); }
  return obstacles;
}

/* ---------------- New York ---------------- */
function newyorkProps(b, lamps, rnd, H, D) {
  const lit = p => [0, p * 0.45, 3], S = 1.2; // slight vertical and plan exaggeration keeps the skyline readable at 8-10 km
  const M = MANHATTAN, ry = Math.atan2(M.ax, M.az) + Math.PI, at = (u, v) => [M.x + M.ax * u - M.az * v, M.z + M.az * u + M.ax * v];
  const STONE = [0x6f6759, 0x7d7466, 0x5d5348, 0x6a4f40, 0x59402f, 0x857c6c, 0x4e4943], taken = [];
  const w = (f = 0.42) => [rnd(), f * 0.75, 1];
  // stacked tower: tiers [width, depth, top height] in metres
  const tower = (u, v, col, tiers, f = 0.42) => { const [x, z] = at(u, v), g = H(x, z) - 2; let y = 0; const win = w(f); for (const [a, c, h] of tiers) { b.box(x, g + y * S, z, a * S, (h - y) * S, c * S, ry, col, win, 0x2c2a27); y = h; } taken.push([u, v, tiers[0][0] * S * 0.62 + 14]); return [x, g + y * S, z]; };
  const beacon = (p, h, color = 0xff2a14, power = 1.6, blink = 0) => lamps.push({ x: p[0], y: p[1] + h * S, z: p[2], color, size: 5, power, blink });
  let p;
  // Midtown
  p = tower(2060, 40, 0x8a8478, [[129, 57, 25], [105, 50, 80], [80, 46, 110], [56, 41, 298], [44, 36, 320]], 0.5); // Empire State
  b.box(p[0], p[1], p[2], 22 * S, 14 * S, 22 * S, ry, 0xb8b0a0, lit(0.5)); b.tube(p[0], p[1] + 14 * S, p[2], 6.5 * S, 5 * S, 38 * S, 10, 0xd8d0c0, lit(0.75)); b.tube(p[0], p[1] + 52 * S, p[2], 5 * S, 0.6 * S, 9 * S, 10, 0xd0c8b8, lit(0.9)); beacon(p, 62);
  p = tower(2560, -330, 0x8d8a86, [[60, 61, 60], [46, 46, 110], [33, 33, 238]], 0.46); // Chrysler: stepped arches then the needle
  for (const [k, a, h] of [[0, 31, 13], [13, 25, 12], [25, 19, 11], [36, 13, 10], [46, 7.5, 9]]) { b.box(p[0], p[1] + k * S, p[2], a * S, h * S, a * S, ry, 0xb9bcc0, lit(0.35)); for (const e of [-1, 1]) for (const g of [0, 1]) { const c = Math.cos(ry + g * 1.5708), s = Math.sin(ry + g * 1.5708), o = a * 0.52 * S * e; lamps.push({ x: p[0] + s * o, y: p[1] + (k + h * 0.55) * S, z: p[2] + c * o, color: 0xffe2b0, size: 3.2, power: 0.7 }); } }
  b.roof(p[0], p[1] + 55 * S, p[2], 5 * S, 27 * S, 5 * S, ry, 0xc8ccd0, 0, lit(0.3)); beacon(p, 82, 0xffe0c0, 0.7);
  p = tower(2960, 130, 0x96907f, [[100, 58, 60], [100, 36, 185], [88, 30, 235], [70, 26, 259]], 0.55); beacon(p, 3); // 30 Rock slab, broad side to the avenues
  lamps.push({ x: p[0], y: p[1] - 8 * S, z: p[2] + 20 * S, color: 0xff4030, size: 7, power: 1.2 });
  tower(3060, 330, 0x8b8576, [[60, 55, 30], [46, 40, 156]]); tower(2880, 300, 0x8b8576, [[58, 60, 40], [55, 26, 125]]);
  p = tower(2440, 120, 0x7c705f, [[60, 60, 80], [36, 36, 165], [26, 28, 212]]); beacon(p, 2, 0xffa050, 0.8); // 500 Fifth
  tower(2480, -190, 0x7a6a50, [[70, 60, 90], [55, 38, 170], [50, 22, 207]]); tower(2440, -110, 0x857a69, [[70, 60, 100], [45, 45, 180]]); // Chanin, Lincoln
  b.roof(...tower(2445, -40, 0x857a69, [[45, 45, 120], [38, 38, 180]]), 38 * S, 25 * S, 38 * S, ry, 0x37564a, 0.3);
  p = tower(1690, 90, 0x9a968a, [[62, 62, 55], [25, 28, 165]], 0.3); b.roof(p[0], p[1], p[2], 26 * S, 38 * S, 28 * S, ry, 0xb0a898, 0, lit(0.35)); beacon(p, 42, 0xffd890, 2); // Met Life
  p = tower(1770, 0, 0x8a8272, [[80, 60, 60], [44, 44, 145]]); b.roof(p[0], p[1], p[2], 44 * S, 40 * S, 44 * S, ry, 0x8a7238, 0, lit(0.4)); // New York Life
  for (const e of [-1, 1]) { p = tower(2850, -250 + e * 24, 0x8f8a7e, [[55, 48, 90], [30, 30, 178]]); b.tube(p[0], p[1], p[2], 10 * S, 3 * S, 13 * S, 8, 0x5a7a66, lit(0.3)); } // Waldorf twin towers
  p = tower(2890, -380, 0x6d4a34, [[40, 40, 60], [27, 27, 183]]); b.tube(p[0], p[1], p[2], 11 * S, 7 * S, 12 * S, 8, 0xc09050, lit(1.1)); // RCA / GE crown
  tower(2530, -560, 0x9a9484, [[60, 40, 60], [40, 28, 145]]); tower(2420, 590, 0x3f6a5c, [[70, 60, 50], [58, 35, 145]]); tower(2230, 520, 0x6a4a36, [[80, 60, 60], [55, 45, 100], [35, 35, 146]]);
  p = tower(2500, 400, 0x7a7466, [[60, 60, 70], [36, 36, 112]]); b.tube(p[0], p[1], p[2], 4 * S, 4 * S, 9 * S, 8, 0xffd9a0, lit(2.2)); // Paramount globe
  p = tower(3330, 90, 0x8e8676, [[34, 34, 120], [20, 20, 145]]); b.roof(p[0], p[1], p[2], 20 * S, 28 * S, 20 * S, ry, 0x3f6a58, 0, lit(0.3)); p = tower(3390, 10, 0x8a8478, [[44, 40, 100], [28, 28, 140]]); b.roof(p[0], p[1], p[2], 28 * S, 22 * S, 28 * S, ry, 0x4d6a5c, 0.2);
  // Downtown
  p = tower(700, 70, 0xa09a8a, [[58, 80, 120], [26, 27, 200]], 0.36); b.roof(p[0], p[1], p[2], 26 * S, 41 * S, 27 * S, ry, 0x4c8070, 0, lit(0.8)); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.tube(p[0] + i * 11 * S, p[1], p[2] + j * 11 * S, 2.2 * S, 0.4, 17 * S, 6, 0x5a8878, lit(0.6)); beacon(p, 43, 0xffe0a0, 1); // Woolworth
  p = tower(330, -60, 0x8c877c, [[60, 45, 100], [42, 34, 160], [28, 26, 225]], 0.45); b.roof(p[0], p[1], p[2], 28 * S, 47 * S, 26 * S, ry, 0x4a7868, 0, lit(0.5)); beacon(p, 60, 0xffe0c0, 0.8); b.beam([p[0], p[1] + 40 * S, p[2]], [p[0], p[1] + 58 * S, p[2]], 2.5, 0x88a090); // 40 Wall
  p = tower(360, -210, 0x938b7b, [[46, 38, 90], [30, 28, 180], [20, 20, 245]], 0.45); b.tube(p[0], p[1], p[2], 8 * S, 1 * S, 45 * S, 8, 0xd8c8a0, lit(0.7)); beacon(p, 46, 0xffffff, 1); // Cities Service
  p = tower(270, -140, 0x8f897d, [[50, 50, 70], [30, 30, 205], [22, 22, 226]]); p = tower(300, 60, 0x9c9688, [[52, 40, 90], [36, 30, 199]]);
  p = tower(420, 10, 0x918b7f, [[30, 30, 125]]); b.roof(p[0], p[1], p[2], 30 * S, 39 * S, 30 * S, ry, 0x8b8578, 0); // Bankers Trust
  p = tower(540, 40, 0x6b3a2a, [[50, 40, 60], [20, 20, 160]]); b.tube(p[0], p[1], p[2], 9 * S, 11 * S, 7 * S, 10, 0x4a6a5c); b.tube(p[0], p[1] + 7 * S, p[2], 11 * S, 2 * S, 20 * S, 10, 0x4a6a5c, lit(0.3)); // Singer
  p = tower(840, -160, 0x958f82, [[100, 50, 120], [30, 30, 140], [18, 18, 160]]); b.tube(p[0], p[1], p[2], 5 * S, 1 * S, 17 * S, 8, 0xc8b070, lit(0.8)); // Municipal
  tower(450, 90, 0x847c6e, [[90, 48, 164]], 0.5); tower(210, 40, 0x7c7566, [[50, 50, 60], [36, 36, 157]]); tower(620, 190, 0x8a7a66, [[70, 60, 90], [40, 40, 152]]); tower(480, -130, 0x7a7366, [[44, 40, 110], [26, 26, 165]]);
  // generic city blocks, density and height follow the real profile
  for (let i = 0, n = 0; i < 5200 && n < 900; i++) {
    const u = 40 + rnd() * 4200, v = (rnd() * 2 - 1) * 610, [x, z] = at(u, v); if (D(x, z) < 22) continue;
    const down = Math.exp(-(((u - 430) / 360) ** 2)), mid = Math.exp(-(((u - 2600) / 560) ** 2)) * Math.exp(-((v / 520) ** 2)), q = rnd();
    if (u > 3420 && Math.abs(v) < 190) continue; // Central Park
    const h = 14 + 18 * q + (down * 95 + mid * 88) * (0.25 + 0.95 * q * q * 1.25), a = 20 + rnd() * 28, c = 18 + rnd() * 24; let hit = false;
    for (const t of taken) if (Math.abs(t[0] - u) < t[2] + a * 0.4 && Math.abs(t[1] - v) < t[2] + c * 0.4) { hit = true; break; } if (hit) continue;
    n++; taken.push([u, v, 10]); const col = STONE[(rnd() * 7) | 0], g = H(x, z) - 2, win = w(0.18 + rnd() * 0.3);
    if (h > 62) { b.box(x, g, z, a * S, h * 0.6 * S, c * S, ry, col, win, 0x2a2826); b.box(x, g + h * 0.6 * S, z, a * 0.72 * S, h * 0.27 * S, c * 0.72 * S, ry, col, win, 0x2a2826); b.box(x, g + h * 0.87 * S, z, a * 0.42 * S, h * 0.16 * S, c * 0.45 * S, ry, col, win, 0x2a2826); }
    else { b.box(x, g, z, a * S, h * S, c * S, ry, col, win, 0x2a2826); if (q > 0.5) b.tube(x + 4, g + h * S, z, 2.4, 2.4, 6, 6, 0x3a2c20); }
  }
  // Statue of Liberty on Bedloe's Island
  { const x = -5750, z = -6350, g = H(x, z); b.box(x, g, z, 60, 8, 60, 0.4, 0x7a7264); b.box(x, g + 8, z, 17, 38, 17, 0.4, 0x8a8272); b.tube(x, g + 46, z, 5.5, 2.6, 32, 8, 0x5a8a78, lit(0.35)); b.tube(x, g + 78, z, 1.8, 1.6, 5, 7, 0x5a8a78, lit(0.35)); b.beam([x + 2.5, g + 74, z], [x + 5, g + 90, z], 1.7, 0x5a8a78, lit(0.35)); lamps.push({ x: x + 5, y: g + 92, z, color: 0xffd070, size: 4, power: 1.6 }); }

  // Brooklyn and Long Island: low houses, a few apartment blocks, steeples, gas holders
  const shoreZ = x => { let z = -3150; while (D(x, z) < 0 && z > -4600) z -= 6; return z; };
  for (let i = 0; i < 1150; i++) {
    const x = rnd() < 0.6 ? -3300 + rnd() * 6800 : 3000 + rnd() * 8000, back = 105 + rnd() ** 1.6 * 900, z = shoreZ(x) - back; if (D(x, z) < 70) continue;
    const g = H(x, z) - 1, k = rnd(), a = 9 + rnd() * 9, r = (rnd() < 0.8 ? 0 : 0.5), wall = STONE[(rnd() * 7) | 0];
    if (k < 0.72) { b.box(x, g, z, a, 6.2, 9, r, wall, [rnd(), 0.24, 2]); b.roof(x, g + 6.2, z, a + 0.8, 3.4, 9.8, r + (rnd() < 0.5 ? 0 : 0), 0x2b2724, rnd() < 0.5 ? 1 : 0.4); }
    else if (k < 0.95) b.box(x, g, z, a * 1.7, 9 + rnd() * 9, 14, r, wall, [rnd(), 0.27, 2], 0x262422);
    else if (k < 0.985) b.box(x, g, z, 30, 22 + rnd() * 16, 20, r, wall, [rnd(), 0.33, 1], 0x262422);
    else { b.box(x, g, z, 9, 17, 9, r, wall); b.roof(x, g + 17, z, 9, 17, 9, r, 0x35403a, 0); }
  }
  for (const [x, back] of [[2600, 700], [2670, 720], [5200, 800]]) { const z = shoreZ(x) - back; b.tube(x, H(x, z) - 1, z, 24, 24, 42, 20, 0x3a3a3a); lamps.push({ x, y: H(x, z) + 43, z, color: 0xff3018, size: 2, power: 1 }); }
  for (const x of [-1900, 1700, 6900]) { const z = shoreZ(x) - 260, g = H(x, z); for (const [i, j] of [[-5, -5], [5, -5], [5, 5], [-5, 5]]) b.beam([x + i, g, z + j], [x + i * 0.7, g + 28, z + j * 0.7], 0.8, 0x33302c); b.tube(x, g + 28, z, 6.5, 6.5, 9, 12, 0x4a4640); b.tube(x, g + 37, z, 7, 0.3, 4, 12, 0x3a3632, PLAIN, false); }
  // Coney Island
  const cx = -900, cz = shoreZ(cx);
  for (let x = cx - 1500; x < cx + 1700; x += 32) { const z = shoreZ(x) - 74, g = H(x, z); b.box(x, g, z, 33, 0.7, 13, 0, 0x5a4a38); b.beam([x, g + 0.7, z + 5.5], [x, g + 6.4, z + 5.5], 0.3, 0x2a2a28); lamps.push({ x, y: g + 6.7, z: z + 5.5, color: 0xffc070, size: 1.5, power: 0.95 }); }
  for (let i = 0; i < 46; i++) { // amusement booths with bright fronts
    const x = cx - 420 + rnd() * 900, z = shoreZ(x) - 100 - rnd() * 85, g = H(x, z) - 0.6, a = 12 + rnd() * 18, h = 5 + rnd() * 7; b.box(x, g, z, a, h, 13, 0, STONE[(rnd() * 7) | 0], [rnd(), 0.55, 2]);
    const c = [0xff5a30, 0xffb040, 0x50a0ff, 0xff4080, 0x60ff90, 0xffe0a0][(rnd() * 6) | 0]; b.quad([x - a * 0.4, g + h, z + 6.6], [x + a * 0.4, g + h, z + 6.6], [x + a * 0.4, g + h + 1.8, z + 6.6], [x - a * 0.4, g + h + 1.8, z + 6.6], c, lit(2.2));
    for (let k = 0; k < 4; k++) lamps.push({ x: x + (k - 1.5) * a * 0.28, y: g + h + 2.1, z: z + 6.8, color: c, size: 1.3, power: 0.6 });
  }
  // Parachute Jump
  { const x = cx - 330, z = shoreZ(x) - 112, g = H(x, z), T = 78; for (let k = 0; k < 3; k++) { const a = k * 2.094, X = Math.cos(a), Z = Math.sin(a); for (let i = 0; i < 6; i++) { const f = 1 - i / 6 * 0.62, e = 1 - (i + 1) / 6 * 0.62, n = a + 2.094; b.beam([x + X * 8 * f, g + T * i / 6, z + Z * 8 * f], [x + X * 8 * e, g + T * (i + 1) / 6, z + Z * 8 * e], 0.9, 0x6a3a30); b.beam([x + X * 8 * f, g + T * i / 6, z + Z * 8 * f], [x + Math.cos(n) * 8 * e, g + T * (i + 1) / 6, z + Math.sin(n) * 8 * e], 0.45, 0x6a3a30); lamps.push({ x: x + X * 8 * e, y: g + T * (i + 1) / 6, z: z + Z * 8 * e, color: 0xffd090, size: 1.4, power: 0.7 }); } }
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; b.beam([x, g + T + 1, z], [x + Math.cos(a) * 14, g + T + 4, z + Math.sin(a) * 14], 0.55, 0x7a4a3a); lamps.push({ x: x + Math.cos(a) * 14, y: g + T + 4.5, z: z + Math.sin(a) * 14, color: k & 1 ? 0xff5040 : 0xffe0a0, size: 1.7, power: 1 }); } }
  // Cyclone: a wooden coaster, two passes of hills with lamps along the track
  { const x0 = cx + 230, zc = shoreZ(x0) - 125; for (const row of [0, 1]) { let q = null; for (let i = 0; i <= 44; i++) { const t = i / 44, x = x0 + t * 160, z = zc - row * 16, g = H(x, z), y = g + 4 + (row ? 15 : 23) * Math.pow(0.5 + 0.5 * Math.cos(t * 6.2832 * (row ? 3.5 : 2.5)), 1.3) * (1 - 0.35 * t); if (q) b.beam(q, [x, y, z], 1.1, 0xb0a898); q = [x, y, z]; b.beam([x, g - 1, z - 2], [x, y, z], 0.35, 0x8a8478); if (i & 1) lamps.push({ x, y: y + 1, z: z + 1, color: 0xffe0b0, size: 1.2, power: 0.75 }); } } }
  p = [cx - 640, 0, shoreZ(cx - 640) - 118]; { const g = H(p[0], p[2]) - 1; b.box(p[0], g, p[2], 70, 32, 24, 0, 0x8a7862, [5, 0.42, 1], 0x5a3a2c); b.box(p[0], g + 32, p[2], 22, 18, 20, 0, 0x8a7862, [6, 0.4, 1]); b.roof(p[0], g + 50, p[2], 23, 13, 21, 0, 0x6a4432, 0.2); lamps.push({ x: p[0], y: g + 65, z: p[2], color: 0xffd8a0, size: 2, power: 1 }); } // Half Moon Hotel
  // street lamps glimpsed between the houses, cars and windows farther along the coast
  for (let i = 0; i < 520; i++) { const x = -3200 + rnd() * 13500, z = shoreZ(x) - 95 - rnd() * 500; if (D(x, z) < 60) continue; lamps.push({ x, y: H(x, z) + 7 + rnd() * 5, z, color: rnd() < 0.85 ? 0xffa850 : 0xd8e8ff, size: 1.3, power: 0.35 + rnd() * 0.45 }); }
  for (let i = 0; i < 190; i++) { const x = -11000 + rnd() * 4800, z = -3700 - rnd() * 3500; if (D(x, z) < 40) continue; lamps.push({ x, y: H(x, z) + 9, z, color: 0xffa850, size: 2.2, power: 0.5 }); }
  for (let i = 0; i < 130; i++) { const u = rnd() * 4100, v = 560 + rnd() * 60, [x, z] = at(u, v * (rnd() < 0.5 ? 1 : -1)); if (D(x, z) < 5) continue; lamps.push({ x, y: H(x, z) + 8, z, color: 0xffb868, size: 3, power: 0.6 }); }
  // channel buoys
  for (let i = 0; i < 6; i++) { const x = -4650 + (i & 1) * 520, z = -3150 - (i >> 1) * 420; b.tube(x, -1, z, 1.5, 0.5, 4.5, 8, i & 1 ? 0x5a1a14 : 0x1c2420); lamps.push({ x, y: 4, z, color: i & 1 ? 0xff3018 : 0x40ff80, size: 1.1, power: 1, blink: 3 + i * 0.4 }); }
  return { wheel: { x: cx + 60, z: shoreZ(cx + 60) - 135 } };
}
function ferrisWheel(env, shared, mat, { x, z }, H) {
  const g = H(x, z), R = 21, b = new Batch(), L = [], root = new THREE.Group(), spin = new THREE.Group(); root.position.set(x, g + R + 3.5, z);
  for (const e of [-2.2, 2.2]) for (let i = 0; i < 32; i++) { const a = i / 32 * 6.2832, c = (i + 1) / 32 * 6.2832; b.beam([Math.cos(a) * R, Math.sin(a) * R, e], [Math.cos(c) * R, Math.sin(c) * R, e], 0.55, 0x9a9488); if (i % 2 === 0) b.beam([0, 0, e], [Math.cos(a) * R, Math.sin(a) * R, e], 0.3, 0x8a8478); if (i % 4 === 0) b.beam([Math.cos(a) * 11, Math.sin(a) * 11, e], [Math.cos(a + 0.785) * 11, Math.sin(a + 0.785) * 11, e], 0.35, 0x8a8478); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, r = i % 3 ? R - 3.5 : R; b.box(Math.cos(a) * r, Math.sin(a) * r - 1.3, 0, 2, 2.3, 2.6, 0, i & 1 ? 0x7a3028 : 0x2f4a6a); }
  for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832; L.push({ x: Math.cos(a) * R, y: Math.sin(a) * R, z: 2.6, color: i % 3 ? 0xffd488 : 0xff5a40, size: 1.4, power: 0.85 }); }
  for (let i = 0; i < 8; i++) for (const r of [6, 11, 16]) { const a = i / 8 * 6.2832; L.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 2.5, color: r === 11 ? 0x70c0ff : 0xffe0a0, size: 1.1, power: 0.6 }); }
  spin.add(new THREE.Mesh(b.geometry(), mat), lampPoints(env, shared, L)); root.add(spin);
  return { root, spin, legs: s => { for (const e of [-4, 4]) for (const k of [-1, 1]) s.beam([x + k * 11, g - 1, z + e], [x, g + R + 3.5, z + e], 1, 0x8a8478); } };
}

/* ---------------- Wewak ---------------- */
function wewakProps(b, lamps, rnd, H, D) {
  let jz = 2250; while (D(400, jz) < 6) jz += 2; // shoreline at the jetty
  const end = jz - 118, wood = 0x5a4a38;
  b.box(400, 1.9, (jz + end) / 2 + 6, 5, 0.4, jz - end + 12, 0, wood); b.box(400, 1.9, end - 3, 26, 0.4, 7, 0, wood);
  for (let z = jz; z >= end; z -= 8) for (const e of [-2.2, 2.2]) b.tube(400 + e, -9, z, 0.24, 0.2, 11.6, 5, 0x33291f); for (let i = -2; i <= 2; i++) for (const e of [-6, 0]) b.tube(400 + i * 6, -14, end + e, 0.28, 0.24, 17, 5, 0x33291f);
  for (let z = jz + 2, i = 0; z >= end - 2; z -= 28, i++) { const e = i & 1 ? 2.2 : -2.2; b.beam([400 + e, 2, z], [400 + e, 5.4, z], 0.16, 0x33291f); lamps.push({ x: 400 + e, y: 5.4, z, color: 0xffa848, size: 0.55, power: 1 }); }
  b.box(406, 2.3, end - 3, 5, 2.4, 4, 0, 0x5f5340); b.roof(406, 4.7, end - 3, 6, 1.4, 5, 0, 0x4a3c28); for (let i = 0; i < 12; i++) b.tube(391 + (i % 6) * 0.9, 2.3, end - 2 - (i > 5 ? 0.9 : 0), 0.35, 0.35, 0.95, 7, 0x4a3a28);
  const hut = (x, z, ry, k = 1) => {
    const y = H(x, z) + 1.3, w = 8.5 * k, d = 5.6 * k, c = Math.cos(ry), s = Math.sin(ry); for (const i of [-0.42, 0.42]) for (const j of [-0.42, 0.42]) { const X = x + i * w * c + j * d * s, Z = z - i * w * s + j * d * c; b.beam([X, y - 3, Z], [X, y, Z], 0.25, 0x33291f); }
    b.box(x, y, z, w, 2.5 * k, d, ry, 0x6e5a3c, [rnd(), 0.35, 2]); b.roof(x, y + 2.4 * k, z, w + 2.2, 3.1 * k, d + 2.4, ry, rnd() < 0.5 ? 0x6a5634 : 0x574628, 0.82);
  };
  for (let i = 0, n = 0; i < 400 && n < 24; i++) { const x = 400 + (rnd() * 2 - 1) * 430; let z = jz - 60; while (D(x, z) < 0) z += 5; z += 24 + rnd() * 34; if (Math.abs(x - 400) < 16 || Math.abs(H(x + 8, z) - H(x, z)) > 1.6) continue; if (n % 8 === 7) { b.box(x, H(x, z) - 0.5, z, 24, 5, 11, 0, 0x4d5048, [rnd(), 0.18, 2]); b.roof(x, H(x, z) + 4.5, z, 25, 2.8, 12, 0, 0x3d403c); } else hut(x, z, rnd() * 0.7 - 0.35, 0.9 + rnd() * 0.4); n++; if (n % 3 === 0) lamps.push({ x: x + 5, y: H(x, z) + 3.6, z: z - 6, color: 0xff9a40, size: 0.6, power: 0.9 }); }
  for (const [x, z] of [[-2420, -2150], [-2360, -2160], [2600, -2160]]) { let zz = z; while (D(x, zz) < 32 && zz > -3300) zz -= 6; hut(x, zz, 0.2); lamps.push({ x: x + 5, y: H(x, zz) + 3.5, z: zz + 5, color: 0xff9a40, size: 0.5, power: 0.8 }); }
  // dugouts and a beached barge
  for (const [x, o] of [[330, 14], [345, 10], [520, 9]]) { let z = jz - 60; while (D(x, z) < o) z += 2; b.at(place(x, H(x, z) + 0.2, z, 0.3)); b.box(0, 0, 0, 0.8, 0.6, 7, 0, 0x4a3a28); b.m = null; }
  let bz = jz - 60; while (D(610, bz) < 2) bz += 2; b.at(place(610, 0.2, bz, 0.15, 0.05)); b.box(0, -0.6, 0, 3.6, 2, 14, 0, 0x4a4e4a, RUST); b.box(0, 1.4, 4, 2.6, 1.6, 2.6, 0, 0x555a55); b.m = null;
  return { jetty: { x: 400, z: (jz + end) / 2, end } };
}
function vegetation(env, shared, rnd, H, D) {
  const out = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();
  const area = () => { const k = rnd(); return k < 0.10 ? [400 + (rnd() * 2 - 1) * 480, 2280 + rnd() * 260] : k < 0.40 ? [(rnd() * 2 - 1) * (rnd() < 0.6 ? 2300 : 6500), 1500 + rnd() * 1900] : k < 0.62 ? [-2700 + (rnd() * 2 - 1) * 1250, -3050 + (rnd() * 1.5 - 0.4) * 1000] : k < 0.84 ? [2780 + (rnd() * 2 - 1) * 1250, -2980 + (rnd() * 1.5 - 0.4) * 1000] : k < 0.88 ? [-4250 + (rnd() * 2 - 1) * 500, -1500 + (rnd() * 2 - 1) * 500] : k < 0.93 ? [4500 + (rnd() * 2 - 1) * 600, -1100 + (rnd() * 2 - 1) * 600] : k < 0.97 ? [1500 + (rnd() * 2 - 1) * 330, -3850 + (rnd() * 2 - 1) * 330] : [-1330 + (rnd() * 2 - 1) * 300, -4550 + (rnd() * 2 - 1) * 300]; };
  const nearHuts = (x, z) => z > 2000 && Math.abs(x - 400) < 460;
  const fill = (geos, mat, count, test, set) => { for (const g of geos) { const m = new THREE.InstancedMesh(g, mat, count); let n = 0; for (let t = 0; t < count * 60 && n < count; t++) { const [x, z] = area(), d = D(x, z); if (!test(x, z, d)) continue; set(x, z, d); M.compose(v, q, s); m.setMatrixAt(n, M); m.setColorAt(n++, col); } m.count = n; m.frustumCulled = false; out.push(m); } };
  fill([crownGeometry(rnd), crownGeometry(rnd)], foliageMaterial(env, shared, 'crown'), 680, (x, z, d) => d > (nearHuts(x, z) ? 84 : 36) && d < 46 + 190 * rnd() ** 5, (x, z) => {
    const r = 5 + rnd() * 5.5; v.set(x, H(x, z) + r * (0.55 + rnd() * 0.5), z); q.setFromEuler(e.set(rnd() * 0.3, rnd() * 6.28, 0)); s.set(r * (0.9 + rnd() * 0.5), r * (0.8 + rnd() * 0.5), r); const k = 0.7 + rnd() * 0.7; col.setRGB(0.042 * k + rnd() * 0.014, 0.076 * k, 0.019 * k); });
  fill([palmGeometry(rnd), palmGeometry(rnd)], foliageMaterial(env, shared, 'palm'), 210, (x, z, d) => d > 13 && d < (nearHuts(x, z) ? 95 : 48) && Math.abs(x - 400) > 9, (x, z) => {
    const h = 11 + rnd() * 9; v.set(x, H(x, z) - 0.3, z); q.setFromEuler(e.set((rnd() - 0.5) * 0.25, rnd() * 6.28, (rnd() - 0.5) * 0.25)); s.setScalar(h); const k = 0.75 + rnd() * 0.6; col.setRGB(k, k, k); });
  return out;
}

export function buildCoast(id, { env, scene } = {}) {
  const coast = COASTS[id]; if (!coast) throw new Error('unknown coast ' + id);
  const { heightAt, shoreAt } = coast, rnd = prng(id.length * 7919 + 1942), group = new THREE.Group(); group.name = 'coast-' + id;
  const shared = { uNight: { value: 1 }, uCt: { value: 0 } }, disposables = [];
  const add = o => { o.traverse(c => { if (c.geometry) disposables.push(c.geometry); if (c.material) disposables.push(c.material); if (c.isInstancedMesh) disposables.push(c); }); group.add(o); return o; };
  const canopy = id === 'wewak' ? (x, z, d) => (d < 60 ? 0 : (9 + 7 * Math.sin(x * 0.031 + 1.3 * Math.sin(z * 0.022)) * Math.sin(z * 0.034) + 3.5 * Math.sin(x * 0.093 + z * 0.071) + 3 * Math.sin(x * 0.061 - z * 0.117)) * Math.min(1, (d - 60) / 32)) : null;
  const t = buildTerrain(coast, { renderOffset: canopy, coarse: 120, fine: id === 'wewak' ? 0.26 : 0.18, coarseAt: id === 'wewak' ? (x, z) => (Math.min(Math.hypot(x + 2700, z + 3050), Math.hypot(x - 2780, z + 2980)) < 1050 ? 21 : z > 5200 ? 165 : 120) : null });
  const land = add(new THREE.Mesh(t.geo, terrainMaterial(id, env, shared))); land.frustumCulled = false; land.name = 'terrain';
  const sheet = add(new THREE.Mesh(t.shallow, shallowMaterial(id, env, shared))); sheet.frustumCulled = false; sheet.renderOrder = 5; sheet.name = 'shallows'; sheet.position.y = id === 'newyork' ? 0.45 : 0.3;

  const b = new Batch(), lamps = [], mat = propsMaterial(env, shared, { double: id === 'newyork' }); let info = {}, wheel = null;
  if (id === 'scapa') info = { obstacles: scapaProps(b, lamps, rnd, heightAt, shoreAt) };
  else if (id === 'newyork') { info = newyorkProps(b, lamps, rnd, heightAt, shoreAt); wheel = ferrisWheel(env, shared, mat, info.wheel, heightAt); wheel.legs(b); add(wheel.root); }
  else { info = wewakProps(b, lamps, rnd, heightAt, shoreAt); vegetation(env, shared, rnd, heightAt, shoreAt).forEach(add); }
  const props = add(new THREE.Mesh(b.geometry(), mat)); props.frustumCulled = false; props.name = 'props';
  add(lampPoints(env, shared, lamps)).name = 'lamps';
  scene?.add(group);

  return {
    group, heightAt, shoreAt, outline: buildOutline(id), obstacles: info.obstacles || [], jetty: info.jetty || null,
    update(dt) {
      shared.uCt.value += dt; const el = env.conditions.sunElev; // lamps come on around sunset
      shared.uNight.value = Math.min(1, Math.max(id === 'wewak' ? 0.35 : 0, (12 - el) / 16));
      if (wheel) wheel.spin.rotation.z += dt * 0.07;
    },
    dispose() { group.removeFromParent(); new Set(disposables).forEach(d => d.dispose()); },
  };
}
