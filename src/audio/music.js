// Original score, synthesised: menu theme (D minor, slow lament), adaptive tension bed, victory / defeat stings.
// Instruments take any BaseAudioContext; every note disconnects itself when it ends.
const hz = m => 440 * 2 ** ((m - 69) / 12);
const end = (src, ...nodes) => { src.onended = () => nodes.forEach(n => n.disconnect()); };
const shape = (p, t, a, dur, r, g, sus = 1) => { p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); p.linearRampToValueAtTime(g * sus, t + Math.max(a + 0.01, dur)); p.linearRampToValueAtTime(0, t + Math.max(a + 0.01, dur) + r); };

export function strings(c, out, t, m, dur, g, { a = 0.9, r = 1.4, cut = 900, cut2 = 0, detune = 7 } = {}) {
  const f = c.createBiquadFilter(), e = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.setValueAtTime(cut * 0.5, t); f.frequency.linearRampToValueAtTime(cut, t + a); if (cut2) f.frequency.linearRampToValueAtTime(cut2, t + dur);
  shape(e.gain, t, a, dur, r, g * 0.33, 0.85); f.connect(e); e.connect(out); const n = [f, e]; let last;
  for (const d of [-detune, 1, detune * 1.1]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + r + 0.05); n.push(o); last = o; }
  end(last, ...n);
}
// lone cello-like voice with delayed vibrato and body resonances
export function cello(c, out, t, m, dur, g, bright = 1500) {
  const o = c.createOscillator(), o2 = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), f = c.createBiquadFilter(), p1 = c.createBiquadFilter(), p2 = c.createBiquadFilter(), e = c.createGain();
  o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.setValueAtTime(hz(m) * 0.988, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.09); o2.frequency.value = hz(m);
  v.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(0, t + 0.25); vg.gain.linearRampToValueAtTime(13, t + 0.8); v.connect(vg); vg.connect(o.detune); vg.connect(o2.detune);
  f.type = 'lowpass'; f.frequency.value = bright; f.Q.value = 0.3; p1.type = p2.type = 'peaking'; p1.frequency.value = 290; p1.gain.value = 5; p1.Q.value = 1.3; p2.frequency.value = 780; p2.gain.value = 4; p2.Q.value = 2;
  shape(e.gain, t, 0.16, dur, 0.4, g, 0.75); o.connect(f); o2.connect(f); f.connect(p1); p1.connect(p2); p2.connect(e); e.connect(out);
  for (const x of [o, o2, v]) { x.start(t); x.stop(t + dur + 0.45); } end(o, o, o2, v, vg, f, p1, p2, e);
}
export function horn(c, out, t, m, dur, g, bright = 1100) {
  const f = c.createBiquadFilter(), e = c.createGain(), n = [f, e]; let last; f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(220, t); f.frequency.linearRampToValueAtTime(bright, t + 0.13); f.frequency.linearRampToValueAtTime(bright * 0.55, t + dur);
  shape(e.gain, t, 0.07, dur, 0.35, g * 0.6, 0.7); for (const d of [-4, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.4); n.push(o); last = o; } f.connect(e); e.connect(out); end(last, ...n);
}
export function pluck(c, out, t, m, g, dur = 2.2) {
  const e = c.createGain(), a = c.createOscillator(), b = c.createOscillator(), bg = c.createGain(); a.type = 'triangle'; a.frequency.value = hz(m); b.frequency.value = hz(m) * 2.003; bg.gain.setValueAtTime(0.4, t); bg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.35);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.006); e.gain.exponentialRampToValueAtTime(g * 0.001, t + dur); a.connect(e); b.connect(bg); bg.connect(e); e.connect(out); for (const x of [a, b]) { x.start(t); x.stop(t + dur + 0.02); } end(a, a, b, bg, e);
}
export function drum(c, out, t, f, f2, dur, g) {
  const o = c.createOscillator(), h = c.createOscillator(), hg = c.createGain(), e = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.4); h.type = 'triangle'; h.frequency.setValueAtTime(f * 2.3, t); h.frequency.exponentialRampToValueAtTime(f2 * 2, t + dur * 0.3); hg.gain.value = 0.3;
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.007); e.gain.exponentialRampToValueAtTime(g * 0.001, t + dur); o.connect(e); h.connect(hg); hg.connect(e); e.connect(out); for (const x of [o, h]) { x.start(t); x.stop(t + dur + 0.02); } end(o, o, h, hg, e);
}
const heart = (c, out, t, g) => { drum(c, out, t, 96, 52, 0.22, g); drum(c, out, t + 0.21, 80, 46, 0.28, g * 0.65); };

// ---------- stings ----------
export function stingVictory(c, out) {
  const q = 0.42, T = i => 0.03 + i * q;
  [[0, 62, 1], [1, 62, 0.5], [1.5, 64, 0.5], [2, 66, 1.4], [3.5, 69, 0.5], [4, 74, 3], [7, 73, 1], [8, 74, 7]].forEach(([b, m, d]) => { horn(c, out, T(b), m, d * q, 0.34, 1900); horn(c, out, T(b), m - 12, d * q, 0.2, 1100); });
  [[0, [50, 57, 62], 4], [4, [43, 59, 62, 67], 3], [7, [45, 57, 61, 64], 1], [8, [38, 50, 57, 66, 69], 8]].forEach(([b, ch, d]) => ch.forEach(m => strings(c, out, T(b), m, d * q, 0.17, { a: 0.12, r: 0.9, cut: 1700 })));
  for (const [b, g] of [[0, 0.5], [2, 0.35], [4, 0.6], [6, 0.3], [7, 0.4], [7.5, 0.4], [8, 0.75]]) drum(c, out, T(b), 110, 58, 0.7, g);
}
export function stingDefeat(c, out) {
  [[0, 69, 1], [1, 68, 1], [2, 65, 1.6], [3.8, 64, 0.9], [4.8, 62, 3.4]].forEach(([t, m, d]) => cello(c, out, 0.05 + t, m - 12, d, 0.3, 1200));
  [[0, [38, 45, 53]], [2, [34, 46, 53]], [3.8, [33, 45, 52, 55]]].forEach(([t, ch], i) => ch.forEach(m => strings(c, out, 0.05 + t, m, i ? 1.7 : 1.9, 0.18, { a: 0.35, r: 0.8, cut: 600 })));
  [26, 38, 45, 50, 53].forEach(m => strings(c, out, 4.85, m, 2.6, 0.18, { a: 0.4, r: 1.9, cut: 620, cut2: 160 }));
  for (const [t, g] of [[0.03, 0.8], [2.05, 0.5], [4.85, 0.9], [6.4, 0.4], [7.3, 0.25]]) drum(c, out, t, 70, 33, 1.3, g);
}

// ---------- sequencers: each returns {out, tick(horizon), stop()} ----------
const MEL = [[[62, 1.5], [64, .5], [65, 2]], [[65, 1], [67, .5], [65, .5], [62, 2]], [[58, 1], [62, 1], [67, 1.5], [65, .5]], [[64, 3], [0, 1]], [[65, 1.5], [67, .5], [69, 2]], [[72, 1.5], [70, .5], [69, 2]], [[70, 1], [69, 1], [67, 1], [62, 1]], [[64, 1], [61, 1], [64, 2]],
  [[74, 2.5], [72, .5], [70, 1]], [[72, 1.5], [70, .5], [67, 2]], [[69, 1.5], [67, .5], [64, 2]], [[65, 1], [64, 1], [62, 2]], [[67, 1.5], [69, .5], [70, 1], [74, 1]], [[69, 3], [65, 1]], [[64, 1.5], [65, .5], [64, 1], [61, 1]], [[62, 3.5], [0, .5]]];
const CH = [[38, 57, 62, 65], [34, 58, 62, 65], [43, 58, 62, 67], [45, 57, 61, 64], [38, 57, 62, 65], [41, 57, 60, 65], [43, 58, 62, 67], [45, 57, 61, 64], [34, 58, 62, 65], [36, 60, 64, 67], [45, 57, 60, 64], [38, 57, 62, 65], [43, 58, 62, 67], [45, 57, 62, 65], [45, 55, 61, 64], [38, 57, 62, 65]];

export function menuTheme(c, dest) {
  const out = c.createGain(), beat = 60 / 58, bar = beat * 4; out.gain.setValueAtTime(0, c.currentTime); out.gain.linearRampToValueAtTime(0.6, c.currentTime + 1.5); out.connect(dest);
  let i = -2, next = c.currentTime + 0.1;
  const playBar = (t, n) => {
    if (n < 0) { strings(c, out, t, 38, bar, 0.2, { a: 1.6, cut: 260 }); if (n === -1) strings(c, out, t, 45, bar, 0.14, { a: 1.6, cut: 380 }); return; }
    const b = n % 16, pass = Math.floor(n / 16) % 3, ch = CH[b]; // pass 0 cello, 1 harp + high strings, 2 cello + horn echo
    strings(c, out, t, ch[0], bar * 0.96, 0.23, { a: 0.5, r: 1, cut: 420 }); for (let k = 1; k < 4; k++) strings(c, out, t, ch[k], bar * 0.94, 0.095, { a: 1.1, r: 1.3, cut: pass === 1 ? 1300 : 850 });
    let p = 0; for (const [m, d] of MEL[b]) { if (m) { if (pass === 1) strings(c, out, t + p * beat, m + 12, d * beat * 0.95, 0.1, { a: 0.35, r: 0.6, cut: 2200, detune: 5 }); else cello(c, out, t + p * beat, m - (pass === 0 ? 0 : 12), d * beat * 0.93, 0.2, 1500); if (pass === 2 && d >= 2) horn(c, out, t + (p + 1) * beat, m, beat * 1.2, 0.07, 700); } p += d; }
    if (pass) for (let k = 0; k < 8; k++) pluck(c, out, t + k * beat / 2, [ch[1], ch[2], ch[3], ch[2] + 12, ch[3], ch[2], ch[1], ch[2]][k], k ? 0.045 : 0.07);
    if (b % 4 === 0) drum(c, out, t, 64, 36, 1.6, 0.22); if (b % 8 === 7) { pluck(c, out, t + beat * 2, 93, 0.022, 3.5); pluck(c, out, t + beat * 2, 93.08, 0.014, 3.5); } // distant sonar
  };
  return { out, tick(h) { if (next < c.currentTime) next = c.currentTime + 0.05; while (next < c.currentTime + h) { playBar(next, i++); next += bar; } }, stop() { fadeOut(c, out, 1.6); } };
}
function fadeOut(c, out, s) { const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, s / 5); setTimeout(() => out.disconnect(), s * 1000 + 300); }

const PADS = [[62, 63, 69], [57, 58, 65], [62, 68, 69], [55, 61, 62], [60, 63, 66], [57, 63, 70]];
export function tensionBed(c, dest, rnd = Math.random) {
  const out = c.createGain(), t0 = c.currentTime; out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(1, t0 + 2.5); out.connect(dest);
  const lp = c.createBiquadFilter(), dg = c.createGain(), hi = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(), nodes = []; lp.type = 'lowpass'; lp.Q.value = 2.5; lp.frequency.value = 170; dg.gain.value = 0.05; hi.gain.value = 0; lfo.frequency.value = 0.07; lg.gain.value = 25; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); nodes.push(lfo);
  for (const [f, d, to] of [[36.7, -5, lp], [73.4, 6, lp], [73.4, -4, lp], [77.8, 0, hi], [110, -4, hi]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(to); o.start(); nodes.push(o); } hi.connect(lp); lp.connect(dg); dg.connect(out);
  let level = 0, target = 0, step = 0, next = t0 + 0.4, lastT = t0, a1 = -1;
  const st = {
    out, get level() { return level; }, set(v) { target = v; },
    tick(h) {
      const now = c.currentTime, dt = Math.min(1, now - lastT); lastT = now; level += (target - level) * (1 - Math.exp(-dt / (target > level ? 1.6 : 5)));
      if (Math.abs(level - a1) > 0.01) { a1 = level; lp.frequency.setTargetAtTime(170 + 620 * level * level, now, 0.6); dg.gain.setTargetAtTime(0.05 + 0.05 * level, now, 0.6); hi.gain.setTargetAtTime(Math.max(0, level - 0.35) * 0.9, now, 0.6); }
      if (next < now) next = now + 0.05;
      while (next < now + h) { // step = one eighth note
        const e = 60 / (50 + 58 * level) / 2, L = level, s = step % 16;
        if (s % 4 === 0 && L > 0.08) heart(c, out, next, 0.1 + 0.26 * L);
        if (L > 0.55 && s % 2 === 0) drum(c, out, next, 150, 92, 0.12, 0.1 * (L - 0.45) * (s % 4 ? 0.7 : 1.4)); // ticking tom
        if (L > 0.68) strings(c, out, next, [38, 38, 39, 38, 38, 41, 39, 38][step % 8], 0.07, 0.35 * (L - 0.55), { a: 0.012, r: 0.07, cut: 900 + 900 * L }); // staccato celli
        if (s === 0 && rnd() < 0.4 + 0.5 * L) { const p = PADS[Math.floor(rnd() * (L > 0.5 ? 6 : 3))], len = e * (L > 0.6 ? 11 : 13); p.forEach((m, k) => { if (k !== 1 || L > 0.3) strings(c, out, next + k * 0.4, m + (L > 0.75 && k === 2 ? 12 : 0), len, 0.045 + 0.07 * L, { a: len * 0.45, r: 2, cut: 700 + 1500 * L, detune: 9 }); }); }
        if (s === 10 && L < 0.5 && rnd() < 0.35) pluck(c, out, next, [86, 87, 81][Math.floor(rnd() * 3)], 0.03, 3.5);
        step++; next += e;
      }
    },
    stop() { fadeOut(c, out, 1.8); for (const n of nodes) n.stop(c.currentTime + 2); },
  };
  return st;
}
