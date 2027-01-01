# Lone Wolf - module contract

Browser WWII submarine game. Three.js r188 WebGLRenderer (WebGL2), plain ES modules, Vite, no TypeScript, no external assets:
all models, textures and sounds are generated in code. Target: beautiful AND 60 fps at 1080p on an Apple M-series / mid-range GPU. Non-commercial.

## Conventions
- Metres, seconds, radians. Y up, mean sea level y = 0. Compass heading h: 0 = north = -Z, 90 deg = east = +X. forward = (sin h, 0, -cos h). An object with heading h has rotation.y = -h.
- Models: bow toward -Z, starboard +X, origin amidships on the centreline AT THE WATERLINE. Real dimensions. Include hull below the waterline (seen when sinking).
- Render is linear HDR into a half-float target, then post does bloom + ACES. Never tone-map or gamma-encode in a material. Custom ShaderMaterials output linear HDR and must call envFog().
- Any night scene must stay readable: silhouettes against sky/water, never pure black.
- No Math.random() in model geometry: use a seeded PRNG. No allocations in per-frame code.
- No political regime symbols (swastikas etc.); national flags/insignia are not needed.

## Scenarios (id, conditions idea, player boat, coast)
1 `scapa`   Scapa Flow 14 Oct 1939, U-47 (type7) vs HMS Royal Oak at anchor. Clear cold night, aurora borealis, calm. coast 'scapa'.
2 `convoy`  Atlantic, Oct 1940, convoy SC 7, U-99 (type7). Overcast stormy grey dusk, fog banks, rough sea. No coast.
3 `drumbeat` Off New York, Jan 1942, U-123 (type7). Night, city glow on the horizon silhouettes tankers. coast 'newyork'.
4 `wewak`   Wewak anchorage, New Guinea, Jan 1943, USS Wahoo (gato) vs IJN destroyer and transports. Golden low sun, tropical, calm. coast 'wewak'.
5 `philippine` Philippine Sea, 19 June 1944, USS Albacore (gato) vs carrier Taiho and escorts. Bright trade-wind day, deep blue. No coast.

## Files and owners (write ONLY your own files + your dev/<name>*.html page; anything else is another agent's or the core's)
| file | API |
|---|---|
| src/gfx/env.js (sky) | see the stub; ENV_GLSL: envSky(dir), envFog(col, worldPos), envLights(worldPos, n); createEnv() -> {uniforms, sun, hemi, conditions, exposure, isNight, setConditions, setSpots, addFlash, patch(material), update(dt,camera)} |
| src/gfx/ocean.js (ocean) | createOcean({scene, env, renderer}) -> {mesh, setConditions(conditions), setShips(list), update(dt,camera), getHeight(x,z), getNormal(x,z,out)}. ship list entry (mutable, may be read every frame): {x,z,heading,speed(m/s),length,beam,turn} |
| src/gfx/post.js (optics) | createPost({renderer, scene, camera, env}) -> {setView('bridge'|'binoculars'|'scope'|'gun'), setWetness(0..1), setCameraDepth(m, >0 = lens under water), shake(amount), flash(amount), setFade(0..1), setSize(w,h,pixelRatio), setQuality('low'|'medium'|'high'), render(dt)}. Scope circle: centred, radius 0.46*min(w,h) |
| src/gfx/shipMaterial.js (ship paint) | PAINTS; createShipMaterials(env, presetName, overrides) -> {hull, upper, deck, wood, metal, dark, glass, canvas, cargo, brass, light, uniforms:{uDamage 0..1, uWet 0..1, uHoles: vec4[6] (local xyz, radius)}, dispose()}. Object-space procedural: geometry needs only position + normal |
| src/models/warships.js | WARSHIPS = {carrier_taiho, battleship_royaloak, cruiser_ijn, destroyer_ijn, destroyer_rn, corvette_flower, destroyer_us} each {name, build({env, seed})} |
| src/models/merchants.js | MERCHANTS = {freighter_tramp, freighter_large, tanker, troopship, ore_carrier, trawler_patrol, lightship} each {name, build({env, seed, variant})} |
| src/models/subs.js | SUBS = {type7, gato} each {name, build({env, seed})}; buildTorpedo({env}), buildDepthCharge({env}), buildShell({env}) -> Object3D |
| src/models/coasts.js | buildCoast(id, {env, scene, renderer}) -> {group, heightAt(x,z) (m, negative = depth), outline: [[[x,z],...],...] closed polygons for the chart, update(dt,camera), dispose()} |
| src/gfx/effects.js | createEffects({scene, env, ocean}) see below |
| src/audio/audio.js | createAudio() see below |
| src/ui/hud.js, src/ui/ui.css, src/ui/menu.js, src/ui/i18n.js | see below |
| src/main.js, src/game/* , index.html | core (main thread) |

### Ship build() result
{ object: THREE.Group, length, beam, draft, height (keel..masthead), deckY, materials (from createShipMaterials),
  turrets: [{yaw: Object3D, pitch: Object3D|null, muzzle: Object3D, arc:[min,max] rad relative to bow or null}], funnels: [Vector3 local], fires: [Vector3 local good fire spots],
  searchlights: [Vector3], racks: [Vector3 local, depth-charge drop points at the stern], update?(dt, speedMs) }
Merge geometry per material (BufferGeometryUtils.mergeGeometries): <= 15 draw calls per ship, 10k-60k triangles. No textures needed.
### Sub build() additionally
bridgeCam: Vector3 (eye point standing in the conning tower), gunCam: Vector3 (behind the deck gun sights), scopeBase: Vector3 (periscope head when raised, local),
gun: {yaw, pitch, muzzle}, periscope: Object3D (raise via position.y, export periscopeTravel), rudder, planesFwd, planesAft, props: [Object3D spin about z], bowTubes: Vector3, sternTubes: Vector3.
### Effects
methods: explosion(pos, scale=1), waterColumn(pos, scale=1), splash(pos, scale=1), muzzleFlash(pos, dir, scale=1), depthChargeBlast(pos /*y = -depth*/, scale=1), starShell(pos) , oilSlick(x,z,scale), debris(pos, scale), bubbles(pos, scale),
handles: fire(object3D, localPos, scale) -> {setScale(s), stop()}; smokeStack(object3D, localPos, {rate, color, size}) -> {setRate, stop()}; torpedoTrail({steam:boolean}) -> {push(x,z), stop()}; shell(from: Vector3) -> {set(pos: Vector3), stop()} glowing tracer;
rain(amount 0..1), update(dt, camera), clear(). Unlimited calls: pooled, never throws when full.
### Audio (WebAudio, 100% synthesized)
unlock(), setMuted(b), setVolume(v), setEngine({mode:'diesel'|'electric'|'off', throttle:0..1}), setEnvironment({view:'bridge'|'binoculars'|'gun'|'scope'|'deep', depth m, seaState 0..1, rain 0..1, stress 0..1 hull creaks}),
setTension(0..1 adaptive music), setHydrophone(null | {level 0..1, pan -1..1, rpm, kind:'merchant'|'escort'|'capital'}), startMenuMusic(), stopMusic(), update(dt), suspend(), resume(),
play(name, {dist=0 m, pan=0, gain=1}); names: ping_own, ping_enemy, ping_hit, torpedo_launch, torpedo_hit, explosion, ship_breakup, gun_own, gun_enemy, shell_splash, shell_hit, depth_charge_splash, depth_charge_far, depth_charge_near, hull_hit, alarm_dive, surface_blow, telegraph, periscope_motor, tube_ready, click, message, dud, victory, defeat, star_shell, ship_horn. Unknown names are ignored.
### HUD
createHud(root) -> { el, on(fn: action => void), update(state) (called every frame, must be cheap), message(text, level 'info'|'good'|'warn'|'danger'), show(b), setLanguage(l) }
createMenu(root, {scenarios}) -> { on(fn), showMain(), showBriefing(scenario), showPause(), showResult(result), showHelp(), hide(), visible }
menu actions: {type:'start',id,difficulty:'easy'|'normal'|'hard'}, 'resume','restart','quit','language',lang,'volume',v,'quality',q,'mute'.
i18n.js: t(key), getLang(), setLang('tr'|'en'), onLang(fn). Default from navigator.language; persisted in localStorage in try/catch. Values that may be {tr,en} objects are resolved by tx(v).
scenario fields for the menu: {id, title:{tr,en}, place:{tr,en}, date:{tr,en}, boat:{tr,en}, briefing:{tr,en}, history:{tr,en}, objectives:[{tr,en}], difficulty 1..5, theme:{a,b} css colours}
result: {won, title, reason (strings), stats:{time s, tonnage, sunk:[names], torpedoesFired, torpedoHits, shellsFired, shellHits, hull 0..1, detected bool}, rank string}
hud actions: {type:'setHeading',heading}, {type:'setDepth',depth}, {type:'telegraph',value -2..4}, {type:'fire'}, {type:'selectTube',i}, {type:'selectTarget',id}, {type:'view',view}, {type:'ping'}, {type:'silent'}, {type:'timeScale',value}, {type:'pause'}, {type:'help'}, {type:'watch'} (torpedo camera on/off)
state = {
 view:'bridge'|'binoculars'|'scope'|'gun'|'deep', time s, timeScale, night bool, fov (vertical, rad),
 sub:{heading, orderedHeading, depth, orderedDepth, speed kn, telegraph -2..4, rudder -1..1, pitch, roll, hull 0..1, battery 0..1, oxygen 0..1, silent, noise 0..1, crushDepth, scopeDepth, seabed m|null, scopeUp},
 look:{bearing true rad, elevation rad, zoom},
 contacts:[{id, name, bearing true, range m|null, heading|null, speed kn|null, kind:'escort'|'merchant'|'tanker'|'carrier'|'capital', length m, quality 0..1, alert 0|1|2, target bool, objective bool, visible bool, sunk bool}],
 cam:null|{x,y 0..1 screen, on, end, name, range} with view 'torpedo' (src/game/torpcam.js), training:null|{n,total,keys,text:{tr,en},done} (src/game/training.js), follow bool (the view is locked on the target), hints:[[keys, i18n key, urgent?]] (src/game/hints.js, at most 4),
 target:null|{id,name,kind,range,bearing,aob signed rad (+ = we see its starboard side),speed,heading,solution 0..1,lead (true bearing to aim),eta s,hp 0..1, locked},
 tubes:[{state:'ready'|'loading'|'empty', t 0..1, end:'bow'|'stern', selected}], reserve int, torpedoName,
 gun:{available, ammo, reload 0..1, elevation rad, range m},
 torpedoes:[{x,z,heading}], charges:[{x,z}], pings:[{bearing, strength, age s}], ownPing: age s|null,
 detection 0..1, alert 0..3, objectives:[{text:{tr,en}, done, failed}], sonarRange m (dial radius), coast: outline|null, x, z }

## Coast layouts (metres; keep these waters navigable, >= listed depth)
- scapa: open water = ellipse centre (0,0), radii 3200 (x) x 2500 (z), depth 35-45; exit channel (Kirk Sound) east: |z-800| < 220 for x 2700..5200, depth >= 14 with sunken blockships at its edges. Low treeless Orkney hills all around, a few crofts, faint aurora-lit snow-free grass, cliffs, small pier + oil tanks at the west shore, boom buoys. Terrain fades out by radius ~9000.
- newyork: water everywhere with z > -3000, depth 25-60 sloping seaward (to z=+). Shore along z ~ -3400 with beaches, Coney Island amusement lights (ferris wheel, parachute tower is ok), low houses; Manhattan skyline of 1942 (Empire State, Chrysler, etc.) further NW around (-4500, -8500), hundreds of lit windows, harbour lights, glow. East side continues as low Long Island shore.
- wewak: open water ellipse centre (0,0), radii 3000 x 2100, depth 45-70; exits: north channel |x| < 600 from z -1800 to -6000 (deep). New Guinea mainland south (z > 2500) with jungle mountains to ~900 m far behind, islands NW (-2600,-2900) and NE (2700,-2800), palm beaches, jetty and huts with a few lamps at (400, 2350), reefs with turquoise shallows, haze layers.

## Reference shaders
refs/afl_ext_ocean.glsl (MIT), refs/atmosphere.glsl (wwwtyro, Unlicense). Others you adapt from memory or the web are welcome, non-commercial licences are fine: credit author + URL + licence in a comment at the top of your file ONLY if you really used it. Never credit something you did not use.

## Working loop
Vite already runs at http://localhost:5199 (do NOT start or stop it; no HMR). Make dev/<yourname>.html on dev/harness.js, then
`node tools/shot.mjs "/dev/<yourname>.html?sun=10&cam=80,20,90&look=0,5,0" shots/<name>.png` and LOOK at the png with Read. Iterate until it is really good from the distances/angles the game uses (bridge view from 5-10 m height; periscope 1.5 m above water with fov 9 deg at 500-3000 m; both day and night). Do not use the Browser pane tools or other browser tools. No npm installs. No git commands.
Other modules may be stubs or mid-edit while you work; if one is broken, retry a minute later instead of editing it.

## Shared machine (8 cores, 11 agents): be frugal
- At most 3 browsers run at once, enforced by tools/slot.mjs. tools/shot.mjs already queues. Any script of your own that launches Chrome must do `import { slot } from '<project>/tools/slot.mjs'; const release = await slot('gpu');` BEFORE puppeteer.launch and release() after close.
- One browser per batch: load the page once, then move the camera / change state with evaluate and take many screenshots. Never start several shot.mjs in parallel. Long node calculations: `await slot('cpu')`.
- Every script finishes within about a minute and always closes its browser (try/finally). No watch loops, no leftover processes.
