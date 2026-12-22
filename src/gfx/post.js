// Optics and post-processing: HDR scene render -> bloom -> one combined "lens + grade" pass.
//
// Credits (code really adapted here):
// - Water drops: "Heartfelt" by Martijn Steinrucken aka BigWings, https://www.shadertoy.com/view/ltffzl, CC BY-NC-SA 3.0
// - Underwater caustics: "Tileable Water Caustic" by Dave Hoskins (after joltz0r), https://www.shadertoy.com/view/MdlXz8
//   (Shadertoy default licence CC BY-NC-SA 3.0)
// - ACES fit: Stephen Hill (selfshadow/ltc_code), as shipped in three.js, MIT
// - Bloom filter kernels after Jorge Jimenez, "Next Generation Post Processing in Call of Duty: Advanced Warfare" (technique only)
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const SCOPE_RADIUS = 0.46; // of min(w, h)
const VIEWS = { bridge: 0, binoculars: 1, gun: 2, scope: 3 };
const QUALITY = {
  low: { maxRatio: 1, scale: 0.75, samples: 2, bloomDiv: 4, mips: 4, detail: 0 },
  medium: { maxRatio: 1, scale: 1, samples: 4, bloomDiv: 2, mips: 5, detail: 1 },
  high: { maxRatio: 1.5, scale: 1, samples: 4, bloomDiv: 2, mips: 6, detail: 1 },
};

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// 13-tap downsample. KARIS: firefly-suppressing average + soft threshold for the first bloom level
const DOWN = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uExposure; uniform float uThreshold;
vec3 s(float x, float y) { return min(max(texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb, 0.0), 200.0); }
#ifdef KARIS
vec4 w(vec3 c) { float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * uExposure); return vec4(c, 1.0) * k; }
#endif
void main() {
  vec3 a = s(-2.,2.), b = s(0.,2.), c = s(2.,2.), d = s(-2.,0.), e = s(0.,0.), f = s(2.,0.), g = s(-2.,-2.), h = s(0.,-2.), i = s(2.,-2.);
  vec3 j = s(-1.,1.), k = s(1.,1.), l = s(-1.,-1.), m = s(1.,-1.);
#ifdef KARIS
  vec4 t = w((j + k + l + m) * 0.25) * 0.5 + (w((a + b + d + e) * 0.25) + w((b + c + e + f) * 0.25) + w((d + e + g + h) * 0.25) + w((e + f + h + i) * 0.25)) * 0.125;
  vec3 o = t.rgb / t.a;
  float br = max(o.r, max(o.g, o.b)) * uExposure, knee = uThreshold * 0.5;
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee); soft = soft * soft / (4.0 * knee + 1e-4);
  o *= max(soft, br - uThreshold) / max(br, 1e-4);
#else
  vec3 o = (j + k + l + m) * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + e * 0.125;
#endif
  gl_FragColor = vec4(o, 1.0);
}`;

const UP = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uGain;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() {
  vec3 o = s(0.,0.) * 4. + (s(-1.,0.) + s(1.,0.) + s(0.,1.) + s(0.,-1.)) * 2. + s(-1.,1.) + s(1.,1.) + s(-1.,-1.) + s(1.,-1.);
  gl_FragColor = vec4(o / 16. * uGain, 1.0);
}`;

const COMMON = /* glsl */`#define S(a, b, t) sstep(a, b, t)
float sstep(float a, float b, float t) { t = clamp((t - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float h1(float t) { return fract(sin(t * 12345.564) * 7658.76); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 N13(float p) {
  vec3 p3 = fract(vec3(p) * vec3(.1031, .11369, .13787)); p3 += dot(p3, p3.yzx + 19.19);
  return fract(vec3((p3.x + p3.y) * p3.z, (p3.x + p3.z) * p3.y, (p3.y + p3.z) * p3.x));
}
`;

// Lens water, half resolution: xy = refraction normal, z = drop, w = wiped trail
const DROPS = /* glsl */`
varying vec2 vUv; uniform vec2 uHalf; uniform float uTime, uDetail;
${COMMON}
// ---- Heartfelt drops (BigWings) ----
float saw(float b, float t) { return S(0., b, t) * S(1., b, t); }
vec2 dropLayer(vec2 uv, float t) {
  vec2 UV = uv; uv.y += t * 0.75;
  vec2 a = vec2(6., 1.), grid = a * 2., id = floor(uv * grid);
  uv.y += h1(id.x); id = floor(uv * grid);
  vec3 n = N13(id.x * 35.2 + id.y * 2376.1);
  vec2 st = fract(uv * grid) - vec2(.5, 0);
  float x = n.x - .5, y = UV.y * 20., wiggle = sin(y + sin(y));
  x += wiggle * (.5 - abs(x)) * (n.z - .5); x *= .7;
  float ti = fract(t + n.z); y = (saw(.85, ti) - .5) * .9 + .5;
  float d = length((st - vec2(x, y)) * a.yx), mainDrop = S(.4, .0, d);
  float r = sqrt(S(1., y, st.y)), cd = abs(st.x - x);
  float trail = S(.23 * r, .15 * r * r, cd), front = S(-.02, .02, st.y - y);
  trail *= front * r * r;
  y = fract(UV.y * 10.) + (st.y - .5);
  float droplets = S(.3, 0., length(st - vec2(x, y)));
  return vec2(mainDrop + droplets * r * front, trail);
}
float staticDrops(vec2 uv, float t) {
  vec2 id = floor(uv); uv = fract(uv) - .5;
  vec3 n = N13(id.x * 107.45 + id.y * 3543.654);
  return S(.3, 0., length(uv - (n.xy - .5) * .7)) * fract(n.z * 10.) * saw(.025, fract(t + n.z));
}
uniform vec3 uDropAmt; // static, big runners, small runners
vec2 drops(vec2 uv, float t) {
  float s = (staticDrops(uv * 38., t) + staticDrops(uv * 17. + 7.3, t * .6)) * uDropAmt.x;
  vec2 m1 = dropLayer(uv, t) * uDropAmt.y, m2 = uDetail > 0.5 ? dropLayer(uv * 1.85, t) * uDropAmt.z : vec2(0.);
  return vec2(S(.3, 1., s + m1.x + m2.x), max(m1.y, m2.y));
}
void main() {
  vec2 p = (vUv - .5) * 2.1 * uHalf; float t = uTime * .2;
  vec2 c = drops(p, t), e = vec2(.0024, 0.);
  vec2 n = vec2(drops(p + e, t).x - c.x, drops(p + e.yx, t).x - c.x);
  gl_FragColor = vec4(n / (1. + length(n) * 1.6), c);
}`;

// All positions are "p": centred, y up, 1 unit = min(w, h) of the canvas.
const FINAL = /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tBlurA, tBlurB, tDust, tDrops;
uniform vec2 uHalf;      // canvas half size in p units
uniform vec2 uCrop;      // rendered scene area in p units
uniform vec2 uTexel;     // one scene texel in uv
uniform float uPx;       // one canvas pixel in p units
uniform int uView;
uniform float uTime, uExposure, uBloom, uWet, uSheet, uLevel, uUnder, uDepth, uNight, uFlash, uFade, uGrain, uDetail;
uniform vec3 uShake;     // xy offset, z rotation
uniform float uZoom;
uniform vec2 uLook;      // view direction in p units, for particle parallax
uniform vec3 uWaterLight, uWaterTint;
${COMMON}float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.0), f.x), f.y);
}

// ---- Tileable water caustic (Dave Hoskins) ----
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250., i = p; float c = 1.;
  for (int n = 0; n < 4; n++) {
    float k = t * (1. - 3.5 / float(n + 1));
    i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + k) / .005), p.y / (cos(i.y + k) / .005)));
  }
  c = 1.17 - pow(c / 4., 1.4); return pow(abs(c), 8.);
}

vec2 toUv(vec2 p) { return clamp(p / uCrop + .5, uTexel, 1. - uTexel); }
// blur 0 = sharp, 1 = quarter-res, 2 = eighth-res
vec3 blurred(vec2 uv, float blur) {
  if (blur < 0.004) return texture2D(tScene, uv).rgb;
  vec3 a = texture2D(tBlurA, uv).rgb;
  return blur < 1. ? mix(texture2D(tScene, uv).rgb, a, blur) : mix(a, texture2D(tBlurB, uv).rgb, min(blur - 1., 1.));
}
vec3 aces(vec3 c) {
  const mat3 A = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
  const mat3 B = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602));
  c = A * (c / 0.6);
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  return clamp(B * c, 0., 1.);
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

// What the lens sees below the surface
vec3 underwater(vec3 scene, vec2 p) {
  float d0 = max(uDepth, 0.), d = d0 / (1. + d0 / 14.); // the eye adapts: the gloom deepens but never goes fully black
  vec3 ext = vec3(.34, .062, .075);
  vec3 light = uWaterLight * exp(-ext * d) * (1. + 1.5 * S(8., 45., d0));
  float up = clamp(p.y / (2. * uHalf.y) + .5, 0., 1.);
  vec3 scatter = light * uWaterTint * mix(.16, 1.0, up * up);
  float murk = vn(p * 2.3 + uLook * .6 + vec2(uTime * .05, -uTime * .03)) * .6 + vn(p * 5.1 + uLook + vec2(-uTime * .07, uTime * .04)) * .4;
  scatter *= .45 + 1.1 * murk;
  // shafts fan out from a point far above the frame and swing with the waves
  vec2 o = p - vec2(.25, 1.25); float a = o.x / max(-o.y, .05);
  float sx = a * 11. + uLook.x * .5;
  float ray = vn(vec2(sx * 1.3 + uTime * .22, uTime * .35)) * .6 + vn(vec2(sx * 3.1 - uTime * .31, 7. + uTime * .27)) * .4;
  ray = (S(.42, .85, ray) + .35 * S(.5, .9, vn(vec2(sx * 7. + uTime * .4, 3. + uTime * .5)))) * S(-.65, .65, p.y) * exp(-d * .10);
  scatter += light * (uWaterTint * 1.25 + .035) * ray;
  // surface shimmer near the top of the view
  if (uDetail > .5) {
    float persp = 1. / max(1.15 - p.y - .35 * d * .1, .3);
    float c = caustic(vec2(p.x * persp + uLook.x * .2, persp * 1.3) * .8, uTime * .6 + 23.);
    scatter += light * (uWaterTint * 2. + .08) * min(c, 1.5) * S(-.1, .5, p.y) * .32 * exp(-d * .22);
  }
  // marine snow: three parallax layers
  float snow = 0.;
  for (int i = 0; i < 3; i++) {
    float fi = float(i), sc = 5. + fi * 5.;
    vec2 q = p * sc + uLook * sc * (1. - fi * .25) + vec2(uTime * (.12 + .05 * fi) + sin(uTime * .4 + fi) * .3, uTime * (.10 - .03 * fi) + fi * 13.);
    vec2 id = floor(q), f = fract(q) - .5; float r = h2(id + fi * 57.);
    vec2 c = (vec2(h2(id + 3.1), h2(id + 9.7)) - .5) * .7;
    float rad = mix(.015, .06, pow(fract(r * 7.), 3.)) * (1.2 - fi * .15);
    snow += step(.35, r) * S(rad, 0., length((f - c) * vec2(1., 1. + .5 * fract(r * 3.)))) * (.75 - .2 * fi);
  }
  scatter += (light * (uWaterTint * 2. + .1) + .002 / uExposure * vec3(.4, 1., 1.)) * snow * .55;
  // the scene survives only as a dim, soft ghost
  vec3 T = exp(-ext * (2.5 + d * 2.)) * .42 * exp(-d0 * .95);
  return scene * T + scatter;
}

void main() {
  vec2 p = (vUv - .5) * 2. * uHalf;
  float cs = cos(uShake.z), sn = sin(uShake.z);
  vec2 ps = mat2(cs, sn, -sn, cs) * p * uZoom + uShake.xy;
  float q = length(p) / ${SCOPE_RADIUS};

  // ---- view geometry ----
  float ca = 0., edgeBlur = 0., mask = 1., shade = 1.;
  if (uView == 3) {
    float q2 = min(q * q, 1.21), q6 = q2 * q2 * q2;
    ps *= 1. + .062 * q6;                     // < 0.3 % inside 60 % of the radius
    ca = .0009 + .0065 * q2 * q2;
    edgeBlur = S(.72, 1., q) * .55;
    mask = 1. - S(1. - 2.5 * uPx / ${SCOPE_RADIUS}, 1., q);
    vec2 sway = vec2(sin(uTime * .37), cos(uTime * .29)) * .006; // the eye is never quite centred
    float qe = length(p + sway) / ${SCOPE_RADIUS};
    shade = mix(1., .10, S(.80, 1.015, qe)) * (1. - .16 * qe * qe);
  } else if (uView == 1) {
    float off = clamp(uHalf.x - .47, 0., .33);
    float d = min(length(p - vec2(off, 0.)), length(p + vec2(off, 0.)));
    // soft union so the nose notch is rounded like two merging images
    float dl = length(p + vec2(off, 0.)), dr = length(p - vec2(off, 0.)), k = .05;
    float hh = clamp(.5 + .5 * (dr - dl) / k, 0., 1.); d = mix(dr, dl, hh) - k * hh * (1. - hh);
    mask = 1. - S(.452, .482, d); shade = mix(1., .45, S(.37, .475, d)); edgeBlur = S(.36, .48, d) * .8; ca = .0022 * S(.2, .48, d);
  } else if (uView == 2) {
    float d = length(p / vec2(mix(uHalf.x, .5, .35), .5)); // tunnel vision over the sights
    shade = mix(1., .26, S(.55, 1.35, d)); edgeBlur = S(.6, 1.25, d) * .9;
  } else {
    float d = length(p / uHalf); shade = 1. - .20 * S(.55, 1.45, d);
  }

  vec3 col = vec3(0.);
  if (mask > 0.) {
    // ---- water on the lens ----
    vec2 refr = vec2(0.); float blur = edgeBlur, glint = 0., film = 0.;
    if (uWet > .003 && uUnder < 1.) {
      vec4 dr = texture2D(tDrops, vUv); vec2 n = dr.xy, c = dr.zw;
      refr += n * .30;
      float body = S(.02, .35, c.x);
      film = S(.25, .95, uWet) * (1. - max(body, S(.05, .5, c.y)));
      blur = mix(max(blur, film * 1.25), edgeBlur * .4, max(body, S(0., .4, c.y)));
      glint = clamp(dot(n, vec2(-.5, .85)) * 1.6, -.14, .55) * body;
    }
    // sheet draining off after the head breaks the surface: rippling curtain, thinning from the top
    float tint = 0.;
    if (uSheet > .003) {
      float drain = mix(-.75, .85, uSheet);
      float edge = drain + (vn(vec2(p.x * 5., uTime * .9)) - .5) * .30 + (vn(vec2(p.x * 17., uTime * 1.7)) - .5) * .10;
      float body = S(edge + .10, edge - .06, p.y);
      vec2 sp = vec2(p.x * 7., p.y * 2.2 + uTime * 2.6);
      float a = vn(sp), dx = vn(sp + vec2(.12, 0.)) - a, dy = vn(sp + vec2(0., .12)) - a;
      float lip = exp(-pow((p.y - edge) * 22., 2.));
      refr += (vec2(dx, dy) * .32 * body + vec2(0., lip * .05)) * min(uSheet * 2.5, 1.);
      blur = max(blur, body * 1.1 * uSheet); tint = body * .45 * uSheet; glint += (lip * .16 + max(dx + dy, 0.) * .5 * body) * uSheet;
    }
    // ---- waterline crossing the lens ----
    float under = uUnder;
    if (uUnder < 1. && uLevel > -1.) {
      float line = uLevel + sin(p.x * 5. + uTime * 2.3) * .022 + sin(p.x * 11.3 - uTime * 3.7) * .010 + (vn(vec2(p.x * 7., uTime * 1.6)) - .5) * .035;
      float dl = p.y - line;
      under = S(.006, -.006, dl);
      float men = exp(-abs(dl) * 26.);          // meniscus climbing the glass
      refr.y += men * .075 * sign(dl); blur = max(blur, men * .9); glint += men * S(.0, .02, dl) * .22;
    }
    if (under > 0.) {
      vec2 w = vec2(vn(p * 6. + uTime * .8) - .5, vn(p * 6. + 40. - uTime * .7) - .5);
      refr = refr * (1. - under) + w * .03 * under; film *= 1. - under; tint *= 1. - under; glint *= 1. - under; blur = mix(blur, 1.7, under);
    }

    vec2 sp = ps + refr;
    if (ca > 0.) {
      vec2 r = toUv(sp * (1. + ca)), g = toUv(sp), b = toUv(sp * (1. - ca * 1.15));
      col = vec3(blurred(r, blur).r, blurred(g, blur).g, blurred(b, blur).b);
    } else col = blurred(toUv(sp), blur);
    col = max(col, 0.);
    vec2 buv = toUv(sp);
    col += texture2D(tBloom, buv).rgb * uBloom;
    if (uWet + uSheet > .003 && (glint != 0. || film > 0. || tint > 0.)) {
      vec3 sky = texture2D(tBlurB, vec2(.5, .8)).rgb;
      vec3 veil = texture2D(tBlurB, buv).rgb;
      col = mix(col, mix(veil, sky, .35), film * .30);
      col = mix(col, (veil + sky) * .5 * vec3(.42, .80, .78), tint);
      col = max(col + sky * glint, col * .45);
    } else if (glint != 0.) col += texture2D(tBlurB, vec2(.5, .8)).rgb * glint;
    if (under > 0.) col = mix(col, underwater(col, p), under);

    if (uView == 3) {
      vec4 dust = texture2D(tDust, p / .98 + .5);
      vec3 amb = texture2D(tBlurB, vec2(.5)).rgb;
      col *= vec3(.80, 1.02, .97);                                       // coated glass
      col *= 1. - dust.r * .42;
      col += amb * vec3(.7, 1., 1.) * (dust.g * .12 + dust.b * .020);
      col += amb * vec3(.10, .32, .40) * .10 * S(.55, 1., q);             // coating flare towards the rim
    } else if (uView == 1) col *= vec3(1.0, .985, .93);
    col *= shade;
  }

  // ---- eyepiece surround ----
  if (uView == 3 && mask < 1.) {
    float a = atan(p.y, p.x), o = max(q - 1., 0.);
    vec2 dir = p / max(length(p), 1e-4);
    vec3 refl = texture2D(tBlurB, toUv(dir * ${SCOPE_RADIUS} * max(.93 - o * 2.2, .1))).rgb;  // mirror image on the tube wall
    vec3 room = texture2D(tBlurB, vec2(.5)).rgb;
    vec3 sea = uWaterLight * uWaterTint * exp(-vec3(.34, .062, .075) * max(uDepth, 0.) / (1. + max(uDepth, 0.) / 14.));
    refl = mix(refl, sea * (.7 + .5 * dir.y), uUnder); room = mix(room, sea * .6, uUnder);
    float rib = .5 + .5 * sin(o * 190.);                                  // anti-glare threads
    rib = mix(rib, .5, S(.0, 3., fwidth(o * 190.)));
    float brush = .75 + .5 * vn(vec2(a * 40., q * 6.));
    float key = pow(.5 + .5 * cos(a - 2.15), 6.) + .45 * pow(.5 + .5 * cos(a + .75), 10.);
    float wall = exp(-o * 9.);
    vec3 tube = refl * (.055 * rib * rib + .012) * wall * brush;
    tube += (room * .022 + .0085 / uExposure) * vec3(.78, 1., 1.02) * (.42 + key * 1.6) * brush * mix(.8 + .2 * rib, .4 + .6 * rib, wall) * exp(-o * 1.15);
    float bevel = S(.004, .012, o) * S(.034, .024, o);                    // retaining ring
    tube = mix(tube, (refl * .10 + room * .03 + .013 / uExposure) * vec3(.95, 1., .92) * (.25 + key * 1.5) * brush, bevel);
    tube *= S(-.002, .007, o) * (1. - .75 * S(.034, .040, o) * S(.056, .044, o)); // dark gaps either side of the ring
    col = mix(tube, col, mask);
  } else if (uView == 1 && mask < 1.) {
    vec3 room = texture2D(tBlurB, vec2(.5)).rgb;
    col = mix(room * .006 * vec3(.9, 1., 1.1) + .0008 / uExposure, col, mask);
  }

  // ---- exposure, tone curve, grade ----
  col *= uExposure * (1. + uFlash * 5.);
  col += uFlash * uFlash * vec3(1., .88, .70) * .9 * mix(.12, 1., mask);
  col = aces(col);
  if (uNight > 0.) {
    float l = dot(col, vec3(.2126, .7152, .0722));
    vec3 c = mix(col, l * vec3(.86, 1., 1.16), .30 * (1. - S(.10, .55, l)));  // rods see little colour; lights keep theirs
    vec3 k = 1. - c; k *= k; k *= k; k *= k;
    c *= 1. + 1.1 * pow(1. - l, 10.);                                         // open the toe, keep the contrast ratio
    c += vec3(.0016, .0034, .0062) * k * mix(.35, 1., mask) * mix(.5, 1., shade);
    col = mix(col, c, uNight);
  }
  col = toSRGB(col);
  float g = h2(gl_FragCoord.xy + fract(uTime * 7.13) * 911.) + h2(gl_FragCoord.yx + fract(uTime * 5.37) * 577.) - 1.;
  col += g * uGrain;
  gl_FragColor = vec4(col * (1. - uFade), 1.);
}`;

// R dust specks, G scratches, B smudges
function makeDust() {
  let s = 4217; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter';
  const blob = (x, y, r, col, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.55, `rgba(${col},${a * 0.6})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  for (let i = 0; i < 26; i++) blob(rnd() * N, rnd() * N, 50 + rnd() * 130, '0,0,255', 0.10 + rnd() * 0.16);
  for (let i = 0; i < 150; i++) blob(rnd() * N, rnd() * N, 1.2 + rnd() * rnd() * 5, '255,0,0', 0.15 + rnd() * 0.5);
  for (let i = 0; i < 12; i++) blob(rnd() * N, rnd() * N, 8 + rnd() * 12, '255,0,0', 0.10 + rnd() * 0.12);
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) { // hairlines and lint, each a faint curve
    const x = rnd() * N, y = rnd() * N, a = rnd() * 7, l = 25 + rnd() * rnd() * 230, b = (rnd() - 0.5) * 50;
    const lint = rnd() < 0.2;
    g.strokeStyle = lint ? `rgba(255,0,0,${0.35 + rnd() * 0.3})` : `rgba(0,255,0,${0.12 + rnd() * 0.4})`; g.lineWidth = lint ? 1.6 : 0.7 + rnd() * 0.7;
    g.beginPath(); g.moveTo(x, y);
    const L = lint ? l * 0.25 : l; g.quadraticCurveTo(x + Math.cos(a) * L / 2 - Math.sin(a) * b, y + Math.sin(a) * L / 2 + Math.cos(a) * b, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Picks the render scale from real frame times: down when the mean (without the worst hitches) is slower than 53 fps; a median would miss a mix of 60 and 30 fps frames, up again after a calm spell.
// If two steps down gain nothing, the picture is not the bottleneck and the sharp one comes back.
export function createGovernor({ min = 0.6, slow = 18.8, window = 40 } = {}) {
  let a = [], calm = 0, hold = 0, wait = 8, from = 0, drops = 0, pause = 60, raised = false;
  const clear = () => { a = []; };
  return {
    reset() { clear(); calm = hold = drops = 0; wait = 8; pause = 60; raised = false; },
    step(ms, scale) {
      if (ms > 250) { clear(); return scale; } // tab was hidden or a mission was loading
      a.push(ms); if (a.length < window) return scale;
      const m = a.sort((x, y) => x - y).slice(0, -3).reduce((x, y) => x + y) / (window - 3), secs = a.reduce((x, y) => x + y) / 1000; clear();
      hold = Math.max(0, hold - secs);
      if (m > slow) {
        calm = 0; if (hold > 0) return scale;
        if (raised) { raised = false; wait = Math.min(wait * 3, 200); return Math.max(min, +(scale - 0.1).toFixed(2)); } // the last step up was too much: undo it
        if (!drops) from = m;
        if (drops === 2 && m > from * 0.93) { drops = 0; hold = pause; pause = Math.min(pause * 3, 900); return 1; }
        if (scale <= min + 0.001) return scale;
        drops++; return Math.max(min, +(scale - (m > 30 ? 0.15 : 0.1)).toFixed(2));
      }
      drops = 0; calm += secs; if (calm < wait || scale >= 1) return scale;
      calm = 0; raised = true; return Math.min(1, +(scale + 0.1).toFixed(2));
    },
  };
}

export function createPost({ renderer, scene, camera, env }) {
  renderer.toneMapping = THREE.NoToneMapping; // done here
  const quad = new FullScreenQuad(), gov = createGovernor();
  const mat = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const downU = () => ({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uThreshold: { value: 1 } });
  const mPrefilter = mat(DOWN, downU(), { KARIS: 1 }), mDown = mat(DOWN, downU());
  const mUp = mat(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } });
  mUp.blending = THREE.AdditiveBlending; mUp.premultipliedAlpha = true; mUp.transparent = true;
  const f = v => ({ value: v }), v2 = () => ({ value: new THREE.Vector2() });
  const U = {
    tScene: f(null), tBloom: f(null), tBlurA: f(null), tBlurB: f(null), tDust: f(makeDust()), tDrops: f(null),
    uHalf: v2(), uCrop: v2(), uTexel: v2(), uPx: f(0.001), uView: f(0),
    uTime: f(0), uExposure: f(1), uBloom: f(0.1), uWet: f(0), uSheet: f(0), uLevel: f(-2), uUnder: f(0), uDepth: f(0), uNight: f(0), uFlash: f(0), uFade: f(0), uGrain: f(0.005), uDetail: f(1),
    uShake: { value: new THREE.Vector3() }, uZoom: f(1), uLook: v2(), uWaterLight: { value: new THREE.Color() }, uWaterTint: { value: new THREE.Color() }, uDropAmt: { value: new THREE.Vector3() },
  };
  const mFinal = mat(FINAL, U), mDrops = mat(DROPS, { uHalf: U.uHalf, uTime: U.uTime, uDetail: U.uDetail, uDropAmt: U.uDropAmt });

  const rt = (samples = 0, depth = false, half = depth) => {
    // 32-bit float RGB is enough for the blurred levels and halves their bandwidth
    const t = new THREE.WebGLRenderTarget(4, 4, { ...(half ? { type: THREE.HalfFloatType } : { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }), samples, depthBuffer: depth, generateMipmaps: false });
    // With a reversed-Z renderer a float depth buffer is what makes 0.5..20000 m precise
    if (depth && renderer.capabilities.reversedDepthBuffer) t.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    return t;
  };
  let rtScene = rt(4, true);
  const mips = Array.from({ length: 6 }, () => rt()), blurA = rt(), blurB = rt(), rtDrops = rt(0, false, true);
  U.tBloom.value = mips[0].texture; U.tBlurA.value = blurA.texture; U.tBlurB.value = blurB.texture; U.tDrops.value = rtDrops.texture;

  let quality = QUALITY.high, W = renderer.domElement.clientWidth || innerWidth, H = renderer.domElement.clientHeight || innerHeight, DPR = window.devicePixelRatio || 1;
  let auto = 1, adaptive = true, view = 'bridge', dirty = true, cropX = 1, cropY = 1;
  let wet = 0, wetShown = 0, washed = 0, sheet = 0, depth = -100, level = -1.2, trauma = 0, flash = 0, fade = 0, time = 0, night = -1, sinceUnder = 99;
  const proj = new THREE.Matrix4(), projInv = new THREE.Matrix4(), dir = new THREE.Vector3(), lum = new THREE.Color(), tint = new THREE.Color();

  function applySize() {
    dirty = false;
    const pr = Math.min(DPR, quality.maxRatio);
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    renderer.setSize(W, H);
    const m = Math.min(W, H), square = view === 'scope';
    // Scope: only the bounding square of the eyepiece is rendered (see render())
    const cw = square ? m : W, ch = square ? m : H, s = pr * quality.scale * auto;
    const w = Math.max(4, Math.round(cw * s)), h = Math.max(4, Math.round(ch * s));
    cropX = W / cw; cropY = H / ch;
    if (rtScene.samples !== quality.samples) { rtScene.dispose(); rtScene = rt(quality.samples, true); }
    rtScene.setSize(w, h); U.tScene.value = rtScene.texture;
    let bw = Math.ceil(w / quality.bloomDiv), bh = Math.ceil(h / quality.bloomDiv);
    for (let i = 0; i < quality.mips; i++) { mips[i].setSize(Math.max(bw, 2), Math.max(bh, 2)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
    blurA.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); blurB.setSize(Math.ceil(w / 8), Math.ceil(h / 8));
    rtDrops.setSize(Math.ceil(W * pr / 2), Math.ceil(H * pr / 2));
    U.uHalf.value.set(W / m / 2, H / m / 2); U.uCrop.value.set(cw / m, ch / m); U.uTexel.value.set(0.5 / w, 0.5 / h); U.uPx.value = 1 / (m * pr);
    U.uDetail.value = quality.detail;
  }
  function pass(material, src, dst) {
    renderer.autoClear = material !== mUp; // clearing first spares tile-based GPUs a reload
    const u = material.uniforms; u.tSrc.value = src.texture; u.uTexel.value.set(1 / src.width, 1 / src.height);
    quad.material = material; renderer.setRenderTarget(dst); quad.render(renderer);
  }
  const lensLevel = () => -0.62 + 1.24 * THREE.MathUtils.smoothstep(depth, 0, 0.3);
  const post = {
    setView(v) { if (v in VIEWS && v !== view) { view = v; dirty = true; wetShown = wet; washed = sheet = 0; level = lensLevel(); } }, // another lens: no water carried over
    // Level of water on the lens, owned by the caller. Surfacing adds its own wash on top, which dries by itself.
    setWetness(v) { wet = THREE.MathUtils.clamp(v, 0, 1); },
    // Signed distance of the lens below the local wave surface; lapping starts at 0, fully under at +0.3 m
    setCameraDepth(m) { depth = m; },
    shake(a) { trauma = Math.min(Math.max(trauma, Math.sqrt(Math.max(a, 0))), 1.4); },
    flash(a) { flash = Math.min(Math.max(flash, a), 2); },
    setFade(v) { fade = THREE.MathUtils.clamp(v, 0, 1); },
    setSize(w, h, pixelRatio = window.devicePixelRatio || 1) { W = Math.max(1, w); H = Math.max(1, h); DPR = pixelRatio; dirty = true; },
    setQuality(q) { if (QUALITY[q]) { quality = QUALITY[q]; dirty = true; auto = 1; gov.reset(); } },
    // Resolution follows the speed of the machine unless switched off (measurements need a fixed size)
    setAdaptive(on) { adaptive = on; if (!on && auto !== 1) { auto = 1; dirty = true; } gov.reset(); },
    get resolutionScale() { return auto; },
    frameTime(ms) { if (adaptive) { const a = gov.step(ms, auto); if (a !== auto) { auto = a; dirty = true; } } },
    render(dt) {
      dt = Math.min(Math.max(dt, 0), 0.1); time += dt;
      if (dirty) applySize();

      // ---- state ----
      const S = THREE.MathUtils.smoothstep;
      const lv = lensLevel(), prev = level;
      level += (lv - level) * (1 - Math.exp(-dt * 11));
      if (Math.abs(lv - level) < 0.004) level = lv;
      const covered = (level + 0.62) / 1.24;
      if (covered > 0.35) { washed = Math.max(washed, S(covered, 0.35, 0.9)); sinceUnder = 0; } else sinceUnder += dt;
      if (level >= prev && covered > 0.02) sheet = Math.max(sheet, covered); else if (covered < 0.75) sheet = Math.max(0, sheet * Math.exp(-dt * 0.9) - dt * 0.12);
      if (sinceUnder > 0.5) washed = Math.max(0, washed - dt * (washed > 0.5 ? 0.16 : 0.07));
      const wantWet = Math.max(wet, washed);
      wetShown += (wantWet - wetShown) * (1 - Math.exp(-dt * (wantWet > wetShown ? 9 : 2.5)));
      if (wetShown < 0.002) wetShown = 0; if (sheet < 0.003) sheet = 0;
      trauma = Math.max(0, trauma - dt * 0.85); flash *= Math.exp(-dt * 5.5); if (flash < 0.003) flash = 0;
      const wantNight = env.isNight ? 1 : 0; night = night < 0 ? wantNight : night + (wantNight - night) * Math.min(1, dt * 2);

      const a = trauma * trauma, t = time;
      const sx = (Math.sin(t * 61) * 0.5 + Math.sin(t * 97 + 1.3) * 0.3 + Math.sin(t * 23 + 4) * 0.5) * 0.013 * a;
      const sy = (Math.sin(t * 71 + 2) * 0.5 + Math.sin(t * 113 + 0.4) * 0.3 + Math.sin(t * 19 + 1) * 0.5) * 0.017 * a;
      const sr = (Math.sin(t * 43 + 0.7) * 0.6 + Math.sin(t * 17) * 0.6) * 0.010 * a;
      const v = VIEWS[view];
      const needBlur = v !== 0 || wetShown > 0 || sheet > 0 || level > -0.62;

      // ---- scene, HDR ----
      const full = cropX === 1 && cropY === 1, autoClear = renderer.autoClear;
      if (!full) { // centred crop of the same projection, so culling and HUD angles stay exact
        proj.copy(camera.projectionMatrix); projInv.copy(camera.projectionMatrixInverse);
        const e = camera.projectionMatrix.elements;
        for (let i = 0; i < 16; i += 4) { e[i] *= cropX; e[i + 1] *= cropY; }
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      renderer.autoClear = true;
      renderer.setRenderTarget(rtScene);
      if (level >= 0.62 && depth > 6) { scene.updateMatrixWorld(); renderer.clear(); } // nothing of the surface reaches the lens down here
      else renderer.render(scene, camera);
      if (!full) { camera.projectionMatrix.copy(proj); camera.projectionMatrixInverse.copy(projInv); }

      // ---- blur pyramid (lens water, surround reflections, underwater), then bloom ----
      if (needBlur) { pass(mDown, rtScene, mips[0]); pass(mDown, mips[0], blurA); pass(mDown, blurA, blurB); }
      const n = quality.mips, pu = mPrefilter.uniforms;
      pu.uExposure.value = env.exposure; pu.uThreshold.value = 1.05 - 0.6 * night;
      pass(mPrefilter, rtScene, mips[0]);
      for (let i = 1; i < n; i++) pass(mDown, mips[i - 1], mips[i]);
      mUp.uniforms.uGain.value = 0.9;
      for (let i = n - 1; i > 0; i--) pass(mUp, mips[i], mips[i - 1]);

      // ---- final ----
      const eu = env.uniforms;
      U.uView.value = v; U.uTime.value = time % 3600; U.uExposure.value = env.exposure; U.uBloom.value = 0.075 + 0.075 * night;
      U.uWet.value = wetShown; U.uDropAmt.value.set(S(wetShown, 0, 1) * (v === 0 ? 0.9 : 1.4), S(wetShown, 0.15, 0.65), S(wetShown, 0, 0.45));
      U.uSheet.value = sheet; U.uLevel.value = level <= -0.62 ? -2 : level; U.uUnder.value = level >= 0.62 ? 1 : 0; U.uDepth.value = depth;
      U.uNight.value = night; U.uFlash.value = flash; U.uFade.value = fade; U.uGrain.value = 0.004 + 0.007 * night;
      U.uShake.value.set(sx, sy, sr); U.uZoom.value = 1 - Math.min(a * 0.05, 0.08);
      camera.getWorldDirection(dir);
      const f2 = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)); // p units per radian at the centre
      U.uLook.value.set((Math.atan2(dir.x, -dir.z) * f2) % 512, (Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)) * f2) % 512);
      lum.copy(eu.uHorizon.value).lerp(eu.uZenith.value, 0.5);
      const k = eu.uKeyColor.value, ky = 0.10 * Math.max(eu.uKeyDir.value.y, 0.1);
      U.uWaterLight.value.setRGB(lum.r + k.r * ky, lum.g + k.g * ky, lum.b + k.b * ky);
      const wt = tint.set(env.conditions.waterShallow ?? 0x1b6a72), mx = Math.max(wt.r, wt.g, wt.b, 1e-4);
      U.uWaterTint.value.setRGB(0.02 + 0.17 * wt.r / mx, 0.10 + 0.13 * wt.g / mx, 0.08 + 0.13 * wt.b / mx);
      const floor = 0.085 / env.exposure; // moonless nights still show that this is water
      U.uWaterLight.value.r += floor; U.uWaterLight.value.g += floor; U.uWaterLight.value.b += floor;
      if (wetShown > 0 && U.uUnder.value < 1) { quad.material = mDrops; renderer.autoClear = true; renderer.setRenderTarget(rtDrops); quad.render(renderer); }
      quad.material = mFinal; renderer.autoClear = true; renderer.setRenderTarget(null); quad.render(renderer);
      renderer.autoClear = autoClear;
    },
    dispose() {
      for (const x of [rtScene, ...mips, blurA, blurB, rtDrops, U.tDust.value, mPrefilter, mDown, mUp, mFinal, mDrops, quad]) x.dispose();
    },
  };
  return post;
}
