// Deck park for Taiho: Zero, Judy and Jill as three InstancedMeshes sharing one vertex-coloured material.
import * as THREE from 'three';
import { Kit, toGeometries, cached, lerp } from './warshipKit.js';
const GREEN = [0.035, 0.075, 0.045], GREY = [0.36, 0.38, 0.35], BLACK = [0.012, 0.012, 0.015], GLASS = [0.05, 0.08, 0.1], YEL = [0.5, 0.33, 0.04], TYRE = [0.02, 0.02, 0.02];
function plane({ L, span, R, nose, chord, fold, canopy, inline }) {
  const k = new Kit(), M = 'paint', zN = -L * 0.32, zT = L * 0.68, S = 12;
  const P = [[0, nose * (inline ? 0.45 : 0.86)], [0.02, nose * (inline ? 0.72 : 1)], [0.14, nose], [0.3, R], [0.5, R * 0.86], [0.75, R * 0.48], [1, 0.07]];
  const ring = (t, r) => Array.from({ length: S }, (_, i) => { const a = i / S * 6.283185; return [Math.cos(a) * r * 0.88, Math.sin(a) * r * 1.08 + 0.35 * t * t, lerp(zN, zT, t)]; });
  // upper half green, lower half grey: split the skin at the horizontal seam
  const body = (from, to, col) => { k.col = col; const rows = P.map(([t, r]) => { const q = ring(t, r); const o = []; for (let i = from; i <= to; i++) o.push(q[i % S]); return o; }); k.grid(M, rows, { auto: false, flip: true }); };
  body(0, 6, GREEN); body(6, 12, GREY); k.col = BLACK; const nr = ring(0, P[0][1]), nr2 = ring(0.1, nose * 1.015), nr1 = ring(0.01, nose * (inline ? 0.6 : 0.95) * 1.015); k.grid(M, [nr1, nr2], { closed: true }); for (let i = 0; i < S; i++) k.tri(M, [0, 0, zN - 0.02], nr[(i + 1) % S], nr[i]);
  const wing = (st, col, colB) => { const rows = st.map(([x, y, z, c, t]) => [[x, y, z - c * 0.35], [x, y + t, z - c * 0.05], [x, y, z + c * 0.65], [x, y - t * 0.5, z]]); k.col = col; k.grid(M, rows.map(r => r.slice(0, 3)), { auto: false, flip: true }); k.col = colB; k.grid(M, rows.map(r => [r[2], r[3], r[0]]), { auto: false, flip: true }); };
  k.mirror(() => { const w = span / 2, f = fold ? 0.62 : 1; const st = [[R * 0.6, -R * 0.55, 0, chord, 0.2], [w * 0.55 * f + 0.4, -R * 0.55 + 0.25, 0, chord * 0.82, 0.14], [w * f, -R * 0.55 + 0.55, 0.05, chord * (fold ? 0.66 : 0.35), 0.06]]; wing(st, GREEN, GREY);
    if (fold) wing([[w * f, -R * 0.55 + 0.55, 0.05, chord * 0.66, 0.06], [w * f - 0.4, -R * 0.55 + 1.6, 0.05, chord * 0.55, 0.05], [w * f - 1.4, -R * 0.55 + 2.4, 0.05, chord * 0.34, 0.03]], GREY, GREEN); else { k.col = YEL; k.box(M, w * 0.4, -R * 0.55 + 0.17, -chord * 0.33, w * 0.4, 0.05, 0.1); }
    wing([[0.1, 0.35, zT - 0.55, 1.4, 0.06], [span * 0.19, 0.4, zT - 0.45, 0.75, 0.04]], GREEN, GREY);
    k.col = GREY; k.cyl(M, [span * 0.15, -R * 0.45, -0.5], [span * 0.15, -R - 0.85, -0.75], 0.09, 0.07, 6); k.box(M, span * 0.15 + 0.12, -R - 0.75, -0.75, 0.05, 0.8, 0.5); k.col = TYRE; k.cyl(M, [span * 0.15 - 0.1, -R - 0.85, -0.75], [span * 0.15 + 0.1, -R - 0.85, -0.75], 0.32, 0.32, 10); });
  k.col = GREEN; k.fin(M, [[zT - 1.7, 0.3], [zT - 0.75, 1.75], [zT - 0.2, 1.75], [zT + 0.05, 0.9], [zT, 0.2]], 0.1);
  k.col = GLASS; const c = canopy; k.stackRings(M, [[R * 0.8, 0, c[0], 0.38, c[1]], [R * 0.8 + 0.42, 0, c[0] - 0.05, 0.3, c[1] * 0.82], [R * 0.8 + 0.6, 0, c[0], 0.12, c[1] * 0.6]], { seg: 10 }); k.col = GREEN; for (const u of [-0.55, 0, 0.55]) k.box(M, 0, R * 0.8 + 0.2, c[0] + u * c[1], 0.6, 0.38, 0.06, { tw: 0.5 });
  k.col = BLACK; k.cyl(M, [0, 0, zN], [0, 0, zN - 0.55], 0.24, 0.04, 8); for (const a of [1.57, 3.67, 5.76]) { const x = Math.cos(a), y = Math.sin(a); k.quad(M, [x * 0.1 - y * 0.1, y * 0.1 + x * 0.1, zN - 0.25], [x * 1.5 - y * 0.07, y * 1.5 + x * 0.07, zN - 0.25], [x * 1.5 + y * 0.07, y * 1.5 - x * 0.07, zN - 0.2], [x * 0.1 + y * 0.1, y * 0.1 - x * 0.1, zN - 0.2]); k.quad(M, [x * 0.1 + y * 0.1, y * 0.1 - x * 0.1, zN - 0.2], [x * 1.5 + y * 0.07, y * 1.5 - x * 0.07, zN - 0.2], [x * 1.5 - y * 0.07, y * 1.5 + x * 0.07, zN - 0.25], [x * 0.1 - y * 0.1, y * 0.1 + x * 0.1, zN - 0.25]); }
  const g = toGeometries(k)[M]; g.rotateX(0.17); g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0); g.computeBoundingSphere(); return g; // tail-down attitude, wheels on y = 0
}
const TYPES = [
  { name: 'zero', L: 9.1, span: 12, R: 0.68, nose: 0.62, chord: 2.5, fold: false, canopy: [-0.1, 1.3], at: [[-7.5, 34], [0.5, 32], [6.5, 40], [-8.2, 47], [-0.5, 46]] },
  { name: 'judy', L: 10.2, span: 11.5, R: 0.72, nose: 0.55, chord: 2.7, fold: false, inline: true, canopy: [0.2, 1.9], at: [[6.8, 54], [-7.8, 61], [0, 60], [7.6, 68]] },
  { name: 'jill', L: 10.9, span: 14.9, R: 0.78, nose: 0.74, chord: 3.0, fold: true, canopy: [0.3, 2.3], at: [[-7.6, 75], [0.4, 76], [7.8, 84], [-6.8, 90]] },
];
export function addAircraft(group, material, deckY) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  TYPES.forEach((t, n) => { const g = cached('plane_' + t.name, () => plane(t)), im = new THREE.InstancedMesh(g, material, t.at.length); im.name = t.name; im.castShadow = im.receiveShadow = true;
    t.at.forEach(([x, z], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, deckY + 0.03, z), q.setFromAxisAngle(up, Math.sin(i * 7.3 + n) * 0.1), one))); im.computeBoundingSphere(); group.add(im); });
}
