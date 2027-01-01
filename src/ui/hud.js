// In-game instruments. Canvas dials (static faces cached) + a little DOM. See docs/CONTRACT.md for the state shape.
import './ui.css';
import { t, tx, up, num, pct, thousands, getLang, setLang, onLang } from './i18n.js';

const TAU = Math.PI * 2, PI = Math.PI, D2R = PI / 180, R2D = 180 / PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => { a %= TAU; return a < 0 ? a + TAU : a; };
const diff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const deg3 = a => String(Math.round(wrap(a) * R2D) % 360).padStart(3, '0') + '°';
const FONT = '"Avenir Next Condensed","Bahnschrift SemiCondensed","Bahnschrift","Roboto Condensed","Arial Narrow","Helvetica Neue",sans-serif';
const font = (px, w = 600) => `${w} ${px}px ${FONT}`;
const DAY = { ink: '#efe6cd', dim: '#a89f88', faint: 'rgba(239,230,205,.28)', line: 'rgba(239,230,205,.5)', enamel0: '#23211d', enamel1: '#0b0a09', accent: '#e8a33d', red: '#e2563a', green: '#8fc27a', sea: '#1d3a40', sea1: '#071215', land: '#4b4a35', coast: '#b9ab7a' };
const NIGHT = { ink: '#f6cfa6', dim: '#b27f63', faint: 'rgba(246,190,150,.26)', line: 'rgba(246,190,150,.46)', enamel0: '#361009', enamel1: '#0c0302', accent: '#f09a3a', red: '#ff5638', green: '#a5c070', sea: '#33201c', sea1: '#0c0504', land: '#4d3324', coast: '#c08a5c' };
export const KIND_COLORS = { escort: '#f0805c', merchant: '#e6c46e', tanker: '#a9c77f', carrier: '#7fd0d8', capital: '#b5c4ea', unknown: '#b8b09c' };
const KINDS = ['escort', 'merchant', 'tanker', 'carrier', 'capital'];

/* ---------- silhouettes: unit length, bow at y = -0.5 ---------- */
const TOP = {}, PROFILE = {};
function shapes() {
  if (TOP.escort) return;
  const hull = (w, full, stern) => { const p = new Path2D(), b = w / 2; p.moveTo(0, -.5); p.bezierCurveTo(b * full, -.36, b, -.22, b, -.05); p.lineTo(b, .3); p.quadraticCurveTo(b, .5, b * stern, .5); p.lineTo(-b * stern, .5); p.quadraticCurveTo(-b, .5, -b, .3); p.lineTo(-b, -.05); p.bezierCurveTo(-b, -.22, -b * full, -.36, 0, -.5); p.closePath(); return p; };
  const rects = (...r) => { const p = new Path2D(); for (const [x, y, w, h] of r) p.rect(x - w / 2, y - h / 2, w, h); return p; };
  const dots = (p, ...c) => { for (const [y, r] of c) { p.moveTo(r, y); p.arc(0, y, r, 0, TAU); } return p; };
  TOP.escort = [hull(.15, .45, .6), dots(rects([0, -.14, .07, .1], [0, .04, .04, .07], [0, .15, .04, .06]), [-.3, .028], [.33, .028])];
  TOP.merchant = [hull(.2, .95, .55), rects([0, .02, .13, .15], [0, -.27, .09, .09], [0, -.14, .09, .08], [0, .2, .09, .08], [0, .32, .09, .08])];
  TOP.tanker = [hull(.19, .95, .55), rects([0, -.1, .15, .08], [0, .36, .13, .14], [0, .12, .025, .34], [0, -.27, .025, .22])];
  const cv = new Path2D('M-.05,-.5 L.05,-.5 L.1,-.38 L.115,.1 L.1,.5 L-.1,.5 L-.115,.1 L-.1,-.38Z');
  TOP.carrier = [cv, rects([.085, -.04, .05, .16], [0, -.28, .07, .08], [0, .3, .07, .08], [-.02, .02, .012, .8])];
  TOP.capital = [hull(.2, .7, .55), dots(rects([0, -.06, .09, .12], [0, .08, .06, .08]), [-.28, .045], [-.18, .045], [.2, .045], [.31, .045])];
  TOP.unknown = [hull(.18, .8, .55), new Path2D()];
  TOP.sub = [new Path2D('M0,-.5 C.035,-.42 .055,-.3 .055,-.1 C.055,.15 .03,.36 .008,.5 L-.008,.5 C-.03,.36 -.055,.15 -.055,-.1 C-.055,-.3 -.035,-.42 0,-.5Z'), rects([0, -.02, .07, .14])];
  // side profiles, bow at x = +0.5, waterline y = 0, up = -y
  PROFILE.escort = new Path2D('M-.5,0 L-.49,-.04 L.18,-.045 L.2,-.07 L.5,-.085 L.46,0Z M-.36,-.045 h.06 v-.025 h-.06Z M-.14,-.045 L-.13,-.125 L-.08,-.125 L-.08,-.045Z M-.01,-.045 L0,-.135 L.055,-.135 L.055,-.045Z M.1,-.05 V-.13 H.19 V-.06Z M.13,-.13 V-.23 h.008 V-.13Z M.28,-.07 h.07 v-.03 h-.07Z');
  PROFILE.merchant = new Path2D('M-.5,0 L-.5,-.09 L-.36,-.09 L-.36,-.06 L-.12,-.06 L-.12,-.1 L.14,-.1 L.14,-.06 L.37,-.06 L.38,-.1 L.5,-.115 L.47,0Z M-.1,-.1 V-.15 H.12 V-.1Z M-.03,-.15 V-.25 H.04 V-.15Z M.08,-.15 V-.185 H.13 V-.15Z M-.26,-.06 V-.25 h.01 V-.06Z M.26,-.06 V-.25 h.01 V-.06Z');
  PROFILE.tanker = new Path2D('M-.5,0 L-.5,-.1 L-.28,-.1 L-.28,-.05 L.38,-.05 L.39,-.085 L.5,-.1 L.47,0Z M-.46,-.1 V-.14 H-.3 V-.1Z M-.41,-.14 V-.235 H-.35 V-.14Z M.03,-.05 V-.15 H.13 V-.05Z M.08,-.15 V-.23 h.01 V-.15Z M.3,-.05 V-.2 h.008 V-.05Z');
  PROFILE.carrier = new Path2D('M-.47,0 L-.5,-.09 L.5,-.09 L.46,0Z M-.02,-.09 V-.14 H.02 V-.17 H.1 V-.09Z M-.02,-.12 L-.05,-.2 L-.01,-.205 L.03,-.13Z M.06,-.17 V-.23 h.01 V-.17Z');
  PROFILE.capital = new Path2D('M-.5,0 L-.5,-.055 L.5,-.075 L.47,0Z M-.38,-.055 h.09 v-.03 h-.09Z M-.29,-.055 h.08 v-.055 h-.08Z M-.08,-.055 V-.15 h.05 V-.055Z M.02,-.06 V-.17 H.1 V-.21 H.06 V-.27 h-.012 V-.21 H.02Z M.13,-.06 h.09 v-.06 h-.09Z M.24,-.06 h.09 v-.033 h-.09Z');
  PROFILE.unknown = PROFILE.merchant;
  PROFILE.sub = new Path2D('M-.5,-.004 C-.42,-.03 -.3,-.04 -.1,-.042 L.3,-.042 L.47,-.045 C.5,-.03 .49,.0 .44,.018 C.3,.045 -.25,.045 -.38,.02 Z M-.04,-.04 L-.03,-.1 L.08,-.1 L.1,-.075 L.11,-.04Z M.17,-.042 V-.062 H.26 V-.042Z M-.47,-.03 V.045 h.03 V-.03Z');
}
const makeCanvas = (w, h, s) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); const g = c.getContext('2d'); g.scale(s, s); return [c, g]; };
const txtSet = (n, s) => { if (n._s !== s) { n._s = s; n.textContent = s; } };
const cls = (n, c, on) => { const k = '_c' + c; if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); } };
const varSet = (n, k, v) => { if (n['_v' + k] !== v) { n['_v' + k] = v; n.style.setProperty(k, v); } };

/* black enamel dial with brass bezel */
function dialFace(g, r, P, night) {
  const b = Math.max(5, r * .06);
  let q = g.createConicGradient ? g.createConicGradient(-.7, r, r) : g.createLinearGradient(0, 0, r * 2, r * 2);
  for (const [p, c] of [[0, '#5b4522'], [.12, '#d8b56c'], [.24, '#6f5429'], [.42, '#3b2c14'], [.55, '#a88445'], [.66, '#efd596'], [.78, '#7d5f2e'], [1, '#5b4522']]) q.addColorStop(p, c);
  g.fillStyle = q; g.beginPath(); g.arc(r, r, r - .5, 0, TAU); g.fill();
  if (night) { g.fillStyle = 'rgba(70,10,0,.45)'; g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#050403'; g.beginPath(); g.arc(r, r, r - b, 0, TAU); g.fill();
  q = g.createRadialGradient(r, r * .8, r * .1, r, r, r - b); q.addColorStop(0, P.enamel0); q.addColorStop(1, P.enamel1);
  g.fillStyle = q; g.beginPath(); g.arc(r, r, r - b - 1.5, 0, TAU); g.fill();
  return r - b - 1.5;
}
function needle(g, x, y, a, len, w, color, tail = .22) {
  g.save(); g.translate(x, y); g.rotate(a); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 3; g.shadowOffsetY = 1.5;
  g.fillStyle = color; g.beginPath(); g.moveTo(0, -len); g.lineTo(w, -len * .12); g.lineTo(w * .7, len * tail); g.lineTo(-w * .7, len * tail); g.lineTo(-w, -len * .12); g.closePath(); g.fill(); g.restore();
}
function hub(g, x, y, r) { const q = g.createRadialGradient(x - r * .3, y - r * .4, 0, x, y, r); q.addColorStop(0, '#f1dca4'); q.addColorStop(1, '#5a431d'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }

export function createHud(root) {
  shapes();
  const listeners = [], emit = a => { for (const f of listeners) f(a); };
  const mk = (tag, c, parent, attrs) => { const n = document.createElement(tag); if (c) n.className = c; if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); parent?.append(n); return n; };
  const el = mk('div', 'sk-hud', root); el.dataset.view = 'bridge';
  const labels = []; // [node, key, upper]
  const lab = (n, k) => (labels.push([n, k]), n);
  const stop = e => e.stopPropagation();
  const hot = n => { n.classList.add('hot'); for (const e of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'wheel', 'touchstart']) n.addEventListener(e, stop, { passive: true }); n.addEventListener('mousedown', e => e.preventDefault()); return n; };
  const btn = (c, parent, fn, key) => { const b = hot(mk('button', c, parent, { type: 'button', tabindex: '-1' })); if (key) lab(b, key); b.addEventListener('click', fn); return b; };

  /* ---- DOM ---- */
  const cReticle = mk('canvas', 'full', el), cOver = mk('canvas', 'full', el);
  const cTape = mk('canvas', 'tape', el), deepNote = lab(mk('div', 'deepnote', el), 'deepNote');
  const pLes = mk('div', 'panel lesson off', el, { role: 'status', 'aria-live': 'polite' }), lesHead = mk('div', 'cap', pLes), lesBody = mk('div', 'body', pLes), lesDots = mk('div', 'dots', pLes);
  const pCam = mk('div', 'panel cam', el), camTxt = mk('span', '', pCam), camB = btn('key', pCam, () => emit({ type: 'watch' })); mk('kbd', '', camB).textContent = 'K'; lab(mk('span', '', camB), 'camBack');
  const left = mk('div', 'col left', el), right = mk('div', 'col right', el);
  const pDet = mk('div', 'panel det', left), detHead = mk('div', 'row', pDet);
  lab(mk('span', 'cap', detHead), 'detection'); const detWord = mk('span', 'detword', detHead);
  const detBar = mk('div', 'detbar', pDet); mk('i', '', detBar); mk('b', '', detBar);
  const pObj = mk('div', 'panel obj', left); lab(mk('div', 'cap', pObj), 'objectives'); const objList = mk('ul', '', pObj);
  const pAtt = mk('div', 'panel att', el), cAtt = mk('canvas', '', pAtt);
  const dial = hot(mk('div', 'dial plot', el)), cDial = mk('canvas', '', dial); mk('div', 'glass', dial);
  const ranges = mk('div', 'ranges', el), rangeBtns = [1, 2, 4, 8].map(v => { const b = btn('key', ranges, () => { userRange = v * 1000; }); b.textContent = v; return [b, v * 1000]; }); lab(mk('span', '', ranges), 'km');
  const tabs = mk('div', 'tabs', el);
  const tBridge = btn('tab', tabs, () => emit({ type: 'view', view: S && S.sub.depth > 3 ? 'scope' : 'bridge' })), tBino = btn('tab', tabs, () => emit({ type: 'view', view: 'binoculars' }), 'vBino'), tGun = btn('tab', tabs, () => emit({ type: 'view', view: 'gun' }), 'vGun');
  const tTorp = btn('tab', tabs, () => emit({ type: 'watch' }), 'vTorp'); tTorp.dataset.n = 'K';
  const tHelp = btn('tab', tabs, () => emit({ type: 'help' }), 'help');
  tBino.dataset.n = '2'; tGun.dataset.n = '3'; tBridge.dataset.n = '1'; tHelp.dataset.n = 'H';
  // right column
  const pTime = mk('div', 'panel time', right), timeA = mk('div', 'tblock', pTime); lab(mk('span', 'cap', timeA), 'patrolTime'); const clock = mk('span', 'clock', timeA);
  const scaleBox = mk('div', 'scale', pTime), scales = [1, 2, 4, 8].map(v => { const b = btn('key', scaleBox, () => emit({ type: 'timeScale', value: v })); b.textContent = v + '×'; return [b, v]; });
  const bPause = btn('key pausekey', scaleBox, () => emit({ type: 'pause' })); mk('i', '', bPause);
  const log = mk('div', 'log', right, { role: 'log', 'aria-live': 'polite' });
  const lower = mk('div', 'lower', el);
  const pHint = mk('div', 'panel hints off', lower);
  const pGun = mk('div', 'panel gun', lower); const gunA = mk('div', 'row', pGun); lab(mk('span', 'cap', gunA), 'deckGun'); const gunTxt = mk('span', 'val', gunA); const gunBar = mk('div', 'bar', pGun); mk('i', '', gunBar);
  const pTub = mk('div', 'panel tubes', lower), tubHead = mk('div', 'row', pTub); lab(mk('span', 'cap', tubHead), 'tubes'); const tubName = mk('span', 'val', tubHead);
  const tubRow = mk('div', 'tuberow', pTub), tubBow = mk('div', 'tubegrp', tubRow), tubStern = mk('div', 'tubegrp', tubRow);
  const fireB = btn('firekey', tubRow, () => emit({ type: 'fire' }), 'fire');
  const pMet = mk('div', 'panel meters', lower), spd = mk('div', 'spd', pMet), spdV = mk('b', '', spd); lab(mk('span', '', spd), 'knots');
  const bars = mk('div', 'bars', pMet), meter = k => { const r = mk('div', 'meter', bars); lab(mk('span', '', r), k); const b = mk('div', 'bar', r); mk('i', '', b); const v = mk('em', '', r); return { r, b, v }; };
  const mBat = meter('battery'), mOxy = meter('oxygen'), mHull = meter('hull'), mNoise = meter('noise'); mNoise.r.classList.add('noise');
  const sw = mk('div', 'switches', pMet), bSil = btn('lamp', sw, () => emit({ type: 'silent' }), 'silent'), bPing = btn('lamp ping', sw, () => emit({ type: 'ping' }), 'ping');
  const dDepth = hot(mk('div', 'dial depth', el)), cDepth = mk('canvas', '', dDepth); mk('div', 'glass', dDepth);
  const dTele = hot(mk('div', 'dial tele', el)), cTele = mk('canvas', '', dTele); mk('div', 'glass', dTele);

  /* ---- layout ---- */
  let w = 0, h = 0, dpr = 1, R = 0, cx = 0, cy = 0, W = 0, D = 0, G = 0, A = 0, S = null, P = DAY, night = false, dirty = true, frame = 0, shown = true, bookish = true;
  let gDial, gAtt, gDepth, gTele, gTape, gRet, gOver, faceDial, faceDepth, faceTele, strip, stripPx = 6, ring, tapeW = 0, tapeH = 0, retKey = '', depthMax = 200, depthKey = '', teleKey = '', overClean = false;
  const size = (c, W0, H0, s = dpr) => { c.width = Math.round(W0 * s); c.height = Math.round(H0 * s); c.style.width = W0 + 'px'; c.style.height = H0 + 'px'; const g = c.getContext('2d'); g.setTransform(s, 0, 0, s, 0, 0); return g; };
  function layout() {
    w = el.clientWidth || innerWidth; h = el.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    R = .46 * Math.min(w, h); cx = w / 2; cy = h / 2; const m = 8;
    W = Math.round(clamp(cx - R - m - 5, 180, 390));
    for (D = Math.round(Math.min(.45 * h, 450)); D > 170; D -= 2) if (Math.hypot(cx - m - D / 2, h - m - D / 2 - cy) >= R + D / 2 + 4) break;
    for (G = Math.round(Math.min(.25 * h, 230)); G > 96; G -= 2) if (Math.hypot(w - m - G * 1.5 - 6 - cx, h - m - G / 2 - cy) >= R + G / 2 + 4) break;
    A = Math.round(clamp(W * .68, 168, 260));
    const st = el.style; st.setProperty('--W', W + 'px'); st.setProperty('--D', D + 'px'); st.setProperty('--G', G + 'px'); st.setProperty('--A', A + 'px'); st.setProperty('--strip', Math.max(20, Math.floor(h * .04) - 5) + 'px');
    const nTub = 10; st.setProperty('--tube', clamp(Math.floor((W - 78) / nTub) - 3, 13, 26) + 'px'); el.classList.toggle('small', W < 250); el.classList.toggle('big', W > 340);
    gDial = size(cDial, D, D); gAtt = size(cAtt, W - 2, A - 2); gDepth = size(cDepth, G, G); gTele = size(cTele, G, G);
    tapeW = Math.round(Math.min(620, w - 2 * W - 48)); tapeH = 62; gTape = size(cTape, tapeW, tapeH);
    gRet = size(cReticle, w, h); gOver = size(cOver, w, h, Math.min(dpr, 1.5));
    dirty = true;
  }
  function faces() {
    P = night ? NIGHT : DAY; el.classList.toggle('night', night); retKey = depthKey = teleKey = '';
    let g, i; const N = [t('N'), t('E'), t('S'), t('W')];
    // plot
    { const r = D / 2; [faceDial, g] = makeCanvas(D, D, dpr); const ri = dialFace(g, r, P, night), rp = plotR();
      const q = g.createRadialGradient(r, r, 0, r, r, rp); q.addColorStop(0, P.sea); q.addColorStop(1, P.sea1); g.fillStyle = q; g.beginPath(); g.arc(r, r, rp, 0, TAU); g.fill();
      g.strokeStyle = P.line; g.lineWidth = 1; g.stroke();
      g.strokeStyle = P.faint; g.lineWidth = .7; for (i = 1; i < 4; i++) { g.beginPath(); g.arc(r, r, rp * i / 4, 0, TAU); g.stroke(); }
      g.setLineDash([2, 4]); g.beginPath(); for (i = 0; i < 4; i++) { const a = i * PI / 4; g.moveTo(r + Math.sin(a) * rp, r - Math.cos(a) * rp); g.lineTo(r - Math.sin(a) * rp, r + Math.cos(a) * rp); } g.stroke(); g.setLineDash([]);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (i = 0; i < 72; i++) { const a = i * 5 * D2R, big = i % 6 === 0, mid = i % 2 === 0; g.strokeStyle = big ? P.ink : P.line; g.lineWidth = big ? 1.6 : 1; g.beginPath(); g.moveTo(r + Math.sin(a) * rp, r - Math.cos(a) * rp); const l = rp + (big ? 6 : mid ? 4.5 : 3); g.lineTo(r + Math.sin(a) * l, r - Math.cos(a) * l); g.stroke();
        if (big) { const card = i % 18 === 0, rn = (rp + ri) / 2 + 2.5; g.save(); g.translate(r + Math.sin(a) * rn, r - Math.cos(a) * rn); if (!card) g.rotate(a > PI / 2 && a < 1.5 * PI ? a + PI : a); g.font = font(card ? Math.max(12, D * .05) : Math.max(9, D * .034), card ? 700 : 600); g.fillStyle = i === 0 ? P.red : card ? P.ink : P.dim; g.fillText(card ? N[i / 18] : String(i * 5).padStart(3, '0'), 0, 0); g.restore(); } } }
    // depth
    { const r = G / 2; [faceDepth, g] = makeCanvas(G, G, dpr); const ri = dialFace(g, r, P, night), sub = S?.sub, cr = sub?.crushDepth || 200, sc = sub?.scopeDepth || 13; depthMax = Math.ceil(cr * 1.18 / 20) * 20;
      const step = depthMax > 170 ? 40 : 20, r1 = ri - 3; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeStyle = P.red; g.lineWidth = 4; g.beginPath(); g.arc(r, r, r1 - 2, dA(cr) - PI / 2, dA(depthMax) - PI / 2); g.stroke();
      for (i = 0; i <= depthMax; i += 5) { const a = dA(i), big = i % step === 0, mid = i % 10 === 0; if (!mid && G < 140) continue; g.strokeStyle = big ? P.ink : P.line; g.lineWidth = big ? 1.8 : 1; const l = r1 - (big ? 9 : mid ? 6 : 4); g.beginPath(); g.moveTo(r + Math.sin(a) * r1, r - Math.cos(a) * r1); g.lineTo(r + Math.sin(a) * l, r - Math.cos(a) * l); g.stroke();
        if (big) { g.fillStyle = i >= cr ? P.red : P.ink; g.font = font(Math.max(10, G * .083)); const rn = r1 - 9 - G * .06; g.fillText(i, r + Math.sin(a) * rn, r - Math.cos(a) * rn); } }
      const a = dA(sc); g.strokeStyle = P.green; g.lineWidth = 3; g.beginPath(); g.moveTo(r + Math.sin(a) * (r1 + 1), r - Math.cos(a) * (r1 + 1)); g.lineTo(r + Math.sin(a) * (r1 - 11), r - Math.cos(a) * (r1 - 11)); g.stroke();
      g.fillStyle = P.dim; g.font = font(Math.max(9, G * .06)); g.fillText(up(t('depth')), r, r - G * .15); }
    // telegraph
    { const r = G / 2; [faceTele, g] = makeCanvas(G, G, dpr); const ri = dialFace(g, r, P, night), hs = 21 * D2R; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (i = -2; i <= 4; i++) { const a = tA(i); g.fillStyle = i < 0 ? 'rgba(190,60,35,.28)' : i === 0 ? 'rgba(230,220,190,.16)' : 'rgba(230,220,190,.055)'; g.beginPath(); g.arc(r, r, ri - 2, a - hs - PI / 2, a + hs - PI / 2); g.arc(r, r, r * .36, a + hs - PI / 2, a - hs - PI / 2, true); g.closePath(); g.fill(); g.strokeStyle = P.faint; g.lineWidth = 1; g.stroke();
        const s = t('tg' + i).split('|'), rn = r * .67; let fs = G * .068; g.font = font(fs, 700); const wd = Math.max(...s.map(x => g.measureText(x).width)); fs = Math.min(fs, fs * r * .47 / wd); g.font = font(Math.max(7.5, fs), 700); g.fillStyle = i < 0 ? (night ? '#ff9a80' : '#f0a08c') : P.ink;
        s.forEach((x, k) => g.fillText(x, r + Math.sin(a) * rn, r - Math.cos(a) * rn + (k - (s.length - 1) / 2) * fs * 1.08)); }
    }
    // tape strip: 360 deg, one copy
    { stripPx = Math.max(4, tapeW / 100); [strip, g] = makeCanvas(360 * stripPx, 24, dpr); stripFill(g, N); }
    // scope bearing ring
    { const o = ringO(); [ring, g] = makeCanvas(o * 2, o * 2, Math.min(dpr, 1.5)); g.translate(o, o); g.textAlign = 'center'; g.textBaseline = 'middle';
      const th = o - R; for (i = 0; i < 360; i++) { const big = i % 10 === 0, mid = i % 5 === 0; g.save(); g.rotate(i * D2R); g.strokeStyle = big ? P.ink : P.line; g.lineWidth = big ? 1.5 : .8; g.beginPath(); g.moveTo(0, -R - 2); g.lineTo(0, -R - (big ? 8 : mid ? 6 : 4)); g.stroke();
        if (big) { const c = i % 90 === 0; g.fillStyle = i === 0 ? P.red : c ? P.ink : P.dim; g.font = font(Math.min(c ? 15 : 12, th * .55), c ? 700 : 600); g.fillText(c ? N[i / 90] : String(i).padStart(3, '0'), 0, -R - 8 - (th - 8) / 2); } g.restore(); } }
    dirty = false;
  }
  function stripFill(g, N) { g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= 360; i++) { const x = i * stripPx, big = i % 10 === 0, mid = i % 5 === 0; if (!mid && stripPx < 4.5 && i % 2) continue; g.strokeStyle = big ? P.ink : P.line; g.lineWidth = big ? 1.5 : 1; g.beginPath(); g.moveTo(x, 24); g.lineTo(x, 24 - (big ? 8 : mid ? 6 : 3)); g.stroke();
      if (big) { const c = i % 90 === 0; g.fillStyle = i % 360 === 0 ? P.red : c ? P.ink : P.dim; g.font = font(c ? 16 : 12, c ? 700 : 600); g.fillText(c ? N[(i / 90) % 4] : String(i % 360).padStart(3, '0'), x, 8); } } }
  const plotR = () => D / 2 * .785, ringO = () => Math.min(R + 30, Math.min(w, h) / 2 - 1);
  const dA = d => (-140 + 280 * clamp(d, 0, depthMax) / depthMax) * D2R, tA = v => (v - 1) * 42 * D2R;

  /* ---- plot dial ---- */
  let userRange = 0, range = 4000, drag = null, hover = null, coastRef = null, coastPath = null; const hits = [];
  function buildCoast(o) { coastRef = o; coastPath = null; if (!o || !o.length) return; coastPath = new Path2D(); for (const poly of o) { if (!poly || poly.length < 3) continue; const st = Math.max(1, Math.floor(poly.length / 500)); for (let i = 0; i < poly.length; i += st) i ? coastPath.lineTo(poly[i][0], poly[i][1]) : coastPath.moveTo(poly[i][0], poly[i][1]); coastPath.closePath(); } }
  const evPos = (e, n, s) => { const b = n.getBoundingClientRect(); return [(e.clientX - b.left) * s / b.width - s / 2, (e.clientY - b.top) * s / b.height - s / 2]; };
  const pick = (x, y) => { let best = null, bd = 15; for (const c of hits) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } } return best; };
  dial.addEventListener('pointerdown', e => { if (e.button) return; const [x, y] = evPos(e, cDial, D); if (Math.hypot(x, y) > D / 2) return; const c = pick(x, y); if (c) { emit({ type: 'selectTarget', id: c.id }); return; } if (Math.hypot(x, y) < 8) return; drag = wrap(Math.atan2(x, -y)); try { dial.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } });
  dial.addEventListener('pointermove', e => { const [x, y] = evPos(e, cDial, D), r = Math.hypot(x, y); if (drag !== null) { if (r > 5) drag = wrap(Math.atan2(x, -y)); return; } const c = pick(x, y); hover = r < D / 2 && r > 8 && !c ? wrap(Math.atan2(x, -y)) : null; dial.style.cursor = r > D / 2 ? 'default' : c ? 'pointer' : 'crosshair'; });
  dial.addEventListener('pointerup', () => { if (drag !== null) { const hd = drag; drag = null; emit({ type: 'setHeading', heading: hd }); } });
  dial.addEventListener('pointercancel', () => { drag = null; }); dial.addEventListener('pointerleave', () => { hover = null; });
  dial.addEventListener('wheel', e => { e.preventDefault(); const l = [1000, 2000, 4000, 8000]; let i = l.findIndex(v => v >= range - 1); if (i < 0) i = 3; userRange = l[clamp(i + Math.sign(e.deltaY), 0, 3)]; }, { passive: false });
  const kindOf = c => (TOP[c.kind] ? c.kind : 'unknown');
  function ship(g, k, x, y, a, len, col, fillA = 1, wide = 1) { g.save(); g.translate(x, y); g.rotate(a); g.scale(len * wide, len); g.globalAlpha *= fillA; g.fillStyle = col; g.fill(TOP[k][0]); g.lineWidth = 1 / len; g.strokeStyle = 'rgba(0,0,0,.75)'; g.stroke(TOP[k][0]); if (len > 22) { g.fillStyle = 'rgba(0,0,0,.38)'; g.fill(TOP[k][1]); } g.restore(); }
  function drawDial(s) {
    const g = gDial, r = D / 2, rp = plotR(), sub = s.sub, k = rp / range, zs = clamp(Math.sqrt(3500 / range), .66, 1.15), time = s.time || 0;
    g.clearRect(0, 0, D, D); g.drawImage(faceDial, 0, 0, D, D);
    g.save(); g.translate(r, r); g.save(); g.beginPath(); g.arc(0, 0, rp, 0, TAU); g.clip();
    if (s.coast !== coastRef) buildCoast(s.coast);
    if (coastPath) { g.save(); g.scale(k, k); g.translate(-(s.x || 0), -(s.z || 0)); g.fillStyle = P.land; g.globalAlpha = .8; g.fill(coastPath, 'evenodd'); g.globalAlpha = 1; g.strokeStyle = P.coast; g.lineWidth = 1.2 / k; g.stroke(coastPath); g.restore(); }
    // field of view
    const deep = s.view === 'deep', hf = deep ? .02 : clamp(Math.atan(Math.tan((s.fov || .8) / 2) * (s.view === 'scope' ? .92 : w / h)), .02, 1.5), lb = s.look.bearing;
    g.save(); g.rotate(lb - PI / 2); g.fillStyle = night ? 'rgba(255,170,110,.17)' : 'rgba(255,240,195,.17)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rp, -hf, hf); g.closePath(); g.fill(); g.strokeStyle = night ? 'rgba(255,190,130,.55)' : 'rgba(255,240,195,.55)'; g.lineWidth = 1; g.stroke(); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, 0); g.lineTo(rp, 0); g.stroke(); g.restore();
    // pings
    if (s.ownPing != null && s.ownPing * 1500 < range * 1.1) { g.strokeStyle = P.green; g.lineWidth = 2; g.globalAlpha = .75; g.beginPath(); g.arc(0, 0, s.ownPing * 1500 * k, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    if (s.pings) for (const p of s.pings) { const f = clamp(1 - p.age / 2.5, 0, 1); if (!f) continue; g.strokeStyle = P.red; g.lineWidth = 1 + 2 * p.strength; const rr = rp * (.25 + .7 * f); for (let i = 0; i < 3; i++) { g.globalAlpha = f * (1 - i * .3); g.beginPath(); g.arc(0, 0, rr + i * 5, p.bearing - PI / 2 - .22, p.bearing - PI / 2 + .22); g.stroke(); } g.globalAlpha = 1; }
    // own course
    const sh = Math.sin(sub.heading), ch = -Math.cos(sub.heading); g.strokeStyle = P.ink; g.globalAlpha = .5; g.lineWidth = 1; g.beginPath(); g.moveTo(sh * 14, ch * 14); g.lineTo(sh * rp, ch * rp); g.stroke(); g.globalAlpha = 1;
    // charges, torpedoes
    if (s.charges) for (const c of s.charges) { const x = (c.x - s.x) * k, y = (c.z - s.z) * k; g.strokeStyle = P.red; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 3 + 2 * Math.sin(time * 9 + x), 0, TAU); g.stroke(); g.fillStyle = P.red; g.fillRect(x - 1, y - 1, 2, 2); }
    if (s.torpedoes) for (const p of s.torpedoes) { const x = (p.x - s.x) * k, y = (p.z - s.z) * k, a = Math.sin(p.heading), b = -Math.cos(p.heading); g.strokeStyle = '#eafcff'; g.globalAlpha = .45; g.lineWidth = 1; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(x - a * 22, y - b * 22); g.lineTo(x, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x - a * 4, y - b * 4); g.lineTo(x + a * 4, y + b * 4); g.stroke(); }
    g.restore();
    // aim line
    const T = s.target; if (T && T.lead != null) { g.strokeStyle = P.accent; g.lineWidth = 1.2; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(Math.sin(T.lead) * 16, -Math.cos(T.lead) * 16); g.lineTo(Math.sin(T.lead) * rp, -Math.cos(T.lead) * rp); g.stroke(); g.setLineDash([]); }
    // contacts
    hits.length = 0;
    for (const c of s.contacts) {
      const kd = kindOf(c), sel = c.target || T?.id === c.id, sb = Math.sin(c.bearing), cb = -Math.cos(c.bearing); let col = KIND_COLORS[kd]; if (c.sunk) col = '#6f6a60'; else if (c.alert === 2) col = night ? '#ff4a2c' : '#ff4b30';
      const pulse = .5 + .5 * Math.sin(time * 6); let x, y;
      if (c.range == null || c.range * k > rp) { // bearing only (open tick) or beyond the scale (solid pointer)
        x = sb * (rp - 5); y = cb * (rp - 5); g.save(); g.rotate(c.bearing); g.fillStyle = g.strokeStyle = col;
        if (c.range == null) { const u = .03 + .1 * (1 - (c.quality ?? 0)); g.globalAlpha = .28; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rp, -PI / 2 - u, -PI / 2 + u); g.fill(); g.globalAlpha = 1; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, rp - 3, -PI / 2 - u, -PI / 2 + u); g.stroke(); }
        else { g.beginPath(); g.moveTo(0, -rp + 1); g.lineTo(5.5, -rp + 11); g.lineTo(-5.5, -rp + 11); g.closePath(); g.fill(); g.strokeStyle = '#000'; g.lineWidth = .8; g.stroke(); }
        g.restore();
      } else {
        x = sb * c.range * k; y = cb * c.range * k; const qv = c.quality ?? 1, fuzzy = c.heading == null || qv < .35, len = clamp((c.length || 120) * k * 1.5, (D * .055 + (c.length || 120) * .07) * zs, D * .16);
        if (fuzzy && !c.sunk) { g.globalAlpha = .35 + .15 * pulse; g.fillStyle = col; g.beginPath(); g.ellipse(x, y, 11 + 6 * (1 - qv), 7 + 3 * (1 - qv), c.bearing, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.setLineDash([2, 3]); g.lineWidth = 1; g.stroke(); g.setLineDash([]); if (c.heading == null) { g.fillStyle = '#fff'; g.font = font(11, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y); } }
        if (c.heading != null) {
          if (!c.sunk && c.speed > .3) { const l = clamp(c.speed * .5144 * 180 * k, 9, 60), a = Math.sin(c.heading), b = -Math.cos(c.heading); g.strokeStyle = col; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + a * len * .5, y + b * len * .5); g.lineTo(x + a * (len * .5 + l), y + b * (len * .5 + l)); g.stroke(); }
          ship(g, kd, x, y, c.heading, len, col, c.sunk ? .6 : fuzzy ? .5 : 1, 1.35);
        }
        if (c.sunk) { g.strokeStyle = P.dim; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); }
        else if (c.alert === 2) { g.strokeStyle = col; g.lineWidth = 1.6; g.globalAlpha = 1 - pulse * .8; g.beginPath(); g.arc(x, y, 12 + pulse * 7, 0, TAU); g.stroke(); g.globalAlpha = 1; }
        else if (c.alert === 1) { g.strokeStyle = P.accent; g.lineWidth = 1.2; g.setLineDash([3, 3]); g.beginPath(); g.arc(x, y, 14, 0, TAU); g.stroke(); g.setLineDash([]); }
      }
      if (c.objective && !c.sunk) { g.fillStyle = P.accent; g.save(); g.translate(x + 12, y - 11); g.rotate(PI / 4); g.fillRect(-3, -3, 6, 6); g.restore(); }
      if (sel && !c.sunk) { const q = 17; g.strokeStyle = P.ink; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1; g.moveTo(x + a * q, y + b * (q - 6)); g.lineTo(x + a * q, y + b * q); g.lineTo(x + a * (q - 6), y + b * q); } g.stroke(); }
      if (!c.sunk) hits.push({ id: c.id, x, y });
    }
    // own boat + rudder
    const L = Math.max(36, D * .15) * Math.min(1, zs + .1); g.save(); g.rotate(sub.heading); g.save(); g.translate(0, L * .47); g.rotate(-(sub.rudder || 0) * .7); g.strokeStyle = P.accent; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, L * .26); g.stroke(); g.restore(); g.scale(L * 1.35, L); g.fillStyle = P.ink; g.fill(TOP.sub[0]); g.strokeStyle = '#000'; g.lineWidth = 1.2 / L; g.stroke(TOP.sub[0]); g.fillStyle = 'rgba(0,0,0,.6)'; g.fill(TOP.sub[1]); g.restore();
    // heading lubber + ordered-heading bug on the ring
    const bug = (a, col, out) => { g.save(); g.rotate(a); g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); const b = -rp - 1; if (out) { g.moveTo(0, b); g.lineTo(6.5, b - 11); g.lineTo(-6.5, b - 11); } else { g.moveTo(0, b - 11); g.lineTo(6, b + 2); g.lineTo(-6, b + 2); } g.closePath(); g.fill(); g.stroke(); g.restore(); };
    bug(sub.heading, P.ink, false); bug(sub.orderedHeading, P.accent, true);
    const pv = drag ?? hover; if (pv !== null) { const a = Math.sin(pv), b = -Math.cos(pv), on = drag !== null; g.strokeStyle = P.accent; g.globalAlpha = on ? 1 : .55; g.lineWidth = on ? 2 : 1.2; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(a * 18, b * 18); g.lineTo(a * rp, b * rp); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; const s2 = deg3(pv), x = a * rp * .6, y = b * rp * .6; g.font = font(13, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(8,6,4,.88)'; g.fillRect(x - 19, y - 9, 38, 18); g.fillStyle = P.accent; g.fillText(s2, x, y + 1); }
    // ring labels
    g.font = font(Math.max(9, D * .032)); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = P.dim; for (let i = 2; i <= 4; i += 2) { const v = range * i / 4; g.fillText(v >= 1000 ? num(v / 1000, v % 1000 ? 1 : 0) + ' km' : v + ' m', 3, -rp * i / 4 + (i === 4 ? 8 : 7)); }
    g.restore();
  }

  /* ---- attitude + target aspect ---- */
  let viewMax = 40;
  function drawAttitude(s) {
    const g = gAtt, aw = W - 2, ah = A - 2, sub = s.sub, fs = W < 250 ? 10.5 : W > 340 ? 13 : 12, y0 = fs + 7, hs = Math.round(ah * .5), y1 = hs - fs - 7; g.clearRect(0, 0, aw, ah);
    g.textBaseline = 'middle'; g.font = font(fs); g.textAlign = 'left'; g.fillStyle = P.dim; const hd = up(t('heading')); g.fillText(hd, 7, fs * .5 + 4); const hw = g.measureText(hd).width; g.fillStyle = P.ink; g.font = font(fs + 1, 700); const a1 = deg3(sub.heading); g.fillText(a1, 12 + hw, fs * .5 + 4);
    if (Math.abs(diff(sub.orderedHeading, sub.heading)) > .012) { const aw1 = g.measureText(a1).width; g.fillStyle = P.accent; g.fillText('→ ' + deg3(sub.orderedHeading), 17 + hw + aw1, fs * .5 + 4); }
    const rd = Math.round((sub.rudder || 0) * 35); g.textAlign = 'right'; g.font = font(fs); g.fillStyle = rd ? P.ink : P.dim; g.fillText(rd ? `${t(rd > 0 ? 'stbd' : 'port')} ${Math.abs(rd)}°` : (W < 250 ? t('mid') : t('rudder') + ' ' + t('mid')), aw - 7, fs * .5 + 4);
    // section through the water
    const goal = clamp(Math.max(sub.scopeDepth * 2.4, sub.depth * 1.4, sub.orderedDepth * 1.12), 20, sub.crushDepth * 1.16); viewMax += (goal - viewMax) * .12; const sky = (y1 - y0) * .2, yS = y0 + sky, k = (y1 - yS) / viewMax, Y = d => yS + d * k;
    g.save(); g.beginPath(); g.rect(1, y0, aw - 2, y1 - y0); g.clip(); g.fillStyle = night ? '#1a0f0d' : '#3d4642'; g.fillRect(0, y0, aw, sky); const q = g.createLinearGradient(0, yS, 0, y1); q.addColorStop(0, night ? '#4a2c26' : '#2f5a5f'); q.addColorStop(1, '#070d10'); g.fillStyle = q; g.fillRect(0, yS, aw, y1 - yS);
    g.strokeStyle = P.ink; g.lineWidth = 1.2; g.beginPath(); for (let x = 0; x <= aw; x += 6) { const y = yS + Math.sin(x * .16 + (s.time || 0) * 1.4) * 1.1; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    if (sub.seabed != null && Y(sub.seabed) < y1) { const y = Y(sub.seabed); g.fillStyle = night ? '#3a241a' : '#3b3729'; g.beginPath(); g.moveTo(0, y1); for (let x = 0; x <= aw + 8; x += 8) g.lineTo(x, y + Math.sin(x * .3) * 1.5 + Math.sin(x * .07) * 2); g.lineTo(aw, y1); g.fill(); g.strokeStyle = P.coast; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= aw + 8; x += 8) { const yy = y + Math.sin(x * .3) * 1.5 + Math.sin(x * .07) * 2; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
    g.font = font(fs - 1.5); const mark = (d, col, label, right) => { const y = Y(d); if (y > y1 - 2) return; g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(0, y); g.lineTo(aw, y); g.stroke(); g.setLineDash([]); g.fillStyle = col; g.textAlign = right ? 'right' : 'left'; const ty = y + fs * .55 > y1 - 3 ? y - fs * .55 : y + fs * .55; g.fillText(label, right ? aw - 6 : 6, ty); };
    mark(sub.scopeDepth, P.green, t('scopeDepth')); mark(sub.crushDepth, P.red, t('crush'));
    if (Math.abs(sub.orderedDepth - sub.depth) > .8) { const y = Y(sub.orderedDepth); g.fillStyle = P.accent; g.beginPath(); g.moveTo(aw - 2, y - 5); g.lineTo(aw - 10, y); g.lineTo(aw - 2, y + 5); g.fill(); g.textAlign = 'right'; g.fillText(Math.round(sub.orderedDepth) + ' m', aw - 13, clamp(y, y0 + 6, y1 - 6)); }
    const L = aw * .4, bx = aw * .55, by = Y(sub.depth) - (sub.depth < 3 ? 1 : 0); if (sub.scopeUp) { g.strokeStyle = P.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx + L * .03, by - L * .08); g.lineTo(bx + L * .03, Math.min(yS - 3, by - L * .08)); g.stroke(); }
    g.save(); g.translate(bx, by); g.rotate(-(sub.pitch || 0)); g.scale(L, L); g.fillStyle = '#0a0b0b'; g.strokeStyle = P.ink; g.lineWidth = 2.2 / L; g.lineJoin = 'round'; g.stroke(PROFILE.sub); g.fillStyle = night ? '#d8a27e' : '#cfc6ae'; g.fill(PROFILE.sub); g.restore(); g.restore();
    const ty = y1 + (hs - y1) / 2; g.font = font(fs); g.textAlign = 'left'; const pd = Math.round((sub.pitch || 0) * R2D); let x = 7; const pair = (l, v, c) => { g.font = font(fs); g.fillStyle = P.dim; g.fillText(l, x, ty); x += g.measureText(l).width + 4; g.font = font(fs + .5, 700); g.fillStyle = c || P.ink; g.fillText(v, x, ty); x += g.measureText(v).width + 9; };
    pair(t('trim'), (pd > 0 ? '+' : pd < 0 ? '−' : '') + Math.abs(pd) + '°'); if (sub.seabed != null) { const uk = sub.seabed - sub.depth; pair(t('seabed'), Math.round(sub.seabed) + ' m', uk < 10 ? P.red : null); } if (W >= 250) pair(t('crush'), Math.round(sub.crushDepth) + ' m', sub.depth > sub.crushDepth * .9 ? P.red : null);
    g.strokeStyle = P.faint; g.lineWidth = 1; g.beginPath(); g.moveTo(0, hs + .5); g.lineTo(aw, hs + .5); g.stroke();
    // target aspect
    const T = s.target, th = ah - hs, rr = th / 2 - 5, ox = rr + 8, oy = hs + th / 2; g.strokeStyle = P.faint; g.beginPath(); g.arc(ox, oy, rr, 0, TAU); g.stroke();
    const tx0 = ox + rr + 10, tw = aw - tx0 - 6; g.textAlign = 'left';
    if (!T) { g.fillStyle = P.dim; g.font = font(fs + 1, 700); g.fillText(t('noTarget'), tx0, oy - fs * .7); g.font = font(fs - .5, 500); wrapText(g, t('noTargetHint'), tx0, oy + fs * .8, tw, fs * 1.15); return; }
    const kd = kindOf(T), col = KIND_COLORS[kd], known = T.heading != null, aob = T.aob ?? (known ? diff(T.bearing + PI, T.heading) : 0), phi = known ? T.heading - T.bearing : 0;
    g.strokeStyle = P.ink; g.globalAlpha = .7; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(ox, oy + rr); g.lineTo(ox, oy); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.fillStyle = P.ink; g.beginPath(); g.moveTo(ox, oy + rr - 7); g.lineTo(ox + 4.5, oy + rr + 2); g.lineTo(ox - 4.5, oy + rr + 2); g.fill();
    const side = aob >= 0 ? P.green : P.red;
    if (known) { g.strokeStyle = side; g.lineWidth = 2; g.beginPath(); g.arc(ox, oy, rr * .62, PI / 2, PI / 2 - aob, aob > 0); g.stroke(); ship(g, kd, ox, oy, phi, rr * 1.75, col); const a = Math.sin(phi), b = -Math.cos(phi); g.strokeStyle = col; g.lineWidth = 1.4; g.beginPath(); g.moveTo(ox + a * rr * .87, oy + b * rr * .87); g.lineTo(ox + a * rr, oy + b * rr); g.stroke(); }
    else { g.globalAlpha = .35; g.fillStyle = col; g.beginPath(); g.arc(ox, oy, rr * .5, 0, TAU); g.fill(); g.globalAlpha = 1; }
    const lh = Math.min(fs * 1.28, th / 5.6); let ly = hs + lh * .5 + 5; g.fillStyle = col; fit(g, T.name ? tx(T.name) : t(kd), tx0, ly, tw, fs + 1.5, 700); ly += lh;
    if (known) { const ad = Math.round(Math.abs(aob) * R2D); g.fillStyle = side; fit(g, `${t('aob')}: ${t(aob >= 0 ? 'stbd' : 'port')} ${ad}°`, tx0, ly, tw, fs + .5, 700); ly += lh; g.fillStyle = P.dim; fit(g, t(ad < 20 ? 'approaching' : ad > 160 ? 'opening' : aob >= 0 ? 'seesStbd' : 'seesPort'), tx0, ly, tw, fs - .5, 500); ly += lh; }
    else { g.fillStyle = P.dim; fit(g, t('aspectUnknown'), tx0, ly, tw, fs, 500); ly += lh * 2; }
    g.fillStyle = P.ink; fit(g, [T.range != null ? (T.range >= 10000 ? num(T.range / 1000, 1) + ' km' : thousands(T.range) + ' m') : '— m', T.speed != null ? num(T.speed, 0) + ' kn' : null, known ? t('course') + ' ' + deg3(T.heading) : null].filter(Boolean).join('  ·  '), tx0, ly, tw, fs + .5, 700); ly += lh * .7;
    if (known) { const sc = Math.sin(aob), wv = Math.sign(sc || 1) * Math.max(.14, Math.abs(sc)), pl = Math.min(tw * .95, (hs + th - 7 - ly) / .26); if (pl > 24) { const by2 = hs + th - 5; g.save(); g.translate(tx0 + tw / 2, by2); g.scale(pl * wv, pl); g.fillStyle = col; g.fill(PROFILE[kd]); g.restore(); g.strokeStyle = P.line; g.lineWidth = 1; g.beginPath(); g.moveTo(tx0, by2 + .5); g.lineTo(tx0 + tw, by2 + .5); g.stroke(); } }
  }
  function fit(g, s, x, y, mw, px, wt) { g.font = font(px, wt); const m = g.measureText(s).width; if (m > mw) g.font = font(Math.max(8.5, px * mw / m), wt); g.fillText(s, x, y, mw); }
  function wrapText(g, s, x, y, mw, lh) { let line = ''; for (const wd of s.split(' ')) { const n = line ? line + ' ' + wd : wd; if (g.measureText(n).width > mw && line) { g.fillText(line, x, y); y += lh; line = wd; } else line = n; } g.fillText(line, x, y); }

  /* ---- depth gauge, telegraph ---- */
  let depthHover = null;
  const depthAt = e => { const [x, y] = evPos(e, cDepth, G); if (Math.hypot(x, y) > G / 2) return null; const a = clamp(Math.atan2(x, -y) * R2D, -140, 140); let d = (a + 140) / 280 * depthMax; const sc = S?.sub.scopeDepth || 13; if (d < 5) d = 0; else if (Math.abs(d - sc) < 5) d = sc; else d = Math.round(d); return d; };
  dDepth.addEventListener('pointermove', e => { depthHover = depthAt(e); }); dDepth.addEventListener('pointerleave', () => { depthHover = null; });
  dDepth.addEventListener('click', e => { const d = depthAt(e); if (d !== null) emit({ type: 'setDepth', depth: d }); });
  dTele.addEventListener('click', e => { const [x, y] = evPos(e, cTele, G), r = Math.hypot(x, y); if (r > G / 2 || r < G * .08) return; const a = Math.atan2(x, -y) * R2D; if (Math.abs(a) > 152) return; emit({ type: 'telegraph', value: clamp(Math.round(a / 42) + 1, -2, 4) }); });
  function drawDepth(s) {
    const sub = s.sub, key = `${sub.depth.toFixed(1)}|${sub.orderedDepth.toFixed(1)}|${depthHover}`; if (key === depthKey) return; depthKey = key;
    const g = gDepth, r = G / 2; g.clearRect(0, 0, G, G); g.drawImage(faceDepth, 0, 0, G, G);
    const mark = (d, col, al) => { g.save(); g.translate(r, r); g.rotate(dA(d)); g.globalAlpha = al; g.fillStyle = col; g.beginPath(); const b = -r * .9; g.moveTo(0, b + 13); g.lineTo(6, b); g.lineTo(-6, b); g.closePath(); g.fill(); g.restore(); };
    mark(sub.orderedDepth, P.accent, 1); if (depthHover !== null) mark(depthHover, P.ink, .8);
    const dv = depthHover ?? sub.depth; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(r - G * .17, r + G * .165, G * .34, G * .17); g.strokeStyle = P.faint; g.lineWidth = 1; g.strokeRect(r - G * .17, r + G * .165, G * .34, G * .17);
    g.fillStyle = depthHover !== null ? P.accent : sub.depth > sub.crushDepth * .9 ? P.red : P.ink; g.font = font(G * .135, 700); g.fillText(num(Math.max(0, dv), dv < 100 && depthHover === null ? 1 : 0), r, r + G * .256); g.fillStyle = P.dim; g.font = font(Math.max(8.5, G * .055)); g.fillText(t('metres'), r, r + G * .385);
    needle(g, r, r, dA(sub.depth), r * .7, Math.max(3, G * .024), P.ink); hub(g, r, r, G * .045);
  }
  let teleA = null;
  function drawTele(s) {
    const goal = tA(s.sub.telegraph); teleA = teleA === null ? goal : teleA + (goal - teleA) * .25; if (Math.abs(goal - teleA) < .003) teleA = goal; const key = teleA.toFixed(3); if (key === teleKey) return; teleKey = key;
    const g = gTele, r = G / 2, a = goal, hs = 21 * D2R; g.clearRect(0, 0, G, G); g.drawImage(faceTele, 0, 0, G, G);
    g.strokeStyle = P.accent; g.lineWidth = 2; g.beginPath(); g.arc(r, r, r * .9, a - hs - PI / 2, a + hs - PI / 2); g.arc(r, r, r * .37, a + hs - PI / 2, a - hs - PI / 2, true); g.closePath(); g.stroke();
    needle(g, r, r, teleA, r * .42, Math.max(4, G * .034), '#d9b468', .6); hub(g, r, r, G * .06);
  }

  /* ---- compass tape ---- */
  function drawTape(s) {
    const g = gTape, lb = s.look.bearing, c = tapeW / 2, X = a => c + diff(a, lb) * R2D * stripPx; g.clearRect(0, 0, tapeW, tapeH);
    const q = g.createLinearGradient(0, 0, tapeW, 0); const e0 = night ? 'rgba(28,7,4,.0)' : 'rgba(12,11,9,0)', e1 = night ? 'rgba(28,7,4,.86)' : 'rgba(12,11,9,.84)'; q.addColorStop(0, e0); q.addColorStop(.12, e1); q.addColorStop(.88, e1); q.addColorStop(1, e0); g.fillStyle = q; g.fillRect(0, 0, tapeW, 44);
    const x0 = c - wrap(lb) * R2D * stripPx, sw0 = 360 * stripPx; for (let i = -1; i <= 1; i++) { const x = x0 + i * sw0; if (x < tapeW && x + sw0 > 0) g.drawImage(strip, x, 2, sw0, 24); }
    for (const k of s.contacts) { if (k.sunk) continue; const x = X(k.bearing); if (x < 14 || x > tapeW - 14) continue; const sel = s.target?.id === k.id; g.fillStyle = k.alert === 2 ? P.red : KIND_COLORS[kindOf(k)]; g.beginPath(); g.moveTo(x, 28); g.lineTo(x + 4.5, 36); g.lineTo(x - 4.5, 36); g.fill(); if (sel) { g.fillRect(x - 6, 38, 12, 2.4); } }
    const hx = X(s.sub.heading); if (hx > 10 && hx < tapeW - 10) { g.fillStyle = P.ink; g.fillRect(hx - 6, 26, 12, 2.5); g.fillRect(hx - 1, 26, 2, 13); }
    if (s.target?.lead != null) { const x = X(s.target.lead); if (x > 10 && x < tapeW - 10) { g.strokeStyle = P.accent; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 26); g.lineTo(x, 42); g.stroke(); } }
    g.fillStyle = '#0b0a08'; g.fillRect(c - 24, 42, 48, 19); g.strokeStyle = '#8f7340'; g.lineWidth = 1; g.strokeRect(c - 23.5, 42.5, 47, 18); g.fillStyle = P.ink; g.font = font(15, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(deg3(lb), c + 1, 52); g.fillStyle = P.accent; g.fillRect(c - .75, 14, 1.5, 28);
  }

  /* ---- reticles ---- */
  const NICE = [.1, .25, .5, 1, 2, 5, 10];
  function engraved(g, path, lw) { const dark = night; g.lineCap = 'butt'; g.strokeStyle = dark ? 'rgba(0,0,0,.55)' : 'rgba(250,244,226,.42)'; g.lineWidth = lw + 1.8; g.stroke(path); g.strokeStyle = dark ? '#ff9a5e' : '#0d0c0a'; g.lineWidth = lw; g.stroke(path); }
  function etext(g, s, x, y, col) { g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = night ? 'rgba(0,0,0,.7)' : 'rgba(248,242,224,.6)'; g.strokeText(s, x, y); g.fillStyle = col || (night ? '#ffb27e' : '#0d0c0a'); g.fillText(s, x, y); }
  function gunMarks(s) { const gn = s.gun, e = gn?.elevation, r = gn?.range; let kk = 9.81 / (690 * 690); if (e > .004 && r > 50) kk = Math.sin(2 * e) / r; return rr => Math.asin(Math.min(1, rr * kk)) / 2; }
  function drawReticle(s) {
    const v = s.view; let key = `${v}|${s.fov?.toFixed(4)}|${night}`; if (v === 'gun') { const m = gunMarks(s); key += m(2000).toFixed(4); } if (key === retKey) return; retKey = key;
    const g = gRet, f = h / 2 / Math.tan((s.fov || .8) / 2); g.clearRect(0, 0, w, h); if (v !== 'scope' && v !== 'binoculars' && v !== 'gun') return;
    g.save(); g.translate(cx, cy); g.textAlign = 'center'; g.textBaseline = 'middle'; const ppd = f * D2R;
    if (v === 'scope') {
      g.beginPath(); g.arc(0, 0, R - 1, 0, TAU); g.clip(); const st = NICE.find(n => n * ppd >= 9) || 10, thin = new Path2D(), bold = new Path2D(), lim = R * .97;
      thin.moveTo(-lim, 0); thin.lineTo(-R * .035, 0); thin.moveTo(R * .035, 0); thin.lineTo(lim, 0); thin.moveTo(0, -lim); thin.lineTo(0, -R * .035); thin.moveTo(0, R * .035); thin.lineTo(0, R * .6);
      const labs = [], maj = st < .5 ? Math.round(1 / st) : 5;
      for (let i = 1; i < 400; i++) { const o = Math.tan(i * st * D2R) * f; if (o > lim) break; const m = i % maj === 0, l = m ? 11 : 5, p = m ? bold : thin; for (const sg of [-1, 1]) { p.moveTo(sg * o, -l); p.lineTo(sg * o, l); if (sg < 0 || o < R * .6) { p.moveTo(-l, sg * o); p.lineTo(l, sg * o); } } if (m && o < R * .9) labs.push([i * st, o]); }
      engraved(g, thin, 1); engraved(g, bold, 1.6); g.font = font(clamp(R * .036, 11, 15)); for (const [d, o] of labs) { const l = num(d, 0); etext(g, l, o, 20); etext(g, l, -o, 20); if (o < R * .6) { g.textAlign = 'left'; etext(g, l, 15, -o); g.textAlign = 'center'; } }
    } else if (v === 'binoculars') {
      const st = [.1, .2, 1, 2].find(n => n * ppd >= 13) || 4, p = new Path2D(), Rm = Math.min(w * .3, h * .42); for (let i = 1; i < 100; i++) { const o = Math.tan(i * st * D2R) * f; if (o > Rm) break; const l = i % 5 === 0 ? 16 : 8; p.moveTo(o, 0); p.lineTo(o, -l); p.moveTo(-o, 0); p.lineTo(-o, -l); if (o < Rm * .35) { p.moveTo(0, -o); p.lineTo(6, -o); } }
      p.moveTo(-Rm, 0); p.lineTo(-10, 0); p.moveTo(10, 0); p.lineTo(Rm, 0); p.moveTo(0, -Rm * .35); p.lineTo(0, -10); engraved(g, p, 1.2); g.font = font(12); for (let i = 5; i < 100; i += 5) { const o = Math.tan(i * st * D2R) * f; if (o > Rm * .95) break; etext(g, num(i * st, st * 5 % 1 ? 1 : 0), o, -25); etext(g, num(i * st, st * 5 % 1 ? 1 : 0), -o, -25); }
    } else {
      const m = gunMarks(s), p = new Path2D(), b = new Path2D(), r0 = h * .3; b.arc(0, 0, r0, 0, TAU); p.moveTo(r0 * .5, 0); p.arc(0, 0, r0 * .5, 0, TAU); for (const [a, c] of [[1, 0], [-1, 0], [0, -1]]) { p.moveTo(a * r0 * .5, c * r0 * .5); p.lineTo(a * r0, c * r0); } p.moveTo(-9, 0); p.lineTo(9, 0); p.moveTo(0, -9); let end = 0; const labs = []; let last = -99;
      for (let r = 500; r <= 8000; r += 500) { const y = Math.tan(m(r)) * f; if (y > r0 * 1.25) break; const big = r % 1000 === 0; if (y - last < 5 && !big) continue; const l = big ? 26 : 13; p.moveTo(-l, y); p.lineTo(l, y); end = y; if (big && (labs.length ? y - labs[labs.length - 1][1] > 13 : y > 9)) labs.push([r, y]); last = y; } p.lineTo(0, end); engraved(g, b, 3); engraved(g, p, 1.2); g.font = font(13); g.textAlign = 'left'; for (const [r, y] of labs) etext(g, r / 1000 + ' km', 32, y);
    }
    g.restore();
  }
  function drawOver(s) {
    const g = gOver, v = s.view; if (v === 'deep') { if (!overClean) { g.clearRect(0, 0, w, h); overClean = true; } return; } g.clearRect(0, 0, w, h); overClean = false;
    const f = h / 2 / Math.tan((s.fov || .8) / 2), lb = s.look.bearing, le = s.look.elevation || 0, ce = Math.cos(le), se = Math.sin(le), T = s.target, scope = v === 'scope', ink = night ? '#ffb27e' : '#f2ead2'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const px = b => { const d = diff(b, lb), z = Math.cos(d) * ce; return z > .05 ? cx + Math.sin(d) / z * f : NaN; }, py = b => { const d = diff(b, lb), c = Math.cos(d); return cy + se / ce * f * (c > .05 ? 1 / c : 1); };
    const lit = (s2, x, y, col) => { g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(6,5,4,.78)'; g.strokeText(s2, x, y); g.fillStyle = col; g.fillText(s2, x, y); };
    if (scope) { // rotating bearing ring on the black surround
      const o = ringO(), sp = 58 * D2R; g.save(); g.beginPath(); g.arc(cx, cy, o + 1, -PI / 2 - sp, -PI / 2 + sp); g.arc(cx, cy, R, -PI / 2 + sp, -PI / 2 - sp, true); g.closePath(); g.fillStyle = night ? '#160705' : '#0d0c0a'; g.fill(); g.clip(); g.translate(cx, cy); g.rotate(-lb); g.drawImage(ring, -o, -o, o * 2, o * 2); g.restore();
      for (const c of s.contacts) { if (c.sunk) continue; let d = diff(c.bearing, lb); const out = Math.abs(d) > sp - .02; d = clamp(d, -sp + .02, sp - .02); g.save(); g.translate(cx, cy); g.rotate(d); g.fillStyle = c.alert === 2 ? P.red : KIND_COLORS[kindOf(c)]; g.globalAlpha = out ? .75 : 1; g.beginPath(); g.moveTo(0, -R - 1); g.lineTo(5, -R - 10); g.lineTo(-5, -R - 10); g.fill(); if (T?.id === c.id) { g.strokeStyle = P.ink; g.lineWidth = 1.3; g.stroke(); } g.restore(); }
      { const d = diff(s.sub.heading, lb); if (Math.abs(d) < sp) { g.save(); g.translate(cx, cy); g.rotate(d); g.fillStyle = P.ink; g.fillRect(-1.5, -o, 3, o - R); g.restore(); } }
      g.fillStyle = P.accent; g.beginPath(); g.moveTo(cx, cy - R + 11); g.lineTo(cx - 6, cy - R + 1); g.lineTo(cx + 6, cy - R + 1); g.fill();
      const by = cy + R * .82; g.font = font(clamp(R * .075, 20, 34), 700); lit(num(wrap(lb) * R2D % 360, 1).padStart(5, '0') + '°', cx, by, ink); g.font = font(clamp(R * .032, 10, 14)); lit(up(t('bearing')) + (s.look.zoom ? '   ' + num(s.look.zoom, 1) + '×' : ''), cx, by + clamp(R * .068, 18, 30), ink);
    }
    if (v === 'gun' && s.gun) { const r0 = h * .3, rl = s.gun.reload ?? 1; g.strokeStyle = rl >= 1 ? P.green : P.accent; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, r0 + 7, -PI / 2, -PI / 2 + TAU * clamp(rl, 0, 1)); g.stroke(); g.font = font(18, 700); lit(`${t('range')} ${thousands(s.gun.range || 0)} m`, cx, cy + r0 + 30, ink); g.font = font(13); lit(`${num((s.gun.elevation || 0) * R2D, 1)}°   ·   ${s.gun.ammo} ${t('shells')}   ·   ${t(rl >= 1 ? 'loaded' : 'reloading')}`, cx, cy + r0 + 50, ink); }
    if (!T) return;
    const inside = x => (scope ? Math.abs(x - cx) < R * .93 : x > 30 && x < w - 30), x = px(T.bearing), kd = kindOf(T);
    if (inside(x) && T.range) { const y = py(T.bearing), L = lenOf(s, T), asp = T.aob == null ? 1 : Math.max(.2, Math.abs(Math.sin(T.aob))), hw = Math.max(13, L * asp / T.range * f / 2 + 6), hh = clamp(32 / T.range * f, 14, h * .22), top = y - hh; g.strokeStyle = 'rgba(6,5,4,.6)'; for (let i = 0; i < 2; i++) { g.lineWidth = i ? 1.6 : 4; if (i) g.strokeStyle = T.locked ? P.accent : ink; g.beginPath(); for (const a of [-1, 1]) for (const [yy, b] of [[top, 1], [y + 6, -1]]) { g.moveTo(x + a * hw, yy + b * 8); g.lineTo(x + a * hw, yy); g.lineTo(x + a * (hw - 8), yy); } g.stroke(); }
      const ly = scope ? Math.max(top - 12, cy - Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)) + 34) : top - 12; g.font = font(14, 700); lit(`${tx(T.name) || t(kd)}   ${thousands(T.range)} m${s.follow ? '   ·   ' + t('following') : ''}`, x, ly, KIND_COLORS[kd]); if (T.hp != null && T.hp < .995) { g.fillStyle = 'rgba(6,5,4,.8)'; g.fillRect(x - 22, y + 11, 44, 5); g.fillStyle = P.red; g.fillRect(x - 21, y + 12, 42 * clamp(T.hp, 0, 1), 3); } }
    if (v !== 'scope' && v !== 'binoculars' && v !== 'bridge') return; const so = T.solution ?? 0, col = so >= .75 ? '#8fd070' : so >= .35 ? '#f2b03f' : '#e8593a';
    if (T.lead != null && T.eta != null) { const xl = px(T.lead); if (inside(xl)) { const y = py(T.lead), d = scope ? 46 : 40; for (let i = 0; i < 2; i++) { g.strokeStyle = i ? col : 'rgba(6,5,4,.65)'; g.lineWidth = i ? 2 : 4.5; g.beginPath(); g.moveTo(xl, y + 10); g.lineTo(xl, y + d); g.moveTo(xl - 7, y + 20); g.lineTo(xl, y + 10); g.lineTo(xl + 7, y + 20); g.stroke(); } g.font = font(13, 700); lit(`${t('lead')} · ${Math.round(T.eta)} s`, xl, y + d + 10, col); } else if (scope) { const sg = Math.sign(diff(T.lead, lb)) || 1; g.fillStyle = col; g.strokeStyle = 'rgba(6,5,4,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + sg * R * .97, cy + 34); g.lineTo(cx + sg * (R * .97 - 14), cy + 26); g.lineTo(cx + sg * (R * .97 - 14), cy + 42); g.closePath(); g.stroke(); g.fill(); g.font = font(13, 700); g.textAlign = sg > 0 ? 'right' : 'left'; lit(`${t('lead')} ${num(Math.abs(diff(T.lead, lb)) * R2D, 0)}°`, cx + sg * (R * .97 - 20), cy + 34, col); g.textAlign = 'center'; } }
    if (scope) { const by = cy + R * .66, lt = `${t(so >= .75 ? 'solReady' : so >= .35 ? 'solWork' : 'solNone')}  ${pct(so)}`; g.font = font(clamp(R * .042, 13, 18), 700); const tw = g.measureText(lt).width; g.shadowColor = col; g.shadowBlur = so >= .75 ? 14 : 5; g.fillStyle = col; g.beginPath(); g.arc(cx - tw / 2 - 4, by, 6, 0, TAU); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#1a130a'; g.lineWidth = 1.5; g.stroke(); lit(lt, cx + 9, by, ink); }
  }
  const lenOf = (s, T) => { for (const c of s.contacts) if (c.id === T.id) return c.length || 120; return 120; };

  /* ---- torpedo camera: no instruments, one line at the bottom and a ring where the torpedo runs ---- */
  function drawCam(s) {
    const g = gOver, c = s.cam; g.clearRect(0, 0, w, h); overClean = false; if (retKey !== 'cam') { gRet.clearRect(0, 0, w, h); retKey = 'cam'; }
    txtSet(camTxt, c.end ? t('cam' + c.end) : [t('camRun'), c.name && tx(c.name), c.range != null && `${thousands(Math.max(0, Math.round(c.range / 10) * 10))} m`].filter(Boolean).join('   ·   '));
    if (c.on) for (let i = 0; i < 2; i++) { g.strokeStyle = i ? P.accent : 'rgba(6,5,4,.55)'; g.lineWidth = i ? 1.6 : 4; g.beginPath(); g.ellipse(c.x * w, c.y * h, 20, 8, 0, 0, TAU); g.stroke(); }
  }

  /* ---- what to press now ---- */
  const keyCaps = (n, keys) => { for (const k of keys) mk('kbd', '', n).textContent = k === 'space' || k === 'mouse' ? t(k) : k; };
  let lesKey = '';
  function drawLesson(l) {
    const key = l ? getLang() + l.n + l.keys + l.text.en + l.done : ''; if (key === lesKey) return; lesKey = key; cls(pLes, 'off', !l); el.classList.toggle('training', !!l); if (!l) return;
    cls(pLes, 'done', l.done); txtSet(lesHead, `${t('training')} ${l.n} / ${l.total}`); lesBody.textContent = ''; keyCaps(mk('span', 'keys', lesBody), l.keys); mk('span', '', lesBody).textContent = tx(l.text);
    lesDots.textContent = ''; for (let i = 1; i <= l.total; i++) mk('i', i < l.n || (i === l.n && l.done) ? 'on' : i === l.n ? 'now' : '', lesDots);
  }
  let hintKey = '', hintAt = 0;
  function drawHints(list) {
    const key = getLang() + list.map(h => h[0] + h[1]).join('|'); if (key === hintKey) return;
    const now = performance.now(), urgent = list.some(h => h[2]); if (now - hintAt < 1200 && !urgent && list.length) return; // no flicker
    hintKey = key; hintAt = now; pHint.textContent = ''; cls(pHint, 'off', !list.length);
    for (const [keys, text, hot] of list) { const n = mk('span', hot ? 'hint urgent' : 'hint', pHint); keyCaps(n, keys); n.append(t(text)); }
  }

  /* ---- DOM readouts ---- */
  let tubeN = [], objKey = null, torName = '';
  function tubeDom(s) {
    const ts = s.tubes || []; if (tubeN.length !== ts.length) { tubBow.textContent = tubStern.textContent = ''; pTub.classList.toggle('few', ts.length < 7); tubeN = ts.map((x, i) => { const b = btn('tube', x.end === 'stern' ? tubStern : tubBow, () => emit({ type: 'selectTube', i })); mk('i', '', b); const n = mk('span', '', b); n.textContent = i + 1; return b; }); }
    ts.forEach((x, i) => { const b = tubeN[i]; if (b._st !== x.state) { b._st = x.state; b.dataset.s = x.state; } cls(b, 'sel', !!x.selected); varSet(b, '--p', x.state === 'loading' ? Math.round((x.t || 0) * 100) + '%' : '0%'); });
    txtSet(tubName, [tx(s.torpedoName), `${t('reserve')} ${s.reserve ?? 0}`].filter(Boolean).join(' · '));
  }
  const bar = (m, v, warn) => { const q = Math.round(clamp(v, 0, 1) * 100); varSet(m.b, '--v', q / 100); if (m.v._q !== q || m.v._l !== getLang()) { m.v._q = q; m.v._l = getLang(); m.v.textContent = pct(q / 100); } cls(m.r, 'bad', warn); };
  function dom(s) {
    const sub = s.sub, ts = Math.floor(s.time || 0); txtSet(clock, `${String(Math.floor(ts / 3600)).padStart(2, '0')}:${String(Math.floor(ts / 60) % 60).padStart(2, '0')}:${String(ts % 60).padStart(2, '0')}`);
    for (const [b, v] of scales) cls(b, 'on', s.timeScale === v); for (const [b, v] of rangeBtns) cls(b, 'on', Math.abs(range - v) < 1);
    txtSet(spdV, num(Math.abs(sub.speed), 1)); bar(mBat, sub.battery, sub.battery < .2); bar(mOxy, sub.oxygen, sub.oxygen < .25); bar(mHull, sub.hull, sub.hull < .35); bar(mNoise, sub.noise, sub.noise > .6); cls(bSil, 'on', !!sub.silent); cls(bPing, 'on', s.ownPing != null && s.ownPing < 2);
    const al = clamp(Math.round(s.alert || 0), 0, 3); txtSet(detWord, t('al' + al)); if (pDet._a !== al) { pDet._a = al; pDet.dataset.a = al; } varSet(detBar, '--v', clamp(s.detection || 0, 0, 1).toFixed(2));
    drawLesson(s.training); drawHints(s.hints || []);
    const gn = s.gun; cls(pGun, 'off', !gn?.available); if (gn?.available) { txtSet(gunTxt, `${gn.ammo} ${t('shells')} · ${t(gn.reload >= 1 ? 'loaded' : 'reloading')}`); varSet(gunBar, '--v', clamp(gn.reload ?? 1, 0, 1).toFixed(2)); } tubeDom(s);
    const under = sub.depth > 3; txtSet(tBridge, t(under ? 'vScope' : 'vBridge')); cls(tBridge, 'on', s.view === 'bridge' || s.view === 'scope'); cls(tBino, 'on', s.view === 'binoculars'); cls(tGun, 'on', s.view === 'gun'); cls(tTorp, 'gone', !s.torpedoes?.length); cls(tBino, 'dis', under); cls(tGun, 'dis', !gn?.available && s.view !== 'gun');
    let k = getLang(); for (const o of s.objectives || []) k += tx(o.text) + (o.done ? 1 : 0) + (o.failed ? 1 : 0); if (k !== objKey) { objKey = k; objList.textContent = ''; for (const o of s.objectives || []) { const li = mk('li', o.done ? 'done' : o.failed ? 'failed' : '', objList); li.textContent = tx(o.text); } }
  }
  function relabel() { for (const [n, k] of labels) txtSet(n, t(k)); el.lang = getLang(); dial.title = t('dialHint'); dDepth.title = t('depthHint'); dTele.title = t('tgHint'); bPause.title = t('pause'); fireB.title = t('space'); dirty = true; }

  /* ---- messages ---- */
  const msgs = [];
  function message(text, level = 'info') {
    const s = tx(text), last = msgs[msgs.length - 1]; if (last && last.s === s && performance.now() - last.t < 4000) { last.t = performance.now(); return; }
    const n = mk('div', 'msg ' + level, log); n.textContent = s; if (S) { const ts = Math.floor(S.time || 0); n.dataset.t = `${String(Math.floor(ts / 60)).padStart(2, '0')}:${String(ts % 60).padStart(2, '0')}`; } msgs.push({ n, s, t: performance.now() }); while (msgs.length > 6) msgs.shift().n.remove();
  }
  function ageMsgs() { const now = performance.now(); for (let i = msgs.length - 1; i >= 0; i--) { const a = now - msgs[i].t; cls(msgs[i].n, 'old', a > 9000); if (a > 26000) { msgs[i].n.remove(); msgs.splice(i, 1); } } }

  let lastView = '', lastCrush = 0;
  function update(s) {
    if (!shown || !s) return; S = s; frame++;
    if (!w) layout();
    if (!!s.night !== night) { night = !!s.night; dirty = true; } if (s.sub.crushDepth !== lastCrush) { lastCrush = s.sub.crushDepth; dirty = true; }
    if (s.view !== lastView) { lastView = s.view; el.dataset.view = s.view; bookish = true; }
    if (dirty) { faces(); bookish = true; }
    range = userRange || s.sonarRange || 4000;
    if (s.view === 'torpedo') { drawCam(s); if (bookish || frame % 6 === 2) dom(s); if (frame % 30 === 5) ageMsgs(); bookish = false; return; }
    drawDial(s); if (s.view !== 'scope') drawTape(s); drawReticle(s); drawOver(s);
    if (bookish || frame % 3 === 0) drawAttitude(s); if (bookish || frame % 3 === 1) { drawDepth(s); drawTele(s); } if (bookish || frame % 6 === 2) dom(s); if (frame % 30 === 5) ageMsgs(); bookish = false;
  }
  const ro = new ResizeObserver(() => { if (shown) { layout(); if (S) update(S); } }); ro.observe(el); const off = onLang(relabel); relabel(); layout();
  return {
    el, update, message, on: fn => { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); },
    show(b) { shown = !!b; el.classList.toggle('hidden', !b); if (b) { layout(); if (S) update(S); } }, setLanguage: setLang,
    clear() { for (const m of msgs) m.n.remove(); msgs.length = 0; userRange = 0; drag = hover = null; }, setRange(m) { userRange = m || 0; }, dispose() { ro.disconnect(); off(); el.remove(); },
  };
}
