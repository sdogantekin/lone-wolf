// Isolated scene for looking at one asset. URL params: sun, moon, cloud, fog, sea, cam=x,y,z, look=x,y,z, fov, t (seconds to pre-run), ocean=0
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createEnv } from '/src/gfx/env.js';
import { createOcean } from '/src/gfx/ocean.js';
export const q = new URLSearchParams(location.search);
export const num = (k, d) => (q.has(k) ? +q.get(k) : d);
export const vec = (k, d) => (q.has(k) ? q.get(k).split(',').map(Number) : d);
export function createHarness({ cam = [120, 40, 160], look = [0, 5, 0], fov = 45, conditions = {}, onUpdate } = {}) {
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(num('fov', fov), innerWidth / innerHeight, 0.5, 20000);
  camera.position.set(...vec('cam', cam));
  const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(...vec('look', look)); controls.update();
  const env = createEnv({ scene, renderer });
  const c = { ...conditions };
  for (const [k, p] of [['sunElev', 'sun'], ['sunAz', 'sunaz'], ['moonElev', 'moon'], ['moonAz', 'moonaz'], ['cloudCover', 'cloud'], ['fogDensity', 'fog'], ['seaState', 'sea'], ['rain', 'rain'], ['aurora', 'aurora'], ['cityGlow', 'city'], ['exposure', 'exp']]) if (q.has(p)) c[k] = +q.get(p);
  env.setConditions(c);
  const ocean = q.get('ocean') === '0' ? null : createOcean({ scene, env, renderer }); ocean?.setConditions(env.conditions);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new OutputPass());
  const h = { renderer, scene, camera, controls, env, ocean, time: 0, onUpdate };
  const step = dt => { h.time += dt; env.update(dt, camera); ocean?.update(dt, camera); h.onUpdate?.(dt, h.time); };
  let last = performance.now(), frames = 0, pre = num('t', 0);
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (pre > 0) { for (; pre > 0; pre -= 0.05) step(0.05); }
    step(dt); renderer.toneMappingExposure = env.exposure; composer.render(dt); if (++frames === 5) window.__ready = true;
  });
  window.__h = h; return h;
}
