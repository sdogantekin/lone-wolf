// Merchant ships and small auxiliaries. See docs/CONTRACT.md ("Ship build() result").
// build({ env, seed = 1, variant = 0, lit = false, style }) : variant + seed pick paint, funnel bands, mast layout and deck cargo.
// lit = peacetime lights (portholes, windows, navigation and mast lights). freighter_large: style 'liberty' (default) | 'maru'.
import * as THREE from 'three';
import { createShipMaterials } from '../gfx/shipMaterial.js';
import { Kit, makeHull, outline, ring, rng, lerp } from './merchantKit.js';
import { partsFor } from './merchantParts.js';

const PI = Math.PI, V = a => new THREE.Vector3(...a), pick = (r, a) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
// [preset, overrides, band colour]
const FREIGHTER_PAINT = [
  ['merchant_grey', {}, 0x9aa0a0], ['merchant_black_buff', { rust: 0.7 }, 0xc9c2ae], ['merchant_rust', {}, 0x8a3b2a], ['merchant_green', {}, 0xb9ad86],
  ['merchant_grey', { hull: 0x3c444a, upper: 0x6a7478, funnel: 0x23272a }, 0x9a4334], ['merchant_black_buff', { hull: 0x2a2624, upper: 0xa89a7c, funnel: 0x7e3324 }, 0x1d1d1d], ['merchant_grey', { hull: 0x7a8487, upper: 0x8c9596, funnel: 0x55606a }, 0x2b3a50],
];
const MARU_PAINT = [
  ['merchant_grey', { hull: 0x4a5250, upper: 0x646b66, funnel: 0x4c5350 }, 0x8a8d84], ['merchant_black_buff', { hull: 0x22262a, upper: 0x9c9682, funnel: 0x25282a }, 0xb7b2a2], ['merchant_rust', { hull: 0x3e4440, upper: 0x767a6c }, 0x8c3a2a],
  ['merchant_green', { hull: 0x3f4d44, upper: 0x66705f, funnel: 0x3c463c }, 0xa9a88e], ['merchant_grey', { hull: 0x363d42, upper: 0x7a807e, funnel: 0x8c8468 }, 0x24282a],
];
const TANKER_PAINT = [
  ['merchant_grey', {}, 0x8f9696], ['merchant_black_buff', { upper: 0xb9b29c, funnel: 0x22262a }, 0xb0a890], ['merchant_grey', { hull: 0x3b434b, upper: 0x66717a, funnel: 0x4a545c }, 0x8a3a2a], ['merchant_rust', { upper: 0x938c7a }, 0xa8a08a], ['merchant_grey', { hull: 0x73807f, upper: 0x89928f }, 0x33404c],
];
const LINER_PAINT = [['liner_troop', {}, 0x8a9296], ['liner_troop', { hull: 0x3a4248, upper: 0x707a80, funnel: 0x59636a }, 0x2a2f33], ['merchant_black_buff', { rust: 0.35, upper: 0xc3bca8 }, 0x1d1f20], ['liner_troop', { hull: 0x4f5a55, upper: 0x7d867c }, 0x3a443e], ['liner_troop', { hull: 0x7b868b, upper: 0x90999c }, 0x59646c]];
const ORE_PAINT = [['merchant_rust', {}, 0xb0a48c], ['merchant_black_buff', { rust: 0.9 }, 0x25282a], ['merchant_grey', { rust: 0.9 }, 0x8a3b2a], ['merchant_rust', { hull: 0x57291f, upper: 0xa39a84 }, 0xa39a84], ['merchant_green', { rust: 0.9 }, 0x2a2c2c]];
const TRAWLER_PAINT = [['trawler', {}, 0x9a9484], ['trawler', { hull: 0x5d676b, upper: 0x7c8587, funnel: 0x6b7477 }, 0x2a2e30], ['western_approaches', { rust: 0.7 }, 0x7d98a4], ['trawler', { hull: 0x23282b, upper: 0x8a6f4a }, 0x8e3b2b], ['trawler', { hull: 0x39453f, upper: 0x7d8272 }, 0x20262a]];
const BANDS = [[], [[0.52, 0.7, 'band']], [[0.45, 0.55, 'band'], [0.65, 0.75, 'band']], [[0.35, 0.8, 'band']], [[0.74, 0.93, 'band']], [[0.6, 0.66, 'band'], [0.7, 0.76, 'band'], [0.8, 0.86, 'band']]];

function start(o, salt, paints, spec) {
  const { env, seed = 1, variant = 0, lit = false } = o, r = rng(seed * 7919 + variant * 104729 + salt * 31), [preset, over, band] = paints[(((variant + seed * 3) % paints.length) + paints.length) % paints.length];
  const k = new Kit(), H = makeHull(k, spec), P = partsFor(k, r, { lit });
  const c = { env, o, r, k, H, P, lit, preset, over: { seed: (seed * 13 + variant * 7) % 97, ...over }, band, bands: BANDS[(variant * 5 + seed) % BANDS.length], guns: [], funnels: [], fires: [], searchlights: [], racks: [], extra: {}, variant };
  H.shell(); H.strake(0, 1, 0, 0.1); return c;
}

function finish(c, alias = {}) {
  const { env, k, H, lit } = c, group = new THREE.Group(), mats = createShipMaterials(env, c.preset, c.over), lent = [];
  const extra = (color, more) => { // same shader, other colour, driven by the uniforms of the main set
    const m = createShipMaterials(env, c.preset, { ...c.over, upper: color, rust: 0.25, camo: 'none', ...more });
    for (const u of Object.keys(m.uniforms)) if (mats.uniforms[u]) Object.defineProperty(m.uniforms[u], 'value', { get: () => mats.uniforms[u].value, set() {} });
    m.setRoot?.(group); lent.push(m); return m.upper;
  };
  const glow = () => (lit ? (env.isNight ? 5 : 0.9) : 0); mats.light.emissiveIntensity = glow();
  const used = k.b, map = { ...mats };
  for (const [from, to] of Object.entries({ mast: c.over.funnel === 0x7e3324 ? 'upper' : 'funnel', boat: 'upper', brass: 'metal', ...alias })) if (used[from]) { const a = used[from], b = k.bucket(to), n = b.p.length / 3; if (a === b) continue; for (const v of a.p) b.p.push(v); for (const v of a.n) b.n.push(v); for (const i of a.i) b.i.push(i + n); delete used[from]; }
  map.funnel ||= mats.upper; if (used.band) map.band = extra(c.band); if (used.truck) map.truck = extra(0x555b3c); for (const [n, col] of Object.entries(c.extra)) if (used[n]) map[n] = extra(col);
  k.build(map, group); mats.setRoot?.(group);
  const turrets = c.guns.map(g => {
    const yaw = new THREE.Group(), pitch = new THREE.Group(), muzzle = new THREE.Object3D(), a = new Kit(), b = new Kit(), s = g.scale || 1;
    a.cyl('metal', [0, -0.05, 0], [0, 0.2, 0], 0.95 * s, 0.9 * s, 14); a.cyl('metal', [0, 0.2, 0], [0, 1.05 * s, 0], 0.5 * s, 0.34 * s, 12); for (const e of [-1, 1]) { a.box('metal', e * 0.36 * s, 0.95 * s, 0, 0.12 * s, 0.75 * s, 0.7 * s, 1, 0.5); a.cyl('metal', [e * 0.4 * s, 1.25 * s, 0.3 * s], [e * 0.75 * s, 1.25 * s, 0.3 * s], 0.05, 0.05, 6); a.cyl('metal', [e * 0.72 * s, 1.25 * s, 0.3 * s], [e * 0.76 * s, 1.25 * s, 0.3 * s], 0.24 * s, 0.24 * s, 10, 2); }
    if (g.shield) { const y0 = 0.7 * s, y1 = 2.35 * s, z = -0.75 * s; a.wall('metal', [[-1.05 * s, 0.5 * s], [-1.05 * s, z], [-0.24 * s, z - 0.1]], y0, y1 - y0, 0.06); a.wall('metal', [[0.24 * s, z - 0.1], [1.05 * s, z], [1.05 * s, 0.5 * s]], y0, y1 - y0, 0.06); a.box('metal', 0, 2.0 * s, z - 0.07, 0.6 * s, 0.35 * s, 0.06); a.box('metal', 0, y0, z - 0.07, 0.6 * s, 0.45 * s, 0.06); }
    const L = (g.len || 4.2) * s; b.cyl('metal', [0, 0, 1.1 * s], [0, 0, -0.9 * s], 0.2 * s, 0.17 * s, 10, 2); b.cyl('metal', [0, 0, -0.9 * s], [0, 0, -L], 0.115 * s, 0.075 * s, 10, 1); b.cyl('metal', [0, 0, -L + 0.18], [0, 0, -L], 0.1 * s, 0.1 * s, 10, 2); b.box('metal', 0, -0.2 * s, 1.0 * s, 0.4 * s, 0.4 * s, 0.4 * s); b.cyl('metal', [0, 0.27 * s, 0.4 * s], [0, 0.27 * s, -0.9 * s], 0.09 * s, 0.09 * s, 8, 2);
    a.build({ metal: mats.metal }, yaw); b.build({ metal: mats.metal }, pitch); yaw.position.set(...g.at); yaw.rotation.y = -g.dir; pitch.position.y = 1.55 * s; muzzle.position.z = -L; pitch.add(muzzle); yaw.add(pitch); group.add(yaw); return { yaw, pitch, muzzle, arc: g.arc };
  });
  const box = new THREE.Box3(); for (const m of group.children) if (m.geometry) { m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); box.union(m.geometry.boundingBox); }
  const out = { object: group, length: H.L, beam: H.B, draft: H.T, height: box.max.y - box.min.y, deckY: H.y(0), materials: mats, turrets, funnels: c.funnels.map(V), fires: c.fires.map(V), searchlights: c.searchlights.map(V), racks: c.racks.map(V), triangles: 0 };
  if (lit) out.update = () => { mats.light.emissiveIntensity = glow(); };
  group.traverse(m => { if (m.geometry) out.triangles += m.geometry.index.count / 3; });
  if (lent.length) { const d = mats.dispose; mats.dispose = () => { d?.(); for (const m of lent) m.dispose(); }; }
  return out;
}

// ---- shared arrangements
const bowGear = (c, z, y, ez) => { const { k, P, H } = c; P.windlass(y, z); for (const s of [-1, 1]) { P.bitts(s * (H.w(z + 4, 2) - 1.4), y, z + 4); k.path('dark', [[s * 0.95, y + 0.9, z - 0.55], [s * 1.0, y + 0.25, z - 2.2], [s * 1.0, y - 0.1, z - 2.6]], 0.13, 5); P.mushroom(s * 1.6, y, z + 2.6, 0.7, 0.28); } k.line('metal', [0, y, ez], [0, y + 2.6, ez], 0.05); };
// raised platform with the defensive gun at the stern
const sternGun = (c, z, y, h = 2.3, rad = 2.7, scale = 1.05) => {
  const { k, P } = c; k.prism('upper', ring(rad * 0.55, 12, 0, z), y - 0.5, y + h, null); k.prism('upper', ring(rad, 16, 0, z), y + h - 0.14, y + h, 'deck', { bottom: true }); k.prism('upper', ring(rad, 16, 0, z), y + h - 0.02, y + h + 0.75, null); k.prism('upper', ring(rad - 0.08, 16, 0, z), y + h, y + h + 0.75, null, { inward: true });
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.2; k.line('upper', [Math.cos(a) * rad * 0.94, y + h - 0.1, z + Math.sin(a) * rad * 0.94], [Math.cos(a) * rad * 0.94, y - 0.4, z + Math.sin(a) * rad * 0.94], 0.08); } P.companion(0, y, z - rad - 1.4, y + h, z - rad + 0.1);
  c.guns.push({ at: [0, y + h, z], dir: PI, arc: [PI - 2.2, PI + 2.2], scale, shield: c.r() < 0.6 });
};
// two derricks to each side of a mast; heads given for kingposts
const gear = (c, { z, y, h, fwd = 12, aft = 12, heads = null, low = 0.14 }) => {
  const { P, k, r } = c; for (const [dir, len] of [[0, fwd], [PI, aft]]) { if (!len) continue; const up = r() < 0.45, e = up ? 0.55 + r() * 0.45 : low + r() * 0.08; for (const s of [-1, 1]) { const x = heads ? Math.abs(heads[0][0]) : 1.15, at = [s * x, y + 2.6, z + (dir ? 0.55 : -0.55)]; P.derrick({ from: at, len, az: dir + (dir ? -s : s) * (heads ? -0.12 : 0.1), elev: e, topping: heads ? heads[s < 0 ? 0 : 1] : [s * 0.35, y + h - 0.8, z], crutchY: up ? null : y }); if (!heads) k.box('metal', s * 0.7, y + 2.3, at[2], 1.3, 0.25, 0.3); } }
  for (const s of [-1, 1]) { if (fwd) P.winch(s * 2.7, y, z - 1.4, 0); if (aft) P.winch(s * 2.7, y, z + 1.4, PI); }
};
const wires = (c, a, b, stem, stern) => { const { k } = c; if (a && b) { k.rope('metal', a, b, 0.03, 0.8, 8); for (const s of [-0.5, 0.5]) k.rope('metal', [s, a[1] - 0.9, a[2]], [s, b[1] - 0.9, b[2]], 0.018, 1.0, 8); } if (a && stem) k.line('metal', a, stem, 0.04); if (b && stern) k.line('metal', b, stern, 0.04); };
const HATCH_CARGO = ['crates', 'trucks', 'tanks', 'planes', 'timber', null, 'crates', 'drums'];

// ---------------------------------------------------------------- three-island tramp
function tramp(o) {
  const c = start(o, 1, FREIGHTER_PAINT, { L: 125, B: 16.6, T: 7.3, D: 9.5, sheerF: 2.1, sheerA: 1.2, rake: 0.05, forefoot: 2.2, stern: 'counter', overhang: 6.5, R: 1.5, full: 1.15, top: 2.3 });
  const { k, H, P, r, variant: v } = c, h = 2.3, t = H.t, I = z => H.y(z) + h;
  H.deckSurf(0.08, 0.9); H.island(0, t(-47.5), h); H.island(t(-14.5), t(18), h, 'hull'); H.island(t(46), 1, h);
  H.bulwark(t(-47.5), t(-14.5), 0, 1.15); H.bulwark(t(18), t(46), 0, 1.15); for (const [a, b] of [[0, t(-47.5)], [t(-14.5), t(18)], [t(46), 1]]) { H.rail(a, b, h); H.strake(a, b, h, 0.09); }
  for (const s of [-1, 1]) for (const z of [-42, -34, -26, -19, 23, 30, 37, 42]) { const n = H.normal(z, H.y(z) + 0.5), y = H.y(z) + 0.45; k.pane('dark', [s * (H.hb(z, y) + 0.05), y, z], [n[0] * s, n[1], n[2]], 1.5, 0.42); }
  const y1 = H.y(-40), y2 = H.y(-24), y4 = H.y(25), y5 = H.y(40);
  P.hatch(-44.5, -36.5, 3, y1); P.hatch(-29, -18.5, 3.1, y2); P.hatch(21, 30, 3.1, y4); P.hatch(36.2, 43.8, 3, y5);
  // masts and gear
  const layout = (v + (o.seed || 1)) % 3, mh = 17 + r() * 3; let a, b;
  if (layout === 1) { const g1 = P.goalpost({ z: -33, y: H.y(-33), h: 13.5, gap: 3.4 }), g2 = P.goalpost({ z: 33, y: H.y(33), h: 13.5, gap: 3.4 }); gear(c, { z: -33, y: H.y(-33), h: 13.5, fwd: 10.5, aft: 12, heads: g1 }); gear(c, { z: 33, y: H.y(33), h: 13.5, fwd: 11, aft: 10, heads: g2 }); a = P.mast({ z: -33, y: H.y(-33) + 12.8, h: 8, rad: 0.2, lights: true }); b = P.mast({ z: 33, y: H.y(33) + 12.8, h: 8, rad: 0.2 }); }
  else { const top = layout ? 9 : 5; a = P.mast({ z: -33, y: H.y(-33), h: mh, rad: 0.42, top, nest: 12.5, table: 2.2, shroud: 6.6, lights: true, rake: layout ? 0.04 : 0 }); b = P.mast({ z: 33, y: H.y(33), h: mh, rad: 0.4, top, table: 2.2, shroud: 6.6, rake: layout ? 0.04 : 0 }); gear(c, { z: -33, y: H.y(-33), h: mh, fwd: 11, aft: 13 }); gear(c, { z: 33, y: H.y(33), h: mh, fwd: 12, aft: 10.5 }); }
  if (layout === 2) { const y = I(-15), g = [-1, 1].map(s => { k.cyl('mast', [s * 5, y - 0.4, -13.7], [s * 5, y + 8.5, -13.7], 0.26, 0.2, 9, 1); P.derrick({ from: [s * 5, y + 1.6, -14.1], len: 10, az: -s * 0.25, elev: 0.5, topping: [s * 5, y + 8.3, -13.7], rad: 0.14 }); return 0; }); }
  // bridge house
  const yb = I(-9); let y = P.tier({ z0: -12, z1: -4.5, w: 5.4, y: yb, h: 2.5, fb: 0.9, over: 0.9, win: { type: 'port', pitch: 1.8 } }); P.companion(4.2, yb, -2.2, y, -4.2); const yn = y;
  y = P.tier({ z0: -11.2, z1: -5.2, w: 3.7, y, h: 2.35, fb: 0.7, over: 0.5, win: { type: 'window', pitch: 1.5 } }); const yt = P.wheelhouse({ z0: -10.8, z1: -7, w: 2.7, y, wing: 7.4, mat: r() < 0.5 ? 'wood' : 'upper' }); k.wall('canvas', [[-2.6, -10.3], [2.6, -10.3]], yt + 0.1, 0.9, 0.05);
  // machinery house, funnel, boats
  P.hatch(-2, 1.2, 2.2, yb, 0.9); const ye = I(9), yd = P.tier({ z0: 3, z1: 16.5, w: 4.2, y: ye, h: 2.45, over: 2.9, overF: 0.4, win: { type: 'port', pitch: 1.9 } });
  c.funnels.push(P.funnel({ z: 6.2, y: yd, h: 11 + (v % 3) * 1.1, rx: 1.05, rz: 1.25, rake: 0.25, bands: c.bands })); for (const [x, z, q] of [[-2.7, 3.7, 3.2], [2.7, 3.7, 3.2], [-2.5, 9.2, 2.3], [2.5, 9.2, 2.3]]) P.cowl(x, yd, z, q, 0.42, r() * 0.6 - 0.3);
  k.box('upper', 0, yd, 12.2, 2.6, 1.0, 4, 0.5, 1); for (const z of [10.9, 12.2, 13.5]) for (const s of [-1, 1]) k.pane(c.lit ? 'light' : 'glass', [s * 1.03, yd + 0.55, z], [1 * s, 0.65, 0], 0.7, 0.55);
  for (const s of [-1, 1]) { P.boat(5.75 * s, yd, 6.6, s, { L: 7.8 }); P.boat(5.75 * s, yd, 14, s, { L: 5.6, B: 1.9, D: 0.85, cover: r() < 0.6 }); P.raft(s * 6.6, H.y(-22) + 2.4, -22, s); P.raft(s * 6.6, H.y(27) + 2.4, 27, s); for (const z of [-22, 27]) for (const d of [-1, 1]) k.line('metal', [s * 6.6, H.y(z) - 0.1, z + d], [s * 6.6, H.y(z) + 2.5, z + d], 0.09); P.bitts(s * 6.6, H.y(-45), -45.4); }
  // forecastle, poop, stern gun
  bowGear(c, -54.5, I(-54.5), -61.8); const yp = I(52); P.tier({ z0: 47.2, z1: 52.5, w: 3.6, y: yp, h: 2.3, over: 0.4, win: { type: 'port', pitch: 1.6 } }); sternGun(c, 56, I(56), 1.7); P.cowl(-4.6, I(49), 48.5, 1.6, 0.32); P.cowl(4.6, I(49), 48.5, 1.6, 0.32); for (const s of [-1, 1]) { P.companion(s * 4.6, H.y(-46), -45.2, I(-47), -47.4); P.companion(s * 5, H.y(-16), -16.6, I(-15), -14.6); P.companion(s * 5, H.y(20), 20.2, I(18), 18); }
  P.anchor(H, -56.5, I(-56) - 2.6); P.hullPorts(H, -13, 16.5, z => H.y(z) + 1.4, 2.3); P.hullPorts(H, 48, 56, z => H.y(z) + 1.3, 2); P.hullPorts(H, -55, -49, z => H.y(z) + 1.3, 2); P.discharge(H, 7, 1.2); P.discharge(H, 9.5, 0.9); P.rudderProp(H, { propR: 2.4 });
  // deck cargo
  const n = v + (o.seed || 1) * 3, k1 = HATCH_CARGO[n % 8], k2 = HATCH_CARGO[(n * 3 + 2) % 8]; if (k1) { P.cargo(k1, -28.5, -19, 3, y2 + 1.2); if (k1 === 'timber') P.timber(0, y1 + 1.2, -40.5, 6, 2, 7.6); } if (k2) P.cargo(k2, 21.4, 29.6, 3, y4 + 1.2); if (r() < 0.5) for (const s of [-1, 1]) P.drums(s * 5.6, H.y(-39), -39, 2, 6);
  wires(c, a, b, [0, I(-61) + 0.8, -61.5], [0, I(60), 60]); c.fires.push([0, y2 + 1, -24], [0, yb + 3, -8], [0, y4 + 1, 26], [0, y1 + 1, -40]); return finish(c);
}

// ---------------------------------------------------------------- Liberty-like / Japanese maru
function large(o) {
  const maru = o.style === 'maru';
  const c = start(o, maru ? 3 : 2, maru ? MARU_PAINT : FREIGHTER_PAINT, maru ? { L: 135, B: 18, T: 8, D: 10.4, sheerF: 2.3, sheerA: 1.4, rake: 0.16, forefoot: 3.5, stern: 'cruiser', overhang: 6, top: 2.4 } : { L: 135, B: 17.6, T: 8, D: 11.4, sheerF: 2.6, sheerA: 1.3, rake: 0.2, forefoot: 5, stern: 'cruiser', overhang: 6, R: 1.4, full: 1.15, top: 1.1 });
  const { k, H, P, r, variant: v } = c, t = H.t, h = maru ? 2.4 : 0, I = z => H.y(z) + h, M = z => H.y(z);
  H.deckSurf(0, 1); let zf = -48, zp = 47;
  if (maru) { H.island(0, t(zf), h); H.island(t(zp), 1, h); H.island(t(-9), t(17), h); for (const [a, b] of [[0, t(zf)], [t(-9), t(17)], [t(zp), 1]]) H.rail(a, b, h); H.bulwark(t(zf), t(-9), 0, 1.1); H.bulwark(t(17), t(zp), 0, 1.1); H.strake(0, t(zf), h); } else { H.bulwark(0, t(-9), 0, 1.1); H.bulwark(t(15), 1, 0, 1.1); H.rail(t(-9), t(15), 0); }
  const hz = maru ? [[-45.5, -37.5], [-31, -22], [-19, -11], [20, 28.5], [34, 44]] : [[-54, -45], [-39, -27], [-21, -11.5], [18, 26.5], [32, 43]], mz = maru ? [-34, 31] : [-42, -24, 29.3];
  for (const [a, b] of hz) P.hatch(a, b, 3.2, M((a + b) / 2)); let mastA, mastB;
  if (maru) { const G = [-34, 31]; G.forEach((z, i) => { const g = P.goalpost({ z, y: M(z), h: 15, gap: 3.8, rad: 0.38 }); gear(c, { z, y: M(z), h: 15, fwd: 11, aft: 11, heads: g }); const m = P.mast({ z, y: M(z) + 14.3, h: 7 + r() * 3, rad: 0.2, yard: i ? 0 : 1.8, lights: !i }); i ? (mastB = m) : (mastA = m); }); if (v % 2) for (const s of [-1, 1]) { k.cyl('mast', [s * 5, I(-9) - 2, -9.6], [s * 5, I(-9) + 9, -9.6], 0.3, 0.22, 9, 1); P.derrick({ from: [s * 5, I(-9) + 1, -10], len: 9, az: -s * 0.25, elev: 0.45, topping: [s * 5, I(-9) + 8.8, -9.6], rad: 0.14 }); } }
  else { const kp = (v + (o.seed || 1)) % 3; mz.forEach((z, i) => { const post = kp === i; if (post) { const g = P.goalpost({ z, y: M(z), h: 12.5, gap: 3.6, beam: r() < 0.6 }); gear(c, { z, y: M(z), h: 12.5, fwd: 11, aft: 11, heads: g }); } else { const m = P.mast({ z, y: M(z), h: 15.5, rad: 0.42, top: i === 1 ? 9 : 5, table: 2.2, shroud: 6.8, nest: i === 1 ? 12 : 0, lights: i === 0, yard: i === 1 ? 2.4 : 0 }); gear(c, { z, y: M(z), h: 15.5, fwd: 11.5, aft: 11.5 }); if (z < 0) mastA = m; else mastB = m; } }); mastB ||= P.mast({ z: 29.3, y: M(29) + 11.6, h: 9, rad: 0.2 }); if (kp === 2) k.box('mast', 0, M(29) + 11, 29.3, 7.2, 0.5, 0.45); }
  // superstructure
  const y0 = I(3); let y = P.tier({ z0: -7.5, z1: 14, w: maru ? 6.2 : 7.7, y: y0, h: 2.5, over: maru ? 1.9 : 0.5, win: { type: 'port', pitch: 2.1 } }); const bd = P.tier({ z0: -7, z1: maru ? 6 : 12.5, w: maru ? 5.2 : 5.3, y, h: 2.45, over: maru ? 0.6 : 2.5, overF: 0.5, fb: maru ? 0.8 : 0, win: { type: maru ? 'window' : 'port', pitch: 1.9 } });
  const fz = maru ? 7.6 : 6.5, boatY = maru ? y : bd; let yb = P.tier({ z0: -6.8, z1: 0.5, w: 4.2, y: bd, h: 2.35, over: 0.6, fb: maru ? 0.6 : 0, win: { type: 'port', pitch: 1.6 } }); const yt = P.wheelhouse({ z0: -6.5, z1: -2.4, w: maru ? 3.1 : 3.4, y: yb, wing: 8.3, fb: maru ? 0.9 : 0.01 });
  if (!maru) { k.wall('upper', [[-3.4, -2.5], [-3.4, -6.3], [3.4, -6.3], [3.4, -2.5]], yt, 1.1); for (const s of [-1, 1]) { P.tub(s * 6.9, yb, -1.6, 1.3, true, -s); k.line('upper', [s * 6.9, yb, -1.6], [s * 6.9, bd - 0.2, -1.6], 0.22); k.box('upper', s * 5.3, yb - 0.16, -1.6, 2.6, 0.16, 1.6); } }
  c.funnels.push(P.funnel({ z: fz + (maru ? 1.6 : 0), y: maru ? y : bd, h: maru ? 11 + v % 3 : 7.2, rx: maru ? 1.5 : 1.75, rz: maru ? 1.8 : 2.15, rake: maru ? 0.5 : 0, bands: c.bands })); for (const s of [-1, 1]) { P.cowl(s * 2.9, maru ? y : bd, fz + 4.5, 2.4, 0.45); P.cowl(s * 3.2, maru ? y : bd, maru ? 7 : 2.4, 2.6, 0.45); }
  k.box('upper', 0, boatY, fz + 6, 2.4, 0.9, 2.8, 0.5, 1);
  for (const s of [-1, 1]) { const bx = s * (maru ? 7 : 6.6); P.boat(bx, boatY, maru ? 4.8 : 2.8, s, { L: 7.4, cover: r() < 0.7 }); P.boat(bx, boatY, maru ? 12.2 : 10, s, { L: 6.4, B: 2.1 }); for (const z of maru ? [-26] : [-20, 22, 38]) { P.raft(s * (H.w(z) - 1.1), M(z) + 2.6, z, s); for (const d of [-1, 1]) k.line('metal', [s * (H.w(z) - 1.1), M(z) - 0.1, z + d], [s * (H.w(z) - 1.1), M(z) + 2.7, z + d], 0.09); } P.bitts(s * 6.4, M(16.6), 16.6); P.bitts(s * 5.4, M(46), 45.6); P.companion(s * 6.6, M(maru ? -11 : 15), maru ? -11 : 16.4, I(maru ? -9 : 15) + (maru ? 0 : 2.5), maru ? -9.1 : 14.6); }
  bowGear(c, -59.5, I(-59.5), -66.4); if (maru) for (const s of [-1, 1]) { P.companion(s * 4.6, M(-46.5), -45.8, I(-48), -47.9); P.companion(s * 4.6, M(46), 45, I(47), 47); }
  else { k.at(0, 0, 0, 0, () => P.tub(0, I(-55.6) + 1.6, -55.9, 1.4)); k.cyl('upper', [0, I(-55.6) - 0.2, -55.9], [0, I(-55.6) + 1.6, -55.9], 0.7, 0.7, 10, 0); }
  const yp = I(52), ya = P.tier({ z0: 48.5, z1: 57, w: 4.6, y: yp, h: 2.4, over: 0.7, ab: 0.8, win: { type: 'port', pitch: 1.8 } }); if (!maru) for (const s of [-1, 1]) P.tub(s * 3.6, ya + 0.15, 50.2, 1.3, true, PI - s * 0.7); sternGun(c, 60.3, I(60.3), 1.6, 2.6);
  P.anchor(H, -60.5, I(-60) - 2.8); if (maru) P.hullPorts(H, -8, 16, z => M(z) + 1.4, 2.2); P.hullPorts(H, 48, 58, z => I(z) - 1.2, 2.2); P.discharge(H, 5, 1.4); P.discharge(H, 8, 1); P.rudderProp(H, { propR: 2.7 });
  const n = v * 3 + (o.seed || 1), kinds = maru ? ['crates', 'barge', 'drums', 'timber', 'trucks', null, 'crates'] : ['tanks', 'planes', 'trucks', 'crates', 'timber', null, 'tanks'], h2 = hz[1], h4 = hz[3], a = kinds[n % 7], b = kinds[(n + 2 + v) % 7]; if (a) P.cargo(a, h2[0] + 0.3, h2[1] - 0.3, 3.2, M(h2[0] + 5) + 1.25); if (b && b !== 'barge') P.cargo(b, h4[0] + 0.2, h4[1] - 0.2, 3.2, M(h4[0] + 4) + 1.25); if (r() < 0.6) for (const s of [-1, 1]) P.crate(s * 6, M(-33), -33, 2.2, 1.7, 4); if (r() < 0.5) for (const s of [-1, 1]) P.drums(s * 6.1, M(38), 37, 3, 7);
  wires(c, mastA, mastB, [0, I(-66) + 0.8, -66.2], [0, I(64), 64]); c.fires.push([0, M(h2[0]) + 1, h2[0] + 5], [0, y, 2], [0, M(h4[0]) + 1, h4[0] + 4], [0, M(hz[0][0]) + 1, hz[0][0] + 4]); return finish(c);
}

// ---------------------------------------------------------------- T2-like tanker
function tanker(o) {
  const c = start(o, 4, TANKER_PAINT, { L: 150, B: 20.6, T: 8.9, D: 11.6, sheerF: 2.5, sheerA: 1.3, rake: 0.17, forefoot: 4.5, stern: 'cruiser', overhang: 6, R: 1.7, full: 1.2, top: 2.4 });
  const { k, H, P, r, variant: v } = c, h = 2.4, t = H.t, I = z => H.y(z) + h, M = z => H.y(z), zf = -61, zp = 36;
  H.deckSurf(0.02, 0.98); H.island(0, t(zf), h); H.island(t(zp), 1, h); H.rail(0, t(zf), h); H.rail(t(zp), 1, h); H.rail(t(zf), t(zp), 0, { step: 2.4 }); H.strake(0, t(zf), h); H.strake(t(zp), 1, h);
  // midship house on its own raised trunk
  const y0 = M(-14); let y = P.tier({ z0: -21, z1: -8, w: 8.6, y: y0, h: 2.6, over: 0.5, win: { type: 'port', pitch: 2 } }); y = P.tier({ z0: -20.5, z1: -9, w: 6.4, y, h: 2.45, over: 2.2, overF: 0.4, fb: 0.7, win: { type: 'port', pitch: 1.9 } }); const yb = y; y = P.tier({ z0: -20, z1: -12, w: 5, y, h: 2.4, over: 0.5, fb: 0.6, win: { type: 'window', pitch: 1.7 } });
  const yt = P.wheelhouse({ z0: -19.6, z1: -14.6, w: 3.8, y, wing: 9.9, fb: 0.8 }); for (const s of [-1, 1]) { P.boat(7.3 * s, yb, -12.8, s, { L: 6.8, B: 2.1 }); if (v % 2) { P.tub(s * 5.9, y + 0.05, -12.9, 1.25, true, s * -1.2); k.line('upper', [s * 5.9, y, -12.9], [s * 5.9, yb, -12.9], 0.2); } }
  const mA = P.mast({ z: -13.2, y, h: 11, rad: 0.28, top: 5, yard: 2.6, lights: true, shroud: 3.4 });
  // catwalk
  const cw = (a, b) => { const n = Math.round((b - a) / 4), Y = z => M(z) + 2.4; k.grid('wood', Array.from({ length: n + 1 }, (_, i) => { const z = lerp(a, b, i / n); return [[-0.75, Y(z), z], [0.75, Y(z), z]]; }), { flip: true }); for (const s of [-0.75, 0.75]) { const p = Array.from({ length: n + 1 }, (_, i) => { const z = lerp(a, b, i / n); return [s, Y(z), z]; }); k.rail(p, { step: 2 }); k.path('metal', p.map(q => [q[0], q[1] - 0.12, q[2]]), 0.1, 4); for (const q of p) { k.line('metal', [q[0], q[1], q[2]], [q[0] * 1.5, q[1] - 2.4, q[2]], 0.08); } } for (const x of [-0.45, -0.15, 0.2, 0.5]) k.path('metal', Array.from({ length: n + 1 }, (_, i) => { const z = lerp(a, b, i / n); return [x, Y(z) - 0.42, z]; }), 0.1, 5); };
  cw(zf, -21); cw(-8, zp);
  // cargo pipes, valves, tank hatches, manifold
  for (const x of [-3.1, -2.6, 2.6, 3.1, 4.4]) for (const [a, b] of [[-54, -21.5], [-7.5, 34]]) k.path('metal', Array.from({ length: 9 }, (_, i) => { const z = lerp(a, b, i / 8); return [x, M(z) + 0.62, z]; }), 0.17, 6);
  for (let z = -52; z < 34; z += 6.4) { if (z > -24 && z < -6) continue; for (const s of [-1, 1]) { const x = s * 6.4, Y = M(z); k.cyl('metal', [x, Y - 0.1, z], [x, Y + 0.75, z], 0.75, 0.75, 12, 0); k.cyl('metal', [x, Y + 0.75, z], [x, Y + 0.92, z], 0.85, 0.8, 12, 2); k.cyl('metal', [s * 1.9, Y - 0.1, z + 2], [s * 1.9, Y + 1.0, z + 2], 0.09, 0.09, 6); k.cyl('metal', [s * 1.9, Y + 1.0, z + 2], [s * 1.9, Y + 1.07, z + 2], 0.32, 0.32, 10, 2); k.cyl('metal', [s * 4.9, Y - 0.1, z + 1], [s * 4.9, Y + 0.95, z + 1], 0.08, 0.08, 6); k.cyl('metal', [s * 4.9, Y + 0.95, z + 1], [s * 4.9, Y + 1.0, z + 1], 0.28, 0.28, 10, 2); k.box('metal', x * 0.65, Y - 0.05, z + 3.1, 8.6, 0.24, 0.24); for (const p of [2.8, 4.4]) k.box('dark', s * p, Y - 0.1, z + 3.1, 0.7, 0.55, 0.2); P.mushroom(s * 8.4, Y, z + 1.5, 0.8, 0.22); } }
  for (const z of [0.5, 1.7, 2.9]) { const Y = M(z) + 1.0; k.cyl('metal', [-8.4, Y, z], [8.4, Y, z], 0.2, 0.2, 8, 2); for (const s of [-1, 1]) { k.cyl('metal', [s * 8.4, Y, z], [s * 8.7, Y, z], 0.34, 0.34, 10, 2); k.line('metal', [s * 7.4, Y, z], [s * 7.4, Y - 1.1, z], 0.1); k.cyl('dark', [s * 7, Y + 0.1, z], [s * 7, Y + 0.7, z], 0.08, 0.08, 6); k.cyl('metal', [s * 7, Y + 0.7, z], [s * 7, Y + 0.76, z], 0.28, 0.28, 10, 2); } }
  const posts = v % 3; if (posts !== 2) for (const z of posts ? [-38, 5] : [5]) { const g = P.goalpost({ z, y: M(z), h: 10.5, gap: 5.2, rad: 0.28, beam: posts === 1 }); for (const [i, s] of [[0, -1], [1, 1]]) P.derrick({ from: [s * 5.2, M(z) + 2, z + 0.4], len: 9, az: PI + s * 0.05, elev: r() < 0.5 ? 0.7 : 0.16, topping: g[i], rad: 0.13, crutchY: M(z) }); } else P.mast({ z: -38, y: M(-38), h: 15, rad: 0.34, shroud: 7, top: 4 });
  if (posts === 0) P.mast({ z: -40, y: M(-40), h: 13, rad: 0.3, shroud: 6, nest: 9 });
  // after house
  const ya = I(50); let e = P.tier({ z0: 39.5, z1: 66, w: 7.4, y: ya, h: 2.5, over: 1.7, overF: 0.4, ab: 2, win: { type: 'port', pitch: 2 } }), e1 = e; e = P.tier({ z0: 42, z1: 62, w: 4.6, y: e, h: 2.4, over: 0.8, ab: 1, win: { type: 'port', pitch: 2 } }); c.funnels.push(P.funnel({ z: 53, y: e, h: 7.6 + (v % 2), rx: 1.9, rz: 2.5, rake: 0.5, bands: c.bands }));
  for (const s of [-1, 1]) { P.boat(7.5 * s, e1, 47, s, { L: 7.4 }); P.boat(7.5 * s, e1, 56, s, { L: 7.4, cover: r() < 0.6 }); P.cowl(s * 3.2, e, 47.5, 2.4, 0.5); P.cowl(s * 3.4, e, 58.5, 2.2, 0.45); P.companion(s * 2, M(35) + 0, 33.8, I(36), 36.2); P.companion(s * 3, M(-60), -58.8, I(-61), -61); P.bitts(s * 8, M(-30), -30); P.bitts(s * 8.4, M(20), 20); P.raft(s * 8.7, M(-34) + 2.2, -34, s); P.raft(s * 8.7, M(28) + 2.2, 28, s); for (const z of [-34, 28]) for (const d of [-1, 1]) k.line('metal', [s * 8.7, M(z) - 0.1, z + d], [s * 8.7, M(z) + 2.3, z + d], 0.09); }
  k.box('upper', 0, e, 58.5, 2.6, 1, 4, 0.5, 1); const mB = P.mast({ z: 45, y: e, h: 10, rad: 0.24, top: 3, shroud: 3 });
  bowGear(c, -67, I(-67), -74); P.tub(0, I(-62.5) + 1.3, -62.8, 1.4); k.cyl('upper', [0, I(-62.5) - 0.2, -62.8], [0, I(-62.5) + 1.3, -62.8], 0.7, 0.7, 10, 0); sternGun(c, 69.3, I(69.3), 1.8, 2.5); P.anchor(H, -67.5, I(-67) - 2.8); P.hullPorts(H, 38, 65, z => M(z) + 1.2, 2.1); P.hullPorts(H, 40, 60, z => M(z) - 1.3, 2.6); P.discharge(H, 50, 1.2); P.rudderProp(H, { propR: 2.9 });
  wires(c, mA, mB, [0, I(-74) + 0.8, -73.6], null); c.fires.push([0, M(-38) + 0.5, -38], [0, M(12) + 0.5, 12], [0, ya + 3, 46], [0, y0 + 4, -14]); return finish(c);
}

// ---------------------------------------------------------------- converted liner
function troopship(o) {
  const c = start(o, 5, LINER_PAINT, { L: 170, B: 21.8, T: 8.4, D: 13, sheerF: 2.6, sheerA: 1.6, rake: 0.06, forefoot: 2.5, stern: 'counter', overhang: 8, entrance: 0.3, run: 0.32, full: 0.95, R: 2, top: 2.5 });
  const { k, H, P, r, variant: v } = c, h = 2.5, t = H.t, I = z => H.y(z) + h, M = z => H.y(z);
  H.deckSurf(0, 1); H.island(0, t(-57), h); H.island(t(-43), t(50), h); H.island(t(66), 1, h); H.bulwark(t(-57), t(-43), 0, 1.15); H.bulwark(t(50), t(66), 0, 1.15); H.rail(0, t(-57), h); H.rail(t(-43), t(50), h); H.rail(t(66), 1, h); for (const [a, b] of [[0, t(-57)], [t(-43), t(50)], [t(66), 1]]) H.strake(a, b, h);
  const y0 = I(0); // promenade deck, boat deck, bridge
  let y = P.tier({ z0: -39, z1: 47, w: 8.7, y: y0, h: 2.6, fb: 2.4, ab: 1.5, over: 1.7, overF: 0.9, dy: 0.5, win: { type: 'window', pitch: 1.7, w: 0.95, h: 1.1, skip: 0.02 } }); // promenade screen, open aft half
  for (const s of [-1, 1]) { k.wall('upper', [[s * 10.35, -36], [s * 10.35, 8]], y - 0.95, 0.85, 0.08); for (let z = -36; z <= 8; z += 1.9) k.box('upper', s * 10.35, y0 + 1.0, z, 0.1, 0.8, 0.28); for (let z = -35.05; z < 8; z += 1.9) k.pane(c.lit && r() < 0.8 ? 'light' : 'glass', [s * 10.35, y0 + 1.38, z], [s, 0, 0], 1.55, 0.78); k.wall('upper', [[s * 10.35, -36], [s * 10.35, 8]], y0, 1.0, 0.08); }
  const yp = y; y = P.tier({ z0: -36, z1: 41, w: 7.2, y, h: 2.55, fb: 1.8, ab: 1.2, over: 3.1, overF: 0.6, win: { type: 'window', pitch: 2, w: 0.8 } }); const bd = y;
  let yb = P.tier({ z0: -34, z1: -19, w: 5.6, y, h: 2.4, fb: 1.4, over: 0.6, win: { type: 'window', pitch: 1.8 } }); const yt = P.wheelhouse({ z0: -33.4, z1: -27.5, w: 4.4, y: yb, wing: 10.6, fb: 1.2 });
  const yh = P.tier({ z0: -16, z1: 34, w: 4.6, y: bd, h: 2.3, ab: 1, over: 0.4, win: { type: 'port', pitch: 2.4 } });
  const fh = 12.5 + (v % 3) * 0.8; for (const z of [-10, 16]) { c.funnels.push(P.funnel({ z, y: yh, h: fh, rx: 2.15, rz: 2.9, rake: 1.1, bands: c.bands })); for (const s of [-1, 1]) for (const d of [-4.6, 5.2]) P.cowl(s * 3.4, yh, z + d, 2.6, 0.55, r() * 0.8 - 0.4); }
  k.box('upper', 0, yh, 27, 3, 1.1, 6, 0.5, 1); for (const z of [3, 29.5]) k.box('upper', 0, yh, z, 4.4, 1.5, 2.6);
  for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) P.boat(s * 8.8, bd, -13.5 + i * 8.9, s, { L: 7.9, B: 2.5, D: 1.05, cover: i % 3 !== 1, out: v % 2 && i < 2 ? 2.6 : 0 }); for (const [z, a] of [[-20, 1.4], [37.8, 2]]) P.tub(s * 7.6, bd + 0.15, z, 1.45, true, -s * a); for (let z = -30; z < -21; z += 3) P.carley(s * 7, bd, z); for (const z of [51.5, 64.5]) P.bitts(s * 7, M(z), z); P.companion(s * 6.5, M(-45), -45.3, I(-43), -43.2); P.companion(s * 6.5, M(52), 52.2, I(50), 50.2); P.companion(s * 5, M(-55), -54.8, I(-57), -57); P.companion(s * 7.6, y0, 49, yp, 47.2); }
  P.hatch(-55, -51.5, 2.8, M(-53)); P.hatch(-68, -62, 2.6, I(-65)); P.hatch(54.5, 62, 2.9, M(58)); const mh = 21; const a = P.mast({ z: -48.5, y: M(-48.5), h: mh, rad: 0.45, top: 11, nest: 16, table: 2.2, shroud: 8.4, rake: 0.05, lights: true }), b = P.mast({ z: 52, y: M(52), h: mh, rad: 0.42, top: 9, table: 2.2, shroud: 8.4, rake: 0.05 }); gear(c, { z: -48.5, y: M(-48.5), h: mh, fwd: 12, aft: 0 }); gear(c, { z: 52, y: M(52), h: mh, fwd: 0, aft: 12 });
  bowGear(c, -74, I(-74), -84); const ys = P.tier({ z0: 67.5, z1: 73, w: 4.6, y: I(70), h: 2.4, over: 1.2, win: { type: 'port', pitch: 1.7 } }); sternGun(c, 77, I(77), 1.9, 2.8, 1.2); for (const s of [-1, 1]) P.carley(s * 3, ys, 70);
  P.anchor(H, -77, I(-77) - 3); for (const [y, a, b] of [[1.7, -56, 58], [4.0, -62, 66]]) P.hullPorts(H, a, b, z => y + (M(z) - M(0)) * 0.75, 2.15, 0.22, 0.05); P.hullPorts(H, -42, 49, z => M(z) + 1.45, 2.15, 0.24, 0.04); P.hullPorts(H, -72, -59, z => M(z) + 1.3, 2.2); P.hullPorts(H, 67, 77, z => M(z) + 1.3, 2.2); P.discharge(H, 0, 1); P.discharge(H, 12, 0.9); P.rudderProp(H, { propR: 2.6, screws: 2 });
  wires(c, a, b, [0, I(-84) + 0.8, -83.5], [0, I(80), 81]); c.fires.push([0, bd, -24], [0, bd + 1, 4], [0, bd + 1, 30], [0, M(-53) + 1, -53]); c.searchlights.push([0, yt + 1.4, -30]); return finish(c);
}

// ---------------------------------------------------------------- ore carrier, bridge forward and engines aft
function ore(o) {
  const c = start(o, 6, ORE_PAINT, { L: 120, B: 16.8, T: 7.2, D: 9.6, sheerF: 1.5, sheerA: 0.8, rake: 0.05, forefoot: 2, stern: 'counter', overhang: 6, R: 1.2, full: 1.4, entrance: 0.19, run: 0.24, top: 2.3 });
  const { k, H, P, r, variant: v } = c, h = 2.3, t = H.t, I = z => H.y(z) + h, M = z => H.y(z), zf = -34, zp = 34;
  H.deckSurf(0, 1); H.island(0, t(zf), h); H.island(t(zp), 1, h); H.rail(0, t(zf), h); H.rail(t(zp), 1, h); H.rail(t(zf), t(zp), 0, { step: 2.4 }); H.strake(0, t(zf), h); H.strake(t(zp), 1, h);
  const y0 = I(-40); let y = P.tier({ z0: -46, z1: -36, w: 6.2, y: y0, h: 2.5, fb: 1, over: 0.8, win: { type: 'port', pitch: 1.9 } }); y = P.tier({ z0: -45, z1: -38, w: 4.4, y, h: 2.4, fb: 0.8, over: 0.6, win: { type: 'window', pitch: 1.6 } }); const yt = P.wheelhouse({ z0: -44.6, z1: -40.6, w: 3, y, wing: 8.1, mat: v % 2 ? 'wood' : 'upper' });
  const a = P.mast({ z: -37.4, y, h: 11, rad: 0.28, top: 4, shroud: 2.8, lights: true, yard: 1.8 }); const N = 8, p = 66 / N; for (let i = 0; i < N; i++) { const z = -32.6 + i * p; P.hatch(z + 0.9, z + p - 2.3, 4.6, M(z + 3), 1.05); if (i) for (const s of [-1, 1]) { P.mushroom(s * 6.6, M(z), z - 0.7, 0.9, 0.3); } }
  // hatch gantry or kingposts between the holds
  if (v % 2) { const z = -32.6 + p * (2 + v % 4) - 0.7, Y = M(z); for (const s of [-1, 1]) { k.box('metal', s * 6.7, Y - 0.05, 0, 0.22, 0.25, 64); for (const d of [-1.1, 1.1]) k.box('mast', s * 6.7, Y + 0.2, z + d, 0.35, 4.6, 0.35); k.box('mast', s * 6.7, Y + 0.15, z, 0.5, 0.5, 3.2); } for (const d of [-1.1, 1.1]) k.box('mast', 0, Y + 4.6, z + d, 13.8, 0.55, 0.35); k.box('upper', 2.5, Y + 5.0, z, 2, 1.7, 2.3); }
  for (const i of v % 2 ? [4] : [2, 4, 6]) { const z = -32.6 + p * i - 0.7, g = P.goalpost({ z, y: M(z), h: 9.5, gap: 5.6, rad: 0.28, beam: v % 3 !== 1 }); for (const [j, s] of [[0, -1], [1, 1]]) { P.derrick({ from: [s * 5.6, M(z) + 2, z + 0.4], len: 8.5, az: PI + s * 0.12, elev: v % 3 === 1 ? 0.8 : 0.2, topping: g[j], rad: 0.13, crutchY: M(z) }); P.winch(s * 2, M(z), z); } }
  const ya = I(42); let e = P.tier({ z0: 36, z1: 53, w: 5.8, y: ya, h: 2.5, over: 1.7, overF: 0.4, ab: 1.4, win: { type: 'port', pitch: 1.9 } }); c.funnels.push(P.funnel({ z: 41.5, y: e, h: 9 + v % 3, rx: 1.35, rz: 1.6, rake: 0.3, bands: c.bands })); for (const s of [-1, 1]) { P.boat(6.1 * s, e, 44.8, s, { L: 7.4 }); P.cowl(s * 2.9, e, 38, 2.8, 0.45); P.cowl(s * 2.7, e, 46, 2.1, 0.4); P.companion(s * 6.6, M(33), 32, I(34), 34.1); P.companion(s * 6.6, M(-33), -32, I(-34), -34.1); P.raft(s * 5.7, y0 + 2.95, -39, s, 0.12); P.bitts(s * 6.6, M(-32), -30); }
  k.box('upper', 0, e, 49.4, 2.6, 1, 3.6, 0.5, 1); const b = P.mast({ z: 47, y: e, h: 9, rad: 0.24, top: 3, shroud: 3 }); bowGear(c, -52.5, I(-52), -59); sternGun(c, 55.4, I(55), 1.6, 2.2, 0.95); P.anchor(H, -54.5, I(-54) - 2.5); P.hullPorts(H, -46, -35, z => M(z) + 1.3, 2.1); P.hullPorts(H, 35, 52, z => M(z) + 1.3, 2.1); P.discharge(H, 42, 1); P.rudderProp(H, { propR: 2.3 });
  wires(c, a, b, [0, I(-59) + 0.8, -59], null); c.fires.push([0, M(-10) + 1, -10], [0, M(15) + 1, 15], [0, ya + 3, 40], [0, y0 + 3, -41]); return finish(c);
}

// ---------------------------------------------------------------- armed trawler
function trawler(o) {
  const c = start(o, 7, TRAWLER_PAINT, { L: 45, B: 7.9, T: 3.6, D: 4.7, sheerF: 1.9, sheerA: 0.7, rake: 0.1, forefoot: 1.2, stern: 'counter', overhang: 3.2, R: 1.6, full: 0.95, entrance: 0.34, run: 0.36, top: 1.9 });
  const { k, H, P, r, variant: v } = c, t = H.t, h = 1.9, M = z => H.y(z), I = z => M(z) + h;
  H.deckSurf(0, 1); H.island(0, t(-11.5), h); H.rail(0, t(-11.5), h, { step: 1.6 }); H.strake(0, t(-11.5), h, 0.07); H.bulwark(t(-11.5), t(20.2), 0, 1.0); H.rail(t(20.2), 1, 0, { step: 1.2 }); H.strake(0.1, 0.95, -0.75, 0.09, 'wood');
  for (const s of [-1, 1]) for (const z of [-8, -3, 3, 9, 15]) { const y = M(z) + 0.3, n = H.normal(z, y); k.pane('dark', [s * (H.hb(z, y) + 0.05), y, z], [n[0] * s, n[1], n[2]], 1, 0.28); }
  // gun platform over the forecastle
  const yg = I(-14.6) + 1.3; k.cyl('upper', [0, I(-15) - 0.3, -14.9], [0, yg, -14.9], 1.2, 1.2, 12, 0); k.prism('upper', ring(2.2, 16, 0, -14.9), yg - 0.12, yg, 'deck', { bottom: true }); k.rail(ring(2.1, 12, 0, -14.9).concat([[2.1, -14.9]]).map(([x, z]) => [x, yg, z]), { step: 3, h: 0.95 }); for (const a of [0.8, 2.3, 4, 5.4]) k.line('upper', [Math.cos(a) * 2, yg - 0.1, -14.9 + Math.sin(a) * 2], [Math.cos(a) * 1.7, I(-15) - 0.3, -14.9 + Math.sin(a) * 1.7], 0.07); P.companion(0.3, I(-12), -11.7, yg, -12.8);
  c.guns.push({ at: [0, yg, -14.9], dir: 0, arc: [-2.3, 2.3], scale: 0.9, shield: v % 3 !== 1, len: 3.6 }); const a = P.mast({ z: -9.6, y: M(-9.6), h: 11.5, rad: 0.24, top: 3.5, nest: 8, shroud: 2.7, lights: true, yard: 1.5 });
  // hatch, bridge, casing, funnel
  P.hatch(-7.8, -5.2, 1.3, M(-6), 0.6); const y0 = M(-1); let y = P.tier({ z0: -4.4, z1: 1.2, w: 2.5, y: y0, h: 2.3, fb: 0.6, over: 0.35, win: { type: 'port', pitch: 1.3 } }); const yt = P.wheelhouse({ z0: -4.1, z1: -1, w: 1.8, y, h: 2.3, fb: 0.6, wing: 3.3, mat: v % 2 ? 'wood' : 'upper' }); k.wall('canvas', [[-1.6, -3.6], [1.6, -3.6]], yt + 0.05, 0.95, 0.05);
  const yc = P.tier({ z0: 1.2, z1: 11, w: 1.9, y: y0, h: 2, over: 0.25, win: { type: 'port', pitch: 1.7 }, rail: false }); c.funnels.push(P.funnel({ z: 3, y: yc, h: 5.6, rx: 0.72, rz: 0.85, rake: 0.2, bands: c.bands })); for (const s of [-1, 1]) { P.cowl(s * 1.3, yc, 1.9, 1.7, 0.28); P.cowl(s * 1.2, yc, 5, 1.5, 0.28); } P.boat(0.1, yc, 8.4, 1, { L: 4.6, B: 1.6, D: 0.7, up: 0.2 }); P.tub(0, yc + 0.7, 12.3, 1.1, true, PI); k.cyl('upper', [0, M(12) - 0.1, 12.3], [0, yc + 0.7, 12.3], 0.5, 0.5, 10, 0); const b = P.mast({ z: 14.2, y: M(14), h: 9, rad: 0.17, shroud: 2.4 });
  for (const s of [-1, 1]) { P.carley(s * 2.6, y0 + 0.05, -6.4); P.raft(s * 2.9, yc - 0.6, 6, s, 1.1); k.line('metal', [s * 2.7, y0, 5.2], [s * 2.7, yc - 0.4, 5.2], 0.07); k.line('metal', [s * 2.7, y0, 6.8], [s * 2.7, yc - 0.4, 6.8], 0.07); }
  // trawl winch, depth charge throwers and stern racks
  P.winch(0, M(-8.6), -8.7); const dc = (x, y, z, d) => k.cyl('dark', [x - d[0] * 0.35, y - d[1] * 0.35, z], [x + d[0] * 0.35, y + d[1] * 0.35, z], 0.225, 0.225, 10, 2);
  for (const s of [-1, 1]) { const Y = M(15.6); k.cyl('metal', [s * 2.2, Y - 0.05, 15.6], [s * 2.75, Y + 0.95, 15.6], 0.16, 0.16, 8, 1); k.box('metal', s * 2.2, Y - 0.1, 15.6, 0.8, 0.25, 0.8); k.at(s * 2.95, Y + 1.25, 15.6, 0, () => dc(0, 0, 0, [0, 0])); k.cyl('dark', [s * 2.95, Y + 1.22, 15.25], [s * 2.95, Y + 1.22, 15.95], 0.225, 0.225, 10, 2);
    const x = s * 1.25, z0 = 16.6, z1 = 21.6, Yr = z => M(16.6) + 0.62 - (z - z0) * 0.02; for (const e of [-0.4, 0.4]) { k.line('metal', [x + e, Yr(z0), z0], [x + e, Yr(z1), z1], 0.05); k.line('metal', [x + e, Yr(z0) + 0.62, z0], [x + e, Yr(z1) + 0.62, z1], 0.04); for (let z = z0; z <= z1; z += 1) k.line('metal', [x + e, M(z) - 0.1, z], [x + e, Yr(z) + 0.62, z], 0.045); } for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.49) k.cyl('dark', [x - 0.35, Yr(z) + 0.26, z], [x + 0.35, Yr(z) + 0.26, z], 0.225, 0.225, 10, 2); c.racks.push([x, Yr(z1), z1 + 0.6]); }
  P.windlass(I(-18), -17.9); P.anchor(H, -19.2, I(-19) - 1.5); P.hullPorts(H, -16.5, -12.5, z => M(z) + 0.9, 1.6, 0.17); P.rudderProp(H, { propR: 1.35 }); wires(c, a, b, [0, I(-22) + 0.5, -22], [0, M(21) + 0.5, 21.5]); c.searchlights.push([1.1, yt + 1.4, -2.4]); c.fires.push([0, y0 + 2, 0], [0, M(8) + 2, 8], [0, M(-6) + 0.5, -6]); return finish(c);
}

// ---------------------------------------------------------------- Ambrose lightship
const GLYPH = { A: [[0, 0, 0, 0.6], [0, 0.6, 0.5, 1], [0.5, 1, 1, 0.6], [1, 0.6, 1, 0], [0, 0.42, 1, 0.42]], M: [[0, 0, 0, 1], [0, 1, 0.5, 0.45], [0.5, 0.45, 1, 1], [1, 1, 1, 0]], B: [[0, 0, 0, 1], [0, 1, 0.8, 1], [0.8, 1, 0.8, 0.52], [0, 0.52, 1, 0.52], [1, 0.52, 1, 0], [0, 0, 1, 0]], R: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.5], [0, 0.5, 1, 0.5], [0.45, 0.5, 1, 0]], O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [0, 0, 1, 0]], S: [[0, 0, 1, 0], [1, 0, 1, 0.5], [0, 0.5, 1, 0.5], [0, 0.5, 0, 1], [0, 1, 1, 1]], E: [[0, 0, 0, 1], [0, 0, 1, 0], [0, 0.5, 0.8, 0.5], [0, 1, 1, 1]] };
function lettering(c, text, zc, yc, size, mat) { // follows the hull surface, reads correctly from either side
  const { k, H } = c, w = size * 0.62, step = size * 0.92, th = size * 0.085;
  for (const s of [-1, 1]) [...text].forEach((ch, i) => { const o = (i - (text.length - 1) / 2) * step - w / 2; for (let [x0, y0, x1, y1] of GLYPH[ch]) { const e = Math.hypot((x1 - x0) * w, (y1 - y0) * size), dx = (x1 - x0) * w / e * th, dy = (y1 - y0) * size / e * th, n = Math.max(1, Math.ceil(e / 0.4)), at = (u, side) => { const X = o + lerp(x0 * w - dx, x1 * w + dx, u) - dy * side, y = yc + lerp(y0 * size - dy, y1 * size + dy, u) + dx * side - size / 2, z = zc - s * X; return [s * (H.hb(z, y) + 0.05), y, z]; }; k.grid(mat, [-1, 1].map(q => Array.from({ length: n + 1 }, (_, j) => at(j / n, q)))); } });
}
function lightship(o) {
  const c = start({ lit: true, ...o }, 8, [['lightship_red', {}, 0xe8e4d6]], { L: 41, B: 9.1, T: 3.6, D: 6.2, sheerF: 1.5, sheerA: 0.8, rake: 0.1, forefoot: 1.2, stern: 'counter', overhang: 3, R: 1.5, full: 1.1, entrance: 0.32, run: 0.34, top: 1 });
  const { k, H, P, r } = c, t = H.t, M = z => H.y(z), lamp = c.lit ? 'light' : 'glass'; H.deckSurf(0, 1); H.bulwark(0, 1, 0, 0.95); H.strake(0.06, 0.96, -0.9, 0.1, 'hull'); lettering(c, 'AMBROSE', 0.5, 1.75, 1.9, 'band');
  const y0 = M(0); let y = P.tier({ z0: -9, z1: -2.2, w: 2.7, y: y0, h: 2.4, fb: 0.5, over: 0.8, win: { type: 'port', pitch: 1.5, skip: 0 } }); P.wheelhouse({ z0: -8.4, z1: -5.2, w: 1.9, y, h: 2.3, fb: 0.6, wing: 3.6 }); const ya = P.tier({ z0: 1, z1: 9.5, w: 2.7, y: y0, h: 2.4, over: 0.8, win: { type: 'port', pitch: 1.5, skip: 0 } }); k.box('upper', 0, y0 + 2.26, -0.6, 2, 0.14, 3.6); k.rail([[1, y0 + 2.4, -2.2], [1, y0 + 2.4, 1]]); k.rail([[-1, y0 + 2.4, -2.2], [-1, y0 + 2.4, 1]]);
  c.funnels.push(P.funnel({ z: 3.3, y: ya, h: 5.2, rx: 0.95, rz: 1.1, rake: 0.1, bands: [[0.78, 0.95, 'dark']], cap: true })); for (const s of [-1, 1]) { P.cowl(s * 1.7, ya, 1.7, 1.5, 0.28); P.cowl(s * 1.6, ya, 5.2, 1.4, 0.28); P.boat(s * 2.9, ya - 0.1, 7.4, s, { L: 4.6, B: 1.6, D: 0.7, up: 0.3 }); P.bitts(s * 2.8, M(-14), -14); P.bitts(s * 2.4, M(15), 14.6); }
  const lantern = (z, h, base) => { const m = P.mast({ z, y: base, h, rad: 0.33, shroud: 3.4 }), Y = m[1]; k.prism('metal', ring(1.0, 12, 0, z), Y - 0.1, Y, 'metal', { bottom: true }); k.rail(ring(0.95, 8, 0, z).concat([[0.95, z]]).map(([x, q]) => [x, Y, q]), { step: 2, h: 0.8, bars: 2 }); k.cyl('metal', [0, Y, z], [0, Y + 0.45, z], 0.55, 0.55, 12, 1); k.cyl(lamp, [0, Y + 0.45, z], [0, Y + 1.5, z], 0.48, 0.48, 12, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.line('dark', [Math.cos(a) * 0.52, Y + 0.45, z + Math.sin(a) * 0.52], [Math.cos(a) * 0.52, Y + 1.5, z + Math.sin(a) * 0.52], 0.03); } k.cyl('metal', [0, Y + 1.5, z], [0, Y + 2.0, z], 0.68, 0.12, 12, 2); k.sphere('metal', 0, Y + 2.1, z, 0.16); return [0, Y + 2, z]; };
  const a = lantern(-11.2, 14.5, M(-11)), b = lantern(11.3, 14.5, M(11)); k.cyl('brass', [0, y + 0.1, -3.4], [0, y + 1.6, -3.4], 0.12, 0.12, 8); k.cyl('brass', [0, y + 1.5, -3.2], [0, y + 1.75, -4.5], 0.12, 0.42, 10, 0); P.hatch(-15.6, -13.4, 0.9, M(-14.4), 0.6); P.windlass(M(-17), -16.8); P.tier({ z0: 13, z1: 16, w: 1.5, y: M(14), h: 2.1, over: 0.2, rail: false, win: { type: 'port', pitch: 1.2 } });
  if (c.lit) for (const [x, Y, z] of [[2.9, y0 + 2.05, -1], [-2.9, y0 + 2.05, -1], [2.9, ya - 0.35, 9.9], [-2.9, ya - 0.35, 9.9], [0, y - 0.35, -9.7]]) { k.sphere('light', x, Y, z, 0.16, 6); k.line('metal', [x, Y, z], [x * 0.9, Y + 0.25, z], 0.03); }
  // riding chain through the stem hawse
  k.cyl('metal', [0, M(-19) - 0.6, H.zf(M(-19) - 0.6) + 0.5], [0, M(-19) - 0.65, H.zf(M(-19)) - 0.35], 0.42, 0.5, 10, 1); k.rope('dark', [0, M(-19) - 0.7, H.zf(M(-19)) - 0.3], [0, -7, H.zf(0) - 6], 0.09, 1, 8); P.rudderProp(H, { propR: 1.3 });
  wires(c, a, b, [0, M(-20) + 1, -20], [0, M(18) + 1, 18.6]); c.fires.push([0, y0 + 2, 0], [0, y0 + 2, 6]); c.searchlights.push(a, b); return finish(c, { mast: 'funnel' });
}

export const MERCHANTS = {
  freighter_tramp: { name: 'Tramp steamer', grt: 5000, build: tramp },
  freighter_large: { name: 'Cargo ship', grt: 7200, build: large },
  freighter_maru: { name: 'Maru', grt: 7000, build: o => large({ ...o, style: 'maru' }) },
  tanker: { name: 'Tanker', grt: 10200, build: tanker },
  troopship: { name: 'Troopship', grt: 14500, build: troopship },
  ore_carrier: { name: 'Ore carrier', grt: 5500, build: ore },
  trawler_patrol: { name: 'Armed trawler', grt: 550, build: trawler },
  lightship: { name: 'Lightship', grt: 490, build: lightship },
};
