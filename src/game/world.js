// Visual side of the ships, torpedoes and shells: builds the models and follows the simulation.
import * as THREE from 'three';
import { WARSHIPS } from '../models/warships.js';
import { MERCHANTS } from '../models/merchants.js';
import { SUBS, buildTorpedo, buildDepthCharge } from '../models/subs.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

export function createWorld({ scene, env, ocean, fx }) {
  const group = new THREE.Group(); scene.add(group);
  let ships = [], sub = null, waterList = [], torps = new Map(), charges = new Map(), shells = new Map(), torpProto = null, chargeProto = null;
  const tmp = V(), tmp2 = V();
  const dispose = o => o.traverse(c => { if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose(); });

  function addShip(s) {
    const def = WARSHIPS[s.type] || MERCHANTS[s.model || s.type]; const m = def.build({ env, seed: s.idx * 17 + 3, variant: s.variant || 0, lit: !!s.lit });
    m.object.rotation.order = 'YXZ'; group.add(m.object);
    const v = { s, m, y: 0, px: 0, rz: 0, smoke: [], fires: [], holes: 0, water: { x: s.x, z: s.z, heading: s.heading, speed: s.speed, length: m.length, beam: m.beam, turn: 0 } };
    if (s.st.max > 0) for (const f of (m.funnels || []).slice(0, 2)) v.smoke.push(fx.smokeStack(m.object, f, { rate: s.move.anchor ? 0.15 : 0.5, color: s.kind === 'escort' ? 0x55585a : 0x2b2826, size: 0.7 + s.st.len / 200 }));
    ships.push(v); waterList.push(v.water); s.view = v; return v;
  }
  const api = {
    group, get sub() { return sub; }, get ships() { return ships; },
    async build(sim, progress) {
      api.clear();
      sub = SUBS[sim.boat.model].build({ env, seed: 1 }); sub.object.rotation.order = 'YXZ'; group.add(sub.object);
      sub.water = { x: 0, z: 0, heading: 0, speed: 0, length: sub.length, beam: sub.beam, turn: 0 }; sub.px = sub.rz = sub.y = 0; waterList.push(sub.water);
      sub.smoke = null; torpProto ||= buildTorpedo({ env }); chargeProto ||= buildDepthCharge({ env });
      let i = 0; for (const s of sim.ships) { addShip(s); progress?.(++i / sim.ships.length); await new Promise(r => setTimeout(r)); }
      ocean.setShips(waterList);
    },
    clear() { for (const v of ships) { v.smoke.forEach(h => h.stop()); v.fires.forEach(h => h.stop()); dispose(v.m.object); v.m.materials?.dispose?.(); } if (sub) { dispose(sub.object); sub.materials?.dispose?.(); } for (const t of torps.values()) t.trail.stop(); for (const h of shells.values()) h.stop(); torps.clear(); charges.clear(); shells.clear(); group.clear(); ships = []; waterList = []; sub = null; ocean.setShips([]); },
    // local position on the sub to world
    subPoint: (local, out) => sub.object.localToWorld(out.copy(local)),
    addCharge(e) { const o = chargeProto.clone(); group.add(o); const s = e.ship; charges.set(o, { x: e.x, z: e.z, t: 0, dx: 0, y0: 4, sx: s.x - Math.sin(s.heading) * s.st.len / 2, sz: s.z + Math.cos(s.heading) * s.st.len / 2 }); },
    hole(v, x, y, z, r) { const u = v.m.materials?.uniforms?.uHoles?.value; if (!u) return; const p = v.m.object.worldToLocal(tmp.set(x, y, z)); p.x = Math.sign(p.x || 1) * Math.min(Math.abs(p.x), v.m.beam / 2); u[v.holes++ % u.length].set(p.x, p.y, p.z, r); },
    fireAt(v, scale) { const list = v.m.fires?.length ? v.m.fires : [V(0, v.m.deckY || 5, 0)]; if (v.fires.length < Math.min(3, list.length)) v.fires.push(fx.fire(v.m.object, list[v.fires.length % list.length], scale)); else v.fires.forEach(f => f.setScale(scale)); },
    update(sim, dt, time) {
      const o = sim.sub, h = o.heading, sn = Math.sin(h), cs = Math.cos(h), L = sub.length * 0.36, B = sub.beam * 0.7, up = 1 - THREE.MathUtils.smoothstep(o.depth, 1, 16);
      const hm = ocean.getHeight(o.x, o.z), hf = ocean.getHeight(o.x + sn * L, o.z - cs * L), hb = ocean.getHeight(o.x - sn * L, o.z + cs * L), hs = ocean.getHeight(o.x + cs * B, o.z + sn * B), hp = ocean.getHeight(o.x - cs * B, o.z - sn * B);
      const k = Math.min(dt * 1.6, 1); sub.y += ((hm * 0.4 + hf * 0.3 + hb * 0.3) * 0.8 * up - sub.y) * k; sub.px += (Math.atan2(hf - hb, 2 * L) * 0.7 * up - sub.px) * k; sub.rz += (Math.atan2(hs - hp, 2 * B) * 0.45 * up - sub.rz) * k;
      sub.object.position.set(o.x, sub.y - o.depth, o.z); sub.object.rotation.set(o.pitch + sub.px, -h, -o.roll - sub.rz);
      sub.rudder && (sub.rudder.rotation.y = -o.rudder * 0.55); if (sub.planesFwd) sub.planesFwd.rotation.x = clamp(-o.vDepth * 0.3, -0.4, 0.4); if (sub.planesAft) sub.planesAft.rotation.x = clamp(o.vDepth * 0.3, -0.4, 0.4); for (const p of sub.props || []) p.rotation.z += o.speed * dt * 1.6;
      const w = sub.water; w.x = o.x; w.z = o.z; w.heading = h; w.speed = o.depth < 4 ? o.speed : 0; w.turn = o.yawRate || 0; w.length = o.depth < 4 ? sub.length : 0.01; w.beam = o.depth < 4 ? sub.beam : 0.01; w.depth = o.depth;
      if (sub.materials?.uniforms) sub.materials.uniforms.uWet.value = damp(sub.materials.uniforms.uWet.value, o.depth > 1 ? 1 : 0.25, o.depth > 1 ? 2 : 0.04, dt);
      sub.update?.(dt, o.speed);
      for (const v of ships) { const s = v.s; v.m.object.visible = !s.gone; if (s.gone) { v.water.speed = 0; v.water.length = 0.01; if (!v.done) { v.done = true; v.smoke.forEach(f => f.stop()); v.fires.forEach(f => f.stop()); } continue; }
        const d = Math.hypot(s.x - o.x, s.z - o.z), l = s.st.len * 0.36, a = Math.sin(s.heading), c = Math.cos(s.heading);
        if (d < 2500 || (v.sk = !v.sk)) { const y0 = ocean.getHeight(s.x, s.z), y1 = ocean.getHeight(s.x + a * l, s.z - c * l), y2 = ocean.getHeight(s.x - a * l, s.z + c * l), kk = Math.min(1, dt * 40 / s.st.len * (d < 2500 ? 1 : 2)); v.y += ((y0 + y1 + y2) / 3 * 0.8 - v.y) * kk; v.px += (Math.atan2(y1 - y2, 2 * l) * 0.7 - v.px) * kk; }
        const roll = Math.sin(time * 6.28 / (5 + s.st.beam * 0.28) + s.phase) * 0.0022 * (s.move.anchor ? 0.25 : 1) * (env.conditions.seaState * 40 + 4) * Math.min(1, 22 / s.st.beam) * 0.5;
        v.m.object.position.set(s.x, v.y - s.sink - s.flood * 1.6, s.z); v.m.object.rotation.set(v.px - s.trim, -s.heading, -s.list - roll + s.turnRate * s.speed * 0.25);
        Object.assign(v.water, { x: s.x, z: s.z, heading: s.heading, speed: s.sink > 6 ? 0 : s.speed, turn: s.turnRate, length: s.sink > s.st.h * 0.7 ? 0.01 : s.st.len, beam: s.sink > s.st.h * 0.7 ? 0.01 : s.st.beam });
        const u = v.m.materials?.uniforms; if (u) u.uDamage.value = damp(u.uDamage.value, clamp(1 - s.hp / s.st.hp, 0, 1) * 0.8, 0.3, dt);
        if (s.fire > 0.15 && !s.sinking) api.fireAt(v, 0.4 + s.fire); if (s.sinking) { const q = clamp(1 - s.sink / (s.st.h * 0.8), 0, 1); v.fires.forEach(f => f.setScale(q * (0.6 + s.fire))); v.smoke.forEach(f => f.setRate(q * 0.4)); }
        if (v.m.turrets?.length) { const aim = sim.alarm && o.depth < 3 && !s.sinking && s.aimT > 0 ? Math.atan2(o.x - s.x, -(o.z - s.z)) : null; for (const t of v.m.turrets) { t.home ??= t.yaw.rotation.y; let want = t.home; if (aim !== null) { const r = -(aim - s.heading), mid = t.arc ? (t.arc[0] + t.arc[1]) / 2 : 0, half = t.arc ? (t.arc[1] - t.arc[0]) / 2 : 9, q = Math.atan2(Math.sin(r - mid), Math.cos(r - mid)); t.bears = Math.abs(q) < half; if (t.bears) want = r; } const e = Math.atan2(Math.sin(want - t.yaw.rotation.y), Math.cos(want - t.yaw.rotation.y)); t.yaw.rotation.y += clamp(e, -0.25 * dt, 0.25 * dt); } }
        v.m.update?.(dt, s.speed); }
      for (const t of sim.torps) { let q = torps.get(t.id); if (!q) { q = { o: torpProto.clone(), trail: fx.torpedoTrail({ steam: sim.sc.torpedo.steam }) }; q.o.rotation.order = 'YXZ'; group.add(q.o); torps.set(t.id, q); } q.o.position.set(t.x, -3.2, t.z); q.o.rotation.y = -t.heading; q.trail.push(t.x, t.z); }
      for (const p of sim.shells) { let q = shells.get(p.id); if (!q) { q = fx.shell(tmp.set(p.x, p.y, p.z)); shells.set(p.id, q); } q.set(tmp.set(p.x, p.y, p.z)); }
      for (const [m, c] of charges) { c.t += dt; const f = Math.min(1, c.t / 1.3); m.position.set(c.sx + (c.x - c.sx) * f, c.t < 1.3 ? 3 + 9 * c.t - 8.6 * c.t * c.t : -(c.t - 1.3) * 4, c.sz + (c.z - c.sz) * f); m.rotation.x += dt * 4; if (c.t > 1.3 && !c.s) { c.s = 1; fx.splash(tmp2.set(c.x, 0, c.z), 0.5); } if (c.t > 9) { group.remove(m); charges.delete(m); } }
    },
    torpEnd(id) { const q = torps.get(id); if (q) { group.remove(q.o); q.trail.stop(); torps.delete(id); } },
    shellEnd(id) { shells.get(id)?.stop(); shells.delete(id); },
    muzzle(s, bearing, out) { const v = s.view, t = v.m.turrets?.filter(t => t.bears && t.muzzle) || []; if (t.length) return t[(s.shot = (s.shot || 0) + 1) % t.length].muzzle.getWorldPosition(out); return out.set(s.x + Math.sin(bearing) * s.st.beam * 0.6, s.st.h * 0.5, s.z - Math.cos(bearing) * s.st.beam * 0.6); },
  };
  return api;
}
