// Adaptive, crack-free terrain mesh (2:1 balanced quadtree, fan triangulation) and the terrain + shallow-water shaders.
import * as THREE from 'three';
import { ENV_GLSL } from '../gfx/env.js';

export const NOISE_GLSL = /* glsl */`
float ct_h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 ct_h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 ct_nd(vec2 x){ // value noise -1..1 with derivatives in yz
  vec2 i = floor(x), f = fract(x), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
  float a = ct_h1(i), b = ct_h1(i+vec2(1,0)), c = ct_h1(i+vec2(0,1)), d = ct_h1(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx))*2.0-vec3(1,0,0);
}
float ct_h13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec4 ct_n3(vec3 x){ // 3D value noise -1..1, gradient in yzw
  vec3 i = floor(x), f = fract(x), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
  float a=ct_h13(i),b=ct_h13(i+vec3(1,0,0)),c=ct_h13(i+vec3(0,1,0)),d=ct_h13(i+vec3(1,1,0)),e=ct_h13(i+vec3(0,0,1)),g=ct_h13(i+vec3(1,0,1)),h=ct_h13(i+vec3(0,1,1)),j=ct_h13(i+vec3(1,1,1));
  float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+j;
  return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z, du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y))*2.0-vec4(1,0,0,0);
}
vec3 ct_crown(vec2 p){ // tree crowns: x = height 0..1, yz = gradient
  vec2 i = floor(p), f = fract(p); float m = 9.0; vec2 g = vec2(0.0);
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 o = vec2(x,y), r = o + ct_h2(i+o)*0.8+0.1 - f; float d = dot(r,r); if (d<m){ m=d; g=r; } }
  return vec3(max(1.0-m*1.25, 0.0), g*2.5*step(m,0.8));
}`;

export function buildTerrain(coast, { renderOffset, coarse = 110, fine = 0.18, coarseAt } = {}) {
  const { heightAt, shoreAt, domain, minCell, play } = coast;
  const L = Math.round(Math.log2(domain.size / minCell)), N = 2 << L, unit = domain.size / N; // vertex lattice at half of the finest cell
  const x0 = domain.cx - domain.size / 2, z0 = domain.cz - domain.size / 2;
  const state = Array.from({ length: L + 1 }, (_, l) => new Uint8Array(1 << (2 * l))); // 1 leaf, 2 split
  const queue = [];
  const wants = (l, i, j) => {
    const s = domain.size / (1 << l); if (l < 4) return true; if (l === L) return false;
    const x = x0 + (i + 0.5) * s, z = z0 + (j + 0.5) * s, d = shoreAt(x, z), far = Math.max(1, Math.hypot(x, z) / play);
    if (d < -s * 0.75 - 90) return false; // deep water: no triangles anyway
    const near = Math.max(0, Math.abs(d) - s * 0.6);
    return s > Math.min(coarseAt ? coarseAt(x, z, d) : coarse, (minCell + near * fine) * (0.4 + 0.6 * far) * (d < 0 ? 1.8 : 1)) * 1.01;
  };
  const refine = (l, i, j) => {
    if (wants(l, i, j)) { state[l][(j << l) + i] = 2; for (let k = 0; k < 4; k++) refine(l + 1, i * 2 + (k & 1), j * 2 + (k >> 1)); } else { state[l][(j << l) + i] = 1; queue.push(l, i, j); }
  };
  refine(0, 0, 0);
  const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  while (queue.length) { // balance: a neighbour may be at most one level coarser
    const j = queue.pop(), i = queue.pop(), l = queue.pop(); if (l < 2 || state[l][(j << l) + i] !== 1) continue;
    for (const [dx, dz] of DIR) {
      const ni = i + dx, nj = j + dz; if (ni < 0 || nj < 0 || ni >= 1 << l || nj >= 1 << l) continue;
      let m = l - 2; while (m >= 0 && state[m][((nj >> (l - m)) << m) + (ni >> (l - m))] === 0) m--;
      if (m < 0 || state[m][((nj >> (l - m)) << m) + (ni >> (l - m))] !== 1) continue;
      const a = ni >> (l - m), b = nj >> (l - m); state[m][(b << m) + a] = 2;
      for (let k = 0; k < 4; k++) { const ci = a * 2 + (k & 1), cj = b * 2 + (k >> 1); state[m + 1][(cj << (m + 1)) + ci] = 1; queue.push(m + 1, ci, cj); }
      queue.push(l, i, j);
    }
  }
  const pos = [], dist = [], hgt = [], index = [], sIndex = [], ids = new Map();
  const vert = (a, b) => {
    const key = b * (N + 1) + a; let id = ids.get(key);
    if (id === undefined) {
      id = hgt.length; ids.set(key, id); const x = x0 + a * unit, z = z0 + b * unit, h = heightAt(x, z), d = shoreAt(x, z);
      hgt.push(h); dist.push(d); pos.push(x, h + (renderOffset && h > 0 ? renderOffset(x, z, d) : 0), z);
    }
    return id;
  };
  for (let l = 4; l <= L; l++) {
    const n = 1 << l, S = N >> l, H = S >> 1, st = state[l];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (st[(j << l) + i] !== 1) continue;
      const a = i * S, b = j * S; if (shoreAt(x0 + (a + H) * unit, z0 + (b + H) * unit) < -S * unit * 0.75 - 90) continue;
      const split = (di, dj) => { const p = i + di, q = j + dj; return p >= 0 && q >= 0 && p < n && q < n && st[(q << l) + p] === 2; };
      const ring = [vert(a, b)]; if (split(0, -1)) ring.push(vert(a + H, b)); ring.push(vert(a + S, b)); if (split(1, 0)) ring.push(vert(a + S, b + H));
      ring.push(vert(a + S, b + S)); if (split(0, 1)) ring.push(vert(a + H, b + S)); ring.push(vert(a, b + S)); if (split(-1, 0)) ring.push(vert(a, b + H));
      let hi = -1e9, lo = 1e9; for (const v of ring) { hi = Math.max(hi, hgt[v]); lo = Math.min(lo, hgt[v]); }
      if (hi < -7) continue; const shallow = lo < 0.8 && S <= 32, solid = hi > -2.5;
      const c = vert(a + H, b + H);
      for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; if (solid) index.push(c, q, p); if (shallow) sIndex.push(c, q, p); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aD', new THREE.Float32BufferAttribute(dist, 1));
  geo.setIndex(index); geo.computeVertexNormals();
  const remap = new Map(), sp = [], sd = [], si = [];
  for (const v of sIndex) { let id = remap.get(v); if (id === undefined) { id = sd.length / 2; remap.set(v, id); sp.push(pos[v * 3], 0, pos[v * 3 + 2]); sd.push(-hgt[v], dist[v]); } si.push(id); }
  const shallow = new THREE.BufferGeometry(); shallow.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); shallow.setAttribute('aDep', new THREE.Float32BufferAttribute(sd, 2)); shallow.setIndex(si);
  return { geo, shallow };
}

const GROUND = {
  scapa: /* glsl */`
    float patch1 = ct_nd(p.xz/170.0).x, patch2 = ct_nd(p.xz/47.0+7.0).x;
    vec3 grass = mix(vec3(0.105,0.115,0.045), vec3(0.165,0.150,0.070), smoothstep(-0.5,0.6,patch1+patch2*0.5));
    vec2 fq = mat2(0.88,0.47,-0.47,0.88)*p.xz/vec2(165.0,110.0); fq.x += 0.5*mod(floor(fq.y),2.0);
    vec2 ff = abs(fract(fq)-0.5); float farm = smoothstep(75.0,35.0,p.y)*smoothstep(0.3,0.15,slope)*smoothstep(-0.2,0.1,ct_nd(p.xz/900.0+3.0).x)*smoothstep(50.0,90.0,vCd);
    grass = mix(grass, mix(vec3(0.10,0.135,0.040), vec3(0.20,0.165,0.085), ct_h1(floor(fq))), farm*0.75);
    grass *= 1.0-0.6*farm*smoothstep(0.482,0.49,max(ff.x,ff.y))*(1.0-smoothstep(1.0,6.0,px));
    vec3 heath = mix(vec3(0.085,0.055,0.042), vec3(0.060,0.062,0.034), smoothstep(-0.3,0.5,patch2));
    col = mix(grass, heath, smoothstep(45.0,150.0,p.y+patch1*45.0));
    vec3 a = ct_nd(p.xz/9.0), b = ct_nd(p.xz/2.6);
    float wa = 1.0-smoothstep(2.0,8.0,px), wb = 1.0-smoothstep(0.6,2.2,px);
    n.xz -= a.yz*0.10*wa + b.yz*0.13*wb; col *= 1.0+0.22*a.x*wa+0.25*b.x*wb;
    // flagstone cliffs: horizontal strata
    float bed = p.y*1.15+ct_nd(p.xz/33.0).x*1.2; vec3 st = ct_nd(vec2(bed, (p.x+p.z)*0.05)), s2 = ct_nd(vec2(bed*3.7, (p.x-p.z)*0.12));
    float ws = 1.0-smoothstep(0.5,2.5,px);
    vec3 rock = vec3(0.150,0.128,0.105)*(1.0+(0.45*st.x+0.35*s2.x)*ws+0.25*patch2);
    float rk = smoothstep(0.12,0.22,slope+0.05*a.x); rough = mix(0.95,0.8,rk);
    n.y += rk*(st.y*0.35+s2.y*0.2)*ws; n.xz -= rk*ct_nd(vec2(p.x+p.z,p.x-p.z)/7.0).yz*0.3*wa;
    col = mix(col, rock, rk);
    float shore = smoothstep(3.6,1.7,p.y+a.x*0.7); col = mix(col, mix(vec3(0.33,0.28,0.205), rock*0.9, smoothstep(-0.1,0.35,patch2+b.x*0.3)), shore*(1.0-rk*0.7));
    col = mix(col, vec3(0.030,0.032,0.020), smoothstep(1.7,0.9,p.y+a.x*0.3)*0.75*max(rk, smoothstep(-0.1,0.35,patch2))); // weed line`,
  newyork: /* glsl */`
    float patch1 = ct_nd(p.xz/140.0).x; vec3 a = ct_nd(p.xz/11.0), b = ct_nd(p.xz/3.1);
    float wa = 1.0-smoothstep(2.0,8.0,px), wb = 1.0-smoothstep(0.7,2.5,px);
    col = mix(vec3(0.075,0.068,0.055), vec3(0.11,0.095,0.07), 0.5+0.5*patch1);
    float sand = smoothstep(95.0,55.0,vCd+a.x*10.0)*step(-4200.0,p.z);
    col = mix(col, vec3(0.42,0.36,0.27)*(1.0+0.1*a.x*wa), sand);
    n.xz -= a.yz*0.06*wa+b.yz*0.07*wb;
    float snow = smoothstep(0.1,0.5,patch1+0.4*a.x*wa)*smoothstep(50.0,75.0,vCd)*0.6; col = mix(col, vec3(0.55,0.57,0.6), snow);
    vec2 g = abs(fract(p.xz/vec2(90.0,190.0))-0.5); // street light pools
    glow = vec3(1.0,0.60,0.27)*0.05*smoothstep(110.0,180.0,vCd)*(0.35+smoothstep(0.40,0.5,max(g.x,g.y)))*uNight;`,
  wewak: /* glsl */`
    float patch1 = ct_nd(p.xz/330.0).x, patch2 = ct_nd(p.xz/85.0+3.0).x;
    float w1 = 1.0-smoothstep(2.0,7.0,px), w2 = 1.0-smoothstep(0.6,2.6,px);
    vec4 c1 = ct_n3(p/vec3(11.0,8.0,11.0)), c2 = ct_n3(p/4.3+3.0); c1.x = 0.5+0.5*c1.x; c2.x = 0.5+0.5*c2.x;
    vec3 far1 = ct_nd(p.xz/62.0), far2 = ct_nd(p.xz/27.0); float wf = 1.0-smoothstep(12.0,40.0,px);
    vec3 leaf = mix(vec3(0.034,0.070,0.018), vec3(0.082,0.122,0.028), smoothstep(-0.6,0.8,patch1+0.7*patch2));
    float cid = ct_h1(floor(p.xz/21.0)); leaf = mix(leaf, vec3(0.10,0.115,0.030), step(0.86,cid)*0.6*w1);
    col = leaf*mix(0.85, 0.30+1.1*c1.x, w1)*mix(1.0, 0.55+0.65*c2.x, w2);
    n -= c1.yzw*0.30*w1 + c2.yzw*0.22*w2; n.xz -= (far1.yz*0.22+far2.yz*0.16)*wf; col *= 1.0+0.25*far1.x+0.2*far2.x*wf;
    vec3 gr = ct_nd(p.xz/190.0+20.0); float kunai = smoothstep(0.42,0.62,gr.x)*smoothstep(260.0,60.0,p.y)*smoothstep(300.0,500.0,vCd); col = mix(col, vec3(0.17,0.165,0.055), kunai*0.8);
    float rk = smoothstep(0.62,0.8,slope)*smoothstep(0.2,0.6,patch2); col = mix(col, vec3(0.14,0.10,0.07), rk*0.7);
    vec3 a = ct_nd(p.xz/6.0); float wa = 1.0-smoothstep(1.5,5.0,px);
    float sand = smoothstep(46.0,30.0,vCd+a.x*7.0+patch2*9.0); vec3 sn = ct_nd(p.xz/1.7);
    col = mix(col, vec3(0.60,0.50,0.345)*(1.0+0.07*a.x*wa), sand); n = mix(n, normalize(vCn), sand); rough = 0.92;`,
};

export function terrainMaterial(id, env, shared) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD; varying vec3 vCw; varying vec3 vCn; varying float vCd;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vCw = position; vCn = normal; vCd = aD;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCw; varying vec3 vCn; varying float vCd; uniform float uNight; uniform float uCt; vec3 ctN; vec3 ctGlow; float ctRough; float ctSpec;\n' + NOISE_GLSL)
      .replace('#include <color_fragment>', `{
        vec3 p = vCw, n = normalize(vCn), col = vec3(0.1), glow = vec3(0.0); float slope = 1.0-n.y, rough = 0.95;
        float px = sqrt(length(dFdx(p))*length(dFdy(p)));
        ${GROUND[id]}
        // wet sand / rock, swash and the foam strip at the waterline
        float t = uCt, wig = ct_nd(p.xz/19.0).x, run = 0.32+0.22*sin(t*0.55+wig*3.0+ct_nd(p.xz/140.0).x*6.0);
        float wet = smoothstep(1.15,0.55,p.y+wig*0.15); col *= 1.0-0.5*wet; rough = mix(rough, 0.32, wet*0.8);
        float lace = ct_nd(p.xz/2.3+vec2(t*0.1,0.0)).x*0.5+ct_nd(p.xz/0.8).x*0.35*(1.0-smoothstep(0.2,0.8,px));
        float foam = smoothstep(run+0.10,run-0.12,p.y+lace*0.22*(1.0-smoothstep(1.0,4.0,px)));
        col = mix(col, vec3(0.78,0.82,0.84), foam*0.85); rough = mix(rough,0.7,foam); n = normalize(mix(n, normalize(vCn), max(foam,wet)));
        diffuseColor.rgb = max(col, 0.004); ctN = n; ctGlow = glow; ctRough = rough; ctSpec = mix(0.12, 1.0, smoothstep(0.7,0.4,rough)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = ctRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(ctN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = ctGlow;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= ctSpec;');
  };
  m.customProgramCacheKey = () => 'coast-' + id;
  return env.patch(m);
}

// Transparent sheet just above the sea: turquoise over reefs plus travelling breaker lines. Ocean waves may poke through it.
export function shallowMaterial(id, env, shared) {
  return new THREE.ShaderMaterial({
    uniforms: { ...env.uniforms, ...shared, uTurq: { value: id === 'wewak' ? 1 : 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aDep; varying vec2 vDep; varying vec3 vW; void main(){ vDep = aDep; vW = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
    fragmentShader: ENV_GLSL + NOISE_GLSL + /* glsl */`
      uniform float uTurq; uniform float uCt; varying vec2 vDep; varying vec3 vW;
      void main(){
        float dep = vDep.x, s = -vDep.y, t = uCt; vec3 V = normalize(cameraPosition - vW);
        float n1 = ct_nd(vW.xz/70.0).x, n2 = ct_nd(vW.xz/13.0+vec2(0.0,t*0.05)).x, px = sqrt(length(dFdx(vW))*length(dFdy(vW)));
        float n3 = mix(ct_nd(vW.xz/2.2-vec2(t*0.12,0.0)).x, 0.0, smoothstep(0.7,3.0,px));
        // breaker crests march toward the beach
        float ph = s/26.0 + t*0.085 + n1*0.9, f = fract(ph), id2 = floor(ph);
        float gate = smoothstep(-0.25,0.35,ct_nd(vec2(vW.x+vW.z*0.6,vW.z-vW.x*0.6)/95.0+id2*7.3).x);
        float crest = smoothstep(0.0,0.05,f)*smoothstep(0.34,0.05,f+n2*0.07+n3*0.10)*gate*smoothstep(2.9,1.2,dep)*smoothstep(-0.3,0.2,dep);
        float edge = smoothstep(0.75+0.3*n2,0.05,dep+n3*0.25)*0.75;
        float foam = clamp(max(crest,edge),0.0,1.0);
        vec3 light = uAmbient + uKeyColor*max(uKeyDir.y,0.12)*0.32;
        float F = pow(1.0-max(V.y,0.0),5.0);
        vec3 turq = mix(vec3(0.42,0.62,0.48), vec3(0.02,0.36,0.37), smoothstep(0.2,4.5,dep+n2*0.4)); turq *= 1.0+0.25*n1;
        float ta = uTurq*smoothstep(6.5,1.8,dep)*mix(0.78,0.30,F);
        float a = max(ta, foam*0.92); vec3 col = mix(turq*light, vec3(0.85,0.9,0.92)*light, foam);
        a *= smoothstep(-0.9,-0.3,dep); if (a < 0.01) discard;
        gl_FragColor = vec4(envFog(col, vW), a);
      }`,
  });
}
