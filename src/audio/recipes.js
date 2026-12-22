// One-shot sound recipes. Every recipe builds a WebAudio graph on ANY BaseAudioContext, so the game bakes them once into
// AudioBuffers through OfflineAudioContext and dev/audio.html measures exactly the same data.
import { stingVictory, stingDefeat } from './music.js';

export const prng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- shared noise (AudioBuffers are context independent, cached per sample rate) ----------
const noiseCache = new Map();
export function noiseBuffer(ctx, type = 'white') {
  const key = type + ctx.sampleRate; let b = noiseCache.get(key); if (b) return b;
  const n = Math.floor(ctx.sampleRate * 5.3), fade = 4096, d = new Float32Array(n + fade), r = prng(type.length * 977 + 13);
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < d.length; i++) {
    const w = r() * 2 - 1;
    if (type === 'pink') { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; }
    else if (type === 'brown') { br = (br + 0.02 * w) / 1.02; d[i] = br * 3.5; }
    else d[i] = w;
  }
  b = new AudioBuffer({ numberOfChannels: 1, length: n, sampleRate: ctx.sampleRate }); const o = b.getChannelData(0); o.set(d.subarray(0, n));
  for (let i = 0; i < fade; i++) { const x = i / fade; o[i] = d[i] * Math.sqrt(x) + d[n + i] * Math.sqrt(1 - x); } // seamless loop
  noiseCache.set(key, b); return b;
}
export function driveCurve(k) { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; }

// ---------- toolkit handed to each recipe ----------
function kit(c, out, rnd) {
  const sr = c.sampleRate, R = (a, b) => a + (b - a) * rnd();
  const env = (p, t, dur, { a = 0.003, hold = 0, g = 1 }) => {
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); if (hold) p.setValueAtTime(g, t + a + hold);
    p.exponentialRampToValueAtTime(g * 0.0008, Math.max(t + dur, t + a + hold + 0.005)); p.linearRampToValueAtTime(0, Math.max(t + dur, t + a + hold + 0.005) + 0.008);
  };
  const sweep = (p, t, dur, f, f2, fs) => { p.setValueAtTime(f, t); if (f2) p.exponentialRampToValueAtTime(f2, t + (fs || dur)); };
  const filt = (type, f, q = 0.7, gain = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
  const gain = (g, to = out) => { const n = c.createGain(); n.gain.value = g; n.connect(to); return n; };
  const k = {
    c, out, rnd, R, filt, gain,
    noise(t, dur, o = {}) {
      const s = c.createBufferSource(); s.buffer = noiseBuffer(c, o.type); s.loop = true;
      const f = filt(o.ft || 'bandpass', o.f || 1000, o.q ?? 0.7), g = c.createGain(); sweep(f.frequency, t, dur, o.f || 1000, o.f2, o.fs); env(g.gain, t, dur, o);
      s.connect(f); let n = f; if (o.steep) { const f3 = filt(f.type, o.f, 0.7); sweep(f3.frequency, t, dur, o.f, o.f2, o.fs); f.connect(f3); n = f3; }
      n.connect(g); g.connect(o.to || out); s.start(t, rnd() * 4); s.stop(t + dur + 0.05); return g;
    },
    tone(t, dur, o = {}) {
      const s = c.createOscillator(); s.type = o.w || 'sine'; sweep(s.frequency, t, dur, o.f, o.f2, o.fs); const g = c.createGain(); env(g.gain, t, dur, o);
      s.connect(g); g.connect(o.to || out); s.start(t); s.stop(t + dur + 0.05); return s;
    },
    // struck metal: inharmonic decaying partials + contact noise
    strike(t, f0, { dur = 1, g = 1, ratios = [1, 1.51, 2.13, 2.76, 3.9, 5.4], hard = 0.5, to } = {}) {
      ratios.forEach((r, i) => k.tone(t, dur / (1 + i * 0.55), { f: f0 * r * R(0.985, 1.015), g: g * Math.pow(0.45 + hard * 0.45, i) * 0.5, a: 0.0015, to }));
      k.noise(t, 0.03, { type: 'white', f: Math.min(f0 * 6, 9000), q: 0.8, g: g * hard, a: 0.001, to });
    },
    drive(amount, g = 1, to = out) { const i = c.createGain(), w = c.createWaveShaper(), o = c.createGain(); w.curve = driveCurve(amount); w.oversample = '2x'; o.gain.value = g; i.connect(w); w.connect(o); o.connect(to); return i; },
    raw(t, data, o = {}) {
      const b = c.createBuffer(1, data.length, sr); b.copyToChannel(data, 0); const s = c.createBufferSource(); s.buffer = b; const g = gain(o.g ?? 1, o.to || out);
      if (o.res) for (const [f, q, rg] of o.res) { const x = filt('bandpass', f, q); s.connect(x); x.connect(gain(rg, g)); } else s.connect(g);
      s.start(t); return g;
    },
    // stick-slip friction: irregular impulse train through ringing resonances = creaking / tearing steel
    stick(t, dur, rate, res, o = {}) {
      const n = Math.floor(sr * dur), d = new Float32Array(n); let p = 0, lfo = rnd() * 6;
      while (p < n) { const x = p / n, r = rate(x) * (1 + 0.25 * Math.sin(lfo + x * 23)) * R(0.8, 1.25), a = Math.sin(Math.PI * Math.min(1, x * 1.02)) * R(0.4, 1), w = Math.max(2, Math.floor(sr * 0.0006));
        for (let i = 0; i < w && p + i < n; i++) d[p + i] += a * (1 - i / w) * (rnd() < 0.5 ? 1 : 0.7); p += Math.max(20, Math.floor(sr / r)); }
      return k.raw(t, d, { ...o, res });
    },
    bubbles(t, dur, count, fa, fb, o = {}) {
      const n = Math.floor(sr * (dur + 0.12)), d = new Float32Array(n);
      for (let j = 0; j < count; j++) { const s = Math.floor((o.early ? rnd() ** 2 : rnd()) * dur * sr), f = fa * Math.pow(fb / fa, rnd()), L = Math.floor(sr * Math.min(0.11, 14 / f + 0.01)), a = R(0.2, 1) * Math.sqrt(fa / f); let ph = 0;
        for (let i = 0; i < L && s + i < n; i++) { const x = i / L; ph += 6.2832 * f * (1 + 0.5 * x * x) / sr; d[s + i] += Math.sin(ph) * a * Math.min(1, i / 60) * Math.exp(-4 * x) * (1 - x); } }
      return k.raw(t, d, o);
    },
    boom(t, { f = 80, f2 = 24, dur = 2, g = 1, crack = 0.5, body = 900, amount = 3 } = {}) {
      const d = k.drive(amount, g);
      k.tone(t, dur, { f, f2, fs: dur * 0.6, a: 0.006, hold: 0.06, g: 0.8, to: d });
      k.noise(t, dur * 0.9, { type: 'brown', ft: 'lowpass', f: body, f2: 70, fs: dur * 0.6, g: 1.1, a: 0.004, hold: 0.05, to: d });
      k.noise(t, dur * 0.22, { type: 'white', ft: 'lowpass', f: body * 6, f2: body * 0.6, g: crack, a: 0.001, to: d });
    },
  };
  return k;
}

// lvl = loudest 50 ms window (dB, sub-weighted) after normalisation; ref = distance (m) of -6 dB; hull/sea = reverb sends; bus: world is muffled when submerged
const S = (dur, lvl, bus, build, o = {}) => ({ dur, lvl, bus, build, ref: 300, hull: 0, sea: 0, jitter: 0.03, max: 3, pri: 1, variants: 1, ...o });
export const SFX = {
  ping_own: S(3.4, -15, 'inside', k => {
    // struck-gong attack, then a pure slightly sinking tone
    k.tone(0.005, 3.2, { f: 1396, f2: 1372, a: 0.004, hold: 0.09, g: 0.8 }); k.tone(0.005, 2.2, { f: 1401, f2: 1380, a: 0.004, g: 0.4 }); k.tone(0.005, 1.1, { f: 2795, a: 0.003, g: 0.16 });
    k.tone(0.005, 0.5, { f: 3870, a: 0.002, g: 0.1 }); k.tone(0.005, 0.7, { f: 698, a: 0.01, g: 0.12 }); k.noise(0.005, 0.03, { f: 3000, g: 0.12, a: 0.001 });
    for (const [t, g] of [[0.42, 0.12], [0.71, 0.08], [1.13, 0.06]]) k.tone(t, 1.2, { f: 1384, f2: 1374, a: 0.06, g });
  }, { sea: 0.55, hull: 0.1, jitter: 0, pri: 3, max: 2 }),
  ping_enemy: S(2.8, -13, 'inside', k => {
    // ASDIC pulse arriving at the hull: hard "tink" of the plating, high tone, ringing frames
    k.strike(0.004, 2230, { dur: 0.35, g: 0.35, hard: 0.7 });
    k.tone(0.004, 2.0, { f: 2310, f2: 2272, a: 0.002, hold: 0.05, g: 0.75 }); k.tone(0.004, 1.3, { f: 2322, f2: 2290, a: 0.002, g: 0.4 }); k.tone(0.004, 0.5, { f: 4630, a: 0.001, g: 0.13 });
    k.tone(0.01, 0.9, { f: 588, a: 0.004, g: 0.16 }); k.tone(0.01, 0.6, { f: 931, a: 0.004, g: 0.12 });
    for (const [t, g] of [[0.19, 0.16], [0.37, 0.1], [0.66, 0.06]]) k.tone(t, 0.9, { f: 2296, f2: 2270, a: 0.02, g });
  }, { hull: 0.5, sea: 0.35, jitter: 0.012, pri: 3, max: 3, ref: 1500 }),
  ping_hit: S(2.4, -20, 'inside', k => {
    // returning echo: soft attack, smeared, a touch lower
    for (let i = 0; i < 5; i++) k.tone(0.01 + i * 0.045, 1.6 - i * 0.12, { f: 1362 * k.R(0.994, 1.006), f2: 1346, a: 0.05, hold: 0.04, g: 0.35 / (1 + i * 0.4) });
    k.tone(0.02, 0.6, { f: 2718, a: 0.03, g: 0.06 }); k.noise(0.01, 1.4, { f: 1350, q: 14, a: 0.08, g: 0.5 });
  }, { sea: 0.7, jitter: 0.008, pri: 2, max: 3 }),
  torpedo_launch: S(3.6, -13, 'inside', k => {
    const d = k.drive(2.2, 0.8);
    k.strike(0.004, 210, { dur: 0.25, g: 0.6, hard: 0.6, to: d }); k.tone(0.03, 0.6, { f: 95, f2: 38, a: 0.004, g: 1, to: d });
    k.noise(0.04, 1.5, { f: 3800, f2: 420, q: 0.7, a: 0.03, hold: 0.18, g: 0.9, to: d }); k.noise(0.04, 0.8, { ft: 'highpass', f: 3500, a: 0.02, hold: 0.1, g: 0.22 });
    k.noise(0.05, 2.2, { type: 'brown', ft: 'lowpass', f: 160, f2: 70, a: 0.05, hold: 0.4, g: 1.5, to: d }); k.bubbles(0.35, 1.8, 90, 180, 1100, { g: 0.35, early: true });
    // torpedo motor running away
    const lp = k.filt('lowpass', 1600, 0.8); lp.frequency.setValueAtTime(1800, 0.3); lp.frequency.exponentialRampToValueAtTime(260, 3.4); lp.connect(k.out);
    k.tone(0.35, 3.1, { w: 'sawtooth', f: 90, f2: 205, fs: 0.9, a: 0.4, hold: 0.7, g: 0.2, to: lp }); k.tone(0.35, 3.1, { w: 'square', f: 181, f2: 412, fs: 0.9, a: 0.4, hold: 0.6, g: 0.07, to: lp });
  }, { hull: 0.35, sea: 0.12, pri: 3, max: 4 }),
  torpedo_hit: S(6.2, -8.5, 'world', k => {
    k.noise(0.003, 0.05, { ft: 'highpass', f: 1500, g: 0.35, a: 0.001 }); k.boom(0.13, { f: 88, f2: 23, dur: 3.2, g: 0.95, crack: 0.7, body: 1100, amount: 3.5 }); k.boom(0.62, { f: 60, f2: 26, dur: 2.2, g: 0.4, crack: 0.2, body: 600 });
    k.noise(0.3, 3.6, { type: 'pink', ft: 'lowpass', f: 2600, f2: 350, a: 0.5, hold: 0.5, g: 0.35 });
    k.stick(0.9, 2.1, x => 60 + 230 * Math.sin(Math.PI * x) + 60 * x, [[430, 14, 2.2], [710, 18, 2], [1130, 20, 1.4], [1890, 22, 0.8]], { g: 1.5 });
    k.stick(2.3, 2.2, x => 130 - 80 * x, [[240, 12, 2.4], [520, 16, 1.8], [980, 20, 1]], { g: 1.2 });
    for (let i = 0; i < 9; i++) k.strike(k.R(1, 3.6), k.R(160, 900), { dur: k.R(0.2, 0.7), g: k.R(0.04, 0.14), hard: 0.6 });
  }, { sea: 0.3, ref: 1300, variants: 2, pri: 4 }),
  explosion: S(4, -10, 'world', k => {
    k.boom(0.004, { f: 105, f2: 28, dur: 2.4, g: 0.95, crack: 0.9, body: 1500, amount: 3 }); k.noise(0.1, 3.2, { type: 'pink', ft: 'lowpass', f: 1800, f2: 160, a: 0.12, hold: 0.2, g: 0.4 });
    for (let i = 0; i < 12; i++) k.noise(k.R(0.25, 2.2), k.R(0.03, 0.12), { f: k.R(500, 2600), q: 1.5, g: k.R(0.05, 0.18), a: 0.002 });
  }, { sea: 0.25, ref: 900, variants: 2, max: 4, pri: 3, jitter: 0.06 }),
  ship_breakup: S(9, -14, 'world', k => {
    const lp = k.filt('highshelf', 330, 0.7, 11); lp.connect(k.out);
    k.stick(0, 3.2, x => 22 + 50 * x, [[118, 10, 3], [236, 16, 2.4], [395, 20, 1.6], [820, 24, 0.7]], { g: 1, to: lp }); k.stick(2.4, 3.6, x => 95 - 60 * x + 40 * Math.sin(x * 9), [[92, 9, 3], [187, 14, 2.6], [610, 22, 1.2], [1040, 24, 0.7]], { g: 1.1, to: lp });
    k.stick(5.2, 3.4, x => 30 + 26 * Math.sin(x * 6), [[74, 8, 3], [151, 13, 2.6], [333, 18, 1.4]], { g: 1, to: lp });
    for (const t of [0.7, 2.1, 3.3, 4.9, 6.4]) { k.boom(t + k.R(-0.2, 0.2), { f: 70, f2: 30, dur: 1.3, g: k.R(0.25, 0.5), crack: 0.12, body: 420 }); k.strike(t, k.R(85, 170), { dur: 1.4, g: 0.25, hard: 0.4 }); }
    k.noise(0.2, 8.4, { type: 'brown', ft: 'lowpass', f: 240, a: 1.5, hold: 4.5, g: 0.35 }); k.bubbles(1, 7.2, 420, 110, 900, { g: 0.3 });
  }, { sea: 0.4, ref: 1200, max: 2, pri: 3 }),
  gun_own: S(2.2, -9, 'world', k => {
    k.boom(0.003, { f: 150, f2: 42, dur: 0.85, g: 1, crack: 1.3, body: 3000, amount: 4 }); k.noise(0.003, 0.018, { ft: 'highpass', f: 2500, g: 1, a: 0.0005 }); k.noise(0.05, 1.5, { type: 'pink', ft: 'lowpass', f: 1500, f2: 200, a: 0.03, g: 0.3 });
    k.strike(0.55, 420, { dur: 0.25, g: 0.14, hard: 0.7 }); k.strike(0.74, 1180, { dur: 0.5, g: 0.1, hard: 0.5, ratios: [1, 2.7, 5.1] }); k.strike(0.93, 1210, { dur: 0.3, g: 0.05, ratios: [1, 2.7, 5.1] }); // breech + brass case
  }, { sea: 0.22, ref: 600, pri: 3, max: 3 }),
  gun_enemy: S(2.4, -11, 'world', k => {
    k.boom(0.004, { f: 98, f2: 36, dur: 1.2, g: 0.95, crack: 0.8, body: 1700 }); k.boom(k.R(0.09, 0.16), { f: 80, f2: 32, dur: 1.2, g: 0.5, crack: 0.2, body: 600 }); k.noise(0.1, 2, { type: 'pink', ft: 'lowpass', f: 1100, f2: 150, a: 0.1, g: 0.45 });
  }, { sea: 0.35, ref: 1100, variants: 2, max: 5, pri: 2, jitter: 0.08 }),
  shell_whistle: S(1.9, -20, 'world', k => { k.tone(0, 1.75, { f: 1900, f2: 720, a: 0.9, hold: 0.6, g: 0.4 }); k.tone(0, 1.75, { w: 'triangle', f: 1925, f2: 727, a: 0.9, hold: 0.6, g: 0.25 }); k.noise(0, 1.75, { f: 2400, f2: 800, q: 5, a: 1, hold: 0.55, g: 0.9 }); }, { ref: 250, max: 3, jitter: 0.1, pri: 2 }),
  shell_splash: S(2.8, -13, 'world', k => {
    k.noise(0.002, 0.13, { f: 2600, f2: 900, q: 6, a: 0.05, g: 0.6 }); k.tone(0.002, 0.13, { f: 1500, f2: 620, a: 0.05, g: 0.15 }); // last instant of the incoming whistle
    k.boom(0.12, { f: 120, f2: 40, dur: 0.7, g: 0.75, crack: 0.5, body: 1200 }); k.noise(0.13, 1.3, { f: 1100, f2: 2100, q: 0.4, a: 0.05, hold: 0.12, g: 0.85 });
    k.noise(0.7, 1.9, { type: 'pink', ft: 'highpass', f: 900, a: 0.5, hold: 0.1, g: 0.45 }); k.bubbles(0.6, 1.6, 110, 500, 2600, { g: 0.12 }); // spray falling back
  }, { sea: 0.12, ref: 260, variants: 2, max: 5, pri: 2, jitter: 0.08 }),
  shell_hit: S(3, -9.5, 'world', k => {
    k.boom(0.003, { f: 135, f2: 36, dur: 1.2, g: 0.95, crack: 1.1, body: 2200, amount: 4 }); k.strike(0.004, 310, { dur: 1.3, g: 0.6, hard: 0.8 }); k.strike(0.02, 173, { dur: 1.6, g: 0.45, hard: 0.5 });
    for (let i = 0; i < 14; i++) k.strike(k.R(0.15, 1.7), k.R(500, 2600), { dur: k.R(0.08, 0.35), g: k.R(0.03, 0.13), hard: 0.7, ratios: [1, 1.7, 2.9] });
  }, { sea: 0.2, hull: 0.08, ref: 700, variants: 2, max: 4, pri: 3 }),
  depth_charge_splash: S(2, -18, 'world', k => {
    k.noise(0.003, 0.5, { f: 900, f2: 1700, q: 0.5, g: 0.6 }); k.tone(0.01, 0.22, { f: 170, f2: 62, g: 0.9 }); k.tone(0.16, 0.2, { f: 105, f2: 240, a: 0.02, g: 0.5 }); k.bubbles(0.15, 1.6, 110, 160, 900, { g: 0.5, early: true });
  }, { sea: 0.3, ref: 350, variants: 2, max: 5, jitter: 0.12 }),
  depth_charge_far: S(4.5, -13, 'inside', k => {
    k.noise(0.004, 0.02, { f: 1900, q: 1.5, g: 0.35, a: 0.001 }); // detonator click travels ahead of the boom
    const lp = k.filt('lowpass', 520, 0.6); lp.connect(k.out); const o = k.gain(1, lp), d = k.drive(2.5, 0.9, o);
    k.tone(0.11, 2.3, { f: 74, f2: 27, fs: 1.2, a: 0.012, hold: 0.08, g: 0.8, to: d }); k.noise(0.11, 3.6, { type: 'brown', ft: 'lowpass', f: 420, f2: 60, a: 0.01, hold: 0.1, g: 1.2, to: d }); k.noise(0.4, 3.4, { type: 'pink', f: 260, f2: 130, q: 0.6, a: 0.5, g: 0.5, to: o });
    for (let i = 0; i < 4; i++) k.strike(k.R(0.3, 1.4), k.R(700, 1700), { dur: 0.12, g: 0.018, ratios: [1, 1.6] });
  }, { hull: 0.2, sea: 0.35, ref: 700, variants: 2, max: 5, pri: 3, jitter: 0.1 }),
  depth_charge_near: S(5, -6.5, 'inside', k => {
    k.noise(0.003, 0.014, { ft: 'highpass', f: 2200, g: 0.8, a: 0.0005 }); k.strike(0.004, 1500, { dur: 0.08, g: 0.3, hard: 0.8 }); // the famous "click"
    k.boom(0.085, { f: 98, f2: 22, dur: 2.4, g: 1, crack: 0.8, body: 1500, amount: 4.5 }); k.strike(0.09, 88, { dur: 2, g: 0.5, hard: 0.7 }); k.strike(0.1, 143, { dur: 1.5, g: 0.35, hard: 0.6 });
    k.noise(0.28, 3, { type: 'pink', f: 380, f2: 1300, fs: 1.1, q: 0.5, a: 0.4, hold: 0.45, g: 1.1 }); k.bubbles(0.8, 3.2, 170, 120, 900, { g: 0.22, early: true }); // water rushing back
    for (let i = 0; i < 34; i++) { const t = 0.12 + k.rnd() ** 1.7 * 2.3; k.strike(t, k.R(380, 3200), { dur: k.R(0.05, 0.3), g: k.R(0.05, 0.2) * (1 - t / 3.4), hard: 0.8, ratios: [1, 1.47, 2.6, 4.1] }); } // loose gear
    for (let i = 0; i < 12; i++) k.strike(k.R(0.2, 1.4), k.R(3400, 6500), { dur: k.R(0.05, 0.22), g: 0.05, hard: 0.6, ratios: [1, 1.3, 1.9] }); // glass
    const r = k.gain(0.5); for (let i = 0; i < 24; i++) k.noise(0.2 + i * 0.043 + k.R(0, 0.008), 0.03, { f: 1700, q: 4, g: 0.5 * (1 - i / 26), a: 0.001, to: r }); // shaking rattle
  }, { hull: 0.3, sea: 0.2, ref: 160, variants: 3, max: 4, pri: 5, jitter: 0.05 }),
  hull_hit: S(3, -10, 'inside', k => {
    k.boom(0.003, { f: 120, f2: 40, dur: 0.6, g: 0.8, crack: 0.6, body: 1300 }); k.strike(0.003, 97, { dur: 2.6, g: 0.8, hard: 0.8 }); k.strike(0.006, 221, { dur: 1.8, g: 0.5, hard: 0.6 });
    k.stick(0.25, 1.3, x => 140 - 100 * x, [[270, 14, 2], [610, 18, 1.4], [1250, 22, 0.8]], { g: 0.5 });
  }, { hull: 0.5, ref: 400, variants: 2, max: 3, pri: 4 }),
  alarm_dive: S(3.7, -14, 'inside', k => {
    const d = k.drive(3, 0.5), sum = k.gain(1);
    for (const [f, q, g] of [[620, 2.5, 1.1], [1250, 3, 1], [2300, 4, 0.6]]) { const b = k.filt('bandpass', f, q); d.connect(b); b.connect(k.gain(g, sum)); }
    for (const t of [0.01, 1.85]) { // aa-OOO-gah: motor spins up, howls, runs down
      for (const [w, m, g] of [['sawtooth', 1, 0.6], ['square', 1.006, 0.35]]) {
        const s = k.c.createOscillator(), e = k.c.createGain(), p = s.frequency; s.type = w; p.setValueAtTime(120 * m, t); p.exponentialRampToValueAtTime(262 * m, t + 0.16); p.setValueAtTime(262 * m, t + 0.26); p.exponentialRampToValueAtTime(455 * m, t + 0.36); p.linearRampToValueAtTime(470 * m, t + 1.0); p.exponentialRampToValueAtTime(215 * m, t + 1.22); p.exponentialRampToValueAtTime(130 * m, t + 1.6);
        const a = e.gain; a.setValueAtTime(0, t); a.linearRampToValueAtTime(g * 0.7, t + 0.05); a.setValueAtTime(g * 0.7, t + 0.25); a.linearRampToValueAtTime(g, t + 0.38); a.setValueAtTime(g, t + 1.02); a.linearRampToValueAtTime(g * 0.6, t + 1.25); a.linearRampToValueAtTime(0, t + 1.6);
        s.connect(e); e.connect(d); s.start(t); s.stop(t + 1.65);
      }
      k.noise(t, 1.5, { f: 1400, q: 1, a: 0.1, hold: 0.9, g: 0.12, to: d });
    }
  }, { hull: 0.22, jitter: 0, max: 1, pri: 4 }),
  surface_blow: S(5, -16, 'inside', k => {
    k.strike(0.004, 640, { dur: 0.2, g: 0.35, hard: 0.6 }); k.noise(0.03, 4.4, { f: 4200, f2: 2300, q: 0.5, a: 0.08, hold: 2.1, g: 0.55 }); k.noise(0.05, 4.4, { type: 'pink', f: 700, f2: 420, q: 0.7, a: 0.35, hold: 2, g: 0.7 });
    k.noise(0.1, 4.7, { type: 'brown', ft: 'lowpass', f: 130, a: 0.8, hold: 2, g: 1.6 }); k.bubbles(0.4, 4.1, 520, 110, 800, { g: 0.42 });
  }, { hull: 0.3, max: 1, pri: 3 }),
  telegraph: S(2.2, -20, 'inside', k => {
    for (let i = 0; i < 5; i++) k.noise(0.004 + i * 0.045, 0.018, { f: 1700 + i * 90, q: 3, g: 0.45, a: 0.001 }); // lever over the detents
    for (const [t, g] of [[0.27, 1], [0.47, 0.8]]) { [[1, 0.6, 1.4], [2.002, 0.35, 0.9], [2.997, 0.3, 0.7], [4.17, 0.16, 0.4], [5.43, 0.1, 0.25]].forEach(([r, a, d]) => k.tone(t, d, { f: 1046 * r, a: 0.001, g: a * g })); k.tone(t, 1.4, { f: 1049.5, a: 0.001, g: 0.35 * g }); k.noise(t, 0.012, { f: 5000, g: 0.4 * g, a: 0.0005 }); }
  }, { hull: 0.25, jitter: 0.008, max: 2 }),
  periscope_motor: S(2, -25, 'inside', k => {
    const lp = k.filt('lowpass', 1500, 0.7); lp.connect(k.out); k.strike(0.003, 260, { dur: 0.12, g: 0.3 });
    k.tone(0.03, 1.8, { w: 'sawtooth', f: 62, f2: 148, fs: 0.3, a: 0.06, hold: 1.4, g: 0.4, to: lp }); k.tone(0.03, 1.8, { w: 'triangle', f: 370, f2: 888, fs: 0.3, a: 0.08, hold: 1.4, g: 0.22, to: lp }); k.noise(0.05, 1.75, { f: 1900, q: 0.8, a: 0.2, hold: 1.2, g: 0.14 });
    k.strike(1.72, 190, { dur: 0.22, g: 0.5, hard: 0.6 });
  }, { hull: 0.2, max: 1 }),
  tube_ready: S(1.5, -20, 'inside', k => { k.strike(0.003, 175, { dur: 0.3, g: 0.8, hard: 0.6 }); k.strike(0.19, 240, { dur: 0.35, g: 0.7, hard: 0.7 }); k.noise(0.22, 0.4, { ft: 'highpass', f: 2800, a: 0.02, g: 0.18 }); [1, 2.76, 5.4].forEach((r, i) => k.tone(0.5, 0.9 / (i + 1), { f: 1568 * r, a: 0.001, g: 0.28 / (i * 1.6 + 1) })); }, { hull: 0.3, max: 2, jitter: 0.02 }),
  click: S(0.08, -27, 'ui', k => { k.noise(0.001, 0.022, { f: 2300, q: 1.6, g: 0.8, a: 0.0006 }); k.tone(0.001, 0.04, { f: 420, f2: 210, g: 0.4, a: 0.001 }); k.noise(0.034, 0.018, { f: 3300, q: 2, g: 0.35, a: 0.0006 }); }, { max: 3, pri: 0 }),
  message: S(0.6, -25, 'ui', k => { const b = k.filt('bandpass', 820, 1.4); b.connect(k.out); for (const [t, d] of [[0.005, 0.06], [0.12, 0.06], [0.235, 0.2]]) { k.tone(t, d + 0.05, { w: 'triangle', f: 820, a: 0.006, hold: d - 0.01, g: 0.7, to: b }); k.noise(t, 0.012, { f: 2400, g: 0.12, a: 0.001 }); } k.noise(0.003, 0.5, { f: 1500, q: 0.6, a: 0.03, hold: 0.35, g: 0.02 }); }, { hull: 0.1, jitter: 0, max: 2, pri: 0 }),
  dud: S(1.8, -16, 'inside', k => { k.tone(0.003, 0.25, { f: 115, f2: 52, g: 0.9 }); k.strike(0.003, 268, { dur: 1.1, g: 0.6, hard: 0.5 }); k.strike(0.13, 205, { dur: 0.6, g: 0.25, hard: 0.4 }); k.stick(0.25, 0.8, x => 90 - 60 * x, [[430, 16, 1.6], [870, 20, 1]], { g: 0.5 }); }, { sea: 0.35, ref: 900, max: 2, pri: 3 }),
  star_shell: S(4.2, -20, 'world', k => { k.boom(0.003, { f: 160, f2: 70, dur: 0.45, g: 0.7, crack: 0.5, body: 1600 }); k.noise(0.15, 3.9, { f: 3400, q: 0.6, a: 0.4, hold: 1.6, g: 0.4 }); for (let i = 0; i < 90; i++) k.noise(k.R(0.2, 3.6), k.R(0.006, 0.02), { f: k.R(2500, 6500), q: 1.2, a: 0.0008, g: k.R(0.1, 0.55) }); }, { sea: 0.3, ref: 900, max: 3 }),
  ship_horn: S(4, -15, 'world', k => {
    const lp = k.filt('lowpass', 950, 0.8), pk = k.filt('peaking', 420, 1.2, 7); lp.connect(pk); pk.connect(k.out);
    for (const [f, g] of [[116.5, 0.5], [117.1, 0.3], [174.6, 0.3], [233.4, 0.16]]) k.tone(0.01, 3.7, { w: 'sawtooth', f: f * 0.94, f2: f, fs: 0.22, a: 0.16, hold: 2.5, g, to: lp }); k.noise(0.01, 3.6, { type: 'pink', f: 900, q: 0.5, a: 0.05, hold: 2.5, g: 0.16 });
  }, { sea: 0.5, ref: 1400, max: 2, jitter: 0.05, variants: 1 }),
  victory: S(9, -15, 'sting', k => stingVictory(k.c, k.out), { jitter: 0, max: 1, pri: 6, sea: 0.12 }),
  defeat: S(9.5, -16, 'sting', k => stingDefeat(k.c, k.out), { jitter: 0, max: 1, pri: 6, sea: 0.25 }),
  // internal ambience details
  _creak: S(1.8, -22, 'inside', k => { const a = k.R(14, 30), b = k.R(35, 80), f = k.R(0.75, 1.3); k.stick(0, 1.7, x => a + (b - a) * Math.sin(x * 3), [[310 * f, 16, 2], [540 * f, 22, 1.7], [910 * f, 26, 1.1], [1620 * f, 26, 0.45]], { g: 1 }); }, { hull: 0.6, sea: 0.15, variants: 4, max: 2, pri: 0, jitter: 0.15 }),
  _groan: S(4, -20, 'inside', k => { const f = k.R(0.8, 1.2); k.stick(0, 3.8, x => 20 + 38 * Math.sin(x * 3.1) ** 2, [[86 * f, 12, 3], [139 * f, 16, 2.6], [247 * f, 22, 2.8], [430 * f, 26, 2]], { g: 1 }); k.tone(0.2, 3.4, { w: 'triangle', f: 92 * f, f2: 71 * f, a: 1.2, hold: 0.7, g: 0.12 }); }, { hull: 0.6, sea: 0.4, variants: 3, max: 1, pri: 0, jitter: 0.12 }),
  _rivet: S(0.9, -18, 'inside', k => { k.strike(0.003, 740, { dur: 0.6, g: 0.8, hard: 0.9 }); k.tone(0.003, 0.12, { f: 190, f2: 80, g: 0.7 }); }, { hull: 0.6, variants: 2, max: 2, pri: 0, jitter: 0.2 }),
  _drip: S(0.3, -36, 'inside', k => { k.tone(0.003, 0.09, { f: 900, f2: 1750, a: 0.002, g: 0.7 }); k.tone(0.06, 0.05, { f: 1500, f2: 2300, a: 0.002, g: 0.3 }); }, { hull: 0.7, max: 2, pri: 0, jitter: 0.25 }),
};

// loudest 50 ms window after a gentle 100 Hz high-pass (sub bass counts less for the ear)
export function loudness(d, sr) {
  const a = Math.exp(-6.2832 * 100 / sr), w = Math.floor(sr * 0.05); let lp = 0, e = 0, m = 0, n = 0;
  for (let i = 0; i < d.length; i++) { lp = d[i] + (lp - d[i]) * a; const x = d[i] - lp * 0.75; e += x * x; if (++n === w) { m = Math.max(m, e / w); e = 0; n = 0; } }
  return Math.sqrt(m);
}

export async function bake(name, variant = 0, sampleRate = 48000) {
  const s = SFX[name], n = Math.ceil(s.dur * sampleRate), c = new OfflineAudioContext(1, n, sampleRate);
  let seed = 7 + variant * 101; for (const ch of name) seed = seed * 31 + ch.charCodeAt(0) | 0;
  s.build(kit(c, c.destination, prng(seed)));
  const b = await c.startRendering(), d = b.getChannelData(0); let mean = 0, peak = 0; for (let i = 0; i < n; i++) { if (!Number.isFinite(d[i])) d[i] = 0; mean += d[i]; } mean /= n;
  for (let i = 0; i < n; i++) { d[i] -= mean; }
  const fo = Math.min(n, Math.floor(sampleRate * Math.min(0.25, s.dur * 0.15))); for (let i = 0; i < fo; i++) d[n - 1 - i] *= i / fo; for (let i = 0; i < 48; i++) d[i] *= i / 48;
  const g0 = 10 ** (s.lvl / 20) / Math.max(1e-5, loudness(d, sampleRate)); for (let i = 0; i < n; i++) { const x = d[i] * g0, a = Math.abs(x); d[i] = a > 0.6 ? Math.sign(x) * (0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)) : x; } // soft knee keeps every buffer < 0.96
  return b;
}
