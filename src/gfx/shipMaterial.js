// Procedural WWII ship paint. MeshStandardMaterial + onBeforeCompile, chained under env.patch (fog, dynamic lights).
// Everything is evaluated in mesh-local space (metres, y = 0 waterline), so geometry needs only position + normal.
//
// createShipMaterials(env, presetName, overrides) ->
//   { hull, upper, deck, wood, metal, dark, glass, canvas, cargo, brass, light,   contract materials
//     funnel,                                                                       extra: upper paint in the funnel colour, sootier
//     uniforms, setRoot(object3D), dispose() }
// uniforms: uDamage 0..1, uWet 0..1, uHoles vec4[6] (SHIP-local xyz, radius; radius 0 = unused), uEmber 0..1 glow of the hole rims (default 1).
// Holes also work on meshes in rotated child nodes: the ship root is taken from the parent of the outermost mesh that uses
// `hull`; call setRoot(shipGroup) if the hull mesh is not a direct child of the ship group.
// overrides (any PAINTS field): hull, upper, deck, wood, funnel, boot, antifoul, metal, canvas, cargo: colours (hex);
//   hull2 + hull2Y: second hull colour above that height in m; bootTop, bootBottom: boot-topping band in m;
//   rust, wear, rivets (0 = welded): 0..1; camo: 'none' | 'dazzle' | 'western'; camoColors: [3 colours];
//   deckLines: {x, width, halfLength, minY, color}: centre line plus lines at +-x on upward facing deck/wood; seed: integer.
import * as THREE from 'three';

const COMMON = {
  hull: 0x747e84, hull2: null, hull2Y: 1e4, upper: 0x838c91, deck: 0x4d5254, wood: 0x8d7a60, funnel: null,
  boot: 0x17191a, bootTop: 0.55, bootBottom: -0.45, antifoul: 0x6a2a20, metal: 0x4d5357, canvas: 0x8f896f, cargo: 0x6b563b,
  rust: 0.35, wear: 0.4, rivets: 1, camo: 'none', camoColors: [0x8d979b, 0x4c5a66, 0x20272d], deckLines: null,
};
const P = o => ({ ...COMMON, ...o });
export const PAINTS = {
  rn_grey: P({ hull: 0x6d787e, upper: 0x818b90, deck: 0x4a4f50, wood: 0x857663 }),
  rn_battleship: P({ hull: 0x636d72, upper: 0x727c81, deck: 0x4b4d4c, wood: 0x9a8769, rust: 0.2, wear: 0.3, bootTop: 0.9, bootBottom: -0.9 }),
  western_approaches: P({ hull: 0xb9c3c2, upper: 0xc6cecb, deck: 0x565e60, rust: 0.55, wear: 0.55, camo: 'western', camoColors: [0xbcc6c5, 0x7fa3b4, 0x86ab9c] }),
  ijn_grey: P({ hull: 0x5b6262, upper: 0x656c6b, deck: 0x4a4744, wood: 0x7b5f45, antifoul: 0x64261c, rust: 0.4, wear: 0.45 }),
  ijn_carrier: P({ hull: 0x5a6260, upper: 0x656d69, deck: 0x505a50, wood: 0x6d7460, antifoul: 0x64261c, bootTop: 0.9, bootBottom: -0.9, rust: 0.2, wear: 0.3,
    deckLines: { x: 9, width: 0.35, halfLength: 112, minY: 9, color: 0xb9c4a6 } }),
  usn_navy_blue: P({ hull: 0x3a4757, upper: 0x3f4c5b, deck: 0x2d3843, wood: 0x46505a, rust: 0.3, rivets: 0.3 }),
  usn_haze: P({ hull: 0x828f98, upper: 0x8d99a1, deck: 0x36424e, wood: 0x46505a, rust: 0.25, rivets: 0.3 }),
  usn_measure32: P({ hull: 0x8f9a9f, upper: 0x959fa4, deck: 0x2d3843, wood: 0x46505a, rust: 0.3, rivets: 0.3, camo: 'dazzle' }),
  kriegsmarine_uboat: P({ hull: 0x7d8586, upper: 0x8a9192, deck: 0x3a3d3e, wood: 0x3c3630, boot: 0x2c3032, antifoul: 0x26292b, bootTop: 0.25, bootBottom: -0.3, rust: 0.55, wear: 0.6, rivets: 0.25 }),
  gato_black: P({ hull: 0x272b2e, upper: 0x31363a, deck: 0x212527, wood: 0x2f2d2a, boot: 0x151718, antifoul: 0x191b1c, metal: 0x3a3f43, bootTop: 0.2, bootBottom: -0.2, rust: 0.4, wear: 0.55, rivets: 0.1 }),
  merchant_black_buff: P({ hull: 0x1f2224, upper: 0xcfc7b0, deck: 0x5c4338, wood: 0x8a7556, funnel: 0xb58a45, boot: 0x7a2f22, antifoul: 0x6e2a1f, rust: 0.6, wear: 0.55 }),
  merchant_grey: P({ hull: 0x5f676b, upper: 0x7b8386, deck: 0x55483f, wood: 0x83705a, boot: 0x5c2920, rust: 0.6, wear: 0.6 }),
  merchant_rust: P({ hull: 0x4b4541, upper: 0x8d8676, deck: 0x5b3c2d, wood: 0x776450, funnel: 0x2c2a28, boot: 0x5e2a1e, rust: 1, wear: 0.95 }),
  merchant_green: P({ hull: 0x34463e, upper: 0xa9aa92, deck: 0x51463b, wood: 0x80704f, funnel: 0x2d3b34, boot: 0x642c20, rust: 0.6, wear: 0.6 }),
  liner_troop: P({ hull: 0x656e73, upper: 0x7d868a, deck: 0x59605f, wood: 0xa08c6c, boot: 0x5a2a22, bootTop: 0.8, bootBottom: -0.8, rust: 0.35, wear: 0.35 }),
  lightship_red: P({ hull: 0x9c2b1f, upper: 0xd6cfba, deck: 0x6d5a48, wood: 0x93805f, funnel: 0xb98b3a, boot: 0x1b1d1e, rust: 0.45, wear: 0.45 }),
  trawler: P({ hull: 0x2d3438, upper: 0x80796a, deck: 0x524a41, wood: 0x7b694f, funnel: 0x3c3a36, boot: 0x5d2a20, bootTop: 0.35, bootBottom: -0.3, rust: 0.85, wear: 0.8 }),
};

const KIND = { hull: 0, upper: 1, funnel: 1, deck: 2, wood: 3, metal: 4, canvas: 5, glass: 6, cargo: 7, brass: 8, dark: 9 };

// Tileable noise, mip-mapped so detail fades by itself. r = broad fbm, g = fine fbm, ba = slope of r.
let noiseTex = null;
function getNoise() {
  if (noiseTex) return noiseTex;
  const N = 256, tab = new Float32Array(65536); let s = 1939;
  for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; tab[i] = ((s >>> 8) & 0xffff) / 65535; }
  const vn = (x, y, per, o) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const h = (a, b) => tab[(((a % per) + (b % per) * 131 + o * 7919) * 40503 >>> 3) & 65535];
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const layer = (per, oct, o) => {
    const f = new Float32Array(N * N); let mean = 0, sd = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let a = 1, sum = 0; for (let k = 0; k < oct; k++) { const p = per << k; sum += a * vn(x / N * p, y / N * p, p, o + k); a *= 0.55; }
      f[y * N + x] = sum; mean += sum;
    }
    mean /= N * N; for (const v of f) sd += (v - mean) ** 2; sd = Math.sqrt(sd / (N * N));
    for (let i = 0; i < f.length; i++) f[i] = 0.5 + (f[i] - mean) / sd * 0.19; // normalised: mean 0.5, sigma 0.19
    return f;
  };
  const A = layer(4, 6, 1), B = layer(16, 4, 11), d = new Uint8Array(N * N * 4), c = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = A[y * N + ((x + 2) & 255)] - A[y * N + ((x + 254) & 255)], dy = A[((y + 2) & 255) * N + x] - A[((y + 254) & 255) * N + x];
    d[i * 4] = c(A[i]); d[i * 4 + 1] = c(B[i]); d[i * 4 + 2] = c(0.5 + dx * 1.5); d[i * 4 + 3] = c(0.5 + dy * 1.5);
  }
  const t = noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  return t;
}

const VERT_PARS = /* glsl */`
varying vec3 vSP; varying vec3 vSN; varying vec3 vSH;
uniform mat4 uShipInv; uniform float uRooted;`;
const VERT_MAIN = /* glsl */`
vSP = position; vSN = normal;
#ifdef USE_INSTANCING
  vSP = (instanceMatrix * vec4(position, 1.0)).xyz; vSN = mat3(instanceMatrix) * normal;
#endif
vSH = uRooted > 0.5 ? (uShipInv * (modelMatrix * vec4(vSP, 1.0))).xyz : vSP;`;

const FRAG_PARS = /* glsl */`
varying vec3 vSP; varying vec3 vSN; varying vec3 vSH;
uniform mat3 normalMatrix;
uniform sampler2D uShipNoise;
uniform float uShipTime, uDamage, uWet, uEmber, uSeed;
uniform vec4 uHoles[6];
uniform vec4 uWear;            // rust, wear, rivets, soot
uniform vec4 uBand;            // boot top, boot bottom, hull2 from y, camo (0 none, 1 dazzle, 2 western)
uniform vec3 uBoot, uAntifoul, uHull2, uCamoA, uCamoB, uCamoC, uLineCol;
uniform vec4 uLines;           // x, width, half length, min y (deck lines; width 0 = off)

float smRough, smMetal, smSky, smSpec; vec3 smGrad, smEmis;
vec2 smUV, smDx, smDy, smFw;   // metric surface coordinates, their screen derivatives and footprint
vec4 smN(vec2 s, vec2 o) { return textureGrad(uShipNoise, smUV * s + o + uSeed * vec2(0.137, 0.291), smDx * s, smDy * s); }
// same, on a coordinate that stays continuous around cylinders and corners (broad stains and streaks)
vec2 smWV, smWx, smWy;
vec4 smC(vec2 s, vec2 o) { return textureGrad(uShipNoise, smWV * s + o + uSeed * vec2(0.137, 0.291), smWx * s, smWy * s); }
vec3 smHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// coverage of a line of half-width w at distance d, area-filtered so it dims instead of aliasing
float smLine(float d, float w, float fw) { return clamp((w - d) / max(fw, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / max(fw, 1e-4)); }
float smFade(float size, float fw) { return 1.0 - smoothstep(0.22, 0.55, fw / size); }
float smStep(float d, float fw) { return clamp(d / max(fw, 1e-4) + 0.5, 0.0, 1.0); }

#if SM_KIND <= 2
// Plating: returns per-plate random, writes seam coverage and slope (u, v)
vec3 smPlates(vec2 size, float rivets, out float seam, out vec2 g) {
  float row = floor(smUV.y / size.y);
  float len = size.x * (0.8 + 0.4 * smHash(vec2(row, uSeed + 3.0)).x);
  float x = smUV.x + smHash(vec2(row, uSeed)).y * len, col = floor(x / len);
  vec2 f = vec2(x - col * len, smUV.y - row * size.y), e = min(f, vec2(len, size.y) - f);
  vec3 h = smHash(vec2(col, row) + uSeed * 17.0);
  float su = smLine(e.x, 0.012, smFw.x), sv = smLine(e.y, 0.016, smFw.y);
  seam = max(su, sv);
  g = vec2(0.0);
  float near = smFade(0.76, smFw.x);
  if (near > 0.0) { // frames showing through thin plate, dished between frames and strakes
    float a = sin(6.2832 * x / 0.76), w = smoothstep(0.0, 0.5, e.y);
    g += near * (0.018 + 0.03 * h.z) * uWear.y * vec2(a * w, sin(6.2832 * f.y / size.y) * 0.8);
  }
  g += (h.xy - 0.5) * 0.022;
  float lap = smFade(0.09, smFw.y);
  g.y += lap * 0.5 * (1.0 - smoothstep(0.015, 0.035, f.y)); // strake lap throws a thin shadow line
  float rv = rivets * smFade(0.07, max(smFw.x, smFw.y));
  if (rv > 0.0) {
    vec2 q = e.y < e.x ? vec2(fract(x / 0.13) - 0.5, (e.y - 0.075) / 0.13) : vec2((e.x - 0.075) / 0.13, fract(smUV.y / 0.13) - 0.5);
    float d = length(q) * 0.13, m = 1.0 - smoothstep(0.013, 0.019, d);
    g += rv * m * q * 5.0; seam = max(seam, rv * 0.35 * smoothstep(0.03, 0.018, d) * (1.0 - m));
  }
  return h;
}
// Rust running down from scuppers, hawse, brackets: x = streak, y = source blot
vec2 smStreak(vec2 cell, float density, float n) {
  vec2 id = floor(smUV / cell); vec3 h = smHash(id + uSeed * 5.0 + cell.x);
  if (fract(h.x * 7.31 + h.z * 3.7) > density) return vec2(0.0);
  float x0 = (id.x + 0.15 + 0.7 * h.x) * cell.x, top = (id.y + 0.72 + 0.27 * h.y) * cell.y, len = cell.y * (0.3 + 0.42 * h.z);
  float t = (top - smUV.y) / len; if (t < -0.1 || t > 1.0) return vec2(0.0);
  float w = cell.x * (0.014 + 0.034 * h.z) * (1.0 + 0.8 * t), d = abs(smUV.x - x0 + (n - 0.5) * 0.25 * w);
  float c = (1.0 - smoothstep(0.0, max(w, smFw.x * 1.4), d)) * min(1.0, w / (smFw.x * 1.4));
  return vec2(c * smoothstep(-0.02, 0.03, t) * (1.0 - t) * (0.6 + 0.8 * n), (1.0 - smoothstep(0.3, 1.2, length(vec2(d, top - smUV.y)) / (w * 1.4 + smFw.x))) * min(1.0, w / smFw.x));
}
// Hard-edged leaning wedges; two layers of different pitch give a splinter scheme
float smWedge(vec2 p, float pitch, float lean, float fw, float s) {
  float m = 0.0, c = floor(p.x / pitch);
  for (float i = -1.0; i < 1.5; i++) {
    vec3 h = smHash(vec2(c + i, s)); float x0 = (c + i + h.x * 0.6) * pitch, x1 = x0 + pitch * (0.25 + 0.55 * h.y);
    float a = (h.z - 0.5) * lean, b = (fract(h.z * 5.3) - 0.5) * lean, y = p.y - 5.0;
    m = max(m, smStep(p.x - x0 - a * y, fw) * smStep(x1 + b * y - p.x, fw));
  }
  return m;
}
vec3 smCamo(vec3 base) {
  if (uBand.w < 0.5) return base;
  float side = sign(vSN.x) * 9.0 + uSeed; vec2 p = vec2(vSP.z, vSP.y); float fw = smFw.x + smFw.y;
  bool w = uBand.w > 1.5;
  float a = smWedge(p, w ? 27.0 : 21.0, w ? 1.6 : 4.5, fw, side), b = smWedge(p + 7.0, w ? 34.0 : 15.0, w ? 2.2 : 5.5, fw, side + 40.0);
  return mix(mix(uCamoA, uCamoB, a), uCamoC, b * (w ? 1.0 - a : 1.0)) * (dot(base, vec3(1.0)) > 0.0 ? 1.0 : 0.0);
}
#endif

void smShade(inout vec3 col) {
  vec3 an = abs(vSN), dx = dFdx(vSP), dy = dFdy(vSP); vec3 T, B;
#if SM_KIND == 0
  bool flat_ = an.y > 0.85 * length(vSN), end_ = an.z > 0.94;
#else
  bool flat_ = an.y > max(an.x, an.z), end_ = an.z > an.x;
#endif
  if (flat_) { smUV = vSP.zx; smDx = dx.zx; smDy = dy.zx; T = vec3(0, 0, 1); B = vec3(1, 0, 0); }
  else if (end_) { smUV = vSP.xy + vec2(31.0, 0.0); smDx = dx.xy; smDy = dy.xy; T = vec3(1, 0, 0); B = vec3(0, 1, 0); }
  else { smUV = vSP.zy + vec2(vSN.x > 0.0 ? 57.0 : 0.0, 0.0); smDx = dx.zy; smDy = dy.zy; T = vec3(0, 0, 1); B = vec3(0, 1, 0); }
  if (flat_) { smWV = smUV; smWx = smDx; smWy = smDy; }
  else { smWV = vec2(vSP.z + 0.83 * vSP.x, vSP.y); smWx = vec2(dx.z + 0.83 * dx.x, dx.y); smWy = vec2(dy.z + 0.83 * dy.x, dy.y); }
#if SM_KIND == 0
  smWV.x += vSN.x > 0.0 ? 57.0 : 0.0;
#endif
  smFw = abs(smDx) + abs(smDy); float px = max(smFw.x, smFw.y);
  vec2 g = vec2(0.0); smEmis = vec3(0.0); smSpec = 1.0; smSky = 0.0; smMetal = 0.0; smRough = 0.7;
  float up = smoothstep(0.5, 0.9, vSN.y);
  const vec3 RUST_D = vec3(0.040, 0.014, 0.007), RUST_L = vec3(0.19, 0.063, 0.020);
  vec4 nA = smC(vec2(0.027), vec2(0.0));

#if SM_KIND <= 1
  vec4 nB = smN(vec2(0.19), vec2(0.31, 0.77)), nS = smC(vec2(0.31, 0.011), vec2(0.53, 0.19)), nC = smN(vec2(0.9), vec2(0.1, 0.4));
  float seam; vec2 pg;
  #if SM_KIND == 0
    vec3 h = smPlates(vec2(7.2, 1.9), uWear.z, seam, pg);
    col = mix(col, uHull2, smStep(vSP.y - uBand.z, smFw.y));
  #else
    vec3 h = smPlates(vec2(3.4, 2.2), uWear.z, seam, pg);
  #endif
  g += pg;
  col = smCamo(col);
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  float streakN = nS.r * 0.6 + nS.g * 0.4;
  // sun and salt bleaching: chalky, desaturated, running down
  float salt = uWear.y * smoothstep(0.42, 0.85, streakN * 0.65 + nA.r * 0.35);
  col = mix(col, vec3(lum * 1.12 + 0.045), salt * 0.45);
  col *= 1.0 + ((h.x - 0.5) * 0.26 * smFade(2.0, px) + (nA.r - 0.5) * 0.35 + (nB.r - 0.5) * 0.16) * (0.4 + 0.6 * uWear.y);
  col *= 1.0 - 0.22 * uWear.y * smoothstep(0.45, 0.85, 1.0 - streakN); // grime
  col *= 1.0 - seam * 0.42;
  col *= 1.0 - 0.3 * smoothstep(0.2, 0.9, -vSN.y);
  smRough = 0.66 + 0.16 * (nB.g - 0.5) + 0.12 * salt;
  float wl = 0.0, below = 0.0, wet = uWet * (0.65 + 0.35 * nB.r);
  #if SM_KIND == 0
    float y = vSP.y;
    wl = smoothstep(3.6, 0.2, y + (nS.g - 0.5) * 2.5);
    float boot = smStep(uBand.x - y, smFw.y), foul = smStep(uBand.y - y, smFw.y);
    vec3 under = mix(uBoot, uAntifoul * (0.8 + 0.5 * nB.r), foul);
    under = mix(under, vec3(dot(under, vec3(0.33))) + 0.03, 0.25 * uWear.y * nA.r);
    col = mix(col, under * (1.0 + (h.x - 0.5) * 0.12), boot); below = boot;
    // weed and slime hanging from the waterline
    float alg = smoothstep(0.35, -0.1, y + (nS.g - 0.5) * 0.7) * smoothstep(-3.5, -0.2, y + (nB.r - 0.5) * 2.0);
    col = mix(col, vec3(0.030, 0.043, 0.018) * (0.6 + nC.g), alg * (0.35 + 0.4 * uWear.y));
    // salt tide mark just above the wet band
    col += 0.05 * uWear.y * smoothstep(0.55, 0.0, abs(y - uBand.x - 0.45 - (nS.r - 0.5) * 0.9)) * nC.g;
    float wt = uBand.x + 0.15 + (nB.r - 0.5) * 0.9 + (nA.g - 0.5) * 0.8 + 0.5 * uWet;
    wet = max(wet, smoothstep(wt + 0.4, wt - 0.5, y));
  #endif
  // rust
  float R = uWear.x;
  vec2 s1 = smStreak(vec2(8.3, 6.1), 0.25 + 0.65 * R, nB.g), s2 = smStreak(vec2(2.7, 3.9), 0.6 * R, nC.g);
  float side = flat_ ? 0.0 : 1.0;
  float patchN = nA.g * 0.3 + nB.r * 0.45 + nB.g * 0.25;
  float ru = smoothstep(0.80 - 0.26 * R - 0.10 * wl, 0.95 - 0.26 * R - 0.05 * wl, patchN + seam * 0.2 * nC.r);
  float ce = 0.82 - 0.16 * uWear.y - 0.06 * wl, cw = 0.02 + min(px * 0.8, 0.16);
  float chip = smoothstep(ce - cw, ce + cw, nC.g * 0.55 + nB.g * 0.45);
  float run = side * R * smoothstep(0.55, 0.85, nS.g * 0.7 + nB.r * 0.3) * (0.35 + 0.6 * wl);
  float stain = clamp(side * (s1.x * 0.95 + s2.x * 0.75) * (0.35 + 0.75 * R) + run, 0.0, 1.0);
  float solid = clamp(ru * (0.35 + 0.65 * R) + side * max(s1.y, s2.y) * 0.8 * R + chip * uWear.y * 0.7, 0.0, 1.0) * (1.0 - 0.5 * below);
  col = mix(col, mix(col * vec3(0.72, 0.42, 0.25), RUST_L * 0.8, 0.55), stain * 0.95 * (1.0 - 0.6 * below));
  col = mix(col, mix(RUST_D, RUST_L, nC.r * 0.65 + nB.g * 0.35), solid * 0.88);
  smRough = mix(smRough, 0.92, max(solid, stain * 0.5));
  g += (nB.ba - 0.5) * (0.05 + 0.10 * solid) * smFade(1.2, px) + (nC.ba - 0.5) * 0.35 * solid * smFade(0.25, px);
  // funnel gases
  col *= 1.0 - uWear.w * smoothstep(0.3, 0.75, nS.r * 0.5 + nA.r * 0.5) * 0.75;

#elif SM_KIND == 2
  vec4 nB = smN(vec2(0.23), vec2(0.3, 0.7)), nC = smN(vec2(1.1), vec2(0.6, 0.2));
  float seam; vec2 pg; vec3 h = smPlates(vec2(5.6, 1.8), uWear.z * 0.6, seam, pg); g += pg * 0.7;
  col *= 1.0 + (h.x - 0.5) * 0.18 * smFade(1.8, px) + (nA.r - 0.5) * 0.4 + (nB.r - 0.5) * 0.25;
  col *= 1.0 - seam * 0.4;
  // raised lozenge tread
  float tr = up * smFade(0.05, px);
  if (tr > 0.0) {
    vec2 q = smUV / 0.075; vec2 c = floor(q), f = fract(q) - 0.5; float o = mod(c.x + c.y, 2.0) * 2.0 - 1.0;
    vec2 r = vec2(f.x + o * f.y, f.y - o * f.x) * 0.7071; float d = length(r * vec2(1.0, 3.2)), m = 1.0 - smoothstep(0.30, 0.42, d);
    g += tr * m * r * vec2(0.5, 2.6); col *= 1.0 + tr * (m - 0.35) * 0.18;
  }
  float ru = smoothstep(0.78 - 0.24 * uWear.x, 0.95 - 0.2 * uWear.x, nA.g * 0.35 + nB.r * 0.4 + nB.g * 0.25 + seam * 0.1);
  col = mix(col, mix(RUST_D, RUST_L, nC.r), ru * (0.3 + 0.55 * uWear.x));
  float worn = uWear.y * smoothstep(0.55, 0.8, nC.g * 0.5 + nB.g * 0.5) * 0.35; col = mix(col, col * 1.7 + 0.015, worn);
  float wet = uWet * mix(0.7, 1.0, smoothstep(0.6, 0.4, nA.r)); smRough = 0.82 - 0.2 * worn;

#elif SM_KIND == 3
  vec4 nB = smN(vec2(0.21), vec2(0.3, 0.7)), nG = smN(vec2(0.35, 4.5), vec2(0.2, 0.9));
  float W = 0.14, row = floor(smUV.y / W), fy = smUV.y - row * W; vec3 hr = smHash(vec2(row, uSeed));
  float bx = smUV.x / 6.0 + hr.x, bi = floor(bx), fx = (bx - bi) * 6.0; vec3 h = smHash(vec2(row, bi));
  float ey = min(fy, W - fy), ex = min(fx, 6.0 - fx), vis = smFade(W, smFw.y);
  float caulk = max(mix(0.064, smLine(ey, 0.0045, smFw.y), vis), smLine(ex, 0.004, smFw.x) * vis);
  col *= 1.0 + ((h.y - 0.5) * 0.32 * vis + (nG.r - 0.5) * 0.4 * smFade(0.3, smFw.y) + (nA.r - 0.5) * 0.35 + (nB.r - 0.5) * 0.2);
  col = mix(col, vec3(dot(col, vec3(0.33))) * 1.08, 0.35 * uWear.y + 0.25 * (nB.g - 0.5)); // silvered teak
  col = mix(col, vec3(0.012), caulk * 0.75);
  vec2 bolt = vec2(ex - 0.12, fy - W * 0.5); col *= 1.0 - 0.5 * smFade(0.03, px) * (1.0 - smoothstep(0.008, 0.012, length(bolt)));
  col *= 1.0 - 0.45 * uWear.y * smoothstep(0.62, 0.88, nA.g * 0.5 + nB.r * 0.5); // oil and soot stains
  g.y += vis * 0.10 * (smoothstep(W * 0.35, W * 0.5, fy) - smoothstep(W * 0.15, 0.0, fy)); g += (h.xz - 0.5) * 0.03 * vis;
  float wet = uWet * mix(0.75, 1.0, nB.r); smRough = 0.86;

#elif SM_KIND == 4 || SM_KIND == 9
  vec4 nB = smN(vec2(0.7), vec2(0.3, 0.7));
  col *= 1.0 + (nA.r - 0.5) * 0.3 + (nB.g - 0.5) * 0.35;
  float ru = smoothstep(0.86 - 0.2 * uWear.x, 1.0 - 0.2 * uWear.x, nB.r * 0.6 + nB.g * 0.4); col = mix(col, RUST_L * 0.7, ru * 0.6);
  float wet = uWet * 0.8;
  #if SM_KIND == 4
    smMetal = 0.55 * (1.0 - ru); smRough = 0.46 + 0.3 * (nB.g - 0.5) + 0.3 * ru; smSky = 0.5;
  #else
    smRough = 0.85;
  #endif

#elif SM_KIND == 5
  vec4 nB = smN(vec2(0.6), vec2(0.3, 0.7));
  col *= 1.0 + (nA.r - 0.5) * 0.35 + (nB.r - 0.5) * 0.35;
  float wv = smFade(0.012, px); vec2 q = smUV / 0.012;
  if (wv > 0.0) { float o = mod(floor(q.x) + floor(q.y), 2.0); vec2 f = fract(q) - 0.5; g += wv * mix(vec2(f.x, 0.0), vec2(0.0, f.y), o) * 0.6; col *= 1.0 - wv * 0.3 * dot(f, f) * 2.0; }
  float hem = smLine(abs(fract(smUV.x / 1.5) - 0.5) * 1.5, 0.012, smFw.x); col *= 1.0 - 0.35 * hem;
  g += (nB.ba - 0.5) * 0.5 * smFade(0.6, px) + (nA.ba - 0.5) * 0.3;
  float wet = uWet; smRough = 0.95;

#elif SM_KIND == 6
  col *= 0.6 + 0.4 * nA.r; float wet = 0.0; smRough = 0.08; smSky = 1.0; g += (nA.ba - 0.5) * 0.02;

#elif SM_KIND == 7
  vec4 nB = smN(vec2(0.4), vec2(0.3, 0.7)), nG = smN(vec2(0.3, 3.0), vec2(0.0));
  float W = 0.24, row = floor(smUV.y / W), fy = smUV.y - row * W; vec3 h = smHash(vec2(row, floor(smUV.x / 2.4)));
  float e = min(fy, W - fy), ex = min(fract(smUV.x / 2.4), 1.0 - fract(smUV.x / 2.4)) * 2.4;
  col *= 1.0 + (h.x - 0.5) * 0.5 * smFade(W, px) + (nG.r - 0.5) * 0.35 * smFade(0.4, px) + (nB.r - 0.5) * 0.3;
  col *= 1.0 - 0.7 * mix(0.06, max(smLine(e, 0.007, smFw.y), smLine(ex, 0.008, smFw.x)), smFade(W, px));
  float wet = uWet; smRough = 0.9;

#elif SM_KIND == 8
  vec4 nB = smN(vec2(1.7), vec2(0.3, 0.7));
  float tarn = smoothstep(0.4, 0.75, nB.r); col = mix(col, vec3(0.10, 0.075, 0.035), tarn * 0.6);
  float wet = uWet * 0.5; smMetal = 0.9 - 0.4 * tarn; smRough = 0.24 + 0.35 * tarn; smSky = 1.0;
#endif

#if SM_KIND == 2 || SM_KIND == 3
  if (uLines.y > 0.0 && vSH.y > uLines.w && abs(vSH.z) < uLines.z) {
    float ax = abs(vSH.x), l = max(smLine(ax, uLines.y * 0.5, smFw.y), smLine(abs(ax - uLines.x), uLines.y * 0.5, smFw.y) * step(fract(vSH.z / 9.0), 0.66));
    col = mix(col, uLineCol * (0.75 + 0.5 * nB.r), l * up * (1.0 - 0.6 * uWear.y * smoothstep(0.45, 0.7, nB.g)));
  }
#endif
#if SM_KIND != 6
  // wet film: darker, glossy; standing water flattens relief on decks
  col *= 1.0 - 0.45 * wet * (1.0 - smMetal); smRough = mix(smRough, (SM_KIND == 0 || SM_KIND == 1 ? 0.18 : 0.34) + 0.14 * nA.g, wet * 0.85);
  smSky = max(smSky, wet * (SM_KIND == 0 || SM_KIND == 1 ? 0.8 : 0.45)); g *= 1.0 - wet * max(0.6 * up, smoothstep(0.004, 0.03, px) * 0.8); // no sparkle from sub-pixel relief under a glossy film
#endif

#if SM_KIND != 6
  // fire damage: soot creeping up in tongues, blistered paint
  if (uDamage > 0.001) {
    vec4 nD = smC(vec2(0.0113, 0.017), vec2(0.7, 0.2)), nF = smC(vec2(0.047, 0.029), vec2(0.4, 0.9)), nE = smN(vec2(0.29), vec2(0.15, 0.6));
    float f = 0.5 + (nD.r - 0.5) * 0.75 + (nF.r - 0.5) * 0.6 + (nE.r - 0.5) * 0.4, th = 0.98 - 0.85 * uDamage;
    float soot = smoothstep(th - 0.16, th + 0.14, f), blister = smoothstep(th + 0.02, th + 0.12, f) * smoothstep(0.5, 0.62, nE.g);
    col = mix(col, vec3(0.011, 0.010, 0.009) * (0.6 + nE.g), soot * (0.78 + 0.18 * nF.g));
    col = mix(col, vec3(0.10, 0.045, 0.024) * nE.r, blister * 0.5);
    smRough = mix(smRough, 0.95, soot); smMetal *= 1.0 - soot; smSky *= 1.0 - soot; g += (nE.ba - 0.5) * 0.35 * soot * smFade(0.6, px);
  }
  // torn plating
  float dark = 0.0, rim = 0.0, burn = 0.0, inner = 0.0; vec3 rad = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float r = uHoles[i].w; if (r <= 0.0) continue;
    vec3 q = vSH - uHoles[i].xyz; float d = length(q) / r; if (d > 16.0) continue;
    dark = max(dark, 1.0 - d / 16.0); inner = max(inner, 1.0 - d / 5.0);
    if (d > 3.2) continue;
    vec2 k = vec2(0.42 / r); vec4 j = textureGrad(uShipNoise, smUV * k + float(i) * 0.37, smDx * k, smDy * k);
    vec2 a = normalize(vec2(dot(q, T), dot(q, B)) + 1e-4); vec4 jj = textureLod(uShipNoise, a * 0.21 + float(i) * 0.173 + uHoles[i].xz * 0.031, 0.0);
    float e = d + (jj.g - 0.5) * 0.85 + (j.g - 0.5) * 0.45;   // torn petals by angle, ragged edge by position
    if (gl_FrontFacing && e < 0.8) discard;
    if (!gl_FrontFacing && e < 0.8 && d < 0.8) discard;
    rim = max(rim, 1.0 - smoothstep(0.0, 0.16 + smFw.x / r, e - 0.8));
    float bk = 1.0 - smoothstep(0.85, 2.5, d + (j.r - 0.5) * 1.7 + (flat_ ? 0.0 : -q.y / r * 0.22));
    burn = max(burn, bk);
    rad += normalize(q + 1e-4) * (1.0 - smoothstep(0.8, 1.35, e)) * (jj.r - 0.15);
  }
  if (dark > 0.0) {
    float wy = cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition), quench = smoothstep(-0.1, 0.7, wy + nA.r - 0.5); // the sea puts embers out
    smSpec = 1.0 - 0.9 * (gl_FrontFacing ? burn : smoothstep(0.0, 0.3, dark));
    if (!gl_FrontFacing) { // looking through the hole at the inside of the far plating
      col = mix(col, vec3(0.010, 0.008, 0.007), smoothstep(0.0, 0.3, dark) * 0.94);
      smEmis += vec3(0.9, 0.20, 0.03) * inner * inner * uEmber * quench * (0.35 + 0.65 * nA.g) * (0.75 + 0.25 * sin(uShipTime * 7.0 + vSH.z * 1.7)); smRough = 1.0; smSky = 0.0;
    } else {
      col = mix(col, vec3(0.008), burn * 0.95); smRough = mix(smRough, 0.95, burn); smSky *= 1.0 - burn; smMetal *= 1.0 - burn;
      g += vec2(dot(rad, T), dot(rad, B)) * 0.9;
      vec4 em = textureGrad(uShipNoise, smUV * 0.55 + vec2(0.0, -uShipTime * 0.045), smDx * 0.55, smDy * 0.55);
      float heat = rim * (0.35 + 1.1 * smoothstep(0.35, 0.8, em.g * 0.6 + em.r * 0.4)) * (0.82 + 0.18 * sin(uShipTime * 9.0 + smUV.x * 3.1 + smUV.y * 5.3));
      float sp = burn * smoothstep(0.84, 0.95, em.g) * 0.5; // stray sparks crawling in the soot
      smEmis += (mix(vec3(1.0, 0.10, 0.01), vec3(1.6, 0.62, 0.14), heat * heat) * heat * 4.5 + vec3(1.0, 0.16, 0.02) * sp) * uEmber * quench;
    }
  }
#endif
  col = max(col, vec3(0.0)); smGrad = T * g.x + B * g.y;
}`;

const after = (src, chunk, code) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);

function compile(s) {
  Object.assign(s.uniforms, this.userData.shipUniforms);
  s.vertexShader = after(after(s.vertexShader, 'clipping_planes_pars_vertex', VERT_PARS), 'begin_vertex', VERT_MAIN);
  let f = s.fragmentShader;
  f = after(f, 'clipping_planes_pars_fragment', FRAG_PARS);
  f = after(f, 'color_fragment', 'smShade(diffuseColor.rgb);');
  f = after(f, 'roughnessmap_fragment', 'roughnessFactor = clamp(smRough, 0.05, 1.0);');
  f = after(f, 'metalnessmap_fragment', 'metalnessFactor = smMetal;');
  f = after(f, 'normal_fragment_maps', 'normal = normalize(normal - faceDirection * (normalMatrix * smGrad));');
  f = after(f, 'lights_fragment_end', 'reflectedLight.directSpecular *= smSpec; reflectedLight.indirectSpecular *= smSpec;');
  // there is no environment map: wet paint, metal and glass mirror the analytic sky
  f = after(f, 'emissivemap_fragment', /* glsl */`totalEmissiveRadiance += smEmis;
  #ifdef ENV_GLSL
  if (smSky > 0.05) {
    vec3 sv = normalize(vViewPosition), sr = inverseTransformDirection(reflect(-sv, normal), viewMatrix);
    float fr = pow(1.0 - clamp(dot(sv, normal), 0.0, 1.0), 5.0), below_ = smoothstep(-0.25, 0.1, sr.y);
    vec3 F = mix(vec3(0.045), diffuseColor.rgb, metalnessFactor); F += (max(vec3(1.0 - roughnessFactor), F) - F) * fr;
    totalEmissiveRadiance += min(envSky(normalize(vec3(sr.x, abs(sr.y) + 0.02, sr.z))), vec3(6.0)) * F * smSky * mix(0.25, 1.0, below_) * (1.0 - 0.6 * roughnessFactor);
  }
  #endif`);
  s.fragmentShader = f;
}

const PAINT_LEVEL = 0.76; // weathered matt paint reflects less than its fresh colour chip
let counter = 0;
export function createShipMaterials(env, preset = 'rn_grey', overrides = {}) {
  const p = { ...(PAINTS[preset] || PAINTS.rn_grey), ...overrides };
  const seed = (overrides.seed ?? counter++) % 97, C = (v, d) => new THREE.Color(v ?? d), D = (v, d) => C(v, d).multiplyScalar(PAINT_LEVEL), U = value => ({ value });
  const uniforms = { uDamage: U(0), uWet: U(0), uEmber: U(1), uHoles: U(Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0))) };
  const camo = p.camo === 'dazzle' ? 1 : p.camo === 'western' ? 2 : 0, cc = p.camoColors || COMMON.camoColors, dl = p.deckLines;
  const shared = {
    ...uniforms, uShipNoise: U(getNoise()), uShipTime: env.uniforms?.uTime || U(0), uSeed: U(seed),
    uShipInv: U(new THREE.Matrix4()), uRooted: U(0),
    uBand: U(new THREE.Vector4(p.bootTop, p.bootBottom, p.hull2 == null ? 1e4 : p.hull2Y, camo)),
    uBoot: U(C(p.boot)), uAntifoul: U(C(p.antifoul)), uHull2: U(D(p.hull2, 0x808080)),
    uCamoA: U(D(cc[0])), uCamoB: U(D(cc[1])), uCamoC: U(D(cc[2] ?? cc[1])),
    uLineCol: U(C(dl?.color, 0xc8c8b4)), uLines: U(dl ? new THREE.Vector4(dl.x, dl.width, dl.halfLength ?? 1e4, dl.minY ?? -1e4) : new THREE.Vector4()),
  };
  const wear = (soot = 0) => U(new THREE.Vector4(p.rust, p.wear, p.rivets, soot)), base = wear(), funnelWear = wear(0.55);

  // Ship space for the holes, also for meshes inside turrets and other moving nodes.
  let root = null, fixed = false, frame = -1;
  const onBeforeRender = function (renderer, scene, camera, geometry, object) {
    if (!fixed && this === out.hull && object.parent && object.parent !== root) {
      if (!root) root = object.parent; else for (let q = root.parent; q; q = q.parent) if (q === object.parent) { root = q; break; }
    }
    const f = renderer.info.render.frame;
    if (root && f !== frame) { frame = f; shared.uShipInv.value.copy(root.matrixWorld).invert(); shared.uRooted.value = 1; }
  };
  const make = (name, color, extra) => {
    const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, ...extra });
    m.name = 'ship-' + name; m.defines = { ...m.defines, SM_KIND: KIND[name] };
    m.userData.shipUniforms = { ...shared, uWear: name === 'funnel' ? funnelWear : base };
    m.onBeforeCompile = compile; m.customProgramCacheKey = () => 'ship1';
    m.onBeforeRender = onBeforeRender;
    return env.patch(m) || m;
  };
  const out = {
    hull: make('hull', D(p.hull)), upper: make('upper', D(p.upper)), funnel: make('funnel', D(p.funnel ?? p.upper)), deck: make('deck', p.deck), wood: make('wood', p.wood),
    metal: make('metal', p.metal), dark: make('dark', 0x16191b), glass: make('glass', 0x141d22), canvas: make('canvas', p.canvas), cargo: make('cargo', p.cargo), brass: make('brass', 0xb08a45),
  };
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffd9a0, roughness: 0.5, metalness: 0, emissive: 0xffc070, emissiveIntensity: 0, side: THREE.DoubleSide });
  out.light = env.patch(lamp) || lamp;
  const all = Object.values(out);
  out.uniforms = uniforms;
  out.setRoot = o => { root = o; fixed = !!o; };
  out.dispose = () => { for (const m of all) m.dispose(); };
  return out;
}
