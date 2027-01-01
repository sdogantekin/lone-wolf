// Key hints and target cycling, without a browser.
import { Sim, wrap, bearingTo } from '../src/game/sim.js'; import { hints } from '../src/game/hints.js'; import { SCENARIOS } from '../src/game/scenarios.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const has = (l, k) => l.some(h => h[1] === k), sc = SCENARIOS.find(s => s.id === 'convoy');
const fresh = (d = 'normal') => { const s = new Sim(sc, d, { random: () => 0.5 }); s.sub.scopeDepth = 12; for (const k of s.ships) { k.track.q = 1; k.track.x = k.x; k.track.z = k.z; k.track.heading = k.heading; k.track.speed = k.speed; } return s; };
const brg = (s, k) => bearingTo(s.sub.x, s.sub.z, k.track.x, k.track.z), H = (s, o) => hints(s, { view: 'scope', bearing: 0, follow: false, ...o });
{ const s = fresh(); s.target = null; ok(has(H(s), 'hTarget'), 'no target: pick one');
  // Tab must reach every contact and come back to the first
  s.cycleTarget(0); const first = s.target, got = new Set([first]); for (let i = 1; i < s.ships.length; i++) { s.cycleTarget(brg(s, s.byId[s.target]), true); got.add(s.target); } ok(got.size === s.ships.length, `Tab reaches ${got.size} of ${s.ships.length}`);
  s.cycleTarget(0, true); ok(s.target === first, 'Tab wraps round'); const a = s.target; s.cycleTarget(0, true); s.cycleTarget(0, true, -1); ok(s.target === a, 'Shift+Tab goes back');
  s.cycleTarget(brg(s, s.byId[a])); ok(Math.abs(wrap(brg(s, s.byId[s.target]) - brg(s, s.byId[a]))) < 1e-6, 'after letting go, Tab takes the ship in view'); }
for (const d of ['normal', 'hard']) { // a target 900 m ahead
  const s = fresh(d), k = s.ships.find(x => x.kind !== 'escort'); s.target = k.id; const h = s.sub.heading; k.track.x = s.sub.x + Math.sin(h) * 900; k.track.z = s.sub.z - Math.cos(h) * 900; s.sub.depth = s.sub.orderedDepth = 12; k.track.heading = h + Math.PI / 2; k.track.speed = 4;
  const q = s.solution(), on = H(s, { bearing: q.bearing, follow: true }); ok(d === 'normal' ? has(on, 'hFire') : has(on, 'hLead') && !has(on, 'hFire'), d + ': on the ship'); ok(has(H(s, { bearing: q.lead }), 'hFire'), d + ': on the aim mark');
  if (d === 'normal') { s.fireTorpedo(q.bearing); ok(s.torps.length === 1, 'fire hint is true: a torpedo leaves'); s.sub.heading = h + Math.PI / 2; for (const t of s.tubes) if (t.end === 'stern') t.state = 'empty'; } }
{ const s = fresh(); Object.defineProperty(s, 'alertLevel', { value: 2 }); ok(H(s, { view: 'bridge' })[0]?.[1] === 'hCrash', 'hunted on the surface: crash dive first'); s.sub.depth = s.sub.orderedDepth = 60; ok(H(s)[0]?.[1] === 'hSilent', 'hunted deep: silent first'); s.sub.silent = true; ok(!has(H(s), 'hSilent') && has(H(s), 'hEvade'), 'already silent'); }
for (const c of SCENARIOS) { const s = new Sim(c, 'normal', { random: () => 0.5 }); for (let i = 0; i < 600; i++) { s.update(0.5); s.drain(); const l = H(s, { view: i % 2 ? 'gun' : 'bridge', bearing: i / 10 }); ok(l.length <= 4, c.id + ': more than four hints'); } }
console.log(bad ? `${bad} FAILED` : 'controls: ALL PASSED'); process.exit(bad ? 1 : 0);
