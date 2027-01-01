// The training patrol: ten short lessons on top of the normal simulation. No DOM, runs under node for tools/trainingtest.mjs.
import { wrap, bearingTo, D2R } from './sim.js';

export const TRAINING = {
  id: 'training', training: true, difficulty: 1, theme: { a: '#8fc27a', b: '#1c2b22' }, boatType: 'type7', torpedo: { name: 'G7a', speed: 40, range: 6000, steam: true, dud: 0 }, coast: null, layer: 999,
  title: { tr: 'Eğitim: Baltık\'ta İlk Gün', en: 'Training: First Day in the Baltic' }, place: { tr: 'Danzig Körfezi, eğitim sahası', en: 'Gulf of Danzig, training area' }, date: { tr: 'Dört dakikada kumandalar', en: 'The controls in four minutes' }, boat: { tr: 'Tip VIIB eğitim botu', en: 'Type VIIB training boat' },
  player: { x: 0, z: 0, course: 0 }, vis: 600, sonar: 0.4, ships: [
    // an old empty hull: one good hit sinks it. The hunter carries no charges and no shells.
    { id: 'hulk', type: 'freighter_tramp', name: { tr: 'Hedef gemisi', en: 'Target ship' }, x: 1470, z: -850, course: 330, move: { course: 330, speed: 4 }, objective: true, variant: 2, stats: { hp: 0.7 } },
    { id: 'hunter', type: 'trawler_patrol', name: { tr: 'Avcı botu', en: 'Hunter boat' }, x: 2200, z: -1900, course: 120, move: { patrol: [[2200, -1900], [2900, -1500], [2600, -2300]], speed: 6 }, stats: { guns: 0, asw: 0 } },
  ],
  objectives: [{ kind: 'lesson', text: { tr: 'Hedefi bul ve yaklaş', en: 'Find the target and close in' } }, { kind: 'lesson', text: { tr: 'Torpidoyla vur', en: 'Hit it with a torpedo' } }, { kind: 'lesson', text: { tr: 'Avcıdan kaç', en: 'Evade the hunter' } }],
};

// keys: 'mouse' and 'space' are translated by the HUD. ends: index of the order this lesson completes.
const STEPS = [
  { id: 'look', keys: ['mouse'], text: { tr: 'Denize basılı tutup sürükle ve etrafa bak.', en: 'Hold and drag on the sea to look around.' } },
  { id: 'target', keys: ['Tab'], text: { tr: 'Hedefi seç. Görüş ona döner ve onu takip eder.', en: 'Pick the target. The view turns to it and follows it.' } },
  { id: 'steer', keys: ['F'], text: { tr: 'Gemiyi baktığın yöne çevir. Dümen A ve D ile de döner.', en: 'Turn the boat to where you look. A and D work the rudder too.' } },
  { id: 'speed', keys: ['W'], text: { tr: 'Makineyi en az yarım yola al. S yavaşlatır.', en: 'Bring the engines to half ahead or more. S slows down.' }, ends: 0 },
  { id: 'dive', keys: ['E'], text: { tr: 'Bir kez bas: periskop derinliğine dalıyoruz.', en: 'Press once: we dive to periscope depth.' } },
  { id: 'fire', keys: ['space'], text: { tr: 'Hedef ortadayken ateş et. Önlemeyi mürettebat hesaplar.', en: 'Fire with the target centred. The crew works out the lead.' } },
  { id: 'hit', keys: ['K', '+'], text: { tr: 'Torpido yolda. K ile peşinden git, + ile zamanı hızlandır.', en: 'Torpedo running. K rides along with it, + speeds up time.' }, ends: 1 },
  { id: 'deep', keys: ['C'], text: { tr: 'Avcı botu geliyor. Acil dalışla derine in.', en: 'The hunter is coming. Crash dive.' } },
  { id: 'silent', keys: ['T'], text: { tr: 'Seni gürültünden buluyor. Sessiz seyre geç.', en: 'It finds you by your noise. Run silent.' } },
  { id: 'evade', keys: ['A', 'D'], text: { tr: 'Birine basılı tut ve rotanı değiştir. Seni son bildiği yerde arayacak.', en: 'Hold one down and change course. It will search where it last knew you.' }, ends: 2 },
];
const MISS = { tr: 'Iskaladı. Hedefi Tab ile ortala ve yeniden ateş et.', en: 'A miss. Centre the target with Tab and fire again.' };
const TURN = { keys: ['F', 'W'], text: { tr: 'Önce burnu hedefe çevir. Gemi dururken dönmez, yol ver.', en: 'Point the bow at the target first. A stopped boat will not turn, so give her way.' } };

export class Training {
  constructor(sim) { this.sim = sim; this.i = 0; this.t = 0; this.hold = 0; this.turned = 0; this.last = null; this.missed = false; this.prey = sim.byId.hulk; this.hunter = sim.byId.hunter; }
  get struck() { return this.prey.hp < this.prey.st.hp; }
  // how far the target is off the bow: a torpedo that has to turn hard misses at short range
  get off() { const s = this.sim.sub, k = this.prey; return Math.abs(wrap(bearingTo(s.x, s.z, k.x, k.z) - s.heading)); }
  get step() { return STEPS[this.i]; }
  // what the HUD shows; done: the tick that stays up for a moment before the next lesson
  get state() { const fire = this.step.id === 'fire', s = fire && !this.hold && this.off > 25 * D2R ? TURN : this.step, v = this.v ||= {}; v.n = this.i + 1; v.total = STEPS.length; v.keys = s.keys; v.text = s.id === 'fire' && this.missed ? MISS : s.text; v.done = this.hold > 0; return v; }
  passed(look) {
    const g = this.sim, s = g.sub, k = this.prey, hit = this.struck;
    switch (this.step.id) {
      case 'look': return this.turned > 35 * D2R || look.follow || hit;
      case 'target': return (g.target === k.id && look.follow) || hit;
      case 'steer': return this.off < 15 * D2R || hit;
      case 'speed': return s.telegraph >= 3 || s.orderedDepth > 3 || hit;
      case 'dive': return (s.depth > s.scopeDepth - 1 && s.depth > 4) || hit;
      case 'fire': return g.torps.length > 0 || hit;
      case 'hit': return hit;
      case 'deep': return s.depth > 30;
      case 'silent': return s.silent;
      default: return Math.abs(wrap(s.heading - this.h0)) > 40 * D2R && this.t > 10;
    }
  }
  // dt: real seconds. look: { bearing, follow }. Returns 'done' when a lesson has just been passed.
  update(dt, look) {
    const g = this.sim, s = g.sub, k = this.prey, h = this.hunter; if (g.over) return null;
    if (this.last !== null) this.turned += Math.abs(wrap(look.bearing - this.last)); this.last = look.bearing; this.t += dt;
    if (!this.struck) { // nobody hunts during the first lessons, the target stays in reach and there is always a torpedo
      h.suspicion = k.spot = 0; h.mode = 'route'; h.datum = null; h.track.q = 0; /* not on the plot yet, so Tab can only mean the target */ g.alarm = g.everDetected = false; s.reserve = Math.max(s.reserve, 4);
      const d = Math.hypot(k.x - s.x, k.z - s.z); k.move.speed = d > 2600 ? 0 : 4;
      if (d < 600 && this.off < 25 * D2R && s.telegraph > 0 && !k.sinking) { g.setTelegraph(0); g.msg('trainClose'); }
    } else if (this.i < STEPS.length && h.datum && h.mode !== 'route') h.datum.t = Math.max(h.datum.t, g.time - 150); // it keeps searching until the lesson is over
    if (this.hold > 0) { if ((this.hold -= dt) <= 0) this.next(); return null; }
    if (this.step.id === 'hit' && !g.torps.length && !this.struck) { this.missed = true; this.i--; this.t = 0; return null; }
    if (!this.passed(look)) return null;
    this.hold = 0.9; const e = this.step.ends; if (e != null) { const o = g.objectives[e]; if (!o.done && e < 2) o.done = true; } return 'done';
  }
  next() { this.hold = this.t = 0; if (this.i === STEPS.length - 1) { this.sim.objectives[2].done = true; this.sim.finish(true, 'training'); return; } this.i++; this.h0 = this.sim.sub.heading; }
}
