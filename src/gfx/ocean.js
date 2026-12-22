// Ocean: displaced Gerstner swell on a view-oriented polar grid, animated detail-wave tile, ship wakes, foam.
//
// Credits (code really used here):
// - Detail wave octaves (exp(sin(x)-1) waves with position drag): afl_ext, "Very fast procedural ocean",
//   https://www.shadertoy.com/view/MdXyzX - MIT License.
// The mean-Fresnel fit for a rough sea follows Bruneton, Neyret & Holzschuch, "Real-time Realistic Ocean Lighting" (2010), a published formula.
//
// getHeight/getNormal reproduce the swell of the vertex shader (same waves, phases and distance fade). Ship wakes are visual only.
import * as THREE from 'three';
import { ENV_GLSL, MAX_LIGHTS } from './env.js';

const N = 14;               // swell components
const G = 9.81, TAU = Math.PI * 2;
const SLOTS = 24, ROWS = 52; // wake ribbons: ships x trail points
const NEARSHIPS = 8;        // ships with hull mask + mirror image
const TILE = 32;            // detail tile size in metres
const NEAR_HALF = 220, FAR_R0 = 120, FAR_R1 = 9000;

const QUALITY = {
  low: { cols: 200, rings: 0.55, tile: 256, waves: 14, near: 512, far: [512, 256], aniso: 2, layers: 2 },
  medium: { cols: 300, rings: 0.7, tile: 384, waves: 18, near: 640, far: [768, 320], aniso: 4, layers: 3 },
  high: { cols: 400, rings: 0.85, tile: 512, waves: 22, near: 768, far: [1024, 384], aniso: 6, layers: 3 },
};

const prng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

const FULLSCREEN = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Tileable animated detail waves: rg = slope, b = |slope|^2 (mip chain keeps the variance -> roughness), a = height
const TILE_FRAG = /* glsl */`
uniform vec4 uD[36]; uniform int uDN; varying vec2 vUv;
void main(){
  vec2 p = vUv * ${TILE.toFixed(1)}, s = vec2(0.0); float h = 0.0;
  for (int i = 0; i < 36; i++) { if (i >= uDN) break;
    vec4 w = uD[i]; float x = dot(w.xy, p) + w.w;
    float e = exp(sin(x) - 1.0), d = e * cos(x);
    s += w.xy * (w.z * d); h += w.z * (e - 0.466);
    p -= w.xy * inversesqrt(dot(w.xy, w.xy)) * (d * w.z * 0.13);
  }
  gl_FragColor = vec4(s, dot(s, s), h);
}`;

// Tileable static noise: r = lacy foam, g = smooth fbm, b = fine bubbles, a = streaky noise
const NOISE_FRAG = /* glsl */`
varying vec2 vUv;
vec2 h2(vec2 p, float n){ p = mod(p, n); p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))) + n; return fract(sin(p) * 43758.5453); }
float vn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i,n).x, h2(i+vec2(1,0),n).x, f.x), mix(h2(i+vec2(0,1),n).x, h2(i+vec2(1,1),n).x, f.x), f.y); }
float fbm(vec2 u, float n){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(u * n, n); n *= 2.0; a *= 0.5; } return s / 0.97; }
vec2 wor(vec2 u, float n){ u *= n; vec2 i = floor(u), f = fract(u); float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + h2(i + g, n) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(vec2(a, b)); }
void main(){
  vec2 u = vUv, q = u + 0.035 * (vec2(fbm(u, 6.0), fbm(u + 0.37, 6.0)) - 0.5) * 2.0;
  vec2 a = wor(q, 9.0), b = wor(q + 0.21, 21.0), c = wor(q + 0.63, 47.0);
  float lace = (1.0 - smoothstep(0.0, 0.32, a.y - a.x)) * 0.45 + (1.0 - smoothstep(0.0, 0.36, b.y - b.x)) * 0.33 + (1.0 - smoothstep(0.0, 0.4, c.y - c.x)) * 0.22;
  float f = fbm(u, 5.0);
  float foam = clamp(lace * 0.75 + (f - 0.5) * 1.5 + 0.22, 0.0, 1.0);
  gl_FragColor = vec4(foam, f, 1.0 - smoothstep(0.05, 0.6, c.x), fbm(u + 0.5, 12.0));
}`;

// Wake ribbons. rgba = foam, height, dh/dx, dh/dz (world space)
const WAKE_VERT = /* glsl */`
precision highp sampler2D;
uniform sampler2D uTrail; uniform float uNow; uniform int uPolar; uniform vec4 uNear; uniform vec4 uFar;
attribute vec2 aGrid; // lateral -1..1, row
varying float vLat, vDe, vAge, vSpd; varying vec2 vFwd, vXZ; flat varying vec4 vShip;
vec4 T(int r){ return texelFetch(uTrail, ivec2(r, gl_InstanceID), 0); }
void main(){
  vec4 a = T(0), b = T(1); // x,z,fx,fz  |  length, beam, speed, strength
  float L = b.x, B = b.y; int row = int(aGrid.y + 0.5);
  vec2 f = a.zw, p; float de, age = 0.0, v = b.z;
  if (b.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (row == 0) { p = a.xy + f * (L * 0.5 + B * 0.35 + 1.0); de = -B * 0.35 - 1.0; }
  else if (row <= 3) { float t = float(row - 1) * 0.5; p = a.xy + f * L * (0.5 - t); de = L * t; }
  else {
    int j = row - 2; vec4 q = T(j); vec4 q0 = j > 2 ? T(j - 1) : vec4(a.xy, 0.0, 0.0), q1 = T(min(j + 1, ${ROWS - 1}));
    p = q.xy; v = q.z; age = max(uNow - q.w, 0.0);
    if (distance(p, a.xy) < L * 0.5) { p = a.xy - f * L * 0.5; de = L; age = L * 0.5 / max(v, 0.5); }
    else { de = max(L, L * 0.5 + v * age); vec2 g = q0.xy - q1.xy; if (dot(g, g) > 0.01) f = normalize(g); }
  }
  float W = B * 1.1 + 3.0 + clamp(de, 0.0, 3.2 * L) * 0.44;
  vec2 r = vec2(-f.y, f.x); // starboard
  p += r * aGrid.x * W;
  vLat = aGrid.x * W; vDe = de; vAge = age; vSpd = v; vFwd = f; vXZ = p; vShip = vec4(L, B, b.w, float(gl_InstanceID));
  if (uPolar == 0) gl_Position = vec4((p - uNear.xy) / uNear.z, 0.0, 1.0);
  else { vec2 d = p - uFar.xy; float rr = max(length(d), 1.0), th = atan(d.x, -d.y) - uFar.z; th = mod(th + 3.14159265, 6.2831853) - 3.14159265;
    gl_Position = vec4(th / uFar.w, log(rr / ${FAR_R0.toFixed(1)}) / ${Math.log(FAR_R1 / FAR_R0).toFixed(5)} * 2.0 - 1.0, 0.0, 1.0); }
}`;
const WAKE_FRAG = /* glsl */`
uniform float uNow; uniform int uPolar; uniform vec4 uFar; uniform vec2 uRes;
varying float vLat, vDe, vAge, vSpd; varying vec2 vFwd, vXZ; flat varying vec4 vShip;
float hullHalf(float u, float B){ return B * 0.5 * pow(clamp(u / 0.3, 0.0, 1.0), 0.65) * mix(1.0, 0.72, smoothstep(0.78, 1.0, u)); }
float armY(float de, float L, float B){ return hullHalf(min(de / L, 0.5), B) + max(de - 0.02 * L, 0.0) * 0.23; }
float H(float de, float y, float v, float L, float B, float keep){
  y = abs(y); float d = max(de, 0.0), k0 = 9.81 / max(v * v, 1.0);
  float A = min(0.014 * v * v, 1.9) * sqrt(min(B / 12.0, 1.3));
  float w = 0.8 + B * 0.09 + d * 0.07, q = (y - armY(de, L, B)) / w;
  float h = A * exp(-q * q) * exp(-d / (0.45 * L)) * smoothstep(-B * 0.35 - 1.0, 0.03 * L, de);
  float hw = hullHalf(clamp(d / L, 0.0, 1.0), B);
  h -= A * 0.4 * exp(-pow((d - 0.45 * L) / (0.25 * L), 2.0)) * exp(-max(y - hw, 0.0) / (B * 0.4 + 0.5)); // trough amidships
  float far = sqrt(L / (d + L)) * smoothstep(0.1 * L, 0.8 * L, d);
  float cusp = (y - 0.3536 * d) / (0.055 * d + B * 0.4), wedge = 1.0 - smoothstep(0.28 * d, 0.36 * d + B * 0.3, y);
  far *= 1.0 - smoothstep(1.8 * L, 3.1 * L, d);
  h += keep * A * far * (0.55 * cos(k0 * (1.225 * d + 0.866 * y)) * exp(-cusp * cusp) + 0.16 * cos(k0 * d) * wedge * exp(-d / (6.0 * L)));
  return h;
}
void main(){
  if (uPolar == 1) { // reject triangles that straddle the polar cut
    vec2 c = gl_FragCoord.xy / uRes; float r = ${FAR_R0.toFixed(1)} * exp(c.y * ${Math.log(FAR_R1 / FAR_R0).toFixed(5)}), th = uFar.z + (c.x * 2.0 - 1.0) * uFar.w;
    if (distance(uFar.xy + r * vec2(sin(th), -cos(th)), vXZ) > r * 0.25) discard;
  }
  float L = vShip.x, B = vShip.y, v = vSpd, y = abs(vLat), d = max(vDe, 0.0), u = d / L;
  float k0 = 9.81 / max(v * v, 1.0), keep = exp(-pow(fwidth(d + y) * k0 * 0.45, 2.0));
  float life = exp(-vAge / (50.0 + L * 0.35)) * (1.0 - smoothstep(0.8, 1.0, vAge * max(v, 1.0) / (float(${ROWS - 4}) * clamp(L / 6.0, 2.0, 20.0))));
  float vf = smoothstep(0.8, 8.0, v), hw = hullHalf(clamp(u, 0.0, 1.0), B), on = step(0.0, vDe) * (1.0 - smoothstep(1.0, 1.02, u));
  // contact line along the hull (present even at anchor)
  float foam = on * exp(-max(y - hw, 0.0) / (0.25 + 0.012 * B + 0.16 * v * smoothstep(0.02, 0.5, u))) * (0.36 + 0.52 * vf);
  // bow sheet and diverging arm
  float wa = 0.5 + B * 0.05 + d * 0.035, q = (y - armY(vDe, L, B)) / wa;
  float arm = exp(-q * q) * exp(-d / (L * 0.95)) * smoothstep(-B * 0.2, 0.02 * L, vDe);
  foam += arm * vf * 1.15;
  float cusp = (y - 0.33 * d) / (0.03 * d + B * 0.25);
  foam += exp(-cusp * cusp) * vf * 0.42 * smoothstep(0.3, 1.0, u) * exp(-d / (2.2 * L)) * (1.0 - smoothstep(2.2, 3.1, u)) * mix(0.6, 0.6 + 0.6 * cos(k0 * (1.225 * d + 0.866 * y)), keep);
  // turbulent stern wash
  float back = max(vDe - L, 0.0), ww = B * 0.40 + sqrt(back) * 0.42, s = y / ww;
  float wash = smoothstep(0.97, 1.03, u) * exp(-pow(s, 4.0)) * (0.62 + 0.5 * s * s) * (0.55 * exp(-vAge / 9.0) + 0.62) * smoothstep(0.4, 6.0, v);
  foam += wash * life * 1.1;
  float h0 = H(vDe, vLat, v, L, B, keep);
  vec2 X = dFdx(vXZ), Y = dFdy(vXZ); float dt = X.x * Y.y - X.y * Y.x, hx = dFdx(h0), hy = dFdy(h0); // slope in world space from the map's own pixel grid
  vec2 g = clamp(vec2(hx * Y.y - hy * X.y, hy * X.x - hx * Y.x) / (abs(dt) < 1e-6 ? 1e-6 : dt), -0.8, 0.8);
  float amp = vShip.z * life * (1.0 - smoothstep(0.85, 1.0, y / (B * 1.1 + 3.0 + min(d, 3.2 * L) * 0.44)));
  gl_FragColor = vec4(foam * vShip.z, h0 * amp, g * amp);
}`;

const COMMON = /* glsl */`
precision highp sampler2D;
uniform vec4 uW[${N}];      // kx, kz, amplitude, phase
uniform vec4 uWF[${N}];     // fade start, fade end, 1/k, -
uniform float uChop;
uniform vec4 uSector;       // apex x, z, yaw, half span
uniform vec3 uCam;
uniform sampler2D uNearT, uFarT; uniform vec4 uNear, uFar;
uniform int uShipN; uniform vec4 uShipA[${NEARSHIPS}], uShipB[${NEARSHIPS}], uShipC[${NEARSHIPS}];
vec4 wakeAt(vec2 xz){
  vec2 q = (xz - uNear.xy) / uNear.z; float m = max(abs(q.x), abs(q.y)), t = smoothstep(0.75, 0.97, m); vec4 c = vec4(0.0);
  if (t < 1.0) c = textureLod(uNearT, q * 0.5 + 0.5, 0.0) * (1.0 - t);
  if (t > 0.0) { vec2 d = xz - uFar.xy; float r = max(length(d), 1.0), th = atan(d.x, -d.y) - uFar.z; th = mod(th + 3.14159265, 6.2831853) - 3.14159265;
    c += textureLod(uFarT, vec2(th / uFar.w * 0.5 + 0.5, log(r / ${FAR_R0.toFixed(1)}) / ${Math.log(FAR_R1 / FAR_R0).toFixed(5)}), 0.0) * t * (1.0 - smoothstep(7000.0, 8800.0, r)); }
  return c;
}
// ship i: signed distance-like value outside the inner hull outline (m) and the level the water may not exceed there
vec2 hullMask(int i, vec2 xz){
  vec4 a = uShipA[i], b = uShipB[i]; vec2 d = xz - a.xy; if (dot(d, d) > b.x * b.x * 0.36) return vec2(9.0, 0.0); vec4 c = uShipC[i]; float s = dot(d, a.zw), y = dot(d, vec2(-a.w, a.z));
  float u = clamp(0.5 - s / b.x, 0.0, 1.0), hw = b.y * b.z * pow(clamp(u / 0.3, 0.0, 1.0), 0.65) * mix(1.0, 0.75, smoothstep(0.8, 1.0, u));
  return vec2(max(abs(y) - hw, abs(s) - b.x * 0.5), c.x + c.y * s + c.z * y + c.w);
}
`;

const VERT = ENV_GLSL + COMMON + /* glsl */`
varying vec2 vP; varying vec3 vW3; varying float vH;
void main(){
  float r = position.x, th = uSector.z + position.z * uSector.w;
  vec2 p = uSector.xy + r * vec2(sin(th), -cos(th)); float d = distance(p, uCam.xz);
  vec3 o = vec3(0.0);
  for (int i = 0; i < ${N}; i++) { vec4 w = uW[i]; vec4 f = uWF[i]; float a = w.z * (1.0 - smoothstep(f.x, f.y, d)); if (a <= 0.0) continue;
    float ph = dot(w.xy, p) + w.w; o += vec3(-w.xy * (f.z * uChop * a * sin(ph)), a * cos(ph)).xzy; }
  vec3 wp = vec3(p.x + o.x, o.y, p.y + o.z);
  vH = o.y;
  wp.y += wakeAt(wp.xz).g;
  for (int i = 0; i < uShipN; i++) { vec2 m = hullMask(i, wp.xz); if (m.x < 3.0) wp.y = mix(min(wp.y, m.y), wp.y, smoothstep(0.0, 3.0, m.x)); }
  vP = p; vW3 = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (gl_Position.w > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); // reach past the far plane
}`;

const FRAG = ENV_GLSL + COMMON + /* glsl */`
varying vec2 vP; varying vec3 vW3; varying float vH;
uniform sampler2D uTileT, uNoiseT, uDepthT; uniform vec4 uDepthBox; // cx, cz, half, on
uniform vec3 uDeep, uShallow; uniform vec2 uWind; uniform float uSea, uHs, uMss, uMssG, uCapT, uCapW, uRain, uUnder, uSkyMax;
vec2 rot(vec2 v, float a){ float s = sin(a), c = cos(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// slope layer: tile scaled by k and turned by a from the wind; returns world slope, variance lost to filtering, height
vec2 gDx, gDy; // footprint on the water
vec4 layer(vec2 p, float ang, float k, float vary){
  vec2 ax = rot(uWind, ang), ay = vec2(-ax.y, ax.x); float q = 1.0 / (${TILE.toFixed(1)} * k); vec2 uv = vec2(dot(p, ax), dot(p, ay)) * q;
  vec2 gx = vec2(dot(gDx, ax), dot(gDx, ay)) * q, gy = vec2(dot(gDy, ax), dot(gDy, ay)) * q; vec4 t;
  if (vary < 0.0) t = textureGrad(uTileT, uv, gx, gy);
  else { // two noise-selected offsets hide the tiling
    float i = floor(vary), f = smoothstep(0.25, 0.75, vary - i); vec2 o1 = sin(vec2(3.0, 7.0) * i) * 0.5, o2 = sin(vec2(3.0, 7.0) * (i + 1.0)) * 0.5;
    if (f <= 0.0) t = textureGrad(uTileT, uv + o1, gx, gy); else if (f >= 1.0) t = textureGrad(uTileT, uv + o2, gx, gy);
    else { t = mix(textureGrad(uTileT, uv + o1, gx, gy), textureGrad(uTileT, uv + o2, gx, gy), f); t.xy *= 1.0 / sqrt(1.0 - 2.0 * f * (1.0 - f)); }
  }
  return vec4(ax * t.x + ay * t.y, max(t.z - dot(t.xy, t.xy), 0.0), t.w);
}
// reflected radiance of a small light with irradiance E from direction Lg
float glint(vec3 V, vec3 Lg, vec2 slope, float s2){
  vec3 h = normalize(V + Lg); if (h.y <= 0.02 || Lg.y <= -0.05) return 0.0;
  vec2 z = -h.xz / h.y - slope; float h2 = h.y * h.y;
  float P = exp(-dot(z, z) / s2) / (3.14159 * s2);
  float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, h), 0.0), 5.0);
  return F * P / (4.0 * h2 * h2 * max(V.y, 0.0) + 0.35 * sqrt(s2) + 0.02);
}
vec2 rainRings(vec2 p, float t){
  vec2 s = vec2(0.0);
  for (int l = 0; l < 3; l++) { vec2 q = p * (1.7 + float(l) * 0.9) + float(l) * 7.31, c = floor(q); float r0 = fract(sin(dot(c, vec2(12.99, 78.23)) + float(l)) * 43758.5);
    float tt = t * (1.1 + 0.3 * r0) + r0 * 9.0, n = floor(tt), a = fract(tt); vec2 o = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))) + n * 3.7) * 43758.5) * 0.5 + 0.25;
    vec2 d = q - c - o; float r = length(d) + 1e-4, x = (r - a * 0.3) * 38.0; s += d / r * sin(x) * exp(-x * x * 0.06) * (1.0 - a) * step(r0, uRain * 1.1); }
  return s;
}
void main(){
  vec3 wp = vW3, toC = cameraPosition - wp; float dist = length(toC); vec3 V = toC / dist;
  vec2 dx = dFdx(vP), dy = dFdy(vP);
  // hull mask: no water inside ships above their waterline
  float inShip = 9.0;
  for (int i = 0; i < uShipN; i++) { vec2 m = hullMask(i, wp.xz); if (m.x < 0.0 && wp.y > m.y - 0.02) discard; }

  // --- swell: slope and Jacobian per pixel, each wave faded by its phase change per pixel
  vec2 hg = vec2(0.0); vec3 D = vec3(0.0); float lost = 0.0;
  for (int i = 0; i < ${N}; i++) { vec4 w = uW[i]; float p1 = dot(w.xy, dx), p2 = dot(w.xy, dy), f = exp(-(p1 * p1 + p2 * p2) * 0.22), ph = dot(w.xy, vP) + w.w;
    float a = w.z * f; hg -= w.xy * (a * sin(ph)); D -= vec3(w.x * w.x, w.y * w.y, w.x * w.y) * (uWF[i].z * uChop * a * cos(ph));
    lost += 0.5 * w.z * w.z * dot(w.xy, w.xy) * (1.0 - f * f); }
  float J = (1.0 + D.x) * (1.0 + D.y) - D.z * D.z, Ji = 1.0 / max(J, 0.2);
  vec2 sw = vec2((1.0 + D.y) * hg.x - D.z * hg.y, (1.0 + D.x) * hg.y - D.z * hg.x) * Ji;

  vec4 wk = wakeAt(wp.xz); float wkFoam = min(wk.r, 1.6);
  // --- detail waves
  float gust = texture2D(uNoiseT, vP / 610.0 + uTime * uWind * 0.004).g, gust2 = texture2D(uNoiseT, vP.yx / 2300.0 + 0.3).g;
  float wind = clamp(0.35 + 1.3 * gust * (0.5 + gust2), 0.4, 1.7);
  wind = mix(wind, 1.0, 0.25 + 0.4 * uSea);
  // at grazing angles the visible facets lean towards the viewer, so the real footprint is shorter than that of a flat sea
  vec2 vd = V.xz / max(length(V.xz), 1e-4); float sq = max((V.y + 0.004) / (V.y + 0.25 * sqrt(uMss) + 0.004), 0.6) - 1.0;
  gDx = dx + vd * dot(dx, vd) * sq; gDy = dy + vd * dot(dy, vd) * sq;
  vec2 cap4 = vec2(0.0); float s24 = 0.0;
  float va = texture2D(uNoiseT, vP / 731.0).g * 14.0;
  if (dist < 60.0) { // close-up capillaries
    float cf = 1.0 - smoothstep(15.0, 60.0, dist); vec4 l4 = layer(vP, 0.9, 0.047, -1.0); float lw4 = 0.42 * sqrt(uMss) * cf; cap4 = l4.xy * lw4; s24 = l4.z * lw4 * lw4; }
  vec4 l1 = layer(vP, 0.35, 1.0, va), l2 = layer(vP, -0.5, 0.213, texture2D(uNoiseT, vP / 173.0 + 0.6).g * 14.0), l3 = vec4(0.0);
  #if LAYERS > 2
  l3 = layer(vP, -0.12, 3.17, texture2D(uNoiseT, vP.yx / 1970.0 + 0.2).g * 14.0);
  #endif
  vec3 lw = vec3(0.60, 0.55, 0.58) * sqrt(uMss) * sqrt(wind) * mix(1.0, 0.55, min(wkFoam, 1.0));
  vec2 det = l1.xy * lw.x + l2.xy * lw.y + l3.xy * lw.z + cap4;
  float s2 = lost + l1.z * lw.x * lw.x + l2.z * lw.y * lw.y + l3.z * lw.z * lw.z + s24 + 0.0007 + 0.006 * uMss;
  float gz = 1.0 - smoothstep(0.01, 0.12, V.y); // telephoto view: wavelets become roughness, the swell keeps its shape
  s2 += dot(det, det) * gz * 0.8; det *= 1.0 - 0.74 * gz;
  if (uRain > 0.01) { float rf = 1.0 - smoothstep(12.0, 45.0, dist); if (rf > 0.0) det += rainRings(vP, uTime) * 0.16 * rf * min(uRain * 2.0, 1.0); s2 += uRain * 0.010 * (1.0 - 0.7 * rf); }
  vec2 slope = sw + wk.ba + det; float sl = length(slope); slope *= min(1.0, 1.1 / max(sl, 1e-3));
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

  float keyUp = clamp(uKeyDir.y, 0.0, 1.0);
  vec3 E = uKeyColor;

  // ---------- seen from below: Snell window
  if (uUnder > 0.5 && (dist > 25.0 || V.y - dot(V.xz, sw) < 0.0)) {
    vec3 I = -V, T = refract(I, -n, 1.33), body = uDeep * (uAmbient + E * keyUp * 0.35) * 1.2 + uShallow * uAmbient * 0.10; vec3 c;
    body *= 0.8 + 0.55 * clamp(0.5 + dot(slope, uKeyDir.xz + 0.3 * uWind) * 2.0, 0.0, 1.0);
    if (dot(T, T) < 0.5) c = body; else { float ct = max(T.y, 0.0), F = 0.02 + 0.98 * pow(1.0 - ct, 5.0);
      c = mix(min(envSky(normalize(vec3(T.x, abs(T.y) + 0.01, T.z))), vec3(uSkyMax * 6.0)), body, F) * mix(uShallow * 3.0, vec3(0.9, 1.0, 1.0), 0.6);
      c += E * pow(max(dot(T, uKeyDir), 0.0), 60.0) * 1.2; }
    float fo = clamp(wkFoam, 0.0, 1.0); c = mix(c, body * 2.0 + uShallow * uAmbient * 0.5, fo * 0.7);
    gl_FragColor = vec4(mix(body, c, exp(-dist * 0.03)), 1.0); return;
  }

  // ---------- reflection
  // mean cosine of the facets that can be seen at all: never cuts off hard where the mean normal turns away
  float cv = dot(V, n), sg = sqrt(s2); cv = 0.5 * (cv + sqrt(cv * cv + s2 * 1.3 + 0.0004));
  float F = 0.02 + 0.98 * pow(1.0 - cv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
  // mirror direction from the same smooth cosine: facets turned to the viewer dominate at grazing angles
  vec3 R = 2.0 * cv * n - V; R.y = abs(R.y) + 0.004; R = normalize(R);
  
  #if SKY_LOD
  vec3 sky = envSkyLod(R, clamp(log2(sg * 170.0), 0.0, 5.5)); // rough sea reflects a blurred sky, also keeps cloud edges from sparkling
  #else
  vec3 sky = envSky(R);
  #endif
  sky *= min(1.0, uSkyMax / max(lum(sky), 1e-5));
  // mirror image of nearby ships (centre plane silhouette, softened by the roughness)
  for (int i = 0; i < uShipN; i++) { vec4 a = uShipA[i], b = uShipB[i]; vec2 rt = vec2(-a.w, a.z), q = wp.xz - a.xy; float dn = dot(R.xz, rt), y0 = dot(q, rt);
    float t = -(y0 - sign(y0) * b.y * 0.4) / (abs(dn) < 1e-3 ? 1e-3 : dn); if (t <= 0.0 || t > b.w * 14.0) continue;
    float s = dot(q, a.zw) + dot(R.xz, a.zw) * t, y = R.y * t + wp.y, bl = 0.25 + t * (0.02 + sg * 0.6), x = abs(s) / (b.x * 0.5);
    float top = b.w * (0.26 + 0.5 * exp(-pow(s / (b.x * 0.16), 2.0)) * (0.8 + 0.2 * sin(s * 0.7)));
    float cov = (1.0 - smoothstep(top - bl, top + bl, y)) * (1.0 - smoothstep(b.x * 0.5 - bl, b.x * 0.5 + bl, abs(s))) * smoothstep(0.02, 0.2, abs(dn)) * (1.0 - smoothstep(b.w * 5.0, b.w * 14.0, t)) * smoothstep(0.0, 0.6, abs(y0) - b.y * 0.3);
    sky = mix(sky, uAmbient * 0.10 + E * 0.015, cov * 0.85); }

  // ---------- water body
  float shore = 0.0, depth = 60.0;
  if (uDepthBox.w > 0.5) { vec2 duv = (wp.xz - uDepthBox.xy) / uDepthBox.z * 0.5 + 0.5; if (duv.x > 0.0 && duv.y > 0.0 && duv.x < 1.0 && duv.y < 1.0) depth = texture2D(uDepthT, duv).r; }
  float shal = exp(-max(depth, 0.0) / 5.0);
  vec3 light = uAmbient * 0.9 + E * (0.12 + 0.30 * keyUp);
  float up = clamp(cv, 0.0, 1.0);
  vec3 body = uDeep * light * (0.75 + 0.6 * up);
  body = mix(body, uShallow * light * mix(vec3(1.0), vec3(1.5, 1.25, 0.95), smoothstep(0.55, 1.0, shal)), smoothstep(0.03, 0.75, shal));
  // light through the crests
  float crest = clamp((vH + wk.g * 0.7) / max(uHs, 0.25) + 0.25 + (l1.w + l3.w) * lw.x * 0.25, 0.0, 1.6);
  float back = pow(clamp(dot(-V, normalize(uKeyDir + n * 0.35)) , 0.0, 1.0), 3.0);
  float face = smoothstep(0.02, 0.5, length(slope)) * (0.35 + 0.65 * up);
  float sizeF = smoothstep(0.1, 1.6, uHs);
  vec3 sss = uShallow * (E * (back * 1.5 * (1.0 - 0.5 * keyUp) + 0.10 * keyUp) + uAmbient * 0.16) * crest * crest * (0.35 + face) * sizeF;
  body += sss;
  body += uShallow * light * 0.34 * smoothstep(0.1, 0.9, wkFoam); // aerated wash
  vec3 col = mix(body, sky, F);

  // ---------- sun / moon glitter and lamps
  float sSun = s2 * 2.0;
  col += E * min(glint(V, uKeyDir, slope, sSun), 60.0) * smoothstep(-0.02, 0.03, uKeyDir.y);
  vec3 nL = normalize(vec3(-slope.x * 0.5, 1.0, -slope.y * 0.5)), dyn = vec3(0.0); bool lit = false;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) { vec4 lc = uLightCol[i]; if (dot(lc.rgb, vec3(1.0)) <= 0.0) continue; lit = true;
    vec3 L = uLightPos[i] - wp; float d2 = max(dot(L, L), 4.0); L /= sqrt(d2);
    float cone = lc.a < -0.5 ? 1.0 : smoothstep(lc.a, mix(lc.a, 1.0, 0.4), dot(-L, uLightDir[i]));
    col += lc.rgb * (cone * min(glint(V, L, slope, s2 * 2.0 + 0.004), 25.0) / d2); }
  if (lit) { dyn = envLights(wp, nL); col += min(dyn, vec3(6.0)) * mix(uShallow, vec3(lum(uShallow)), 0.55) * 0.05; }

  // ---------- foam
  float px = sqrt(length(dx) * length(dy)), farF = smoothstep(0.6, 7.0, px);
  vec2 wa = vec2(dot(vP, uWind), dot(vP, vec2(-uWind.y, uWind.x)));
  vec4 n1 = texture2D(uNoiseT, vP / 9.0 + det * 0.03), n2 = textureGrad(uNoiseT, rot(vP, 0.9) / 37.0 + 0.4, rot(gDx, 0.9) / 60.0, rot(gDy, 0.9) / 60.0);
  float tex = n1.r * 0.62 + n2.r * 0.38;
  float cap = (0.18 + 0.80 * smoothstep(0.3, 0.72, n1.g * 0.35 + n2.r * 0.65)) * smoothstep(uCapT, uCapT + uCapW, (1.0 - J) + (n2.g - 0.5) * uCapW * 1.6) * smoothstep(0.14, 0.32, uSea + (gust - 0.5) * 0.2);
  // foam left behind a breaker, stretched along the wind
  float str = texture2D(uNoiseT, wa * vec2(1.0 / 160.0, 1.0 / 14.0) + vec2(-uTime * 0.012, 0.0)).a * 0.6 + texture2D(uNoiseT, wa * vec2(1.0 / 60.0, 1.0 / 5.0) + 0.3).a * 0.4;
  float storm = smoothstep(0.5, 1.0, uSea);
  float streak = storm * smoothstep(0.54, 0.80, str + 0.10 * crest) * 0.55 + smoothstep(0.25, 0.6, uSea) * smoothstep(0.62, 0.85, n2.g + 0.18 * crest) * 0.28;
  float shoreF = uDepthBox.w * 0.9 * (1.0 - smoothstep(0.05, 1.1, depth + 0.45 * sin(depth * 5.0 + uTime * 0.7 + n2.g * 7.0) + (n2.r - 0.4) * 0.8)) * step(-3.0, depth);
  float amt = clamp(max(max(cap * (1.0 + 0.3 * storm), wkFoam), shoreF) + streak * 0.8, 0.0, 1.35);
  float mask = smoothstep(1.02 - amt, 1.34 - amt * 0.75, tex + 0.12);
  mask = mix(mask, amt * amt * (0.15 + 0.75 * smoothstep(0.3, 0.7, n2.g * 0.5 + str * 0.5)), farF) * step(0.003, amt); mask = clamp(mask, 0.0, 1.0);
  float thick = mask * (0.45 + 0.55 * smoothstep(0.35, 1.1, amt)) * mix(0.55 + 0.45 * n1.b * n2.a + 0.35 * n1.r, 0.88, farF);
  vec3 nf = normalize(n + vec3((n1.g - 0.5) * 0.4, 0.0, (n1.r - 0.5) * 0.4));
  vec3 foamC = 0.82 * (uAmbient * (0.75 + 0.25 * n.y) + E * (0.3183 * (0.25 + 0.75 * max(dot(nf, uKeyDir), 0.0))) + dyn * 0.32);
  col = mix(col, foamC, clamp(thick, 0.0, 0.96));

  col = envFog(col, wp);
  float hz = smoothstep(8000.0, 24000.0, dist);
  if (hz > 0.0) { vec3 hs = envSky(normalize(vec3(-V.x, 0.004, -V.z))); col = mix(col, hs, hz); }
  gl_FragColor = vec4(min(col, vec3(200.0)), 1.0);
}`;

export function createOcean({ scene, env, renderer }) {
  let Q = QUALITY.high;
  const waves = new Float64Array(N * 5); // kx, kz, amp, omega, phase0
  const uW = Array.from({ length: N }, () => new THREE.Vector4()), uWF = Array.from({ length: N }, () => new THREE.Vector4());
  const fl = new Float64Array(N * 8);    // flat copy for the CPU: kx kz a phase f0 f1 invk k
  const u = {
    uW: { value: uW }, uWF: { value: uWF }, uChop: { value: 1 }, uSector: { value: new THREE.Vector4(0, 0, 0, Math.PI) }, uCam: { value: new THREE.Vector3() },
    uNearT: { value: null }, uFarT: { value: null }, uNear: { value: new THREE.Vector4(0, 0, NEAR_HALF, 0) }, uFar: { value: new THREE.Vector4(0, 0, 0, Math.PI) },
    uShipN: { value: 0 }, uShipA: { value: Array.from({ length: NEARSHIPS }, () => new THREE.Vector4()) }, uShipB: { value: Array.from({ length: NEARSHIPS }, () => new THREE.Vector4()) }, uShipC: { value: Array.from({ length: NEARSHIPS }, () => new THREE.Vector4()) },
    uTileT: { value: null }, uNoiseT: { value: null }, uDepthT: { value: null }, uDepthBox: { value: new THREE.Vector4(0, 0, 1, 0) },
    uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uWind: { value: new THREE.Vector2(1, 0) }, uSea: { value: 0 }, uHs: { value: 0 }, uMss: { value: 0.03 }, uMssG: { value: 0 },
    uCapT: { value: 1 }, uCapW: { value: 0.2 }, uRain: { value: 0 }, uUnder: { value: 0 }, uSkyMax: { value: 2 },
  };
  const material = new THREE.ShaderMaterial({ uniforms: Object.assign(u, env.uniforms), vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: { LAYERS: 3, SKY_LOD: ENV_GLSL.includes('vec3 envSkyLod(') ? 1 : 0 } });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false; mesh.name = 'ocean'; mesh.renderOrder = 1; // after ships and coast: hidden water is rejected by depth before it is shaded
  scene.add(mesh);

  // ---- offscreen passes
  const ortho = new THREE.Camera(), quadGeo = new THREE.PlaneGeometry(2, 2);
  const pass = (frag, uniforms) => { const m = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({ uniforms, vertexShader: FULLSCREEN, fragmentShader: frag, depthTest: false, depthWrite: false })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s; };
  const uTile = { uD: { value: Array.from({ length: 36 }, () => new THREE.Vector4()) }, uDN: { value: 36 } };
  const tileScene = pass(TILE_FRAG, uTile), tileOmega = new Float64Array(36), tilePh = new Float64Array(36);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const makeRT = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  let tileRT, nearRT, farRT;
  const noiseRT = makeRT(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: Math.min(8, maxAniso) });
  const clearCol = new THREE.Color();
  function draw(s, target) { // renders outside the main pass and restores the renderer state
    const rt = renderer.getRenderTarget(), ac = renderer.autoClear, tm = renderer.toneMapping, al = renderer.getClearAlpha(); renderer.getClearColor(clearCol);
    renderer.autoClear = true; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target); renderer.render(s, ortho);
    renderer.setRenderTarget(rt); renderer.autoClear = ac; renderer.toneMapping = tm; renderer.setClearColor(clearCol, al);
  }
  draw(pass(NOISE_FRAG, {}), noiseRT); u.uNoiseT.value = noiseRT.texture;

  // ---- wake ribbons
  const trailData = new Float32Array(SLOTS * ROWS * 4), trailTex = new THREE.DataTexture(trailData, ROWS, SLOTS, THREE.RGBAFormat, THREE.FloatType);
  trailTex.needsUpdate = true;
  const uWake = { uTrail: { value: trailTex }, uNow: { value: 0 }, uPolar: { value: 0 }, uNear: u.uNear, uFar: u.uFar, uRes: { value: new THREE.Vector2() } };
  const wakeScene = new THREE.Scene();
  {
    const lat = [-1, -0.75, -0.5, -0.25, -0.1, 0.1, 0.25, 0.5, 0.75, 1], C = lat.length, R = ROWS + 2, g = new THREE.InstancedBufferGeometry(), a = [], ix = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { a.push(lat[c], r); if (r && c) { const i = r * C + c; ix.push(i, i - 1, i - C, i - 1, i - C - 1, i - C); } }
    g.setAttribute('aGrid', new THREE.Float32BufferAttribute(a, 2)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(R * C * 3), 3)); g.setIndex(ix); g.instanceCount = SLOTS;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: uWake, vertexShader: WAKE_VERT, fragmentShader: WAKE_FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    m.frustumCulled = false; wakeScene.add(m);
  }
  const slots = Array.from({ length: SLOTS }, () => ({ ref: null, live: false, used: false, seen: 0, x: 0, z: 0, lastT: 0, y: 0 }));
  const spacing = L => Math.min(Math.max(L / 6, 2), 20);

  let time = 0, lastWind = null, chop = 1, camX = 0, camZ = 0;

  function buildMesh() {
    const rs = [0]; let r = 0; const q = 1 / Q.rings;
    while (r < 15000) { r += r < 4200 ? Math.min(0.28 + r * 0.019, 14) * q : (r - 4200) * 0.09 * q + 14 * q; rs.push(r); }
    rs.push(26000, 45000, 90000);
    const C = Q.cols + 1, R = rs.length, pos = new Float32Array(C * R * 3), idx = new Uint32Array((C - 1) * (R - 1) * 6); let k = 0;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const o = (i * C + j) * 3; pos[o] = rs[i]; pos[o + 2] = (j / (C - 1)) * 2 - 1;
      if (i && j) { const a = i * C + j, b = a - 1, c = a - C, d = c - 1; idx[k++] = a; idx[k++] = d; idx[k++] = b; idx[k++] = a; idx[k++] = c; idx[k++] = d; }
    }
    mesh.geometry.dispose(); const g = mesh.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  function buildTargets() {
    tileRT?.dispose(); nearRT?.dispose(); farRT?.dispose();
    tileRT = makeRT(Q.tile, Q.tile, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: Math.min(Q.aniso, maxAniso) });
    nearRT = makeRT(Q.near, Q.near); farRT = makeRT(Q.far[0], Q.far[1]);
    u.uTileT.value = tileRT.texture; u.uNearT.value = nearRT.texture; u.uFarT.value = farRT.texture;
    // detail waves: integer wave vectors so the tile repeats, x axis = wind
    const rnd = prng(77), n = Q.waves; uTile.uDN.value = n;
    const hi = Q.tile / 9, c = 3.05 / Math.sqrt(n);
    for (let i = 0; i < n; i++) {
      const m = 4 * Math.pow(hi / 4, (i + rnd() * 0.6) / n), a = (rnd() + rnd() - 1) * 1.45;
      let x = Math.round(m * Math.cos(a)), z = Math.round(m * Math.sin(a)); if (!x && !z) x = 4;
      const kx = x * TAU / TILE, kz = z * TAU / TILE, k = Math.hypot(kx, kz);
      uTile.uD.value[i].set(kx, kz, c / k, 0); tileOmega[i] = Math.sqrt(G * k + 7.4e-5 * k * k * k); tilePh[i] = rnd() * TAU;
    }
  }

  function setConditions(c) {
    const s = Math.min(Math.max(c.seaState ?? 0.35, 0), 1);
    const Hs = 0.07 + 5.3 * Math.pow(s, 1.4), Lp = 16 + 94 * Math.pow(s, 0.85), wd = THREE.MathUtils.degToRad(c.windDir ?? 60); // windDir: compass direction the waves travel to
    const rnd = prng(4242); let sum = 0, steep = 0, folding = 0;
    const lMax = Lp * 1.5, lMin = Math.min(Lp * 0.13, 9) ;
    for (let i = 0; i < N; i++) {
      const L = lMax * Math.pow(lMin / lMax, (i + (rnd() - 0.5) * 0.5) / (N - 1)), k = TAU / L, x = Lp / L;
      const spread = 0.35 + 0.55 * Math.min(Math.abs(Math.log(x)), 1.4), dir = wd + (rnd() + rnd() - 1) * spread * 1.3;
      const a = Math.exp(-0.62 * Math.pow(x, -4)) * Math.pow(x, -1.28) * (0.75 + 0.5 * rnd());
      waves.set([Math.sin(dir) * k, -Math.cos(dir) * k, a, Math.sqrt(G * k), waves[i * 5 + 4] || rnd() * TAU], i * 5); sum += a * a / 2;
    }
    const sc = Hs / (4 * Math.sqrt(sum));
    for (let i = 0; i < N; i++) { const k = Math.hypot(waves[i * 5], waves[i * 5 + 1]), a = waves[i * 5 + 2] *= sc; steep += a * k; folding += (a * k) ** 2 / 2; }
    chop = Math.min(1.25, 0.92 / steep); u.uChop.value = chop;
    for (let i = 0; i < N; i++) {
      const kx = waves[i * 5], kz = waves[i * 5 + 1], k = Math.hypot(kx, kz), L = TAU / k, long = L >= 56;
      const f0 = long ? 4000 : L * 5, f1 = long ? 6500 : L * 12, o = i * 8;
      fl[o] = kx; fl[o + 1] = kz; fl[o + 2] = waves[i * 5 + 2]; fl[o + 4] = f0; fl[o + 5] = f1; fl[o + 6] = 1 / k; fl[o + 7] = k;
      uWF[i].set(f0, f1, 1 / k, 0);
    }
    const sj = chop * Math.sqrt(folding);
    u.uCapT.value = sj * (3.0 - 1.55 * s); u.uCapW.value = sj * 0.75;
    u.uSea.value = s; u.uHs.value = Hs; u.uMss.value = 0.0035 + 0.075 * Math.pow(s, 0.85);
    u.uWind.value.set(Math.sin(wd), -Math.cos(wd)); u.uRain.value = c.rain || 0;
    u.uDeep.value.set(c.waterDeep ?? 0x03202e); u.uShallow.value.set(c.waterShallow ?? 0x1b6a72);
    phases();
  }
  function phases() {
    for (let i = 0; i < N; i++) { const p = ((waves[i * 5 + 4] - waves[i * 5 + 3] * time) % TAU); fl[i * 8 + 3] = p; uW[i].set(fl[i * 8], fl[i * 8 + 1], fl[i * 8 + 2], p); }
  }

  // ---- CPU swell. solve() leaves the undisplaced point in sx, sz
  let sx = 0, sz = 0;
  function solve(x, z) {
    let px = x, pz = z;
    for (let it = 0; it < 6; it++) {
      const d = Math.hypot(px - camX, pz - camZ); let ox = 0, oz = 0;
      for (let o = 0; o < N * 8; o += 8) {
        if (d >= fl[o + 5]) continue;
        let a = fl[o + 2]; if (d > fl[o + 4]) a *= 1 - sstep(fl[o + 4], fl[o + 5], d);
        const s = a * chop * fl[o + 6] * Math.sin(fl[o] * px + fl[o + 1] * pz + fl[o + 3]); ox -= fl[o] * s; oz -= fl[o + 1] * s;
      }
      const nx = x - ox, nz = z - oz, e = Math.abs(nx - px) + Math.abs(nz - pz); px = nx; pz = nz; if (e < 0.01) break;
    }
    sx = px; sz = pz;
  }
  function getHeight(x, z) {
    solve(x, z); const d = Math.hypot(sx - camX, sz - camZ); let y = 0;
    for (let o = 0; o < N * 8; o += 8) { if (d >= fl[o + 5]) continue; let a = fl[o + 2]; if (d > fl[o + 4]) a *= 1 - sstep(fl[o + 4], fl[o + 5], d); y += a * Math.cos(fl[o] * sx + fl[o + 1] * sz + fl[o + 3]); }
    return y;
  }
  function getNormal(x, z, out = new THREE.Vector3()) {
    solve(x, z); const d = Math.hypot(sx - camX, sz - camZ); let hx = 0, hz = 0, xx = 1, zz = 1, xz = 0;
    for (let o = 0; o < N * 8; o += 8) {
      if (d >= fl[o + 5]) continue; let a = fl[o + 2]; if (d > fl[o + 4]) a *= 1 - sstep(fl[o + 4], fl[o + 5], d);
      const kx = fl[o], kz = fl[o + 1], p = kx * sx + kz * sz + fl[o + 3], s = a * Math.sin(p), c = a * chop * fl[o + 6] * Math.cos(p);
      hx -= kx * s; hz -= kz * s; xx -= kx * kx * c; zz -= kz * kz * c; xz -= kx * kz * c;
    }
    const j = 1 / Math.max(xx * zz - xz * xz, 0.2);
    return out.set(-(zz * hx - xz * hz) * j, 1, -(xx * hz - xz * hx) * j).normalize();
  }

  // ---- ships
  let ships = [], stamp = 0;
  function resetTrail(i, e) { // as if the ship had been sailing straight on
    const L = e.length || 60, v = Math.abs(e.speed || 0), sp = spacing(L), fx = Math.sin(e.heading), fz = -Math.cos(e.heading), b = i * ROWS * 4;
    for (let j = 2; j < ROWS; j++) { const o = b + j * 4, s = (j - 1) * sp; trailData[o] = e.x - fx * s; trailData[o + 1] = e.z - fz * s; trailData[o + 2] = v; trailData[o + 3] = v > 0.3 ? time - s / v : -1e4; }
    slots[i].x = e.x; slots[i].z = e.z;
  }
  function setShips(list) {
    ships = list || []; stamp++;
    for (let n = 0; n < ships.length && n < SLOTS; n++) {
      const e = ships[n]; let i = -1;
      for (let j = 0; j < SLOTS; j++) if (slots[j].used && slots[j].ref === e) { i = j; break; }
      if (i < 0) for (let j = 0; j < SLOTS; j++) { const s = slots[j]; if (s.used && s.seen !== stamp && !ships.includes(s.ref) && Math.hypot(s.x - e.x, s.z - e.z) < 25) { i = j; break; } } // same ship, new object
      if (i < 0) { let best = Infinity; for (let j = 0; j < SLOTS; j++) { const s = slots[j]; if (s.used && ships.includes(s.ref)) continue; const a = s.used ? s.lastT + 1 : 0; if (a < best) { best = a; i = j; } } if (i < 0) continue; resetTrail(i, e); }
      const s = slots[i]; s.used = true; s.ref = e; s.seen = stamp; s.live = true;
    }
    for (const s of slots) if (s.seen !== stamp) { if (s.live) s.lastT = time; s.live = false; s.ref = null; } // its wake fades on its own
  }
  function updateShips() {
    let active = 0;
    for (let i = 0; i < SLOTS; i++) {
      const s = slots[i], b = i * ROWS * 4; if (!s.used) { trailData[b + 7] = 0; continue; }
      if (!s.live) { if (time - s.lastT > 120) { s.used = false; trailData[b + 7] = 0; } else { trailData[b + 7] = Math.max(1 - (time - s.lastT) / 120, 0); active++; } continue; }
      const e = s.ref, L = e.length || 60, B = e.beam || L * 0.13, sp = spacing(L), v = Math.abs(e.speed || 0); active++;
      if (Math.hypot(e.x - trailData[b], e.z - trailData[b + 1]) > 80 && Math.hypot(e.x - s.x, e.z - s.z) > 80 + v * 5) resetTrail(i, e);
      const sunk = Math.min(e.y || 0, 0);
      trailData[b] = e.x; trailData[b + 1] = e.z; trailData[b + 2] = Math.sin(e.heading); trailData[b + 3] = -Math.cos(e.heading);
      trailData[b + 4] = L; trailData[b + 5] = B; trailData[b + 6] = v; trailData[b + 7] = Math.exp(sunk * 0.6);
      if (Math.hypot(e.x - s.x, e.z - s.z) >= sp) {
        trailData.copyWithin(b + 12, b + 8, b + (ROWS - 1) * 4); trailData[b + 8] = s.x = e.x; trailData[b + 9] = s.z = e.z; trailData[b + 10] = v; trailData[b + 11] = time;
      }
    }
    trailTex.needsUpdate = true;
    // nearest ships: hull mask and mirror image
    const A = u.uShipA.value, Bv = u.uShipB.value, C = u.uShipC.value, sec = u.uSector.value, fx = Math.sin(sec.z), fz = -Math.cos(sec.z); let n = 0;
    for (const s of slots) if (s.live) { const e = s.ref, dx = e.x - camX, dz = e.z - camZ, d = Math.hypot(dx, dz); s.rank = (e.y || 0) < -1.2 || (e.length || 60) < 12 ? Infinity : d < 250 || dx * fx + dz * fz > d * Math.cos(Math.min(sec.w + 0.1, Math.PI)) ? d : d + 20000; } else s.rank = Infinity;
    for (; n < NEARSHIPS; n++) {
      let m = null; for (const s of slots) if (s.rank < 6000 && (!m || s.rank < m.rank)) m = s; if (!m) break; m.rank = Infinity;
      const e = m.ref, L = e.length || 60, B = e.beam || L * 0.13, sub = B < 8.6 && L > 55, hx = Math.sin(e.heading), hz = -Math.cos(e.heading), q = L * 0.33;
      const a = getHeight(e.x + hx * q, e.z + hz * q), c = getHeight(e.x - hx * q, e.z - hz * q), r = Math.min(B * 0.5, 6), p = getHeight(e.x - hz * r, e.z + hx * r), t = getHeight(e.x + hz * r, e.z - hx * r);
      A[n].set(e.x, e.z, hx, hz); Bv[n].set(L * 0.97, B, e.inner ?? (sub ? 0.27 : 0.42), e.height || (sub ? 7 : 8 + L * 0.16));
      C[n].set((a + c) / 2 + (e.y || 0), (a - c) / (2 * q), sub ? 0 : (p - t) / (2 * r) * 0.5, e.cap ?? (sub ? 0.45 : 0.6));
    }
    u.uShipN.value = n;
    return active;
  }

  // ---- view sector: the grid only covers what the camera can see
  const ray = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3();
  function updateSector(camera) {
    camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; camX = e[12]; camZ = e[14]; u.uCam.value.set(e[12], e[13], e[14]);
    right.set(e[0], e[1], e[2]); up.set(e[4], e[5], e[6]); fwd.set(-e[8], -e[9], -e[10]);
    const ty = Math.tan((camera.fov || 50) * Math.PI / 360) / (camera.zoom || 1), tx = ty * (camera.aspect || 1.78);
    let yaw = Math.hypot(fwd.x, fwd.z) < 0.05 ? u.uSector.value.z : Math.atan2(fwd.x, -fwd.z), half = 0;
    if (Math.abs(fwd.y) > 0.95) half = Math.PI;
    for (let i = 0; i < 6 && half < Math.PI; i++) {
      ray.copy(fwd).addScaledVector(right, i < 4 ? (i & 1 ? tx : -tx) : 0).addScaledVector(up, (i < 4 ? i & 2 : i === 4) ? ty : -ty).normalize();
      if (Math.hypot(ray.x, ray.z) < 0.25) { half = Math.PI; break; }
      let d = Math.atan2(ray.x, -ray.z) - yaw; d = Math.abs(d - TAU * Math.round(d / TAU)); half = Math.max(half, d);
    }
    half = half > 2.2 ? Math.PI : half + 0.09;
    const back = half >= Math.PI ? 0 : Math.min((5 + 2.2 * u.uHs.value + Math.abs(e[13]) * 0.3) / Math.max(Math.sin(Math.min(half, 1.2)), 0.3), 60);
    u.uSector.value.set(camX - Math.sin(yaw) * back, camZ + Math.cos(yaw) * back, yaw, half);
  }

  let wasActive = false, fresh = true, frame = 0;
  function update(dt, camera) {
    time += dt; phases(); updateSector(camera);
    u.uUnder.value = u.uCam.value.y < getHeight(camX, camZ) ? 1 : 0;
    const z = env.uniforms.uZenith.value, h = env.uniforms.uHorizon.value, k = env.uniforms.uKeyColor.value;
    u.uSkyMax.value = Math.max(z.r, z.g, z.b, h.r, h.g, h.b) * 1.6 + Math.max(k.r, k.g, k.b) * 0.25; // keeps the sharp sun disc out of the mirror image; glint() draws it
    const n = uTile.uDN.value; for (let i = 0; i < n; i++) uTile.uD.value[i].w = (tilePh[i] - tileOmega[i] * time) % TAU;
    draw(tileScene, tileRT);
    const act = updateShips() > 0;
    if (act || wasActive || fresh) {
      uWake.uNow.value = time;
      // the two foam maps take turns; each keeps the mapping it was drawn with. A jump of the camera redraws both.
      const c = u.uCam.value, F = u.uFar.value, sec = u.uSector.value, half = Math.min(sec.w + 0.12, Math.PI); let turn = Math.abs(sec.z - F.z); turn = Math.min(turn, TAU - turn);
      const jump = !wasActive || Math.hypot(c.x - F.x, c.z - F.y) > 25 || (turn + sec.w > F.w + 0.02 && F.w < Math.PI) || F.w > half * 1.6; frame ^= 1;
      if (jump || frame) { const px = NEAR_HALF * 2 / Q.near; u.uNear.value.set(Math.round(c.x / px) * px, Math.round(c.z / px) * px, NEAR_HALF, 0); uWake.uPolar.value = 0; uWake.uRes.value.set(Q.near, Q.near); draw(wakeScene, nearRT); }
      if (jump || !frame) { F.set(c.x, c.z, sec.z, half); uWake.uPolar.value = 1; uWake.uRes.value.set(Q.far[0], Q.far[1]); draw(wakeScene, farRT); }
    }
    wasActive = act; fresh = false;
  }

  let depthTex = null;
  // Optional: heightAt(x,z) in metres (negative = depth) colours shallows and draws surf. null switches it off.
  function setDepthMap(heightAt, { x = 0, z = 0, half = 6000, size = 256 } = {}) {
    depthTex?.dispose(); depthTex = null; u.uDepthBox.value.w = 0; if (!heightAt) { u.uDepthT.value = null; return; }
    const d = new Uint16Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) d[j * size + i] = THREE.DataUtils.toHalfFloat(Math.min(Math.max(-heightAt(x + ((i + 0.5) / size * 2 - 1) * half, z + ((j + 0.5) / size * 2 - 1) * half), -50), 200));
    depthTex = new THREE.DataTexture(d, size, size, THREE.RedFormat, THREE.HalfFloatType); depthTex.minFilter = depthTex.magFilter = THREE.LinearFilter; depthTex.needsUpdate = true;
    u.uDepthT.value = depthTex; u.uDepthBox.value.set(x, z, half, 1);
  }
  function setQuality(q) {
    const nq = QUALITY[q] || QUALITY.high; if (nq === Q && tileRT) return; Q = nq;
    buildMesh(); buildTargets(); if (material.defines.LAYERS !== Q.layers) { material.defines.LAYERS = Q.layers; material.needsUpdate = true; }
    wasActive = false; fresh = true; // redraw both foam maps
  }
  function dispose() { scene.remove(mesh); mesh.geometry.dispose(); material.dispose(); tileRT.dispose(); nearRT.dispose(); farRT.dispose(); noiseRT.dispose(); trailTex.dispose(); depthTex?.dispose(); }

  Q = null; setQuality('high'); setConditions(env.conditions);
  return { mesh, setConditions, setShips, update, getHeight, getNormal, setQuality, setDepthMap, dispose };
}
