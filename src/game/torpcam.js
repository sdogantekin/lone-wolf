// Camera that rides behind a running torpedo, stops short of the ship and watches the hit. Plain numbers, no DOM and no three: runs under node.
import { KN } from './sim.js';

const GAP = 34, SIDE = 13, LOW = 6;
const near = (v, t, k, dt) => v + (t - v) * (1 - Math.exp(-k * dt));

export class TorpCam {
  constructor(sim) {
    this.sim = sim; const t = this.torp = sim.torps[0]; this.id = t.id; // the oldest one arrives first
    this.h = t.heading; this.gap = GAP; this.w = 0; this.left = null; this.end = null; this.ship = null; this.x = t.x; this.z = t.z; this.y = null; this.yaw = this.pitch = 0; this.to = null; this.lost = 0; this.met = false; this.tx = t.x; this.tz = t.z;
  }
  // the first ship this torpedo will meet if nobody turns
  ahead() {
    const t = this.torp, v = this.sim.sc.torpedo.speed * KN, sn = Math.sin(t.heading), cs = -Math.cos(t.heading); let best = null, bd = 4500;
    for (const s of this.sim.ships) { if (s.gone || s.sink > 6) continue; const dx = s.x - t.x, dz = s.z - t.z, T = Math.max(0, dx * sn + dz * cs) / v, px = dx + Math.sin(s.heading) * s.speed * T, pz = dz - Math.cos(s.heading) * s.speed * T, along = px * sn + pz * cs, off = Math.abs(px * cs - pz * sn);
      if (along > -s.st.beam && along < bd && off < s.st.len / 2 + 60) { bd = along; best = s; } }
    return best && { ship: best, along: bd };
  }
  // the simulation reports how it ended: hit, dud, land or spent
  ended(id, end) { if (id === this.id && !this.end) { this.end = end; this.left = end === 'hit' ? 7 : end === 'spent' ? 2 : 3.5; } }
  // dt: real seconds. ground(x, z): what the camera must stay above. False when it is over.
  update(dt, ground) {
    const t = this.torp;
    if (!this.end) {
      // the simulation runs at 30 steps a second: fill in the frames between, or the ride stutters
      const lead = this.sim.sc.torpedo.speed * KN * this.sim.acc, tx = this.tx = t.x + Math.sin(t.heading) * lead, tz = this.tz = t.z - Math.cos(t.heading) * lead;
      const q = this.ahead(); if (q) { q.along -= lead; this.met = true; this.lost = 0; } else if ((this.lost += dt) > (this.met ? 4 : 10)) this.ended(this.id, 'spent'); // nobody ahead any more: a miss, do not ride on for minutes
      const hold = q ? 120 + q.ship.st.len * 0.55 : 0, want = q ? Math.max(GAP, hold - q.along) : GAP; this.ship = q?.ship || null; this.along = q ? q.along : null;
      this.gap = want > GAP && want > this.gap - 60 ? Math.max(want, near(this.gap, want, 2, dt)) : near(this.gap, want, 2, dt);
      let d = (t.heading - this.h) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.h += d * (1 - Math.exp(-2.5 * dt));
      const sn = Math.sin(this.h), cs = -Math.cos(this.h); this.x = tx - sn * this.gap - cs * SIDE; this.z = tz - cs * this.gap + sn * SIDE;
      this.w = near(this.w, q && q.along < hold + 200 ? 1 : 0, 1.5, dt); const f = q ? Math.max(60, Math.min(q.along, 300)) : 200;
      const ax = tx + sn * f, az = tz + cs * f, s = q?.ship; this.to = { x: ax + (s ? (s.x - ax) * this.w * 0.7 : 0), y: 3 + (s ? s.st.h * 0.25 * this.w : 0), z: az + (s ? (s.z - az) * this.w * 0.7 : 0) };
    } else { // stay and watch, backing away a little
      if ((this.left -= dt) <= 0) return false; const dx = this.x - this.to.x, dz = this.z - this.to.z, r = Math.hypot(dx, dz) || 1; this.x += dx / r * 2.5 * dt; this.z += dz / r * 2.5 * dt; if (this.end === 'hit') this.to.y = near(this.to.y, 16, 0.8, dt);
    }
    const floor = ground(this.x, this.z), y = Math.max(floor + 3, LOW + this.w * 4); this.y = this.y === null ? y : Math.max(floor + 1.5, near(this.y, y, 2.5, dt)); return true;
  }
  get bearing() { return Math.atan2(this.to.x - this.x, -(this.to.z - this.z)); }
  get elevation() { return Math.atan2(this.to.y - this.y, Math.hypot(this.to.x - this.x, this.to.z - this.z)); }
}
