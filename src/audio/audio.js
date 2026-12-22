// Lone Wolf audio: 100 % synthesised WebAudio. One-shots (recipes.js) are baked once into AudioBuffers by OfflineAudioContext,
// so play() costs 4-6 nodes; engines, sea, wind, rain, hydrophone are permanent loops steered by smoothed parameters.
// createEngine(ctx) works on a realtime or an offline context (dev/audio.html renders the complete mix that way).
import { SFX, bake, noiseBuffer, prng } from './recipes.js';
import { menuTheme, tensionBed } from './music.js';

const clamp = (v, a, b, d = a) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d), db = v => 10 ** (v / 20);
const MAX_VOICES = 26, banks = new Map(); // sampleRate -> Map(name#variant -> AudioBuffer | Promise)

export function loadSound(name, variant, sr) {
  let m = banks.get(sr); if (!m) banks.set(sr, m = new Map()); const key = name + '#' + variant; let e = m.get(key);
  if (!e) { e = bake(name, variant, sr).then(b => { m.set(key, b); return b; }).catch(() => null); m.set(key, e); } return e;
}
export async function loadAll(sr) { // three at a time, most urgent first
  const jobs = []; for (const n of Object.keys(SFX).sort((a, b) => (SFX[a].variants > 1) - (SFX[b].variants > 1) || SFX[b].pri - SFX[a].pri)) for (let v = 0; v < SFX[n].variants; v++) jobs.push([n, v]);
  jobs.sort((a, b) => a[1] - b[1]); await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const [n, v] = jobs.shift(); await loadSound(n, v, sr); } }));
}

// buffers that do not depend on a context: built once, ahead of unlock() by prewarm()
const RATE = 48000, shared = new Map();
const cached = (key, make) => { let b = shared.get(key); if (!b) shared.set(key, b = make()); return b; };
const impulse = (sr, kind) => cached(kind + sr, () => makeImpulse(sr, kind));
function makeImpulse(sr, kind) {
  const hull = kind === 'hull', len = hull ? 1.5 : 5, n = Math.floor(sr * len), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr });
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch), r = prng(hull ? 11 + ch : 91 + ch); let lp = 0, lp2 = 0, a = 0, norm = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, x = r() * 2 - 1; if (i % 64 === 0) { const fc = hull ? 5200 * Math.exp(-t * 2.6) + 500 : 3400 * Math.exp(-t * 1.1) + 260; a = 1 - Math.exp(-6.2832 * fc / sr); norm = 1 / Math.sqrt(a); } lp += (x - lp) * a; lp2 += (lp - lp2) * a; d[i] = lp2 * norm * Math.exp(-t * (hull ? 5.2 : 1.45)) * Math.min(1, i / (sr * (hull ? 0.002 : 0.03))); }
    if (hull) { for (const [f, g] of [[143, .12], [227, .1], [391, .07], [688, .05], [1120, .03]]) for (let i = 0, w = 6.2832 * f * (1 + ch * 0.006) / sr; i < n; i++) d[i] += Math.sin(w * i) * g * Math.exp(-i / sr * 4.5); for (let e = 0; e < 7; e++) d[Math.floor(sr * (0.006 + e * 0.0091 + r() * 0.004))] += (r() < 0.5 ? -1 : 1) * 0.7 / (1 + e * 0.5); }
    else for (let e = 0; e < 5; e++) { const s = Math.floor(sr * (0.23 + e * 0.31 + r() * 0.1)), g = 0.8 / (1 + e); for (let i = 0; i < sr * 0.12 && s + i < n; i++) d[s + i] *= 1 + g * Math.exp(-i / sr * 25); } // surface / bottom bounces
    const f = Math.floor(sr * 0.2); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
  }
  return b;
}

// ---------- modulator / pattern loops ----------
const loopBuffer = (key, sr, secs, fill, channels = 1) => cached(key + sr, () => { const b = new AudioBuffer({ numberOfChannels: channels, length: Math.floor(sr * secs), sampleRate: sr }); for (let c = 0; c < channels; c++) fill(b.getChannelData(c), sr, c); return b; });
const dieselPattern = (d, sr, seed) => { // two engine turns, 24 firings in 2 s at rate 1
  const r = prng(seed), acc = [1, .58, .78, .62, .92, .55], n = d.length;
  for (let k = 0; k < 24; k++) { const s = Math.floor((k + (r() - .5) * .07) / 24 * n + n) % n, a = acc[k % 6] * (0.85 + r() * 0.3); for (let i = 0; i < sr * 0.075; i++) { const t = i / sr, e = Math.min(1, t / 0.002) * Math.exp(-t * 48); d[(s + i) % n] += a * e * (0.75 * (r() * 2 - 1) + 0.6 * Math.exp(-t * 30)); } }
};
const clatterPattern = (d, sr) => { const r = prng(5), n = d.length; for (let k = 0; k < 48; k++) { const s = Math.floor((k + r() * .3) / 48 * n), a = .3 + r() * .7; for (let i = 0; i < sr * .012; i++) d[(s + i) % n] += a * (r() * 2 - 1) * Math.exp(-i / sr * 420); } };
const bladePattern = (blades, sharp, heavy) => d => { const n = d.length; for (let i = 0; i < n; i++) { const x = i / n * blades, k = Math.floor(x), p = x - k; d[i] = (0.12 + Math.exp(-((p - .3) ** 2) * sharp)) * (k === 0 ? 1 : heavy) * 0.9; } };
const swellPattern = seed => (d, sr) => { const r = prng(seed), n = d.length; const w = [2, 3, 5, 7].map(k => [k, r() * 6.28, 1 / k]); for (let i = 0; i < n; i++) { let s = 0; for (const [k, p, a] of w) s += a * Math.sin(6.2832 * k * i / n + p); const x = Math.max(0, .45 + s * .5); d[i] = x * x; } };
const dropPattern = (d, sr) => { const r = prng(77), n = d.length; for (let k = 0; k < n / sr * 90; k++) { const s = Math.floor(r() * n), a = r() ** 3, f = 1500 + r() * 4500; for (let i = 0; i < sr * .008; i++) d[(s + i) % n] += a * Math.sin(6.2832 * f * i / sr) * Math.exp(-i / sr * 700) * Math.min(1, i / 12); } };

const PAT = {
  diesel1: sr => loopBuffer('d1', sr, 2, d => dieselPattern(d, sr, 3)), diesel2: sr => loopBuffer('d2', sr, 2, d => dieselPattern(d, sr, 8)), clatter: sr => loopBuffer('cl', sr, 2, clatterPattern), drops: sr => loopBuffer('dr', sr, 4, dropPattern, 2),
  swell0: () => loopBuffer('s0', 8000, 17, swellPattern(21)), swell1: () => loopBuffer('s1', 8000, 23, swellPattern(22)), gust0: () => loopBuffer('g0', 8000, 23, swellPattern(61)), gust1: () => loopBuffer('g1', 8000, 29, swellPattern(62)),
};
let warm = null;
export function prewarm() { // small slices, so neither page load nor the first click hitches
  if (warm || typeof AudioBuffer === 'undefined' || typeof OfflineAudioContext === 'undefined') return warm; const c = { sampleRate: RATE };
  const jobs = [...['white', 'pink', 'brown'].map(t => () => noiseBuffer(c, t)), () => impulse(RATE, 'hull'), () => impulse(RATE, 'sea'), ...Object.values(PAT).map(f => () => f(RATE))];
  return warm = (async () => { for (const j of jobs) { await new Promise(r => setTimeout(r, 12)); j(); } await loadAll(RATE); })().catch(() => {});
}

export function createEngine(ctx, { seed } = {}) {
  const rnd = seed === undefined ? Math.random : prng(seed), sr = ctx.sampleRate, loops = [];
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const F = (type, f, q, to, gain = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; if (to) b.connect(to); return b; };
  const L = (buffer, rate, ...to) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; to.forEach(x => s.connect(x)); s.start(ctx.currentTime, rnd() * buffer.duration); loops.push(s); return s; };
  const O = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); loops.push(o); return o; };
  // write to an AudioParam only when the target really moved: safe to call every frame
  const P = (param, tau = 0.15) => { let last = param.value; return v => { if (!Number.isFinite(v) || v === last || (v !== 0 && Math.abs(v - last) <= 0.006 * Math.max(Math.abs(v), Math.abs(last)))) return; last = v; param.setTargetAtTime(v, ctx.currentTime, tau); }; };

  // level control that unplugs a silent group from the graph, so idle loops cost no CPU
  const gates = [], VG = (node, dest, tau) => { const p = P(node.gain, tau), g = { on: false, zero: 0, node, dest, hold: tau * 9 + .1 }; gates.push(g); return v => { if (v > 0) { if (!g.on) { node.connect(dest); g.on = true; } g.zero = 0; } else if (g.on && !g.zero) g.zero = ctx.currentTime; p(v); }; };
  const sweepGates = () => { for (const g of gates) if (g.on && g.zero && ctx.currentTime - g.zero > g.hold) { g.node.disconnect(g.dest); g.on = false; g.zero = 0; } };

  // ---------- master ----------
  const out = G(0, ctx.destination), clip = ctx.createWaveShaper(); { const c = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); } clip.curve = c; } clip.connect(out);
  const pre = G(0.5, clip); // the shaper covers +-2
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 18; lim.attack.value = .001; lim.release.value = .12; lim.connect(pre);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 2.6; comp.attack.value = .012; comp.release.value = .35;
  const trim = G(db(-7), lim); comp.connect(trim); const master = F('highpass', 24, .7, comp);
  const sfx = G(1.2, master), ambience = G(1, master), music = G(0.62, master), duck = G(1, music);
  const seaIn = G(1), hullIn = G(1); for (const [i, kind, g] of [[seaIn, 'sea', 1], [hullIn, 'hull', .8]]) { const c = ctx.createConvolver(); c.buffer = impulse(sr, kind); i.connect(c); c.connect(G(g, master)); }
  const worldLp = F('lowpass', 20000, .5, sfx), worldSea = G(0, seaIn); worldLp.connect(worldSea); const inside = G(1, sfx), insideHull = G(0, hullIn); inside.connect(insideHull);
  const buses = { world: worldLp, inside, ui: sfx, sting: music }; music.connect(G(.1, seaIn));
  const setWorld = P(worldLp.frequency, .12), setWorldSea = P(worldSea.gain, .2), setInsideHull = P(insideHull.gain, .2), setDuck = P(duck.gain, .25);

  // ---------- engines ----------
  const engLp = F('lowpass', 9000, .5, ambience), engRev = G(0, hullIn); engLp.connect(engRev); const dGain = G(0), dRates = [], pat = PAT.diesel1(sr), pat2 = PAT.diesel2(sr);
  const rasp = G(.5), raspF = F('bandpass', 620, .7, rasp); rasp.connect(dGain); const clat = G(.12, dGain), clatF = F('bandpass', 2700, .9, clat);
  for (const [buf, pan] of [[pat, -.25], [pat2, .25]]) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(dGain); const src = L(buf, .5, raspF); for (const [t, f, q, g] of [['lowpass', 72, 3, 2.2], ['bandpass', 128, 2.6, 2], ['bandpass', 285, 2.2, 1.1]]) src.connect(F(t, f, q, G(g, p))); dRates.push(src.playbackRate); }
  const clS = L(PAT.clatter(sr), .5, clatF); const breath = G(.12, dGain), breathF = F('bandpass', 420, .5, breath); L(noiseBuffer(ctx, 'pink'), 1, breathF);
  const eGain = G(0), hum = F('lowpass', 420, .8, G(.5, eGain)), whine = G(.05, eGain), whineF = F('bandpass', 700, 3, whine), eo = [O('sawtooth', 50, hum), O('sawtooth', 50.4, hum), O('triangle', 100, hum), O('sawtooth', 600, whineF), O('triangle', 904, whineF)], brush = G(.03, eGain); L(noiseBuffer(ctx, 'white'), 1, F('bandpass', 1900, 1.2, brush));
  const eMul = [1, 1.009, 2.003, 12.1, 18.17], eF = eo.map(o => P(o.frequency, .5)), wash = G(0), washF = F('bandpass', 300, .5, wash); L(noiseBuffer(ctx, 'pink'), .9, washF);
  const eng = { d: VG(dGain, engLp, .5), e: VG(eGain, engLp, .35), rates: dRates.map(p => P(p, .7)), clat: P(clS.playbackRate, .7), rasp: P(rasp.gain, .4), whine: P(whine.gain, .4), whineF: P(whineF.frequency, .5), lp: P(engLp.frequency, .2), rev: P(engRev.gain, .2), wash: VG(wash, engLp, .6), washF: P(washF.frequency, .6) };

  // ---------- ambience ----------
  const A = {}, white = noiseBuffer(ctx, 'white'), pink = noiseBuffer(ctx, 'pink'), brown = noiseBuffer(ctx, 'brown');
  { const surf = G(0); A.surf = VG(surf, ambience, .25);
    [-.6, .6].forEach((pan, i) => { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(surf); const mod = G(0), vca = G(.05), sw = PAT['swell' + i]();
      const body = F('lowpass', 520, .4, vca), hiss = F('bandpass', 1900, .45, G(.35, vca)), lv = G(.4, p); vca.connect(lv); mod.connect(vca.gain); L(sw, 1, mod); mod.gain.value = .5; L(pink, .8 + i * .1, body, hiss); A['sea' + i] = P(lv.gain, .6); A['seaF' + i] = P(body.frequency, .8);
      const gv = G(.35), gm = G(.5), wl = G(0, p), w1 = F('bandpass', 330 + i * 60, .8, gv), w2 = F('bandpass', 930 + i * 140, 5, G(.35, gv)); gv.connect(wl); L(PAT['gust' + i](), 1.6, gm); gm.connect(gv.gain); L(pink, 1.1 - i * .07, w1, w2); A['wind' + i] = P(wl.gain, .6); A['windF' + i] = P(w2.frequency, 1.5);
    });
    const rg = G(0), rn = G(.3, rg); L(white, 1, F('highpass', 2200, .4, F('lowpass', 7500, .4, rn))); L(pink, .95, F('bandpass', 700, .5, G(.35, rg))); L(PAT.drops(sr), 1, G(.5, rg)); A.rain = VG(rg, surf, .6);
    const deep = G(0); A.deep = VG(deep, ambience, .3); const rum = G(1, deep), rumF = F('lowpass', 105, .8, rum); L(brown, .8, rumF); A.rum = P(rum.gain, .8); const flow = G(.2, deep); L(pink, .5, F('bandpass', 210, .6, flow)); A.flow = P(flow.gain, .6);
    const press = G(0, deep); O('sine', 41, press); O('sine', 58.6, press); A.press = P(press.gain, 1.5); // pressure hum of the hull
    const vent = G(.05, deep); L(pink, 1, F('bandpass', 1250, .6, vent)); }

  // ---------- hydrophone ----------
  const hp = G(0), hPan = ctx.createStereoPanner(); hPan.connect(ambience); hPan.connect(G(.12, seaIn)); const H = { level: VG(hp, hPan, .12), pan: P(hPan.pan, .1), k: {} };
  for (const [kind, blades, sharp, heavy, mods, bands, drone, dg] of [
    ['merchant', 4, 26, .62, [1], [[420, .7, 1.1], [150, 1.2, 1.7], [1100, .8, .35]], 38, .1],
    ['escort', 3, 34, .8, [1, 1.04], [[2300, .7, .8], [4300, .9, .5], [700, .8, .5]], 0, 0],
    ['capital', 4, 16, .8, [1, 1.035, .97], [[210, .7, 1.2], [95, 1, 1.35], [760, .8, .45]], 52, .11]]) {
    const g = G(0), vca = G(0, g), buf = loopBuffer('blades' + kind, 8000, 1, bladePattern(blades, sharp, heavy)), rates = mods.map(m => { const s = L(buf, 1.5 * m); s.connect(G(1 / mods.length, vca.gain)); const p = P(s.playbackRate, .4); return v => p(v * m); });
    for (const [f, q, bg] of bands) L(f < 300 ? brown : pink, 1, F('bandpass', f, q, G(bg * (f > 2000 ? 1.6 : 1), vca))); let tone = null;
    if (drone) { const dgn = G(dg, g), a = O('sawtooth', drone, F('lowpass', 210, .8, dgn)); tone = P(a.frequency, .5); } else { const w = G(.02, g), a = O('triangle', 1150, w); tone = P(a.frequency, .5); }
    H.k[kind] = { g: VG(g, hp, .15), rates, tone, base: drone };
  }

  // ---------- state + control tick ----------
  const S = { engine: { mode: 'off', throttle: 0 }, env: null, hydro: null, tension: 0, vol: 1, muted: false, music: 'off' };
  const outP = P(out.gain, .03); let track = null, trackKind = 'off', creakT = 6, dripT = 9, stingUntil = 0, lastTick = -1, lastTime = ctx.currentTime; const voices = [], lastPlay = {}, lastVar = {};
  const inWater = () => !!S.env && (S.env.view === 'deep' || S.env.view === 'scope' || S.env.depth > 9);

  function control(dt) {
    const e = S.env, sub = inWater(), scope = e?.view === 'scope', sea = e ? clamp(e.seaState, 0, 1) : 0, stress = e ? clamp(e.stress, 0, 1) : 0, depth = e ? clamp(e.depth, 0, 400) : 0, close = e?.view === 'binoculars' ? .75 : 1;
    outP(S.muted ? 0 : S.vol ** 1.5);
    setWorld(sub ? (scope ? 1500 : 850) : 20000); setWorldSea(sub ? .35 : 0); setInsideHull(sub ? .16 : 0);
    // engines
    const th = clamp(S.engine.throttle, 0, 1), di = S.engine.mode === 'diesel', el = S.engine.mode === 'electric';
    eng.d(di ? (.32 + .2 * th) * (sub ? .75 : 1) : 0); const rate = di ? .42 + .78 * th : .3; eng.rates[0](rate); eng.rates[1](rate * 1.013); eng.clat(rate); eng.rasp(.25 + .55 * th);
    eng.e(el ? (.03 + .16 * th ** .7) * (sub ? 1 : .35) : 0); const ef = el ? 34 + 46 * th : 20; eF.forEach((f, i) => f(ef * eMul[i])); eng.whine(.02 + .2 * th * th); eng.whineF(ef * 14); eng.lp(sub ? (el ? 2600 : 650) : 9000); eng.rev(sub ? .22 : 0);
    eng.wash(S.engine.mode === 'off' ? 0 : th * (sub ? .05 : .2)); eng.washF(sub ? 180 : 420 + 300 * th);
    // ambience
    A.surf(e && !sub ? close : 0); A.deep(e && sub ? 1 : 0);
    for (let i = 0; i < 2; i++) { A['sea' + i](.22 + 1.15 * sea); A['seaF' + i](380 + 700 * sea); A['wind' + i](.07 + 1.25 * sea ** 1.5); A['windF' + i]((720 + 520 * sea) * (i ? 1.19 : 1)); }
    A.rain(e ? clamp(e.rain, 0, 1) ** .8 * .42 : 0); A.rum(scope ? .17 + .14 * sea : .18 + Math.min(.1, depth / 1500)); A.flow(.1 + .16 * th + (scope ? .22 * sea : 0)); A.press(clamp((depth - 40) / 220, 0, 1) * .035 + stress * .02);
    // hydrophone
    const h = S.hydro, hl = h ? clamp(h.level, 0, 1) : 0; H.level(hl ** 1.3 * .95);
    if (hl > 0) { const kind = H.k[h.kind] ? h.kind : 'merchant', rps = clamp(h.rpm, 20, 420, 100) / 60; H.pan(clamp(h.pan, -1, 1, 0) * .9); for (const n in H.k) { const k = H.k[n]; k.g(n === kind ? 1 : 0); if (n === kind) { k.rates.forEach(r => r(rps)); k.tone(k.base ? k.base * (.7 + rps * .2) : 700 + rps * 130); } } }
    sweepGates();
    // creaks, rivets, drips
    if (e && sub) {
      creakT -= dt * (.35 + 2.2 * clamp((depth - 30) / 170, 0, 1) + 7 * stress); if (creakT <= 0) { creakT = 8 + rnd() * 14; const x = rnd(), o = { pan: rnd() * 1.6 - .8, gain: .35 + .4 * rnd() + .25 * stress }; play(x < .55 ? '_creak' : x < .85 || stress < .45 ? '_groan' : '_rivet', o); }
      dripT -= dt; if (dripT <= 0) { dripT = 4 + rnd() * 14; play('_drip', { pan: rnd() * 1.4 - .7, gain: .4 + .6 * rnd() }); }
    }
    setDuck(ctx.currentTime < stingUntil ? .12 : 1);
    if (trackKind !== S.music) { track?.stop(); track = null; trackKind = S.music; if (trackKind === 'menu') track = menuTheme(ctx, duck); else if (trackKind === 'tension') track = tensionBed(ctx, duck, rnd); }
    if (track) { track.set?.(S.tension); track.tick(typeof document !== 'undefined' && document.hidden ? 1.6 : .35); }
  }
  function tick() { const t = ctx.currentTime; if (t - lastTick < .045) return; lastTick = t; const dt = Math.min(.5, t - lastTime); lastTime = t; control(dt); }

  // ---------- one-shot voices ----------
  function kill(v, tau = .02) { if (v.dead) return; v.dead = true; v.vol.gain.setTargetAtTime(0, ctx.currentTime, tau); try { v.src.stop(ctx.currentTime + tau * 6); } catch { /* already ended */ } }
  function start(name, s, buf, dist, pan, gain) {
    const now = ctx.currentTime, att = 1 / (1 + (dist / s.ref) ** 1.25), g = gain * att; if (g < .0015) return;
    if (now - (lastPlay[name] ?? -1) < .022) return; let same = 0, oldest = null; for (const v of voices) if (v.name === name && !v.dead) { same++; if (!oldest || v.t < oldest.t) oldest = v; } if (same >= s.max) kill(oldest);
    let live = 0, weak = null; for (const v of voices) if (!v.dead) { live++; if (!weak || v.pri * 2 + v.g < weak.pri * 2 + weak.g) weak = v; } if (live >= MAX_VOICES) { if (weak.pri > s.pri) return; kill(weak); }
    if (voices.length > MAX_VOICES * 2) return; // a burst of dying voices: skip rather than pile up
    lastPlay[name] = now; const src = ctx.createBufferSource(), vol = G(g), p = ctx.createStereoPanner(), nodes = [src, vol, p]; src.buffer = buf; src.playbackRate.value = 1 + (rnd() * 2 - 1) * s.jitter; p.pan.value = clamp(pan, -1, 1, 0); let n = src;
    if (dist > 60) { const lp = F('lowpass', Math.max(260, 17000 / (1 + (dist / (s.ref * 1.1)) ** 1.1)), .4); n.connect(lp); n = lp; nodes.push(lp); }
    n.connect(vol); vol.connect(p); p.connect(buses[s.bus]); const far = 1 + Math.min(1.5, dist / 2500); for (const [amt, to] of [[s.hull, hullIn], [s.sea * far, seaIn]]) if (amt > 0) { const sg = G(amt, to); p.connect(sg); nodes.push(sg); }
    const v = { name, src, vol, g, pri: s.pri, t: now, dead: false }; voices.push(v); src.onended = () => { nodes.forEach(x => x.disconnect()); const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); }; src.start(now + .002);
    if (s.bus === 'sting') stingUntil = now + s.dur * .8;
  }
  function play(name, o) {
    const s = Object.hasOwn(SFX, name) ? SFX[name] : null; if (!s) return; const dist = clamp(o?.dist, 0, 1e5), pan = clamp(o?.pan, -1, 1, 0), gain = clamp(o?.gain, 0, 2, 1); if (gain === 0) return;
    let v = s.variants > 1 ? Math.floor(rnd() * s.variants) : 0; if (s.variants > 1 && v === lastVar[name]) v = (v + 1) % s.variants; lastVar[name] = v;
    const m = banks.get(sr); let b = m?.get(name + '#' + v); if (!(b instanceof AudioBuffer)) { const b0 = m?.get(name + '#0'); if (b0 instanceof AudioBuffer) b = b0; }
    if (b instanceof AudioBuffer) return start(name, s, b, dist, pan, gain);
    const t = performance.now(); loadSound(name, v, sr).then(x => { if (x && performance.now() - t < 500) start(name, s, x, dist, pan, gain); }); // still baking: a little late or not at all
  }
  return { ctx, state: S, tick, play, voices, get track() { return track; }, dispose() { loops.forEach(l => { try { l.stop(); } catch { /* */ } }); out.disconnect(); } };
}

// ---------- public API ----------
export function createAudio() {
  let eng = null, timer = 0, paused = false; const queue = [];
  const st = { engine: { mode: 'off', throttle: 0 }, env: null, hydro: null, tension: 0, vol: .8, muted: false, music: 'off' };
  const envCopy = { view: 'bridge', depth: 0, seaState: 0, rain: 0, stress: 0 }, hydCopy = { level: 0, pan: 0, rpm: 100, kind: 'merchant' };
  const safe = f => (...a) => { try { return f(...a); } catch (e) { if (!safe.warned) { safe.warned = true; console.warn('audio:', e); } } };
  const pump = safe(() => {
    if (!eng || paused || eng.ctx.state !== 'running') return; const now = performance.now();
    while (queue.length) { const q = queue.shift(); if (now - q.t < 600) eng.play(q.name, q.o); } eng.tick();
  });
  const api = {
    get context() { return eng?.ctx || null; }, get engine() { return eng; },
    unlock: safe(() => {
      if (!eng) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
        let ctx; try { ctx = new AC({ latencyHint: 'interactive', sampleRate: RATE }); } catch { ctx = new AC(); } eng = createEngine(ctx); Object.assign(eng.state, st); loadAll(ctx.sampleRate).catch(() => {}); timer = setInterval(pump, 50);
      }
      if (!paused && eng.ctx.state !== 'running') eng.ctx.resume().then(pump, () => {});
    }),
    setMuted: safe(b => { set('muted', !!b); }), setVolume: safe(v => { set('vol', clamp(v, 0, 1, .8)); }),
    setEngine: safe(o => { st.engine.mode = o?.mode || 'off'; st.engine.throttle = clamp(o?.throttle, 0, 1); }),
    setEnvironment: safe(o => { if (!o) return set('env', null); envCopy.view = o.view ?? envCopy.view; for (const k of ['depth', 'seaState', 'rain', 'stress']) if (o[k] !== undefined) envCopy[k] = clamp(o[k], 0, k === 'depth' ? 1000 : 1); set('env', envCopy); }),
    setHydrophone: safe(o => { if (!o) return set('hydro', null); hydCopy.level = clamp(o.level, 0, 1); hydCopy.pan = clamp(o.pan, -1, 1, 0); hydCopy.rpm = clamp(o.rpm, 0, 600, 100); hydCopy.kind = o.kind || 'merchant'; set('hydro', hydCopy); }),
    // first non-zero tension starts the adaptive score (never while the menu theme runs); stopMusic() ends both
    setTension: safe(v => { v = clamp(v, 0, 1); set('tension', v); if (st.music === 'off' && v > 0 && performance.now() - stopped > 1000) set('music', 'tension'); }),
    startMenuMusic: safe(() => { set('music', 'menu'); }), stopMusic: safe(() => { stopped = performance.now(); set('music', 'off'); }),
    play: safe((name, o) => { if (!eng || paused) return; if (eng.ctx.state !== 'running') { if (queue.length < 12) queue.push({ name, o: { ...o }, t: performance.now() }); return; } eng.play(name, o); }),
    update: safe(() => pump()),
    suspend: safe(() => { paused = true; queue.length = 0; eng?.ctx.suspend().catch(() => {}); }), resume: safe(() => { paused = false; if (eng && eng.ctx.state !== 'running') eng.ctx.resume().then(pump, () => {}); }),
    dispose: safe(() => { clearInterval(timer); eng?.dispose(); eng?.ctx.close(); eng = null; }),
  };
  prewarm(); let stopped = -1e9; const set = (k, v) => { st[k] = v; if (eng) { eng.state[k] = v; if (k === 'muted' || k === 'vol') eng.tick(); } };
  return api;
}
