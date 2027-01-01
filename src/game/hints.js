// Which keys matter right now. Pure function of the simulation, no DOM: returns up to four [keys, i18n key, urgent?] rows, most useful first.
import { wrap, bearingTo, D2R } from './sim.js';

export function hints(sim, { view, bearing, follow }) {
  const s = sim.sub, out = [], add = (keys, text, urgent = false) => { if (out.length < 4 && !out.some(h => h[1] === text)) out.push([keys, text, urgent]); };
  if (sim.over) return out;
  const surfaced = s.depth < 3, diving = s.orderedDepth > s.depth + 2, deep = s.depth > s.scopeDepth + 2, hunted = sim.alertLevel >= 2;
  const seen = sim.ships.filter(k => !k.gone && !k.sinking && k.track.q > 0.15), q = sim.solution(), live = q && !q.ship.sinking && q.ship.track.q > 0.08;
  const near = seen.some(k => k.kind === 'escort' && Math.hypot(k.track.x - s.x, k.track.z - s.z) < 2500);

  // staying alive comes first
  if (hunted && surfaced && !diving) add(['C'], 'hCrash', true);
  if (hunted && !surfaced) {
    if (!deep && !diving) add(['C'], 'hDeeper', true);
    if (!s.silent) add(['T'], 'hSilent', true);
    add(['A', 'D'], 'hEvade');
  }
  if (!surfaced && !hunted && s.orderedDepth > 1 && (s.battery < 0.2 || s.oxygen < 0.25)) add(['Q'], 'hAir', true);
  if (sim.torps.length && !hunted) add(['K'], 'hWatch');
  if (view === 'gun' && surfaced) {
    if (live && !follow) add(['Tab'], 'hFollow'); else if (!live && seen.length) add(['Tab'], 'hTarget');
    add(['mouse'], 'hElev'); if (s.gunReload <= 0 && s.gunAmmo > 0) add(['space'], 'hFire'); add(['V'], 'hView'); return out;
  }
  if (deep) { if (!hunted && s.orderedDepth > s.scopeDepth + 1) add(['Q'], 'hRise'); if (!live && seen.length) add(['Tab'], 'hTarget'); return out; }

  // the attack
  if (!live) { if (seen.length) add(['Tab'], 'hTarget'); else if (!hunted) add(['+'], 'hTime'); }
  else {
    const aim = sim.diff.aim * D2R, onShip = Math.abs(wrap(q.bearing - bearing)), onLead = Math.abs(wrap(q.lead - bearing)), auto = sim.diff.autoLead;
    const aimed = auto ? Math.min(onShip, onLead) < aim : onLead < 1.2 * D2R, err = sim.canFire(auto || aimed ? q.lead : bearing).err;
    if (!follow && onShip > (auto ? aim : 25 * D2R)) add(['Tab'], 'hFollow');
    if (q.quality >= 0.75) {
      if (err === 'badAngle') add(['F'], 'hTurn'); else if (!err) add(aimed ? ['space'] : ['mouse'], aimed ? 'hFire' : 'hLead');
    } else if (hunted) { /* not the time to close in */ } else if (Math.abs(wrap(bearingTo(s.x, s.z, q.ship.track.x, q.ship.track.z) - (s.ordered ?? s.heading))) > 0.35) add(['F'], 'hTurn'); else if (s.telegraph < 3) add(['W'], 'hFaster'); else add(['+'], 'hTime');
  }
  if (surfaced && !diving && !hunted && (near || (live && q.range < 3500))) add(['E'], 'hDive');
  if (surfaced && !diving) add(['V'], 'hView');
  if (!surfaced && !hunted && s.telegraph > 2 && near) add(['S'], 'hQuiet');
  return out;
}
