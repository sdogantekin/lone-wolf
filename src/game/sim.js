// Game simulation. No rendering and no DOM: runs under node for tools/simtest.mjs. Emits events that main.js turns into sound and effects.
import { BOATS, SHIP_STATS, DIFFICULTY } from './scenarios.js';
export const KN = 0.5144, D2R = Math.PI / 180, G = 9.81;
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const norm = a => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
export const bearingTo = (ax, az, bx, bz) => norm(Math.atan2(bx - ax, -(bz - az)));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
const hyp = Math.hypot;
export const TELEGRAPH = { '-2': -0.45, '-1': -0.22, 0: 0, 1: 0.25, 2: 0.5, 3: 0.75, 4: 1 };
export const LAND_SAFE = -9;

// intercept: bearing for a weapon of speed v fired from the origin at a target at (dx,dz) moving (vx,vz); null when it cannot catch up
export function leadSolution(dx, dz, vx, vz, v) {
  const a = vx * vx + vz * vz - v * v, b = 2 * (dx * vx + dz * vz), c = dx * dx + dz * dz;
  let t;
  if (Math.abs(a) < 1e-6) t = -c / b; else {
    const q = b * b - 4 * a * c; if (q < 0) return null;
    const s = Math.sqrt(q), t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
    t = Math.min(...[t1, t2].filter(x => x > 0));
  }
  return Number.isFinite(t) && t > 0 ? { t, bearing: bearingTo(0, 0, dx + vx * t, dz + vz * t) } : null;
}

export class Sim {
  constructor(scenario, difficulty = 'normal', { heightAt = null, random = Math.random } = {}) {
    this.sc = scenario; this.diffName = difficulty; this.diff = DIFFICULTY[difficulty]; this.heightAt = heightAt || (() => -4000); this.rnd = random;
    const b = this.boat = BOATS[scenario.boatType], p = scenario.player;
    this.time = 0; this.events = []; this.over = null; this.acc = 0; this.h = 1 / 30;
    this.sub = { x: p.x, z: p.z, heading: p.course * D2R, ordered: null, rudder: 0, rudderIn: 0, depth: 0, orderedDepth: 0, vDepth: 0, speed: 0, telegraph: 0, pitch: 0, roll: 0, hull: 1, battery: 1, oxygen: 1,
      silent: false, noise: 0, noiseBurst: 0, scopeUp: false, scopeDepth: 11, crash: false, gunAmmo: b.gunAmmo, gunReload: 0, reserve: b.reserve, stress: 0 };
    this.tubes = Array.from({ length: b.bow + b.stern }, (_, i) => ({ state: 'ready', t: 1, end: i < b.bow ? 'bow' : 'stern' })); this.tube = 0;
    this.torps = []; this.charges = []; this.shells = []; this.pings = []; this.ownPing = null; this.nid = 1;
    this.ships = scenario.ships.map((s, i) => {
      const st = s.stats ? { ...SHIP_STATS[s.type], ...s.stats } : SHIP_STATS[s.type];
      const sh = { ...s, move: { ...s.move }, st, idx: i, heading: s.course * D2R, speed: s.move.anchor ? 0 : (s.move.speed ?? 8) * KN, turnRate: 0, hp: st.hp, flood: 0, list: 0, trim: 0, sink: 0, sinking: false, sunk: false, gone: false, fire: 0,
        kind: st.kind, suspicion: 0, mode: 'route', wp: 0, zig: 0, zigT: 20 + i * 7, wakeT: null, asw: st.asw, gunT: 4 + this.rnd() * 4, pingT: this.rnd() * 3, deaf: 0, contactT: 1e9, dropLeft: 0, dropT: 0, phase: this.rnd() * 6.28, avoid: 0, burst: 0,
        track: { q: 0, ex: this.rnd() - 0.5, ez: this.rnd() - 0.5, seen: -1e9, x: s.x, z: s.z, heading: s.course * D2R, speed: 0, visible: false } };
      return sh;
    });
    this.byId = Object.fromEntries(this.ships.map(s => [s.id, s]));
    this.alarm = false; this.datum = null; this.target = null; this.calm = 0; this.everDetected = false;
    this.objectives = scenario.objectives.map(o => ({ ...o, done: false, failed: false }));
    this.stats = { tonnage: 0, sunk: [], torpedoesFired: 0, torpedoHits: 0, shellsFired: 0, shellHits: 0 };
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  msg(key, level = 'info', v = {}) { this.emit('msg', { key, level, v }); }
  drain() { const e = this.events; this.events = []; return e; }
  get surfaced() { return this.sub.depth < 2.5; }
  get atScope() { return this.sub.depth <= this.sub.scopeDepth + 0.8; }
  get maxDepth() { return Math.max(0, -this.heightAt(this.sub.x, this.sub.z) - 6); }

  // ---- orders ----
  setTelegraph(v) { v = clamp(Math.round(v), -2, 4); if (v !== this.sub.telegraph) { this.sub.telegraph = v; this.emit('telegraph'); } }
  setHeading(h) { this.sub.ordered = norm(h); this.sub.rudderIn = 0; }
  setDepth(d) { const s = this.sub; d = clamp(d, 0, this.boat.crush * 1.15); if (s.orderedDepth < 1 && d >= 1) this.emit('dive'); if (s.orderedDepth >= 1 && d < 1) this.emit('blow'); s.orderedDepth = d; if (d < 1) s.crash = false; }
  get evadeDepth() { return Math.min(this.sc.layer < 900 ? this.sc.layer + 15 : 60, this.boat.crush * (0.55 + 0.45 * this.sub.hull) * 0.82, Math.max(this.maxDepth - 3, 5)); }
  crashDive() { const d = this.evadeDepth; this.setDepth(d); this.sub.crash = true; if (this.sub.telegraph < 4) this.setTelegraph(4); this.msg('crash', 'warn'); }
  toggleSilent() { this.sub.silent = !this.sub.silent; this.msg(this.sub.silent ? 'silentOn' : 'silentOff'); }
  ping() {
    if (this.ownPing !== null && this.ownPing < 4) return; this.ownPing = 0; this.emit('ownPing');
    for (const s of this.ships) { if (s.gone) continue; const d = hyp(s.x - this.sub.x, s.z - this.sub.z);
      if (d < 5000 && this.los(s)) { s.track.q = 1; s.track.seen = this.time; }
      if (s.kind === 'escort' && d < 4000 && !s.sinking) { this.suspect(s, 0.75); } }
  }
  selectTarget(id) { this.target = this.byId[id] && !this.byId[id].gone ? id : null; }
  // next = false: the contact nearest to where we look. next = true: the one clockwise from the present target (dir -1: counter-clockwise).
  cycleTarget(look, next = false, dir = 1) {
    const c = this.ships.filter(s => !s.gone && !s.sinking && s.track.q > 0.15); if (!c.length) return;
    c.sort((a, b) => Math.abs(wrap(bearingTo(this.sub.x, this.sub.z, a.x, a.z) - look)) - Math.abs(wrap(bearingTo(this.sub.x, this.sub.z, b.x, b.z) - look)));
    const t = next && this.byId[this.target]; if (!t || t.gone) { this.target = c[0].id; return; }
    const b0 = bearingTo(this.sub.x, this.sub.z, t.track.x, t.track.z), off = s => norm(dir * (bearingTo(this.sub.x, this.sub.z, s.track.x, s.track.z) - b0));
    const o = c.filter(s => s !== t).sort((a, b) => off(a) - off(b)); if (o.length) this.target = o[0].id;
  }
  selectTube(i) { if (this.tubes[i]) this.tube = i; }

  solution() {
    const s = this.byId[this.target]; if (!s || s.gone) return null;
    const t = s.track, o = this.sub, tx = t.x, tz = t.z, range = hyp(tx - o.x, tz - o.z), bearing = bearingTo(o.x, o.z, tx, tz);
    const v = this.sc.torpedo.speed * KN, L = leadSolution(tx - o.x, tz - o.z, Math.sin(t.heading) * t.speed, -Math.cos(t.heading) * t.speed, v);
    const ok = L && L.t * v < this.sc.torpedo.range;
    return { ship: s, range, bearing, aob: wrap(bearing + Math.PI - t.heading), lead: L ? L.bearing : bearing, eta: L ? L.t : null, quality: ok ? t.q * clamp(1.25 - range / 5000, 0.1, 1) : 0 };
  }
  canFire(b) { // tube for a bearing: gyro angle limit 100 degrees off the tube axis
    const rel = Math.abs(wrap(b - this.sub.heading)), end = rel <= Math.PI / 2 ? 'bow' : 'stern';
    if (this.sub.depth > this.sub.scopeDepth + 8) return { err: 'tooDeep' };
    let i = this.tubes[this.tube]?.state === 'ready' && this.tubes[this.tube].end === end ? this.tube : this.tubes.findIndex(t => t.state === 'ready' && t.end === end);
    if (i < 0) { i = this.tubes.findIndex(t => t.state === 'ready'); if (i < 0) return { err: 'noTube' }; if (rel > 1.75 && this.tubes[i].end === 'bow' || rel < 1.39 && this.tubes[i].end === 'stern') return { err: 'badAngle' }; }
    return { i };
  }
  fireTorpedo(look) {
    if (this.over) return false;
    const sol = this.solution(), aim = this.diff.aim * D2R; let b = look, locked = false;
    if (sol && sol.quality > 0.3 && this.diff.autoLead && (Math.abs(wrap(sol.lead - look)) < aim || Math.abs(wrap(sol.bearing - look)) < aim)) { b = sol.lead + (this.rnd() - 0.5) * 0.02 * (1.4 - sol.quality); locked = true; }
    const c = this.canFire(b); if (c.err) { this.msg(c.err, 'warn'); return false; }
    const tube = this.tubes[c.i], s = this.sub, dir = tube.end === 'bow' ? s.heading : s.heading + Math.PI, off = this.boat.len / 2 + 4;
    tube.state = 'empty'; tube.t = 0; const nx = this.tubes.findIndex(t => t.state === 'ready' && t.end === tube.end); this.tube = nx >= 0 ? nx : Math.max(0, this.tubes.findIndex(t => t.state === 'ready'));
    const x = s.x + Math.sin(dir) * off, z = s.z - Math.cos(dir) * off;
    // aim point keeps the shot true although it leaves from the end of the boat, not from the periscope
    let gyro = b; if (locked) { const k = sol.ship.track, L = leadSolution(k.x - x, k.z - z, Math.sin(k.heading) * k.speed, -Math.cos(k.heading) * k.speed, this.sc.torpedo.speed * KN); if (L) gyro = L.bearing + wrap(b - sol.lead); }
    else { const R = sol ? sol.range : 1500; gyro = bearingTo(x, z, s.x + Math.sin(b) * R, s.z - Math.cos(b) * R); }
    this.torps.push({ id: this.nid++, x, z, heading: dir, gyro: norm(gyro), run: 0, dead: false, dud: this.rnd() < this.sc.torpedo.dud * this.diff.dud, x0: x, z0: z });
    s.noiseBurst = 0.35; this.stats.torpedoesFired++; this.emit('torpedo', { x, z }); this.msg(locked ? 'losLocked' : 'los'); return true;
  }
  // dir: bearing + elevation of the barrel
  fireGun(bearing, elev, from) {
    const s = this.sub; if (!this.surfaced || s.depth > 1.2 || this.over) { this.msg('gunSub', 'warn'); return false; }
    if (s.gunReload > 0) return false; if (s.gunAmmo <= 0) { this.msg('gunEmpty', 'warn'); return false; }
    s.gunAmmo--; s.gunReload = this.boat.gunReload; this.stats.shellsFired++;
    const v = this.boat.gunV, b = bearing + (this.rnd() - 0.5) * 0.004, e = elev + (this.rnd() - 0.5) * 0.002;
    this.shells.push({ id: this.nid++, own: true, x: from.x, y: from.y, z: from.z, vx: Math.sin(b) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: -Math.cos(b) * Math.cos(e) * v, t: 0 });
    s.noiseBurst = 1; this.emit('ownGun', { from, bearing: b, elev: e });
    for (const k of this.ships) if (k.kind === 'escort' && !k.sinking) { const d = hyp(k.x - s.x, k.z - s.z); if (d < 6000) this.suspect(k, this.sc.vis < 1500 ? 0.35 : 0.5); }
    return true;
  }

  // ---- helpers ----
  los(s) { return this.losPts(this.sub.x, this.sub.z, s.x, s.z); }
  losPts(x, z, x2, z2) { if (!this.sc.coast) return true; const n = Math.max(4, Math.ceil(hyp(x2 - x, z2 - z) / 120)); for (let i = 1; i < n; i++) if (this.heightAt(x + (x2 - x) * i / n, z + (z2 - z) * i / n) > 6) return false; return true; }
  suspect(s, a) { const was = s.suspicion; s.suspicion = clamp(s.suspicion + a, 0, 1.6);
    if (was < 0.4 && s.suspicion >= 0.4) { this.setDatum(s, 180); if (s.mode === 'route') s.mode = 'investigate'; this.msg('suspicious', 'warn', { name: s.name }); }
    if (was < 1 && s.suspicion >= 1) { this.setDatum(s, 40); this.raiseAlarm(s); } }
  setDatum(s, err) { const e = err * (0.3 + this.rnd() * 0.7), a = this.rnd() * 6.283; s.datum = { x: this.sub.x + Math.cos(a) * e, z: this.sub.z + Math.sin(a) * e, t: this.time, heading: this.sub.heading, speed: this.sub.speed, depth: this.sub.depth }; }
  raiseAlarm(by) {
    this.everDetected = true; if (!this.alarm) { this.alarm = true; this.msg('detected', 'danger'); this.emit('alarm'); }
    if (by.kind === 'escort') by.mode = 'hunt'; by.contactT = 0;
    for (const s of this.ships) { if (s === by || s.sinking || s.neutral) continue;
      if (s.wakeT === null && s.wake) s.wakeT = s.wake * (0.7 + this.rnd() * 0.6);
      if (s.kind === 'escort' && s.mode !== 'hunt' && hyp(s.x - by.x, s.z - by.z) < 4500) { s.datum = by.datum && { ...by.datum }; if (s.datum) s.mode = 'investigate'; s.suspicion = Math.max(s.suspicion, 0.6); } }
  }

  // ---- main step ----
  update(dt) { this.acc += dt; let n = 0; while (this.acc >= this.h - 1e-9 && n++ < 40) { this.acc -= this.h; this.step(this.h); } if (n >= 40) this.acc = 0; }
  step(dt) {
    this.time += dt; if (this.ownPing !== null && (this.ownPing += dt) > 12) this.ownPing = null;
    if (!this.over) this.stepSub(dt);
    for (const s of this.ships) this.stepShip(s, dt);
    this.stepTorps(dt); this.stepCharges(dt); this.stepShells(dt); this.stepTracks(dt);
    for (let i = this.pings.length; i--;) if ((this.pings[i].age += dt) > 5) this.pings.splice(i, 1);
    if (!this.over) this.stepObjectives(dt);
  }
  stepSub(dt) {
    const s = this.sub, b = this.boat, wet = s.depth > 3;
    const order = TELEGRAPH[s.telegraph], top = (wet ? b.sub : b.surf) * (s.silent && wet ? 0.35 : 1) * (s.battery <= 0 && wet ? 0.3 : 1);
    s.speed = approach(s.speed, order * top * KN, dt * (wet ? 0.22 : 0.32));
    // steering: held rudder overrides an ordered course
    let r = s.rudderIn; if (r) s.ordered = null; else if (s.ordered !== null) { const d = wrap(s.ordered - s.heading); r = clamp(d * 5 - (s.yawRate || 0) * 6, -1, 1); if (Math.abs(d) < 0.004 && Math.abs(s.yawRate || 0) < 0.003) r = 0; }
    s.rudder = approach(s.rudder, r, dt * 0.9);
    const way = clamp(Math.abs(s.speed) / (4.5 * KN), 0.12, 1) * (s.speed < 0 ? -0.7 : 1);
    s.yawRate = approach(s.yawRate || 0, s.rudder * b.turn * D2R * way * (wet ? 0.8 : 1), dt * 0.03);
    s.heading = norm(s.heading + s.yawRate * dt);
    s.x += Math.sin(s.heading) * s.speed * dt; s.z -= Math.cos(s.heading) * s.speed * dt;
    // depth keeping
    const bed = this.maxDepth, want = Math.min(s.orderedDepth, Math.max(bed, 0)), err = want - s.depth, rate = (s.crash ? 1.75 : 1.15) * (0.55 + 0.45 * clamp(Math.abs(s.speed) / 3, 0, 1));
    s.vDepth = approach(s.vDepth, clamp(err * 0.35, -rate, rate), dt * 0.35); s.depth = Math.max(0, s.depth + s.vDepth * dt); if (s.crash && Math.abs(err) < 3) s.crash = false;
    s.pitch = approach(s.pitch, clamp(-s.vDepth * 0.13, -0.24, 0.24), dt * 0.06); s.roll = approach(s.roll, -s.yawRate * (wet ? 1.2 : 2.4) * clamp(Math.abs(s.speed) / 5, 0, 1), dt * 0.08);
    if (bed < 4 || s.depth > bed + 1.5) { s.depth = Math.min(s.depth, Math.max(bed, 0)); if (bed < 1.5) { if (Math.abs(s.speed) > 0.6) { this.damage(0.06 * Math.abs(s.speed) / 4, 'ground'); this.emit('ground'); this.msg('aground', 'danger'); }
      const e = 25, gx = this.heightAt(s.x + e, s.z) - this.heightAt(s.x - e, s.z), gz = this.heightAt(s.x, s.z + e) - this.heightAt(s.x, s.z - e), g = hyp(gx, gz) || 1; s.x -= gx / g * 3; s.z -= gz / g * 3; s.speed *= -0.15; } }
    // machinery
    if (wet) { s.battery = Math.max(0, s.battery - dt * (0.00006 + 0.0011 * (Math.abs(s.speed) / (b.sub * KN)) ** 2.4)); s.oxygen = Math.max(0, s.oxygen - dt / 5400); if (s.battery < 0.15 && !this.wBat) { this.wBat = true; this.msg('battery', 'warn'); } }
    else { s.battery = Math.min(1, s.battery + dt * 0.0022); s.oxygen = Math.min(1, s.oxygen + dt * 0.02); this.wBat = false; }
    if (s.oxygen <= 0) this.damage(dt * 0.004, 'oxygen');
    s.hull = Math.min(Math.max(s.hull, 0), 1); if (s.hull < 0.75 && s.hull > 0) s.hull += dt * 0.00035;
    const crush = b.crush * (0.55 + 0.45 * s.hull); s.crush = crush; s.stress = clamp((s.depth - crush * 0.6) / (crush * 0.4), 0, 1.3);
    if (s.depth > crush) { this.damage(dt * 0.02 * (1 + (s.depth - crush) / 8), 'crush'); }
    s.gunReload = Math.max(0, s.gunReload - dt); s.noiseBurst = Math.max(0, s.noiseBurst - dt * 0.12);
    const sp = Math.abs(s.speed) / KN;
    s.noise = clamp((wet ? 0.05 + (sp / 8.5) ** 1.7 * 0.8 : 0.3 + sp / 40) * (s.silent ? 0.45 : 1) + s.noiseBurst, 0, 1);
    for (const t of this.tubes) if (t.state !== 'ready') {
      if (t.state === 'empty') { if (s.reserve > 0) { s.reserve--; t.state = 'loading'; t.t = 0; } continue; }
      t.t += dt / b.reload * (s.silent ? 0.35 : 1); if (t.t >= 1) { t.t = 1; t.state = 'ready'; this.emit('tubeReady'); this.msg('tubeReady', 'good', { n: this.tubes.indexOf(t) + 1 }); }
    }
    for (const k of this.ships) if (!k.gone && k.sink < k.st.h) { // collision / ramming
      const dx = s.x - k.x, dz = s.z - k.z, f = dx * Math.sin(k.heading) - dz * Math.cos(k.heading), r2 = dx * Math.cos(k.heading) + dz * Math.sin(k.heading);
      if (Math.abs(f) < k.st.len / 2 + 6 && Math.abs(r2) < k.st.beam / 2 + b.beam && s.depth < k.st.draft + 5) { if (!k.hitT || this.time - k.hitT > 4) { k.hitT = this.time; this.damage(0.18 + Math.abs(k.speed - s.speed) * 0.035, 'ram'); this.msg('collision', 'danger'); this.emit('collision', { ship: k }); if (k.kind === 'escort') this.suspect(k, 1); }
        const side = r2 >= 0 ? 1 : -1; s.x += Math.cos(k.heading) * side * 2 * dt; s.z += Math.sin(k.heading) * side * 2 * dt; } }
  }
  damage(a, why) { const s = this.sub; if (this.over) return; s.hull -= a * (why === 'crush' || why === 'oxygen' ? 1 : this.diff.dmg); if (why !== 'crush' && why !== 'oxygen') this.emit('damage', { a }); if (s.hull <= 0) { s.hull = 0; this.finish(false, why); } }
  finish(won, reason) { if (this.over) return; this.over = { won, reason, t: this.time }; this.emit('over', { won, reason }); }

  stepShip(s, dt) {
    if (s.gone) return;
    if (s.sinking) { s.speed = approach(s.speed, 0, dt * 0.12); s.sinkT += dt; const k = s.sinkT / s.sinkDur; s.list = s.listTo * Math.min(1, k * 1.6); s.trim = s.trimTo * k ** 1.6; s.sink = (s.st.h + s.st.draft + s.st.len * 0.22) * k ** 2.2; this.advance(s, dt);
      if (k >= 1) { s.gone = s.sunk = true; this.emit('gone', { ship: s }); if (this.target === s.id) this.target = null; } return; }
    s.flood = approach(s.flood, 1 - s.hp / s.st.hp, dt * 0.02); s.list = s.flood * 0.12 * (s.listDir || 0);
    if (s.fire > 0 && s.doom) { s.doom -= dt; if (s.doom <= 0) { s.doom = 0; this.emit('magazine', { ship: s }); this.msg('magazine', 'good', { name: s.name }); this.sinkShip(s, 'fire'); return; } }
    let want = s.speed, course = s.heading; const m = s.move, max = s.st.max * KN * (1 - 0.65 * s.flood);
    if (s.wakeT !== null && s.wakeT > 0) s.wakeT -= dt; const awake = !m.anchor || (s.wakeT !== null && s.wakeT <= 0 && s.st.max > 0);
    if (s.kind === 'escort' && awake) [want, course] = this.escortAI(s, dt, max);
    else if (m.anchor && !awake) { want = 0; if (s.kind === 'escort') this.sense(s, dt); if (s.wake && s.suspicion >= 1 && s.wakeT === null) s.wakeT = 5; }
    else {
      if (this.alarm) { if ((s.zigT -= dt) < 0) { s.zigT = 45 + this.rnd() * 45; s.zig = (this.rnd() - 0.5) * 1.1; } } else s.zig = approach(s.zig, 0, dt * 0.02);
      if (m.leader) [want, course] = this.station(s, max); else { course = (m.anchor ? s.course * D2R : m.course * D2R) + s.zig; want = m.anchor ? max * 0.6 : Math.min(max, m.speed * KN * (this.alarm ? 1.15 : 1)); }
      if (s.kind !== 'escort') this.lookout(s, dt);
    }
    if (s.st.guns && !m.neutral) this.enemyGun(s, dt);
    if ((s.avT = (s.avT || 0) - dt) <= 0) { s.avT = 0.2; const c = this.avoid(s, course, dt); s.avC = c === course ? null : c; } if (s.avC != null) course = s.avC;
    const d = wrap(course - s.heading), rate = s.st.turn * D2R * clamp(s.speed / (5 * KN), 0.1, 1) * (1 - 0.5 * s.flood);
    s.turnRate = approach(s.turnRate, clamp(d * 0.6, -rate, rate), dt * 0.02); s.heading = norm(s.heading + s.turnRate * dt);
    s.speed = approach(s.speed, Math.min(want, max), dt * (s.kind === 'escort' ? 0.35 : 0.1)); this.advance(s, dt);
  }
  advance(s, dt) { s.x += Math.sin(s.heading) * s.speed * dt; s.z -= Math.cos(s.heading) * s.speed * dt; }
  station(s, max) {
    const L = this.byId[s.move.leader]; if (!L || L.gone || L.sinking) return [Math.min(max, (this.sc.ships.find(k => k.id === s.move.leader).move.speed || 8) * KN), (this.sc.ships.find(k => k.id === s.move.leader).course) * D2R];
    const [a, r0] = s.move.station, w = (s.move.weave || 0) * Math.sin(this.time * 0.012 + s.phase), r = r0 + (Math.abs(a) > Math.abs(r0) ? w : 0), a2 = a + (Math.abs(a) > Math.abs(r0) ? 0 : w);
    const h = L.heading, tx = L.x + Math.sin(h) * (a2 + 250) + Math.cos(h) * r, tz = L.z - Math.cos(h) * (a2 + 250) + Math.sin(h) * r, along = (tx - s.x) * Math.sin(h) - (tz - s.z) * Math.cos(h) - 250;
    return [clamp(L.speed + along * 0.02, L.speed * 0.45, max), bearingTo(s.x, s.z, tx, tz)];
  }
  avoid(s, course, dt) {
    // shore: probe ahead, take the nearest clear side. Other ships: keep right
    if (this.sc.coast && s.speed > 0.3) { const lim = LAND_SAFE - s.st.draft * 0.3, R = 160 + s.speed * 28;
      const clear = c => this.heightAt(s.x + Math.sin(c) * R, s.z - Math.cos(c) * R) < lim && this.heightAt(s.x + Math.sin(c) * R * 0.5, s.z - Math.cos(c) * R * 0.5) < lim;
      if (!clear(course)) for (let i = 1; i <= 9; i++) { const a = i * 0.33, p = s.side || 1; if (clear(course + a * p)) { course += a * p; break; } if (clear(course - a * p)) { course -= a * p; s.side = -p; break; } } }
    for (const o of this.ships) { if (o === s || o.gone || o.sink > 15) continue; const dx = o.x - s.x, dz = o.z - s.z, d = hyp(dx, dz), R = (s.st.len + o.st.len) * 0.75 + s.speed * 10; if (d > R) continue;
      const rel = wrap(bearingTo(s.x, s.z, o.x, o.z) - s.heading); if (Math.abs(rel) < 1.3 && (s.st.len <= o.st.len || o.speed < 1 || o.sinking)) { course = s.heading + (rel >= 0 ? -1 : 1) * 0.9 * (1.4 - Math.abs(rel) * 0.5); } }
    return course;
  }

  // ---- detection ----
  profile() { const s = this.sub; if (s.depth < 1.5) return 1; if (s.depth < 6) return 0.5; if (s.scopeUp && this.atScope) return 0.13 + 0.05 * clamp(Math.abs(s.speed) / KN / 5, 0, 1); return 0; }
  visualChance(s) { // 0..1 per second-ish
    const p = this.profile(); if (!p) return 0; const d = hyp(s.x - this.sub.x, s.z - this.sub.z), end = Math.abs(Math.sin(this.sub.heading - bearingTo(s.x, s.z, this.sub.x, this.sub.z)));
    const R = this.sc.vis * p * (0.75 + 0.35 * end) * (this.alarm ? 1.25 : 1); return d > R || !this.los(s) ? 0 : (1 - d / R) ** 1.2 * 0.5 * this.diff.detect;
  }
  lookout(s, dt) { const v = this.visualChance(s) * 0.5; if (v > 0) { s.spot = (s.spot || 0) + v * dt; if (s.spot > 1 && !this.alarm) { this.setDatum(s, 80); this.raiseAlarm(s); for (const e of this.ships) if (e.kind === 'escort' && !e.sinking) { e.datum = { ...s.datum }; if (e.mode === 'route') e.mode = 'investigate'; } } } else s.spot = Math.max(0, (s.spot || 0) - dt * 0.05); }
  // returns true when this escort holds contact right now
  sense(s, dt) {
    const o = this.sub, d = hyp(s.x - o.x, s.z - o.z), db = this.diff.detect; let gain = this.visualChance(s); let hold = gain > 0.04;
    s.deaf = Math.max(0, s.deaf - dt);
    if (o.depth > 2 && s.deaf <= 0) {
      const layer = o.depth > this.sc.layer ? 0.45 : 1, cold = (s.contactT > 40 ? 0.45 : 1) / (1 + 0.22 * (s.runs || 0)), quiet = o.silent && Math.abs(o.speed) < 3.2 * KN ? 0.7 : 1, own = clamp(1.25 - s.speed / (24 * KN), 0.15, 1);
      const sea = this.sc.sonar || 1, Rp = 1750 * sea * o.noise * own * layer; if (d < Rp) { gain += (1 - d / Rp) * 0.22 * db; hold ||= gain > 0.09; }
      // active sonar once suspicious
      if (s.mode !== 'route' && s.asw >= 0 && (s.pingT -= dt) <= 0) { s.pingT = d < 700 ? 1.6 : 3.2;
        const rel = Math.abs(wrap(bearingTo(s.x, s.z, o.x, o.z) - s.heading)), R = 1200 * sea * layer * (0.65 + 0.35 * Math.abs(Math.sin(wrap(bearingTo(s.x, s.z, o.x, o.z) - o.heading)))) * own * (s.type === 'trawler_patrol' ? 0.65 : 1);
        const slant = d / Math.max(o.depth, 1); // boats pass under the beam at close range
        const hit = d < R && rel < 1.35 && slant > 1.6 && this.los(s) && this.rnd() < (0.35 + 0.5 * (1 - d / R)) * db * cold * quiet;
        if (d < 3200) this.emit('enemyPing', { ship: s, d, hit }); if (d < 3200) this.pings.push({ bearing: bearingTo(o.x, o.z, s.x, s.z), strength: clamp(1 - d / 3200, 0.1, 1), age: 0 });
        if (hit) { this.suspect(s, 0.45); s.contactT = 0; this.setDatum(s, 30 / db); } }
    }
    if (gain > 0) { this.suspect(s, gain * dt); if (hold && s.suspicion >= 1) { s.contactT = 0; if (!s.datum || this.time - s.datum.t > 1.5) this.setDatum(s, 55 / db); } }
    s.contactT += dt; if (s.contactT > 25) s.suspicion = Math.max(0, s.suspicion - dt * (s.mode === 'route' ? 0.03 : 0.006));
    return s.contactT < 6;
  }
  escortAI(s, dt, max) {
    const o = this.sub; this.sense(s, dt); const hunt = Math.min(max, 19 * KN);
    if (s.mode === 'route' || !s.datum) {
      const m = s.move; if (m.leader) return this.station(s, max);
      if (m.patrol) { const w = m.patrol[s.wp]; if (hyp(w[0] - s.x, w[1] - s.z) < 180) s.wp = (s.wp + 1) % m.patrol.length; return [m.speed * KN, bearingTo(s.x, s.z, w[0], w[1])]; }
      return m.anchor ? [max * 0.35, s.heading + 0.01] : [m.speed * KN, m.course * D2R];
    }
    const age = this.time - s.datum.t, D = s.datum;
    if (age > 190 || s.suspicion < 0.08) { s.mode = 'route'; s.datum = null; s.suspicion = Math.min(s.suspicion, 0.2); this.msg('lost', 'good', { name: s.name }); return [s.speed, s.heading]; }
    const px = D.x + Math.sin(D.heading) * D.speed * Math.min(age, 25), pz = D.z - Math.cos(D.heading) * D.speed * Math.min(age, 25), d = hyp(px - s.x, pz - s.z), b = bearingTo(s.x, s.z, px, pz);
    if (s.dropLeft > 0) { s.dropT -= dt; if (s.dropT <= 0) { s.dropT = 1.5; s.dropLeft--; this.dropCharge(s); } if (!s.dropLeft) { s.run = 24; s.deaf = 7; } return [Math.max(hunt, max * 0.8), s.heading]; }
    if (s.run > 0) { s.run -= dt; return [hunt, s.heading + 0.02]; }
    if (this.profile() >= 0.5 && s.contactT < 12) { // boat on the surface: keep the guns bearing, ram when close
      return d < 450 ? [max, bearingTo(s.x, s.z, o.x + Math.sin(o.heading) * 20, o.z - Math.cos(o.heading) * 20)] : [max, b + (d < 1100 ? 0.75 : 0.1)]; }
    if (s.mode === 'investigate') { if (d < 220) { s.mode = 'search'; s.ring = 0; } return [Math.min(max, 15 * KN), b]; }
    if (s.contactT < 14 && s.asw > 0 && s.suspicion >= 1) { // depth-charge run
      s.mode = 'hunt'; const eta = d / Math.max(s.speed, 4) + 3 + D.depth / 4, qx = D.x + Math.sin(D.heading) * D.speed * eta * 0.8, qz = D.z - Math.cos(D.heading) * D.speed * eta * 0.8, dq = hyp(qx - s.x, qz - s.z);
      if (dq < 45 + s.speed * 2.5) { s.dropLeft = Math.min(s.asw, s.type === 'trawler_patrol' ? 3 : 6); s.dropT = 0; s.runs = (s.runs || 0) + 1; this.msg('attack', 'danger', { name: s.name }); }
      return [hunt, bearingTo(s.x, s.z, qx, qz)]; }
    s.mode = 'search'; s.ring = (s.ring || 0) + dt; const R = 200 + Math.min(age, 200) * 4, a = s.phase + s.ring * 0.028 * (s.idx % 2 ? 1 : -1), tx = D.x + Math.cos(a) * R, tz = D.z + Math.sin(a) * R; return [Math.min(max, 11 * KN), bearingTo(s.x, s.z, tx, tz)];
  }
  dropCharge(s) {
    s.asw--; const side = (this.rnd() - 0.5) * 60, off = s.st.len / 2 + 3, h = s.heading, dep = Math.max(12, s.datum ? s.datum.depth : 40);
    const err = (this.rnd() - 0.5) * (34 / this.diff.acc) * clamp(dep / 60, 0.4, 1.3), x = s.x - Math.sin(h) * off + Math.cos(h) * side, z = s.z + Math.cos(h) * off + Math.sin(h) * side;
    const bed = -this.heightAt(x, z); const c = { id: this.nid++, x, z, y: 0, fuse: clamp(dep + err, 10, Math.max(10, bed - 2)), ship: s }; this.charges.push(c); this.emit('charge', { x, z, ship: s, side });
  }
  stepCharges(dt) {
    const o = this.sub;
    for (let i = this.charges.length; i--;) { const c = this.charges[i]; c.y += 4 * dt; if (c.y < c.fuse) continue; this.charges.splice(i, 1);
      const d = hyp(c.x - o.x, c.z - o.z, 0), f = (c.x - o.x) * Math.sin(o.heading) - (c.z - o.z) * Math.cos(o.heading), r = (c.x - o.x) * Math.cos(o.heading) + (c.z - o.z) * Math.sin(o.heading);
      const dist = hyp(Math.max(0, Math.abs(f) - this.boat.len / 2), r, c.y - o.depth - 2); this.emit('chargeBlast', { x: c.x, z: c.z, depth: c.y, dist, d });
      if (dist < 34) this.damage(0.62 * (1 - dist / 34) ** 1.8, 'charge');
      for (const s of this.ships) if (s.kind === 'escort' && hyp(s.x - c.x, s.z - c.z) < 900) s.deaf = Math.max(s.deaf, 5); }
  }
  enemyGun(s, dt) {
    const o = this.sub; if (o.depth > 2.5 || !this.alarm || this.over || s.neutral) return; const d = hyp(s.x - o.x, s.z - o.z), sees = d < this.sc.vis * 1.9 && d < 5500 && this.los(s); if (!sees) { s.aimT = 0; return; }
    s.aimT = (s.aimT || 0) + dt; if ((s.gunT -= dt) > 0) return; const small = s.kind === 'merchant' || s.kind === 'tanker'; s.gunT = (small ? 11 : 7) / Math.min(s.st.guns, 3) * (0.8 + this.rnd() * 0.5) * 1.6;
    const tof = d / 480, err = (22 + d * 0.045) * (small ? 1.7 : 1) / this.diff.acc * clamp(1.6 - s.aimT / 70, 0.45, 1.6), a = this.rnd() * 6.283, e = err * Math.sqrt(this.rnd());
    const tx = o.x + Math.sin(o.heading) * o.speed * tof + Math.cos(a) * e, tz = o.z - Math.cos(o.heading) * o.speed * tof + Math.sin(a) * e, b = bearingTo(s.x, s.z, tx, tz), y = s.st.h * 0.55;
    const sh = { id: this.nid++, own: false, x: s.x, y, z: s.z, t: 0, vx: (tx - s.x) / tof, vz: (tz - s.z) / tof, vy: (G * tof * tof / 2 - y) / tof, ship: s }; this.shells.push(sh); this.emit('enemyGun', { ship: s, shell: sh, bearing: b, d });
  }
  stepShells(dt) {
    const o = this.sub;
    for (let i = this.shells.length; i--;) { const p = this.shells[i]; const ox = p.x, oy = p.y, oz = p.z; p.t += dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt - G * dt * dt / 2; p.vy -= G * dt; let end = false;
      if (p.own) for (const s of this.ships) { if (s.gone) continue; const hit = this.segBox(s, ox, oy, oz, p.x, p.y, p.z); if (hit === null) continue; const q = { x: ox + (p.x - ox) * hit, y: Math.max(0.5, oy + (p.y - oy) * hit), z: oz + (p.z - oz) * hit };
        end = true; this.stats.shellHits++; this.emit('shellHit', { ship: s, ...q }); this.hurt(s, this.boat.gunDmg / (1 + s.st.hp * 0.25) * (q.y < 2.5 ? 1.5 : 1), 'gun', q); break; }
      if (!end && p.y <= 0) { end = true; if (!p.own && o.depth < 3) { const f = (p.x - o.x) * Math.sin(o.heading) - (p.z - o.z) * Math.cos(o.heading), r = (p.x - o.x) * Math.cos(o.heading) + (p.z - o.z) * Math.sin(o.heading), m = hyp(Math.max(0, Math.abs(f) - this.boat.len / 2), Math.max(0, Math.abs(r) - this.boat.beam / 2)); if (m < 1.5) { this.damage(0.13, 'gun'); this.emit('subHit', { x: p.x, z: p.z }); this.msg('hullHit', 'danger'); } else { if (m < 9) this.damage(0.02, 'gun'); this.emit('splash', { x: p.x, z: p.z, d: hyp(p.x - o.x, p.z - o.z) }); } } else this.emit('splash', { x: p.x, z: p.z, d: hyp(p.x - o.x, p.z - o.z) }); }
      if (end) { this.emit('shellEnd', { id: p.id }); this.shells.splice(i, 1); } }
  }
  segBox(s, ax, ay, az, bx, by, bz) { // slab test in ship space, returns 0..1 or null
    const sn = Math.sin(s.heading), cs = Math.cos(s.heading), L = (x, y, z) => { const dx = x - s.x, dz = z - s.z; return [dx * cs + dz * sn, y + s.sink, dx * sn - dz * cs]; };
    const a = L(ax, ay, az), b = L(bx, by, bz), h = [s.st.beam / 2, s.st.h * 0.62, s.st.len / 2], lo = [-h[0], -3, -h[2]]; let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) { const d = b[i] - a[i]; if (Math.abs(d) < 1e-9) { if (a[i] < lo[i] || a[i] > h[i]) return null; continue; } let u = (lo[i] - a[i]) / d, v = (h[i] - a[i]) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return null; } return t0;
  }
  hurt(s, a, how, at) {
    if (s.gone) return; s.hp -= a; const r = at ? (at.x - s.x) * Math.cos(s.heading) + (at.z - s.z) * Math.sin(s.heading) : 0, f = at ? ((at.x - s.x) * Math.sin(s.heading) - (at.z - s.z) * Math.cos(s.heading)) / s.st.len : 0;
    s.listDir = clamp((s.listDir || 0) + Math.sign(r) * (how === 'gun' ? 0.1 : 1), -1, 1); s.trimDir = (s.trimDir || 0) + f; s.fire = clamp(s.fire + (how === 'gun' ? 0.07 : s.kind === 'tanker' ? 0.8 : 0.35), 0, 1);
    if (how !== 'gun' && s.type === 'carrier_taiho' && s.hp <= 1.7 && !s.doom) { s.doom = 75; this.msg('vapour', 'good', { name: s.name }); }
    if (s.hp <= 0.001 && !s.sinking) this.sinkShip(s, how);
  }
  sinkShip(s, how) {
    s.sinking = true; s.hp = 0; s.sinkT = 0; s.sinkDur = (how === 'fire' ? 60 : 75) + s.st.len * 0.22 + this.rnd() * 25; s.listTo = (0.25 + this.rnd() * 0.7) * (s.listDir || (this.rnd() < 0.5 ? -1 : 1)); s.trimTo = (0.12 + this.rnd() * 0.35) * (Math.sign(s.trimDir || 0) || 1); s.fire = Math.max(s.fire, 0.4);
    if (s.neutral) { this.msg('neutral', 'danger', { name: s.name }); } else { this.stats.tonnage += s.st.tons; this.msg('sunk', 'good', { name: s.name, tons: s.st.tons }); }
    this.stats.sunk.push(s.name); this.emit('sinking', { ship: s });
  }
  stepTorps(dt) {
    const v = this.sc.torpedo.speed * KN;
    for (let i = this.torps.length; i--;) { const t = this.torps[i], ox = t.x, oz = t.z; let end = null; t.run += v * dt;
      if (t.run > 25) t.heading = norm(t.heading + clamp(wrap(t.gyro - t.heading), -12 * D2R * dt, 12 * D2R * dt));
      // while turning, keep converging on the line through the launch point
      if (t.run > 25 && !t.straight && Math.abs(wrap(t.gyro - t.heading)) < 0.01) { t.straight = true; }
      t.x += Math.sin(t.heading) * v * dt; t.z -= Math.cos(t.heading) * v * dt;
      for (const s of this.ships) { if (s.gone || s.sink > 6) continue; const h = this.segBox(s, ox, 0, oz, t.x, 0, t.z); if (h === null) continue; const x = ox + (t.x - ox) * h, z = oz + (t.z - oz) * h;
        if (t.run < 220) { end = 'dud'; this.msg('early', 'warn'); } else if (t.dud) { end = 'dud'; this.msg('dud', 'warn'); }
        else { end = 'hit'; this.stats.torpedoHits++; const mid = 1.15 - Math.abs((x - s.x) * Math.sin(s.heading) - (z - s.z) * Math.cos(s.heading)) / s.st.len * 0.6; this.emit('torpHit', { ship: s, x, z, d: hyp(x - this.sub.x, z - this.sub.z) }); this.msg('torpHit', 'good', { name: s.name }); this.hurt(s, mid * (0.92 + this.rnd() * 0.25), 'torpedo', { x, z }); this.afterHit(t, s); }
        if (end === 'dud') { this.emit('dud', { x, z }); if (s.kind === 'escort') this.suspect(s, 0.6); } break; }
      if (!end && this.sc.coast && this.heightAt(t.x, t.z) > -3) { end = 'land'; this.emit('torpLand', { x: t.x, z: t.z, d: hyp(t.x - this.sub.x, t.z - this.sub.z) }); }
      if (!end && t.run > this.sc.torpedo.range) end = 'spent';
      if (!end && this.sc.torpedo.steam && this.sc.vis > 1500) for (const s of this.ships) if (!s.sinking && !t['a' + s.id] && s.speed > 1 && hyp(s.x - t.x, s.z - t.z) < 420) { t['a' + s.id] = 1; if (this.rnd() < 0.35 * this.diff.detect) { s.zigT = 40; s.zig = wrap(t.heading - s.heading) > 0 ? 0.7 : -0.7; if (s.kind === 'escort') this.suspect(s, 0.4); } }
      if (end) { this.emit('torpEnd', { id: t.id, end }); this.torps.splice(i, 1); } }
  }
  afterHit(t, hitShip) { // escorts run back down the torpedo track
    const err = this.sc.torpedo.steam ? 260 : 520; this.alarm = true; this.emit('alarm');
    for (const s of this.ships) { if (s.sinking || s.neutral) continue; if (s.wakeT === null && s.wake) s.wakeT = s.wake * (0.7 + this.rnd() * 0.6);
      if (s.kind !== 'escort' || s.mode === 'hunt' || hyp(s.x - hitShip.x, s.z - hitShip.z) > 4500) continue; const a = this.rnd() * 6.283, e = err * (0.4 + this.rnd() * 0.6);
      s.datum = { x: t.x0 + Math.cos(a) * e, z: t.z0 + Math.sin(a) * e, t: this.time, heading: 0, speed: 0, depth: 45 }; if (s.mode === 'route' || s.mode === 'search') s.mode = 'investigate'; s.suspicion = Math.max(s.suspicion, 0.55); s.contactT = Math.min(s.contactT, 20); }
  }

  // ---- what the player knows ----
  stepTracks(dt) {
    const o = this.sub, up = this.surfaced || (this.atScope && o.scopeUp), R = this.surfaced ? 9000 : 7000, vis = Math.min(R, this.sc.vis * 4.2 + 2500), quiet = clamp(1.3 - Math.abs(o.speed) / KN / 9, 0.25, 1);
    this.losT = (this.losT || 0) - dt; const doLos = this.losT <= 0; if (doLos) this.losT = 0.5;
    for (const s of this.ships) { const t = s.track; if (s.gone) { t.q = 0; continue; } const d = hyp(s.x - o.x, s.z - o.z); if (doLos) t.clear = this.los(s);
      t.visible = up && d < vis && t.clear; let goal = this.diff.minQuality, rate = 0.03;
      if (t.visible) { goal = clamp(1.1 - d / vis * 0.45, 0.6, 1); rate = 0.3; t.seen = this.time; }
      else if (t.clear && o.depth > 3 && (s.speed > 0.5 || s.sinking)) { const h = clamp(1 - d / (6500 * quiet), 0, 1) * 0.75; if (h > goal) { goal = h; rate = 0.05; } }
      t.q = t.q < goal ? approach(t.q, goal, rate * dt) : approach(t.q, goal, 0.012 * dt);
      const e = (1 - t.q) * Math.min(900, d * 0.35), k = Math.min(1, dt * 0.8), w = 0.6 + 0.4 * Math.sin(this.time * 0.07 + s.phase); if (t.q > 0.97) { t.x = s.x; t.z = s.z; } else { const kk = t.init ? k : 1; t.init = true; t.x += (s.x + t.ex * 2 * e * w - t.x) * kk + Math.sin(s.heading) * s.speed * dt * (1 - kk); t.z += (s.z + t.ez * 2 * e * w - t.z) * kk - Math.cos(s.heading) * s.speed * dt * (1 - kk); }
      t.heading = norm(s.heading + (1 - t.q) * t.ex * 0.7 * (t.q > 0.9 ? 0 : 1)); t.speed = s.speed * (1 + (t.q > 0.9 ? 0 : (1 - t.q) * t.ez * 0.5)); }
    if (this.target && this.byId[this.target].gone) this.target = null;
  }
  get alertLevel() { let a = this.alarm && this.time - (this.lastHot || -1e9) < 90 ? 1 : 0; for (const s of this.ships) if (s.kind === 'escort' && !s.sinking) { if (s.mode === 'hunt' && s.contactT < 14) a = 3; else if (s.mode === 'hunt' || s.mode === 'search') a = Math.max(a, 2); else if (s.mode === 'investigate') a = Math.max(a, 1); } return a; }
  get detection() { let m = 0; for (const s of this.ships) if (!s.sinking && !s.neutral) m = Math.max(m, s.kind === 'escort' ? s.suspicion : Math.min(1, s.spot || 0)); return clamp(m, 0, 1); }
  // A target is lost beyond 11 km, or after a minute beyond 6 km drawing away at a speed the boat cannot make up
  inReach(s, dt) {
    const dx = s.x - this.sub.x, dz = s.z - this.sub.z, d = hyp(dx, dz), opening = Math.sin(s.heading) * dx - Math.cos(s.heading) * dz > 0;
    s.lostT = d > 6000 && opening && s.speed / KN > this.boat.surf * 0.75 ? (s.lostT || 0) + dt : 0; return d < 11000 && s.lostT < 60;
  }
  stepObjectives(dt) {
    const esc = this.ships.filter(s => s.kind === 'escort' && !s.sinking && !s.gone), hot = esc.some(s => s.mode !== 'route'); if (hot) { this.calm = 0; this.lastHot = this.time; } else this.calm += dt;
    let prior = true;
    for (const o of this.objectives) { if (o.done) continue; let ok = false;
      if (o.kind === 'sink') { const n = o.ids.filter(i => this.byId[i].sinking || this.byId[i].gone).length; ok = n >= o.count;
        const left = o.ids.filter(i => { const s = this.byId[i]; return !s.sinking && !s.gone && this.inReach(s, dt); }).length; if (!ok && n + left < o.count) { o.failed = true; this.finish(false, 'escaped'); } }
      else if (o.kind === 'tonnage') { ok = this.stats.tonnage >= o.tons; if (!ok && !this.ships.some(s => s.objective && !s.sinking && this.inReach(s, dt))) { o.failed = true; this.finish(false, 'escaped'); } }
      else if (prior && o.kind === 'exit') ok = hyp(this.sub.x - o.x, this.sub.z - o.z) < o.r;
      else if (prior && o.kind === 'evade') { const near = esc.reduce((m, s) => Math.min(m, hyp(s.x - this.sub.x, s.z - this.sub.z)), 1e9); ok = !esc.length || this.calm > 45 || near > 4200; }
      if (ok) { o.done = true; this.msg('objective', 'good', { text: o.text }); if (this.objectives.find(p => !p.done)) this.msg('next', 'info', { text: this.objectives.find(p => !p.done).text }); } else prior = false; }
    if (this.objectives.every(o => o.done)) this.finish(true, 'done');
    if (!this.tubes.some(t => t.state !== 'empty') && !this.torps.length && this.sub.gunAmmo <= 0 && this.objectives.some(o => !o.done && (o.kind === 'sink' || o.kind === 'tonnage')) && !this.ships.some(s => s.doom)) this.finish(false, 'ammo');
  }
}
