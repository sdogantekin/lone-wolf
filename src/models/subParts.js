// Fittings shared by both boats: guns, optics, bridge instruments, railings, deck gear, propellers, ordnance.
import * as THREE from 'three';
import { Kit, box, lathe, cyl, torus, ball, plate, flat, pipe, text, lerp, TAU, X } from './subKit.js';

const H = Math.PI / 2;
export const RED = [1.5, 0.35, 0.25], PALE = [1.25, 1.25, 1.2], DIM = [0.55, 0.55, 0.55];

/* ---------- instruments ---------- */
export const flange = (k, r, n = 8, mat = 'metal', h = 0.02) => { k.put(mat, cyl(r, h, 20, 0.004)); for (let i = 0; i < n; i++) { const a = TAU * (i + 0.5) / n; k.thin(() => k.put(mat, cyl(0.011, 0.014, 6, 0.003), Math.cos(a) * r * 0.84, h, Math.sin(a) * r * 0.84)); } };
export function binoculars(k, s = 1) { // looking along -Z, origin at the hinge
  k.thin(() => { for (const x of [-0.038, 0.038]) { const c = x * s;
    k.put('dark', lathe([[0, 0], [0.02 * s, 0], [0.024 * s, 0.05 * s], [0.028 * s, 0.09 * s], [0.031 * s, 0.17 * s], [0.0335 * s, 0.175 * s], [0.0335 * s, 0.2 * s], [0.028 * s, 0.2 * s], [0.027 * s, 0.19 * s]], 14), c * 1.25, 0, -0.03 * s, -H, 0, 0);
    k.put('glass', cyl(0.028 * s, 0.003, 14, 0.001), c * 1.25, 0, -0.218 * s, -H);
    k.put('dark', box(0.05 * s, 0.056 * s, 0.075 * s, 0.012 * s), c * 1.08, 0, 0);
    k.put('metal', cyl(0.017 * s, 0.04 * s, 12, 0.003), c * 0.86, 0, 0.035 * s, H); k.put('dark', cyl(0.0215 * s, 0.022 * s, 12, 0.004), c * 0.86, 0, 0.07 * s, H); }
  k.put('metal', cyl(0.009 * s, 0.09 * s, 8, 0.002), 0, 0.02 * s, 0.04 * s, -H); k.put('metal', box(0.07 * s, 0.014 * s, 0.03 * s, 0.003), 0, 0.022 * s, -0.02 * s); });
}
// graduated bearing ring, face up, 0 at the bow
function bearingRing(k, r, y, step = 10, num = 0.02) {
  k.thin(() => { k.put('dark', lathe([[r - 0.045, y], [r - 0.045, y + 0.006], [r, y + 0.006], [r, y]], 36));
    for (let a = 0; a < 360; a += step) { const t = a * Math.PI / 180, big = a % 30 === 0; k.at(0, y + 0.0075, 0, q => { q.put('light', box(0.0022, 0.001, big ? 0.014 : 0.008, 0.0003), 0, 0, -r + 0.009, 0, 0, 0, PALE); if (big) q.put('light', text(a / 10, num, 0.13), 0, 0.0006, -r + 0.03, -H, 0, 0, PALE); }, 0, -t); } });
}
// UZO: pedestal column with bearing ring and clamped 7x50s; h = column height
export function uzo(k, h) {
  flange(k, 0.16, 10); k.put('upper', lathe([[0.115, 0.02], [0.085, 0.1], [0.07, 0.24], [0.062, h - 0.32], [0.075, h - 0.28], [0.075, h - 0.22], [0.062, h - 0.2], [0.066, h - 0.1], [0.12, h - 0.045], [0.125, h - 0.02], [0.125, h]], 20));
  for (let i = 0; i < 4; i++) k.at(0, 0.02, 0, q => q.put('upper', plate([[0.07, 0], [0.145, 0], [0.075, 0.2], [0.06, 0.2]], 0.012, 0.002)), 0, i * H + 0.78);
  k.put('metal', cyl(0.128, 0.012, 28, 0.003), 0, h, 0); bearingRing(k, 0.122, h + 0.011);
  k.put('metal', cyl(0.05, 0.045, 18, 0.006), 0, h + 0.012, 0);
  k.at(0, h + 0.056, 0, q => { q.put('metal', box(0.17, 0.022, 0.07, 0.006), 0, 0.01, 0); for (const s of [1, -1]) { q.put('metal', plate([[-0.03, 0], [0.03, 0], [0.018, 0.075], [-0.018, 0.075]], 0.01, 0.002), s * 0.084, 0.012, 0, 0, H, 0); q.put('brass', cyl(0.013, 0.022, 10, 0.003), s * 0.086, 0.07, 0, 0, 0, -s * H); } q.at(0, 0.07, 0, w => binoculars(w, 1.15)); });
  // training handle, bearing-transmitter box with conduit and rubber lamp hood
  k.pipe('metal', [[-0.12, h - 0.03, 0.03], [-0.2, h - 0.06, 0.1], [-0.2, h - 0.12, 0.12]], 0.011, 8, 10); k.put('dark', cyl(0.018, 0.09, 10, 0.005), -0.2, h - 0.21, 0.12);
  k.put('upper', box(0.12, 0.17, 0.09, 0.014), 0, h - 0.5, 0.1); k.put('brass', box(0.075, 0.03, 0.004, 0.001), 0, h - 0.46, 0.146); k.rivets('metal', [-1, 1].flatMap(a => [-1, 1].map(b => [a * 0.048, h - 0.5 + b * 0.072, 0.145, 0, 0, 1])), 0.007);
  k.pipe('dark', [[0, h - 0.58, 0.1], [0.01, h - 0.75, 0.1], [0.06, 0.35, 0.09], [0.1, 0.03, 0.1]], 0.012, 7, 14);
}
// gyro repeater compass; returns nothing, the moving card is added to cardKit at the same frame
export function compass(k, h, cardKit, tilt = 0) {
  flange(k, 0.13, 8); k.put('upper', lathe([[0.095, 0.02], [0.06, 0.07], [0.05, 0.16], [0.047, h - 0.2], [0.09, h - 0.13], [0.09, h - 0.1]], 18));
  for (const s of [1, -1]) k.put('metal', plate([[-0.02, 0], [0.02, 0], [0.016, 0.13], [-0.016, 0.13]], 0.012, 0.002), s * 0.137, h - 0.13, 0, 0, H); k.put('metal', box(0.29, 0.016, 0.045, 0.004), 0, h - 0.13, 0);
  k.at(0, h - 0.13, 0, t => t.at(0, 0.13 - h, 0, () => {
  k.put('upper', lathe([[0, h - 0.12], [0.07, h - 0.11], [0.112, h - 0.06], [0.12, h - 0.01], [0.12, h + 0.012], [0.106, h + 0.016], [0.104, h - 0.004], [0, h - 0.006]], 28)); k.put('brass', torus(0.112, 0.0055, 32, 6), 0, h + 0.016, 0, H);
  k.put('dark', cyl(0.104, 0.002, 28, 0.0005), 0, h - 0.004, 0); k.thin(() => k.put('light', box(0.004, 0.002, 0.022, 0.0005), 0, h + 0.015, -0.096)); // lubber line
  for (const s of [1, -1]) k.put('brass', cyl(0.012, 0.02, 10, 0.003), s * 0.118, h - 0.02, 0, 0, 0, -s * H);
  }), tilt);
  if (cardKit) { cardKit.put('dark', cyl(0.09, 0.002, 32, 0.0005), 0, 0, 0); for (let a = 0; a < 360; a += 10) cardKit.at(0, 0.0028, 0, q => { const b = a % 90 === 0, m = a % 30 === 0; q.put('light', box(b ? 0.004 : 0.002, 0.0008, m ? 0.016 : 0.009, 0.0002), 0, 0, -0.083); if (m) q.put('light', b ? text('NESW'[a / 90], 0.026, 0.17) : text(a / 10, 0.016, 0.13), 0, 0.0004, -0.058, -H); }, 0, -a * Math.PI / 180); cardKit.put('brass', cyl(0.006, 0.006, 8, 0.001), 0, 0.002, 0); }
}
// voice pipe standing against a wall: local +Z points into the bridge
export function voicePipe(k, y0, y1, tag) {
  k.pipe('metal', [[0, y0, 0.05], [0, y1 - 0.2, 0.05], [0, y1 - 0.07, 0.06], [0, y1, 0.12]], 0.024, 10, 16);
  k.at(0, y1, 0.12, q => { q.put('brass', lathe([[0.024, -0.03], [0.026, 0], [0.036, 0.035], [0.056, 0.06], [0.059, 0.064], [0.054, 0.066], [0.03, 0.034], [0.02, 0]], 20)); q.put('dark', cyl(0.03, 0.002, 14, 0.0005), 0, 0.03, 0); q.at(0, 0.066, -0.055, l => { l.put('brass', cyl(0.06, 0.009, 20, 0.003), 0, 0.012, 0.05); l.put('brass', cyl(0.009, 0.05, 8, 0.002), -0.025, 0, 0, 0, 0, -H); l.put('metal', cyl(0.006, 0.03, 8, 0.002), 0, 0.02, 0.05); }, -1.9); }, 0.7);
  for (const y of [lerp(y0, y1, 0.25), lerp(y0, y1, 0.7)]) { k.put('metal', box(0.09, 0.028, 0.012, 0.003), 0, y, 0.02); k.put('metal', torus(0.027, 0.006, 14, 6), 0, y, 0.05, H); }
  if (tag) k.put('brass', box(0.07, 0.03, 0.003, 0.001), 0.075, y1 - 0.2, 0.01);
}
export function junctionBox(k, w, h, d, { lamp, sw } = {}) { // on a wall, +Z out
  k.put('upper', box(w, h, d, 0.012), 0, 0, d / 2); k.put('upper', box(w * 0.88, h * 0.88, 0.012, 0.004), 0, 0, d + 0.003); k.rivets('metal', [-1, 1].flatMap(a => [-1, 1].map(b => [a * w * 0.38, b * h * 0.4, d + 0.009, 0, 0, 1])), 0.008);
  k.put('metal', cyl(0.016, 0.04, 10, 0.003), 0, -h / 2 - 0.04, d / 2); if (lamp) { k.put('metal', cyl(0.022, 0.014, 12, 0.003), 0, h * 0.18, d + 0.008, H); k.thin(() => k.put('light', ball(0.014, 10, 6), 0, h * 0.18, d + 0.022, 0, 0, 0, lamp)); }
  if (sw) { k.put('dark', cyl(0.026, 0.016, 14, 0.004), 0, -h * 0.15, d + 0.008, H); k.put('metal', box(0.012, 0.05, 0.014, 0.004), 0, -h * 0.15, d + 0.028, 0, 0, 0.6); }
}
export const wheel = (k, R, r = 0.012, sp = 5, mat = 'metal', tint) => k.thin(() => { k.put(mat, torus(R, r, 24, 7), 0, 0, 0, 0, 0, 0, tint); k.put(mat, cyl(R * 0.2, 0.03, 10, 0.004), 0, 0, -0.015, H, 0, 0, tint); for (let i = 0; i < sp; i++) k.at(0, 0, 0, q => q.put(mat, box(R * 0.9, r * 1.4, r * 1.1, 0.002), R * 0.52, 0, 0, 0, 0, 0, tint), 0, 0, i * TAU / sp); });
// watertight ready-use locker, front +Z
export function locker(k, w, h, d) {
  k.put('upper', box(w, h, d, 0.02), 0, h / 2, 0); k.put('upper', box(w + 0.03, 0.03, d + 0.03, 0.008), 0, h - 0.05, 0); k.put('metal', cyl(0.01, w * 0.8, 8, 0.002), w * 0.4, h - 0.04, -d / 2 - 0.018, 0, 0, H);
  for (const s of [-0.3, 0.3]) { k.put('metal', box(0.03, 0.09, 0.016, 0.004), s * w, h - 0.07, d / 2 + 0.018); k.put('metal', cyl(0.009, 0.05, 8, 0.002), s * w + 0.025, h - 0.1, d / 2 + 0.026, 0, 0, H); }
  k.pipe('metal', [[-0.07, h * 0.45, d / 2], [-0.07, h * 0.45, d / 2 + 0.04], [0.07, h * 0.45, d / 2 + 0.04], [0.07, h * 0.45, d / 2]], 0.008, 6); for (const s of [1, -1]) k.put('metal', box(0.05, 0.03, d + 0.05, 0.005), s * w * 0.36, 0.012, 0);
}
export function hatch(k, r, { open = 0, wheelTop = true, coam = 0.16 } = {}) {
  k.put('upper', lathe([[r + 0.07, 0], [r + 0.05, 0.02], [r + 0.035, coam - 0.02], [r + 0.05, coam], [r - 0.02, coam], [r - 0.02, 0]], 28)); k.put('dark', torus(r + 0.015, 0.011, 28, 6), 0, coam + 0.004, 0, H);
  const lid = q => { q.put('upper', lathe([[r + 0.05, 0], [r + 0.055, 0.02], [r + 0.04, 0.045], [r * 0.6, 0.1], [0, 0.125]], 28), 0, 0, 0); q.put('upper', cyl(r + 0.03, 0.008, 28, 0.002), 0, -0.008, 0, 0, 0, 0, DIM); if (wheelTop) { q.at(0, 0.16, 0, w => wheel(w, 0.13, 0.011, 4), H); q.put('metal', cyl(0.02, 0.05, 10, 0.004), 0, 0.115, 0); q.at(0, -0.06, 0, w => wheel(w, 0.13, 0.011, 4), H); } };
  if (open) { k.at(0, coam + 0.02, r + 0.07, q => q.at(0, 0, -r - 0.07, lid), open); k.put('dark', cyl(r - 0.02, 0.01, 24, 0.002), 0, 0.005, 0, 0, 0, 0, [0.15, 0.15, 0.15]); k.pipe('metal', [[-0.13, -0.4, -r + 0.05], [-0.13, coam + 0.02, -r + 0.05]], 0.015, 7); k.pipe('metal', [[0.13, -0.4, -r + 0.05], [0.13, coam + 0.02, -r + 0.05]], 0.015, 7); } else k.at(0, coam + 0.012, 0, lid);
  for (const s of [1, -1]) k.put('metal', box(0.045, 0.06, 0.12, 0.008), s * 0.1, coam, r + 0.08);
}
// railing along points [[x,z],...]
export function railing(k, pts, y0, h, bars = 2, r = 0.018, mat = 'metal', every = 1) {
  pts.forEach(([x, z], i) => { if (i % every && i !== pts.length - 1) return; k.pipe(mat, [[x, y0, z], [x, y0 + h, z]], r * 0.95, 7); k.thin(() => { k.put(mat, cyl(r * 2.2, 0.015, 8, 0.003), x, y0, z); k.put(mat, ball(r * 1.35, 6, 4), x, y0 + h, z); }); });
  for (let b = 1; b <= bars; b++) k.pipe(mat, pts.map(p => [p[0], y0 + h * b / bars, p[1]]), b === bars ? r : r * 0.7, 7, pts.length * 4);
}
export const bollards = (k, s = 1) => { k.put('metal', box(0.62 * s, 0.03, 0.24 * s, 0.01), 0, 0.015, 0); for (const x of [-0.18, 0.18]) k.put('metal', lathe([[0.075 * s, 0.02], [0.065 * s, 0.05], [0.065 * s, 0.22 * s], [0.088 * s, 0.24 * s], [0.088 * s, 0.27 * s], [0, 0.285 * s]], 14), x * s, 0, 0); };
export const cleat = k => { for (const z of [-0.07, 0.07]) k.put('metal', box(0.05, 0.08, 0.05, 0.01), 0, 0.04, z); k.pipe('metal', [[0, 0.11, -0.2], [0, 0.09, -0.08], [0, 0.09, 0.08], [0, 0.11, 0.2]], 0.024, 7); };

/* ---------- periscope: head at y = 0, tube downwards ---------- */
export function scopeTube(k, len, r = 0.09, head = 'attack') {
  const n = head === 'attack' ? 0.034 : 0.062;
  k.put('metal', lathe([[r, -len], [r, -1.35], [r * 0.72, -1.05], [n + 0.006, -0.62], [n, -0.3], [n * 1.18, -0.24], [n * 1.18, -0.02], [n * 0.8, 0], [0, 0.008]], 16, false)); k.put('glass', box(n * 1.3, 0.11, 0.012, 0.004), 0, -0.13, -n * 1.16); k.put('dark', box(n * 1.7, 0.145, 0.008, 0.003), 0, -0.13, -n * 1.1);
}

/* ---------- deck gun ---------- */
// returns {yaw, pitch, muzzle}; origin of yaw sits on the deck pedestal. o: {cal, L barrel length ahead of trunnion, trunnion y}
export function deckGun(st, mats, parent, x, y, z, o) {
  const { r, L, ty, us } = o;
  st.at(x, y - o.base, z, k => { k.put('upper', lathe([[0.62, 0], [0.62, 0.03], [0.5, 0.05], [0.4, 0.16], [0.36, o.base - 0.12], [0.44, o.base - 0.08], [0.44, o.base - 0.01], [0.3, o.base - 0.01]], 28)); for (let i = 0; i < 16; i++) { const a = TAU * i / 16; k.put('metal', cyl(0.022, 0.03, 6, 0.004), Math.cos(a) * 0.55, 0.03, Math.sin(a) * 0.55); } for (let i = 0; i < 8; i++) k.at(0, 0.03, 0, q => q.put('upper', plate([[0.36, 0], [0.56, 0], [0.38, o.base * 0.6], [0.34, o.base * 0.6]], 0.016, 0.003)), 0, i * TAU / 8); });
  const yaw = new THREE.Object3D(), pitch = new THREE.Object3D(), muzzle = new THREE.Object3D(); yaw.name = 'gunYaw'; pitch.name = 'gunPitch'; muzzle.name = 'gunMuzzle';
  yaw.position.set(x, y, z); pitch.position.set(0, ty, 0); muzzle.position.set(0, 0, -L); yaw.add(pitch); pitch.add(muzzle); parent.add(yaw);
  const k = new Kit(); k.tints = o.tints;
  k.put('upper', lathe([[0.43, 0], [0.46, 0.015], [0.46, 0.07], [0.4, 0.1], [0.3, 0.15], [0.3, 0.16], [0, 0.16]], 28));
  for (const s of [1, -1]) { k.put('upper', plate([[0.36, 0.08], [-0.34, 0.08], [-0.2, ty * 0.62], [-0.13, ty + 0.1], [0.13, ty + 0.1], [0.22, ty * 0.6]], 0.045, 0.01), s * 0.235, 0, 0, 0, H); k.put('metal', cyl(0.095, 0.05, 20, 0.008), s * 0.25, ty, 0, 0, 0, -s * H); k.put('metal', cyl(0.05, 0.025, 6, 0.006), s * 0.3, ty, 0, 0, 0, -s * H); k.rivets('metal', [0.16, 0.3, 0.44].map(q => [s * 0.259, q, 0.12 - q * 0.1, s, 0, 0]).concat([0.16, 0.3, 0.44].map(q => [s * 0.259, q, -0.2 + q * 0.2, s, 0, 0])), 0.014); }
  k.put('metal', torus(0.4, 0.02, 36, 6), 0, 0.085, 0, H); // training rack
  // layer (port) and trainer (starboard) stations
  for (const s of [-1, 1]) { const X0 = s * 0.44;
    k.pipe('metal', [[s * 0.26, ty * 0.55, 0.05], [X0, ty * 0.55, 0.12], [X0, ty * 0.55, 0.28]], 0.022, 8, 10); k.put('metal', cyl(0.045, 0.09, 12, 0.008), X0, ty * 0.55, 0.2, H); k.at(X0, ty * 0.55, 0.32, q => { wheel(q, 0.15, 0.013, 5); q.put('dark', cyl(0.014, 0.08, 8, 0.004), 0.13, 0.03, 0, H); });
    k.pipe('metal', [[s * 0.25, 0.14, 0.2], [s * 0.45, 0.14, 0.45], [s * 0.45, 0.3, 0.8]], 0.02, 7, 10); k.put('metal', box(0.24, 0.02, 0.3, 0.005), s * 0.45, 0.13, 0.42);
    // padded shoulder crook
    k.pipe('metal', [[s * 0.26, ty * 0.8, 0.1], [s * 0.5, ty * 0.85, 0.5], [s * 0.54, ty * 0.95, 0.86]], 0.02, 7, 12); k.pipe('canvas', [[s * 0.42, ty * 0.99, 0.9], [s * 0.48, ty * 0.92, 0.95], [s * 0.6, ty * 0.92, 0.95], [s * 0.66, ty * 1.0, 0.9]], 0.036, 8, 12);
  }
  k.put('upper', box(0.16, 0.2, 0.13, 0.02), -0.33, ty * 0.52, 0.02); k.put('brass', cyl(0.05, 0.012, 16, 0.003), -0.33, ty * 0.52, 0.086, H);
  k.bakeAO(0.55, 0.08); k.build(mats, yaw, 'gy_');

  const p = new Kit(), R = r; p.tints = o.tints; // barrel along -Z
  const tube = (mat, prof, seg = 20, hard) => p.put(mat, lathe(prof, seg, hard), 0, 0, 0, -H); // y -> -z
  tube('metal', [[0, -0.62], [0.155, -0.62], [0.17, -0.6], [0.17, -0.28], [0.15, -0.26], [R * 1.75, -0.24], [R * 1.75, 0.55], [R * 1.6, 0.6], [R * 1.55, L * 0.42], [R * 1.35, L * 0.44], [R * 1.08, L - 0.14], [R * 1.28, L - 0.1], [R * 1.28, L - 0.015], [R * 1.2, L], [R * 0.55, L], [R * 0.5, L - 0.25]], 22);
  p.put('dark', cyl(R * 0.55, 0.004, 16, 0.001), 0, 0, -L + 0.2, -H, 0, 0, [0.2, 0.2, 0.2]);
  p.put('upper', box(0.3, 0.27, 0.95, 0.03), 0, -0.01, -0.12); p.put('upper', box(0.22, 0.12, 0.5, 0.02), 0, 0.15, -0.2); // cradle
  p.put('metal', box(0.34, 0.34, 0.3, 0.03), 0, 0, 0.52); p.put('metal', box(0.17, 0.36, 0.13, 0.012), 0, 0.015, 0.6); p.put('dark', cyl(R * 0.7, 0.006, 18, 0.002), 0, 0, 0.67, H, 0, 0, DIM); // breech ring + sliding block
  p.pipe('metal', [[0.17, 0.05, 0.55], [0.23, 0.07, 0.58], [0.25, 0.2, 0.68], [0.25, 0.26, 0.72]], 0.014, 7, 10); p.put('dark', ball(0.026, 10, 8), 0.25, 0.28, 0.73); p.put('metal', cyl(0.05, 0.03, 14, 0.006), 0.165, 0.04, 0.55, 0, 0, -H);
  for (const [yy, rr, len] of us ? [[-0.2, 0.075, 1.25], [0.2, 0.06, 1.0]] : [[0.215, 0.062, 1.35], [-0.2, 0.062, 1.15]]) { p.put('metal', lathe([[0, -0.3], [rr, -0.29], [rr, len - 0.12], [rr * 1.15, len - 0.11], [rr * 1.15, len - 0.03], [rr * 0.6, len], [0, len]], 16), 0, yy, 0, -H); p.put('metal', box(0.13, Math.abs(yy), 0.05, 0.008), 0, yy / 2, -len + 0.2); }
  p.put('metal', plate([[-0.3, -0.1], [0.25, -0.22], [0.35, -0.2], [-0.2, -0.06]], 0.03, 0.005), 0, 0, 0, 0, H); // elevating arc
  // sights: port open ring + bead with telescope, starboard telescope
  const sy = o.sight;
  for (const s of [-1, 1]) { const x0 = s * 0.37;
    p.put('metal', box(0.24, 0.035, 0.06, 0.008), s * 0.25, 0.1, -0.12); p.put('metal', box(0.03, sy - 0.12, 0.055, 0.006), x0, 0.06 + sy / 2 - 0.05, -0.12); p.put('metal', box(0.028, 0.03, 0.92, 0.006), x0, sy - 0.13, -0.2);
    p.put('metal', lathe([[0, -0.28], [0.024, -0.28], [0.024, 0], [0.03, 0.02], [0.03, 0.3], [0.036, 0.32], [0.036, 0.42], [0.026, 0.42]], 14), x0 + s * 0.055, sy - 0.15, 0, -H); p.put('glass', cyl(0.03, 0.004, 14, 0.001), x0 + s * 0.055, sy - 0.15, -0.41, -H); p.put('dark', lathe([[0.02, 0], [0.036, 0.02], [0.042, 0.07], [0.036, 0.075], [0.02, 0.02]], 28), x0 + s * 0.055, sy - 0.15, 0.26, H);
    p.thin(() => { p.put('metal', box(0.012, 0.09, 0.012, 0.003), x0, sy - 0.075, 0.2); p.put('dark', plate([[-0.013, -0.03], [0.013, -0.03], [0.013, 0], [0.004, 0], [0, -0.008], [-0.004, 0], [-0.013, 0]], 0.006, 0.001), x0, sy - 0.022, 0.2);
      p.put('dark', torus(0.085, 0.0045, 32, 6), x0, sy, -0.62); p.put('dark', torus(0.035, 0.003, 20, 5), x0, sy, -0.62); for (let i = 0; i < 4; i++) p.at(x0, sy, -0.62, q => q.put('dark', box(0.05, 0.004, 0.004, 0.001), 0.06, 0, 0), 0, 0, i * H); p.put('metal', box(0.012, 0.05, 0.012, 0.003), x0, sy - 0.105, -0.62); p.put('brass', ball(0.005, 8, 6), x0, sy, -0.62); });
  }
  p.bakeAO(0.5, 0.08); p.build(mats, pitch, 'gp_');
  return { yaw, pitch, muzzle };
}
// light AA (20 mm); drum: US Oerlikon with shoulder rests, else German C/30 with box magazine. Static, muzzle toward -Z at angle el
export function aa20(k, { h = 1.1, el = 0.25, us = false } = {}) {
  flange(k, 0.3, 12, 'metal', 0.025); k.put('upper', lathe([[0.24, 0.025], [0.15, 0.12], [0.11, h * 0.55], [0.1, h - 0.22], [0.14, h - 0.18], [0.14, h - 0.12], [0, h - 0.12]], 20));
  for (const s of [1, -1]) k.put('upper', plate([[-0.09, -0.14], [0.09, -0.14], [0.05, 0.05], [-0.05, 0.05]], 0.022, 0.004), s * 0.1, h, 0, 0, H);
  k.at(0, h, 0, g => {
    g.put('metal', box(0.115, 0.13, 0.62, 0.012), 0, 0.02, 0.14); g.put('metal', cyl(0.045, 0.24, 12, 0.006), 0.12, 0.02, 0, 0, 0, H);
    g.put('metal', lathe([[0.042, 0.15], [0.042, 0.48], [0.03, 0.5], [0.024, 0.52], [0.02, 1.35], [0.034, 1.42], [0.036, 1.52], [0.015, 1.52]], 14), 0, 0.03, 0, -H); g.thin(() => { for (let i = 0; i < 9; i++) g.put('dark', torus(0.041, 0.006, 12, 4), 0, 0.03, -0.18 - i * 0.034); });
    if (us) g.put('dark', cyl(0.15, 0.12, 24, 0.012), 0, 0.15, 0.13, H, 0, 0); else g.put('dark', box(0.05, 0.24, 0.13, 0.01), 0, 0.2, 0.12, -0.1);
    if (us) for (const s of [1, -1]) { g.pipe('metal', [[s * 0.06, 0, 0.42], [s * 0.2, 0.04, 0.55], [s * 0.22, 0.1, 0.8]], 0.015, 7, 10); g.pipe('canvas', [[s * 0.22, 0.13, 0.82], [s * 0.22, 0.02, 0.88], [s * 0.21, -0.1, 0.84]], 0.034, 8, 8); } else { g.pipe('metal', [[0, 0, 0.44], [0, -0.04, 0.7]], 0.02, 7); g.pipe('canvas', [[0, 0.06, 0.74], [0, -0.04, 0.77], [0, -0.14, 0.74]], 0.034, 8, 8); g.at(0.13, -0.02, 0.3, q => wheel(q, 0.08, 0.009, 4), 0, H); }
    g.pipe('metal', [[-0.06, 0.05, 0.1], [-0.11, 0.1, 0.1], [-0.11, 0.2, 0.05]], 0.01, 6); g.thin(() => { g.put('dark', torus(0.09, 0.004, 26, 5), -0.11, 0.28, 0.0); g.put('dark', torus(0.045, 0.003, 18, 5), -0.11, 0.28, 0.0); for (let i = 0; i < 4; i++) g.at(-0.11, 0.28, 0, q => q.put('dark', box(0.09, 0.003, 0.003, 0.0008), 0.045, 0, 0), 0, 0, i * H); g.put('dark', box(0.008, 0.05, 0.008, 0.002), -0.11, 0.22, 0.42); });
    g.put('metal', plate([[-0.12, -0.05], [0.28, -0.05], [0.22, -0.12], [-0.06, -0.12]], 0.014, 0.003), 0, 0, 0.1, 0, H);
  }, el);
}

/* ---------- underwater gear ---------- */
export function propeller(k, R, blades, hand = 1) {
  k.put('brass', lathe([[0, -0.3], [0.1, -0.24], [0.17, -0.05], [0.17, 0.14], [0.12, 0.17]], 14, false), 0, 0, 0, -H);
  for (let b = 0; b < blades; b++) k.at(0, 0, 0, q => { const g = { p: [], n: [], i: [] }, N = 7, M = 5; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, r = lerp(0.12, R, u), c = R * 0.72 * Math.sqrt(Math.max(0.02, Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.16)))), a = Math.atan2(R * 0.9, TAU * r * 0.62), t = (j / M - 0.5) * c, w = Math.cos(a) * t / r, z = Math.sin(a) * t * 0.8; g.p.push(r * Math.cos(w), r * Math.sin(w), z * hand); g.n.push(Math.sin(-a) * -Math.sin(w), -Math.sin(a) * 0.9, Math.cos(a) * hand); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const o = i * (M + 1) + j; g.i.push(o, o + 1, o + M + 2, o, o + M + 2, o + M + 1); }
    q.put('brass', g); q.put('brass', { p: g.p.map((v, i) => i % 3 === 2 ? v - 0.02 : v), n: g.n.map(v => -v), i: g.i.map((v, i, A) => A[i - (i % 3) + [0, 2, 1][i % 3]]) }); }, 0, 0, b * TAU / blades);
}
// symmetric foil slab: outline in local XY (x = chord), thickness th on z
export function foil(k, mat, pts, th) { k.put(mat, plate(pts, th, th * 0.42)); }

/* ---------- ordnance ---------- */
export function torpedoKit() {
  const k = new Kit(), R = 0.2667, prof = [[0.045, -3.22], [0.1, -3.05], [0.17, -2.75], [0.225, -2.4], [0.257, -2.05], [R, -1.7], [R, -1.0]]; // y -> bow
  k.put('metal', lathe(prof, 28, false), 0, 0, 0, -H); k.put('metal', lathe([[R, -1.0], [R, 2.35]], 28), 0, 0, 0, -H);
  const nose = [[R, 2.35]]; for (let i = 1; i <= 8; i++) { const a = i / 8 * H; nose.push([R * Math.cos(a) ** 0.75 || 0, 2.35 + 1.1 * Math.sin(a)]); } nose[nose.length - 1][0] = 0.035; k.put('canvas', lathe(nose, 28, false), 0, 0, 0, -H, 0, 0, [0.75, 0.3, 0.22]);
  for (const z of [-1.0, 0.1, 1.45, 2.35]) k.put('metal', torus(R + 0.001, 0.007, 36, 6), 0, 0, -z);
  k.put('brass', lathe([[0.035, 3.44], [0.05, 3.46], [0.05, 3.55], [0.02, 3.58], [0, 3.58]], 14), 0, 0, 0, -H); for (let i = 0; i < 4; i++) k.at(0, 0, -3.5, q => q.put('brass', box(0.012, 0.13, 0.03, 0.004), 0, 0.1, 0, 0.3), 0, 0, i * H + 0.4);
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, q => { q.put('metal', plate([[2.15, 0.2], [3.0, 0.08], [3.12, 0.12], [3.12, 0.3], [2.75, 0.3]], 0.016, 0.004), 0, 0, 0, 0, -H); q.put('dark', box(0.014, 0.12, 0.1, 0.004), 0, 0.2, 3.18); }, 0, 0, i * H);
  for (const [z, h] of [[3.24, 1], [3.4, -1]]) k.at(0, 0, z, q => { for (let b = 0; b < 4; b++) q.at(0, 0, 0, w => w.put('brass', plate([[0.03, -0.02], [0.12, -0.055], [0.21, -0.045], [0.235, 0], [0.2, 0.045], [0.1, 0.04]], 0.01, 0.003), 0, 0, 0, h * 0.6), 0, 0, b * H + (h > 0 ? 0 : 0.7)); q.put('brass', cyl(0.05, 0.1, 12, 0.01), 0, 0, -0.05, H); });
  k.put('dark', box(0.05, 0.012, 0.3, 0.004), 0, R, -0.6); k.put('brass', cyl(0.03, 0.01, 12, 0.003), 0.05, R - 0.008, 0.6);
  return k;
}
export function chargeKit() { // drum, axis along X
  const k = new Kit(); k.at(0, 0, 0, q => { q.put('upper', lathe([[0, -0.35], [0.2, -0.35], [0.228, -0.345], [0.228, -0.31], [0.222, -0.3], [0.222, 0.3], [0.228, 0.31], [0.228, 0.345], [0.2, 0.35], [0, 0.35]], 28)); for (const y of [-0.12, 0.12]) q.put('upper', torus(0.223, 0.008, 28, 6), 0, y, 0, H); for (const s of [1, -1]) { q.put('metal', cyl(0.075, 0.03, 18, 0.006), 0, s > 0 ? 0.35 : -0.38, 0); for (let i = 0; i < 6; i++) q.put('metal', cyl(0.01, 0.036, 6, 0.002), Math.cos(i * TAU / 6) * 0.06, s > 0 ? 0.35 : -0.386, Math.sin(i * TAU / 6) * 0.06); } q.put('brass', cyl(0.03, 0.05, 12, 0.004), 0, 0.37, 0); }, 0, 0, -H); return k;
}
export function shellKit() { const R = 0.044; const k = new Kit(); k.put('metal', lathe([[0, -0.17], [R * 0.86, -0.17], [R, -0.13], [R, 0.02], [R * 0.93, 0.08], [R * 0.72, 0.15], [R * 0.36, 0.21]], 16, false), 0, 0, 0, -H); k.put('brass', lathe([[R * 0.36, 0.21], [0.005, 0.245], [0, 0.246]], 12), 0, 0, 0, -H); k.put('brass', torus(R, 0.0035, 20, 6), 0, 0, 0.11); return k; }
