// Player submarines: Type VIIB/C U-boat and Gato class, plus torpedo, depth charge and shell models. Bow -Z, origin at the waterline amidships.
import * as THREE from 'three';
import { createShipMaterials } from '../gfx/shipMaterial.js';
import { Kit, Path, wall, box, slat, lathe, cyl, torus, ball, plate, flat, pipe, curve, lerp, clamp, smooth, rng, X, TAU } from './subKit.js';
import { makeHull, blister } from './subHull.js';
import * as P from './subParts.js';

const H = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const tinted = mats => { for (const k in mats) if (mats[k]?.isMaterial) mats[k].vertexColors = true; mats.uniforms.uHoles?.value.forEach(h => { h.w = 0; }); return mats; };

// Open bridge: bulwark with frames, rolled rim, wind deflector, rivets, floor gratings, cable run.
function bridgeWell(k, path, { floor, rim, topAt, s0, s1, lip = 0.12, frame = 0.5, wood, deckHalf, z0, z1, hole, rand, outer }) {
  const top = s => topAt(s), T = 0.022;
  const [skin, ...lining] = wall(path, { s0, s1, y0: floor - 0.02, y1: top, t: T, rows: 7, step: 0.11 }), OUT = [0, 0, 0, 0, 0, 0, outer]; k.put('upper', skin, ...OUT); k.put('upper', lining);
  // rolled rim and flared wind deflector outside it
  const n = 96, R = Array.from({ length: n + 1 }, (_, i) => { const s = lerp(s0, s1, i / n), p = path.at(s); return [p.x - p.nx * T / 2, top(s) + 0.012, p.z - p.nz * T / 2]; }); k.pipe('upper', R, 0.03, 9);
  const l0 = s0 + 0.55, l1 = s1 - 0.55, prof = curve([[0, 0.004], [0.5, 0.03], [1, lip]]);
  k.thin(() => k.put('upper', wall(path, { s0: l0, s1: l1, y0: s => top(s) - 0.36, y1: s => top(s) - 0.03, off: (y, v) => prof(v), t: 0.012, rows: 5, step: 0.11 }), ...OUT));
  k.pipe('upper', Array.from({ length: n + 1 }, (_, i) => { const p = path.at(lerp(l0, l1, i / n)); return [p.x + p.nx * (lip - 0.004), top(lerp(l0, l1, i / n)) - 0.028, p.z + p.nz * (lip - 0.004)]; }), 0.014, 7);
  for (let s = l0 + 0.1; s < l1; s += 0.33) k.on(path, s, top(s) - 0.03, 0, false, q => q.thin(() => q.put('upper', plate([[0, 0], [lip - 0.01, 0], [0.02, -0.2], [0, -0.22]], 0.01, 0.002), 0, 0, 0, 0, -H)));
  // inside: T-frames with knees, rivet lines, top stringer
  const rv = []; for (let s = s0 + 0.2; s < s1 - 0.1; s += 0.065) { const p = path.at(s); for (const y of [top(s) - 0.055, floor + 0.07]) rv.push([p.x - p.nx * T, y, p.z - p.nz * T, -p.nx, 0, -p.nz]); }
  const nf = Math.round((s1 - s0) / frame), fr = []; for (let i = 0; i <= nf; i++) fr.push(lerp(s0 + 0.05, s1 - 0.05, i / nf));
  for (const s of fr) { const h = top(s) - floor - 0.05; k.on(path, s, floor, -T, true, q => { q.put('upper', box(0.012, h, 0.06, 0.003), 0, h / 2, 0.03); q.put('upper', box(0.055, h, 0.01, 0.003), 0, h / 2, 0.062); q.put('upper', plate([[0, 0], [0.17, 0], [0.06, 0.16], [0, 0.2]], 0.012, 0.002), 0, 0, 0, 0, -H); });
    for (const d of [-0.05, 0.05]) for (let y = floor + 0.14; y < top(s) - 0.1; y += 0.085) { const p = path.at(clamp(s + d, s0, s1)); rv.push([p.x - p.nx * T, y, p.z - p.nz * T, -p.nx, 0, -p.nz]); if (y < top(s) - 0.4) rv.push([p.x, y, p.z, p.nx, 0, p.nz]); } }
  k.rivets('upper', rv, 0.0105);
  // stringer half way up + handrail below the rim on stand-offs
  k.put('upper', wall(path, { s0: s0 + 0.05, s1: s1 - 0.05, y0: floor + 0.56, y1: floor + 0.575, off: () => -T, t: 0.075, rows: 1 }));
  k.pipe('metal', Array.from({ length: 41 }, (_, i) => { const s = lerp(s0 + 0.35, s1 - 0.35, i / 40), p = path.at(s); return [p.x - p.nx * 0.12, top(s) - 0.14, p.z - p.nz * 0.12]; }), 0.015, 8);
  for (const s of fr.slice(1, -1)) k.on(path, s, top(s) - 0.14, 0, true, q => q.thin(() => q.put('metal', cyl(0.009, 0.06, 7, 0.002), 0, 0, 0.065, H)));
  // cable run under the stringer
  for (const [y, r] of [[0.5, 0.013], [0.465, 0.01], [0.435, 0.01]]) k.pipe('dark', Array.from({ length: 41 }, (_, i) => { const s = lerp(s0 + 0.2, s1 - 0.2, i / 40), p = path.at(s); return [p.x - p.nx * 0.088, floor + y + Math.sin(i * 1.7) * 0.003, p.z - p.nz * 0.088]; }), r, 6);
  // timber lining between frames along the sides
  if (wood) for (const [a, b] of wood) for (let s = a; s < b; s += 0.082) k.on(path, s, floor + 0.6, -0.075, true, q => q.put('wood', slat(0.07, 0.02, top(s) - floor - 0.84), 0, (top(s) - floor - 0.84) / 2, 0.012, H, 0, 0, [0.62 + rand() * 0.25, 0.6 + rand() * 0.2, 0.58 + rand() * 0.15]));
  floorGrating(k, deckHalf, floor, z0, z1, hole, rand);
}
// slatted deck on bearers
function floorGrating(k, half, y, z0, z1, hole, rand, w = 0.062, gap = 0.02) {
  const zs = Array.from({ length: 15 }, (_, i) => lerp(z0, z1, i / 14)), g = { p: [], n: [], i: [] };
  zs.forEach(z => { const h = half(z); for (const u of [-1, -0.33, 0.33, 1]) { g.p.push(u * h, y - 0.035, z); g.n.push(0, 1, 0); } }); for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) { const o = i * 4 + j; g.i.push(o, o + 4, o + 1, o + 1, o + 4, o + 5); } k.put('dark', g);
  k.put('upper', { p: g.p.map((v, i) => i % 3 === 1 ? v - 0.05 : v), n: g.n.map(v => -v), i: g.i.map((v, i, A) => A[i - (i % 3) + [0, 2, 1][i % 3]]) });
  for (let x = -Math.ceil(2 / (w + gap)) * (w + gap); x < 2; x += w + gap) { let a = z0, b = z1; const ax = Math.abs(x) + w / 2; while (a < b && half(a) < ax + 0.02) a += 0.04; while (b > a && half(b) < ax + 0.02) b -= 0.04; if (b - a < 0.12) continue;
    let runs = [[a, b]]; if (hole && ax - w < hole[1]) runs = [[a, hole[0] - hole[1]], [hole[0] + hole[1], b]].filter(r => r[1] - r[0] > 0.05);
    for (const [p, q] of runs) for (let z = p; z < q - 0.02; z += 1.1) { const e = Math.min(z + 1.1, q), t = 0.62 + rand() * 0.22; k.put('wood', slat(w, 0.03, e - z - 0.006), x, y - 0.015, (z + e) / 2, 0, 0, 0, [t, t * 0.97, t * 0.92]); } }
}
const bull = [[-0.62, 0.42], [-0.74, 0.6], [-0.7, 0.68], [-0.58, 0.52], [-0.48, 0.53], [-0.25, 0.47], [0, 0.51], [0.2, 0.63], [0.36, 0.6], [0.48, 0.47], [0.55, 0.58], [0.68, 0.64], [0.62, 0.48], [0.72, 0.36], [0.8, 0.2], [0.76, 0.11], [0.67, 0.12], [0.56, 0.23], [0.47, 0.15], [0.43, 0.04], [0.58, -0.09], [0.68, -0.25], [0.61, -0.3], [0.5, -0.15], [0.34, -0.06], [0.3, -0.2], [0.18, -0.35], [0.11, -0.3], [0.21, -0.16], [0.19, 0.02], [-0.05, 0.05], [-0.26, 0.08], [-0.28, -0.08], [-0.41, -0.2], [-0.39, -0.37], [-0.48, -0.37], [-0.52, -0.18], [-0.42, -0.04], [-0.48, 0.03], [-0.62, -0.06], [-0.8, -0.21], [-0.87, -0.15], [-0.7, 0.04], [-0.59, 0.2], [-0.57, 0.36]];
const puffs = [[0.98, 0.08, 0.075], [1.1, 0.14, 0.055], [1.08, 0.0, 0.05], [0.9, 0.02, 0.04]];

function finish(o, mats, extra, env) {
  const { object, card, rudders, planes } = extra; delete extra.card; delete extra.rudders; delete extra.planes;
  return Object.assign(o, extra, { materials: mats, turrets: [{ yaw: o.gun.yaw, pitch: o.gun.pitch, muzzle: o.gun.muzzle, arc: [-2.4, 2.4] }], searchlights: [], racks: [],
    update() { mats.light.emissiveIntensity = env.isNight ? 0.12 / Math.max(1, env.exposure) : 0; for (let i = 0; i < rudders.length; i++) rudders[i].rotation.y = o.rudder.rotation.y; if (card) card.rotation.y = -object.rotation.y - card.userData.offset; } });
}
const node = (parent, x, y, z, name) => { const n = new THREE.Object3D(); n.position.set(x, y, z); n.name = name; parent.add(n); return n; };
const part = (mats, n, fn, ao = 0) => { const k = new Kit(); fn(k); if (ao) k.bakeAO(ao); k.build(mats, n, n.name + '_'); return n; };
// repeater compass with its bowl tilted toward the watch officer; returns the moving card
function compassAt(k, object, mats, x, y, z, h) {
  const tilt = 0.42, piv = h - 0.13, card = new THREE.Object3D(), mount = node(object, x, y + piv, z, 'compassMount'), ck = new Kit(); mount.rotation.set(tilt, 0, 0, 'YXZ'); card.position.y = h - 0.001 - piv; card.name = 'compassCard'; mount.add(card);
  k.at(x, y, z, q => P.compass(q, h, ck, tilt), 0, 0.62 * Math.sign(x)); mount.rotation.y = 0.62 * Math.sign(x); card.userData.offset = mount.rotation.y; ck.build(mats, card, 'card_'); return card;
}
function wire(k, a, b, sag, r = 0.009, insul = true) {
  const at = t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]; k.pipe('dark', Array.from({ length: 17 }, (_, i) => at(i / 16)), r, 5);
  if (insul) for (const t of [0.035, 0.07, 0.93]) { const p = at(t), q = at(t + 0.01), d = Math.atan2(q[0] - p[0], q[2] - p[2]), e = -Math.asin((q[1] - p[1]) / Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); k.thin(() => k.at(...p, g => { for (let i = 0; i < 4; i++) g.put('canvas', ball(0.045, 8, 6), 0, 0, i * 0.075); g.put('metal', cyl(0.02, 0.12, 8, 0.004), 0, 0, 0.27, H); }, e, d)); }
}

/* ================= Type VIIB/C ================= */
function buildType7({ env, seed = 1 }) {
  const rand = rng(seed * 7919 + 7), mats = tinted(createShipMaterials(env, 'kriegsmarine_uboat')), object = new THREE.Group(), k = new Kit(); object.name = 'type7';
  const DK = 1.7, FL = 4.5, RIM = 5.68, hull = makeHull({ z0: -33.5, z1: 33.5, lb: 9, ls: 7, top: 48,
    rx: [[-33.5, 0], [-32, 0.22], [-29, 0.75], [-24, 1.5], [-17, 2.12], [-9, 2.35], [8, 2.35], [17, 1.95], [24, 1.2], [29, 0.55], [33.5, 0]],
    ry: [[-33.5, 1.7], [-28, 2.05], [-18, 2.4], [-8, 2.5], [10, 2.5], [18, 2.2], [25, 1.5], [30, 0.95], [33.5, 0.6]], yc: [[-33.5, -1.5], [-28, -1.85], [-18, -2.15], [-8, -2.24], [10, -2.24], [18, -1.95], [25, -1.2], [30, -0.6], [33.5, -0.2]],
    dw: [[-33.5, 0], [-32.3, 0.3], [-30, 0.62], [-26, 0.98], [-20, 1.32], [-12, 1.6], [-4, 1.78], [5, 1.78], [13, 1.5], [21, 1.08], [28, 0.62], [32, 0.26], [33.5, 0]], dy: [[-33.5, 2.62], [-29, 2.32], [-22, 1.95], [-14, 1.74], [-6, DK], [12, 1.66], [22, 1.5], [33.5, 1.22]],
    rakeB: [[0, 0], [1, 0.35], [2.5, 1.0], [4, 2.1], [5.6, 5]], rakeS: [[0, 0], [1.2, 0.5], [2.4, 2.4], [3.4, 4.2]] });
  k.tints = { hull: [0.72, 0.73, 0.74], upper: [0.7, 0.71, 0.72] };
  hull.loft(k, 'hull'); blister(k, 'hull', hull, { z0: -17.5, z1: 16.5, yTop: 0.6, yBot: -4.25, bulge: 0.78 });
  // casing flood slots
  const S = (z0, z1, step, w, h, y, skip) => hull.slots(k, 'dark', { z0, z1, step, w, h, y, skip, tint: [0.5, 0.5, 0.5] });
  S(-26.6, 20.8, 0.62, 0.4, 0.15, z => 0.86 + hull.deckY(z) * 0.12 - 0.2); S(-31.3, -24.4, 0.55, 0.32, 0.15, z => hull.deckY(z) - 0.82); S(-31, -27.2, 0.55, 0.3, 0.13, z => hull.deckY(z) - 1.25); S(-16.8, 21, 1.24, 0.5, 0.09, z => hull.deckY(z) - 0.27); S(21.6, 30, 0.7, 0.34, 0.13, z => hull.deckY(z) - 0.5);
  hull.seam(k, 'hull', z => hull.deckY(z) - 0.09, -32.6, 32.4, 0.035, 0.018); hull.seam(k, 'hull', z => hull.deckY(z) * 0.3 + 0.03, -29, 28, 0.02, 0.01);
  // deck
  const holes = [[-0.36, 0.36, -21.4, -20.6], [-0.34, 0.34, 11.6, 12.3], [-0.55, 0.55, -11.55, -10.45], [-1.1, 1.1, -4.9, 1.4]];
  hull.deckBase(k, 'dark', 'hull', -33.2, 33.1); hull.planks(k, 'deck', { z0: -31.4, z1: 31.2, holes, rand });
  k.at(0, hull.deckY(-21) + 0.03, -21, q => P.hatch(q, 0.31, { coam: 0.1 })); k.at(0, hull.deckY(12) + 0.03, 11.95, q => P.hatch(q, 0.29, { coam: 0.1 }));
  for (const [z, s] of [[-26.6, 0.8], [-16.5, 1], [18.5, 0.9], [26.5, 0.75]]) for (const x of [1, -1]) k.at(x * (hull.deckHalf(z) - 0.2), hull.deckY(z) + 0.035, z, q => q.at(0, 0, 0, w => P.bollards(w, s), 0, H));
  for (const z of [-29.2, -13.6, 14.6, 23]) for (const x of [1, -1]) k.at(x * (hull.deckHalf(z) - 0.12), hull.deckY(z) + 0.035, z, P.cleat);
  // capstan, KDB hydrophone T-bar, forward ready-ammunition lids, torpedo loading rails
  k.at(0, hull.deckY(-28), -28, q => { q.put('metal', lathe([[0.26, 0.02], [0.24, 0.06], [0.15, 0.14], [0.14, 0.34], [0.22, 0.42], [0.23, 0.47], [0.14, 0.52], [0, 0.53]], 18)); for (let i = 0; i < 6; i++) q.at(0, 0, 0, w => w.put('metal', box(0.03, 0.2, 0.03, 0.006), 0.155, 0.23, 0), 0, i * TAU / 6); });
  k.at(0.35, hull.deckY(-25.4), -25.4, q => { q.put('metal', cyl(0.06, 0.62, 12, 0.01), 0, 0, 0); q.put('metal', cyl(0.075, 1.1, 12, 0.03), -0.55, 0.66, 0, 0, 0, -H); for (const x of [-0.36, 0.36]) q.put('dark', cyl(0.078, 0.2, 12, 0.004), x - 0.1, 0.66, 0, 0, 0, -H); });
  for (const x of [-0.62, 0.62]) k.at(x, hull.deckY(-15) + 0.03, -15.2, q => { q.put('upper', box(0.5, 0.03, 0.8, 0.01), 0, 0.015, 0); q.pipe('metal', [[-0.1, 0.03, 0.3], [-0.1, 0.07, 0.3], [0.1, 0.07, 0.3], [0.1, 0.03, 0.3]], 0.01, 6); q.rivets('metal', [-0.2, 0.2].flatMap(a => [-0.34, 0, 0.34].map(b => [a, 0.03, b, 0, 1, 0])), 0.012); });
  // bow: saw-toothed net cutter, stem bar, anchor, towing eye
  const bz = -33.35, by = hull.deckY(-33.4);
  k.put('metal', plate([[0, 0], [2.6, -0.1], [2.45, 0.02], [0.62, 0.95], [0.5, 0.82], [0.42, 0.92], [0.33, 0.72], [0.24, 0.78], [0.18, 0.55], [0.08, 0.58], [0.05, 0.3], [-0.05, 0.3]], 0.05, 0.012), 0, by, bz, 0, -H); // shape x -> +z
  k.pipe('hull', [0, 0.6, 1.2, 1.9, 2.6].map(d => { const y = by - d, z = -33.5 + hull.shift(-33.5, y); return [0, y, z - 0.01]; }), 0.05, 8, 14);
  { const z = -26.8, y = 1.35, q = hull.surf(z, y, 0.02); k.at(q[0], q[1], q[2], a => { a.put('dark', cyl(0.36, 0.02, 24, 0.004), 0, 0, 0, 0, 0, -H, DIM_); a.put('metal', cyl(0.055, 0.7, 10, 0.012), 0.06, -0.28, 0.0); a.pipe('metal', [[0.09, 0.02, -0.33], [0.08, -0.24, -0.2], [0.08, -0.3, 0], [0.08, -0.24, 0.2], [0.09, 0.02, 0.33]], 0.05, 8, 14); }, 0, -0.06); }
  // tube doors
  for (const x of [1, -1]) for (const y of [-1.35, -2.35]) { const q = hull.surf(-28.2, y, 0.02); k.thin(() => k.at(x * q[0], q[1], q[2], a => { a.put('dark', torus(0.3, 0.018, 28, 6), 0, 0, 0, 0, H); }, 0, x * 0.32)); }
  // exhausts, bilge keels
  for (const x of [1, -1]) { const q = hull.surf(13.2, 0.95); k.at(x * q[0], q[1], q[2], a => { a.put('metal', lathe([[0.17, -0.2], [0.17, 0.16], [0.19, 0.17], [0.19, 0.2], [0.14, 0.2], [0.13, 0]], 18), 0, 0, 0, 0, 0, -x * H); a.put('dark', cyl(0.14, 0.01, 16, 0.002), x * 0.06, 0, 0, 0, 0, -x * H, [0.2, 0.2, 0.2]); }); }

  /* tower */
  const ctl = [[1.02, -0.3], [1.14, -1.0], [1.2, -2.0], [1.21, -3.0], [1.17, -3.9], [0.98, -4.62], [0.55, -5.08]], ring = [...ctl.map(p => [-p[0], p[1]]), [0, -5.22], ...ctl.slice().reverse()];
  const br = new Path(ring), low = new Path([...ring, [0.86, 0.6], [0.55, 1.35], [0, 1.68], [-0.55, 1.35], [-0.86, 0.6]], true);
  const flare = y => 0.1 * (1 - smooth(DK, FL, y)) + 0.0;
  k.put('upper', wall(low, { y0: DK - 0.05, y1: FL - 0.02, off: flare, t: 0.03, rows: 9, step: 0.14, inner: false, cap: false }));
  const spr = (y, w) => k.put('upper', wall(low, { s0: low.s(-1, -2.3), s1: low.s(1, -2.3), y0: y - 0.2, y1: y, off: (yy, v, s) => flare(yy) + w * v * v * Math.sin(Math.PI * clamp((s - low.s(-1, -2.3)) / (low.s(1, -2.3) - low.s(-1, -2.3)))) ** 0.4 + 0.004, t: 0.014, rows: 4, step: 0.14 })); spr(3.62, 0.2);
  { const r = [], row = y => { for (let s = 0; s < low.len; s += 0.09) { const p = low.at(s), o = flare(y); r.push([p.x + p.nx * o, y, p.z + p.nz * o, p.nx, 0, p.nz]); } }; [1.86, 2.9, 4.36].forEach(row); for (let s = 0; s < low.len; s += low.len / 11) for (let y = 1.95; y < 4.35; y += 0.09) { const p = low.at(s + 0.4), o = flare(y); r.push([p.x + p.nx * o, y, p.z + p.nz * o, p.nx, 0, p.nz]); } k.rivets('upper', r, 0.012); }
  // tower drain slots, rungs, side lights, bull emblem, grab rails
  for (const x of [1, -1]) { for (let z = -4; z < 1; z += 0.55) k.on(low, low.s(x, z), 1.98, 0.095, false, q => q.thin(() => q.put('dark', box(0.34, 0.12, 0.012, 0.005), 0, 0, 0, 0, 0, 0, [0.4, 0.4, 0.4])));
    for (let y = 2.2; y < 4.5; y += 0.3) k.on(low, low.s(x, -0.75), y, flare(y), false, q => q.pipe('metal', [[-0.17, 0, 0], [-0.17, 0, 0.08], [0.17, 0, 0.08], [0.17, 0, 0]], 0.012, 6));
    k.on(low, low.s(x, -4.1), 4.05, 0.02, false, q => { q.put('upper', box(0.2, 0.2, 0.1, 0.02), 0, 0, 0.04); q.thin(() => q.put('glass', ball(0.06, 12, 8), 0, 0, 0.09, 0, 0, 0, x > 0 ? [0.4, 1.6, 0.8] : [1.8, 0.4, 0.3])); });
    k.pipe('metal', Array.from({ length: 13 }, (_, i) => { const p = low.at(low.s(x, lerp(-3.9, 0.4, i / 12))); return [p.x + p.nx * 0.13, 3.92, p.z + p.nz * 0.13]; }), 0.014, 7);
    const sc = 0.72, zc = -2.35, yc = 2.62, sg = [bull, ...puffs.map(([a, b, r]) => Array.from({ length: 10 }, (_, i) => [a + r * Math.cos(i * TAU / 10), b + r * 0.8 * Math.sin(i * TAU / 10)]))];
    k.thin(() => sg.forEach(o => { const g = flat(o); for (let i = 0; i < g.p.length; i += 3) { const z = zc - g.p[i] * sc, y = yc + g.p[i + 1] * sc, p = low.at(low.s(x, z)); g.p[i] = x * (Math.abs(p.x) + flare(y) + 0.014); g.p[i + 1] = y; g.p[i + 2] = z; g.n[i] = x; g.n[i + 1] = 0; g.n[i + 2] = 0; }
      const a = g.i, A = g.p; for (let t = 0; t < a.length; t += 3) { const [q, r, s] = [a[t] * 3, a[t + 1] * 3, a[t + 2] * 3], nx = (A[r + 1] - A[q + 1]) * (A[s + 2] - A[q + 2]) - (A[r + 2] - A[q + 2]) * (A[s + 1] - A[q + 1]); if (nx * x < 0) [a[t + 1], a[t + 2]] = [a[t + 2], a[t + 1]]; } k.put('canvas', g, 0, 0, 0, 0, 0, 0, [1.5, 1.7, 2.3]); }));
  }
  const L = br.len, topAt = s => RIM - 0.24 * (1 - smooth(0.05, 0.7, Math.min(s, L - s))), half = z => (z < -5.1 ? 0.2 : br.half(z)) - 0.03;
  bridgeWell(k, br, { floor: FL, rim: RIM, topAt, s0: 0, s1: L, deckHalf: half, z0: -5.12, z1: -0.32, hole: [-3.15, 0.42], rand, wood: [[0.35, 2.0], [L - 2.0, L - 0.35]] });
  k.at(0, FL - 0.02, -3.15, q => P.hatch(q, 0.33, { coam: 0.14, open: 1.85 }));
  // wintergarten: platform, brackets, rails, 20 mm
  const wgHalf = z => z < 2.1 ? 1.28 + 0.1 * smooth(-0.3, 0.6, z) : Math.sqrt(Math.max(0, 1 - ((z - 2.1) / 1.4) ** 2)) * 1.38; floorGrating(k, wgHalf, FL, -0.3, 3.46, null, rand, 0.075, 0.026);
  const rim2 = []; for (let i = 0; i <= 28; i++) { const a = -0.2 + (Math.PI + 0.4) * i / 28; rim2.push(a < 0 ? [1.36, -0.3 + (a + 0.2) * 5] : a > Math.PI ? [-1.36, -0.3 + (Math.PI + 0.2 - a) * 5] : [1.38 * Math.cos(a), 2.1 + 1.38 * Math.sin(a)]); }
  k.pipe('upper', rim2.map(p => [p[0], FL - 0.03, p[1]]), 0.04, 8); P.railing(k, rim2.filter((_, i) => i % 2 === 0), FL, 0.98, 3, 0.017, 'metal', 1);
  for (const x of [1, -1]) for (const z of [0.5, 1.5]) k.pipe('upper', [[x * (0.9 - z * 0.25), 3.3, z * 0.9], [x * 1.25, FL - 0.1, z]], 0.035, 8);
  k.pipe('upper', [[0, 3.1, 1.7], [0, FL - 0.1, 3.0]], 0.045, 8); k.put('upper', lathe([[0.2, DK], [0.16, DK + 0.4], [0.15, FL - 0.05]], 16), 0, 0, 2.3);
  k.at(0, FL, 1.95, q => P.aa20(q, { h: 1.05, el: 0.2 }), 0, Math.PI);
  for (const x of [1, -1]) k.at(x * 0.98, FL, 0.55, q => P.locker(q, 0.62, 0.52, 0.32), 0, -x * H);
  // optics and instruments: centre line kept free for the gun and foredeck
  k.at(0.46, FL, -4.62, q => P.uzo(q, 1.24)); const card = compassAt(k, object, mats, -0.5, FL, -4.68, 1.4);
  const c = L / 2; k.on(br, c + 0.17, 0, -0.022, true, q => P.voicePipe(q, FL, FL + 1.0, 1)); k.on(br, c - 0.12, 0, -0.022, true, q => P.voicePipe(q, FL, FL + 0.93, 1));
  k.on(br, c + 1.68, FL + 0.8, -0.022, true, q => P.junctionBox(q, 0.2, 0.26, 0.1, { lamp: RED_, sw: 1 })); k.on(br, c - 1.72, FL + 0.8, -0.022, true, q => P.junctionBox(q, 0.17, 0.2, 0.08, { lamp: [0.5, 1.4, 0.7] })); k.on(br, c - 2.12, FL + 0.78, -0.022, true, q => P.junctionBox(q, 0.14, 0.14, 0.07, { sw: 1 }));
  k.on(br, c + 2.2, FL + 0.82, -0.05, true, q => { q.at(0, 0, 0.13, w => { w.put('dark', lathe([[0, -0.06], [0.07, -0.05], [0.09, 0.02], [0.095, 0.05], [0.08, 0.05]], 18), 0, 0, 0, H); w.put('glass', cyl(0.082, 0.004, 18, 0.001), 0, 0, 0.045, H); w.pipe('metal', [[-0.1, 0, 0], [-0.11, 0.12, -0.02], [0.11, 0.12, -0.02], [0.1, 0, 0]], 0.008, 6, 10); }); }); // signal lamp
  k.on(br, c - 2.75, FL + 0.7, -0.09, true, q => { for (let i = 0; i < 3; i++) q.put('canvas', torus(0.13 + i * 0.012, 0.014, 22, 6), 0, 0, 0.03 + i * 0.022, 0, 0, 0, [0.7, 0.62, 0.45]); q.put('metal', box(0.03, 0.05, 0.12, 0.006), 0, 0.15, 0.04); }); // line coil
  for (const s of [c + 2.85, c - 3.25]) k.on(br, s, FL, -0.1, true, q => P.locker(q, 0.42, 0.36, 0.2));
  // periscope housings (sky ahead, attack abaft), both end below eye level
  const scopeH = (z, r, h) => k.at(0, FL, z, q => { P.flange(q, r + 0.12, 12, 'upper', 0.03); q.put('upper', lathe([[r + 0.03, 0.03], [r, 0.14], [r * 0.86, h * 0.55], [r * 0.66, h - 0.2], [r * 0.8, h - 0.16], [r * 0.8, h - 0.06], [r * 0.7, h], [0.075, h]], 24)); for (let i = 0; i < 8; i++) q.put('metal', cyl(0.014, 0.03, 6, 0.003), Math.cos(i * TAU / 8) * r * 0.74, h - 0.045, Math.sin(i * TAU / 8) * r * 0.74); for (let i = 0; i < 4; i++) q.at(0, 0.03, 0, w => w.put('upper', plate([[r * 0.9, 0], [r + 0.12, 0], [r * 0.8, 0.5]], 0.014, 0.003)), 0, i * H + 0.78); });
  scopeH(-2.15, 0.24, 1.22); scopeH(-1.35, 0.22, 1.16); k.at(0, FL + 1.42, -2.15, q => P.scopeTube(q, 1.5, 0.085, 'sky'));
  const HEAD = FL + 1.33, TR = 4.6, periscope = part(mats, node(object, 0, HEAD, -1.35, 'periscope'), q => P.scopeTube(q, 5.6, 0.075, 'attack'));
  k.at(0.86, FL, -1.25, q => { q.put('upper', lathe([[0.13, 0], [0.1, 0.05], [0.07, 0.7], [0.09, 0.72], [0.09, 0.78], [0, 0.78]], 14)); q.put('metal', torus(0.2, 0.018, 28, 8), 0, 0.99, 0, 0, 0.5); q.put('metal', box(0.03, 0.4, 0.03, 0.006), 0, 0.98, 0); }); // DF loop
  for (const x of [1, -1]) { k.at(x * 0.75, FL, -0.42, q => q.pipe('metal', [[0, 0, 0], [0, 1.0, 0], [x * 0.26, 1.0, 0]], 0.018, 7, 8)); }
  // jumping wires
  for (const x of [1, -1]) { wire(k, [x * 1.2, 5.2, -3.6], [x * 0.03, by + 0.9, bz + 0.62], 0.22); wire(k, [x * 1.36, FL + 0.96, 1.6], [x * 0.1, hull.deckY(32) + 0.55, 32], 0.2); } k.pipe('metal', [[-0.12, hull.deckY(32), 32], [0, hull.deckY(32) + 0.6, 32], [0.12, hull.deckY(32), 32]], 0.022, 7);
  for (const x of [1, -1]) k.at(x * 0.52, hull.deckY(-6.3) + 0.03, -6.6, q => P.locker(q, 0.7, 0.46, 0.4));

  /* underwater */
  k.at(0, 0, 0, q => { for (const x of [1, -1]) { q.pipe('metal', [[x * 0.75, -2.7, 20], [x * 0.95, -2.95, 26.8]], 0.09, 10); q.put('hull', plate([[-0.25, 0], [0.25, 0], [0.18, 1.6], [-0.18, 1.6]], 0.07, 0.02), x * 0.9, -2.95, 26.1, 0, H, x * 0.5); q.put('hull', plate([[0, 0], [2.6, 0], [2.5, 0.5], [0.5, 0.9]], 0.07, 0.02), x * 0.5, -1.7, 26.6, 0, -H, x * 0.9); } q.put('hull', plate([[0, 0.4], [0, -1.2], [4.5, 0.6], [4.5, 1.2]], 0.18, 0.04), 0, -2.5, 23.2, 0, -H); q.put('hull', box(0.7, 0.35, 30, 0.08), 0, -4.68, -1); for (const x of [1, -1]) q.put('hull', plate([[0, 0], [0.7, 0.05], [0.5, 0.35], [0, 0.4]], 0.08, 0.02), x * 0.85, -2.9, -26.3, 0, 0, 0); });
  const guns = P.deckGun(k, mats, object, 0, DK + 0.62, -11, { r: 0.052, L: 3.35, ty: 0.72, base: 0.6, sight: 0.42, tints: { upper: [0.7, 0.71, 0.72] } });
  k.bakeAO(); k.build(mats, object, 'sub_');
  const props = [1, -1].map(x => part(mats, node(object, x * 0.96, -2.96, 27.1, 'prop'), q => P.propeller(q, 0.8, 3, x)));
  const rudder = node(object, 0, -2.9, 28.4, 'rudder'), rudders = [1, -1].map(x => part(mats, node(object, x * 0.96, -2.9, 28.4, 'rud'), q => { q.put('hull', plate([[-0.3, -1.0], [0.75, -0.85], [0.8, 0.85], [-0.3, 1.0]], 0.12, 0.05), 0, 0, 0, 0, -H); q.put('hull', cyl(0.07, 1.3, 10, 0.01), 0, 0.6, 0); }));
  const plane = (z, y, span, inner, ch, name) => part(mats, node(object, 0, y, z, name), q => { q.put('metal', cyl(0.07, 2 * inner + 0.5, 10, 0.01), -inner - 0.25, 0, 0, 0, 0, -H); for (const x of [1, -1]) q.at(0, 0, 0, w => w.put('hull', plate([[inner, -ch * 0.4], [span, -ch * 0.25], [span, ch * 0.45], [inner, ch * 0.55]].map(p => [p[0] * x, p[1]]), 0.12, 0.05), 0, 0, 0, H)); });
  const o = { object, length: 67.1, beam: 6.2, draft: 4.8, height: HEAD + 4.85, deckY: DK, bridgeCam: V(0, FL + 1.76, -4.1), gunCam: V(-0.37, DK + 0.62 + 0.72 + 0.42, -11 + 0.72), scopeBase: V(0, HEAD + TR - 0.13, -1.35), periscopeTravel: TR, periscope, gun: guns, rudder,
    planesFwd: plane(-26.6, -2.6, 1.95, 0.95, 1.1, 'planesFwd'), planesAft: plane(29.9, -2.75, 1.9, 0.12, 1.0, 'planesAft'), props, bowTubes: V(0, -1.9, -31), sternTubes: V(0, -1.6, 31), funnels: [V(-2, 0.95, 13.4), V(2, 0.95, 13.4)], fires: [V(0, 2, -14), V(0, 4.6, 0.8), V(0.3, 1.9, 9), V(0, 1.7, 20)] };
  return finish(o, mats, { object, card, rudders }, env);
}
const DIM_ = P.DIM, RED_ = P.RED;

/* ================= Gato ================= */
function buildGato({ env, seed = 1 }) {
  const rand = rng(seed * 6271 + 3), mats = tinted(createShipMaterials(env, 'gato_black')), object = new THREE.Group(), k = new Kit(); object.name = 'gato';
  const DK = 2.5, FL = 6.0, RIM = 7.2, hull = makeHull({ z0: -47.5, z1: 47.5, lb: 10, ls: 9, top: 44,
    rx: [[-47.5, 0], [-45, 0.4], [-40, 1.35], [-32, 2.7], [-22, 3.75], [-10, 4.14], [10, 4.14], [22, 3.6], [32, 2.4], [40, 1.2], [45, 0.45], [47.5, 0]],
    ry: [[-47.5, 2.0], [-40, 2.5], [-28, 3.1], [-10, 3.4], [12, 3.4], [26, 3.0], [36, 2.1], [43, 1.2], [47.5, 0.6]], yc: [[-47.5, -1.2], [-40, -1.55], [-28, -1.7], [-10, -1.75], [12, -1.75], [26, -1.4], [36, -0.7], [43, 0], [47.5, 0.4]],
    dw: [[-47.5, 0], [-46.2, 0.5], [-43, 1.05], [-38, 1.6], [-30, 2.1], [-18, 2.42], [6, 2.5], [20, 2.35], [32, 1.9], [41, 1.25], [46, 0.7], [47.5, 0]], dy: [[-47.5, 4.0], [-42, 3.62], [-34, 3.15], [-24, 2.75], [-12, 2.55], [0, DK], [20, 2.42], [47.5, 2.15]],
    rakeB: [[0, 0], [1.5, 0.7], [3.5, 1.7], [5, 3.0], [7.5, 6.5]], rakeS: [[0, 0], [1, 0.3], [2.2, 2.0], [4, 6]] });
  hull.loft(k, 'hull', 96);
  const S = (z0, z1, step, w, h, y, skip) => hull.slots(k, 'dark', { z0, z1, step, w, h, y, skip, r: 0.5, tint: [0.45, 0.45, 0.45] });
  S(-41, 42, 0.62, 0.36, 0.2, z => lerp(0.72, 1.35, smooth(-22, -42, z)) + 0.1); S(-36, 38, 1.24, 0.42, 0.1, z => hull.deckY(z) - 0.26); S(-44.5, -37, 0.62, 0.3, 0.2, z => hull.deckY(z) - 0.95);
  hull.seam(k, 'hull', z => hull.deckY(z) - 0.08, -46.4, 46.3, 0.035, 0.02); hull.seam(k, 'hull', z => lerp(0.5, 1.15, smooth(-22, -42, z)), -40, 40, 0.025, 0.012);
  const holes = [[-0.4, 0.4, -33.4, -32.5], [-0.4, 0.4, 13.5, 14.4], [-0.65, 0.65, -16.65, -15.35], [-1.2, 1.2, -8.3, 2.6]];
  hull.deckBase(k, 'dark', 'hull', -47, 47, 0.16); hull.planks(k, 'deck', { z0: -44.6, z1: 44, w: 0.115, gap: 0.026, margin: 0.16, holes, rand, len: 6 });
  k.at(0, hull.deckY(-33) + 0.03, -32.95, q => P.hatch(q, 0.33, { coam: 0.12 })); k.at(0, hull.deckY(14) + 0.03, 13.95, q => P.hatch(q, 0.33, { coam: 0.12 }));
  for (const [z, s] of [[-39.5, 1], [-24, 1.1], [10, 1.1], [27, 1.1], [39, 0.9]]) for (const x of [1, -1]) k.at(x * (hull.deckHalf(z) - 0.24), hull.deckY(z) + 0.035, z, q => q.at(0, 0, 0, w => P.bollards(w, s), 0, H));
  for (const z of [-43, -29, -20, 18, 34]) for (const x of [1, -1]) k.at(x * (hull.deckHalf(z) - 0.12), hull.deckY(z) + 0.035, z, P.cleat);
  for (const z of [-41.2, 40]) k.at(0, hull.deckY(z), z, q => { q.put('metal', lathe([[0.32, 0.02], [0.3, 0.07], [0.18, 0.16], [0.17, 0.42], [0.27, 0.52], [0.28, 0.58], [0.16, 0.63], [0, 0.64]], 18)); for (let i = 0; i < 6; i++) q.at(0, 0, 0, w => w.put('metal', box(0.03, 0.26, 0.035, 0.006), 0.19, 0.29, 0), 0, i * TAU / 6); });
  // JP sound head, torpedo-loading skid, bow bullnose, anchor, folded bow planes rig
  k.at(1.0, hull.deckY(-37), -37, q => { q.put('metal', cyl(0.07, 0.55, 12, 0.01)); q.put('metal', cyl(0.085, 1.0, 12, 0.03), -0.5, 0.6, 0, 0, 0, -H); });
  for (const x of [-0.35, 0.35]) k.pipe('metal', [[x, hull.deckY(-30) + 0.05, -30.8], [x, hull.deckY(-27) + 0.05, -27]], 0.03, 7);
  k.at(0, hull.deckY(-47), -46.8, q => { q.put('hull', torus(0.24, 0.07, 22, 8), 0, 0.2, 0); q.put('hull', box(0.5, 0.1, 0.5, 0.03), 0, 0, 0.1); q.pipe('metal', [[0, 0.4, 0.3], [0, 1.5, 0.3]], 0.03, 8); });
  { const q = hull.surf(-39.5, 2.1, 0.02); k.at(q[0], q[1], q[2], a => { a.put('dark', cyl(0.42, 0.02, 24, 0.004), 0, 0, 0, 0, 0, -H, DIM_); a.put('metal', cyl(0.06, 0.8, 10, 0.012), 0.06, -0.3, 0); a.pipe('metal', [[0.09, 0.02, -0.36], [0.08, -0.28, -0.2], [0.08, -0.34, 0], [0.08, -0.28, 0.2], [0.09, 0.02, 0.36]], 0.06, 8, 14); }, 0, -0.1); }
  for (const x of [1, -1]) { for (const y of [-1.0, -2.0, -2.95]) { const q = hull.surf(-40.5, y, 0.02); k.thin(() => k.at(x * q[0], q[1], q[2], a => a.put('dark', torus(0.3, 0.018, 28, 6), 0, 0, 0, 0, H), 0, x * 0.3)); } for (const z of [10.5, 19.5]) { const q = hull.surf(z, 1.15); k.at(x * q[0], q[1], q[2], a => { a.put('metal', lathe([[0.2, -0.3], [0.2, 0.12], [0.225, 0.13], [0.225, 0.17], [0.17, 0.17], [0.16, 0]], 18), 0, 0, 0, 0, 0, -x * H); a.put('dark', cyl(0.17, 0.01, 16, 0.002), x * 0.04, 0, 0, 0, 0, -x * H, [0.2, 0.2, 0.2]); }); } }

  /* fairwater */
  const ctl = [[1.22, -4.6], [1.27, -5.6], [1.28, -6.6], [1.2, -7.6], [0.98, -8.3], [0.55, -8.72]], ring = [...ctl.map(p => [-p[0], p[1]]), [0, -8.86], ...ctl.slice().reverse()], br = new Path(ring);
  const low = new Path([...ring, [1.2, -2.5], [1.2, 0], [1.05, 2.0], [0.6, 3.0], [0, 3.3], [-0.6, 3.0], [-1.05, 2.0], [-1.2, 0], [-1.2, -2.5]], true), CIG = 5.3, flare = y => 0.12 * (1 - smooth(DK, 4.6, y));
  const lowTop = s => { const p = low.at(s); return lerp(FL - 0.02, CIG - 0.02, smooth(-4.35, -4.25, p.z)); };
  k.put('upper', wall(low, { y0: DK - 0.05, y1: lowTop, off: flare, t: 0.03, rows: 9, step: 0.15, inner: false, cap: false })); k.put('upper', box(2.42, FL - CIG, 0.03, 0.005), 0, (FL + CIG) / 2 - 0.02, -4.3);
  { const r = []; for (const y of [2.7, 3.9, 5.12]) for (let s = 0; s < low.len; s += 0.1) { const p = low.at(s), o = flare(y); r.push([p.x + p.nx * o, y, p.z + p.nz * o, p.nx, 0, p.nz]); } for (let s = 0; s < low.len; s += low.len / 16) for (let y = 2.8; y < 5.1; y += 0.1) { const p = low.at(s + 0.4), o = flare(y); r.push([p.x + p.nx * o, y, p.z + p.nz * o, p.nx, 0, p.nz]); } k.rivets('upper', r, 0.012); }
  k.put('upper', wall(low, { s0: low.s(-1, -6), s1: low.s(1, -6), y0: 4.55, y1: 4.75, off: (y, v, s) => flare(y) + 0.004 + 0.2 * v * v * Math.sin(Math.PI * clamp((s - low.s(-1, -6)) / (low.s(1, -6) - low.s(-1, -6)))) ** 0.4, t: 0.014, rows: 4, step: 0.14 }));
  for (const x of [1, -1]) { for (let z = -7.4; z < 2.4; z += 0.6) k.on(low, low.s(x, z), 2.85, 0.112, false, q => q.thin(() => q.put('dark', box(0.36, 0.16, 0.012, 0.005), 0, 0, 0, 0, 0, 0, [0.4, 0.4, 0.4])));
    for (let y = 2.95; y < 6; y += 0.3) k.on(low, low.s(x, -5.0), y, flare(y), false, q => q.pipe('metal', [[-0.18, 0, 0], [-0.18, 0, 0.09], [0.18, 0, 0.09], [0.18, 0, 0]], 0.013, 6));
    k.on(low, low.s(x, -1.2), 4.1, 0.005, false, q => { q.put('upper', box(0.7, 1.35, 0.025, 0.008)); q.put('metal', torus(0.09, 0.01, 18, 6), 0.2, 0, 0.03); for (const y of [-0.5, 0.5]) q.put('metal', box(0.1, 0.05, 0.03, 0.006), -0.34, y, 0.02); }); // access door
    k.on(low, low.s(x, -7.5), 5.45, 0.02, false, q => { q.put('upper', box(0.22, 0.2, 0.1, 0.02), 0, 0, 0.04); q.thin(() => q.put('glass', ball(0.06, 12, 8), 0, 0, 0.09, 0, 0, 0, x > 0 ? [0.4, 1.6, 0.8] : [1.8, 0.4, 0.3])); });
    k.pipe('metal', Array.from({ length: 17 }, (_, i) => { const p = low.at(low.s(x, lerp(-7.4, 2, i / 16))); return [p.x + p.nx * 0.14, 5.02, p.z + p.nz * 0.14]; }), 0.015, 7); }
  const L = br.len, topAt = s => RIM - 0.22 * (1 - smooth(0.05, 0.7, Math.min(s, L - s))), half = z => (z < -8.74 ? 0.2 : br.half(z)) - 0.03;
  k.tints = { upper: [2.2, 2.2, 2.25], wood: [1.7, 1.6, 1.5] };
  bridgeWell(k, br, { floor: FL, rim: RIM, topAt, s0: 0, s1: L, deckHalf: half, z0: -8.76, z1: -4.32, hole: [-6.7, 0.42], rand, outer: [1, 1, 1], lip: 0.15, frame: 0.48 });
  k.at(0, FL - 0.02, -6.7, q => P.hatch(q, 0.33, { coam: 0.16, open: 1.85 }));
  // instruments: TBT starboard, gyro repeater port, 7MC speaker, voice tubes, alarm contacts
  k.at(0.5, FL, -8.02, q => P.uzo(q, 1.24)); const card = compassAt(k, object, mats, -0.52, FL, -8.28, 1.4);
  const c = L / 2; k.on(br, c + 0.12, 0, -0.022, true, q => P.voicePipe(q, FL, FL + 0.96, 1));
  k.on(br, c - 0.2, FL + 0.82, -0.022, true, q => { q.put('upper', box(0.24, 0.24, 0.11, 0.02), 0, 0, 0.055); q.put('dark', cyl(0.092, 0.008, 24, 0.003), 0, 0, 0.11, H, 0, 0, DIM_); for (let i = -4; i <= 4; i++) q.thin(() => q.put('metal', box(2 * Math.sqrt(0.0075 - (i * 0.019) ** 2), 0.005, 0.006, 0.001), 0, i * 0.019, 0.121)); });
  k.on(br, c + 1.7, FL + 0.82, -0.022, true, q => { P.junctionBox(q, 0.2, 0.26, 0.1, { lamp: RED_ }); q.put('metal', cyl(0.04, 0.03, 16, 0.006), 0, -0.05, 0.11, H, 0, 0, RED_); }); k.on(br, c + 2.12, FL + 0.8, -0.022, true, q => P.junctionBox(q, 0.15, 0.18, 0.08, { sw: 1 })); k.on(br, c - 1.75, FL + 0.8, -0.022, true, q => P.junctionBox(q, 0.2, 0.22, 0.09, { lamp: [0.5, 1.4, 0.7], sw: 1 }));
  k.on(br, c - 2.3, FL + 0.8, -0.05, true, q => { q.put('upper', box(0.26, 0.2, 0.12, 0.02), 0, 0, 0.1); q.pipe('metal', [[-0.05, 0.1, 0.1], [-0.05, 0.14, 0.1], [0.05, 0.14, 0.1], [0.05, 0.1, 0.1]], 0.008, 6); }); // binocular box
  for (const s of [c + 2.75, c - 3.0]) k.on(br, s, FL, -0.1, true, q => P.locker(q, 0.46, 0.38, 0.22));
  k.tints = null;
  // periscope shears: two tapered columns, web plates, lookout platforms with guard hoops
  const S0 = -3.9, S1 = -2.75, ST = 11.1; for (const [z, h] of [[S0, ST], [S1, ST - 0.35]]) { k.put('upper', lathe([[0.32, DK + 1.5], [0.3, FL], [0.24, 8.4], [0.17, h - 0.35], [0.2, h - 0.33], [0.2, h - 0.2], [0.16, h - 0.18], [0.15, h], [0.085, h]], 22), 0, 0, z); for (const y of [7.4, 9.6]) k.put('upper', torus(y < 8 ? 0.275 : 0.215, 0.02, 24, 7), 0, y, z, H); }
  k.put('upper', plate([[S0 + 0.1, 7.6], [S1 - 0.1, 7.6], [S1 - 0.1, 7.9], [S1 - 0.35, 8.3], [S0 + 0.35, 8.3], [S0 + 0.1, 7.9]].map(p => [-p[0], p[1]]), 0.05, 0.01), 0, 0, 0, 0, H); for (const y of [9.5, 10.4]) k.put('upper', box(0.12, 0.14, S1 - S0, 0.02), 0, y, (S0 + S1) / 2);
  k.pipe('upper', [[0, CIG, -1.7], [0, 9.3, S1 + 0.15]], 0.05, 8); for (let y = 6.3; y < 8.5; y += 0.32) k.pipe('metal', [[-0.17, y, S1 + 0.2 - (y - 8) * 0.05], [-0.17, y, S1 + 0.34], [0.17, y, S1 + 0.34], [0.17, y, S1 + 0.2 - (y - 8) * 0.05]], 0.012, 6);
  const LK = 8.75; for (const x of [1, -1]) k.at(x * 0.78, LK, S0 + 0.35, q => { const O = [[-0.5, -0.45], [0.2, -0.45], [0.42, -0.25], [0.42, 0.35], [0.2, 0.55], [-0.5, 0.55]].map(p => [p[0] * x, p[1]]); q.put('upper', plate(O, 0.03, 0.008), 0, 0, 0, H); q.pipe('upper', [[-0.5 * x, -0.9, 0], [0.25 * x, -0.02, 0]], 0.035, 8); q.pipe('upper', [[-0.5 * x, -0.8, 0.4], [0.2 * x, -0.02, 0.4]], 0.03, 8);
    P.railing(q, O, 0, 1.02, 2, 0.02, 'metal'); });
  // attack periscope moves; observation scope fixed low in the after column
  const HEAD = ST + 0.2, TR = 5.2, periscope = part(mats, node(object, 0, HEAD, S0, 'periscope'), q => P.scopeTube(q, 7.6, 0.08, 'attack')); k.at(0, ST - 0.02, S1, q => P.scopeTube(q, 1.4, 0.085, 'sky'));
  // SJ surface-search dish ahead of the shears, SD mast abaft
  k.put('upper', lathe([[0.075, 7.9], [0.06, 11.55]], 12), 0, 0, S0 - 0.42); for (const y of [8.4, 9.8, 10.8]) k.put('upper', box(0.08, 0.07, 0.36, 0.01), 0, y, S0 - 0.24); k.at(0, 11.75, S0 - 0.42, q => { q.put('metal', cyl(0.07, 0.2, 12, 0.01), 0, -0.2, 0); q.thin(() => { const d = lathe([[0, 0], [0.1, 0.012], [0.22, 0.05], [0.34, 0.12]], 26, false); q.put('metal', d, 0, 0, 0.05, -H); q.put('metal', { p: d.p.map((v, i) => i % 3 === 1 ? v - 0.012 : v), n: d.n.map(v => -v), i: d.i.map((v, i, A) => A[i - (i % 3) + [0, 2, 1][i % 3]]) }, 0, 0, 0.05, -H); q.pipe('metal', [[0, 0, 0.04], [0, 0, -0.24]], 0.014, 6); q.put('dark', box(0.1, 0.05, 0.05, 0.008), 0, 0, -0.24); }); });
  k.put('metal', lathe([[0.06, CIG], [0.045, 11.0], [0, 11.02]], 10), 0, 0, -1.25); for (const a of [0, H]) k.pipe('metal', [[-0.7 * Math.cos(a), 10.9, -1.25 - 0.7 * Math.sin(a)], [0.7 * Math.cos(a), 10.9, -1.25 + 0.7 * Math.sin(a)]], 0.013, 6);
  // cigarette deck
  const cg = z => z < 1.9 ? 1.42 : Math.sqrt(Math.max(0, 1 - ((z - 1.9) / 1.5) ** 2)) * 1.42; floorGrating(k, cg, CIG, -4.25, 3.36, null, rand, 0.08, 0.028);
  const rl = [[1.4, -3.6], [1.4, -2.8], [1.4, -2], [1.4, -1.2], [1.4, -0.4], [1.4, 0.4], [1.4, 1.2]], arc = Array.from({ length: 9 }, (_, i) => [1.4 * Math.cos(Math.PI * i / 8), 1.9 + 1.44 * Math.sin(Math.PI * i / 8)]), rr = [...rl, ...arc, ...rl.slice().reverse().map(p => [-p[0], p[1]])];
  k.pipe('upper', rr.map(p => [p[0], CIG - 0.04, p[1]]), 0.045, 8, 60); P.railing(k, rr, CIG, 1.05, 3, 0.018); for (const x of [1, -1]) for (const z of [-3, -1.4, 0.4]) k.pipe('upper', [[x * 1.2, 4.5, z], [x * 1.4, CIG - 0.06, z]], 0.03, 7);
  k.at(0, CIG, 1.7, q => P.aa20(q, { h: 1.2, el: 0.2, us: true }), 0, Math.PI); k.at(0.75, CIG, -0.6, q => P.uzo(q, 1.2), 0, Math.PI); for (const x of [1, -1]) k.at(x * 1.12, CIG, 0.45, q => P.locker(q, 0.72, 0.58, 0.36), 0, -x * H);
  for (const x of [1, -1]) k.at(x * 0.7, hull.deckY(-10) + 0.03, -10.2, q => P.locker(q, 0.8, 0.5, 0.45));
  wire(k, [0, 8.0, S0 - 0.5], [0, 8.01, S0 - 0.52], 0, 0.01, false); for (const x of [1, -1]) wire(k, [x * 0.1, ST - 0.5, S1 + 0.1], [x * 0.3, hull.deckY(44) + 0.5, 44], 0.35); k.pipe('metal', [[-0.3, hull.deckY(44), 44], [-0.3, hull.deckY(44) + 0.55, 44], [0.3, hull.deckY(44) + 0.55, 44], [0.3, hull.deckY(44), 44]], 0.025, 7);
  // deck edge life-line stanchions aft
  /* underwater */
  for (const x of [1, -1]) { k.pipe('metal', [[x * 1.4, -3.0, 30], [x * 1.75, -3.15, 40.2]], 0.12, 10); k.put('hull', plate([[-0.3, 0], [0.3, 0], [0.22, 2.2], [-0.22, 2.2]], 0.09, 0.03), x * 1.7, -3.15, 39.4, 0, H, x * 0.6); }
  k.put('hull', plate([[0, 0.4], [0, -1.4], [6.5, 1.6], [6.5, 2.2]], 0.25, 0.05), 0, -3.2, 35.5, 0, -H); k.put('hull', box(0.9, 0.3, 46, 0.08), 0, -5.1, -1);
  const guns = P.deckGun(k, mats, object, 0, DK + 0.75, -16, { r: 0.062, L: 4.4, ty: 0.75, base: 0.7, sight: 0.44, us: true, tints: { upper: [1.5, 1.5, 1.55], metal: [1.2, 1.2, 1.2] } });
  k.bakeAO(); k.build(mats, object, 'sub_');
  const props = [1, -1].map(x => part(mats, node(object, x * 1.76, -3.15, 40.5, 'prop'), q => P.propeller(q, 1.2, 4, x)));
  const rudder = node(object, 0, -2.6, 43, 'rudder'), rudders = [part(mats, node(object, 0, -2.4, 43, 'rud'), q => { q.put('hull', plate([[-0.7, -1.6], [1.5, -1.3], [1.6, 1.4], [-0.7, 1.7]], 0.2, 0.08), 0, 0, 0, 0, -H); q.put('hull', cyl(0.12, 1.6, 12, 0.01), 0, 1.4, 0); })];
  const plane = (z, y, span, inner, ch, name) => part(mats, node(object, 0, y, z, name), q => { q.put('metal', cyl(0.09, 2 * inner + 0.6, 10, 0.01), -inner - 0.3, 0, 0, 0, 0, -H); for (const x of [1, -1]) q.put('hull', plate([[inner, -ch * 0.45], [span, -ch * 0.25], [span, ch * 0.45], [inner, ch * 0.55]].map(p => [p[0] * x, p[1]]), 0.16, 0.06), 0, 0, 0, H); });
  const o = { object, length: 95, beam: 8.3, draft: 5.25, height: ST + TR + 5.6, deckY: DK, bridgeCam: V(0, FL + 1.75, -7.7), gunCam: V(-0.37, DK + 0.75 + 0.75 + 0.44, -16 + 0.78), scopeBase: V(0, HEAD + TR - 0.13, S0), periscopeTravel: TR, periscope, gun: guns, rudder,
    planesFwd: plane(-39, -0.9, 3.3, 1.45, 1.5, 'planesFwd'), planesAft: plane(42, -2.3, 3.0, 0.2, 1.5, 'planesAft'), props, bowTubes: V(0, -2, -44), sternTubes: V(0, -1.2, 45), funnels: [V(-2.6, 1.15, 19.6), V(2.6, 1.15, 19.6), V(-2.8, 1.15, 10.6), V(2.8, 1.15, 10.6)], fires: [V(0, 2.8, -20), V(0, 5.5, 0), V(0.4, 2.7, 9), V(0, 2.5, 28)] };
  return finish(o, mats, { object, card, rudders }, env);
}

export const SUBS = { type7: { name: 'Type VIIB/C', build: buildType7 }, gato: { name: 'Gato class', build: buildGato } };

/* ================= ordnance (geometry and materials cached, instances are cheap clones) ================= */
const cache = new WeakMap();
function ordnance(env, id, kit) { let c = cache.get(env); if (!c) cache.set(env, c = { mats: tinted(createShipMaterials(env, 'kriegsmarine_uboat')) }); if (!c[id]) { c[id] = new THREE.Group(); c[id].name = id; const k = kit(); k.bakeAO(0.4, 0.05); k.build(c.mats, c[id], id + '_'); } return c[id].clone(); }
export const buildTorpedo = ({ env }) => ordnance(env, 'torpedo', P.torpedoKit);
export const buildDepthCharge = ({ env }) => ordnance(env, 'depthCharge', P.chargeKit);
export const buildShell = ({ env }) => ordnance(env, 'shell', P.shellKit);
