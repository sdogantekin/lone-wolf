// Plays the training patrol with the keys it teaches: quick, slow, clumsy (misses first) and far too eager players.
import { Sim, bearingTo, norm } from '../src/game/sim.js'; import { Training, TRAINING } from '../src/game/training.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296));
function run(name, delay, { miss = 0, seed = 1, eager = false } = {}) {
  const g = new Sim(TRAINING, 'easy', { random: rng(seed) }), s = g.sub, T = new Training(g), look = { bearing: 0, follow: false }; s.scopeDepth = 9; g.setTelegraph(1);
  let t = 0, wait = 0, at = -1, shots = 0, seen = [], alert = 0, hull = 1; const dt = 1 / 30;
  for (; t < 1800 && !g.over; t += dt) {
    const st = T.step.id, k = g.byId.hulk; if (T.i !== at || (st === 'fire' && T.t < dt * 2)) { at = T.i; wait = delay; seen.push(st); } if (look.follow && !k.gone) look.bearing = bearingTo(s.x, s.z, k.x, k.z);
    if (!T.hold && (wait -= dt) <= 0) { wait = delay; const fire = () => { if (shots++ < miss) { look.follow = false; look.bearing = norm(bearingTo(s.x, s.z, k.x, k.z) + 0.9); } else look.bearing = bearingTo(s.x, s.z, k.track.x, k.track.z); g.fireTorpedo(look.bearing); };
      if (eager && !shots) { g.cycleTarget(0); look.follow = true; }
      ({ look: () => { look.bearing = norm(look.bearing + 0.7); }, target: () => { g.cycleTarget(look.bearing); look.follow = !!g.target; }, steer: () => g.setHeading(look.bearing), turn: () => { look.follow = true; g.setHeading(bearingTo(s.x, s.z, k.x, k.z)); if (s.telegraph < 2) g.setTelegraph(2); }, speed: () => g.setTelegraph(s.telegraph + 1), dive: () => g.setDepth(s.scopeDepth), fire, hit() {}, deep: () => g.crashDive(), silent: () => g.toggleSilent(), evade: () => { s.rudderIn = 1; } })[st === 'fire' && T.state.keys[0] === 'F' && !eager ? 'turn' : st](); }
    s.scopeUp = s.depth > 3 && s.depth < 11; T.update(dt, look); g.update(dt); g.drain(); alert = Math.max(alert, g.alertLevel); hull = Math.min(hull, s.hull); if (T.i < 6) ok(g.alertLevel === 0, name + ': hunted too early at ' + st);
  }
  ok(g.over?.won, `${name}: not finished, stuck at ${T.step.id} after ${seen.length} tries, ${(t / 60).toFixed(0)} min, ${JSON.stringify(g.over)}, depth ${s.depth.toFixed(0)}, distance ${Math.hypot(T.prey.x - s.x, T.prey.z - s.z) | 0}`); ok(hull === 1, `${name}: hull ${hull}`); ok(alert > 0, name + ': the hunter never came'); ok(g.byId.hulk.sinking || g.byId.hulk.gone, name + ': target afloat'); ok(g.objectives.every(o => o.done), name + ': orders left');
  return t / 60;
}
const quick = [1, 2, 3, 4, 5, 6].map(seed => run('quick ' + seed, 2, { seed })), slow = [1, 2, 3].map(seed => run('slow ' + seed, 15, { seed })); run('clumsy', 4, { miss: 2 }); run('eager', 1, { eager: true }); run('very slow', 70);
console.log(`training: quick ${quick[0].toFixed(1)} min, slow ${slow[0].toFixed(1)} min`); console.log(bad ? `${bad} FAILED` : 'training: ALL PASSED'); process.exit(bad ? 1 : 0);
