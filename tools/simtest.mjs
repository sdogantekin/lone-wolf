// Headless checks: node tools/simtest.mjs
import { Sim, leadSolution, bearingTo, wrap, KN } from '../src/game/sim.js'; import { SCENARIOS } from '../src/game/scenarios.js';
import { spawn } from 'node:child_process';
const only = process.argv[2], T0 = performance.now();
if (!only) { // each scenario is independent: one process each, at most 3 at a time
  const q = SCENARIOS.map(s => s.id); let bad = 0;
  await Promise.all([0, 1, 2].map(async () => { let id; while ((id = q.shift())) { const out = await new Promise(r => { let o = ''; const c = spawn(process.execPath, [new URL(import.meta.url).pathname, id]); c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('close', code => { if (code) bad++; r(o); }); }); process.stdout.write(out); } }));
  console.log(bad ? bad + ' scenario(s) FAILED' : 'ALL PASSED', ((performance.now() - T0) / 1000).toFixed(0) + ' s'); process.exit(bad ? 1 : 0);
}
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296));
let heights = {}; try { heights = await import('../src/models/coastHeights.js'); } catch { }
const hf = id => id && (heights.COASTS?.[id]?.heightAt || null);
const L = leadSolution(1000, 0, 0, 5, 15); ok(Math.abs(Math.hypot(1000, 5 * L.t) - 15 * L.t) < 1, 'lead solution meets the target'); ok(Math.abs(bearingTo(0, 0, 100, 0) - Math.PI / 2) < 1e-9, 'east is 90');
const land = {};
for (const sc of SCENARIOS.filter(s => s.id === only)) { const h = hf(sc.coast); land[sc.id] = !!h; if (h) for (const s of [sc.player, ...sc.ships, ...sc.ships.flatMap(k => (k.move.patrol || []).map(([x, z]) => ({ id: k.id + ' wp', x, z })))]) { const d = h(s.x, s.z); if (d > -12) ok(false, `${sc.id} ${s.id || 'player'} depth ${d.toFixed(1)}`); }
  // 1. idle 10 min: nothing breaks, no NaN, nobody aground
  const a = new Sim(sc, 'normal', { heightAt: h, random: rng(7) }); a.setDepth(0); let aground = new Set(); for (let i = 0; i < 6000; i++) { a.update(0.1); a.drain(); if (h) for (const s of a.ships) if (!s.gone && h(s.x, s.z) > -4) aground.add(s.id); }
  ok([a.sub.x, a.sub.depth, ...a.ships.flatMap(s => [s.x, s.z, s.heading, s.track.x])].every(Number.isFinite), `${sc.id}: finite after 10 min (coast ${!!h}, detected ${a.everDetected}, hull ${a.sub.hull.toFixed(2)}, over ${a.over?.reason})`); ok(!aground.size, `${sc.id}: no ship aground ${[...aground]}`);
  // 2. bot: close on an objective at periscope depth, fire at 1100 m, then evade
  for (const diff of ['easy', 'normal', 'hard']) { let won = 0, det = 0, hit = 0, fired = 0, hull = 0, T = 0; const N = +process.env.N || 6, why = {};
    for (let k = 0; k < N; k++) { const g = new Sim(sc, diff, { heightAt: h, random: rng(100 + k) }), o = g.sub; let salvo = 0; g.h = 0.1; // bots use a coarse step, the 10 min check above the real one
     
      for (let i = 0; i < (sc.id === 'scapa' ? 36000 : 27000) && !g.over; i++) { g.update(0.1); const ev = g.drain(); if (process.env.TRACE && diff === process.env.TRACE && !k) { const m = ev.filter(e => e.type === 'msg').map(e => e.key).join(); if (m || i % 1200 === 0) console.log(`t${g.time | 0} x${o.x | 0} z${o.z | 0} d${o.depth | 0}/${g.maxDepth | 0} v${(o.speed / KN).toFixed(1)} bat${o.battery.toFixed(2)} hull${o.hull.toFixed(2)} alert${g.alertLevel} ${g.ships.filter(s => s.kind === 'escort' && !s.gone).map(s => s.id + s.mode[0] + (Math.hypot(s.x - o.x, s.z - o.z) | 0)).join(' ')} ${m}`); } if (i % 10) continue;
        const obj = g.objectives.find(x => !x.done), hot = g.alertLevel >= 2; if (!obj) continue;
        let goal = null, tg = null;
        if (obj.kind === 'exit') goal = obj.via && o.x < obj.via[0] - 60 ? { x: obj.via[0], z: obj.via[1] } : obj; else if (obj.kind !== 'evade') { tg = g.ships.filter(s => !s.sinking && !s.gone && (obj.ids ? obj.ids.includes(s.id) : s.objective)).sort((p, q) => Math.hypot(p.x - o.x, p.z - o.z) - Math.hypot(q.x - o.x, q.z - o.z))[0]; if (tg) { g.selectTarget(tg.id); goal = tg; } }
        const near = Math.min(...g.ships.filter(s => s.kind === 'escort' && !s.gone).map(s => Math.hypot(s.x - o.x, s.z - o.z)), 1e9);
        if (obj.kind === 'evade') { g.setDepth(g.evadeDepth); if (!o.silent) g.toggleSilent(); g.setTelegraph(2); o.scopeUp = false; const c = g.ships.filter(s => s.kind === 'escort' && !s.gone).sort((p, q) => Math.hypot(p.x - o.x, p.z - o.z) - Math.hypot(q.x - o.x, q.z - o.z))[0]; if (c && !(i % 300)) g.setHeading(bearingTo(c.x, c.z, o.x, o.z)); continue; }
        if (hot && g.sub.battery > 0.1 && !(tg && tg.kind === 'escort')) { g.setDepth(g.evadeDepth); if (!o.silent) g.toggleSilent(); g.setTelegraph(near < 500 ? 3 : 2); if (goal) g.setHeading(bearingTo(o.x, o.z, goal.x, goal.z)); else if (i % 600 === 0) g.setHeading(o.heading + 1); if (!(tg && near > 1000)) continue; }
        if (o.silent) g.toggleSilent(); const d = goal ? Math.hypot(goal.x - o.x, goal.z - o.z) : 0; g.setDepth(near > sc.vis * 1.6 && d > 1800 ? 0 : o.scopeDepth); o.scopeUp = i % 200 < 60; if (!goal) { g.setTelegraph(2); continue; }
        const s = tg && g.solution(); g.setHeading(s ? s.lead : bearingTo(o.x, o.z, goal.x, goal.z)); g.setTelegraph(tg && d < 900 ? 1 : near < 1500 && o.depth > 3 ? 2 : 3); if (tg && d < 1500 && s.quality > 0.6 && Math.abs(wrap(s.lead - o.heading)) < 0.6 && g.time > salvo) { if (g.fireTorpedo(s.lead)) salvo = g.time + (g.torps.length % 3 ? 6 : 70); } }
      won += !!g.over?.won; det += g.everDetected; hit += g.stats.torpedoHits; fired += g.stats.torpedoesFired; hull += o.hull; T += g.time; const w = g.over?.reason || 'timeout'; why[w] = (why[w] || 0) + 1; }
    console.log(`     ${sc.id} ${diff}: won ${won}/${N} detected ${det} hits ${hit}/${fired} hull ${(hull / N).toFixed(2)} avg ${(T / N / 60).toFixed(0)} min`, JSON.stringify(why)); if (diff === 'easy') ok(won > 0, `${sc.id}: winnable by the bot`); } }
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
