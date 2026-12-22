// WWII warships, generated in code. See warshipKit.js for the geometry tools. Bow -Z, starboard +X, y = 0 waterline, real metres.
// turrets[].yaw.rotation.y is absolute relative to the bow (0 = ahead, PI = astern, positive = to port); arc uses the same angle.
import * as THREE from 'three';
import { createShipMaterials } from '../gfx/shipMaterial.js';
import { Kit, F, V, rng, lerp, makeHull, addTurret, gunTube, cached, toGeometries, finishShip, rect, chamfer, bullet, circle, offset } from './warshipKit.js';
import { addAircraft } from './warshipAircraft.js';

// ---------------------------------------------------------------- guns
// faceted gunhouse from a bottom plan [[x,z]] and a top plan [[x,y,z]]
const gunhouse = (k, bot, top, y0 = 0, mat = 'upper') => k.grid(mat, [bot.map(p => [p[0], y0, p[1]]), top], { closed: true, flat: true, capStart: true, capEnd: true });
const sym = half => [...half, ...half.slice().reverse().map(p => [-p[0], ...p.slice(1)])]; // starboard half front->back, mirrored

const G = {
  rn15: (catapult = false) => ({ trunnion: [1.7, -2.6], muzzle: 13.6,
    body: k => {
      gunhouse(k, sym([[3.0, -5.3], [4.6, -3.4], [4.75, 3.2], [3.3, 7.4]]), sym([[2.8, 2.75, -4.4], [4.35, 3.0, -2.9], [4.5, 3.3, 3.1], [3.1, 3.3, 7.0]]), 0.15);
      k.vcyl('upper', 0, -0.6, 0.2, 0, 4.5, 4.5, 28);
      for (const x of [-2.7, 0, 2.7]) { k.box('upper', x, 2.85, -2.6, 0.9, 0.65, 1.1, { tw: 0.8, td: 0.7 }); k.box('glass', x, 3.1, -3.12, 0.5, 0.16, 0.08); }
      k.cyl('upper', [-5.3, 2.65, 4.9], [5.3, 2.65, 4.9], 0.42, 0.42, 10); k.box('upper', 0, 3.25, 4.9, 2.6, 0.5, 2.0);
      k.railRing(sym([[4.2, 3.0], [3.0, 6.7]]), 3.3, { h: 0.9 }); F.ladder(k, 2.2, 0.2, 3.3, 7.35, Math.PI); for (const u of [-1, 1]) F.raft(k, u * 2.6, 3.27, 0.6, 0, 3.4, 1.8);
      if (catapult) { for (const u of [-0.75, 0.75]) { k.box('metal', u, 4.9, -0.5, 0.22, 0.5, 15.5); for (let z = -7; z < 7; z += 1.5) k.wire('metal', [u, 4.9, z], [-u, 4.9, z + 1.5], 0.05); } for (const z of [-3, 1.5, 6]) k.box('metal', 0, 3.2, z, 1.9, 1.75, 0.35); k.box('metal', 0, 5.4, 4.5, 1.5, 0.35, 2.2); }
    },
    barrels: k => { for (const x of [-1.25, 1.25]) gunTube(k, x, 13.6, 0.46, { back: 0.6, bagMat: 'upper', seg: 14 }); } }),
  ijn8: () => ({ trunnion: [1.75, -1.9], muzzle: 9.6,
    body: k => {
      gunhouse(k, sym([[1.6, -3.7], [2.9, -2.2], [3.05, 2.2], [2.0, 4.6]]), sym([[1.5, 2.35, -2.6], [2.6, 2.65, -1.7], [2.75, 2.85, 2.1], [1.8, 2.85, 4.3]]), 0.12);
      k.vcyl('upper', 0, -0.4, 0.15, 0, 2.9, 2.9, 22); k.cyl('upper', [-3.7, 2.2, 2.6], [3.7, 2.2, 2.6], 0.3, 0.3, 9);
      for (const u of [-1, 1]) { k.box('upper', u * 1.9, 2.6, 0.2, 0.7, 0.45, 0.9, { tw: 0.8, td: 0.8 }); k.wire('metal', [u * 2.6, 2.7, -1.6], [u * 2.6, 3.6, -1.6]); } k.railRing(sym([[2.5, -1.2], [2.5, 2.0], [1.6, 4.1]]), 2.8, { h: 0.8 }); F.ladder(k, 1.0, 0.2, 2.8, 4.55, Math.PI);
    },
    barrels: k => { for (const x of [-0.85, 0.85]) gunTube(k, x, 9.6, 0.24, { back: 0.5 }); } }),
  ijn5: () => ({ trunnion: [1.45, -1.1], muzzle: 6.2,
    body: k => {
      gunhouse(k, sym([[1.4, -2.3], [1.95, -1.6], [2.0, 2.3], [1.5, 2.9]]), sym([[1.15, 2.2, -1.35], [1.65, 2.35, -0.9], [1.75, 2.45, 2.2], [1.3, 2.4, 2.7]]), 0.05);
      k.vcyl('upper', 0, -0.4, 0.1, 0, 1.7, 1.7, 18); k.box('upper', -0.95, 2.3, 0.2, 0.75, 0.45, 0.9, { tw: 0.8, td: 0.8 }); k.box('upper', 0.6, 2.35, 1.2, 0.7, 0.2, 0.7); k.box('metal', 2.0, 0.4, 0.9, 0.1, 1.6, 0.75); k.box('metal', -2.0, 0.4, 0.9, 0.1, 1.6, 0.75); F.ladder(k, 0, 0.1, 2.4, 2.95, Math.PI);
    },
    barrels: k => { for (const x of [-0.55, 0.55]) gunTube(k, x, 6.2, 0.15, { back: 0.4 }); } }),
  us5: () => ({ trunnion: [1.75, -0.5], muzzle: 5.2,
    body: k => {
      gunhouse(k, sym([[0.8, -2.2], [1.6, -1.5], [1.85, -0.4], [1.85, 2.0], [1.4, 2.5]]), sym([[0.7, 2.6, -1.6], [1.45, 2.9, -1.1], [1.7, 3.05, -0.3], [1.7, 3.05, 1.9], [1.3, 3.0, 2.35]]), 0.05);
      k.vcyl('upper', 0, -0.4, 0.1, 0, 1.75, 1.75, 18); k.box('upper', 0.95, 2.95, 0.3, 0.75, 0.45, 0.8, { tw: 0.8, td: 0.8 }); k.box('metal', -1.86, 0.4, 0.8, 0.08, 1.7, 0.8); k.box('metal', 1.86, 0.4, 0.8, 0.08, 1.7, 0.8); F.ladder(k, -0.6, 0.1, 3.0, 2.55, Math.PI);
    },
    barrels: k => gunTube(k, 0, 5.2, 0.155, { back: 0.4, bagMat: 'upper' }) }),
  // open-backed shield, single 4-inch
  rn4: (len = 4.3) => ({ trunnion: [1.45, -0.2], muzzle: len,
    body: k => {
      k.vcyl('metal', 0, -0.05, 1.0, 0, 0.75, 0.42, 12); k.vcyl('metal', 0, 0, 0.1, 0, 1.35, 1.35, 16);
      const P = [[-1.5, 0.75], [-1.35, -0.6], [-0.75, -1.15], [0.75, -1.15], [1.35, -0.6], [1.5, 0.75]];
      for (let i = 0; i < 5; i++) { const a = P[i], b = P[i + 1], hole = i === 2, lo = 0.35, hi = 2.25, sl = 0.8; const q = (p, y) => [p[0] * lerp(1, sl, (y - lo) / (hi - lo)), y, p[1] < 0 ? p[1] * lerp(1, 0.62, (y - lo) / (hi - lo)) : p[1]]; const pan = (A, B, y0, y1) => { k.quad('upper', q(B, y0), q(A, y0), q(A, y1), q(B, y1)); const s = v => [v[0] * 0.96, v[1], v[2] * 0.96 + 0.03]; k.quad('upper', s(q(A, y0)), s(q(B, y0)), s(q(B, y1)), s(q(A, y1))); };
        if (!hole) pan(a, b, lo, hi); else { pan(a, [-0.28, -1.15], lo, hi); pan([0.28, -1.15], b, lo, hi); pan([-0.28, -1.15], [0.28, -1.15], lo, 0.95); } }
      k.prism('upper', [[-0.6, -0.72], [0.6, -0.72], [1.08, -0.37], [1.2, 0.5], [-1.2, 0.5], [-1.08, -0.37]], 2.22, 2.28);
      for (const u of [-0.75, 0.75]) { k.box('metal', u, 0.9, 0.2, 0.35, 0.6, 0.6); k.cyl('metal', [u, 1.3, 0.1], [u, 1.3, 0.7], 0.06, 0.06, 5); } k.box('metal', 0, 0, 1.1, 1.9, 0.1, 0.8);
    },
    barrels: k => { k.box('metal', 0, -0.25, 0.3, 0.42, 0.5, 1.1); k.cyl('metal', [0, 0.26, 0.5], [0, 0.26, -1.0], 0.12, 0.12, 7); gunTube(k, 0, len, 0.1, { back: 0.6, bag: false }); } }),
  // twin 10 cm high-angle mount on Taiho, enclosed
  ijn10: () => ({ trunnion: [1.7, -0.4], muzzle: 6.2,
    body: k => { gunhouse(k, sym([[1.6, -1.7], [2.1, -0.9], [2.1, 1.8], [1.5, 2.6]]), sym([[1.3, 2.6, -0.9], [1.8, 2.8, -0.4], [1.8, 2.9, 1.7], [1.3, 2.8, 2.3]]), 0.05); k.vcyl('upper', 0, -0.3, 0.1, 0, 1.6, 1.6, 16); k.box('upper', 0.9, 2.75, 0.5, 0.7, 0.45, 0.8); },
    barrels: k => { for (const x of [-0.42, 0.42]) gunTube(k, x, 6.2, 0.11, { back: 0.4, bagMat: 'upper', seg: 8 }); } }),
};
const barbette = (k, x, z, y0, y1, r) => { k.vcyl('upper', x, y0, y1, z, r, r, 28); k.vcyl('upper', x, y1 - 0.12, y1, z, r * 1.05, r * 1.05, 28); };
// lattice mattress / frame aerial
const mattress = (k, x, y, z, w, h, n = 4) => { for (let i = 0; i <= n; i++) k.wire('metal', [x - w / 2, y + i / n * h, z], [x + w / 2, y + i / n * h, z], 0.035); for (let i = 0; i <= n + 2; i++) k.wire('metal', [x - w / 2 + i / (n + 2) * w, y, z], [x - w / 2 + i / (n + 2) * w, y + h, z], 0.035); k.cyl('metal', [x, y + h / 2, z], [x, y + h / 2, z + 0.7], 0.12, 0.12, 6); };
const aerials = (k, a, b, spread = 1.6, n = 3) => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * spread; k.stay('metal', [a[0] + x, a[1], a[2]], [b[0] + x, b[1], b[2]], 0.024, 0.015); } };
const director = (k, x, y, z, r = 1.3, rf = 4.5) => { k.vcyl('upper', x, y, y + 1.0, z, r * 0.8, r * 0.8, 14); gunhouseAt(k, x, y + 1.0, z, r); k.cyl('upper', [x - rf / 2, y + 2.0, z + 0.2], [x + rf / 2, y + 2.0, z + 0.2], 0.28, 0.28, 9); };
const gunhouseAt = (k, x, y, z, r) => k.at(x, y, z, 0, () => { gunhouse(k, sym([[r * 0.7, -r * 1.1], [r, -r * 0.5], [r, r]]), sym([[r * 0.6, r * 1.3, -r * 0.8], [r * 0.85, r * 1.45, -r * 0.4], [r * 0.85, r * 1.45, r * 0.9]])); k.box('glass', 0, r * 0.75, -r * 1.02, r * 0.9, 0.25, 0.1); });
const baseY = (H, z0, z1) => { let y = 1e9; for (let i = 0; i <= 8; i++) y = Math.min(y, H.deck(lerp(z0, z1, i / 8))); return y - 0.05; };
// flag deck style signal lockers + halyard rack
const lockers = (k, H, r, n, z0, z1, wmax = 1.6) => { for (let i = 0; i < n; i++) { const z = lerp(z0, z1, r()), u = r() < 0.5 ? -1 : 1, x = u * H.w(z) * (0.45 + 0.35 * r()); const t = r(); if (t < 0.4) k.box('upper', x, H.deck(z) - 0.02, z, 0.7 + 0.6 * r(), 0.7 + 0.4 * r(), 0.8 + wmax * r()); else if (t < 0.7) F.mushroom(k, x, H.deck(z), z, 0.7 + 0.5 * r(), 0.25 + 0.12 * r()); else { k.cyl('wood', [x - 0.5, H.deck(z) + 0.5, z], [x + 0.5, H.deck(z) + 0.5, z], 0.42, 0.42, 9); for (const s of [-0.55, 0.55]) k.box('metal', x + s, H.deck(z), z, 0.08, 1.0, 1.0); } } };
const meta = (H, o) => ({ length: H.L, beam: o.beam || H.B, draft: H.draft, height: H.draft + o.top, deckY: H.deck(0), ...o });
const ship = (name, paint, draw, extra) => ({ name, build({ env, seed = 1 }) {
  const data = cached(name + (seed % 3), () => { const k = new Kit(), turrets = [], m = draw(k, turrets, rng(17 + seed % 3)); return { geos: toGeometries(k), bones: k.bones, turrets, meta: m }; });
  const materials = createShipMaterials(env, paint[0], { ...paint[1], seed: seed % 97 }); extra?.pre?.(env, materials);
  const s = finishShip(data, materials, name); extra?.post?.(s, env, materials); return s;
} });

// ================================================================ HMS Royal Oak, 1939
function royalOak(k, T, r) {
  const H = makeHull(k, { L: 189, B: 27.0, draft: 9.2, N: 72, deckMat: 'wood', sheer: [[0, 9.6], [0.15, 8.5], [0.4, 7.5], [0.7, 7.3], [1, 7.9]], drops: [[0.727, 2.55]],
    wl: [[0, 0], [0.06, 0.2], [0.14, 0.5], [0.24, 0.84], [0.36, 0.99], [0.45, 1], [0.62, 1], [0.76, 0.87], [0.88, 0.56], [0.96, 0.25], [1, 0]], dk: [[0, 0], [0.03, 0.2], [0.1, 0.52], [0.2, 0.86], [0.32, 1], [0.66, 1], [0.8, 0.88], [0.9, 0.64], [0.96, 0.43], [0.985, 0.27], [0.997, 0.13], [1, 0]],
    full: [[0, 1.5], [0.15, 2.4], [0.35, 6], [0.62, 6], [0.78, 1.9], [0.88, 1.15], [1, 1.1]], flare: [[0, 1.5], [0.25, 1.2], [0.5, 1], [1, 1]], bow: [[-9.2, 1.5], [-6, 0], [-3, 0], [0, 1.6], [9.6, 1.4]], stern: [[-9.2, 26], [-6, 17], [-2.5, 7], [0, 1.5], [3, 0], [8, 0.4]], keel: [[0, -9.2], [1, -9.2]] });
  // anti-torpedo bulges
  k.mirror(() => { const rows = []; for (let i = 0; i <= 36; i++) { const s = lerp(0.17, 0.79, i / 36), f = Math.sin(Math.PI * i / 36) ** 0.8, row = []; for (let j = 0; j <= 9; j++) { const a = j / 9 * Math.PI, y = -3.4 - Math.cos(a) * 5.0, b = Math.max(0.2, H.half(s, y)) - 0.25; row.push([b + Math.sin(a) ** 0.75 * 2.5 * f, y, H.zAt(s, 0)]); } rows.push(row); } k.grid('hull', rows, { auto: false, flip: true }); });
  H.props([-7.2, 7.2], 70, -5.6, 1.45); H.props([-3.4, 3.4], 76.5, -6.2, 1.45); H.rudder(-1.5, 78, -8.4, -2, 6); H.rudder(1.5, 78, -8.4, -2, 6);
  H.anchor(-83, 6.3, 1.5); H.fcGear(-86, { len: 16, sc: 1.4, x: 2 }); H.bitts([-78, -66, -20, 10, 60, 78, 86], 1.0, 1.3);
  H.rail(-93, 42.6, { gap: 2.4 }); H.rail(43.2, 93.4, { gap: 2.4 });
  H.ports(-80, -42, z => H.deck(z) - 2.0, 2.6, 0.23); H.ports(-78, 78, 3.6, 2.8, 0.23); H.ports(44, 82, 4.4 - 0.0, 2.8, 0.2);
  H.staff(-93.6, 5); H.staff(93, 6.5, 1.4);
  // 6-inch casemates in the forecastle side
  k.mirror(() => { for (let i = 0; i < 6; i++) { const z = -33 + i * 7.2, x = H.w(z) - 0.9, y = H.deck(z) - 2.65; k.box('dark', x + 0.72, y + 0.05, z, 0.5, 2.3, 4.4); k.vcyl('upper', x + 0.55, y + 0.1, y + 2.35, z, 1.25, 1.2, 14); k.box('upper', x + 1.1, y + 2.35, z, 1.4, 0.18, 5.2); k.box('upper', x + 1.0, y - 0.15, z, 1.3, 0.18, 5.2); k.at(x + 0.9, y + 1.25, z, -Math.PI / 2 + (i < 3 ? 0.55 : i > 4 ? -0.5 : 0.1), () => { k.cyl('upper', [0, 0, 0], [0, 0, -2.6], 0.26, 0.2, 9); k.cyl('upper', [0, 0, -2.6], [0, 0, -5.4], 0.17, 0.13, 8); }); } });
  // main battery
  const yA = H.deck(-57) + 0.9, yB = H.deck(-42.5) + 3.75, yX = H.deck(36) + 3.75, yY = H.deck(50.5) + 0.9;
  for (const [z, y] of [[-57, yA], [-42.5, yB], [36, yX], [50.5, yY]]) barbette(k, 0, z, H.deck(z) - 0.3, y - 0.1, 4.75);
  addTurret(k, T, 0, yA, -57, G.rn15()); addTurret(k, T, 0, yB, -42.5, G.rn15()); addTurret(k, T, 0, yX, 36, G.rn15(true), { aft: true }); addTurret(k, T, 0, yY, 50.5, G.rn15(), { aft: true });
  for (const z of [-50, 43.6]) k.mirror(() => k.box('upper', 6.2, H.deck(z) - 0.1, z, 0.12, 1.3, 7)); // breakwaters
  // --- forward superstructure
  const d = 7.6; k.stackRings('upper', [[d - 0.3, 0, -33.4, 3.3, 3.7], [16.4, 0, -33.4, 3.2, 3.6], [16.7, 0, -33.4, 2.7, 3.1]], { seg: 22 }); k.box('dark', 0, 15.6, -36.95, 3.0, 0.22, 0.14);
  k.house(chamfer(0, -31.5, 4, 15.5, 2.5, 1), d - 0.2, 10.4, { ports: 2.6, deck: 'wood' });
  k.house(chamfer(0, -30.5, -16, 12.5, 2.4, 1), 10.4, 13.1); k.house(chamfer(0, -31, -18, 11.5, 2.4, 1), 13.1, 15.9);
  k.house(chamfer(0, -31.5, -19, 10.5, 2.6, 1), 15.9, 18.7, { doors: 0 }); const br = chamfer(0, -32.2, -20, 9.6, 2.6, 1); k.house(br, 18.7, 21.3, { ports: 0, doors: 0, rail: false }); k.windows(br, 19.8, 0.85, 0.95, 1.1, { to: 1 }); k.windows(br, 19.8, 0.85, 0.95, 1.6, { from: 2 });
  const cb = chamfer(0, -31.8, -21.5, 8.6, 2.4, 1); k.screen('upper', cb, 21.4, 1.35, { closed: true }); k.box('upper', 0, 21.4, -28.5, 2.4, 1.9, 2.2); F.rangefinder(k, 0, 21.4, -30.2, 3.6, 0.3);
  k.mirror(() => { k.prism('upper', [[4.6, -30.5], [8.6, -30.2], [8.6, -25], [4.6, -24]], 18.55, 18.75, { top: 'deck' }); k.screen('upper', [[4.6, -30.5], [8.6, -30.2], [8.6, -25], [4.6, -24]], 18.75, 1.2); k.cyl('metal', [8.0, 18.6, -28], [5.2, 14, -28], 0.12, 0.12, 5); F.searchlight(k, 7.2, 18.75, -26.4, 0.55, -1.2); F.aa(k, 7.6, 13.25, -21, { n: 4, len: 1.6, ry: -1.57 }); k.prism('upper', circle(7.4, -21, 2.0, 12), 13.0, 13.2, { top: 'deck' }); k.cyl('metal', [8.4, 13, -21], [6, 10.6, -21], 0.12, 0.12, 5); });
  // fore tripod with the big spotting top
  F.tripod(k, 0, 10, -24.5, 33.5, 5.2, 9.5, 0.55); const ft = chamfer(0, -27.8, -21, 6.6, 1.6, 1); k.prism('upper', ft, 30.2, 30.5, { top: 'deck' }); k.prism('upper', offset(ft, -0.15), 30.5, 32.0); k.prism('dark', offset(ft, -0.4), 32.0, 32.7); k.prism('upper', offset(ft, 0.1), 32.7, 33.1); k.prism('upper', offset(ft, -0.5), 33.1, 35.4, { scale: 0.95 }); k.windows(offset(ft, -0.5), 34.1, 0.6, 0.6, 1.0, { margin: 0.4 }); k.box('upper', 0, 28.0, -24.4, 4.2, 2.2, 3.6, { tw: 1.3, td: 1.3 });
  director(k, 0, 35.4, -24.4, 1.45, 4.6); k.cyl('metal', [0, 33, -21.4], [0, 49, -20.8], 0.24, 0.09, 7); F.yard(k, 0, 40.5, -21.1, 13, { to: [0.55, 21.6, -20.5], r: 0.13 }); F.yard(k, 0, 45.5, -20.9, 6, { r: 0.08 }); k.railRing(offset(ft, -0.7), 35.4);
  F.ladder(k, 0, 10.5, 30, -23.8, Math.PI); for (const y of [23.5, 26]) k.prism('upper', rect(0, -26.2, -20.5, 4.4), y, y + 0.15, { top: 'deck' }), k.railRing(rect(0, -26.1, -20.6, 4.2), y + 0.15);
  // funnel with clinker screen, searchlight platforms
  const fz = -8.5, fn = F.funnel(k, 0, 10, fz, 17.5, 2.75, 4.3, { cap: true, base: 1.12, pipes: 4, band: 0.1 });
  { const rows = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 + i / 14), c = Math.cos(a), s = Math.sin(a), h = 2.0 * Math.sin(Math.PI * i / 14) ** 0.5; rows.push([[c * 2.9, 27.2, fz + s * 4.5], [c * 2.95, 27.6 + h, fz + s * 4.6 + 0.25 * h]]); } k.grid('dark', rows, { auto: false, flip: true }); k.grid('dark', rows.map(q => q.map(p => [p[0] * 0.97, p[1], fz + (p[2] - fz) * 0.97])), { auto: false }); }
  k.mirror(() => { for (const z of [-12, -5]) { k.prism('upper', circle(4.6, z, 1.7, 12), 18.8, 19, { top: 'deck' }); k.railRing(circle(4.6, z, 1.6, 10), 19, { h: 1 }); F.lattice(k, [4.8, 10.4, z], [4.8, 18.8, z], 1.8, 1.8, 5); } }); const sl = []; for (const u of [-1, 1]) for (const z of [-12, -5]) sl.push(F.searchlight(k, u * 4.6, 19, z, 0.62, -u * 1.57));
  // amidships: twin 4-inch, pom-poms, vents, boats
  k.house(chamfer(0, 5.5, 29, 12, 1, 1), d - 0.3, 10.4, { deck: 'wood' }); k.house(chamfer(0, 9, 26, 8.5, 1, 1), 10.4, 13.2);
  k.mirror(() => { for (const z of [-9.5, 1.5]) { k.prism('upper', circle(10.2, z, 2.5, 14), 10.2, 10.5, { top: 'deck' }); k.vcyl('upper', 9.6, H.deck(z) - 0.1, 10.2, z, 1.2, 1.2, 12); k.at(10.2, 10.5, z, -Math.PI / 2, () => { k.vcyl('metal', 0, 0, 0.9, 0, 1.0, 0.6, 12); gunhouse(k, sym([[1.3, -1.3], [1.6, 0.2], [1.6, 1.1]]), sym([[1.1, 2.2, -0.7], [1.35, 2.35, 0.2], [1.35, 2.35, 1.0]]), 0.5); for (const x of [-0.35, 0.35]) k.cyl('upper', [x, 1.5, -0.6], [x, 2.3, -5.0], 0.13, 0.08, 7); }); }
    F.aa(k, 6.0, 13.35, -10.2, { n: 4, len: 1.7, ry: -1.57, tub: 1.7 }); k.prism('upper', circle(6.0, -10.2, 1.8, 12), 13.1, 13.35, { top: 'deck' }); k.vcyl('upper', 6, 10.4, 13.1, -10.2, 0.8, 0.8, 10);
    F.boat(k, 9.8, 8.6, 9.5, 11, 3); F.boat(k, 9.8, 8.6, 21, 10, 2.8); F.boatInDavits(k, 13.0, H.deck(26), 27.5, 8.5, 2.2); F.boat(k, 2.4, 13.6, 12, 9.5, 2.5, { mat: 'wood' });
    F.cowl(k, 3.6, 10.4, 6.6, 3.6, 0.5); F.cowl(k, 3.4, 10.4, -1.8, 3.4, 0.5); F.cowl(k, 4.4, 10.4, 1.2, 2.8, 0.45); for (const z of [-60, -66, 62, 68, 74]) F.mushroom(k, 3.5, H.deck(z), z, 1, 0.4); for (const z of [-12, -7]) F.raft(k, 7.55, 11.2, z, 0, 3, 1.6, 1.35); });
  // after superstructure, mainmast tripod with boat derrick
  k.house(chamfer(0, 14, 25.5, 6.5, 1, 1), 13.2, 16, { doors: 0 }); F.tripod(k, 0, 9, 16.5, 30.5, 4.4, 8, 0.5, 1); const mt = chamfer(0, 14, 19.4, 5, 1.2, 0.8); k.prism('upper', mt, 27.4, 27.7, { top: 'deck' }); k.screen('upper', mt, 27.7, 1.2, { closed: true }); k.prism('upper', offset(mt, -0.7), 27.7, 30.4); k.windows(offset(mt, -0.7), 29, 0.5, 0.5, 0.9, { margin: 0.3 });
  k.cyl('metal', [0, 30, 17.2], [0, 46, 17.8], 0.22, 0.08, 7); F.yard(k, 0, 37.5, 17.5, 9, { to: [0.6, 16, 20] }); director(k, 0, 16.1, 23.2, 1.2, 4.2); k.mirror(() => F.searchlight(k, 2.6, 16.1, 15.2, 0.55, 2.4));
  k.cyl('metal', [0, 12.6, 14.6], [0, 24.5, 1.5], 0.3, 0.18, 8); k.wire('metal', [0, 27, 15.8], [0, 24.5, 1.5], 0.05); k.wire('metal', [0.2, 24.5, 1.5], [0.2, 14, 2], 0.04); k.box('metal', 0.2, 13.5, 2, 0.4, 0.6, 0.4);
  k.box('upper', 0, H.deck(72) - 0.1, 72, 2.6, 0.8, 3.4); k.box('glass', 0, H.deck(72) + 0.72, 72, 1.8, 0.1, 2.6); lockers(k, H, r, 14, -78, -68); lockers(k, H, r, 10, 62, 84);
  aerials(k, [0, 45.3, -20.9], [0, 44, 17.8], 1.4, 3); k.stay('metal', [0, 48.6, -20.8], [0, 10.5, -91], 0.03); k.stay('metal', [0, 45.5, 17.8], [0, 6.5, 90], 0.03); for (const u of [-1, 1]) { k.wire('metal', [0, 44, -20.8], [u * 11.5, 8, -13], 0.03); k.wire('metal', [0, 41, 17.6], [u * 11.5, 7.6, 24], 0.03); }
  return meta(H, { beam: 31.1, top: 49, funnels: [fn], fires: [V(0, 14, -26), V(3, 11, 2), V(-3, 9, 28), V(0, 11, -42), V(0, 6.5, 62)], searchlights: sl });
}

// ================================================================ IJN heavy cruiser (Myoko / Takao)
function cruiserIJN(k, T, r) {
  const H = makeHull(k, { L: 203.8, B: 20.7, draft: 6.3, N: 72, sheer: [[0, 9.4], [0.12, 8.2], [0.3, 7.4], [0.48, 7.1], [0.72, 5.3], [0.86, 4.8], [1, 4.9]],
    wl: [[0, 0], [0.07, 0.17], [0.16, 0.45], [0.28, 0.79], [0.42, 0.98], [0.5, 1], [0.62, 0.98], [0.78, 0.8], [0.9, 0.5], [0.97, 0.2], [1, 0]], dk: [[0, 0], [0.03, 0.17], [0.1, 0.46], [0.2, 0.76], [0.35, 0.97], [0.5, 1], [0.64, 0.98], [0.8, 0.82], [0.91, 0.6], [0.965, 0.42], [0.988, 0.26], [0.997, 0.13], [1, 0]],
    full: [[0, 1.4], [0.15, 2], [0.4, 5], [0.62, 5], [0.8, 1.8], [0.9, 1.2], [1, 1.1]], flare: [[0, 2.0], [0.2, 1.7], [0.4, 1.2], [1, 1]], bow: [[-6.3, 9], [-4, 6.8], [0, 5.2], [3, 4.0], [6, 2.0], [9.4, 0]], stern: [[-6.3, 30], [-4, 18], [-1.5, 6], [0, 2.4], [4.8, 0]] });
  // bulge
  k.mirror(() => { const rows = []; for (let i = 0; i <= 30; i++) { const s = lerp(0.24, 0.74, i / 30), f = Math.sin(Math.PI * i / 30) ** 0.5, row = []; for (let j = 0; j <= 7; j++) { const a = j / 7 * Math.PI, y = -1.9 - Math.cos(a) * 3.3; row.push([Math.max(0.2, H.half(s, y)) - 0.2 + Math.sin(a) ** 0.8 * 1.0 * f, y, H.zAt(s, 0)]); } rows.push(row); } k.grid('hull', rows, { auto: false, flip: true }); });
  H.props([-6.2, -2.8, 2.8, 6.2], 80, -3.9, 1.7, {}); H.rudder(0, 90, -5.6, -0.8, 6);
  H.anchor(-88, 6.6, 1.2); H.fcGear(-92, { len: 13, sc: 1.2, x: 1.4 }); H.bitts([-84, -60, -14, 20, 74, 92], 0.8, 1.1); H.rail(-100.5, 100.6, { gap: 2.4 });
  H.ports(-86, 88, z => H.deck(z) - 1.9, 2.5, 0.2); H.ports(-82, -45, z => H.deck(z) - 4.2, 2.5, 0.2); H.ports(-40, 60, 1.75, 2.7, 0.18);
  H.staff(-100, 4); F.ensignStaff(k, H, 99.5, 6);
  const D = z => H.deck(z), tz = [-68, -56.5, -45, 55, 67], lift = [0.7, 3.4, 0.7, 3.5, 0.7];
  tz.forEach((z, i) => { barbette(k, 0, z, D(z) - 0.3, D(z) + lift[i] - 0.1, 3.0); addTurret(k, T, 0, D(z) + lift[i], z, G.ijn8(), { aft: i >= 2 }); });
  k.mirror(() => { k.prism('upper', [[0, -76.4], [6.0, -72.5], [6.0, -72.3], [0, -76.1]], D(-74) - 0.1, D(-74) + 1.2); });
  // --- pagoda bridge
  const b0 = D(-30) - 0.3, lv = [[-37.5, -12, 14, 3.2], [-37, -14, 12.6, 2.9], [-36.6, -16, 11.4, 2.7], [-36.9, -17.5, 10.8, 2.6], [-35.4, -18.5, 9.0, 2.5], [-35.9, -21, 8.8, 2.4]]; let y = b0;
  lv.forEach(([a, b, w, h], i) => { const p = bullet(0, a, b, w, w * 0.42, 8); k.house(p, y, y + h, { ports: i === 3 || i === 5 ? 0 : 1.9, doors: i < 2 ? 8 : 0, round: false, ph: 1.55, over: 0.35 }); if (i === 3 || i === 5) k.windows(p, y + 1.25, 0.72, 0.8, 0.95, { margin: 0.12, from: 0, to: 7 }); if (i === 3 || i === 5) k.windows(p, y + 1.25, 0.7, 0.7, 1.4, { from: 8, to: 8 }), k.windows(p, y + 1.25, 0.7, 0.7, 1.4, { from: 10, to: 10 }); y += h; });
  k.screen('upper', bullet(0, -35.4, -20, 8.6, 3.6, 8), y + 0.1, 1.2, { closed: true }); k.prism('upper', bullet(0, -32.5, -23, 5.6, 2.4, 6), y, y + 2.4, { top: 'deck' }); k.vcyl('upper', 0, y + 2.4, y + 3.4, -28.5, 1.7, 1.6, 16); k.cyl('upper', [-3.3, y + 4.0, -28.3], [3.3, y + 4.0, -28.3], 0.42, 0.42, 10); gunhouseAt(k, 0, y + 3.2, -28.5, 1.35); k.vcyl('upper', 0, y + 2.4, y + 4.2, -24.4, 1.1, 1.0, 12); k.ball('upper', 0, y + 4.2, -24.4, 1.15, 0.8, 1.15, 12, { half: true });
  const yb = y; k.mirror(() => { F.rangefinder(k, 3.9, b0 + 11.5, -24, 2.2, 0.26); k.prism('upper', circle(6.0, -22.5, 1.7, 12), b0 + 11.2, b0 + 11.4, { top: 'deck' }); k.railRing(circle(6.0, -22.5, 1.6, 10), b0 + 11.4); k.cyl('metal', [6.6, b0 + 11.2, -22.5], [4.8, b0 + 8.4, -22.5], 0.12, 0.12, 5); F.searchlight(k, 6.2, b0 + 11.4, -22.5, 0.5, -1.4); F.aa(k, 6.6, b0 + 6.4, -17, { n: 2, len: 1.8, ry: -1.3, tub: 1.4 }); k.prism('upper', circle(6.6, -17, 1.5, 12), b0 + 6.1, b0 + 6.4); k.cyl('metal', [7.2, b0 + 6.1, -17], [5.6, b0 + 3.6, -17], 0.12, 0.12, 5); });
  F.tripod(k, 0, 9.8, -14.6, 31.5, 3.0, 5.2, 0.36); k.prism('upper', rect(0, -15.8, -11.6, 3.6), 26.6, 26.8, { top: 'deck' }); k.railRing(rect(0, -15.7, -11.7, 3.4), 26.8); mattress(k, 0, 29.4, -15.6, 3.6, 2.8); k.cyl('metal', [0, 31, -14.5], [0, 41, -13.9], 0.17, 0.07, 6); F.yard(k, 0, 33.2, -14.4, 11, { to: [0.4, b0 + 11, -17] }); F.yard(k, 0, 37.5, -14.1, 5, { r: 0.07 });
  // --- shelter deck amidships, trunked raked funnels
  const S = chamfer(0, -13, 27, 13.5, 1, 1), sy = 9.9; k.house(S, D(26) - 0.3, sy, { ports: 2.6, doors: 6 });
  const f1 = F.funnel(k, 0, sy, -5.8, 13.6, 2.35, 3.5, { rake: 5.2, base: 1.18, pipes: 4, slope: 0.45, band: 0.13 });
  k.stackRings('upper', [[sy, 0, 3.4, 2.1, 2.6], [sy + 3.4, 0, 2.7, 1.9, 2.2], [sy + 7.0, 0, 0.7, 1.7, 1.5]], { seg: 18 }); // trunk from the after boiler room
  const f2 = F.funnel(k, 0, sy, 11.6, 11.2, 1.7, 2.2, { rake: 2.2, base: 1.15, pipes: 2, slope: 0.25, band: 0.13 });
  k.mirror(() => { F.cowl(k, 4.8, sy, -10.6, 2.0, 0.45); F.cowl(k, 4.9, sy, 1.2, 1.8, 0.45); F.cowl(k, 3.4, sy, 7.6, 2.0, 0.45); F.cowl(k, 3.8, sy, 17.2, 1.8, 0.4); for (const z of [-6, 14]) { k.prism('upper', circle(8.2, z, 2.4, 14), sy - 0.1, sy + 0.12, { top: 'deck' }); k.vcyl('upper', 8.2, D(z) - 0.1, sy, z, 1.0, 1.0, 10); k.at(8.2, sy + 0.12, z, -Math.PI / 2, () => { k.vcyl('metal', 0, 0, 0.9, 0, 1.1, 0.8, 12); gunhouse(k, sym([[1.3, -1.2], [1.6, 0.3], [1.5, 1.2]]), sym([[1.1, 2.1, -0.6], [1.4, 2.2, 0.3], [1.3, 2.2, 1.1]]), 0.6); for (const x of [-0.35, 0.35]) k.cyl('upper', [x, 1.5, -0.6], [x, 2.5, -4.8], 0.12, 0.07, 7); }); }
    k.prism('upper', circle(5.2, 5.0, 1.9, 12), 14.6, 14.8, { top: 'deck' }); F.lattice(k, [5.2, sy, 5], [5.2, 14.6, 5], 1.6, 1.6, 4); k.railRing(circle(5.2, 5, 1.8, 10), 14.8); F.aa(k, 5.4, sy + 0.1, 21.5, { n: 3, len: 1.8, ry: -1.4, tub: 1.5 });
    F.boatInDavits(k, 9.0, D(21), 23.5, 9, 2.3, 4); for (let i = 0; i < 2; i++) { const z = 5 + i * 0 - 4 + i * 11, q = H.shell(z, D(z) - 2.2); k.box('dark', q.p[0] - 0.12, D(z) - 3.2, z, 0.4, 1.9, 5.4); k.at(q.p[0] - 0.8, D(z) - 2.35, z, -Math.PI / 2 + 0.3, () => { for (const x of [-1.1, -0.37, 0.37, 1.1]) k.cyl('metal', [x, 0, 1], [x, 0, -1.7], 0.32, 0.32, 9); }); }
    for (const z of [-34, -30, -26]) F.raft(k, 7.35, b0 + 1.4, z, 0, 2.6, 1.5, 1.4); });
  const sl = []; for (const u of [-1, 1]) sl.push(F.searchlight(k, u * 5.2, 14.8, 5, 0.65, -u * 1.57));
  // --- mainmast, aircraft deck, catapults, floatplane
  const ad = D(38) + 2.6; k.prism('upper', chamfer(0, 27, 48.5, 15.5, 1, 3), D(48) - 0.3, ad, { top: 'deck' }); k.ports(chamfer(0, 27, 48.5, 15.5, 1, 3), D(48) + 1.5, 2.6, 0.2); k.railRing(chamfer(0, 27.2, 48.3, 15.3, 1, 3), ad);
  k.house(chamfer(0, 19.6, 27, 8, 0.8, 0.8), sy, 13, { ports: 2 }); F.tripod(k, 0, ad - 0.1, 23.5, 27, 3.4, 5.4, 0.36, 1); k.cyl('metal', [0, 26.6, 23.6], [0, 37, 24.3], 0.17, 0.07, 6); F.yard(k, 0, 29.5, 23.8, 8, { to: [0.5, 13, 26] }); k.prism('upper', rect(0, 22.6, 25.4, 3), 21.4, 21.6, { top: 'deck' }); k.railRing(rect(0, 22.7, 25.3, 2.9), 21.6); director(k, 0, 13.1, 21.4, 1.0, 3.4);
  k.cyl('metal', [0, 13.4, 25.4], [0, 19.5, 41], 0.28, 0.16, 8); k.wire('metal', [0, 26.4, 23.8], [0, 19.5, 41], 0.045); k.wire('metal', [0, 19.5, 41], [0, 11.5, 41.2], 0.04);
  k.mirror(() => { k.vcyl('metal', 8.6, D(34) - 0.2, ad + 0.6, 34, 1.0, 0.9, 12); k.at(8.6, ad + 0.6, 34, 0.12, () => { for (const x of [-0.6, 0.6]) k.box('metal', x, 0, 0, 0.18, 0.7, 18); for (let z = -8; z < 8; z += 1.6) { k.wire('metal', [-0.6, 0.05, z], [0.6, 0.6, z + 1.6], 0.05); k.wire('metal', [0.6, 0.05, z], [-0.6, 0.6, z + 1.6], 0.05); } }); });
  floatplane(k, 8.7, ad + 1.4, 34.5, 0.12); floatplane(k, -3.2, ad + 0.2, 40, 0.4);
  k.house(chamfer(0, 48.5, 60, 9, 1, 1), D(56) - 0.2, D(55) + 2.7, { ports: 2.2, rail: false }); lockers(k, H, r, 12, -92, -76); lockers(k, H, r, 12, 74, 94); k.mirror(() => { for (const z of [76, 82]) F.aa(k, 4.2, D(z), z, { n: 2, len: 1.8, ry: -1.8 }); F.mushroom(k, 2, D(86), 86); });
  aerials(k, [0, 37.4, -14.1], [0, 36, 24.3], 1.2, 3); k.stay('metal', [0, 40.6, -13.9], [0, D(-98) + 1, -98], 0.03); k.stay('metal', [0, 36.6, 24.3], [0, 6.5, 96], 0.03); for (const u of [-1, 1]) { k.wire('metal', [0, 35, -14.2], [u * 8.5, 8, -8], 0.03); k.wire('metal', [0, 31, 24], [u * 7, 9, 31], 0.03); }
  return meta(H, { top: 41, funnels: [f1, f2], fires: [V(0, yb - 4, -26), V(0, 11, 4), V(3, ad + 0.5, 38), V(0, D(-56) + 1, -56), V(0, 6, 76)], searchlights: sl });
}
// twin-float reconnaissance seaplane (Jake style), nose forward
function floatplane(k, x, y, z, ry) { k.at(x, y, z, ry, () => {
  const fus = [[-4.9, 0.55, 0], [-4.6, 0.72, 0], [-3.2, 0.75, 0.05], [-0.5, 0.7, 0.15], [2.5, 0.45, 0.1], [5.4, 0.12, 0.25]].map(([zz, rr, dy]) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.283185; return [Math.cos(a) * rr * 0.9, 2.7 + dy + Math.sin(a) * rr * 1.1, zz]; })); k.grid('upper', fus, { closed: true, capStart: true, capEnd: true, capMat: 'dark' });
  k.mirror(() => { const w = [[0.4, 2.35, -2.0, 2.5, 0.32], [4.4, 2.75, -1.6, 1.7, 0.2], [5.0, 3.6, -1.5, 1.6, 0.18], [4.4, 5.0, -1.4, 1.2, 0.1]].map(([a, b, c, ch, t]) => [[a, b, c - ch * 0.4], [a, b + t, c], [a, b, c + ch * 0.6], [a, b - t * 0.4, c]]); k.grid('upper', w, { closed: true, capStart: true, capEnd: true }); // wing, outer panel folded up
    const t = [[0.1, 3.0, 4.9, 1.3, 0.08], [2.1, 3.1, 5.0, 0.8, 0.05]].map(([a, b, c, ch, q]) => [[a, b, c - ch * 0.5], [a, b + q, c], [a, b, c + ch * 0.5], [a, b - q, c]]); k.grid('upper', t, { closed: true, capStart: true, capEnd: true });
    k.stackRings('upper', [[0, 0, 0, 0.01, 0.01], [0.01, 0, 0, 0.01, 0.01]], { seg: 3 }); const fl = [[-5.3, 0.12, 0.35], [-4.2, 0.4, 0.05], [-1, 0.46, 0], [1.4, 0.4, 0.05], [3.6, 0.1, 0.35]].map(([zz, rr, dy]) => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 6.283185; return [1.9 + Math.cos(a) * rr, 0.5 + dy + Math.sin(a) * rr, zz]; })); k.grid('upper', fl, { closed: true, capStart: true, capEnd: true }); for (const q of [-2.6, 0]) { k.cyl('metal', [1.9, 0.9, q], [1.0, 2.5, q + 0.3], 0.08, 0.08, 5); k.cyl('metal', [1.9, 0.9, q], [2.6, 2.6, q + 0.3], 0.06, 0.06, 5); } });
  k.fin('upper', [[3.9, 3.05], [4.7, 4.6], [5.5, 4.6], [5.7, 3.0]], 0.12); k.stackRings('glass', [[3.2, 0, -0.6, 0.45, 2.3], [3.75, 0, -0.6, 0.36, 1.9], [3.95, 0, -0.6, 0.15, 1.3]], { seg: 10 }); k.disc('dark', [0, 2.7, -4.95], [0, 0, -1], 0.5, 10); for (const a of [0.4, 2.5, 4.6]) k.wire('metal', [0, 2.7, -5.05], [Math.cos(a) * 1.5, 2.7 + Math.sin(a) * 1.5, -5.05], 0.09);
  k.box('metal', 0, 0, -1, 4.2, 0.12, 0.3); k.box('metal', 0, 0, 1, 4.2, 0.12, 0.3); }); }

// ================================================================ IJN destroyer (Fubuki)
function destroyerIJN(k, T, r) {
  const H = makeHull(k, { L: 118.4, B: 10.4, draft: 3.3, sheer: [[0, 7.3], [0.1, 6.3], [0.22, 5.6], [0.4, 5.1], [1, 5.0]], drops: [[0.36, 2.25]],
    wl: [[0, 0], [0.08, 0.2], [0.2, 0.56], [0.34, 0.9], [0.46, 1], [0.6, 1], [0.76, 0.88], [0.9, 0.6], [0.965, 0.37], [0.99, 0.2], [1, 0]], dk: [[0, 0], [0.03, 0.2], [0.1, 0.5], [0.2, 0.79], [0.32, 0.97], [0.45, 1], [0.7, 0.97], [0.86, 0.8], [0.94, 0.63], [0.975, 0.48], [0.991, 0.33], [0.998, 0.17], [1, 0]],
    full: [[0, 1.3], [0.2, 2], [0.45, 3.6], [0.65, 3.4], [0.85, 2.2], [1, 1.5]], flare: [[0, 2.1], [0.2, 1.8], [0.36, 1.2], [0.5, 1], [1, 1]], bow: [[-3.3, 5.4], [-1.5, 4.3], [0, 3.6], [2.5, 2.7], [5, 1.2], [7.3, 0]], stern: [[-3.3, 16], [-1.4, 5], [0, 1.6], [2.7, 0]] });
  const D = H.deck; H.props([-2.3, 2.3], 49, -2.7, 1.55); H.rudder(0, 54, -3.4, -0.5, 3.4, 0.2);
  H.anchor(-49.5, 4.6, 0.8); H.fcGear(-54, { len: 9, sc: 0.8, x: 0.8 }); H.bitts([-47, -22, -6, 24, 50], 0.5, 0.8); H.rail(-58, -16.8, { gap: 2 }); H.rail(-16.3, 57.8, { gap: 2 }); H.staff(-58.2, 3); F.ensignStaff(k, H, 57.6, 4);
  H.ports(-49, -18, z => D(z) - 1.4, 1.9, 0.17); H.ports(-46, -18, z => D(z) - 3.3, 2.1, 0.17); H.ports(26, 50, z => D(z) - 1.3, 2.2, 0.15);
  k.mirror(() => k.prism('upper', [[0, -44], [3.0, -42], [3.0, -41.85], [0, -43.8]], D(-43) - 0.05, D(-43) + 0.9));
  // guns
  addTurret(k, T, 0, D(-37) + 0.4, -37, G.ijn5()); barbette(k, 0, -37, D(-37) - 0.2, D(-37) + 0.3, 1.8);
  const ay = D(36) + 2.55; addTurret(k, T, 0, ay + 0.35, 32, G.ijn5(), { aft: true }); addTurret(k, T, 0, D(41) + 0.4, 41, G.ijn5(), { aft: true }); barbette(k, 0, 41, D(41) - 0.2, D(41) + 0.3, 1.8);
  // bridge
  const b0 = D(-25) - 0.2, L1 = bullet(0, -32.5, -19, 7.2, 2.6, 8), L2 = bullet(0, -31.6, -20.5, 6.4, 2.6, 8), L3 = bullet(0, -31.2, -21.5, 6.0, 2.6, 8), L4 = bullet(0, -30.8, -23, 5.4, 2.4, 8);
  k.house(L1, b0, b0 + 2.6, { ports: 1.7, doors: 5 }); k.house(L2, b0 + 2.6, b0 + 5.0, { ports: 1.7, doors: 0 }); k.house(L3, b0 + 5.0, b0 + 7.4, { ports: 0, doors: 0, rail: false }); k.windows(L3, b0 + 6.1, 0.62, 0.8, 0.85, { margin: 0.1, to: 7 }); k.windows(L3, b0 + 6.1, 0.62, 0.8, 1.1, { from: 8 });
  k.screen('upper', L4, b0 + 7.5, 1.1, { closed: true }); k.prism('upper', bullet(0, -28.5, -24.5, 3, 1.4, 6), b0 + 7.4, b0 + 9.2, { top: 'deck' }); F.rangefinder(k, 0, b0 + 9.1, -26.6, 3.2, 0.3); gunhouseAt(k, 0, b0 + 7.5, -29.3, 0.62);
  k.mirror(() => { k.prism('upper', [[2.9, -28], [4.7, -27.6], [4.7, -24.6], [2.9, -24.2]], b0 + 4.95, b0 + 5.1, { top: 'deck' }); k.screen('upper', [[2.9, -28], [4.7, -27.6], [4.7, -24.6], [2.9, -24.2]], b0 + 5.1, 1.05); k.wire('metal', [4.5, b0 + 5, -26], [3.3, b0 + 2.8, -26], 0.07); F.aa(k, 2.3, b0 + 5.1, -20.8, { n: 2, len: 1.5, ry: -2.4 }); });
  const sl = [F.searchlight(k, 0, b0 + 7.5, -22.4, 0.35)];
  F.tripod(k, 0, D(-17) - 0.1, -19.6, 18.5, 1.9, 2.8, 0.2); k.cyl('metal', [0, 18, -19.4], [0, 27, -18.8], 0.12, 0.05, 6); F.yard(k, 0, 19.2, -19.3, 6.5, { to: [0.5, b0 + 5.2, -21], r: 0.07 }); k.prism('upper', circle(0, -19.8, 0.8, 8), 16.3, 17.2);
  // funnels, both with a strong rake
  const f1 = F.funnel(k, 0, D(-9) - 0.1, -11.4, 9.6, 1.35, 2.0, { rake: 2.5, base: 1.4, pipes: 2, slope: 0.3, band: 0.12 }), f2 = F.funnel(k, 0, D(6) - 0.1, 5.2, 8.8, 1.25, 1.75, { rake: 2.3, base: 1.45, pipes: 2, slope: 0.28, band: 0.12 });
  for (const z of [-11, 5.8]) k.house(chamfer(0, z - 3.4, z + 3.6, 4.4, 0.8, 0.8), D(z) - 0.1, D(z) + 1.7, { ports: 0, doors: 3, rail: false }); k.mirror(() => { for (const z of [-14, -7.6, 2.8, 9.2]) F.cowl(k, 1.8, D(z) + 1.6, z, 1.3, 0.42, -0.4); });
  // torpedo tubes: three triple mounts
  for (const z of [-2.3, 14.4, 23]) F.torpedoTubes(k, 0, D(z), z, { n: 3, len: 8.6, ry: z > 20 ? Math.PI : 0 }); k.mirror(() => { F.torpedoDavit(k, 3.6, D(-5), -5.2); F.torpedoDavit(k, 3.6, D(18), 18.6); k.box('upper', 3.4, D(8), 9, 1.0, 1.1, 7.5); });
  k.prism('upper', circle(0, 10.6, 1.4, 12), 6.3, 6.5, { top: 'deck' }); k.vcyl('upper', 0, D(10), 6.3, 10.6, 0.5, 0.5, 9); k.railRing(circle(0, 10.6, 1.35, 9), 6.5); sl.push(F.searchlight(k, 0, 6.5, 10.6, 0.5, 1.57));
  // after deckhouse
  k.house(chamfer(0, 27.2, 37, 5.4, 0.7, 0.7), D(32) - 0.2, ay, { ports: 1.9, doors: 4, rail: false }); barbette(k, 0, 32, ay, ay + 0.3, 1.8); k.cyl('metal', [0, ay, 28], [0, 16.5, 28.8], 0.17, 0.06, 6); F.yard(k, 0, 13.5, 28.6, 3.4, { r: 0.05 }); k.mirror(() => { F.aa(k, 1.7, ay + 0.1, 28.4, { n: 2, len: 1.5, ry: -1.7 }); k.cyl('metal', [0, 13, 28.6], [1.7, ay, 26.6 + 1], 0.07, 0.07, 5); });
  // boats, rafts, depth charges, paravanes
  k.mirror(() => { F.boatInDavits(k, 4.3, D(-13), -11, 6.5, 1.8, 3.2); F.boatInDavits(k, 4.2, D(2), 1.5, 6, 1.7, 3.0); F.kgun(k, 2.8, D(47), 47); F.dcStow(k, 3.0, D(44), 43.6, 4); k.cyl('metal', [3.4, D(51), 51], [3.4, D(51) + 2.6, 51], 0.08, 0.07, 5); k.cyl('metal', [3.4, D(51) + 2.6, 51], [4.6, D(51) + 3, 53.4], 0.07, 0.05, 5); F.raft(k, 2.25, D(14) + 1.0, 28.6, 0, 2.2, 1.3, 1.4); });
  k.mirror(() => F.dcRack(k, 1.3, D(55), 55, 4.2, 6)); lockers(k, H, r, 10, 44, 53, 0.8); lockers(k, H, r, 6, -50, -41, 0.6);
  k.stay('metal', [0, 26.6, -18.8], [0, D(-57) + 1, -57.4], 0.028); aerials(k, [0, 19.6, -19.2], [0, 16, 28.8], 1.0, 3); k.stay('metal', [0, 16.3, 28.8], [0, D(56) + 3.5, 57], 0.024); for (const u of [-1, 1]) k.wire('metal', [0, 24, -19], [u * 4.8, D(-15), -15], 0.028);
  return meta(H, { top: 27, funnels: [f1, f2], fires: [V(0, 9, -26), V(0, 4, 0), V(0, 6, 30), V(0, 6, -37)], searchlights: sl, racks: [V(-1.3, D(58) + 0.4, 58.6), V(1.3, D(58) + 0.4, 58.6)] });
}

// ================================================================ RN destroyer (V & W class, escort fit)
function destroyerRN(k, T, r) {
  const H = makeHull(k, { L: 95.1, B: 9.0, draft: 3.2, sheer: [[0, 6.5], [0.12, 5.7], [0.3, 5.05], [0.5, 4.8], [1, 5.0]], drops: [[0.345, 2.25]],
    wl: [[0, 0], [0.08, 0.24], [0.2, 0.62], [0.34, 0.92], [0.46, 1], [0.6, 1], [0.76, 0.87], [0.9, 0.57], [0.965, 0.34], [0.99, 0.18], [1, 0]], dk: [[0, 0], [0.03, 0.18], [0.1, 0.48], [0.2, 0.78], [0.32, 0.96], [0.45, 1], [0.7, 0.96], [0.86, 0.78], [0.94, 0.61], [0.975, 0.47], [0.991, 0.32], [0.998, 0.16], [1, 0]],
    full: [[0, 1.3], [0.2, 2], [0.45, 3.4], [0.65, 3.2], [0.85, 2.1], [1, 1.5]], flare: [[0, 1.5], [0.2, 1.4], [0.4, 1], [1, 1]], bow: [[-3.2, 2.2], [-1.6, 1.4], [0, 1.0], [6.5, 0]], stern: [[-3.2, 12], [-1.4, 4], [0, 1.2], [2.7, 0]] });
  const D = H.deck; H.props([-2.0, 2.0], 39.5, -2.5, 1.4); H.rudder(0, 43.5, -3.2, -0.5, 3, 0.18);
  H.anchor(-41, 4.4, 0.75); H.fcGear(-43.5, { len: 7, sc: 0.75, x: 0.75 }); H.bitts([-37, -18, -5, 18, 40], 0.45, 0.75); H.rail(-46.8, -15.2, { gap: 2 }); H.rail(-14.4, 46.6, { gap: 2 }); H.staff(-46.8, 3); F.ensignStaff(k, H, 46.4, 3.8);
  H.ports(-40, -16, z => D(z) - 1.3, 1.8, 0.16); H.ports(-38, -16, z => D(z) - 3.1, 2, 0.16); H.ports(20, 40, z => D(z) - 1.2, 2.2, 0.15);
  // guns A B X Y
  addTurret(k, T, 0, D(-32) + 0.1, -32, G.rn4()); const by = D(-25) + 2.45; k.house(bullet(0, -28.2, -21, 5.4, 2.0, 8), D(-22) - 0.1, by, { ports: 1.8, doors: 0 }); addTurret(k, T, 0, by + 0.15, -25.4, G.rn4());
  const xy = D(25) + 2.4; k.house(chamfer(0, 17, 27.6, 4.8, 0.6, 1.2), D(24) - 0.2, xy, { ports: 1.9, doors: 4 }); addTurret(k, T, 0, xy + 0.15, 25, G.rn4(), { aft: true }); addTurret(k, T, 0, D(32) + 0.1, 32, G.rn4(), { aft: true });
  // bridge
  const b0 = D(-19) - 0.2, L1 = chamfer(0, -22, -14.8, 6.6, 1.2, 0.5), L2 = chamfer(0, -21.6, -15.8, 5.6, 1.4, 0.5), L3 = chamfer(0, -21.9, -16.4, 5.4, 1.5, 0.5);
  k.house(L1, b0, b0 + 2.6, { ports: 1.8, doors: 4 }); k.house(L2, b0 + 2.6, b0 + 4.9, { ports: 1.7, doors: 0 }); k.prism('upper', L3, b0 + 4.9, b0 + 5.1, { top: 'deck' }); k.house(offset(L3, -0.1), b0 + 5.0, b0 + 6.9, { ports: 0, doors: 0, rail: false }); k.windows(offset(L3, -0.1), b0 + 5.75, 0.62, 0.72, 0.85, { margin: 0.2, to: 2 }); k.windows(offset(L3, -0.1), b0 + 5.75, 0.62, 0.72, 0.85, { margin: 0.2, from: 6 }); k.screen('upper', offset(L3, 0.1), b0 + 6.9, 1.15, { closed: true });
  k.box('upper', 0, b0 + 7, -19.4, 1.2, 1.2, 1.2); F.rangefinder(k, 0, b0 + 7, -17.4, 2.4, 0.22); const sl = [];
  k.mirror(() => { k.prism('upper', [[2.6, -20.4], [4.4, -20], [4.4, -17.4], [2.6, -17]], b0 + 4.9, b0 + 5.05, { top: 'deck' }); k.screen('upper', [[2.6, -20.4], [4.4, -20], [4.4, -17.4], [2.6, -17]], b0 + 5.05, 1.05); k.wire('metal', [4.3, b0 + 4.9, -18.7], [3, b0 + 2.8, -18.7], 0.07); F.aa(k, 3.6, b0 + 5.05, -18.2, { n: 1, len: 1.7, ry: -1.4 }); });
  // tripod foremast with lantern RDF
  F.tripod(k, 0, D(-14) - 0.05, -14.4, 18.2, 1.7, 2.2, 0.17); k.cyl('metal', [0, 18, -14.3], [0, 27, -13.7], 0.12, 0.05, 6); F.yard(k, 0, 20.2, -14.2, 6.4, { to: [0.45, b0 + 5.2, -16.6], r: 0.07 }); k.vcyl('upper', 0, 15.2, 16.4, -14.8, 0.65, 0.7, 10); 
  // thin tall forefunnel, thick after funnel
  const f1 = F.funnel(k, 0, D(-9) - 0.1, -9.8, 11.2, 0.92, 1.0, { rake: 0.5, base: 1.5, pipes: 2, band: 0.07, seg: 18 }), f2 = F.funnel(k, 0, D(-1) - 0.1, -1.6, 8.8, 1.2, 1.9, { rake: 0.45, base: 1.35, pipes: 2, band: 0.08 });
  k.house(chamfer(0, -12.8, 3.2, 4.4, 0.7, 0.7), D(0) - 0.1, D(0) + 1.7, { ports: 0, doors: 5, rail: false }); k.mirror(() => { for (const z of [-12, -6.2, -4.6, 2.2]) F.cowl(k, 1.5, D(z) + 1.6, z, 1.5, 0.34); F.boatInDavits(k, 3.95, D(-10), -10, 6.6, 1.8, 3.2); F.boatInDavits(k, 3.9, D(0), -1.4, 6, 1.7, 3); });
  k.house(rect(0, 4.4, 6.4, 1.8), D(5) - 0.1, D(5) + 2.3, { ports: 0, doors: 0 }); sl.push(F.searchlight(k, 0, D(5) + 2.45, 5.4, 0.5, 1.57)); k.mirror(() => F.aa(k, 2.6, D(5), 5.2, { n: 2, len: 1.5, ry: -1.5, shield: true }));
  F.torpedoTubes(k, 0, D(11.5), 11.6, { n: 3, len: 7.6, shield: false }); F.torpedoDavit(k, 3.0, D(8), 7.8); F.torpedoDavit(k, -3.0, D(15), 15.4);
  k.cyl('metal', [0, xy, 18.4], [0, 15.5, 19], 0.14, 0.05, 6); F.yard(k, 0, 13, 18.8, 3, { r: 0.05 });
  k.mirror(() => { F.kgun(k, 2.4, D(36.4), 36.4); F.kgun(k, 2.9, D(17), 16.2); F.dcRack(k, 1.25, D(43), 43, 4.4, 6); F.raft(k, 2.62, D(20) + 0.7, 20, 0, 2.2, 1.3, 1.4); F.raft(k, 1.6, xy + 0.15, 20.4, 0, 2.2, 1.3); F.mushroom(k, 1.6, D(-36), -36, 0.7, 0.3); }); lockers(k, H, r, 8, 34, 41, 0.6); lockers(k, H, r, 5, -40, -36, 0.5);
  k.stay('metal', [0, 26.6, -13.7], [0, D(-46) + 1, -46], 0.026); aerials(k, [0, 20.4, -14.2], [0, 15, 19], 0.9, 2); k.stay('metal', [0, 15.2, 19], [0, D(45) + 3, 46], 0.024); for (const u of [-1, 1]) k.wire('metal', [0, 23, -14], [u * 4, D(-10), -10.5], 0.026);
  return meta(H, { top: 27, funnels: [f1, f2], fires: [V(0, 8, -18), V(0, 4.5, 2), V(0, 5, 21), V(0, 5, -30)], searchlights: sl, racks: [V(-1.25, D(46) + 0.4, 46.8), V(1.25, D(46) + 0.4, 46.8)] });
}

// ================================================================ Flower-class corvette
function corvette(k, T, r) {
  const H = makeHull(k, { L: 62.5, B: 10.1, draft: 3.9, N: 56, sheer: [[0, 7.7], [0.1, 6.6], [0.25, 5.5], [0.42, 5.0], [0.7, 5.05], [1, 5.9]], drops: [[0.37, 2.3]],
    wl: [[0, 0], [0.07, 0.19], [0.17, 0.55], [0.3, 0.92], [0.42, 1], [0.62, 1], [0.78, 0.86], [0.9, 0.56], [0.97, 0.26], [1, 0]], dk: [[0, 0], [0.02, 0.28], [0.07, 0.6], [0.16, 0.86], [0.28, 0.98], [0.4, 1], [0.7, 0.98], [0.84, 0.86], [0.92, 0.68], [0.965, 0.49], [0.988, 0.31], [0.997, 0.16], [1, 0]],
    full: [[0, 1.4], [0.2, 2.2], [0.45, 3.6], [0.62, 3.4], [0.85, 1.9], [1, 1.2]], flare: [[0, 1.9], [0.2, 1.7], [0.4, 1.1], [1, 1]], bow: [[-3.9, 4.4], [-2.4, 2.6], [0, 1.9], [7.7, 0]], stern: [[-3.9, 7.5], [-2, 4.8], [0, 2.2], [1.6, 0.6], [3.6, 0]] });
  const D = H.deck; H.props([0], 23.2, -2.5, 1.55, { blades: 4 }); H.rudder(0, 26, -3.7, -0.5, 3, 0.2);
  H.anchor(-26, 4.7, 0.75); H.fcGear(-28, { len: 5, sc: 0.75, x: 0.8 }); H.bitts([-23, -11, -3, 8, 24], 0.5, 0.75); H.bulwark(-31.25, -20.5, z => 0.95 * Math.min(1, (-20.5 - z) / 1.5 + 0.1), 0.9); H.rail(-20.4, -8.4, { gap: 1.8 }); H.rail(-7.9, 30, { gap: 1.8 }); H.staff(-30.8, 2.5); F.ensignStaff(k, H, 29.8, 3.4);
  H.ports(-26, -10, z => D(z) - 1.5, 1.7, 0.17); H.ports(-24, -10, z => D(z) - 3.3, 1.9, 0.17); H.ports(2, 24, z => D(z) - 1.25, 2.4, 0.16);
  // 4-inch gun on its bandstand
  const gy = D(-17.4) + 1.7; k.prism('upper', circle(0, -17.4, 1.7, 14), D(-17) - 0.2, gy, { round: true }); k.prism('upper', circle(0, -17.4, 2.7, 16), gy - 0.05, gy + 0.12, { top: 'deck' }); k.railRing(circle(0, -17.4, 2.6, 12), gy + 0.12, { h: 0.95 }); addTurret(k, T, 0, gy + 0.12, -17.4, G.rn4(4.6)); k.box('metal', 0, D(-23), -22.6, 2.2, 1.0, 1.4); k.cyl('metal', [-1.5, D(-23) + 0.7, -22.6], [1.5, D(-23) + 0.7, -22.6], 0.4, 0.4, 10);
  // mast stepped ahead of the bridge, with crow's nest
  const mz = -11.7; k.cyl('wood', [0, D(mz), mz], [0, 20.5, mz + 0.5], 0.24, 0.11, 8); k.vcyl('upper', 0, 13.2, 14.4, mz - 0.25, 0.5, 0.58, 10); F.yard(k, 0, 16.8, mz + 0.4, 5.5, { to: [0.5, 9.9, -8], r: 0.07 }); F.ladder(k, 0, D(mz), 13.2, mz - 0.25);
  // merchant-style bridge
  const b0 = D(-9) - 0.2, L1 = chamfer(0, -10.6, -1.2, 7.0, 0.4, 0.3), L2 = chamfer(0, -9.8, -4.4, 6.0, 0.5, 0.3), L3 = chamfer(0, -10, -5.2, 5.6, 0.6, 0.3);
  k.house(L1, D(0) - 0.2, b0 + 2.4, { ports: 1.7, doors: 4 }); k.house(L2, b0 + 2.4, b0 + 4.8, { mat: 'upper', ports: 0, doors: 0, rail: false }); k.windows(L2, b0 + 3.4, 0.66, 0.78, 0.92, { margin: 0.35 }); k.prism('wood', offset(L2, 0.04), b0 + 2.6, b0 + 2.75); k.screen('upper', L3, b0 + 4.9, 1.15, { closed: true }); k.box('upper', 0, b0 + 4.9, -8.6, 1.7, 1.9, 1.3); k.box('glass', 0, b0 + 6.1, -9.28, 1.2, 0.4, 0.06); k.box('metal', 0, b0 + 4.9, -7.0, 0.5, 1.2, 0.5);
  k.mirror(() => { k.prism('upper', [[2.9, -9.4], [4.8, -9.2], [4.8, -6.4], [2.9, -6]], b0 + 4.65, b0 + 4.85, { top: 'deck' }); k.screen('upper', [[2.9, -9.4], [4.8, -9.2], [4.8, -6.4], [2.9, -6]], b0 + 4.85, 1.0); k.wire('metal', [4.7, b0 + 4.7, -7.8], [3.4, b0 + 2.5, -7.8], 0.07); F.aa(k, 3.9, b0 + 4.85, -7.6, { n: 2, len: 1.1, ry: -1.0 }); F.searchlight(k, 2.2, b0 + 4.9, -5.5, 0.28, -1.0); F.raft(k, 3.62, b0 + 0.9, -3.6, 0, 2.0, 1.2, 1.4); });
  k.vcyl('upper', 0, b0 + 4.8, b0 + 7.0, -5.0, 0.55, 0.55, 10); k.vcyl('canvas', 0, b0 + 7.0, b0 + 8.2, -5.0, 0.6, 0.6, 12); k.ball('upper', 0, b0 + 8.2, -5.0, 0.6, 0.35, 0.6, 10, { half: true }); // type 271 lantern
  // casing, funnel, vents
  k.house(chamfer(0, -1.4, 13, 4.6, 0.4, 0.4), D(8) - 0.2, D(8) + 2.15, { ports: 2, doors: 4 }); const cy = D(8) + 2.2, f1 = F.funnel(k, 0, cy - 0.1, 2.2, 7.0, 1.15, 1.3, { rake: 0.35, base: 1.12, pipes: 1, band: 0.09, seg: 20 });
  k.mirror(() => { F.cowl(k, 1.65, cy, -0.5, 2.6, 0.42); F.cowl(k, 1.6, cy, 5.0, 2.4, 0.42); F.cowl(k, 1.3, cy, 11.8, 1.5, 0.3); F.boatInDavits(k, 4.0, D(3) + 1.0, 3.2, 5.6, 1.8, 2.9); k.box('metal', 4.0, D(3) - 0.05, 3.2, 1.4, 1.1, 4.4); });
  k.prism('upper', rect(0, 7, 10.4, 2.4), cy, cy + 0.8, { scale: 0.8 }); for (const u of [-1, 1]) for (const z of [7.9, 9.4]) k.disc('glass', [u * 1.12, cy + 0.45, z], [u, 0.3, 0], 0.25, 7);
  // pom-pom bandstand aft
  k.prism('upper', circle(0, 15.2, 1.3, 12), D(15) - 0.1, D(15) + 2.6, { round: true }); k.prism('upper', circle(0, 15.2, 2.2, 14), D(15) + 2.5, D(15) + 2.7, { top: 'deck' }); F.aa(k, 0, D(15) + 2.7, 15.2, { n: 1, len: 1.9, ry: Math.PI, tub: 2.1, shield: true }); F.ladder(k, 0, D(15), D(15) + 2.6, 16.6, Math.PI);
  k.cyl('metal', [0, D(12) + 2, 12.6], [0, 13, 13], 0.11, 0.05, 6);
  // depth charges: two racks, four throwers, sweep winch + davits
  k.mirror(() => { F.dcRack(k, 1.5, D(27), 26.6, 4.6, 7); F.kgun(k, 3.3, D(11), 11.2); F.kgun(k, 3.2, D(18), 17.8); k.cyl('metal', [3.0, D(24), 24], [3.0, D(24) + 2.6, 24], 0.09, 0.08, 6); k.cyl('metal', [3.0, D(24) + 2.6, 24], [4.1, D(24) + 2.9, 25.8], 0.08, 0.06, 5); F.mushroom(k, 1.4, D(20), 20.6, 0.8); }); k.box('metal', 0, D(21.5), 21.6, 2.4, 0.9, 1.4); k.cyl('metal', [-1.6, D(21) + 0.75, 21.6], [1.6, D(21) + 0.75, 21.6], 0.45, 0.45, 10);
  lockers(k, H, r, 5, -22, -13, 0.4); k.stay('metal', [0, 20, mz + 0.5], [0, D(-30) + 1.2, -30.4], 0.026); k.stay('metal', [0, 19.8, mz + 0.5], [0, 12.8, 13], 0.022); k.stay('metal', [0, 17, mz + 0.4], [0, cy + 6.6, 1.6], 0.022); for (const u of [-1, 1]) for (const z of [-10.6, -9.4]) k.wire('metal', [0, 13.4, mz + 0.2], [u * H.w(z) * 0.95, D(z), z], 0.03);
  return meta(H, { top: 20.5, funnels: [f1], fires: [V(0, b0 + 3, -6), V(0, cy, 8), V(0, 5.5, -17), V(0, 3.5, 21)], racks: [V(-1.5, D(29) + 0.4, 29.8), V(1.5, D(29) + 0.4, 29.8)] });
}

// ================================================================ USN destroyer (Fletcher)
function destroyerUS(k, T, r) {
  const H = makeHull(k, { L: 114.7, B: 12.0, draft: 4.0, sheer: [[0, 7.6], [0.12, 6.4], [0.3, 4.9], [0.5, 3.9], [0.75, 3.35], [1, 3.4]],
    wl: [[0, 0], [0.08, 0.2], [0.2, 0.56], [0.34, 0.9], [0.46, 1], [0.6, 1], [0.76, 0.9], [0.9, 0.72], [0.975, 0.56], [0.993, 0.46], [1, 0.25]], dk: [[0, 0], [0.03, 0.18], [0.1, 0.46], [0.2, 0.76], [0.32, 0.95], [0.45, 1], [0.7, 0.98], [0.86, 0.86], [0.95, 0.74], [0.982, 0.65], [0.994, 0.54], [0.999, 0.4], [1, 0.3]],
    full: [[0, 1.3], [0.2, 2], [0.45, 4], [0.65, 3.8], [0.85, 2.6], [1, 2]], flare: [[0, 1.8], [0.2, 1.6], [0.4, 1.1], [1, 1]], bow: [[-4, 4.6], [-2, 2.9], [0, 2.2], [7.6, 0]], stern: [[-4, 14], [-1.5, 3], [0, 0.5], [3.4, 0]], keel: [[0, -4], [0.8, -4], [0.9, -2.6], [1, -0.9]] });
  const D = H.deck; H.props([-2.7, 2.7], 47, -3.2, 1.75, { blades: 4 }); H.rudder(0, 51.5, -3.9, -1.2, 3.6, 0.22);
  H.anchor(-49, 5.0, 0.8); H.fcGear(-52, { len: 8, sc: 0.8, x: 0.8 }); H.bitts([-45, -28, 0, 28, 50], 0.5, 0.8); H.rail(-56.4, 56.8, { gap: 2 }); H.staff(-56.5, 3); F.ensignStaff(k, H, 56.6, 4);
  H.ports(-46, -14, z => D(z) - 1.4, 2.2, 0.16); H.ports(-44, -26, z => D(z) - 3.4, 2.4, 0.16);
  // long superstructure deck
  const h1 = D(-20) + 2.15, h2 = D(14) + 2.45; k.house(bullet(0, -34.5, -11, 7.4, 2.6, 8), D(-14) - 0.2, h1, { ports: 2, doors: 5 }); k.house(chamfer(0, -11, 17, 6.4, 0.3, 0.3), D(15) - 0.2, h2, { ports: 2.4, doors: 5 }); k.house(chamfer(0, 17, 35.6, 6.8, 0.3, 1.6), D(30) - 0.2, D(28) + 2.5, { ports: 2.4, doors: 5 }); const h3 = D(28) + 2.55;
  // five 5-inch mounts
  addTurret(k, T, 0, D(-40.5) + 0.35, -40.5, G.us5()); barbette(k, 0, -40.5, D(-40) - 0.3, D(-40.5) + 0.3, 1.95); addTurret(k, T, 0, h1 + 0.4, -31.2, G.us5()); barbette(k, 0, -31.2, h1, h1 + 0.35, 1.95);
  addTurret(k, T, 0, h3 + 0.35, 21, G.us5(), { aft: true, arc: [Math.PI - 2.2, Math.PI + 2.2] }); addTurret(k, T, 0, h3 + 0.4, 32, G.us5(), { aft: true }); addTurret(k, T, 0, D(41) + 0.35, 41, G.us5(), { aft: true }); for (const [z, y] of [[21, h3], [32, h3], [41, D(41)]]) barbette(k, 0, z, y - 0.2, y + 0.3, 1.95);
  // bridge: square front, open bridge, Mk 37 director
  const b1 = chamfer(0, -27.4, -16.4, 6.4, 1.2, 0.4), b2 = chamfer(0, -26.8, -17.4, 5.6, 1.4, 0.4); k.house(b1, h1, h1 + 2.5, { ports: 1.9, doors: 0 }); k.house(b2, h1 + 2.5, h1 + 5.0, { ports: 0, doors: 0, over: 0.7 }); k.windows(b2, h1 + 3.7, 0.6, 0.62, 0.85, { margin: 0.3 }); k.screen('upper', offset(b2, 0.5), h1 + 5.1, 1.1, { closed: true });
  k.prism('upper', chamfer(0, -24.6, -19.4, 3.6, 0.8, 0.4), h1 + 5, h1 + 7.3, { top: 'deck' }); k.vcyl('upper', 0, h1 + 7.3, h1 + 8.0, -22, 1.3, 1.3, 14); k.at(0, h1 + 8.0, -22, 0, () => { gunhouse(k, sym([[1.3, -1.7], [1.75, -1.0], [1.75, 1.6]]), sym([[1.15, 2.0, -1.2], [1.55, 2.2, -0.7], [1.55, 2.2, 1.4]])); k.cyl('upper', [-2.6, 1.3, 0.5], [2.6, 1.3, 0.5], 0.3, 0.3, 9); mattress(k, 0, 2.4, 0.2, 2.6, 1.3, 3); });
  k.mirror(() => { k.prism('upper', circle(4.2, -20.2, 1.6, 12), h1 + 2.4, h1 + 2.6, { top: 'deck' }); F.aa(k, 4.2, h1 + 2.6, -20.2, { n: 2, len: 2.3, ry: -1.3, tub: 1.5 }); k.vcyl('upper', 4.1, D(-20), h1 + 2.4, -20.2, 0.35, 0.35, 8); F.searchlight(k, 2.4, h1 + 5.1, -18, 0.3, -1.2); });
  // pole foremast with SC/SG
  const mz = -14.4; k.cyl('metal', [0, h1, mz], [0, 28, mz + 0.8], 0.26, 0.1, 8); for (const u of [-1, 1]) k.cyl('metal', [u * 1.4, h1, mz + 2.4], [0, 17, mz + 0.4], 0.1, 0.08, 6); F.yard(k, 0, 22, mz + 0.6, 6.6, { to: [0.45, h1 + 5.2, -17.6], r: 0.07 }); mattress(k, 0, 25.4, mz + 0.2, 3.2, 1.9, 4); k.vcyl('upper', 0, 28, 28.7, mz + 0.8, 0.4, 0.3, 8); k.prism('upper', circle(0, mz + 0.4, 0.7, 8), 24, 24.15);
  // funnels
  const f1 = F.funnel(k, 0, h2 - 0.2, -9.0, 8.2, 1.15, 2.1, { rake: 0.9, base: 1.12, pipes: 2, slope: 0.12, band: 0.1, pow: 2.5 }), f2 = F.funnel(k, 0, h2 - 0.2, 7.4, 7.2, 1.15, 2.1, { rake: 0.8, base: 1.12, pipes: 2, slope: 0.12, band: 0.1, pow: 2.5 });
  for (const z of [-1, 13.4]) F.torpedoTubes(k, 0, h2 + 0.1, z, { n: 5, len: 8.2, ry: z > 5 ? Math.PI : 0, shield: z > 5, r: 0.3 });
  k.mirror(() => { F.boatInDavits(k, 4.6, D(-9), -8.8, 7.4, 2.1, 3.6); for (const z of [3.2, 6]) { F.aa(k, 4.4, h2 + 0.1, z + 0.3, { n: 1, len: 1.7, ry: -1.4, shield: true }); k.box('upper', 3.9, h2 - 0.1, z + 0.3, 2.0, 0.2, 2.0); k.wire('metal', [4.7, h2 - 0.1, z], [4.7, D(z), z], 0.06); } F.torpedoDavit(k, 4.6, D(-3), -3.2); F.kgun(k, 4.3, D(44), 45.4); F.kgun(k, 4.4, D(38), 37.4); F.kgun(k, 4.6, D(28), 29); F.dcRack(k, 1.9, D(54), 53.6, 6, 9); for (const z of [-29, -26, 18.5, 27]) F.raft(k, z < 0 ? 4.0 : 3.75, D(z) + 0.8, z, 0, 2.4, 1.4, 1.4); F.mushroom(k, 1.6, D(-45), -45.2, 0.8, 0.3); });
  // 40 mm between the after mounts, 20 mm on the fantail
  k.prism('upper', circle(0, 26.4, 1.0, 12), h3, h3 + 1.8); k.prism('upper', circle(0, 26.4, 2.3, 14), h3 + 1.7, h3 + 1.9, { top: 'deck' }); F.aa(k, 0, h3 + 1.9, 26.4, { n: 2, len: 2.4, ry: 1.57, tub: 2.2 }); for (const x of [-1.2, 0, 1.2]) F.aa(k, x, D(49), 48.4 + Math.abs(x) * 0.8, { n: 1, len: 1.7, ry: Math.PI, shield: true });
  k.cyl('metal', [0, h3, 17.7], [0, 14.5, 18], 0.12, 0.05, 6); const sl = []; k.prism('upper', circle(0, 10.9, 1.2, 10), h2 + 3.2, h2 + 3.4, { top: 'deck' }); k.vcyl('upper', 0, h2, h2 + 3.2, 10.9, 0.35, 0.35, 8); sl.push(F.searchlight(k, 0, h2 + 3.4, 10.9, 0.5, 1.57));
  lockers(k, H, r, 8, 43, 50, 0.6); lockers(k, H, r, 5, -48, -43, 0.5); k.stay('metal', [0, 27.6, mz + 0.8], [0, D(-55) + 1, -55.6], 0.026); aerials(k, [0, 22.2, mz + 0.6], [0, 14, 18], 0.9, 2); for (const u of [-1, 1]) k.wire('metal', [0, 23.6, mz + 0.6], [u * 5, D(-10), -9.4 - 3], 0.026);
  return meta(H, { top: 28.7, funnels: [f1, f2], fires: [V(0, h1 + 3, -22), V(0, h2, 2), V(0, h3, 26), V(0, 6, -36)], searchlights: sl, racks: [V(-1.9, D(56) + 0.5, 57), V(1.9, D(56) + 0.5, 57)] });
}

// ================================================================ IJN Taiho, 1944
function taiho(k, T, r) {
  const FD = 13.0; // flight deck
  k.skinMap = { glass: 'upper', dark: 'upper', metal: 'upper', canvas: 'upper' };
  const H = makeHull(k, { L: 258.4, B: 27.7, draft: 9.6, N: 84, rowsAbove: 10, extra: [0.0007, 0.002, 0.004, 0.007, 0.011], sheer: [[0, 12.5], [1, 12.5]], drops: [[0.165, 5.4], [0.915, 1.7]],
    wl: [[0, 0], [0.05, 0.13], [0.12, 0.34], [0.22, 0.68], [0.34, 0.94], [0.45, 1], [0.6, 1], [0.76, 0.86], [0.88, 0.54], [0.96, 0.22], [1, 0]], dk: [[0, 0], [0.0007, 0.13], [0.002, 0.25], [0.004, 0.35], [0.007, 0.44], [0.011, 0.51], [0.03, 0.66], [0.07, 0.8], [0.165, 0.97], [0.3, 1.0], [0.66, 1], [0.8, 0.94], [0.9, 0.78], [0.96, 0.56], [0.99, 0.32], [1, 0]],
    full: [[0, 1.6], [0.15, 2.3], [0.35, 6], [0.62, 6], [0.8, 1.9], [0.9, 1.2], [1, 1.1]], flare: [[0, 1.9], [0.12, 1.8], [0.25, 1.2], [0.4, 1], [1, 1]], bow: [[-9.6, 7], [-7, 5.4], [-4, 6.2], [0, 8.6], [5, 5], [9, 1.5], [12.5, 0]], stern: [[-9.6, 42], [-6, 24], [-2.5, 9], [0, 2.6], [5, 0]] });
  const D = H.deck; H.props([-8, -3.4, 3.4, 8], 101, -6, 2.0, { blades: 3 }); H.rudder(0, 112, -8.8, -1.6, 7.5); H.rudder(0, 97, -8.8, -3, 4.5);
  H.anchor(-108, 6.6, 1.6); H.ports(-104, 104, 3.4, 3, 0.24); H.ports(-100, -88, 8.6, 3, 0.24); H.ports(-60, 90, 5.6, 3, 0.22); H.ports(-118, -92, 10.6, 3.2, 0.26); H.rail(-86, 107, { gap: 2.8 }); H.rail(107.4, 128.4, { gap: 2.4 }); H.bitts([-80, 60, 112, 120], 1, 1.4);
  // flight deck slab
  const half = [...[0.002, 0.004, 0.007, 0.011, 0.03, 0.07, 0.115].map(s => [H.half(s, 12.5) + 0.05, H.zAt(s, 12.5)]), [13.6, -86], [14.6, -74], [15.2, -56], [15.2, 84], [14, 112], [13.0, 127.0], [12.2, 128.2]], out = sym(half);
  k.prism('upper', out, FD - 0.85, FD - 0.12, { top: 'wood' }); k.prism('upper', offset(out, 0.12), FD - 0.3, FD, { top: 'wood' });
  const dw = z => { for (let i = 0; i < half.length - 1; i++) if (z <= half[i + 1][1]) return lerp(half[i][0], half[i + 1][0], Math.max(0, (z - half[i][1]) / (half[i + 1][1] - half[i][1]))); return 12; };
  for (let z = -84; z < 128; z += 6) k.box('upper', 0, FD - 1.6, z, dw(z) * 2 - 0.6, 0.85, 0.35); // transverse girders
  for (const x of [-11.5, 11.5]) k.box('upper', x, FD - 1.5, 14, 0.3, 0.7, 196); 
  // hangar walls, side galleries
  const hw = [[9.6, -87.4], [11.2, -70], [11.4, 78], [9.4, 103]]; k.prism('upper', sym(hw), D(80) - 0.1, FD - 0.8, { bottom: false }); k.doors(sym(hw), D(80), 11); k.ports(sym(hw), D(80) + 2.2, 3, 0.24);
  k.mirror(() => { for (let z = -72; z < 80; z += 15.5) { k.box('dark', 11.42, D(0) + 0.6, z, 0.16, 2.9, 5.6); for (const u of [-3, 3]) k.box('upper', 11.55, D(0) + 0.3, z + u, 0.35, 3.6, 0.3); }
    for (const z of [106, 113, 120, 126]) k.cyl('upper', [H.w(z) * 0.75, D(z) - 0.1, z], [dw(z) * 0.75, FD - 0.9, z], 0.32, 0.32, 9); k.cyl('metal', [H.w(124) * 0.7, D(124), 124], [dw(118) * 0.75, FD - 1, 118], 0.12, 0.12, 5);
    k.rail(half.slice(6, -1).map(([x, z]) => [x + 1.0, FD - 1.15, z]), { h: 0.9, gap: 3.2, wires: 2 }); });
  // gallery walkways just under the deck edge, with safety nets
  k.mirror(() => { for (let i = 6; i < half.length - 2; i++) { const [a, z0] = half[i], [b, z1] = half[i + 1]; k.prism('upper', [[a, z0], [a + 1.15, z0], [b + 1.15, z1], [b, z1]], FD - 1.3, FD - 1.15, { top: 'deck' }); } });
  // AA sponsons with triple 25 mm
  const sponson = (x, z, r, y, fn) => { k.prism('upper', circle(x, z, r, 14), y - 0.25, y, { top: 'deck' }); k.screen('upper', circle(x, z, r, 14), y, 1.05, { closed: true }); for (const u of [-0.55, 0.55]) k.cyl('upper', [x + r * 0.3, y - 0.2, z + u * r], [11.4, y - 3.4, z + u * r], 0.13, 0.13, 6); k.stackRings('upper', [[y - 2.2, 11.9, z, 0.5, r * 0.55], [y - 0.2, x, z, r * 0.9, r * 0.9]], { seg: 14 }); fn(y); };
  k.mirror(s => { const zs = s > 0 ? [-88, -70, -48, 28, 40, 66, 78, 104] : [-88, -70, -48, -26, -6, 14, 28, 66, 78, 104]; for (const z of zs) sponson(dw(z) + 1.7, z, 1.9, FD - 1.4, y => F.aa(k, dw(z) + 1.7, y, z, { n: 3, len: 2, ry: -1.57, el: 0.7 })); });
  // six twin 10 cm
  for (const z of [-60, 54, 91]) for (const u of [-1, 1]) { k.with(new THREE.Matrix4().makeScale(u, 1, 1), () => sponson(15.4, z, 3.0, FD - 3.1, () => {})); k.vcyl('upper', u * 15.4, FD - 3.2, FD - 2.6, z, 1.9, 1.8, 16); addTurret(k, T, u * 15.4, FD - 2.5, z, G.ijn10(), { train: -u * Math.PI / 2, arc: u > 0 ? [-Math.PI / 2 - 1.3, -Math.PI / 2 + 1.3] : [Math.PI / 2 - 1.3, Math.PI / 2 + 1.3], el: 0.15 }); }
  // elevators (outlined), arrester wires, barriers, wind deflector
  const paint = (c, pts) => { k.col = c; const y = FD + 0.03; for (let i = 1; i < pts.length - 1; i++) k.tri('paint', [pts[0][0], y, pts[0][1]], [pts[i + 1][0], y, pts[i + 1][1]], [pts[i][0], y, pts[i][1]]); k.col = [1, 1, 1]; };
  const R = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], WHT = [0.62, 0.63, 0.58], RED = [0.42, 0.04, 0.03], BLK = [0.03, 0.03, 0.03];
  for (const z of [-66, 62]) { const w = 7, e = 0.22; paint(BLK, R(-w, w, z - w, z - w + e)); paint(BLK, R(-w, w, z + w - e, z + w)); paint(BLK, R(-w, -w + e, z - w, z + w)); paint(BLK, R(w - e, w, z - w, z + w)); }
  for (let i = 0; i < 10; i++) { const x0 = -12 + i * 2.4; paint(i % 2 ? RED : WHT, R(x0, x0 + 2.4, 119.5, 126.5)); } for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.12; const x = Math.sin(a) * 20, z = -121 + (1 - Math.cos(a)) * 3; paint(WHT, [[x * 0.18 - 0.14, -104], [x * 0.18 + 0.14, -104], [x + 0.14, z], [x - 0.14, z]]); } paint(WHT, sym([[3.4, -116], [3.0, -115.6]]).slice(0, 4));
  for (let i = 0; i < 9; i++) { const z = 112 - i * 9; k.wire('metal', [-11.5, FD + 0.14, z], [11.5, FD + 0.14, z], 0.035); for (const u of [-1, 1]) k.box('metal', u * 11.6, FD, z, 0.35, 0.25, 0.5); }
  for (const z of [-2, -20, 18]) { for (const x of [-10.6, 10.0]) k.cyl('metal', [x, FD, z], [x, FD + 2.2, z], 0.14, 0.1, 6); for (const y of [0.7, 1.4, 2.1]) k.wire('metal', [-10.6, FD + y, z], [10.0, FD + y, z], 0.03); }
  k.mirror(s => { for (const z of [-42, 4, 48, 72]) { if (s > 0 && z === 4) continue; const x = dw(z) + 0.9; F.lattice(k, [x, FD - 1, z], [x + 4.5, FD + 11.5, z], 1.1, 0.35, 8, { r: 0.07 }); } });
  // --- island with the canted funnel, starboard
  const ix = 13.6; k.prism('upper', chamfer(ix + 0.7, -31, 23, 8.2, 3, 4), FD - 3.4, FD + 0.02, { top: 'deck' }); k.stackRings('upper', [[4.2, 12.6, -4, 0.9, 22], [FD - 3.4, ix + 0.7, -4, 4.0, 26.5]], { seg: 20, pow: 3 });
  const isl = [[-27, 20, 5.6, 2.9], [-26, 15, 5.2, 2.7], [-25, -5, 4.9, 2.5], [-24.4, -8, 4.7, 2.4]]; let y = FD; isl.forEach(([a, b, w, h], i) => { const p = bullet(ix, a, b, w, w * 0.5, 7, w * 0.3); k.house(p, y, y + h, { ports: i === 3 ? 0 : 2.1, doors: i < 2 ? 7 : 0 }); if (i >= 2) k.windows(p, y + 1.15, 0.66, 0.75, 0.86, { margin: 0.1, to: i === 3 ? 99 : 6 }); y += h; });
  k.screen('upper', bullet(ix, -24.6, -8.4, 4.6, 2.3, 7), y + 0.1, 1.1, { closed: true }); k.prism('upper', bullet(ix, -21.4, -10.6, 3.2, 1.6, 6), y, y + 2.3, { top: 'deck' }); director(k, ix, y + 2.3, -18.6, 1.35, 4.6); k.vcyl('upper', ix, y + 2.3, y + 3.2, -13, 1.1, 1.1, 12); mattress(k, ix, y + 3.2, -13.4, 3.8, 2.6);
  k.mirror(s => { if (s > 0) for (const [z, yy] of [[-14, FD + 5.7], [-2, FD + 5.7]]) { k.prism('upper', circle(ix - 3.6, z, 1.5, 12), yy - 0.2, yy, { top: 'deck' }); k.railRing(circle(ix - 3.6, z, 1.4, 9), yy); k.cyl('metal', [ix - 4.2, yy - 0.2, z], [ix - 2.6, yy - 2.6, z], 0.12, 0.12, 5); } }); const sl = [F.searchlight(k, ix - 3.6, FD + 5.7, -2, 0.6, 1.57), F.searchlight(k, ix, FD + 5.75, 11.5, 0.6, -1.57)];
  const fn = F.funnel(k, ix + 0.6, FD + 2.6, 0.2, 15.2, 2.5, 5.6, { rake: 1.2, cant: 7.4, base: 1.1, pipes: 4, band: 0.12, pow: 2.3, seg: 26 }); for (const u of [-1, 1]) k.cyl('upper', [ix + 2.4, FD + 3, 0.6 + u * 6.6], [ix + 5.0, FD + 11.6, 0.9 + u * 5.4], 0.2, 0.2, 6);
  F.tripod(k, ix, FD + 5.6, -6.4, FD + 22, 1.7, 2.8, 0.3, -1); k.cyl('metal', [ix, FD + 21, -6.4], [ix, FD + 30, -6], 0.16, 0.06, 6); F.yard(k, ix, FD + 21.6, -6.3, 9, { to: [0.4, y + 1, -9] }); F.yard(k, ix, FD + 26, -6.1, 4, { r: 0.06 }); mattress(k, ix, FD + 17.6, -8.2, 3.4, 2.4); k.prism('upper', circle(ix, -7, 1.6, 10), FD + 17.2, FD + 17.4); k.railRing(circle(ix, -7, 1.5, 9), FD + 17.4);
  F.aa(k, ix, FD + 5.75, 6.6 + 1, { n: 3, len: 2, ry: -1.57, tub: 1.6 }); F.aa(k, ix, FD + 3.0, 17.4, { n: 3, len: 2, ry: Math.PI, tub: 1.6 }); F.rangefinder(k, ix, FD + 5.7, 3.4 + 0, 2.6, 0.26);
  k.stay('metal', [ix, FD + 29, -6], [ix - 1, FD + 5.8, 14], 0.026); k.stay('metal', [ix, FD + 29, -6], [ix, y + 2.4, -20], 0.026);
  // quarterdeck: boats, crane, mooring gear
  k.mirror(() => { F.boat(k, 4.6, D(110) + 0.5, 111, 11, 2.8); F.boat(k, 1.4, D(118) + 0.4, 118, 9, 2.4); F.cowl(k, 7.6, D(106), 105.6, 1.6, 0.4); }); k.cyl('metal', [-9.6, D(104), 105], [-9.6, FD - 2, 105], 0.3, 0.3, 8); H.staff(128, 4, 0.8);
  for (let i = 0; i < 12; i++) { const z = lerp(-78, 96, i / 11) + r() * 4, u = i % 2 ? -1 : 1; F.raft(k, u * 12.2, D(z) + 0.8, z, 0, 3, 1.6, u * 1.4); }
  lockers(k, H, r, 8, 108, 124);
  return meta(H, { beam: 30, top: FD + 30, funnels: [fn], fires: [V(0, FD, -66), V(0, FD, 62), V(ix, FD + 9, -14), V(-8, FD, 20), V(0, D(115), 115)], searchlights: sl, deckY: FD });
}
const paintMat = env => env.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }));

export const WARSHIPS = {
  carrier_taiho: ship('IJN Taiho', ['ijn_carrier', {}], taiho, { pre: (env, m) => { m.paint = paintMat(env); }, post: (s, env, m) => {
    const mat = paintMat(env); mat.roughness = 0.55; addAircraft(s.object, mat, 13.0); const d = m.dispose; m.dispose = () => { mat.dispose(); m.paint.dispose(); d(); }; } }),
  battleship_royaloak: ship('HMS Royal Oak', ['rn_battleship', {}], royalOak),
  cruiser_ijn: ship('IJN heavy cruiser', ['ijn_grey', { bootTop: 0.7, bootBottom: -0.7 }], cruiserIJN),
  destroyer_ijn: ship('IJN destroyer', ['ijn_grey', {}], destroyerIJN),
  destroyer_rn: ship('RN destroyer', ['rn_grey', {}], destroyerRN),
  corvette_flower: ship('Flower-class corvette', ['western_approaches', {}], corvette),
  destroyer_us: ship('USN destroyer', ['usn_navy_blue', {}], destroyerUS),
};
