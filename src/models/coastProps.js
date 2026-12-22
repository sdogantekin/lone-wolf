// Merged static props (buildings, wrecks, piers), light points, and instanced vegetation.
import * as THREE from 'three';
import { ENV_GLSL } from '../gfx/env.js';
import { NOISE_GLSL } from './coastTerrain.js';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
const place = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().makeRotationFromEuler(_e.set(rx, ry, rz, 'YXZ')).scale(_v.set(s, s, s)).setPosition(x, y, z);
export { place };

// aFac = facade coordinates in metres; aWin = (seed, lit fraction, kind) kind: 0 plain, 1 tower windows, 2 house windows, 3 self-lit, 4 rust
export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; this.w = []; this.m = null; }
  at(matrix) { this.m = matrix; return this; }
  _v(x, y, z, nx, ny, nz, u, v, col, win) {
    if (this.m) { _v.set(x, y, z).applyMatrix4(this.m); x = _v.x; y = _v.y; z = _v.z; _v.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); nx = _v.x; ny = _v.y; nz = _v.z; }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); this.f.push(u, v); this.w.push(win[0], win[1], win[2]);
  }
  quad(a, b, c, d, col, win = [0, 0, 0], uv = null, nrm = null) { // counter-clockwise from outside; uv: [u0,v0,u1,v1]
    if (this.m) this.nm = _n.getNormalMatrix(this.m);
    col = _c.set(col);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx, l = Math.hypot(X, Y, Z) || 1, n = [X / l, Y / l, Z / l], t = uv || [0, 0, Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)];
    const N = nrm || [n, n, n, n], NI = [0, 1, 2, 0, 2, 3], P = [a, b, c, a, c, d], U = [[t[0], t[1]], [t[2], t[1]], [t[2], t[3]], [t[0], t[1]], [t[2], t[3]], [t[0], t[3]]];
    for (let i = 0; i < 6; i++) this._v(P[i][0], P[i][1], P[i][2], ...N[NI[i]], U[i][0], U[i][1], col, win);
  }
  // box standing on y (base), size w,h,d, optional yaw
  box(x, y, z, w, h, d, ry, col, win = [0, 0, 0], roof = null) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0), q = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], W = w / 2, D = d / 2, top = roof ?? col;
    this.quad(q(-W, 0, D), q(W, 0, D), q(W, h, D), q(-W, h, D), col, win, [0, y, w, y + h]);
    this.quad(q(W, 0, D), q(W, 0, -D), q(W, h, -D), q(W, h, D), col, win, [w, y, w + d, y + h]);
    this.quad(q(W, 0, -D), q(-W, 0, -D), q(-W, h, -D), q(W, h, -D), col, win, [w + d, y, 2 * w + d, y + h]);
    this.quad(q(-W, 0, -D), q(-W, 0, D), q(-W, h, D), q(-W, h, -D), col, win, [2 * w + d, y, 2 * (w + d), y + h]);
    this.quad(q(-W, h, D), q(W, h, D), q(W, h, -D), q(-W, h, -D), top);
  }
  // gable roof along local x, or a pyramid when ridge = 0
  roof(x, y, z, w, h, d, ry, col, ridge = 1, win) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0), q = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], W = w / 2, D = d / 2, R = W * ridge;
    this.quad(q(-W, 0, D), q(W, 0, D), q(R, h, 0), q(-R, h, 0), col, win); this.quad(q(W, 0, -D), q(-W, 0, -D), q(-R, h, 0), q(R, h, 0), col, win);
    this.quad(q(W, 0, D), q(W, 0, -D), q(R, h, 0), q(R, h, 0), col, win); this.quad(q(-W, 0, -D), q(-W, 0, D), q(-R, h, 0), q(-R, h, 0), col, win);
  }
  tube(x, y, z, r0, r1, h, seg, col, win = [0, 0, 0], cap = true) {
    const sl = (r0 - r1) / h, P = (a, r, yy) => [x + Math.cos(a) * r, yy, z + Math.sin(a) * r];
    for (let i = 0; i < seg; i++) { const a = -(i / seg) * Math.PI * 2, b = -((i + 1) / seg) * Math.PI * 2; this.quad(P(a, r0, y), P(b, r0, y), P(b, r1, y + h), P(a, r1, y + h), col, win, [i / seg * 6.28 * r0, y, (i + 1) / seg * 6.28 * r0, y + h], [[Math.cos(a), sl, Math.sin(a)], [Math.cos(b), sl, Math.sin(b)], [Math.cos(b), sl, Math.sin(b)], [Math.cos(a), sl, Math.sin(a)]]); if (cap) this.quad(P(a, r1, y + h), P(b, r1, y + h), [x, y + h, z], [x, y + h, z], col); }
  }
  beam(a, b, t, col, win) { // square bar between two points
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length() || 1; d.divideScalar(l);
    const s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), u = d.clone().cross(s), h = t / 2;
    const q = (e, i, j) => [e[0] + (s.x * i + u.x * j) * h, e[1] + (s.y * i + u.y * j) * h, e[2] + (s.z * i + u.z * j) * h], K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const m = K[i], n = K[(i + 1) & 3]; this.quad(q(a, ...m), q(a, ...n), q(b, ...n), q(b, ...m), col, win); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('color', A(this.c, 3)); g.setAttribute('aFac', A(this.f, 2)); g.setAttribute('aWin', A(this.w, 3));
    return g;
  }
}

export function propsMaterial(env, shared, { double = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: double ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFac; attribute vec3 aWin; varying vec2 vFac; varying vec3 vWin; varying vec3 vCw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFac = aFac; vWin = aWin; vCw = (modelMatrix*vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFac; varying vec3 vWin; varying vec3 vCw; uniform float uNight; uniform float uCt; vec3 ctGlow;\n` + NOISE_GLSL + `
      // lit windows with a hash per mip level, so far facades keep stable sparkling lights instead of aliasing
      vec3 ct_level(vec2 uv, vec2 cell, float lod, float seed, float frac, float px){
        vec2 c = uv/(cell*exp2(lod)), i = floor(c), f = c-i; float h = ct_h1(i+seed*91.7+lod*13.1), h2 = ct_h1(i*1.7+seed*17.3+3.1);
        float floorOn = step(0.88, ct_h1(vec2(floor(i.y/2.0)+lod, seed*53.0)))*0.30;
        frac *= 0.18+1.1*ct_h1(vec2(floor(i.x/5.0),floor(i.y/6.0))+seed*31.0); // whole suites go dark together
        float on = step(1.0-min(frac+floorOn,0.95), h);
        on *= 1.0-0.75*step(0.985,h2)*step(0.5,fract(uCt*0.05+h2*37.0)); // the odd window switches
        vec2 q = step(vec2(0.20,0.25),f)*step(f,vec2(0.80,0.85)); float mask = mix(q.x*q.y, 0.42, clamp(px*2.0+lod*2.0-0.6,0.0,1.0));
        return mix(vec3(1.0,0.56,0.22), vec3(1.0,0.80,0.52), h2)*on*mask*(0.45+1.1*h2*h2);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { ctGlow = vec3(0.0); float k = vWin.z; vec3 a = ct_nd(vec2(vCw.x+vCw.z*0.7,vCw.y*0.8)/3.7), b = ct_nd(vec2(vCw.x-vCw.z,vCw.y*2.3)/0.9);
        float pxm = sqrt(length(dFdx(vCw))*length(dFdy(vCw))); diffuseColor.rgb *= 1.0+0.16*a.x*(1.0-smoothstep(1.0,4.0,pxm))+0.12*b.x*(1.0-smoothstep(0.3,1.2,pxm));
        if (k > 0.5 && k < 2.5) {
          vec2 cell = k < 1.5 ? vec2(4.2,4.4) : vec2(3.4,3.4); vec2 fw = max(abs(dFdx(vFac)),abs(dFdy(vFac)))/cell; float px = max(fw.x,fw.y);
          float lod = max(log2(px*1.6),0.0), l0 = floor(lod);
          vec3 w = mix(ct_level(vFac,cell,l0,vWin.x,vWin.y,px), ct_level(vFac,cell,l0+1.0,vWin.x,vWin.y,px), lod-l0);
          ctGlow = (w*(k < 1.5 ? 1.25 : 1.0) + diffuseColor.rgb*vec3(1.0,0.62,0.34)*(0.05+0.17*exp(-max(vCw.y-6.0,0.0)/22.0)))*uNight;
          vec2 f = fract(vFac/cell); float gl = step(0.2,f.x)*step(f.x,0.8)*step(0.25,f.y)*step(f.y,0.85); diffuseColor.rgb *= 1.0-0.55*mix(gl,0.36,clamp(px*2.0,0.0,1.0));
        } else if (k > 2.5 && k < 3.5) ctGlow = diffuseColor.rgb*vWin.y*uNight;
        else if (k > 3.5) { // rusting steel, weed below the tide mark
          float r = smoothstep(-0.5,0.5,a.x+0.5*b.x); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.17,0.065,0.028),vec3(0.085,0.034,0.020),r), 0.55+0.4*smoothstep(-0.2,0.6,b.x));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022,0.028,0.014), smoothstep(1.5,0.7,vCw.y+0.4*a.x)); }
        diffuseColor.rgb = max(diffuseColor.rgb, 0.004); }`)
      .replace('#include <emissivemap_fragment>', `{ float T = clamp(envFog(vec3(1.0),vCw).r-envFog(vec3(0.0),vCw).r,0.02,1.0); totalEmissiveRadiance = ctGlow/pow(T,0.45); }`);
  };
  m.customProgramCacheKey = () => 'coast-props';
  return env.patch(m);
}

// Lamps: additive discs that never shrink below about 2 px. list: [{x,y,z,color,size(m),power}]
export function lampPoints(env, shared, list) {
  const g = new THREE.BufferGeometry(), n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 2);
  list.forEach((l, i) => { p.set([l.x, l.y, l.z], i * 3); _c.set(l.color ?? 0xffb060); const k = l.power ?? 1; c.set([_c.r * k, _c.g * k, _c.b * k], i * 3); s.set([l.size ?? 3, l.blink ?? 0], i * 2); });
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(c, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(s, 2));
  const size = new THREE.Vector2(), uH = { value: 720 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...env.uniforms, ...shared, uH }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: ENV_GLSL + /* glsl */`attribute vec3 aCol; attribute vec2 aSize; varying vec3 vC; uniform float uH; uniform float uNight; uniform float uCt;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); gl_Position = projectionMatrix*viewMatrix*w;
        float px = aSize.x*3.0*projectionMatrix[1][1]*uH*0.5/max(gl_Position.w,1.0), q = clamp(px,3.2,60.0);
        float T = clamp(envFog(vec3(1.0),w.xyz).r-envFog(vec3(0.0),w.xyz).r,0.0,1.0);
        float tw = 0.88+0.12*sin(uCt*(3.0+fract(position.x*0.37)*4.0)+position.x*1.7+position.z);
        if (aSize.y > 0.0) tw *= smoothstep(0.75,0.9,sin(uCt*6.2832/aSize.y+position.x));
        vC = aCol*tw*uNight*pow(T,0.6)*clamp(pow(px/q,0.7),0.22,1.0); gl_PointSize = q; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 d = gl_PointCoord*2.0-1.0; float r = dot(d,d); if (r>1.0) discard; float e = 1.0-r; gl_FragColor = vec4(vC*(exp(-r*16.0)*3.0+e*e*e*0.35),1.0); }`,
  });
  const pts = new THREE.Points(g, mat); pts.renderOrder = 6; pts.frustumCulled = false;
  pts.onBeforeRender = r => { const t = r.getRenderTarget(); uH.value = t ? t.height : r.getDrawingBufferSize(size).y; };
  return pts;
}

// One jungle tree crown clump, unit radius about 1.
export function crownGeometry(rand) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, o = [];
  for (let i = 0; i < 9; i++) o.push([rand() * 2 - 1, rand() * 1.3 - 0.1, rand() * 2 - 1, 0.35 + rand() * 0.4]);
  for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); let k = 0.78; for (const q of o) { const l = Math.hypot(q[0], q[1], q[2]); k += q[3] * Math.max(0, (_v.x * q[0] + _v.y * q[1] + _v.z * q[2]) / l - 0.72) * 2.2; } if (_v.y < -0.1) k *= 0.8; p.setXYZ(i, _v.x * k, _v.y * k * 0.85, _v.z * k); }
  const s = new Map(); // weld normals
  g.computeVertexNormals(); const n = g.attributes.normal, key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), a = s.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); s.set(k, a); }
  for (let i = 0; i < p.count; i++) { const a = s.get(key(i)), l = Math.hypot(...a); n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  g.deleteAttribute('uv'); return g;
}

// Coconut palm of unit height ~1 (scale by metres). uv.y: 0 trunk, 1 frond; uv.x: position along the frond.
export function palmGeometry(rand) {
  const p = [], n = [], u = [], c = [], tri = (a, b, d, N, ua, ub, ud, k, col) => { for (const [q, t] of [[a, ua], [b, ub], [d, ud]]) { p.push(...q); n.push(...N); u.push(t, k); c.push(...col); } };
  const bend = 0.16, bx = y => bend * y * y, S = 4, K = 5;
  for (let i = 0; i < S; i++) for (let k = 0; k < K; k++) {
    const y0 = i / S, y1 = (i + 1) / S, r0 = 0.021 - 0.009 * y0, r1 = 0.021 - 0.009 * y1, a = k / K * 6.2832, b = (k + 1) / K * 6.2832, m = (a + b) / 2, N = [Math.cos(m), 0, Math.sin(m)];
    const A = [bx(y0) + Math.cos(a) * r0, y0, Math.sin(a) * r0], B = [bx(y0) + Math.cos(b) * r0, y0, Math.sin(b) * r0], C = [bx(y1) + Math.cos(b) * r1, y1, Math.sin(b) * r1], D = [bx(y1) + Math.cos(a) * r1, y1, Math.sin(a) * r1];
    tri(A, C, B, N, 0, 0, 0, 0, [0.16, 0.13, 0.1]); tri(A, D, C, N, 0, 0, 0, 0, [0.16, 0.13, 0.1]);
  }
  const F = 11;
  for (let f = 0; f < F; f++) {
    const az = f / F * 6.2832 * 2.0 + rand() * 0.5, up = 0.85 - 1.05 * (f / F) + rand() * 0.15, len = 0.40 + rand() * 0.10, dx = Math.cos(az), dz = Math.sin(az), M = 3; let y = 1, r = 0, an = up; const pts = [[bx(1), 1, 0]];
    for (let i = 0; i < M; i++) { r += Math.cos(an) * len / M; y += Math.sin(an) * len / M; an -= 0.66; pts.push([bx(1) + dx * r, y, dz * r]); }
    const w = [0.035, 0.092, 0.08, 0.006], g = 0.8 + rand() * 0.5, col = f > F - 4 ? [0.13 * g, 0.11 * g, 0.035] : [0.06 * g, 0.105 * g, 0.022];
    for (let i = 0; i < M; i++) for (const sd of [-1, 1]) {
      const e = (q, k) => [q[0] - dz * w[k] * sd, q[1] - w[k] * 0.45, q[2] + dx * w[k] * sd], a = pts[i], b = pts[i + 1], a2 = e(a, i), b2 = e(b, i + 1), N = [-dz * sd * 0.4 + dx * 0.2, 0.85, dx * sd * 0.4 + dz * 0.2], t0 = i / M, t1 = (i + 1) / M;
      tri(a, b, b2, N, t0, t1, t1, 1, col); tri(a, b2, a2, N, t0, t1, t0, 1, col);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}

export function foliageMaterial(env, shared, kind) {
  const palm = kind === 'palm', m = new THREE.MeshStandardMaterial({ vertexColors: palm, roughness: palm ? 0.6 : 0.9, side: palm ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCt; varying vec3 vL; varying vec3 vCw; varying vec3 vCn; varying vec2 vPu;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 o = instanceMatrix[3].xyz; float ph = o.x*0.031+o.z*0.043; vPu = ${palm ? 'uv' : 'vec2(0.0)'};
          ${palm ? 'float g = sin(uCt*1.1+ph)*0.6+sin(uCt*2.3+ph*2.1)*0.4; transformed.xz += vec2(0.012,0.006)*(1.0+g)*position.y*position.y; transformed.y += uv.y*uv.x*(sin(uCt*2.9+ph+position.x*9.0+position.z*7.0)*0.018);' : 'transformed.xz += 0.02*sin(uCt*0.9+ph+position.y*2.0)*max(position.y,0.0);'}
          vL = position; vCw = (modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz; vCn = normalize(mat3(instanceMatrix)*normal); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vCw; varying vec3 vCn; varying vec2 vPu; vec3 ctN;\n' + ENV_GLSL + NOISE_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (palm ? `
        { float px = fwidth(vPu.x*26.0); if (vPu.y > 0.5 && px < 0.7 && vPu.x > 0.1 && fract(vPu.x*26.0) > 0.68) discard; ctN = normalize(vCn); if (!gl_FrontFacing) ctN = ctN; }` : `
        { float px = length(fwidth(vCw)); float w1 = 1.0-smoothstep(1.2,4.5,px), w2 = 1.0-smoothstep(0.4,1.6,px);
          vec4 a = ct_n3(vCw/2.6), c = ct_n3(vCw/0.95); a = mix(vec4(0.0),a,w1); c = mix(vec4(0.0),c,w2);
          ctN = normalize(vCn); vec3 V = normalize(cameraPosition-vCw); if (dot(ctN,V) < 0.16+0.34*a.x+0.22*c.x-0.3*(1.0-w1)) discard; // ragged leafy rim
          float up = smoothstep(-0.5,0.9,vL.y); diffuseColor.rgb *= (0.40+0.85*up)*(1.0+0.55*a.x+0.40*c.x);
          ctN = normalize(ctN-0.42*a.yzw*0.8-0.30*c.yzw*0.8); }`))
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(ctN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', `{ vec3 V = normalize(vCw-cameraPosition); totalEmissiveRadiance = diffuseColor.rgb*vec3(1.1,1.3,0.5)*uKeyColor*pow(max(dot(V,uKeyDir),0.0),3.0)*0.12; }`); // back-lit leaves
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= ' + (palm ? '0.5' : '0.12') + ';');
  };
  m.customProgramCacheKey = () => 'coast-foliage-' + kind;
  return env.patch(m);
}
