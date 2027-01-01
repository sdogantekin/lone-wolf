// Shared environment: sky, key light, fog and dynamic lights. Every shader in the game reads these.
//
// How it works
//  - Scattering (Rayleigh + Mie + ozone) is integrated once per setConditions() into two small look-up maps.
//  - The whole sky (scattering, clouds, aurora, city glow) is baked into a hemisphere map, a few columns per frame;
//    a blurred horizon strip (haze) is derived from it. envSky()/envFog() only do cheap texture reads.
//  - The part of the sky in view is evaluated again, sharper, in a reduced-resolution buffer every frame (soft content,
//    bicubic upsampling); the dome looks it up by direction and adds sun, moon, stars and Milky Way at full resolution.
//    Directions outside that buffer (other cameras, view cuts) fall back to the baked map.
//  - Dome, reflections and fog all end in the same haze colour at the horizon, so there is no seam.
//
// Credits
//  - Atmospheric scattering integral adapted from "glsl-atmosphere" by wwwtyro (Rye Terrell),
//    https://github.com/wwwtyro/glsl-atmosphere, The Unlicense.
//  - Aurora stepping scheme adapted from "Auroras" by nimitz, https://www.shadertoy.com/view/XtGGRt, CC BY-NC-SA 3.0.
//  - Analytic exponential height fog after Inigo Quilez, https://iquilezles.org/articles/fog/ (article, formula only).
import * as THREE from 'three';

export const MAX_LIGHTS = 6;

export const DEFAULT_CONDITIONS = {
  sunElev: 35, sunAz: 140, moonElev: -20, moonAz: 200, moonPhase: 1, // degrees; azimuth is compass (0=N=-Z, 90=E=+X); phase 1 = full
  turbidity: 3, cloudCover: 0.4, stars: 1, aurora: 0, cityGlow: 0, cityGlowAz: 320,
  fogDensity: 0.00008, fogHeight: 120, rain: 0, exposure: 1,
  seaState: 0.35, windDir: 60, waterDeep: 0x03202e, waterShallow: 0x1b6a72,
};

// Tuned presets for the five scenarios (see docs/CONTRACT.md)
export const CONDITIONS = {
  training: {
    sunElev: 30, sunAz: 200, moonElev: -30, moonAz: 260, turbidity: 2.2, cloudCover: 0.35, stars: 0,
    fogDensity: 0.00004, fogHeight: 150, exposure: 0.72, seaState: 0.18, windDir: 250, waterDeep: 0x0a2c34, waterShallow: 0x2a6a68,
  },
  scapa: {
    sunElev: -32, sunAz: 20, moonElev: -20, moonAz: 250, turbidity: 1.6, cloudCover: 0.08, stars: 1, aurora: 1,
    fogDensity: 0.00003, fogHeight: 60, exposure: 1.35, seaState: 0.1, windDir: 60, waterDeep: 0x04141c, waterShallow: 0x16403f,
  },
  convoy: {
    sunElev: 5, sunAz: 262, moonElev: -10, moonAz: 90, turbidity: 6, cloudCover: 1, stars: 0,
    fogDensity: 0.00032, fogHeight: 70, rain: 0.35, exposure: 1.9, seaState: 0.72, windDir: 285, waterDeep: 0x0a1c22, waterShallow: 0x2a4a4c,
  },
  drumbeat: {
    sunElev: -35, sunAz: 300, moonElev: 24, moonAz: 128, moonPhase: 0.45, turbidity: 3, cloudCover: 0.3, stars: 0.8, cityGlow: 1, cityGlowAz: 325,
    fogDensity: 0.00005, fogHeight: 70, exposure: 1.3, seaState: 0.3, windDir: 310, waterDeep: 0x04141f, waterShallow: 0x173a42,
  },
  wewak: {
    sunElev: 4.5, sunAz: 78, moonElev: -20, moonAz: 260, turbidity: 3.5, cloudCover: 0.34, stars: 0,
    fogDensity: 0.00006, fogHeight: 160, exposure: 0.55, seaState: 0.12, windDir: 120, waterDeep: 0x04303a, waterShallow: 0x2a9a8c,
  },
  philippine: {
    sunElev: 48, sunAz: 120, moonElev: -30, moonAz: 260, turbidity: 1.4, cloudCover: 0.4, stars: 0,
    fogDensity: 0.000025, fogHeight: 200, exposure: 0.7, seaState: 0.4, windDir: 80, waterDeep: 0x02183a, waterShallow: 0x136a8a,
  },
};

export const azElToDir = (az, el, out = new THREE.Vector3()) => {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

// Sky map layout: u = azimuth (north in the middle), v = sqrt(elevation), so most rows sit near the horizon.
const MAP_GLSL = /* glsl */`
vec2 envSkyUv(vec3 d) { return vec2(atan(d.x, -d.z) * 0.15915494 + 0.5, sqrt(asin(clamp(d.y, 0.0, 1.0)) * 0.63661977)); }
`;

// Uniform declarations + envSky(dir), envFog(color, worldPos), envLights(worldPos, normal)
// Extras: envSkyLod(dir, lod) blurred sky for rough reflections, envHaze(dir) horizon/fog colour, envNoise(uv) tileable fbm (rgba).
// envSky has halo but NO sun/moon disc: add your own specular from uKeyDir/uKeyColor.
export const ENV_GLSL = /* glsl */`
#ifndef ENV_GLSL
#define ENV_GLSL
uniform float uTime;
uniform vec3 uKeyDir;    // direction TO the sun, or the moon at night
uniform vec3 uKeyColor;  // linear HDR radiance of the key light
uniform vec3 uAmbient;   // mean sky radiance over the hemisphere
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform float uFogDensity;
uniform float uFogHeight;
uniform float uFogBank;  // 0 = even fog, 1 = strong drifting banks
uniform sampler2D uSkyMap;
uniform sampler2D uHazeMap;
uniform sampler2D uNoiseMap;
uniform vec3 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightDir[${MAX_LIGHTS}];
uniform vec4 uLightCol[${MAX_LIGHTS}]; // rgb * intensity, a = cos(half cone), -1 = point light
${MAP_GLSL}
vec4 envNoise(vec2 uv) { return textureLod(uNoiseMap, uv, 0.0); }
vec3 envHaze(vec3 d) { return textureLod(uHazeMap, vec2(atan(d.x, -d.z) * 0.15915494 + 0.5, 0.5), 0.0).rgb; }
float envBank(vec2 p) {
  vec2 q = p * 0.00023 + uTime * vec2(0.0011, 0.0006);
  float n = textureLod(uNoiseMap, q, 0.0).r * 0.7 + textureLod(uNoiseMap, q * 3.1 + 0.37, 1.0).a * 0.3;
  return mix(1.0, 0.12 + 3.2 * smoothstep(0.38, 0.72, n), uFogBank);
}
// how much of the sky in direction d is hidden by haze (1 at the horizon)
float envSkyHaze(vec3 d) {
  float y = max(d.y, 0.0) + 0.0005;
  float od = uFogDensity * uFogHeight * exp(-max(cameraPosition.y, 0.0) / uFogHeight);
  if (uFogBank > 0.0) od *= envBank(cameraPosition.xz + d.xz * 2600.0);
  return 1.0 - exp(-(od + 0.0022) / y);
}
vec3 envSkyLod(vec3 d, float lod) { return mix(textureLod(uSkyMap, envSkyUv(d), lod).rgb, envHaze(d), envSkyHaze(d)); }
vec3 envSky(vec3 d) { return envSkyLod(d, 0.0); }
vec3 envFog(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float t = length(v); vec3 d = v / max(t, 1e-3);
  float b = 1.0 / uFogHeight; float k = d.y * b; k = abs(k) < 1e-6 ? 1e-6 : k;
  float od = uFogDensity * exp(-max(cameraPosition.y, 0.0) * b) * (1.0 - exp(-clamp(t * k, -40.0, 40.0))) / k;
  if (uFogBank > 0.0) od *= 0.55 * envBank(wp.xz) + 0.45 * envBank(cameraPosition.xz + v.xz * 0.5);
  float far = t * 0.00011; od = max(od, 0.0) + far * far * far; // everything melts before the edge of the world
  return mix(envHaze(d), col, exp(-od));
}
vec3 envLights(vec3 wp, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (dot(uLightCol[i].rgb, vec3(1.0)) <= 0.0) continue;
    vec3 L = uLightPos[i] - wp; float d2 = max(dot(L, L), 1.0); L /= sqrt(d2);
    float cone = uLightCol[i].a < -0.5 ? 1.0 : smoothstep(uLightCol[i].a, mix(uLightCol[i].a, 1.0, 0.4), dot(-L, uLightDir[i]));
    sum += uLightCol[i].rgb * cone * max(dot(n, L), 0.0) / d2;
  }
  return sum;
}
#endif
`;

const FS_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DIR_GLSL = /* glsl */`
vec3 mapDir(vec2 uv) { float az = (uv.x - 0.5) * 6.2831853, el = uv.y * uv.y * 1.5707963; return vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); }
`;

// Tileable noise: r = gradient fbm, g = billowy (inverted Worley) fbm, b = fine gradient fbm, a = second gradient fbm
const NOISE_FRAG = /* glsl */`
varying vec2 vUv;
vec2 h2(vec2 p) { uvec2 q = uvec2(ivec2(p) + 4096) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; uint m = (n ^ (n >> 15)) * 2246822519u; return vec2(n >> 8, m >> 8) / 16777216.0; }
float gn(vec2 p, float per, float s) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float v[4];
  for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1); float a = h2(mod(i + o, per) + s).x * 6.2831853; v[k] = dot(vec2(cos(a), sin(a)), f - o); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
float wn(vec2 p, float per, float s) {
  vec2 i = floor(p), f = p - i; float m = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec2 r = o + h2(mod(i + o, per) + s) - f; m = min(m, dot(r, r)); }
  return 1.0 - sqrt(m);
}
float gf(float per, float s, int n) { float a = 0.5, r = 0.0; for (int i = 0; i < n; i++) { r += a * gn(vUv * per, per, s + float(i) * 17.0); per *= 2.0; a *= 0.52; } return clamp(0.5 + r * 1.05, 0.0, 1.0); }
void main() {
  float w = 0.0, a = 0.55, per = 6.0; for (int i = 0; i < 5; i++) { w += a * wn(vUv * per, per, 300.0 + float(i) * 13.0); per *= 2.0; a *= 0.5; }
  gl_FragColor = vec4(gf(4.0, 0.0, 7), clamp(w * 1.25 - 0.1, 0.0, 1.0), gf(16.0, 100.0, 5), gf(4.0, 200.0, 6));
}`;

// Scattering look-up. PASS 0: Rayleigh of sun + moon incl. phase, PASS 1: Mie of the main body without phase. Units: km
const SCATTER_FRAG = /* glsl */`
varying vec2 vUv;
uniform vec3 uSunDir, uMoonDir; uniform vec2 uPower; uniform float uMie; uniform float uUseMoon;
const float RP = 6371.0, RA = 6471.0;
const vec3 KR = vec3(5.5e-3, 13.0e-3, 22.4e-3), KO = vec3(0.65e-3, 1.88e-3, 0.085e-3);
${DIR_GLSL}
float exitDist(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r; return -b + sqrt(max(b * b - c, 0.0)); }
vec3 dens(vec3 p) { float h = length(p) - RP; return vec3(exp(clamp(-h / 8.0, -60.0, 40.0)), exp(clamp(-h / 1.2, -60.0, 40.0)), max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
void scatter(vec3 r, vec3 s, out vec3 R, out vec3 M) {
  R = M = vec3(0.0); vec3 o = vec3(0.0, RP + 0.02, 0.0); float tmax = exitDist(o, r, RA), t0 = 0.0; vec3 od = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    float t1 = tmax * pow(float(i + 1) / 32.0, 2.0), dt = t1 - t0; vec3 p = o + r * (t0 + dt * 0.5); t0 = t1;
    vec3 st = dens(p) * dt; od += st;
    vec3 jd = vec3(0.0); float jm = exitDist(p, s, RA), j0 = 0.0;
    for (int j = 0; j < 16; j++) { float j1 = jm * pow(float(j + 1) / 16.0, 1.6); jd += dens(p + s * mix(j0, j1, 0.5)) * (j1 - j0); j0 = j1; }
    vec3 a = od + jd; vec3 att = exp(-(uMie * 1.1 * a.y + KR * a.x + KO * a.z));
    R += st.x * att; M += st.y * att;
    // cheap second-order term: light that already scattered once keeps filling the lower atmosphere
    R += st.x * exp(-(uMie * 0.6 * od.y + KR * od.x * 0.6)) * exp(-(KR * jd.x + KO * jd.z) * 0.35) * vec3(0.05, 0.07, 0.10);
  }
  R *= KR; M *= uMie;
}
void main() {
  vec3 d = mapDir(vUv), Rs, Ms, Rm, Mm; scatter(d, uSunDir, Rs, Ms); scatter(d, uMoonDir, Rm, Mm);
  float a = dot(d, uSunDir), b = dot(d, uMoonDir);
  vec3 c = PASS == 0 ? 0.0596831 * (Rs * (1.0 + a * a) * uPower.x + Rm * (1.0 + b * b) * uPower.y) : (uUseMoon > 0.5 ? Mm * uPower.y : Ms * uPower.x);
  gl_FragColor = vec4(min(c, vec3(500.0)), 1.0);
}`;

// The sky itself, shared by the bake and the dome. Expects uTime, uNoiseMap, envSkyUv.
const SKY_GLSL = /* glsl */`
uniform sampler2D uScatR, uScatM;
uniform vec3 uMieDir, uCloudKeyDir, uCloudKey, uCloudAmb, uCloudAmbLow, uAirglow, uCityDir;
uniform float uGold, uCover, uOvercast, uAurora, uCity, uRain; uniform vec2 uWind;
float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); } // 1 = isotropic
float shell(float y, float h) { float a = 6371.0 * y, c = 2.0 * 6371.0 * h + h * h; return c / (a + sqrt(a * a + c)); }
vec3 clearSky(vec3 d) {
  vec2 uv = envSkyUv(d); float mu = dot(d, uMieDir), g = 0.78;
  float pm = 0.1193662 * ((1.0 - g * g) * (mu * mu + 1.0)) / (pow(1.0 + g * g - 2.0 * mu * g, 1.5) * (2.0 + g * g)); pm /= 1.0 + 0.55 * pm;
  vec3 c = textureLod(uScatR, uv, 0.0).rgb + textureLod(uScatM, uv, 0.0).rgb * pm;
  c = max(mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))), c, 1.0 + 0.55 * uGold), 0.0); // richer colour at sunrise and sunset
  c += uAurora * vec3(0.007, 0.026, 0.021) * exp(-d.y * 6.0) * smoothstep(-0.9, 0.7, -d.z + 0.2 * d.x); // diffuse auroral glow, backlights the ships
  return c + uAirglow * (0.75 + 1.25 * exp(-d.y * 5.0));
}
float cityLobe(vec3 d) { float a = max(dot(normalize(d.xz + 1e-5), uCityDir.xz), -1.0); return exp((a - 1.0) * 7.0) + 0.5 * exp((a - 1.0) * 60.0); }
vec3 cityGlow(vec3 d) { return uCity * vec3(1.0, 0.56, 0.25) * cityLobe(d) * (0.13 * exp(-d.y * 26.0) + 0.045 * exp(-d.y * 6.5)); }

vec3 aurora(vec3 d, float jit) {
  vec3 sum = vec3(0.0), avg = vec3(0.0); float north = smoothstep(-0.75, 0.55, -d.z + 0.25 * d.x);
  if (north <= 0.0) return sum;
  for (int i = 0; i < AURORA_STEPS; i++) {
    float f = (float(i) + jit) * 40.0 / float(AURORA_STEPS);
    float t = (0.8 + pow(f, 1.4) * 0.0035) / (d.y * 2.0 + 0.32); vec2 p = d.xz * t;
    vec2 w = textureLod(uNoiseMap, p * 0.10 + uTime * vec2(0.0011, 0.0004), 2.0).ra - 0.5;     // large slow folds
    vec2 w2 = textureLod(uNoiseMap, p * 0.45 + vec2(uTime * 0.004, 0.0), 1.0).ra - 0.5;          // ripples
    float x = p.y * 1.35 + p.x * 0.25 + w.x * 3.2 + w2.x * 0.34;
    float band = abs(fract(x) - 0.5) * 2.0; band = pow(max(1.0 - band, 0.0), 5.0);                // thin curtains
    float rays = 0.35 + 1.3 * smoothstep(0.36, 0.7, textureLod(uNoiseMap, vec2(p.x * 1.3 + w.y * 2.0 + uTime * 0.006, x * 0.09), 0.5).b);
    float patchy = smoothstep(0.36, 0.62, textureLod(uNoiseMap, p * 0.13 + vec2(0.3, uTime * 0.0013), 2.0).a);
    float hgt = f / 40.0; vec3 tint = mix(vec3(0.10, 1.0, 0.42), vec3(0.62, 0.20, 0.95), smoothstep(0.18, 0.85, hgt));
    vec3 c = tint * band * rays * patchy; avg = mix(avg, c, 0.6);
    sum += avg * exp2(-f * 0.085) * smoothstep(0.0, 4.0, f);
  }
  return sum * (40.0 / float(AURORA_STEPS)) * north * smoothstep(0.0, 0.16, d.y) * uAurora * 0.05;
}

float cloudBase(vec2 p, float lod) { return textureLod(uNoiseMap, p * 0.085, lod - 2.4).r * 0.62 + textureLod(uNoiseMap, p * 0.27 + 0.31, lod).g * 0.38; }
// signed cloud field: > 0 inside. Flat base at h = 0, tops rounded off by h
float cloudField(vec2 p, float h, float lod, bool fine) {
  float c = cloudBase(p, lod) - mix(0.80, 0.42, uCover) - 0.05 * h - 0.42 * h * h * h;
  if (fine && c > -0.12) c -= (0.66 - textureLod(uNoiseMap, p * 0.62 + h * vec2(0.41, 0.33), lod + 1.2).g) * 0.30 * (0.35 + h) + (0.5 - textureLod(uNoiseMap, p * 0.55 - h * vec2(0.52, -0.31), lod + 1.0).b) * 0.16;
  return min(c, h * 1.5 - 0.02);
}
// rgb = colour of everything behind the clouds blended with the clouds, a = how much of space still shines through
vec4 skyCore(vec3 d, float px, float jit) {
  vec3 col = clearSky(d) + cityGlow(d); if (uAurora > 0.0) col += aurora(d, jit);
  vec3 bg = col; float space = 1.0; float mu = dot(d, uCloudKeyDir);
  float ph = 0.55 + 0.28 * hg(mu, 0.55) + 0.035 * hg(mu, 0.88); // soft body + silver lining
  vec3 cityUp = uCity * vec3(1.0, 0.56, 0.25) * 0.05 * cityLobe(d) * exp(-d.y * 3.0);
  // cirrus veil
  if (uOvercast < 1.0) {
    float t = shell(d.y, 8.5); vec2 p = d.xz * t + uWind * uTime * 0.012; float l = log2(max(t * px * 512.0 * 0.03, 1.0));
    vec2 q = vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6); float w = textureLod(uNoiseMap, q * 0.011, 0.0).a;
    float n = textureLod(uNoiseMap, vec2(q.x * 0.010, q.y * 0.045) + w * 0.35, l).r * 0.6 + textureLod(uNoiseMap, vec2(q.x * 0.045, q.y * 0.16) + w, l + 1.0).r * 0.4;
    float a = smoothstep(0.47, 0.80, n) * smoothstep(0.3, 0.62, w) * 0.55 * min(uCover * 2.5, 1.0) * exp(-t * 0.007);
    col = mix(col, uCloudKey * (0.20 + 0.10 * hg(mu, 0.7)) + uCloudAmb * 0.8 + bg * 0.25, a); space *= 1.0 - a;
  }
  // cumulus: short ray march through a slab, tops shaped by the noise
  if (uCover > 0.1 && uOvercast < 1.0) {
    float t0 = shell(d.y, 1.0), t1 = min(shell(d.y, 1.85), t0 + 10.0), ds = (t1 - t0) / float(CLOUD_STEPS);
    float lod = log2(max(t0 * px * 512.0 * 0.27, 1.0)) + 0.4 * log2(1.0 / max(d.y, 0.06));
    float T = 1.0, dist = t0, dw = 0.0, c0 = -0.02; vec3 acc = vec3(0.0); vec2 wo = uWind * uTime * 0.009; vec3 L = uCloudKeyDir; L.y = max(L.y, 0.12);
    if (t0 < 62.0) for (int i = 0; i < CLOUD_STEPS; i++) {
      // the field is treated as linear between samples, so edges are exact and need no dithering
      float t = t0 + (float(i) + 0.5 + jit) * ds, h = t * d.y + t * t / 12742.0 - 1.0; vec2 p = d.xz * t + wo;
      float c1 = cloudField(p, h, lod, true), a0 = max(c0, 0.0), a1 = max(c1, 0.0), fr = (c0 < 0.0 != c1 < 0.0) ? max(a0, a1) / (abs(c0 - c1) + 1e-5) : 1.0, od = 0.5 * (a0 + a1) * fr; bool inside = c1 > 0.0 && c0 < 0.0; c0 = c1;
      if (od <= 0.0001) continue;
      float tm = inside ? t - ds * fr * 0.8 : t - ds * 0.5; h = tm * d.y + tm * tm / 12742.0 - 1.0; p = d.xz * tm + wo;
      float s = max(cloudField(p + L.xz * 0.14, h + L.y * 0.14, lod, false) + 0.03, 0.0) * 7.0 + max(cloudField(p + L.xz * 0.45, h + L.y * 0.45, lod + 1.0, false) + 0.02, 0.0) * 14.0;
      float lit = 0.82 * exp(-s * 1.5) + 0.18 * exp(-s * 0.3);
      vec3 c = uCloudKey * 0.42 * lit * ph + mix(uCloudAmbLow, uCloudAmb, clamp(h * 1.3, 0.0, 1.0)) * 0.85 + cityUp * (1.2 - h);
      float a = 1.0 - exp(-od * ds * 130.0); acc += T * a * c; dw += T * a * tm; T *= 1.0 - a; if (T < 0.02) break;
    }
    float A = 1.0 - T;
    if (A > 0.001) { dist = dw / A; acc /= A; float aer = exp(-dist * 0.028); acc = mix(bg, acc, aer); float vis = A * smoothstep(62.0, 28.0, t0) * (1.0 - uOvercast); col = mix(col, acc, vis); space *= 1.0 - vis; }
  }
  // storm deck: rolling base seen from below, relief lit from the bright side, ragged scud underneath
  if (uOvercast > 0.0) {
    float t = shell(d.y, 1.1); float l = log2(max(t * px * 512.0 * 0.12, 1.0)) + 0.5 * log2(1.0 / max(d.y, 0.05)); vec2 p = d.xz * t + uWind * uTime * 0.016;
    vec2 w = textureLod(uNoiseMap, p * 0.035, 0.0).ra - 0.5; vec2 q = p + w * 2.6; vec2 L = normalize(uCloudKeyDir.xz + 1e-4) * 0.35;
    #define DECK(P) (textureLod(uNoiseMap, (P) * 0.052, l - 1.2).r * 0.55 + textureLod(uNoiseMap, (P) * 0.17, l + 0.5).g * 0.30 + textureLod(uNoiseMap, (P) * 0.36, l + 1.6).r * 0.15)
    float n = DECK(q), rel = (n - DECK(q + L)) * 3.0; float thick = smoothstep(0.34, 0.66, n);
    vec3 c = uCloudAmb * mix(1.45, 0.50, thick) * (1.0 + clamp(rel, -0.45, 0.6)) + uCloudKey * (0.10 * exp(-thick * 2.6)) * (0.35 + 0.5 * hg(mu, 0.6)) + cityUp;
    float sc = textureLod(uNoiseMap, (d.xz * shell(d.y, 0.55) + uWind * uTime * 0.03) * 0.16 + w * 0.4, l + 0.5).a * 0.6 + textureLod(uNoiseMap, d.xz * shell(d.y, 0.55) * 0.5 + uWind * uTime * 0.012, l + 1.5).g * 0.4;
    c = mix(c, uCloudAmb * 0.42 + cityUp, smoothstep(0.52, 0.72, sc) * 0.6);
    // rain curtains hanging near the horizon
    float az = atan(d.x, -d.z) * 0.15915494; float cur = textureLod(uNoiseMap, vec2(az * 3.0 + uTime * 0.0006 + d.y * 0.25, 0.23), 1.0).r;
    c = mix(c, uCloudAmb * 0.62, uRain * smoothstep(0.5, 0.68, cur) * exp(-d.y * 9.0) * 0.8);
    float a = uOvercast * (1.0 - smoothstep(0.02, 0.10, (0.36 - n) * (1.0 - uCover) * 8.0)); col = mix(col, c, a); space *= 1.0 - a;
  }
  return vec4(col, space);
}
`;
const BAKE_FRAG = /* glsl */`
#define CLOUD_STEPS 12
#define AURORA_STEPS 14
varying vec2 vUv; uniform float uTime; uniform sampler2D uNoiseMap;
${MAP_GLSL}${DIR_GLSL}${SKY_GLSL}
void main() { gl_FragColor = clamp(skyCore(mapDir(vUv), 0.005, 0.5), 0.0, 400.0); }`;

// Horizon colour per azimuth: wide blur of the lowest few degrees, plus sun glow scattered inside thick fog
const HAZE_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D uSky; uniform vec3 uKeyDir, uCloudKey; uniform float uFogGlow;
void main() {
  vec3 s = vec3(0.0); float ws = 0.0;
  for (int i = -6; i <= 6; i++) for (int j = 0; j < 5; j++) {
    float x = float(i) / 6.0, w = exp(-2.5 * x * x) * (1.0 - 0.15 * float(j));
    s += w * min(textureLod(uSky, vec2(vUv.x + x * 0.028, 0.085 + 0.032 * float(j)), 2.0).rgb, vec3(20.0)); ws += w;
  }
  float az = (vUv.x - 0.5) * 6.2831853, m = max(dot(vec3(sin(az), 0.0, -cos(az)), uKeyDir), 0.0);
  gl_FragColor = vec4(s / ws + uCloudKey * uFogGlow * (0.10 * pow(m, 8.0) + 0.04 * m * m), 1.0);
}`;

// the visible part of the sky, one frame at a time
const VIEW_VERT = /* glsl */`varying vec3 vD; uniform mat3 uViewMat; uniform vec2 uViewTan; void main(){ vD = vec3(position.xy * uViewTan, -1.0) * uViewMat; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const IGN = `float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n`;
const VIEW_FRAG = /* glsl */`
#define CLOUD_STEPS 32
#define AURORA_STEPS 30
varying vec3 vD; uniform float uTime; uniform sampler2D uNoiseMap;
${MAP_GLSL}${SKY_GLSL}
float bayer(ivec2 p) { int x = p.x ^ p.y; return (float(((x & 1) << 3) | ((p.y & 1) << 2) | (x & 2) | ((p.y & 2) >> 1)) + 0.5) / 16.0; } // 4x4 pattern, averaged out by the bicubic filter
void main() {
  vec3 d = normalize(vD); float px = length(fwidth(d)) * 0.7;
  if (d.y < -0.004 - 2.0 * px) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  d.y = max(d.y, 0.0); gl_FragColor = clamp(skyCore(d, px, bayer(ivec2(gl_FragCoord.xy))), 0.0, 400.0);
}`;
const DOME_VERT = /* glsl */`varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.9999999, p.w); }`;
const DOME_FRAG = ENV_GLSL + /* glsl */`
varying vec3 vD; uniform sampler2D uViewMap; uniform mat3 uViewMat; uniform vec2 uViewTan; uniform vec3 uSunDir, uMoonDir, uSunDisc, uMoonCol; uniform float uStars, uMoonPhase;
${IGN}
vec4 bicubic(sampler2D m, vec2 uv) { // B-spline in four bilinear taps
  vec2 s = vec2(textureSize(m, 0)), p = uv * s - 0.5, f = fract(p); p -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f), w1 = 4.0 - 6.0 * f * f + 3.0 * f * f * f, w3 = f * f * f, w2 = 6.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (p - 0.5 + w1 / g0) / s, b = (p + 1.5 + w3 / g1) / s; g0 /= 6.0; g1 /= 6.0;
  return (textureLod(m, a, 0.0) * g0.x + textureLod(m, vec2(b.x, a.y), 0.0) * g1.x) * g0.y + (textureLod(m, vec2(a.x, b.y), 0.0) * g0.x + textureLod(m, b, 0.0) * g1.x) * g1.y;
}
vec4 skySample(vec3 d) {
  vec3 c = uViewMat * d; vec2 uv = c.xy / max(-c.z, 1e-4) / uViewTan * 0.5 + 0.5;
  return c.z < 0.0 && all(greaterThan(uv, vec2(0.004))) && all(lessThan(uv, vec2(0.996))) ? bicubic(uViewMap, uv) : textureLod(uSkyMap, envSkyUv(d), 0.0);
}
void main() {
  vec3 d = normalize(vD); float px = length(fwidth(d)) * 0.7, j = ign(gl_FragCoord.xy);
  float hz = envSkyHaze(d); vec3 haze = envHaze(d);
  if (hz > 0.995) { gl_FragColor = vec4(haze * (1.0 + (j - 0.5) * 0.02), 1.0); return; }
  d.y = max(d.y, 0.0); vec4 s = skySample(d); vec3 sp = vec3(0.0);
  if (uStars > 0.0) { // Milky Way: a faint, dusty band
    vec3 gn = normalize(vec3(0.62, 0.45, 0.35)), ga = normalize(cross(gn, vec3(0.0, 1.0, 0.0))), gb = cross(gn, ga);
    float la = dot(d, gn), lo = atan(dot(d, ga), dot(d, gb)); vec2 q = vec2(lo * 0.477, la * 0.9);
    float n = textureLod(uNoiseMap, q, 1.0).r, m = textureLod(uNoiseMap, q * 3.0 + 0.2, 1.0).r;
    float band = exp(-la * la * 26.0) * (0.35 + 1.1 * n) * (0.55 + 0.9 * m), dust = smoothstep(0.42, 0.68, n * 0.6 + m * 0.4) * exp(-pow(la * 7.0 + (n - 0.5) * 3.0, 2.0));
    sp += uStars * 0.020 * vec3(0.80, 0.90, 1.10) * band * (1.0 - 0.75 * dust);
  }
  float am = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
  if (dot(uMoonCol, vec3(1.0)) > 0.0) {
    const float R = 0.0072;
    if (am < R * 1.1) {
      vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), u = cross(uMoonDir, r); vec2 q = vec2(dot(d, r), dot(d, u)) / R; float z = sqrt(max(1.0 - dot(q, q), 0.0));
      float a = acos(clamp(uMoonPhase * 2.0 - 1.0, -1.0, 1.0)); vec3 ld = vec3(sin(a) * 0.94, sin(a) * 0.34, cos(a));
      float tex = 0.55 + 0.75 * smoothstep(0.30, 0.62, textureLod(uNoiseMap, q * 0.13 + 0.4, 0.0).r) - 0.25 * textureLod(uNoiseMap, q * 0.35, 0.0).g;
      float lit = smoothstep(-0.02, 0.22, dot(vec3(q, z), ld)); float e = smoothstep(1.0, 1.0 - max(px / R, 0.02) * 1.5, length(q));
      sp = mix(sp, uMoonCol * (5.0 * tex * lit + 0.03), e);
    }
    sp += uMoonCol * (0.35 * exp(-am * 110.0) + 0.10 * exp(-am * 26.0) + 0.035 * exp(-am * 7.0)) * (0.3 + 0.7 * uMoonPhase);
  }
  float as = acos(clamp(dot(d, uSunDir), -1.0, 1.0)); const float SR = 0.0056;
  if (as < SR * 1.2) { float q = as / SR; sp += uSunDisc * smoothstep(1.0, 0.94, q) * (0.45 + 0.55 * sqrt(max(1.0 - q * q, 0.0))); }
  sp += uSunDisc * (0.005 * exp(-as * 60.0) + 0.0012 * exp(-as * 12.0));
  vec3 col = s.rgb + sp * s.a;
  gl_FragColor = vec4(min(mix(col, haze, hz) * (1.0 + (j - 0.5) * 0.025), vec3(400.0)), 1.0);
}`;

const STAR_VERT = ENV_GLSL + /* glsl */`
attribute vec4 aStar; varying vec3 vC; uniform float uStars, uPx;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.9999998, p.w);
  vec3 d = normalize(position); float mag = aStar.x;
  float tw = 1.0 + (0.12 + 0.5 * exp(-d.y * 5.0)) * sin(uTime * (3.0 + 5.0 * aStar.z) + aStar.w * 6.28) * (0.5 + 0.5 * sin(uTime * 1.7 + aStar.z * 40.0));
  float vis = textureLod(uSkyMap, envSkyUv(d), 0.0).a; float ext = exp(-0.10 / (d.y + 0.03));
  vC = mix(vec3(1.0, 0.72, 0.48), vec3(0.62, 0.78, 1.0), aStar.y) * mag * tw * vis * vis * ext * (1.0 - envSkyHaze(d)) * uStars;
  gl_PointSize = uPx * (1.5 + 1.6 * smoothstep(0.3, 2.5, mag));
  if (dot(vC, vec3(1.0)) < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const STAR_FRAG = /* glsl */`varying vec3 vC; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; gl_FragColor = vec4(vC * max(1.0 - dot(q, q), 0.0), 1.0); }`;
const LIGHT_FRAG = ENV_GLSL + /* glsl */`varying vec3 vD; uniform vec3 uWater;
void main() { vec3 d = normalize(vD); vec3 c = d.y > 0.0 ? envSkyLod(d, 1.0) : mix(uWater + envHaze(d) * 0.05, envHaze(d), pow(1.0 + d.y, 6.0) * 0.8); gl_FragColor = vec4(min(c, vec3(30.0)), 1.0); }`;

// sunlight left after passing the atmosphere (same constants as the scattering shader)
function transmittance(elevDeg, mie, out) {
  const y = Math.sin(THREE.MathUtils.degToRad(Math.max(elevDeg, -0.8))), R = 6371.02, ex = -R * y + Math.sqrt(R * R * y * y + 6471 * 6471 - R * R);
  let r = 0, m = 0, o = 0, t0 = 0;
  for (let i = 1; i <= 64; i++) { const t1 = ex * (i / 64) ** 2, t = (t0 + t1) / 2, dt = t1 - t0, h = Math.max(Math.sqrt(R * R + t * t + 2 * R * t * y) - 6371, 0); r += Math.exp(-h / 8) * dt; m += Math.exp(-h / 1.2) * dt; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt; t0 = t1; }
  return out.setRGB(Math.exp(-(5.5e-3 * r + 1.1 * mie * m + 0.65e-3 * o)), Math.exp(-(13e-3 * r + 1.1 * mie * m + 1.88e-3 * o)), Math.exp(-(22.4e-3 * r + 1.1 * mie * m + 0.085e-3 * o)));
}

const SKY_W = 1024, SKY_H = 256, SLICES = 8;

export function createEnv({ scene, renderer }) {
  const { smoothstep, lerp } = THREE.MathUtils;
  const v3 = () => new THREE.Vector3(), col = (r = 0, g = 0, b = 0) => new THREE.Color().setRGB(r, g, b);
  const target = (w, h, o = {}) => {
    const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, ...o });
    return t;
  };
  const mips = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
  const noiseRT = target(512, 512, { ...mips, wrapT: THREE.RepeatWrapping }), scatR = target(256, 128), scatM = target(256, 128);
  const skyRT = target(SKY_W, SKY_H, mips), hazeRT = target(256, 1), probeRT = target(16, 8, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

  const uniforms = {
    uTime: { value: 0 }, uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, uKeyColor: { value: col(1, 1, 1) },
    uAmbient: { value: col(0.3, 0.35, 0.4) }, uHorizon: { value: col() }, uZenith: { value: col() },
    uFogDensity: { value: 0 }, uFogHeight: { value: 100 }, uFogBank: { value: 0 },
    uSkyMap: { value: skyRT.texture }, uHazeMap: { value: hazeRT.texture }, uNoiseMap: { value: noiseRT.texture },
    uLightPos: { value: Array.from({ length: MAX_LIGHTS }, v3) }, uLightDir: { value: Array.from({ length: MAX_LIGHTS }, v3) },
    uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, -1)) },
  };
  // private to the sky; the bake never sees uSkyMap/uHazeMap, so it cannot feed back into itself
  const sky = {
    uTime: uniforms.uTime, uNoiseMap: uniforms.uNoiseMap, uScatR: { value: scatR.texture }, uScatM: { value: scatM.texture },
    uMieDir: { value: v3() }, uCloudKeyDir: { value: v3() }, uCloudKey: { value: col() }, uCloudAmb: { value: col() }, uCloudAmbLow: { value: col() }, uAirglow: { value: col() }, uCityDir: { value: v3() },
    uGold: { value: 0 }, uCover: { value: 0 }, uOvercast: { value: 0 }, uAurora: { value: 0 }, uCity: { value: 0 }, uRain: { value: 0 }, uWind: { value: new THREE.Vector2() },
  };
  const own = { uSunDir: { value: v3() }, uMoonDir: { value: v3() }, uSunDisc: { value: col() }, uMoonCol: { value: col() }, uStars: { value: 0 }, uMoonPhase: { value: 1 }, uPx: { value: 1 }, uPower: { value: new THREE.Vector2() }, uMie: { value: 0 }, uUseMoon: { value: 0 }, uFogGlow: { value: 0 }, uWater: { value: col() }, uViewMap: { value: null }, uViewMat: { value: new THREE.Matrix3() }, uViewTan: { value: new THREE.Vector2(1, 1) } };

  const fsCam = new THREE.Camera(), fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fsScene = new THREE.Scene(); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
  const pass = (fragmentShader, u, defines = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms: u, defines, depthTest: false, depthWrite: false });
  const noiseMat = pass(NOISE_FRAG, {}), scatMatR = pass(SCATTER_FRAG, own, { PASS: 0 }), scatMatM = pass(SCATTER_FRAG, own, { PASS: 1 }), bakeMat = pass(BAKE_FRAG, sky);
  const hazeMat = pass(HAZE_FRAG, { uSky: { value: skyRT.texture }, uKeyDir: uniforms.uKeyDir, uCloudKey: sky.uCloudKey, uFogGlow: own.uFogGlow });
  const probeMat = pass(`varying vec2 vUv; uniform sampler2D uSky; void main(){ gl_FragColor = textureLod(uSky, vUv, 5.0); }`, { uSky: { value: skyRT.texture } });
  const blit = (mat, rt) => {
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false;
    fsMesh.material = mat; renderer.setRenderTarget(rt); renderer.render(fsScene, fsCam); renderer.setRenderTarget(prev); renderer.autoClear = ac;
  };
  const viewRT = target(640, 360, { wrapS: THREE.ClampToEdgeWrapping }); own.uViewMap.value = viewRT.texture;
  const viewMat = new THREE.ShaderMaterial({ vertexShader: VIEW_VERT, fragmentShader: VIEW_FRAG, uniforms: { ...sky, uViewMat: own.uViewMat, uViewTan: own.uViewTan }, depthTest: false, depthWrite: false });
  const buf = new THREE.Vector2(), MARGIN = 1.06; // a little wider than the camera: it may still move after env.update()
  const renderView = camera => {
    renderer.getDrawingBufferSize(buf); const k = Math.min(1, 1920 / buf.x) * env.skyScale, w = Math.max(64, Math.round(buf.x * k)), h = Math.max(64, Math.round(buf.y * k));
    if (viewRT.width !== w || viewRT.height !== h) viewRT.setSize(w, h);
    camera.updateWorldMatrix(true, false); own.uViewMat.value.setFromMatrix4(camera.matrixWorld).transpose();
    const e = camera.projectionMatrix.elements; own.uViewTan.value.set(MARGIN / e[0], MARGIN / e[5]); blit(viewMat, viewRT);
  };
  let slice = 0;
  const bakeSlice = () => {
    skyRT.scissorTest = true; skyRT.scissor.set(slice * SKY_W / SLICES, 0, SKY_W / SLICES, SKY_H); blit(bakeMat, skyRT); skyRT.scissorTest = false;
    if (++slice === SLICES) { slice = 0; blit(hazeMat, hazeRT); }
  };
  const bakeAll = () => { skyRT.scissorTest = false; blit(bakeMat, skyRT); blit(hazeMat, hazeRT); slice = 0; };
  if (renderer) blit(noiseMat, noiseRT);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x223344, 1);
  scene.add(sun, sun.target, hemi);

  // drawn last among opaque objects, at the far plane: only visible sky pixels are shaded
  const domeGeo = new THREE.SphereGeometry(1000, 48, 24);
  const dome = new THREE.Mesh(domeGeo, new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, side: THREE.BackSide, depthWrite: false, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG }));
  dome.frustumCulled = false; dome.renderOrder = 1000; dome.name = 'sky';
  const N = 9000, sp = new Float32Array(N * 3), sa = new Float32Array(N * 4); let seed = 1942; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gal = new THREE.Vector3(0.62, 0.45, 0.35).normalize(), v = v3();
  for (let i = 0; i < N; i++) {
    do { const y = rnd(), a = rnd() * 6.2831853, r = Math.sqrt(1 - y * y); v.set(r * Math.cos(a), y, r * Math.sin(a)); } while (rnd() > 0.45 + 0.55 * Math.exp(-(v.dot(gal) ** 2) * 14));
    v.multiplyScalar(1000).toArray(sp, i * 3); sa.set([Math.min(0.045 * Math.pow(Math.max(rnd(), 1e-4), -0.62), 4), rnd(), rnd(), rnd()], i * 4);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); starGeo.setAttribute('aStar', new THREE.BufferAttribute(sa, 4));
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({ uniforms: { ...uniforms, uStars: own.uStars, uPx: own.uPx }, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  stars.frustumCulled = false; stars.renderOrder = -100; dome.add(stars); scene.add(dome);

  // small scene that turns the baked sky into image based lighting
  const iblScene = new THREE.Scene(), iblDome = new THREE.Mesh(domeGeo, new THREE.ShaderMaterial({ uniforms: { ...uniforms, uWater: own.uWater }, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: DOME_VERT, fragmentShader: LIGHT_FRAG }));
  iblDome.frustumCulled = false; iblScene.add(iblDome);
  const pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null; let ibl = null;

  const probe = new Float32Array(16 * 8 * 4);
  const measure = () => { // mean radiance of horizon, zenith and the cosine weighted hemisphere, clouds and aurora included
    blit(probeMat, probeRT); renderer.readRenderTargetPixels(probeRT, 0, 0, 16, 8, probe);
    const amb = [0, 0, 0], hor = [0, 0, 0], zen = [0, 0, 0]; let w = 0, wh = 0, wz = 0;
    for (let y = 0; y < 8; y++) {
      const v0 = y / 8, v1 = (y + 1) / 8, s0 = Math.sin(v0 * v0 * Math.PI / 2), s1 = Math.sin(v1 * v1 * Math.PI / 2), cw = s1 * s1 - s0 * s0;
      for (let x = 0; x < 16; x++) for (let c = 0; c < 3; c++) { const p = Math.min(probe[(y * 16 + x) * 4 + c], 8); if (!(p >= 0)) continue; amb[c] += p * cw; if (y < 2) hor[c] += p; if (y > 5) zen[c] += p; if (!c) { w += cw; if (y < 2) wh++; if (y > 5) wz++; } }
    }
    if (!w) return;
    uniforms.uAmbient.value.setRGB(...amb.map(a => a / w)); uniforms.uHorizon.value.setRGB(...hor.map(a => a / wh)); uniforms.uZenith.value.setRGB(...zen.map(a => a / wz));
  };

  const POOL = 4, flashes = Array.from({ length: POOL }, () => ({ pos: v3(), color: col(), intensity: 0, duration: 1, t: 2 })); let spots = [], next = 0;
  const patched = new WeakSet(), defaultKey = THREE.Material.prototype.customProgramCacheKey, sunT = col(), moonT = col(), tmp = col();
  const setLight = (i, pos, dir, c, k, a) => { uniforms.uLightPos.value[i].copy(pos); if (dir) uniforms.uLightDir.value[i].copy(dir).normalize(); uniforms.uLightCol.value[i].set(c.r * k, c.g * k, c.b * k, a); };
  const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  const env = {
    uniforms, sun, hemi, dome, stars, conditions: { ...DEFAULT_CONDITIONS }, exposure: 1, isNight: false,
    skyScale: 0.42, // resolution of the visible clouds relative to the screen: 0.3 low, 0.42 default, 0.6 high
    setConditions(c) {
      const k = env.conditions = { ...DEFAULT_CONDITIONS, ...c }, u = uniforms;
      env.exposure = k.exposure; const night = env.isNight = k.sunElev < -4;
      const mie = 0.0024 * k.turbidity, over = smoothstep(k.cloudCover, 0.68, 0.95), moonUp = smoothstep(k.moonElev, -2, 6), phase = 0.3 + 0.7 * k.moonPhase;
      azElToDir(k.sunAz, k.sunElev, own.uSunDir.value); azElToDir(k.moonAz, k.moonElev, own.uMoonDir.value);
      // key light
      transmittance(k.sunElev, mie, sunT).multiplyScalar(4.2 * smoothstep(k.sunElev, -4, 1.5)); transmittance(k.moonElev, mie, moonT); moonT.setRGB(moonT.r * 0.80, moonT.g * 0.92, moonT.b * 1.15).multiplyScalar(0.20 * moonUp * phase);
      const key = sky.uCloudKey.value, moonKey = night && moonUp > 0.02;
      if (night) key.copy(moonT); else key.copy(sunT);
      if (night && !moonKey) { azElToDir(k.aurora > 0 ? 350 : 200, 55, u.uKeyDir.value); key.setRGB(0.020 + 0.012 * k.aurora, 0.026 + 0.085 * k.aurora, 0.036 + 0.045 * k.aurora); } // aurora or starlight
      else azElToDir(night ? k.moonAz : k.sunAz, Math.max(night ? k.moonElev : k.sunElev, 2), u.uKeyDir.value);
      const kl = lum(key); key.lerp(tmp.setRGB(kl * 0.95, kl, kl * 1.06), 0.72 * over); // a closed deck lets no colour through
      sky.uCloudKeyDir.value.copy(u.uKeyDir.value); u.uKeyColor.value.copy(key).multiplyScalar(1 - 0.96 * over);
      if (night && !moonKey) key.multiplyScalar(0.35);
      // scattering
      own.uPower.value.set(22 * smoothstep(k.sunElev, -18, -8), 22 * 0.022 * moonUp * phase * (night ? 1 : 0)); own.uMie.value = mie; own.uUseMoon.value = night ? 1 : 0; sky.uMieDir.value.copy(night ? own.uMoonDir.value : own.uSunDir.value);
      const dark = 1 - smoothstep(k.sunElev, -10, 0); sky.uAirglow.value.setRGB(0.0065, 0.0110, 0.0200).multiplyScalar(dark);
      own.uSunDisc.value.copy(sunT).multiplyScalar(k.sunElev > -1 ? 70 : 0); own.uMoonCol.value.setRGB(1, 0.95, 0.86).multiplyScalar(0.55 * dark * moonUp); own.uMoonPhase.value = k.moonPhase; own.uStars.value = k.stars * dark;
      sky.uGold.value = (1 - smoothstep(k.sunElev, 3, 16)) * (1 - dark) * (1 - over); sky.uCover.value = k.cloudCover; sky.uOvercast.value = over; sky.uAurora.value = k.aurora * dark; sky.uCity.value = k.cityGlow * dark; sky.uRain.value = k.rain; azElToDir(k.cityGlowAz, 0, sky.uCityDir.value);
      const wd = THREE.MathUtils.degToRad(k.windDir + 180); sky.uWind.value.set(Math.sin(wd), -Math.cos(wd)); // wind comes FROM windDir
      u.uFogDensity.value = k.fogDensity; u.uFogHeight.value = k.fogHeight; u.uFogBank.value = smoothstep(k.fogDensity, 0.00015, 0.0004); own.uFogGlow.value = u.uFogBank.value * (1 - 0.6 * over);
      own.uWater.value.set(k.waterDeep).multiplyScalar(night ? 0.05 : 0.6);
      if (renderer) {
        blit(scatMatR, scatR); blit(scatMatM, scatM);
        // first bake a cloudless sky to learn how much light falls on the clouds, then the real one
        sky.uCover.value = sky.uOvercast.value = 0; bakeAll(); measure(); sky.uCover.value = k.cloudCover; sky.uOvercast.value = over;
        const a = sky.uCloudAmb.value.copy(u.uAmbient.value), g = lum(a) + 0.10 * lum(key) * Math.max(u.uKeyDir.value.y, 0.15); a.lerp(tmp.setRGB(g * 0.88, g * 0.99, g * 1.15), 0.35 + 0.6 * over); sky.uCloudAmbLow.value.copy(a).multiplyScalar(0.5);
        bakeAll(); measure();
        const old = ibl; ibl = pmrem.fromScene(iblScene, 0, 1, 2000); scene.environment = ibl.texture; scene.environmentIntensity = 1; old?.dispose();
      }
      sun.color.copy(u.uKeyColor.value); sun.intensity = 1;
      hemi.color.copy(u.uAmbient.value); hemi.groundColor.copy(u.uAmbient.value).multiplyScalar(0.35); hemi.intensity = night ? (moonKey ? 6 : 8) : 0.6; // small fill, the environment map does the rest
    },
    // persistent spots (searchlights): [{pos, dir, color, intensity, angle}]
    setSpots(list) { spots = list || []; for (const s of spots) if (!s.color?.isColor) s.color = new THREE.Color(s.color ?? 0xffffff); },
    // short point-light flash (explosion, gun, star shell)
    addFlash(pos, color, intensity, duration) { const f = flashes[next++ % POOL]; f.pos.copy(pos); f.color.set(color); f.intensity = intensity; f.duration = Math.max(duration, 1e-3); f.t = 0; },
    // adds shared fog + dynamic lights to a built-in material (keeps an existing onBeforeCompile)
    patch(material) {
      if (patched.has(material)) return material; patched.add(material);
      const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey, prevSrc = prevKey === defaultKey ? String(prev) : null;
      material.fog = false;
      material.onBeforeCompile = (s, r) => {
        prev?.call(material, s, r);
        Object.assign(s.uniforms, uniforms);
        // the real shaded normal when the material has one, otherwise the facet normal
        const n = /#include <normal_fragment_begin>|vec3 normal\s*=/.test(s.fragmentShader) ? 'inverseTransformDirection(normal, viewMatrix)' : 'normalize(cross(dFdx(vEnvWP), dFdy(vEnvWP)))';
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEnvWP;')
          .replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 ewp = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              ewp = batchingMatrix * ewp;
            #endif
            #ifdef USE_INSTANCING
              ewp = instanceMatrix * ewp;
            #endif
            vEnvWP = (modelMatrix * ewp).xyz; }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEnvWP;\n' + ENV_GLSL)
          .replace('#include <opaque_fragment>', `
            outgoingLight += diffuseColor.rgb * envLights(vEnvWP, ${n});
            outgoingLight = envFog(outgoingLight, vEnvWP);
            #include <opaque_fragment>`);
      };
      material.customProgramCacheKey = () => 'env|' + (prevSrc ?? prevKey.call(material));
      return material;
    },
    update(dt, camera) {
      uniforms.uTime.value += dt; dome.position.copy(camera.position);
      sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(uniforms.uKeyDir.value, 1000);
      if (renderer) { own.uPx.value = renderer.getPixelRatio(); if (dt > 0) bakeSlice(); renderView(camera); }
      let i = 0;
      for (const f of flashes) if ((f.t += dt) < f.duration && i < MAX_LIGHTS) { const e = 1 - f.t / f.duration; setLight(i++, f.pos, null, f.color, f.intensity * e * e, -1); }
      for (let s = 0; s < spots.length && i < MAX_LIGHTS; s++) { const q = spots[s]; setLight(i++, q.pos, q.dir, q.color, q.intensity, q.angle ? Math.cos(q.angle) : -1); }
      for (; i < MAX_LIGHTS; i++) uniforms.uLightCol.value[i].set(0, 0, 0, -1);
    },
  };
  env.setConditions({});
  return env;
}
