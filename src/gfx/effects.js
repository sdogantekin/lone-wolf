// Lone Wolf - effects: explosions, water columns, smoke, fire, foam, trails, star shells, rain.
// Everything is original code: no third-party shader source is used here.
//
// Four draw calls: decals on the sea, torpedo tracks, one depth-sorted particle batch, rain. The particle batch uses premultiplied
// alpha, so additive fire and alpha-blended smoke live in the same sorted draw.
// Call order per frame: env.update -> ocean.update -> effects.update (it puts fire / star shell light into unused env light slots).
import * as THREE from 'three';
import { ENV_GLSL, MAX_LIGHTS } from './env.js';

const MAX_P = 6000, MAX_EXTRA = 200, MAX_DECALS = 72, TRAILS = 10, TRAIL_PTS = 128, MAX_RAIN = 4200;
const G = 9.81, PI2 = Math.PI * 2;
const SMOKE = 0, GLOW = 1, CHUNK = 2, SPARK = 3, SPRAY = 4;
const FOAM = 0, RING = 1, OIL = 2, UGLOW = 3;

// particle fields (one flat Float32Array)
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, S0 = 8, S1 = 9, ROT = 10, ROTV = 11, KIND = 12, SEED = 13, R = 14, GR = 15, B = 16,
  ALPHA = 17, HEAT = 18, COOL = 19, DRAG = 20, GRAV = 21, RISE = 22, WIND = 23, STRETCH = 24, SEA = 25, FADEIN = 26, ER0 = 27, ER1 = 28, TRAIL = 29, POW = 30, TURB = 31, PF = 32;
const IF = 20; // floats per instance on the GPU
const DF = 28; // floats per decal

// ---- tileable 3D noise: R = cauliflower billows (inverted Worley fbm), G = fine gradient-like detail ----
function makeNoise() {
  const N = 64, data = new Uint8Array(N * N * N * 2);
  let s = 1234567; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (cells, out) => { // inverted F1 Worley, tileable
    const pts = new Float32Array(cells ** 3 * 3); for (let i = 0; i < pts.length; i++) pts[i] = rnd();
    const step = N / cells;
    for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const fx = x / step, fy = y / step, fz = z / step, cx = fx | 0, cy = fy | 0, cz = fz | 0; let m = 9;
      for (let c = cz - 1; c <= cz + 1; c++) for (let b = cy - 1; b <= cy + 1; b++) for (let a = cx - 1; a <= cx + 1; a++) {
        const j = ((((c + cells) % cells) * cells + ((b + cells) % cells)) * cells + ((a + cells) % cells)) * 3;
        const dx = a + pts[j] - fx, dy = b + pts[j + 1] - fy, dz = c + pts[j + 2] - fz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d;
      }
      out[i] = 1 - Math.min(Math.sqrt(m), 1);
    }
  };
  const value = (cells, amp, out) => {
    const v = new Float32Array(cells ** 3); for (let i = 0; i < v.length; i++) v[i] = rnd();
    const step = N / cells, sm = t => t * t * (3 - 2 * t), at = (a, b, c) => v[((c % cells) * cells + (b % cells)) * cells + (a % cells)];
    for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const fx = x / step, fy = y / step, fz = z / step, a = fx | 0, b = fy | 0, c = fz | 0, u = sm(fx - a), w = sm(fy - b), t = sm(fz - c);
      const l = (p, q, k) => p + (q - p) * k;
      out[i] += amp * l(l(l(at(a, b, c), at(a + 1, b, c), u), l(at(a, b + 1, c), at(a + 1, b + 1, c), u), w), l(l(at(a, b, c + 1), at(a + 1, b, c + 1), u), l(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), u), w), t);
    }
  };
  const M = N ** 3, w1 = new Float32Array(M), w2 = new Float32Array(M), w3 = new Float32Array(M), v = new Float32Array(M);
  layer(4, w1); layer(8, w2); layer(16, w3); value(8, 0.5, v); value(16, 0.3, v); value(32, 0.2, v);
  for (let i = 0; i < M; i++) w1[i] = w1[i] * 0.58 + w2[i] * 0.28 + w3[i] * 0.14;
  const put = (a, o) => { let lo = 9, hi = -9; for (let i = 0; i < M; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; } for (let i = 0; i < M; i++) data[i * 2 + o] = 255 * (a[i] - lo) / (hi - lo); };
  put(w1, 0); put(v, 1);
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const COMMON_V = /* glsl */`
uniform float uPx; // tan(half fov) * 2 / viewport height: world size of a pixel at 1 m
vec4 pulled(vec3 p, float pull) { // same screen position, depth moved toward the camera: hides intersections
  vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec3 v = cameraPosition - p; float d = length(v);
  vec4 c2 = projectionMatrix * viewMatrix * vec4(p + v / max(d, 1e-3) * min(pull, d * 0.6), 1.0);
  if (c.w > 0.0 && c2.w > 0.0) c.z = c2.z / c2.w * c.w;
  return c;
}
void fogTerms(vec3 p, out vec3 ins, out float tr) { ins = envFog(vec3(0.0), p); tr = clamp((envFog(vec3(1.0), p) - ins).g, 0.0, 1.0); }
void dynLight(vec3 p, out vec3 col, out vec3 dir) {
  col = vec3(0.0); dir = vec3(0.0, 1e-4, 0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    float e = dot(uLightCol[i].rgb, vec3(0.333)); if (e <= 0.0) continue;
    vec3 L = uLightPos[i] - p; float d2 = max(dot(L, L), 60.0); L = normalize(L + vec3(0.0, 1e-3, 0.0));
    float cone = uLightCol[i].a < -0.5 ? 1.0 : smoothstep(uLightCol[i].a, mix(uLightCol[i].a, 1.0, 0.4), dot(-L, uLightDir[i]));
    col += uLightCol[i].rgb * cone / d2; dir += L * e * cone / d2;
  }
  dir = normalize(dir); col = col / (1.0 + dot(col, vec3(0.333)) * 0.3);
}`;

const P_VERT = ENV_GLSL + COMMON_V + /* glsl */`
attribute vec4 iA, iB, iC, iD, iE;
varying vec2 vUv; varying vec4 vCol, vD; varying vec3 vL, vUp, vDyn, vDynL, vIns, vE; varying float vTr;
void main() {
  vec3 c = iA.xyz; float size = iA.w, kind = iD.x, alpha = iC.a;
  vec3 v = cameraPosition - c; float dist = length(v); v /= max(dist, 1e-3);
  float px = uPx * dist * (kind == 3.0 ? 0.9 : 0.6);
  if (size < px) { float k = size / px; alpha *= kind == 1.0 ? k : max(k, 0.25); size = px; }
  if (kind != 1.0) alpha *= smoothstep(0.25 * size + 0.5, size * 1.3 + 2.0, dist);
  vec3 r, u; float len = 1.0;
  if (iB.w > 0.0) {
    vec3 a = iB.xyz - v * dot(iB.xyz, v); float l = length(a);
    u = l > 0.02 ? a / l : normalize(cross(v, vec3(1.0, 0.0, 0.01))); r = cross(u, v); len = mix(1.0, iB.w, l);
  } else {
    r = normalize(cross(vec3(0.0, 1.0, 0.0), v) + vec3(1e-4, 0.0, 0.0)); u = cross(v, r);
    float cs = cos(iB.x), sn = sin(iB.x); vec3 r2 = r * cs + u * sn; u = u * cs - r * sn; r = r2;
  }
  vec3 p = c + (r * position.x + u * position.y * len) * size;
  gl_Position = alpha > 0.002 ? pulled(p, kind == 2.0 ? 0.0 : min(size * 0.45, 4.0)) : vec4(2.0, 2.0, 2.0, 1.0);
  vUv = position.xy; vCol = vec4(iC.rgb, alpha); vD = iD; vE = vec3(p.y - iE.x, iE.y, iE.z);
  mat3 toL = mat3(r, u, v); // world -> sprite space is v * M
  vL = uKeyDir * toL; vUp = vec3(0.0, 1.0, 0.0) * toL;
  vec3 dl; dynLight(c, vDyn, dl); vDynL = dl * toL;
  fogTerms(c, vIns, vTr);
}`;

const P_FRAG = ENV_GLSL + /* glsl */`
precision highp sampler3D;
uniform sampler3D uNoise;
varying vec2 vUv; varying vec4 vCol, vD; varying vec3 vL, vUp, vDyn, vDynL, vIns, vE; varying float vTr;
vec3 fire(float t) { t = max(t, 0.0); return vec3(1.0, 0.36, 0.085) * pow(vec3(t), vec3(1.6, 2.5, 3.7)) * 9.0; }
void main() {
  float r2 = dot(vUv, vUv); if (r2 >= 1.0) discard;
  float kind = vD.x, seed = vD.y, er = vD.z, heat = vD.w;
  float sea = smoothstep(-0.1, vE.z, vE.x);
  if (kind == 1.0) { // glow, additive
    float g = exp(-r2 * 7.0) * (1.0 - r2) + exp(-r2 * 60.0) * 1.5;
    gl_FragColor = vec4(vCol.rgb * g * vCol.a * vTr, 0.0); return;
  }
  if (kind == 3.0) { // spark / tracer streak
    float g = pow(1.0 - r2, 2.0);
    gl_FragColor = vec4((vCol.rgb + fire(heat)) * g * vCol.a * vTr, 0.0); return;
  }
  if (kind == 2.0) { // tumbling fragment
    float a = atan(vUv.y, vUv.x), rr = 0.62 + 0.2 * sin(a * 2.0 + seed * 40.0) + 0.16 * sin(a * 3.0 + seed * 91.0);
    float al = smoothstep(rr, rr - 0.12, sqrt(r2)) * vCol.a; if (al < 0.01) discard;
    vec3 n = normalize(vec3(sin(seed * 77.0 + vUv.x), cos(seed * 53.0), 0.7));
    vec3 c = vCol.rgb * (uKeyColor * 0.32 * max(dot(n, vL), 0.0) + uAmbient + vDyn * max(dot(n, vDynL), 0.0)) + fire(heat) * 0.6;
    gl_FragColor = vec4((c * vTr + vIns) * al, al); return;
  }
  bool spray = kind == 4.0;
  vec3 n = vec3(vUv, sqrt(1.0 - r2));
  vec3 so = vec3(seed * 7.13, seed * 3.71, seed * 5.37);
  vec3 q = n * (spray ? 0.24 : 0.215) + so + vec3(0.0, 0.0, vE.y * (spray ? 0.05 : 0.03));
  vec2 n1 = texture(uNoise, q).rg, n2 = texture(uNoise, q * 2.9 + 0.37).rg;
  float f = spray ? n1.r * 0.45 + n2.g * 0.3 + n2.r * 0.25 : n1.r * 0.68 + n2.r * 0.32;
  float shape = 1.0 - r2;
  float d = shape * (spray ? 1.15 : 1.2) + (f - 0.52) * (spray ? 2.3 : 2.6) - er - (spray ? 0.0 : 0.08);
  float a = smoothstep(0.0, spray ? 0.55 : 0.45 + 0.5 * clamp(er, 0.0, 1.0), d) * smoothstep(0.0, 0.45, shape);
  a *= vCol.a * sea; if (a < 0.003) discard;
  // relief: directional derivative of the density toward the light
  float fk = texture(uNoise, q + vL * 0.045).r;
  float rel = clamp((n1.r - fk) * 2.6, -0.55, 0.55);
  float ndl = dot(n, vL);
  float wrap = spray ? clamp(ndl * 0.32 + 0.62 + rel * 0.55, 0.0, 1.2) : clamp(ndl * 0.5 + 0.42 + rel, 0.0, 1.2);
  float thin = 1.0 - smoothstep(0.0, 0.9, d);
  float back = pow(max(-vL.z, 0.0), 3.0) * thin * (spray ? 1.6 : 0.9); // light through thin edges
  float ao = 0.4 + 0.6 * smoothstep(0.2, 0.75, f);
  float up = 0.72 + 0.28 * dot(n, vUp);
  vec3 dyn = vDyn * clamp(dot(n, vDynL) * 0.5 + 0.45 + rel * 0.4, 0.05, 1.0);
  vec3 lit = vCol.rgb * (uKeyColor * 0.32 * (wrap * ao + back) + uAmbient * up * ao + dyn * (spray ? 0.55 : 0.8));
  vec3 em = vec3(0.0);
  if (heat > 0.01) {
    float core = heat * (0.45 + 0.75 * smoothstep(0.25, 0.8, f)) * (0.72 + 0.42 * shape) - 0.1;
    em = fire(core); lit *= 1.0 - 0.7 * clamp(heat, 0.0, 1.0);
  }
  gl_FragColor = vec4(((lit + em) * vTr + vIns) * a, a);
}`;

const D_VERT = ENV_GLSL + COMMON_V + /* glsl */`
attribute vec4 dA, dB, dC; attribute vec4 dH0, dH1, dH2, dH3;
varying vec2 vUv; varying vec4 vB, vC; varying vec3 vLit, vIns, vSky, vW; varying float vTr, vR;
void main() {
  vec2 p = position.xy; float cs = cos(dA.w), sn = sin(dA.w);
  vec2 l = vec2(p.x, p.y * dC.y) * dA.z; vec2 w = dA.xy + vec2(l.x * cs - l.y * sn, l.x * sn + l.y * cs);
  vec2 g = (p * 0.5 + 0.5) * 3.0, i = min(floor(g), 2.0), f = g - i; // bilinear in the 4x4 wave heights
  vec4 r0 = i.y < 0.5 ? dH0 : i.y < 1.5 ? dH1 : dH2, r1 = i.y < 0.5 ? dH1 : i.y < 1.5 ? dH2 : dH3;
  vec2 a = i.x < 0.5 ? vec2(r0.x, r1.x) : i.x < 1.5 ? vec2(r0.y, r1.y) : vec2(r0.z, r1.z);
  vec2 b = i.x < 0.5 ? vec2(r0.y, r1.y) : i.x < 1.5 ? vec2(r0.z, r1.z) : vec2(r0.w, r1.w);
  vec2 h = mix(a, b, f.x); float k = max(1.0 - dot(p, p), 0.0);
  vec3 P = vec3(w.x, mix(h.x, h.y, f.y) + 0.06 + dC.x * k * k * (1.0 + 0.16 * sin(l.x * 0.9 + dB.y * 40.0) * sin(l.y * 1.1 + dB.y * 70.0) + 0.1 * sin(l.x * 1.9 + l.y * 1.4)), w.y);
  float dist = distance(P, cameraPosition);
  gl_Position = pulled(P, 0.8 + dist * 0.02);
  vUv = p; vB = dB; vC = dC; vR = dA.z; vW = P;
  vec3 dl; dynLight(P + vec3(0.0, 1.0, 0.0), vLit, dl); vLit *= max(dl.y, 0.12);
  vec3 bump = normalize(vec3(p.x * dC.x * k * 4.0, dA.z, p.y * dC.x * k * 4.0));
  vLit += uKeyColor * 0.32 * (0.25 + 0.75 * max(dot(bump, uKeyDir), 0.0)) + uAmbient * 0.95;
  vec3 V = normalize(P - cameraPosition); vSky = envSky(normalize(vec3(V.x, max(-V.y, 0.03) + 0.05, V.z)));
  float fr = 0.03 + 0.97 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 5.0); vSky *= fr;
  fogTerms(P, vIns, vTr);
}`;
const FOAM_GLSL = /* glsl */`
float foam(vec2 w, float s, float t) { // lacy cells + fine froth, world-space
  float a = texture(uNoise, vec3(w * 0.021, s + t * 0.010)).r, b = texture(uNoise, vec3(w * 0.077 + 0.3, s * 1.7 + t * 0.018)).r, c = texture(uNoise, vec3(w * 0.23, s + 0.5)).g;
  return a * 0.42 + b * 0.36 + c * 0.22;
}`;
const D_FRAG = ENV_GLSL + /* glsl */`
precision highp sampler3D; uniform sampler3D uNoise;
varying vec2 vUv; varying vec4 vB, vC; varying vec3 vLit, vIns, vSky, vW; varying float vTr, vR;
${FOAM_GLSL}
void main() {
  float r = length(vUv); if (r >= 1.0) discard;
  float kind = vB.x, seed = vB.y, u = vB.z, al = vB.w, t = vC.w;
  if (kind == 3.0) { float g = exp(-r * r * 5.0) * (1.0 - r); gl_FragColor = vec4(vec3(0.35, 0.95, 1.0) * g * al * vC.z * vTr, 0.0); return; }
  float f = foam(vW.xz + seed * 91.0, seed, t);
  if (kind == 2.0) { // oil: calm dark film that mirrors the sky, interference colours along the thin rim
    float e = r + (f - 0.5) * 0.9; float a = smoothstep(1.0, 0.72, e + 0.12) * al; if (a < 0.004) discard;
    float th = smoothstep(0.95, 0.15, e) * 2.2 + texture(uNoise, vec3(vW.xz * 0.012, seed)).g * 1.4;
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (th * vec3(1.0, 1.28, 1.62) + vec3(0.0, 0.1, 0.25)));
    float rim = smoothstep(0.25, 0.7, e) * smoothstep(1.0, 0.8, e);
    vec3 c = vec3(0.008, 0.007, 0.005) * vLit + vSky * mix(vec3(0.6), 0.25 + 0.7 * film, 0.12 + 0.4 * rim) + film * vLit * 0.025 * rim;
    gl_FragColor = vec4((c * vTr + vIns) * a * 0.88, a * 0.88); return;
  }
  float m;
  if (kind == 1.0) { float w = 0.10 + 0.12 * u; m = exp(-pow((r - 0.86) / w, 2.0) * 1.6) * smoothstep(1.0, 0.93, r) + 0.18 * (1.0 - u) * smoothstep(1.0, 0.2, r); m = m * (0.55 + f * 0.9); }
  else { float cover = (1.0 - r * r) * 1.25 - vC.z; m = smoothstep(0.0, 0.34, cover * 0.75 + (f - 0.62) * 1.5) * smoothstep(1.0, 0.75, r); m *= 0.55 + 0.6 * f; }
  float a = clamp(m, 0.0, 1.0) * al; if (a < 0.004) discard;
  vec3 c = mix(vec3(0.42, 0.62, 0.64), vec3(0.88, 0.92, 0.93), smoothstep(0.2, 0.75, m)) * vLit * (0.72 + 0.4 * f);
  gl_FragColor = vec4((c * vTr + vIns) * a, a);
}`;

const T_VERT = ENV_GLSL + COMMON_V + /* glsl */`
attribute vec4 aT; // side, age, strength, width
varying vec4 vT; varying vec3 vLit, vIns, vW; varying float vTr;
void main() {
  float dist = distance(position, cameraPosition); gl_Position = pulled(position + vec3(0.0, 0.08, 0.0), 0.8 + dist * 0.05);
  vT = aT; vW = position; vec3 dl; dynLight(position + vec3(0.0, 1.0, 0.0), vLit, dl); vLit *= max(dl.y, 0.12);
  vLit += uKeyColor * 0.32 * (0.25 + 0.75 * uKeyDir.y) + uAmbient * 0.95; fogTerms(position, vIns, vTr);
}`;
const T_FRAG = ENV_GLSL + /* glsl */`
precision highp sampler3D; uniform sampler3D uNoise; varying vec4 vT; varying vec3 vLit, vIns, vW; varying float vTr;
${FOAM_GLSL}
void main() {
  float s = abs(vT.x), f = foam(vW.xz * 3.4, 0.3, vT.y * 2.0), fresh = exp(-vT.y * 0.05);
  float m = smoothstep(0.0, 0.4, (1.0 - s * s) * (0.42 + 0.4 * fresh) + (f - 0.62) * 2.6);
  float a = (m * (0.3 + 0.6 * fresh) + 0.22 * (1.0 - s) * (1.0 - s)) * vT.z * smoothstep(1.0, 0.6, s); if (a < 0.004) discard;
  vec3 c = mix(vec3(0.35, 0.66, 0.68), vec3(0.9, 0.95, 0.95), m) * vLit;
  gl_FragColor = vec4((c * vTr + vIns) * a, a);
}`;

const R_VERT = ENV_GLSL + COMMON_V + /* glsl */`
attribute vec4 iR; uniform vec3 uVel, uFwd; uniform float uRainT; varying vec3 vC; varying vec2 vUv; varying float vA;
void main() {
  float S = clamp(projectionMatrix[1][1] / 2.4, 1.0, 7.0); vec3 box = vec3(44.0, 26.0, 44.0) * S, c = cameraPosition + uFwd * 20.0 * S;
  vec3 vel = uVel * (0.85 + 0.3 * iR.w), p = iR.xyz * box + vel * uRainT;
  p = mod(p - c + box * 0.5, box) - box * 0.5 + c;
  vec3 v = p - cameraPosition; float d = length(v); vec3 ax = normalize(vel), r = normalize(cross(ax, v));
  float w = max(0.0035, uPx * d * 0.7);
  vec3 q = p + r * position.x * w + ax * position.y * (0.24 + 0.012 * S);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); vUv = position.xy;
  vec3 dc, dl; dynLight(p, dc, dl);
  float fs = pow(max(dot(v / d, uKeyDir), 0.0), 8.0);
  vC = uHorizon * 0.9 + uAmbient * 0.6 + uKeyColor * (0.03 + 0.25 * fs) + dc * 0.35;
  vA = smoothstep(1.0, 5.0, d) * smoothstep(1.0, 0.7, length((p - c) / box) * 2.0) * smoothstep(-0.2, 0.3, p.y);
}`;
const R_FRAG = /* glsl */`uniform float uAmt; varying vec3 vC; varying vec2 vUv; varying float vA;
void main() { float a = (1.0 - vUv.y * vUv.y) * (1.0 - vUv.x * vUv.x) * vA * uAmt; gl_FragColor = vec4(vC * a, a); }`;

export function createEffects({ scene, env, ocean }) {
  let rs = 987654321; const rnd = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + (b - a) * rnd(), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const uNoise = { value: makeNoise() }, uPx = { value: 0.001 };
  const seaAt = (x, z) => { const h = ocean?.getHeight ? ocean.getHeight(x, z) : 0; return h === h ? h : 0; };
  const premult = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
  const mat = (vertexShader, fragmentShader, extra) => new THREE.ShaderMaterial({ ...premult, uniforms: { ...env.uniforms, uNoise, uPx, ...extra }, vertexShader, fragmentShader });
  const vp = new THREE.Vector2();
  const add = (geo, m, order) => {
    const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = false;
    o.onBeforeRender = (r, s, cam) => { const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(vp).y; uPx.value = 2 / (cam.projectionMatrix.elements[5] * h); m.uniformsNeedUpdate = true; };
    scene.add(o); return o;
  };
  const instanced = (geo, stride, max, names) => {
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * stride), stride); buf.setUsage(THREE.DynamicDrawUsage);
    names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); return buf;
  };
  const upload = (buf, floats) => { buf.clearUpdateRanges(); buf.addUpdateRange(0, floats); buf.needsUpdate = true; };
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

  // ---- particles ----
  const P = new Float32Array(MAX_P * PF); let n = 0;
  const pGeo = quad(), pBuf = instanced(pGeo, IF, MAX_P + MAX_EXTRA, ['iA', 'iB', 'iC', 'iD', 'iE']); pGeo.instanceCount = 0;
  const pMesh = add(pGeo, mat(P_VERT, P_FRAG), 30);
  const raw = new Float32Array((MAX_P + MAX_EXTRA) * IF), keys = new Uint32Array(MAX_P + MAX_EXTRA), ord = new Uint16Array(MAX_P + MAX_EXTRA), tmpO = new Uint16Array(MAX_P + MAX_EXTRA), cnt = new Uint32Array(1024);
  const wind = { x: 0, z: 0, s: 5 };

  function spawn(kind, x, y, z, vx, vy, vz, life, s0, s1) {
    let i;
    if (n < MAX_P) i = n++;
    else { let best = -1; i = 0; for (let k = 0; k < 10; k++) { const j = (rnd() * MAX_P) | 0, u = P[j * PF + AGE] / P[j * PF + LIFE]; if (u > best) { best = u; i = j; } } }
    const o = i * PF;
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = vx; P[o + 4] = vy; P[o + 5] = vz; P[o + AGE] = 0; P[o + LIFE] = life; P[o + S0] = s0; P[o + S1] = s1;
    P[o + ROT] = rnd() * PI2; P[o + ROTV] = rr(-0.15, 0.15); P[o + KIND] = kind; P[o + SEED] = rnd(); P[o + R] = P[o + GR] = P[o + B] = 0.5; P[o + ALPHA] = 1;
    P[o + HEAT] = 0; P[o + COOL] = 1; P[o + DRAG] = 1; P[o + GRAV] = 0; P[o + RISE] = 0; P[o + WIND] = 1; P[o + STRETCH] = 0; P[o + SEA] = curSea; P[o + FADEIN] = 0.05; P[o + ER0] = 0; P[o + ER1] = 0.8; P[o + TRAIL] = 0; P[o + POW] = 1; P[o + TURB] = 0;
    return o;
  }
  let curSea = 0;
  const col = (o, r, g, b, a) => { P[o + R] = r; P[o + GR] = g; P[o + B] = b; P[o + ALPHA] = a; };

  // water thrown up: white, ballistic, breaks into filaments
  function spray(x, y, z, vx, vy, vz, life, s0, s1, stretch, a, delay) {
    const o = spawn(SPRAY, x, y, z, vx, vy, vz, life, s0, s1); const w = rr(0.82, 0.95); col(o, w, w * 1.01, w * 1.02, a);
    P[o + DRAG] = 0.12; P[o + GRAV] = G; P[o + WIND] = 0.5; P[o + STRETCH] = stretch; P[o + AGE] = -(delay || 0); P[o + ER0] = 0.0; P[o + ER1] = 1.25; P[o + FADEIN] = 0.08; P[o + POW] = 0.6; return o;
  }
  function mist(x, y, z, vx, vy, vz, life, s0, s1, a, delay) {
    const o = spawn(SPRAY, x, y, z, vx, vy, vz, life, s0, s1); col(o, 0.86, 0.88, 0.9, a); P[o + DRAG] = 0.8; P[o + WIND] = 0.85; P[o + RISE] = -0.5; P[o + AGE] = -(delay || 0); P[o + FADEIN] = 0.9; P[o + ER0] = 0.15; P[o + ER1] = 0.75; P[o + POW] = 1.2; return o;
  }
  function smoke(x, y, z, vx, vy, vz, life, s0, s1, shade, a, rise, delay) {
    const o = spawn(SMOKE, x, y, z, vx, vy, vz, life, s0, s1); col(o, shade, shade * 0.97, shade * 0.93, a); P[o + RISE] = rise; P[o + DRAG] = 1.1; P[o + AGE] = -(delay || 0); P[o + TURB] = 0.8; P[o + ER0] = 0.05; P[o + ER1] = 0.85; return o;
  }
  function flash(x, y, z, size, life, r, g, b, k) { const o = spawn(GLOW, x, y, z, 0, 0, 0, life, size, size * 1.25); col(o, r, g, b, k); P[o + DRAG] = 0; P[o + WIND] = 0; P[o + FADEIN] = 0; P[o + POW] = 2.2; return o; }
  function spark(x, y, z, v, up, life, size) {
    const a = rnd() * PI2, e = rr(0.1, 1), h = Math.sqrt(1 - e * e * 0.8) * v; const o = spawn(SPARK, x, y, z, Math.cos(a) * h, e * v * up, Math.sin(a) * h, life, size, size * 0.6);
    col(o, 0, 0, 0, 1); P[o + HEAT] = rr(0.9, 1.35); P[o + COOL] = 0.5 / life; P[o + DRAG] = 0.55; P[o + GRAV] = G; P[o + STRETCH] = 7; P[o + WIND] = 0.4; P[o + POW] = 1.4; return o;
  }
  function chunk(x, y, z, v, size, trail) {
    const a = rnd() * PI2, e = rr(0.45, 1), h = Math.sqrt(1 - e * e) * v + 2; const o = spawn(CHUNK, x, y, z, Math.cos(a) * h, e * v, Math.sin(a) * h, 14, size, size);
    const s = rr(0.03, 0.12); col(o, s, s * 0.95, s * 0.9, 1); P[o + DRAG] = 0.06; P[o + GRAV] = G; P[o + ROTV] = rr(-9, 9); P[o + WIND] = 0.1; P[o + TRAIL] = trail; P[o + HEAT] = trail ? 0.9 : 0; P[o + COOL] = 0.8; P[o + FADEIN] = 0; P[o + POW] = 0.01; return o;
  }

  // ---- decals on the water ----
  const D = Array.from({ length: MAX_DECALS }, () => ({ on: false, kind: 0, x: 0, z: 0, r0: 1, r1: 1, rot: 0, seed: 0, age: 0, life: 1, a: 1, bump: 0, bumpT: 1, st: 1, br: 1, er0: 0, er1: 1, grow: 3, fade: 1, drift: 0, hAge: 9, h: new Float32Array(16) }));
  const dGeo = new THREE.InstancedBufferGeometry(); { const g = new THREE.PlaneGeometry(2, 2, 12, 12); dGeo.setAttribute('position', g.attributes.position); dGeo.setIndex(g.index); }
  const dBuf = instanced(dGeo, DF, MAX_DECALS, ['dA', 'dB', 'dC', 'dH0', 'dH1', 'dH2', 'dH3']); dGeo.instanceCount = 0;
  const dMesh = add(dGeo, mat(D_VERT, D_FRAG), 10);
  function decal(kind, x, z, r0, r1, life, a) {
    let d = null, best = -1; for (const c of D) { if (!c.on) { d = c; break; } const u = c.age / c.life; if (u > best) { best = u; d = c; } }
    d.on = true; d.kind = kind; d.x = x; d.z = z; d.r0 = r0; d.r1 = r1; d.life = life; d.a = a; d.age = 0; d.rot = rnd() * PI2; d.seed = rnd(); d.bump = 0; d.bumpT = 1; d.st = 1; d.br = 1; d.er0 = -0.12; d.er1 = 0.9; d.grow = 3; d.fade = 0.15; d.drift = 0; d.hAge = 9; return d;
  }

  // ---- torpedo tracks ----
  const T = Array.from({ length: TRAILS }, () => ({ on: false, live: false, id: 0, str: 1, steam: true, head: 0, count: 0, px: new Float32Array(TRAIL_PTS), pz: new Float32Array(TRAIL_PTS), age: new Float32Array(TRAIL_PTS) }));
  const tGeo = new THREE.BufferGeometry(), tPos = new THREE.BufferAttribute(new Float32Array(TRAILS * TRAIL_PTS * 6), 3), tAt = new THREE.BufferAttribute(new Float32Array(TRAILS * TRAIL_PTS * 8), 4);
  tPos.setUsage(THREE.DynamicDrawUsage); tAt.setUsage(THREE.DynamicDrawUsage); tGeo.setAttribute('position', tPos); tGeo.setAttribute('aT', tAt);
  const tIdx = new THREE.BufferAttribute(new Uint16Array(TRAILS * TRAIL_PTS * 6), 1); tIdx.setUsage(THREE.DynamicDrawUsage); tGeo.setIndex(tIdx); tGeo.setDrawRange(0, 0);
  const tMesh = add(tGeo, mat(T_VERT, T_FRAG), 11);

  // ---- rain ----
  const rGeo = quad(); { const a = new Float32Array(MAX_RAIN * 4); for (let i = 0; i < a.length; i++) a[i] = rnd(); rGeo.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); }
  const rU = { uVel: { value: new THREE.Vector3(0, -9, 0) }, uFwd: { value: new THREE.Vector3(0, 0, -1) }, uRainT: { value: 0 }, uAmt: { value: 0 } };
  const rMesh = add(rGeo, mat(R_VERT, R_FRAG, rU), 40); rMesh.visible = false;

  // ---- emitters ----
  const emitters = [], shells = [], stars = [], lights = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, w: 0 })); let nLights = 0;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), cam = new THREE.Vector3(0, 10, 0), fwd = new THREE.Vector3(0, 0, -1);
  const light = (x, y, z, r, g, b, i) => { if (nLights >= lights.length) return; const l = lights[nLights++]; l.x = x; l.y = y; l.z = z; l.r = r * i; l.g = g * i; l.b = b * i; l.w = i / Math.max((x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2, 900) + i * 1e-6; };

  let extra = 0;
  function writeExtra(kind, x, y, z, size, ax, ay, az, st, r, g, b, a, heat) {
    if (extra >= MAX_EXTRA) return; const o = (MAX_P + extra++) * IF;
    raw[o] = x; raw[o + 1] = y; raw[o + 2] = z; raw[o + 3] = size; raw[o + 4] = ax; raw[o + 5] = ay; raw[o + 6] = az; raw[o + 7] = st; raw[o + 8] = r; raw[o + 9] = g; raw[o + 10] = b; raw[o + 11] = a;
    raw[o + 12] = kind; raw[o + 13] = 0.5; raw[o + 14] = 0; raw[o + 15] = heat; raw[o + 16] = -1000; raw[o + 17] = 0; raw[o + 18] = 1; raw[o + 19] = 0;
  }

  const FX = {
    // fireball + dark smoke + fragments. scale 1 = torpedo warhead / heavy shell above water; 4 = magazine or ammunition cargo
    explosion(pos, scale = 1) {
      const s = scale, x = pos.x, y = pos.y, z = pos.z, q = Math.sqrt(s), big = s >= 2; curSea = seaAt(x, z);
      flash(x, y + 2 * s, z, 34 * s, 0.22 * q, 1, 0.72, 0.42, 9); flash(x, y + 2 * s, z, 75 * s, 0.7 * q, 1, 0.42, 0.14, 0.9);
      v.set(x, y + 5 * s, z); env.addFlash(v, 0xffa860, 16000 * s * q, 0.5 + 0.5 * q); if (big) { v.y += 40; env.addFlash(v, 0xff7a30, 40000 * s, 9); }
      const N = Math.round(20 + 11 * s);
      for (let i = 0; i < N; i++) { // rolling fire that cools into black smoke
        const a = rnd() * PI2, e = rr(-0.1, 1), h = Math.sqrt(1 - e * e), sp = rr(7, 24) * s ** 0.7;
        const o = smoke(x + Math.cos(a) * h * 1.5 * s, y + rnd() * 2 * s, z + Math.sin(a) * h * 1.5 * s, Math.cos(a) * h * sp, e * sp * 1.25 + 3, Math.sin(a) * h * sp, rr(5, 10) * q, rr(1.4, 2.6) * s, rr(5.5, 9.5) * s, rr(0.025, 0.06), 0.95, rr(3, 6) * q);
        P[o + DRAG] = rr(1.6, 2.4) / q; P[o + HEAT] = rr(1.15, 1.5); P[o + COOL] = rr(0.9, 1.8) / q; P[o + ROTV] = rr(-0.6, 0.6); P[o + FADEIN] = 0.02; P[o + ER1] = 1.0;
      }
      for (let i = 0; i < 14 + 5 * s; i++) { // smoke that lingers and drifts away
        const a = rnd() * PI2, sp = rr(1, 7) * q;
        smoke(x + Math.cos(a) * 3 * s, y + rnd() * 5 * s, z + Math.sin(a) * 3 * s, Math.cos(a) * sp, rr(5, 15) * q, Math.sin(a) * sp, rr(14, 28) * q, rr(2.5, 4) * s, rr(12, 19) * s, rr(0.035, 0.09), 0.7, rr(1.5, 4) * q, rr(0.2, 1.4) * q);
      }
      for (let i = 0; i < 26 + 16 * s; i++) spark(x, y + s, z, rr(18, 52) * q, 1, rr(0.8, 2.6) * q, rr(0.12, 0.3) * q);
      FX.debris(pos, s);
      if (big) { // mushroom: burning stem feeding a cap that rolls outward
        const k = s / 4;
        for (let i = 0; i < 46 * k; i++) {
          const a = rnd() * PI2, d = rr(0, 1.5), sp = rr(8, 27) * k; const o = smoke(x + Math.cos(a) * 8 * k, y + rr(0, 12) * k, z + Math.sin(a) * 8 * k, Math.cos(a) * sp, rr(48, 74) * Math.sqrt(k) * (1 - d * 0.12), Math.sin(a) * sp, rr(24, 42), rr(7, 11) * k, rr(27, 42) * k, rr(0.03, 0.07), 0.93, rr(3.5, 6), d);
          P[o + DRAG] = rr(0.5, 0.66); P[o + HEAT] = rr(1.2, 1.55); P[o + COOL] = rr(0.3, 0.55); P[o + ROTV] = rr(-0.35, 0.35); P[o + WIND] = 0.7;
        }
        for (let i = 0; i < 40 * k; i++) {
          const a = rnd() * PI2, d = rr(0.3, 5); const o = smoke(x + Math.cos(a) * 7 * k, y + rr(0, 4), z + Math.sin(a) * 7 * k, Math.cos(a) * rr(1, 6), rr(14, 44) * k, Math.sin(a) * rr(1, 6), rr(20, 34), rr(6, 9) * k, rr(16, 26) * k, rr(0.03, 0.06), 0.9, rr(4, 8), d);
          P[o + DRAG] = 0.55; P[o + HEAT] = rr(0.9, 1.3) * (1 - d * 0.12); P[o + COOL] = rr(0.45, 0.8); P[o + WIND] = 0.7;
        }
        for (let i = 0; i < 34 * k; i++) { // the wreck keeps feeding the stem
          const a = rnd() * PI2, d = rr(3, 16); const o = smoke(x + Math.cos(a) * 6 * k, y + rr(0, 4), z + Math.sin(a) * 6 * k, Math.cos(a) * 2, rr(10, 20), Math.sin(a) * 2, rr(22, 36), rr(4, 7) * k, rr(15, 24) * k, rr(0.03, 0.06), 0.85, rr(4, 7), d);
          P[o + DRAG] = 0.5; P[o + HEAT] = Math.max(1.25 - d * 0.05, 0.5); P[o + COOL] = 0.8;
        }
        const d = decal(RING, x, z, 8 * s, 75 * s, 2.6, 0.75); d.grow = 2; d.st = 1;
      }
    },
    // torpedo hit / mine: 60-80 m at scale 1, collapses into spray and mist
    waterColumn(pos, scale = 1) {
      const s = scale, x = pos.x, z = pos.z, y = curSea = seaAt(pos.x, pos.z), q = Math.sqrt(s), V = 41 * q;
      for (let i = 0; i < 84; i++) { // core
        const f = Math.pow(rnd(), 0.75), a = rnd() * PI2, sp = rr(0, 1) * (6.8 - 4 * f) * q, r = rr(0, 3.8) * s;
        const o = spray(x + Math.cos(a) * r, y + rr(-1, 1.5), z + Math.sin(a) * r, Math.cos(a) * sp, V * (0.22 + 0.78 * f) * rr(0.93, 1.05), Math.sin(a) * sp, rr(5.5, 9) * q, rr(2, 3.4) * s, rr(7, 11.5) * s, rr(1.6, 2.5), 0.95, rr(0, 0.35)); P[o + ER0] = -0.35;
      }
      for (let i = 0; i < 40; i++) { // plumes that spike out of the crown
        const a = rnd() * PI2, f = rr(0.55, 1.12), sp = rr(2, 13) * q; spray(x + Math.cos(a) * 2 * s, y + 1, z + Math.sin(a) * 2 * s, Math.cos(a) * sp, V * f, Math.sin(a) * sp, rr(4, 7) * q, rr(0.8, 1.4) * s, rr(2.6, 4.6) * s, rr(3.5, 6), 0.9, rr(0, 0.2));
      }
      for (let i = 0; i < 34; i++) { // skirt
        const a = rnd() * PI2, sp = rr(9, 22) * q; spray(x + Math.cos(a) * 4 * s, y, z + Math.sin(a) * 4 * s, Math.cos(a) * sp, rr(6, 17) * q, Math.sin(a) * sp, rr(2.4, 4.2) * q, rr(1.6, 2.6) * s, rr(5, 8) * s, 1.7, 0.85, rr(0, 0.15));
      }
      for (let i = 0; i < 16; i++) { // hanging mist, then the base surge when the column falls back
        const a = rnd() * PI2, k = rr(0.1, 0.75); mist(x + Math.cos(a) * 6 * s, y + 70 * s * k, z + Math.sin(a) * 6 * s, Math.cos(a) * 2, -4, Math.sin(a) * 2, rr(9, 15) * q, 7 * s, rr(15, 24) * s, 0.36, rr(2, 4.5) * q);
        if (i < 13) mist(x + Math.cos(a) * 7 * s, y + 3 * s, z + Math.sin(a) * 7 * s, Math.cos(a) * rr(8, 14) * q, 2, Math.sin(a) * rr(8, 14) * q, rr(7, 13) * q, 5 * s, rr(12, 18) * s, 0.5, rr(3.5, 6) * q);
      }
      const d = decal(RING, x, z, 6 * s, 95 * s, 1.7, 0.6); d.grow = 2.2; const f = decal(FOAM, x, z, 9 * s, 36 * s, 55, 0.95); f.grow = 6;
    },
    // everything a torpedo hit needs, timed together. pos: impact point at the waterline of the hull
    torpedoHit(pos, scale = 1) {
      FX.waterColumn(pos, scale); v2.set(pos.x, Math.max(pos.y, 0) + 9 * scale, pos.z); FX.explosion(v2, scale); v2.y += 6; env.addFlash(v2, 0xffa060, 3600 * scale, 3.5);
      for (let i = 0; i < 16; i++) { const a = rnd() * PI2, o = smoke(pos.x + Math.cos(a) * 4 * scale, 5 * scale, pos.z + Math.sin(a) * 4 * scale, Math.cos(a) * 4, rr(12, 30), Math.sin(a) * 4, rr(16, 26), 4 * scale, rr(15, 22) * scale, rr(0.04, 0.09), 0.72, rr(2, 5), rr(0.1, 3)); P[o + DRAG] = 0.7; }
    },
    // shell splash: thin and tall. scale 1 = 88-127 mm (about 28 m); 2.5 = battleship calibre
    splash(pos, scale = 1) {
      const s = scale, x = pos.x, z = pos.z, y = curSea = seaAt(x, z), q = Math.sqrt(s), V = 24 * q, N = s < 0.35 ? 7 : 26;
      for (let i = 0; i < N; i++) { const f = Math.pow(i / N, 0.8), a = rnd() * PI2, sp = rr(0, 1.6) * q; const o = spray(x, y + rnd(), z, Math.cos(a) * sp, V * (0.2 + 0.8 * f), Math.sin(a) * sp, rr(2.8, 4.4) * q, rr(0.5, 0.9) * s, rr(1.7, 2.9) * s, rr(2.6, 4.2), 0.95, rr(0, 0.08)); P[o + ER0] = -0.3; }
      for (let i = 0; i < N * 0.5; i++) { const a = rnd() * PI2, sp = rr(3, 8) * q; spray(x, y, z, Math.cos(a) * sp, rr(4, 12) * q, Math.sin(a) * sp, rr(1.4, 2.4) * q, 0.5 * s, rr(1.4, 2.4) * s, 2, 0.8, 0); }
      if (s >= 0.35) { for (let i = 0; i < 4; i++) mist(x + rr(-2, 2) * s, y + rr(2, 14) * s, z + rr(-2, 2) * s, 0, 0, 0, rr(4, 7) * q, 2 * s, rr(5, 8) * s, 0.35, rr(1, 2) * q); decal(RING, x, z, 1.5 * s, 16 * s, 1.4, 0.5); }
      decal(FOAM, x, z, 1.8 * s, 7 * s, 14 * q, 0.85);
    },
    muzzleFlash(pos, dir, scale = 1) {
      const s = scale, x = pos.x, y = pos.y, z = pos.z; v2.copy(dir).normalize(); const dx = v2.x, dy = v2.y, dz = v2.z; curSea = seaAt(x, z);
      flash(x + dx * 2 * s, y + dy * 2 * s, z + dz * 2 * s, 10 * s, 0.09, 1, 0.7, 0.38, 3); flash(x, y, z, 26 * s, 0.28, 1, 0.45, 0.16, 0.8);
      v.set(x + dx * 3 * s, y + dy * 3 * s + 1, z + dz * 3 * s); env.addFlash(v, 0xffb468, 1500 * s * s, 0.22);
      for (let i = 0; i < 9; i++) { const f = rr(0.2, 1); const o = smoke(x + dx * f * s, y + dy * f * s, z + dz * f * s, dx * 55 * f * s + rr(-3, 3), dy * 55 * f * s + rr(-3, 3), dz * 55 * f * s + rr(-3, 3), rr(0.16, 0.34), 0.7 * s, rr(1.6, 2.8) * s, 0.2, 0.95, 0); P[o + HEAT] = 1.6; P[o + COOL] = 3; P[o + DRAG] = 9; P[o + STRETCH] = 2; P[o + FADEIN] = 0; }
      for (let i = 0; i < 18; i++) { const f = rr(0.15, 1), j = 3.5 * s; const o = smoke(x + dx * f * 1.5 * s, y + dy * f * 1.5 * s, z + dz * f * 1.5 * s, dx * 34 * f * s + rr(-j, j), dy * 34 * f * s + rr(-j, j), dz * 34 * f * s + rr(-j, j), rr(2.5, 6), 0.7 * s, rr(2.6, 5) * s, rr(0.35, 0.55), 0.55, 0.6, 0.02); P[o + DRAG] = 3.6; P[o + HEAT] = 0.7; P[o + COOL] = 9; P[o + ER1] = 1.0; }
      for (let i = 0; i < 8; i++) { const o = spark(x, y, z, 6, 1, 0.5, 0.05 * s); P[o + VX] += dx * 60; P[o + VY] += dy * 60; P[o + VZ] += dz * 60; }
      if (y - curSea < 9 * s) { const d = decal(RING, x + dx * 6 * s, z + dz * 6 * s, 3 * s, 13 * s, 0.7, 0.22); d.grow = 2; }
    },
    // pos.y = -depth. Shallow: dome then column. Below about 60 m only a boil.
    depthChargeBlast(pos, scale = 1) {
      const dep = Math.max(-pos.y, 1), s = scale, x = pos.x, z = pos.z, y = curSea = seaAt(x, z), k = clamp(1.12 - dep / 62, 0, 1), delay = 0.12 + dep * 0.011, b = Math.exp(-dep / 26);
      const g = decal(UGLOW, x, z, (12 + dep * 0.7) * s, (17 + dep * 0.8) * s, 0.55, 1); g.br = 7 * b; g.fade = 0; v.set(x, y + 3, z); env.addFlash(v, 0x9fe8ff, 2500 * b * s, 0.3);
      const ring = decal(RING, x, z, 8 * s, (50 + dep * 0.5) * s, 1.1, 0.5 * (0.25 + 0.75 * b)); ring.grow = 1.6;
      const dome = decal(FOAM, x, z, 8 * s, (19 + dep * 0.12) * s, 1.6 + dep * 0.012, 0.95); dome.bump = (1 + 5.5 * k) * s; dome.bumpT = 0.75; dome.er0 = -1.2; dome.er1 = 0.6; dome.grow = 5;
      for (let i = 0; i < 30 * k; i++) { const a = rnd() * PI2, r = Math.sqrt(rnd()) * 10 * s; spray(x + Math.cos(a) * r, y + 3.5 * k * s * (1 - r / (12 * s)), z + Math.sin(a) * r, Math.cos(a) * 3, rr(5, 11), Math.sin(a) * 3, rr(0.8, 1.5), 0.5 * s, rr(1.5, 2.8) * s, 2, 0.8, rr(0.1, 0.3)); }
      const f = decal(FOAM, x, z, 10 * s, (24 + dep * 0.13) * s, 45, 0.5 + 0.42 * k); f.er0 = -0.3 * (0.4 + k); f.grow = 5;
      const q = Math.sqrt(s), V = (9 + 21 * k) * q, N = Math.round(12 + 62 * k), W = (3.5 + dep * 0.09) * s;
      if (k > 0.02) for (let i = 0; i < N; i++) {
        const f2 = rnd(), a = rnd() * PI2, r = Math.sqrt(rnd()) * W * 1.5, out = r / W * rr(1.5, 5) * q;
        const o = spray(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * out, V * (0.25 + 0.75 * f2) * (1.1 - 0.45 * r / (W * 1.5)), Math.sin(a) * out, rr(3.2, 5.6) * q, rr(1.4, 2.6) * s, rr(4.5, 8.5) * s, rr(1.5, 3), 0.92, delay + rr(0, 0.35)); P[o + ER0] = -0.25;
      }
      for (let i = 0; i < 22 * k; i++) { const a = rnd() * PI2, sp = rr(3, 10) * q; spray(x + Math.cos(a) * W, y, z + Math.sin(a) * W, Math.cos(a) * sp, V * rr(0.7, 1.15), Math.sin(a) * sp, rr(3, 4.5) * q, 0.7 * s, rr(2, 3.4) * s, rr(3.5, 6), 0.85, delay + rr(0, 0.2)); }
      for (let i = 0; i < 3 + 11 * k; i++) { const a = rnd() * PI2; mist(x + Math.cos(a) * W, y + rr(2, 5 + 14 * k), z + Math.sin(a) * W, Math.cos(a) * 5, 1, Math.sin(a) * 5, rr(5, 10), 4 * s, rr(9, 15) * s, 0.15 + 0.3 * k, delay + rr(0.8, 2.6)); }
      boil(x, z, (5 + dep * 0.1) * s, delay + 0.5, 3.5, 12);
    },
    starShell(pos) {
      if (stars.length >= 8) stars.shift(); stars.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, life: 42, puff: 0, seed: rnd() * 9 }); curSea = 0;
      flash(pos.x, pos.y, pos.z, 40, 0.4, 1, 0.9, 0.75, 4); for (let i = 0; i < 6; i++) smoke(pos.x, pos.y, pos.z, rr(-5, 5), rr(-4, 5), rr(-5, 5), rr(7, 12), 2, rr(6, 9), 0.5, 0.5, 0);
    },
    oilSlick(x, z, scale = 1, { burning = false } = {}) {
      const d = decal(OIL, x, z, 9 * scale, 62 * scale, 420, 1); d.grow = 5; d.st = rr(0.55, 0.8); d.rot = Math.atan2(wind.z, wind.x); d.fade = 6;
      if (burning) for (let i = 0; i < 4; i++) { const a = rnd() * PI2, r = rr(2, 17) * scale; emitters.push({ type: 'fire', obj: null, lx: x + Math.cos(a) * r, ly: 0, lz: z + Math.sin(a) * r, s: rr(0.6, 1.1) * scale, acc: rnd(), acc2: rnd(), t: 0, life: rr(70, 140), px: NaN, py: 0, pz: 0, seed: rnd() * 99, on: true, oil: true }); }
    },
    debris(pos, scale = 1) {
      const q = Math.sqrt(scale); curSea = seaAt(pos.x, pos.z);
      for (let i = 0; i < 16 + 9 * scale; i++) chunk(pos.x, pos.y + 1, pos.z, rr(12, 38) * q, rr(0.15, 0.75) * q, 0);
      for (let i = 0; i < 4 + 2 * scale; i++) chunk(pos.x, pos.y + 1, pos.z, rr(24, 42) * q, rr(0.4, 0.8) * q, 0.5 + 0.5 * q);
    },
    // air and wreckage coming up where a ship went down
    bubbles(pos, scale = 1) {
      const x = pos.x, z = pos.z; curSea = seaAt(x, z); const f = decal(FOAM, x, z, 7 * scale, 21 * scale, 26, 0.85); f.er0 = -0.2; f.bump = 0.5; f.bumpT = 6; boil(x, z, 11 * scale, 0, 7, 20);
    },
    // sheet of water thrown by a bow or a wave hitting the casing
    spray(pos, dir, scale = 1) {
      const s = scale; curSea = seaAt(pos.x, pos.z) - 1; for (let i = 0; i < 9; i++) { const k = rr(0.5, 1.1), o = spray(pos.x + rr(-1, 1) * s, pos.y, pos.z + rr(-1, 1) * s, dir.x * k + rr(-1.5, 1.5), dir.y * k + rr(0, 2), dir.z * k + rr(-1.5, 1.5), rr(0.9, 1.8), 0.4 * s, rr(1.3, 2.6) * s, 1.6, 0.55, rr(0, 0.12)); P[o + WIND] = 0.8; P[o + DRAG] = 0.7; }
    },
    fire(object3D, localPos, scale = 1) {
      const e = { type: 'fire', obj: object3D, lx: localPos.x, ly: localPos.y, lz: localPos.z, s: scale, acc: rnd(), acc2: rnd(), t: 0, life: Infinity, px: NaN, py: 0, pz: 0, seed: rnd() * 99, on: true, oil: false }; emitters.push(e);
      return { setScale(s) { e.s = s; }, stop() { e.on = false; } };
    },
    smokeStack(object3D, localPos, { rate = 1, color = 0x2a2826, size = 1 } = {}) {
      const c = new THREE.Color(color), e = { type: 'stack', obj: object3D, lx: localPos.x, ly: localPos.y, lz: localPos.z, s: size, rate, r: c.r, g: c.g, b: c.b, acc: rnd(), acc2: 0, t: 0, life: Infinity, px: NaN, py: 0, pz: 0, seed: rnd() * 99, on: true, oil: false }; emitters.push(e);
      return { setRate(r) { e.rate = r; }, setSize(s) { e.s = s; }, stop() { e.on = false; } };
    },
    torpedoTrail({ steam = true } = {}) {
      let t = null, best = -1; for (const c of T) { if (!c.on) { t = c; break; } if (!c.live) { const a = c.count ? c.age[(c.head - 1 + TRAIL_PTS) % TRAIL_PTS] : 1e9; if (a > best) { best = a; t = c; } } }
      if (!t) return { push() {}, stop() {} };
      t.on = t.live = true; t.head = 0; t.count = 0; t.steam = steam; t.str = steam ? 0.9 : 0.085; const id = ++t.id;
      return {
        push(x, z) {
          if (t.id !== id || !t.live) return; const L = (t.head - 1 + TRAIL_PTS) % TRAIL_PTS;
          if (t.count > 1) { const p = (t.head - 2 + TRAIL_PTS) % TRAIL_PTS; if ((x - t.px[p]) ** 2 + (z - t.pz[p]) ** 2 < 100) { t.px[L] = x; t.pz[L] = z; t.age[L] = 0; return; } }
          t.px[t.head] = x; t.pz[t.head] = z; t.age[t.head] = 0; t.head = (t.head + 1) % TRAIL_PTS; if (t.count < TRAIL_PTS) t.count++;
        },
        stop() { if (t.id === id) t.live = false; },
      };
    },
    shell(from) {
      const e = { x: from.x, y: from.y, z: from.z, dx: 0, dy: 0, dz: 0, on: true }; shells.push(e);
      return { set(p) { const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, l = Math.hypot(dx, dy, dz); if (l > 1e-3) { e.dx = dx / l; e.dy = dy / l; e.dz = dz / l; } e.x = p.x; e.y = p.y; e.z = p.z; }, stop() { e.on = false; } };
    },
    rain(amount) { rU.uAmt.value = clamp(amount, 0, 1) * 0.36; rGeo.instanceCount = Math.round(MAX_RAIN * Math.sqrt(clamp(amount, 0, 1))); rMesh.visible = amount > 0.01; },
    clear() {
      n = extra = 0; for (const e of emitters) e.on = false; for (const e of shells) e.on = false; emitters.length = shells.length = stars.length = 0;
      for (const d of D) d.on = false; for (const t of T) { t.on = t.live = false; t.id++; } pGeo.instanceCount = dGeo.instanceCount = 0; tGeo.setDrawRange(0, 0); FX.rain(0);
    },
    dispose() { FX.clear(); for (const m of [pMesh, dMesh, tMesh, rMesh]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } uNoise.value.dispose(); },
    get stats() { return { trailIndices: tGeo.drawRange.count, particles: n, drawn: pGeo.instanceCount, decals: dGeo.instanceCount, emitters: emitters.length }; },
    update,
  };
  function boil(x, z, R0, delay, dur, count) { for (let i = 0; i < count; i++) { const a = rnd() * PI2, r = Math.sqrt(rnd()) * R0; spray(x + Math.cos(a) * r, curSea, z + Math.sin(a) * r, rr(-1, 1), rr(3, 6.5), rr(-1, 1), rr(1, 1.8), 0.6, rr(1.8, 3.4), 1.3, 0.7, delay + rnd() * dur); } }

  function emit(e, dt) {
    if (e.obj) { e.obj.updateWorldMatrix(true, false); v.set(e.lx, e.ly, e.lz).applyMatrix4(e.obj.matrixWorld); } else { v.set(e.lx, seaAt(e.lx, e.lz), e.lz); }
    if (e.px !== e.px) { e.px = v.x; e.py = v.y; e.pz = v.z; }
    const dx = v.x - e.px, dy = v.y - e.py, dz = v.z - e.pz, evx = dt > 0 ? clamp(dx / dt, -20, 20) : 0, evz = dt > 0 ? clamp(dz / dt, -20, 20) : 0;
    const dist = Math.hypot(v.x - cam.x, v.z - cam.z), lod = dist > 5000 ? 0.45 : dist > 2500 ? 0.7 : 1, sea = curSea = seaAt(v.x, v.z);
    e.t += dt; let s = e.s; if (e.oil) s *= clamp(e.t / 4, 0, 1) * clamp((e.life - e.t) / 15, 0, 1);
    const drowned = v.y < sea - 0.8 && !e.oil;
    if (e.type === 'fire' && s > 0.02 && !drowned) {
      const fl = 0.8 + 0.2 * Math.sin(e.t * 11 + e.seed) * Math.sin(e.t * 7.3 + e.seed * 2), q = Math.sqrt(s);
      light(v.x, v.y + 3 * s + 1.5, v.z, 1, 0.42, 0.13, 420 * s * fl); writeExtra(GLOW, v.x, v.y + 2 * s, v.z, 15 * s, 0, 0, 0, 0, 1, 0.34, 0.09, 0.32 * fl, 0);
      e.acc += dt * 20 * lod; // flames
      for (; e.acc >= 1; e.acc--) {
        const f = rnd(), a = rnd() * PI2, r = Math.sqrt(rnd()) * 1.9 * s, o = smoke(e.px + dx * f + Math.cos(a) * r, e.py + dy * f + rr(-0.2, 0.5) * s, e.pz + dz * f + Math.sin(a) * r, evx * 0.6, rr(2, 5) * q, evz * 0.6, rr(0.8, 1.6) * q, rr(1.1, 1.8) * s, rr(2.1, 3.7) * s, 0.04, 0.9, rr(5, 9) * q);
        P[o + HEAT] = rr(1.0, 1.35); P[o + COOL] = 0.85 / q; P[o + ER0] = 0.12; P[o + ER1] = 1.1; P[o + STRETCH] = 1.5; P[o + FADEIN] = 0.12; P[o + WIND] = 0.45; P[o + AGE] = (1 - f) * dt; P[o + TURB] = 1.5;
      }
      e.acc2 += dt * 3.2 * lod; // rolling smoke column
      for (; e.acc2 >= 1; e.acc2--) {
        const f = rnd(), a = rnd() * PI2, r = rnd() * 1.4 * s, o = smoke(e.px + dx * f + Math.cos(a) * r, e.py + dy * f + rr(1.5, 3) * s, e.pz + dz * f + Math.sin(a) * r, evx * 0.4, rr(6, 9) * q, evz * 0.4, rr(38, 62) * Math.min(q, 1.4), rr(1.7, 2.4) * s, rr(19, 32) * Math.pow(s, 0.8) / Math.sqrt(lod), rr(0.022, 0.05), 0.92, rr(2.8, 4.6) * q);
        P[o + HEAT] = 0.85; P[o + COOL] = 0.9; P[o + DRAG] = 0.45; P[o + FADEIN] = 0.5; P[o + ER1] = 0.95; P[o + AGE] = (1 - f) * dt; P[o + POW] = 1.3; P[o + TURB] = 1.3;
      }
      e.sp = (e.sp || 0) + dt * 3 * s * lod; for (; e.sp >= 1; e.sp--) { const o = spark(v.x, v.y + s, v.z, rr(3, 7), 1.6, rr(1, 2.6), 0.07); P[o + GRAV] = -1; P[o + WIND] = 1; P[o + STRETCH] = 2; P[o + TURB] = 4; }
    } else if (e.type === 'stack' && e.rate > 0.01 && !drowned) {
      e.acc += dt * 4.6 * lod * clamp(e.rate, 0.4, 1.6);
      for (; e.acc >= 1; e.acc--) {
        const f = rnd(), o = smoke(e.px + dx * f, e.py + dy * f, e.pz + dz * f, evx * 0.8, rr(3, 5), evz * 0.8, rr(15, 26), rr(0.8, 1.1) * s, rr(8, 14) * s / Math.sqrt(lod), 0, clamp(0.55 * e.rate, 0.06, 0.8), rr(0.6, 1.5));
        const k = rr(0.85, 1.15); P[o + R] = e.r * k; P[o + GR] = e.g * k; P[o + B] = e.b * k; P[o + DRAG] = 0.8; P[o + FADEIN] = 0.15; P[o + AGE] = (1 - f) * dt; P[o + POW] = 1.5; P[o + ER1] = 0.9;
      }
    } else if (drowned && e.type === 'fire' && v.y > sea - 12) { // quenched: steam and boiling water
      e.acc += dt * 3 * lod; for (; e.acc >= 1; e.acc--) { const o = mist(v.x + rr(-3, 3) * s, sea + 1, v.z + rr(-3, 3) * s, 0, 5, 0, rr(4, 8), 1.5 * s, rr(7, 11) * s, 0.4, 0); P[o + RISE] = 2; }
    }
    e.px = v.x; e.py = v.y; e.pz = v.z;
  }

  function step(dt) {
    for (let i = n - 1; i >= 0; i--) {
      const o = i * PF; const age0 = P[o + AGE], age = P[o + AGE] = age0 + dt; if (age < 0) continue;
      const h = age0 < 0 ? age : dt; // time really flown in this step
      if (age >= P[o + LIFE]) { n--; if (i !== n) P.copyWithin(o, n * PF, (n + 1) * PF); continue; }
      const kd = 1 - Math.exp(-P[o + DRAG] * h), w = P[o + WIND], tb = P[o + TURB], sd = P[o + SEED] * 60;
      let tx = wind.x * w, tz = wind.z * w, ty = P[o + RISE];
      if (P[o + KIND] === SMOKE) { const sh = clamp((P[o + Y] - P[o + SEA]) / 45, 0, 1); tx *= 0.7 + 0.6 * sh; tz *= 0.7 + 0.6 * sh; ty *= 1 - 0.55 * age / P[o + LIFE]; }
      if (tb) { tx += Math.sin(age * 0.7 + sd) * tb; tz += Math.cos(age * 0.6 + sd * 1.7) * tb; ty += Math.sin(age * 0.9 + sd * 2.3) * tb * 0.5; }
      const gy = P[o + GRAV] * h, vy0 = P[o + VY]; P[o + VX] += (tx - P[o + VX]) * kd; P[o + VZ] += (tz - P[o + VZ]) * kd; P[o + VY] += (ty - vy0) * kd - gy;
      P[o] += P[o + VX] * h; P[o + 1] += (vy0 + P[o + VY]) * 0.5 * h; P[o + 2] += P[o + VZ] * h; P[o + ROT] += P[o + ROTV] * h;
      if (P[o + TRAIL] > 0 && age < 3.2 && rnd() < h * 40) { const s = P[o + TRAIL], k = rnd(); curSea = P[o + SEA]; const q = smoke(P[o] - P[o + VX] * h * k, P[o + 1] - P[o + VY] * h * k, P[o + 2] - P[o + VZ] * h * k, P[o + VX] * 0.08, P[o + VY] * 0.08, P[o + VZ] * 0.08, rr(2.5, 5), 0.5 * s, rr(2, 3.4) * s, 0.09, 0.6 * (1 - age / 3.6), 0.4); P[q + HEAT] = Math.max(1.1 - age * 0.7, 0); P[q + COOL] = 3; }
      const kind = P[o + KIND]; // things that fall into the sea
      if (P[o + GRAV] > 0 && P[o + VY] < 0 && P[o + 1] < P[o + SEA] - (kind === SPRAY ? P[o + S1] * 0.6 : 0)) {
        if (kind === CHUNK && P[o + S0] > 0.42) { const x = P[o], z = P[o + 2]; curSea = P[o + SEA]; const s = P[o + S0]; for (let k = 0; k < 4; k++) spray(x, curSea, z, rr(-1.5, 1.5), rr(6, 13) * s, rr(-1.5, 1.5), rr(1.2, 2), 0.4 * s, rr(1.4, 2.4) * s, 2.6, 0.9, 0); }
        P[o + AGE] = P[o + LIFE];
      }
    }
  }

  function update(dt, camera) {
    const c = env.conditions, wd = (c.windDir || 0) * Math.PI / 180, ws = 2.5 + 11 * (c.seaState ?? 0.3); wind.x = Math.sin(wd) * ws; wind.z = -Math.cos(wd) * ws; wind.s = ws; // windDir: compass direction it blows toward
    if (camera) { camera.updateMatrixWorld(); cam.setFromMatrixPosition(camera.matrixWorld); const e = camera.matrixWorld.elements; fwd.set(-e[8], -e[9], -e[10]).normalize(); }
    nLights = 0; extra = 0; dt = Math.min(dt, 1);
    if (dt > 0) { const k = Math.ceil(dt / 0.12); for (let i = 0; i < k; i++) step(dt / k); }
    for (let i = emitters.length - 1; i >= 0; i--) { const e = emitters[i]; if (!e.on || e.t > e.life) { emitters[i] = emitters[emitters.length - 1]; emitters.pop(); } else emit(e, dt); }
    for (let i = shells.length - 1; i >= 0; i--) { const e = shells[i]; if (!e.on) { shells[i] = shells[shells.length - 1]; shells.pop(); continue; }
      writeExtra(SPARK, e.x - e.dx * 3, e.y - e.dy * 3, e.z - e.dz * 3, 0.3, e.dx, e.dy, e.dz, 11, 9, 3.6, 1.1, 1, 0); writeExtra(GLOW, e.x, e.y, e.z, 2.2, 0, 0, 0, 0, 1, 0.45, 0.16, 1.6, 0); }
    for (let i = stars.length - 1; i >= 0; i--) {
      const e = stars[i]; e.t += dt; e.y -= 4.4 * dt; e.x += wind.x * 0.35 * dt; e.z += wind.z * 0.35 * dt; if (e.t > e.life || e.y < 1) { stars.splice(i, 1); continue; }
      const f = clamp(e.t / 0.8, 0, 1) * clamp((e.life - e.t) / 5, 0, 1) * (0.93 + 0.07 * Math.sin(e.t * 23 + e.seed) * Math.sin(e.t * 9.1)), sw = Math.sin(e.t * 1.1 + e.seed) * 1.6;
      light(e.x + sw, e.y, e.z, 1, 0.93, 0.78, 110000 * f);
      writeExtra(GLOW, e.x + sw, e.y, e.z, 5, 0, 0, 0, 0, 1, 0.95, 0.85, 30 * f, 0); writeExtra(GLOW, e.x + sw, e.y, e.z, 38, 0, 0, 0, 0, 1, 0.86, 0.66, 0.5 * f, 0); writeExtra(CHUNK, e.x + sw * 0.4, e.y + 7, e.z, 1.7, 1.57, 0, 0, 0, 0.55, 0.52, 0.45, 0.9, 0);
      e.puff += dt * 2.6; for (; e.puff >= 1; e.puff--) { curSea = 0; const o = smoke(e.x + sw, e.y + 3 + rnd() * 2, e.z, wind.x * 0.4, 1.4, wind.z * 0.4, rr(8, 14), 0.8, rr(4, 7), 0.6, 0.42, 0.8); P[o + FADEIN] = 0.6; }
    }
    placeLights(); writeParticles(camera); writeDecals(dt); writeTrails(dt);
    rU.uRainT.value = (rU.uRainT.value + dt) % 2000; rU.uVel.value.set(wind.x * 0.55, -9.2, wind.z * 0.55); rU.uFwd.value.copy(fwd);
  }

  function placeLights() { // strongest first, into slots env left dark
    const u = env.uniforms, C = u.uLightCol.value;
    for (let s = MAX_LIGHTS - 1; s >= 0 && nLights > 0; s--) {
      const c = C[s]; if (c.x + c.y + c.z > 0) continue; let b = 0; for (let i = 1; i < nLights; i++) if (lights[i].w > lights[b].w) b = i;
      const l = lights[b]; u.uLightPos.value[s].set(l.x, l.y, l.z); c.set(l.r, l.g, l.b, -1); lights[b] = lights[--nLights]; lights[nLights] = l;
    }
  }

  function writeParticles(camera) {
    const th = camera?.isPerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1) : 1, tc = Math.hypot(th, th * (camera?.aspect || 1.8)), sec = Math.sqrt(1 + tc * tc); let m = 0;
    for (let i = 0; i < n; i++) {
      const p = i * PF, age = P[p + AGE]; if (age < 0) continue; const u = age / P[p + LIFE]; if (u >= 1) continue;
      const size = P[p + S0] + (P[p + S1] - P[p + S0]) * (1 - Math.exp(-2.6 * u)) * 1.0803, x = P[p], y = P[p + 1], z = P[p + 2];
      const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d2 = dx * dx + dy * dy + dz * dz, al = dx * fwd.x + dy * fwd.y + dz * fwd.z, ext = size * Math.max(P[p + STRETCH], 1) * sec;
      if (al < -ext || Math.sqrt(Math.max(d2 - al * al, 0)) > Math.max(al, 0) * tc + ext) continue;
      const fi = P[p + FADEIN], a = P[p + ALPHA] * (age < fi ? age / fi : 1) * Math.pow(1 - u, P[p + POW]); if (a < 0.004) continue;
      const o = i * IF, st = P[p + STRETCH]; raw[o] = x; raw[o + 1] = y; raw[o + 2] = z; raw[o + 3] = size;
      if (st > 0) { const vx = P[p + VX], vy = P[p + VY], vz = P[p + VZ], l = Math.hypot(vx, vy, vz) || 1; raw[o + 4] = vx / l; raw[o + 5] = vy / l; raw[o + 6] = vz / l; raw[o + 7] = 1 + (st - 1) * Math.min(l / 9, 1); } else { raw[o + 4] = P[p + ROT]; raw[o + 5] = raw[o + 6] = raw[o + 7] = 0; }
      raw[o + 8] = P[p + R]; raw[o + 9] = P[p + GR]; raw[o + 10] = P[p + B]; raw[o + 11] = a; raw[o + 12] = P[p + KIND]; raw[o + 13] = P[p + SEED]; raw[o + 14] = P[p + ER0] + (P[p + ER1] - P[p + ER0]) * u;
      raw[o + 15] = P[p + HEAT] > 0 ? P[p + HEAT] * Math.exp(-P[p + COOL] * age) : 0; raw[o + 16] = P[p + SEA]; raw[o + 17] = age; raw[o + 18] = clamp(size * 0.45, 0.15, 5); raw[o + 19] = 0;
      keys[i] = 1048575 - Math.min(Math.sqrt(d2) * 40, 1048575); ord[m++] = i;
    }
    for (let i = 0; i < extra; i++) { const j = MAX_P + i, o = j * IF; keys[j] = 1048575 - Math.min(Math.hypot(raw[o] - cam.x, raw[o + 1] - cam.y, raw[o + 2] - cam.z) * 40, 1048575); ord[m++] = j; }
    let a = ord, b = tmpO; // two-pass radix sort, far to near
    for (let sh = 0; sh < 20; sh += 10) { cnt.fill(0); for (let i = 0; i < m; i++) cnt[(keys[a[i]] >>> sh) & 1023]++; let s = 0; for (let i = 0; i < 1024; i++) { const t = cnt[i]; cnt[i] = s; s += t; } for (let i = 0; i < m; i++) { const j = a[i]; b[cnt[(keys[j] >>> sh) & 1023]++] = j; } const t = a; a = b; b = t; }
    const out = pBuf.array; for (let i = 0, o = 0; i < m; i++) { const s = a[i] * IF; for (let k = 0; k < IF; k++) out[o++] = raw[s + k]; }
    pGeo.instanceCount = m; pMesh.visible = m > 0; if (m) upload(pBuf, m * IF);
  }

  function writeDecals(dt) {
    const out = dBuf.array; let m = 0;
    for (let pass = 0; pass < 2; pass++) for (const d of D) { // oil under foam
      if (!d.on || (d.kind === OIL) !== (pass === 0)) continue; d.age += dt; if (d.age >= d.life) { d.on = false; continue; }
      const u = d.age / d.life, r = d.r0 + (d.r1 - d.r0) * (1 - Math.exp(-d.grow * u)) / (1 - Math.exp(-d.grow)), dist = Math.hypot(d.x - cam.x, d.z - cam.z), cs = Math.cos(d.rot), sn = Math.sin(d.rot);
      if ((d.x - cam.x) * fwd.x + (d.z - cam.z) * fwd.z < -r - 50) continue;
      d.hAge += dt; if (dist < 1500 || d.hAge > 0.12) { d.hAge = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const px = (i / 1.5 - 1) * r, pz = (j / 1.5 - 1) * r * d.st; d.h[j * 4 + i] = seaAt(d.x + px * cs - pz * sn, d.z + px * sn + pz * cs); } }
      const o = m++ * DF, bu = d.age / d.bumpT; out[o] = d.x; out[o + 1] = d.z; out[o + 2] = r; out[o + 3] = d.rot; out[o + 4] = d.kind; out[o + 5] = d.seed; out[o + 6] = u;
      out[o + 7] = d.a * (d.fade > 0 ? Math.min(d.age / d.fade, 1) : 1) * (d.kind === FOAM || d.kind === OIL ? Math.min((1 - u) * 3, 1) : (1 - u) * (1 - u)); out[o + 8] = bu < 1 ? d.bump * Math.sin(bu * Math.PI) : 0; out[o + 9] = d.st;
      out[o + 10] = d.kind === UGLOW ? d.br : d.er0 + (d.er1 - d.er0) * Math.sqrt(u); out[o + 11] = d.age; for (let k = 0; k < 16; k++) out[o + 12 + k] = d.h[k];
    }
    dGeo.instanceCount = m; dMesh.visible = m > 0; if (m) upload(dBuf, m * DF);
  }

  function writeTrails(dt) {
    const pa = tPos.array, at = tAt.array, ix = tIdx.array; let nv = 0, ni = 0;
    for (const t of T) {
      if (!t.on) continue; const life = t.steam ? 75 : 30; let alive = t.live; const first = nv;
      for (let k = 0; k < t.count; k++) {
        const i = (t.head - t.count + k + TRAIL_PTS * 2) % TRAIL_PTS; t.age[i] += dt; const age = t.age[i]; if (age < life) alive = true; else continue;
        const a = k > 0 ? (i - 1 + TRAIL_PTS) % TRAIL_PTS : i, b = k < t.count - 1 ? (i + 1) % TRAIL_PTS : i, x = t.px[i], z = t.pz[i]; let dx = t.px[b] - t.px[a], dz = t.pz[b] - t.pz[a]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const w = 0.7 + 4.2 * (1 - Math.exp(-age * 0.05)), y = seaAt(x, z), str = t.str * Math.min((1 - age / life) * 1.6, 1) * (t.count === TRAIL_PTS ? Math.min(k / 12, 1) : 1);
        for (let s = -1; s <= 1; s += 2) { const o = nv * 3, q = nv * 4; pa[o] = x - dz * w * s; pa[o + 1] = y; pa[o + 2] = z + dx * w * s; at[q] = s; at[q + 1] = age; at[q + 2] = str; at[q + 3] = w; nv++; }
        if (nv - first >= 4) { ix[ni++] = nv - 4; ix[ni++] = nv - 3; ix[ni++] = nv - 2; ix[ni++] = nv - 3; ix[ni++] = nv - 1; ix[ni++] = nv - 2; }
      }
      if (!alive) t.on = false;
    }
    tGeo.setDrawRange(0, ni); tMesh.visible = ni > 0; if (!ni) return;
    for (const [a, c] of [[tPos, nv * 3], [tAt, nv * 4], [tIdx, ni]]) { a.clearUpdateRanges(); a.addUpdateRange(0, c); a.needsUpdate = true; }
  }
  FX.rain(env.conditions.rain || 0);
  return FX;
}
