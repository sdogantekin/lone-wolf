// Torpedo camera without a browser: smooth ride, stops short of the ship, sees the hit, ends by itself.
import { Sim, bearingTo } from '../src/game/sim.js'; import { TorpCam } from '../src/game/torpcam.js'; import { SCENARIOS } from '../src/game/scenarios.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296));
function ride(name, { range = 900, scale = 1, aim = 0, turn = 0, id = 'convoy', type = 'merchant' }) {
  const g = new Sim(SCENARIOS.find(s => s.id === id), 'easy', { random: rng(3) }), s = g.sub, k = g.ships.find(x => x.kind === type); g.ships = [k]; // one ship, no escorts
  s.scopeDepth = s.depth = s.orderedDepth = 9; s.scopeUp = true; s.x = k.x + Math.cos(k.heading) * range; s.z = k.z + Math.sin(k.heading) * range; s.heading = bearingTo(s.x, s.z, k.x, k.z) + turn; k.track = { ...k.track, q: 1, x: k.x, z: k.z, speed: k.speed, heading: k.heading }; g.target = k.id;
  ok(g.fireTorpedo(bearingTo(s.x, s.z, k.x, k.z) + aim), name + ': no shot'); const c = new TorpCam(g); let end = null, t = 0, jump = 0, low = 9, close = 1e9, px = null, off = 0, seen = null; const dt = 1 / 60;
  for (; t < 600; t += dt) { g.update(dt * scale); for (const e of g.drain()) { if (e.type === 'torpHit') seen = { d: Math.hypot(c.x - e.x, c.z - e.z), a: Math.abs(Math.atan2(Math.sin(bearingTo(c.x, c.z, e.x, e.z) - c.bearing), Math.cos(bearingTo(c.x, c.z, e.x, e.z) - c.bearing))) }; if (e.type === 'torpEnd') { c.ended(e.id, e.end); end = e.end; } }
    if (!c.update(dt, () => 0)) break; ok([c.x, c.y, c.z, c.bearing, c.elevation].every(Number.isFinite), name + ': NaN'); if (px !== null) { jump = Math.max(jump, Math.hypot(c.x - px[0], c.z - px[1]) / scale); off = Math.max(off, Math.abs(Math.atan2(Math.sin(c.bearing - px[2]), Math.cos(c.bearing - px[2])))); } px = [c.x, c.z, c.bearing]; low = Math.min(low, c.y); close = Math.min(close, Math.hypot(c.x - k.x, c.z - k.z)); }
  console.log(`  ${name}: ${end}, ${t.toFixed(0)} s, step ${jump.toFixed(2)} m, turn ${(off * 57.3).toFixed(2)} deg/frame, closest ${close | 0} m`, seen ? `hit seen from ${seen.d | 0} m, ${(seen.a * 57.3).toFixed(0)} deg off centre` : '');
  ok(t < 599, name + ': never ends'); ok(jump < 0.9, name + ': jumps'); ok(off < 0.06 * scale, name + ': whips round'); ok(low >= 1.5, name + ': under water'); return { end: end || c.end, seen, close, t };
}
for (const [n, o] of [['plain', {}], ['tanker', { type: 'tanker' }], ['fast time', { scale: 8, range: 2000 }], ['far', { range: 2400 }], ['short', { range: 320 }], ['bow off 35', { turn: 0.6, range: 1300 }], ['carrier', { id: 'philippine', type: 'carrier', range: 1200 }]]) { const r = ride(n, o); ok(r.end === 'hit', n + ': no hit'); if (r.seen) { ok(r.seen.a < 0.38, n + ': hit out of the picture'); ok(r.seen.d > 60 && r.seen.d < 420, n + ': bad distance'); } }
{ const r = ride('miss', { aim: 0.7 }); ok(r.end === 'spent' && r.t < 30, 'miss: should give up soon'); }
console.log(bad ? `${bad} FAILED` : 'torpedo camera: ALL PASSED'); process.exit(bad ? 1 : 0);
