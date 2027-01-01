import * as THREE from 'three';
import * as ENV from './gfx/env.js';
import { hints } from './game/hints.js';
import { createOcean } from './gfx/ocean.js';
import { createPost } from './gfx/post.js';
import { createEffects } from './gfx/effects.js';
import { buildCoast } from './models/coasts.js';
import { COASTS } from './models/coastHeights.js';
import { createAudio } from './audio/audio.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';
import { getLang, tx } from './ui/i18n.js';
import { SCENARIOS } from './game/scenarios.js';
import { Sim, KN, D2R, wrap, norm, bearingTo } from './game/sim.js';
import { TorpCam } from './game/torpcam.js';
import { Training, TRAINING } from './game/training.js';
import { createWorld } from './game/world.js';
import { MSG, REASON } from './game/messages.js';
import { CREDITS } from './game/credits.js';

const canvas = document.getElementById('gl'), ui = document.getElementById('ui'), load = document.getElementById('load'), Q = new URLSearchParams(location.search);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch { load.textContent = getLang() === 'tr' ? 'Bu oyun WebGL2 destekleyen bir tarayıcı gerektirir.' : 'This game needs a browser with WebGL2.'; throw new Error('WebGL2 unavailable'); }
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 20000); camera.rotation.order = 'YXZ';
const env = ENV.createEnv({ scene, renderer }), ocean = createOcean({ scene, env, renderer }), fx = createEffects({ scene, env, ocean }), post = createPost({ renderer, scene, camera, env });
const audio = createAudio(), world = createWorld({ scene, env, ocean, fx }), hud = createHud(ui), menu = createMenu(ui, { scenarios: SCENARIOS, training: TRAINING, credits: CREDITS });

let cam = null, lesson = null, sim = null, coast = null, mode = 'title', view = 'bridge', timeScale = 1, building = false, started = null, follow = false, level = false; // follow: the view stays on the target; level: still easing the look back to the horizon
const look = { bearing: 0, elev: 0, fov: { bridge: 60, binoculars: 9, scope: 36, deep: 36, gun: 34 } }, LIM = { bridge: [40, 70], binoculars: [6, 14], scope: [6, 40], deep: [6, 40], gun: [12, 45] };
const keys = new Set(), later = [], t1 = V(), t2 = V(), t3 = V(), camPos = V();
let wet = 0, starT = 0, sinceFire = 9, realT = 0, sweep = 0;
const L = o => o[getLang()] ?? o.en, fmt = (o, v) => L(o).replace(/\{(\w+)\}/g, (_, k) => tx(v[k]) ?? '');
const say = (key, level = 'info', v = {}) => hud.message(fmt(MSG[key], v), level);
const after = (s, f) => later.push({ t: s, f });
const ear = () => cam || sim.sub; // we listen from where we look
const pan = (x, z) => Math.sin(bearingTo(ear().x, ear().z, x, z) - (cam ? cam.bearing + cam.yaw : look.bearing)), dist = (x, z) => Math.hypot(x - sim.sub.x, z - sim.sub.z), heard = (x, z) => Math.hypot(x - ear().x, z - ear().z);
const play = (n, x, z, gain = 1, delay = true) => { const d = heard(x, z), p = pan(x, z), under = !cam && sim.sub.depth > 5; const f = () => audio.play(n, { dist: d, pan: p, gain }); delay && d > 200 ? after(Math.min(d / (under ? 1500 : 340), 5), f) : f(); };

// ---------- setup ----------
const conditions = id => ({ ...ENV.DEFAULT_CONDITIONS, ...(ENV.CONDITIONS?.[id] || {}) });
function setConditions(c) { env.setConditions(c); ocean.setConditions(env.conditions); fx.rain(env.conditions.rain || 0); }
const showLoad = s => { load.textContent = s; load.classList.remove('off'); };
async function start(id, difficulty) {
  if (building) return; building = true; started = { id, difficulty }; const sc = id === TRAINING.id ? TRAINING : SCENARIOS.find(s => s.id === id);
  menu.hide(); hud.show(false); showLoad(`${tx(sc.place)} · ${tx(sc.date)}`); audio.stopMusic(); await new Promise(r => setTimeout(r, 60));
  try {
    fx.clear(); later.length = 0; world.clear(); if (coast) { coast.dispose(); coast = null; }
    setConditions(conditions(id));
    cam = lesson = null; sim = new Sim(sc, sc.training ? 'easy' : difficulty, { heightAt: sc.coast ? COASTS[sc.coast].heightAt : null });
    if (sc.coast) { coast = buildCoast(sc.coast, { env, scene, renderer }); if (!coast.group.parent) scene.add(coast.group); }
    await world.build(sim); sim.sub.scopeDepth = Math.max(6.2, world.sub.scopeBase.y - 1.7 - Math.max(0, env.conditions.seaState - 0.3) * 3.5); // show more mast in a rough sea
    look.bearing = sim.sub.heading; look.elev = 0; look.fov.scope = 36; setView('bridge'); follow = false; timeScale = 1; wet = 0; starT = 0; hud.clear?.();
    sim.setTelegraph(sc.training ? 1 : 2); sim.drain(); if (sc.training) lesson = new Training(sim); placeCamera(0); try { await renderer.compileAsync(scene, camera); } catch { }
    mode = 'play'; hud.show(true); load.classList.add('off'); if (lesson) say('trainWelcome'); else { say('welcome'); hud.message(tx(sim.objectives[0].text), 'info'); }
  } catch (e) { console.error(e); showLoad(getLang() === 'tr' ? 'Görev yüklenemedi. Sayfayı yenileyip tekrar dene.' : 'The mission failed to load. Reload the page and try again.'); }
  building = false;
}
async function title() {
  mode = 'title'; cam = lesson = null; hud.show(false); fx.clear(); later.length = 0; if (coast) { coast.dispose(); coast = null; }
  setConditions({ ...conditions('wewak'), seaState: 0.4 });
  sim = new Sim({ ...SCENARIOS[1], id: 'title', layer: 999, player: { x: 0, z: 0, course: 285 }, ships: [{ id: 'a', type: 'freighter_tramp', name: '', x: -900, z: -900, course: 300, move: { course: 300, speed: 7 }, neutral: true, variant: 2 }], objectives: [{ kind: 'none', text: { tr: '', en: '' } }] }, 'easy');
  await world.build(sim); sim.setTelegraph(2); sim.sub.speed = 4; setView('bridge'); load.classList.add('off'); menu.showMain(); audio.startMenuMusic();
}
function setView(v) {
  if (sim && v !== 'scope' && sim.sub.depth > 3) { say('needSurface', 'warn'); v = 'scope'; }
  if (v === 'gun' && sim) { const rel = wrap(look.bearing - sim.sub.heading); if (Math.abs(rel) > 2.4) look.bearing = sim.sub.heading; look.elev = clamp(look.elev, -0.02, 0.4); }
  if (v !== view && v === 'scope') audio.play('periscope_motor'); view = v; if (sim) sim.sub.scopeUp = v === 'scope' && sim.atScope; post.setView(cam ? 'bridge' : v);
}
function pause() { if (mode !== 'play') return; mode = 'pause'; audio.suspend(); menu.showPause(); }
function resume() { if (mode !== 'pause') return; mode = 'play'; menu.hide(); audio.resume(); }

// ---------- torpedo camera: only the picture moves, the boat and its orders stay as they are ----------
function leaveCam() { if (!cam) return; cam = null; post.setView(view); }
function watchTorpedo() { if (cam) return leaveCam(); if (!sim.torps.length) return say('noTorpedo'); cam = new TorpCam(sim); drag = null; post.setView('bridge'); audio.play('click'); }
const ground = (x, z) => Math.max(ocean.getHeight(x, z), sim.sc.coast ? COASTS[sim.sc.coast].heightAt(x, z) : -99);

// ---------- orders ----------
function fire() {
  if (mode !== 'play' || sim.over || sinceFire < 0.25) return; sinceFire = 0;
  if (view === 'gun') { const g = world.sub.gun, p = g.muzzle.getWorldPosition(t1), b = gunBearing(); if (sim.fireGun(b, look.elev, { x: p.x, y: p.y, z: p.z })) { timeScale = 1; } return; }
  if (sim.fireTorpedo(look.bearing)) audio.play('torpedo_launch');
}
const gunBearing = () => sim.sub.heading + clamp(wrap(look.bearing - sim.sub.heading), -2.5, 2.5);
const scales = [1, 2, 4, 8], bumpScale = d => { timeScale = scales[clamp(scales.indexOf(timeScale) + d, 0, 3)]; };
function act(a) {
  if (a.type === 'pause') return pause(); if (a.type === 'help') { if (mode === 'play') { mode = 'pause'; audio.suspend(); } return menu.showHelp(); }
  if (a.type === 'watch' && mode === 'play') return watchTorpedo();
  if (mode !== 'play' || sim.over) return;
  if (a.type === 'setHeading') { sim.setHeading(a.heading); say('steer', 'info', { n: String(Math.round(norm(a.heading) / D2R) % 360).padStart(3, '0') }); }
  else if (a.type === 'setDepth') sim.setDepth(a.depth); else if (a.type === 'telegraph') sim.setTelegraph(a.value); else if (a.type === 'fire') fire(); else if (a.type === 'selectTube') { sim.selectTube(a.i); audio.play('click'); }
  else if (a.type === 'selectTarget') { sim.selectTarget(a.id); startFollow(); audio.play('click'); } else if (a.type === 'view') setView(a.view === 'deep' ? 'scope' : a.view); else if (a.type === 'ping') sim.ping(); else if (a.type === 'silent') sim.toggleSilent(); else if (a.type === 'timeScale') timeScale = clamp(a.value, 1, 8);
}
hud.on(act);
let vol = 0.8, muted = false; const st = menu.settings || {};
const applyQuality = q => { post.setQuality(q); ocean.setQuality?.(q); resize(); };
menu.on(a => { audio.unlock();
  if (a.type === 'start') start(a.id, a.difficulty); else if (a.type === 'resume') { if (mode === 'title') menu.showMain(); else resume(); } else if (a.type === 'restart') { audio.resume(); start(started.id, started.difficulty); } else if (a.type === 'quit') { audio.resume(); audio.stopMusic(); title(); }
  else if (a.type === 'language') { hud.setLanguage(a.lang); document.documentElement.lang = a.lang; } else if (a.type === 'volume') audio.setVolume(vol = a.v ?? a.value); else if (a.type === 'quality') applyQuality(a.q ?? a.value); else if (a.type === 'mute') { muted = menu.settings ? menu.settings.muted : !muted; audio.setMuted(muted); } });

// ---------- input ----------
// One mouse mode: drag to look, the cursor always stays free for the dials. Only Space and the button fire.
let drag = null;
const startFollow = () => { follow = !!sim.target; level = view !== 'gun'; };
const turnLook = (dx, dy) => { const k = camera.fov * D2R / innerHeight * 0.9; if (view === 'gun') look.bearing = gunBearing(); look.bearing = norm(look.bearing + dx * k); look.elev = clamp(look.elev - dy * k, view === 'gun' ? -0.12 : view === 'scope' ? -0.35 : -1.1, view === 'gun' ? 0.45 : 0.9); };
// Keep the target in the middle. Uses the plotted track, so it never shows more than the crew knows.
function followTarget(dt) {
  const k = follow && sim.byId[sim.target]; if (!k || k.gone || k.track.q < 0.08) { follow = false; return; }
  const a = 1 - Math.exp(-7 * dt); look.bearing = norm(look.bearing + wrap(bearingTo(sim.sub.x, sim.sub.z, k.track.x, k.track.z) - look.bearing) * a);
  if (level) { look.elev *= 1 - a; if (Math.abs(look.elev) < 0.002) { look.elev = 0; level = false; } }
}
canvas.addEventListener('pointerdown', e => { audio.unlock(); if (mode !== 'play') return; canvas.focus(); drag = { x: e.clientX, y: e.clientY, side: 0 }; canvas.classList.add('drag'); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (mode !== 'play' || !drag) return; const q = st.sensitivity || 1, dx = drag.x - e.clientX, dy = drag.y - e.clientY; drag.x = e.clientX; drag.y = e.clientY; drag.side += dx;
  if (cam) { const k = camera.fov * D2R / innerHeight * 0.9 * q; cam.yaw += dx * k; cam.pitch = clamp(cam.pitch - dy * k * (st.invertY ? -1 : 1), -0.5, 0.8); return; }
  if (follow && Math.abs(drag.side) > 12) follow = false; if (dy) level = false; // a sideways pull lets go of the target, up and down does not
  turnLook(follow ? 0 : dx * q, dy * q * (st.invertY ? -1 : 1));
});
const endDrag = () => { drag = null; canvas.classList.remove('drag'); }; addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', e => { if (mode !== 'play') return; e.preventDefault(); if (cam) return; const [a, b] = LIM[view]; look.fov[view] = clamp(look.fov[view] * Math.exp(e.deltaY * 0.0012), a, b); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const STAY = ['KeyK', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyM', 'KeyH', 'KeyP', 'Escape', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'BracketRight', 'Slash', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', e => {
  audio.unlock(); if (e.metaKey || e.ctrlKey || e.altKey || mode !== 'play') return; const c = e.code, s = sim.sub; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault(); keys.add(c); if (e.repeat) return;
  if (cam && !STAY.includes(c)) { leaveCam(); if (c === 'Space') return; } // Space comes back first, so nobody fires blind
  const step = s.orderedDepth >= 30 ? 10 : 5;
  ({ KeyW: () => sim.setTelegraph(s.telegraph + 1), KeyS: () => sim.setTelegraph(s.telegraph - 1), KeyQ: () => sim.setDepth(s.orderedDepth > s.scopeDepth + 0.5 ? Math.max(s.scopeDepth, s.orderedDepth - step) : 0), KeyE: () => sim.setDepth(s.orderedDepth < 3 ? s.scopeDepth : s.orderedDepth + step), KeyZ: () => sim.setDepth(0), KeyX: () => sim.setDepth(s.scopeDepth), KeyC: () => { sim.crashDive(); setView('scope'); },
    KeyV: () => { const o = s.depth > 3 ? ['scope'] : ['bridge', 'binoculars', 'gun']; setView(o[(o.indexOf(view) + 1) % o.length]); }, Digit1: () => setView(view === 'bridge' || s.depth > 3 ? 'scope' : 'bridge'), Digit2: () => setView('binoculars'), Digit3: () => setView('gun'), KeyG: () => setView(view === 'gun' ? 'bridge' : 'gun'),
    KeyK: watchTorpedo, Space: fire, Tab: () => { sim.cycleTarget(look.bearing, follow, e.shiftKey ? -1 : 1); startFollow(); if (!sim.target) say('noTarget'); audio.play('click'); }, KeyF: () => act({ type: 'setHeading', heading: look.bearing }), KeyR: () => sim.ping(), KeyT: () => sim.toggleSilent(), KeyH: () => act({ type: 'help' }), KeyP: pause, Escape: pause, KeyM: () => { muted = !muted; if (menu.settings) menu.settings.muted = muted; audio.setMuted(muted); },
    Equal: () => bumpScale(1), NumpadAdd: () => bumpScale(1), Minus: () => bumpScale(-1), NumpadSubtract: () => bumpScale(-1) })[c]?.() ?? (e.key === '+' ? bumpScale(1) : e.key === '-' && c !== 'Minus' && c !== 'NumpadSubtract' ? bumpScale(-1) : 0);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight, devicePixelRatio); }
addEventListener('resize', resize);

// ---------- events from the simulation ----------
const calm = () => { if (timeScale > 1) timeScale = 1; };
const HANDLE = {
  msg: e => { if (!(e.key === 'tubeReady' && timeScale > 4)) say(e.key, e.level, e.v); if (e.level === 'danger') calm(); if (['attack', 'hullHit', 'collision', 'aground'].includes(e.key)) leaveCam(); /* the boat needs us */ }, telegraph: () => audio.play('telegraph'), dive: () => { audio.play('alarm_dive'); }, blow: () => audio.play('surface_blow'), tubeReady: () => audio.play('tube_ready'),
  ownPing: () => audio.play('ping_own'), enemyPing: e => play(e.hit ? 'ping_hit' : 'ping_enemy', e.ship.x, e.ship.z, 1, false), alarm: () => { calm(); play('ship_horn', sim.sub.x + 900, sim.sub.z, 0.7); },
  ownGun: e => { const d = V(Math.sin(e.bearing) * Math.cos(e.elev), Math.sin(e.elev), -Math.cos(e.bearing) * Math.cos(e.elev)); fx.muzzleFlash(V(e.from.x, e.from.y, e.from.z), d, 0.7); audio.play('gun_own'); post.shake(0.35); if (view === 'gun') look.elev += 0.0015; },
  enemyGun: e => { const p = world.muzzle(e.ship, e.bearing, V()); fx.muzzleFlash(p, V(Math.sin(e.bearing), 0.1, -Math.cos(e.bearing)), 1); play('gun_enemy', e.ship.x, e.ship.z); },
  splash: e => { fx.splash(V(e.x, 0, e.z), 1); play('shell_splash', e.x, e.z); if (e.d < 25) { wet = Math.max(wet, 0.5); post.shake(0.3); } }, shellEnd: e => world.shellEnd(e.id), subHit: e => { fx.explosion(V(e.x, 2, e.z), 0.18); post.flash(0.5); },
  shellHit: e => { fx.explosion(V(e.x, e.y, e.z), 0.22); world.hole(e.ship.view, e.x, e.y, e.z, 1.3); play('shell_hit', e.x, e.z); },
  torpHit: e => { const p = V(e.x, 0, e.z); fx.torpedoHit(p, 1); world.hole(e.ship.view, e.x, -1.5, e.z, 6); if (e.ship.kind === 'tanker') { fx.oilSlick(e.x, e.z, 1.4, { burning: true }); world.fireAt(e.ship.view, 1.3); } play('torpedo_hit', e.x, e.z, 1.2); { const d = cam ? heard(e.x, e.z) : e.d; after(cam ? 0 : Math.min(d / 1500, 3), () => post.shake(clamp((cam ? 90 : 900) / d, 0.1, 0.6))); } calm(); },
  dud: e => play('dud', e.x, e.z), torpLand: e => { fx.waterColumn(V(e.x, 0, e.z), 0.8); play('explosion', e.x, e.z); }, torpEnd: e => { world.torpEnd(e.id); cam?.ended(e.id, e.end); },
  magazine: e => { const p = V(e.ship.x, e.ship.st.h * 0.4, e.ship.z); fx.explosion(p, 3.6); fx.debris(p, 3); play('explosion', p.x, p.z, 1.6); post.flash(0.35); world.fireAt(e.ship.view, 1.8); calm(); },
  sinking: e => { const s = e.ship; play('ship_breakup', s.x, s.z); after(5, () => play('ship_breakup', s.x, s.z)); if (s.kind === 'capital' || (s.kind === 'escort' && Math.random() < 0.5)) after(3.5, () => { if (!s.gone) { fx.explosion(V(s.x, 8, s.z), s.kind === 'capital' ? 3 : 1.7); play('explosion', s.x, s.z, 1.4); } }); },
  gone: e => { fx.bubbles(V(e.ship.x, 0, e.ship.z), e.ship.st.len / 60); fx.oilSlick(e.ship.x, e.ship.z, e.ship.st.len / 90); play('ship_breakup', e.ship.x, e.ship.z, 0.7); },
  charge: e => { world.addCharge(e); play('depth_charge_splash', e.x, e.z); calm(); },
  chargeBlast: e => { fx.depthChargeBlast(V(e.x, -e.depth, e.z), 1); play(e.dist < 70 ? 'depth_charge_near' : 'depth_charge_far', e.x, e.z, 1, false); if (e.dist < 260) post.shake(clamp(40 / (e.dist + 8), 0.05, 1)); if (e.dist < 45) post.flash(0.3 * (1 - e.dist / 45)); },
  damage: e => { if (e.a > 0.015) { audio.play('hull_hit', { gain: clamp(0.4 + e.a * 3, 0.4, 1.3) }); post.shake(clamp(e.a * 3, 0.2, 1)); } }, collision: () => audio.play('hull_hit'), ground: () => audio.play('hull_hit'),
  over: e => { calm(); if (!e.won) { post.shake(1); if (sim.sub.hull <= 0) { fx.bubbles(V(sim.sub.x, 0, sim.sub.z), 1.5); } } audio.play(e.won ? 'victory' : 'defeat'); after(e.won ? 4 : 3.5, () => showResult(e)); },
};
function showResult(e) {
  if (mode !== 'play') return; mode = 'result'; const s = sim.stats, tr = getLang() === 'tr', score = s.tonnage / 1000 * (0.5 + sim.sub.hull / 2) * (sim.everDetected ? 1 : 1.4) * ({ easy: 0.7, normal: 1, hard: 1.4 })[sim.diffName];
  const rank = !e.won ? (tr ? 'Kayıp' : 'Lost') : score > 26 ? (tr ? 'Yalnız Kurt' : 'Lone Wolf') : score > 14 ? (tr ? 'As Kaptan' : 'Ace Captain') : score > 7 ? (tr ? 'Deneyimli Kaptan' : 'Seasoned Captain') : (tr ? 'Nöbetçi Subayı' : 'Watch Officer');
  hud.show(false); menu.showResult({ won: e.won, title: tx(sim.sc.title), reason: L(REASON[e.reason] || REASON.done), rank: lesson ? null : rank, stats: { time: sim.time, tonnage: s.tonnage, sunk: s.sunk, torpedoesFired: s.torpedoesFired, torpedoHits: s.torpedoHits, shellsFired: s.shellsFired, shellHits: s.shellHits, hull: sim.sub.hull, detected: sim.everDetected } });
}

// ---------- camera ----------
function placeCamera(dt) {
  const S = world.sub, s = sim.sub; if (!S) return; const obj = S.object; let fov = look.fov[view], near = 0.3, vis = true;
  if (mode === 'title') { const a = realT * 0.02 + 0.9, r = 72; camera.position.set(s.x + Math.sin(a) * r, 0, s.z + Math.cos(a) * r); camera.position.y = Math.max(5 + Math.sin(realT * 0.05) * 1.5, ocean.getHeight(camera.position.x, camera.position.z) + 2.5); camera.lookAt(s.x - 16, 5, s.z); camera.fov = 38; camera.near = 0.5; camera.updateProjectionMatrix(); return; }
  if (cam && !cam.update(mode === 'play' || mode === 'result' ? dt : 0, ground)) leaveCam();
  if (cam) { obj.visible = true; camera.position.set(cam.x, cam.y, cam.z); camera.rotation.set(cam.elevation + cam.pitch, -(cam.bearing + cam.yaw), 0); if (camera.fov !== 46 || camera.near !== 0.5) { camera.fov = 46; camera.near = 0.5; camera.updateProjectionMatrix(); } return; }
  if (view === 'scope') { world.subPoint(S.scopeBase, camPos); camPos.y = obj.position.y + S.scopeBase.y; near = 1.5; vis = s.depth < 3; }
  else if (view === 'gun') { const g = S.gun, rel = gunBearing() - s.heading; g.yaw.rotation.y = -rel; g.pitch.rotation.x = clamp(look.elev, -0.1, 0.6); const gy = g.yaw.position, c = Math.cos(rel), n = Math.sin(rel), dx = S.gunCam.x - gy.x, dz = S.gunCam.z - gy.z; t1.set(gy.x + dx * c - dz * n, S.gunCam.y, gy.z + dx * n + dz * c); world.subPoint(t1, camPos); near = 0.12; }
  else { world.subPoint(S.bridgeCam, camPos); if (view === 'binoculars') near = 6; }
  camera.position.copy(camPos); obj.visible = vis; if (S.periscope) { S.rest ??= S.periscope.position.y; const up = S.rest + (view === 'scope' ? S.periscopeTravel || 0 : 0); S.periscope.position.y += clamp(up - S.periscope.position.y, -2.5 * dt, 2.5 * dt); } if (view === 'scope' && s.depth < 3 && S.periscope) S.periscope.visible = false; else if (S.periscope) S.periscope.visible = true;
  const b = view === 'gun' ? gunBearing() : look.bearing, rel = wrap(b - s.heading), sway = view === 'scope' ? 0.12 : view === 'binoculars' ? 0.08 : view === 'gun' ? 0 : 0.55, px = obj.rotation.x * sway, rz = obj.rotation.z * sway;
  camera.rotation.set(look.elev + px * Math.cos(rel) + rz * Math.sin(rel) * -1, -b, rz * Math.cos(rel) + px * Math.sin(rel));
  if (camera.fov !== fov || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
}

// ---------- HUD state ----------
const NONE = [], opts = st, contacts = [], state = { sub: {}, look: {}, gun: {}, contacts };
function hudState() {
  const s = sim.sub, st = state; st.view = s.depth > s.scopeDepth + 2 ? 'deep' : view; if (view === 'scope' && st.view === 'deep' && s.depth < s.scopeDepth + 2) st.view = 'scope'; st.time = sim.time; st.timeScale = timeScale; st.night = env.isNight; st.fov = camera.fov * D2R;
  st.cam = null; if (cam) { const c = st.cam = cam.hud ||= {}; st.view = 'torpedo'; t1.set(cam.tx, 0, cam.tz).project(camera); c.x = (t1.x + 1) / 2; c.y = (1 - t1.y) / 2; c.on = !cam.end && t1.z < 1; c.end = cam.end; c.name = cam.ship?.name; c.range = cam.along; }
  Object.assign(st.sub, { heading: s.heading, orderedHeading: s.ordered ?? s.heading, depth: s.depth, orderedDepth: s.orderedDepth, speed: s.speed / KN, telegraph: s.telegraph, rudder: s.rudder, pitch: world.sub.object.rotation.x, roll: -world.sub.object.rotation.z, hull: s.hull, battery: s.battery, oxygen: s.oxygen, silent: s.silent, noise: s.noise, crushDepth: s.crush || sim.boat.crush, scopeDepth: s.scopeDepth, seabed: sim.sc.coast ? sim.maxDepth + 6 : null, scopeUp: s.scopeUp });
  st.look.bearing = view === 'gun' ? gunBearing() : look.bearing; st.look.elevation = look.elev; st.look.zoom = 54 / camera.fov; st.follow = follow; st.training = lesson && !sim.over ? lesson.state : null; st.hints = opts.hints !== false && !lesson ? hints(sim, { view, bearing: st.look.bearing, follow }) : NONE;
  contacts.length = 0; for (const k of sim.ships) { const t = k.track; if (k.gone || t.q < 0.08) continue; const c = k.hudC ||= { id: k.id, name: k.name, kind: k.kind, length: k.st.len, objective: !!k.objective }; const good = t.q > 0.25; c.bearing = bearingTo(s.x, s.z, t.x, t.z); c.range = good ? Math.hypot(t.x - s.x, t.z - s.z) : null; c.heading = t.q > 0.35 ? t.heading : null; c.speed = t.q > 0.35 ? t.speed / KN : null; c.quality = t.q; c.alert = k.kind !== 'escort' || k.mode === 'route' ? 0 : k.mode === 'hunt' ? 2 : 1; c.target = sim.target === k.id; c.visible = t.visible; c.sunk = k.sinking; contacts.push(c); }
  const q = sim.solution(); st.target = q && q.ship.track.q > 0.08 ? Object.assign(st._t ||= {}, { id: q.ship.id, name: q.ship.name, kind: q.ship.kind, range: q.range, bearing: q.bearing, aob: q.aob, speed: q.ship.track.speed / KN, heading: q.ship.track.heading, solution: q.quality, lead: q.lead, eta: q.eta, hp: q.ship.hp / q.ship.st.hp, locked: q.quality > 0.3 && (Math.abs(wrap(q.lead - look.bearing)) < sim.diff.aim * D2R || Math.abs(wrap(q.bearing - look.bearing)) < sim.diff.aim * D2R) && sim.diff.autoLead }) : null;
  st.tubes = sim.tubes; sim.tubes.forEach((t, i) => { t.selected = i === sim.tube; }); st.reserve = s.reserve; st.torpedoName = sim.sc.torpedo.name;
  const v = sim.boat.gunV; Object.assign(st.gun, { available: s.depth < 1.2, ammo: s.gunAmmo, reload: 1 - s.gunReload / sim.boat.gunReload, elevation: look.elev, range: look.elev > 0 ? v * v * Math.sin(2 * look.elev) / 9.81 : 0 });
  st.torpedoes = sim.torps; st.charges = sim.charges; st.pings = sim.pings; st.ownPing = sim.ownPing; st.detection = sim.detection; st.alert = sim.alertLevel; st.objectives = sim.objectives; st.sonarRange = st.sonarRange || 4000; st.coast = coast?.outline || null; st.x = s.x; st.z = s.z; return st;
}

// ---------- atmosphere: searchlights and star shells of hunting escorts at night ----------
const spots = [];
function nightLights(dt) {
  spots.length = 0; if (!env.isNight || !sim.alarm) { env.setSpots(spots); return; } sweep += dt; let n = 0;
  for (const s of sim.ships) { if (n >= 2 || s.kind !== 'escort' || s.sinking || s.gone || s.mode === 'route' || dist(s.x, s.z) > 3500) continue; const l = s.view.m.searchlights?.[0]; if (!l) continue; const p = s.view.m.object.localToWorld((s.lp ||= V()).copy(l)), hot = s.contactT < 8 && sim.sub.depth < 4, D = s.datum || sim.sub, a = bearingTo(s.x, s.z, hot ? sim.sub.x : D.x, hot ? sim.sub.z : D.z) + (hot ? Math.sin(sweep * 0.9 + s.phase) * 0.02 : Math.sin(sweep * 0.25 + s.phase) * 0.6), d = (s.ld ||= V()).set(Math.sin(a), -clamp(p.y / 500, 0.01, 0.2), -Math.cos(a)).normalize(); spots.push(s.spotL ||= { pos: p, dir: d, color: 0xdfeaff, intensity: 90000, angle: 0.045 }); n++; }
  env.setSpots(spots); if ((starT -= dt) < 0 && sim.alertLevel >= 2 && sim.sub.depth < 4) { starT = 55; const a = Math.random() * 6.28; fx.starShell(V(sim.sub.x + Math.cos(a) * 350, 260, sim.sub.z + Math.sin(a) * 350)); audio.play('star_shell'); }
}

// ---------- main loop ----------
let last = performance.now(), slow = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); if (!building && mode !== 'title') post.frameTime(now - last); last = now; if (building || !sim || !world.sub) return; realT += dt; sinceFire += dt;
  const run = mode === 'play' || mode === 'title' || mode === 'result', gdt = run ? dt * (mode === 'play' ? timeScale : 1) : 0;
  if (mode === 'play') { const r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0); if (r) sim.sub.rudderIn = r; else if (sim.sub.rudderIn) { sim.sub.rudderIn = 0; sim.sub.ordered = norm(sim.sub.heading + (sim.sub.yawRate || 0) * 4); }
    const k = 260 * dt; if (keys.has('ArrowLeft') || keys.has('ArrowRight')) follow = false; if (keys.has('ArrowUp') || keys.has('ArrowDown')) level = false; followTarget(dt); if (keys.has('ArrowLeft')) turnLook(-k, 0); if (keys.has('ArrowRight')) turnLook(k, 0); if (keys.has('ArrowUp')) turnLook(0, -k); if (keys.has('ArrowDown')) turnLook(0, k); }
  if (run) { if (mode === 'play' && lesson?.update(dt, { bearing: look.bearing, follow }) === 'done') audio.play('tube_ready'); sim.update(gdt); for (const e of sim.drain()) if (mode !== 'title') HANDLE[e.type]?.(e); for (let i = later.length; i--;) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].f(); }
  if (mode === 'play' && view !== 'scope' && sim.sub.depth > 2.4) setView('scope'); if (mode === 'play') { if (view === 'scope' && sim.sub.depth < 1 && sim.wasUnder) { sim.wasUnder = false; setView('bridge'); } if (sim.sub.depth > 5) sim.wasUnder = true; sim.sub.scopeUp = view === 'scope' && sim.atScope; }
  world.update(sim, Math.min(gdt, 0.4), realT); placeCamera(dt); camera.updateMatrixWorld();
  env.update(gdt, camera); ocean.update(gdt, camera); coast?.update?.(gdt, camera); if (mode !== 'title') nightLights(gdt); fx.update(gdt, camera);
  const s = sim.sub, sea = ocean.getHeight(camera.position.x, camera.position.z), under = sea - camera.position.y;
  if (mode !== 'title') { const spray = view === 'scope' && !cam ? 0 : Math.max(0, env.conditions.seaState - 0.5) * 0.35 * clamp(s.speed / 8, 0, 1) + (env.conditions.rain || 0) * 0.3; wet = Math.max(spray, wet - dt * 0.12); post.setCameraDepth(view === 'scope' && !cam ? under : Math.min(under, 0)); post.setWetness(wet); } else { post.setCameraDepth(-5); post.setWetness(0); }
  const hot = sim.alertLevel; audio.setEngine({ mode: cam || s.telegraph === 0 && Math.abs(s.speed) < 0.4 ? 'off' : s.depth > 3 ? 'electric' : 'diesel', throttle: Math.abs(s.speed) / KN / (s.depth > 3 ? sim.boat.sub : sim.boat.surf) }); audio.setEnvironment({ view: cam ? 'bridge' : s.depth > s.scopeDepth + 2 ? 'deep' : view, depth: cam ? 0 : s.depth, seaState: env.conditions.seaState, rain: env.conditions.rain || 0, stress: s.stress }); audio.setTension(mode === 'play' ? clamp(hot / 3 * 0.8 + sim.detection * 0.2, 0, 1) : 0);
  if (mode === 'play' && s.depth > 3 && !cam) { let best = null, bl = 0; for (const k of sim.ships) { if (k.gone || k.speed < 0.5) continue; const d = dist(k.x, k.z), off = Math.abs(wrap(bearingTo(s.x, s.z, k.x, k.z) - look.bearing)), l = clamp(1 - d / 3500, 0, 1) * (0.35 + 0.65 * Math.exp(-off * off * 6)); if (l > bl) { bl = l; best = k; } } audio.setHydrophone(best ? { level: bl, pan: pan(best.x, best.z), rpm: 60 + best.speed * 16, kind: best.kind === 'escort' ? 'escort' : best.kind === 'capital' || best.kind === 'carrier' ? 'capital' : 'merchant' } : null); } else audio.setHydrophone(null);
  audio.update(dt); if (mode === 'play' || mode === 'pause') hud.update(hudState()); post.render(dt); window.__ready = mode !== 'title' || realT > 1;
}
applyQuality(st.quality || 'high'); audio.setVolume(st.volume ?? 0.8); audio.setMuted(muted = !!st.muted); hud.setLanguage(getLang()); document.documentElement.lang = getLang();
window.__sk = { frame, get sim() { return sim; }, get mode() { return mode; }, get follow() { return follow; }, get view() { return view; }, get cam() { return cam; }, look, world, env, ocean, fx, post, camera, renderer, setView, start, act, fire, setScale: v => { timeScale = v; } };
renderer.setAnimationLoop(frame);
if (Q.has('play')) start(Q.get('play'), Q.get('diff') || 'normal').then(() => { if (Q.has('view')) setView(Q.get('view')); }); else title();
