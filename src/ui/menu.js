// Title screen, briefing, pause, result, help, credits. Emits the actions listed in docs/CONTRACT.md.
import './ui.css';
import { t, tx, num, pct, thousands, getLang, setLang, onLang } from './i18n.js';
import { KIND_COLORS } from './hud.js';

const SKEY = 'lonewolf.settings';
export function createMenu(root, { scenarios = [], credits = [], training = null } = {}) {
  const fns = [], emit = a => { for (const f of [...fns]) f(a); };
  const settings = { volume: .8, muted: false, quality: 'high', difficulty: 'normal', sensitivity: 1, invertY: false, hints: true };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch { /* private mode */ }
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch { /* private mode */ } };
  // h('tag.class', {props}, ...children): text only, never innerHTML
  const h = (sel, props, ...kids) => { const [tag, ...c] = sel.split('.'), n = document.createElement(tag); if (c.length) n.className = c.join(' '); for (const k in props || {}) { const v = props[k]; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style') n.style.cssText = v; else if (v !== false && v != null) n.setAttribute(k, v); } for (const k of kids.flat()) if (k != null && k !== false) n.append(k); return n; };
  const el = h('div.sk-menu', { role: 'dialog', 'aria-modal': 'true' }), shade = h('div.shade'); el.append(shade); root.append(el);
  for (const e of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel']) el.addEventListener(e, x => x.stopPropagation(), { passive: true });
  let cur = null, back = null, pageEl = null; // cur = {name, arg}
  const api = { get visible() { return el.classList.contains('open'); } };
  const B = (c, label, fn, attrs) => h('button' + (c ? '.' + c : ''), { type: 'button', onclick: fn, ...attrs }, label);

  const seg = (label, opts, get, set) => { const box = h('div.seg', { role: 'group', 'aria-label': label }); const sync = () => [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === get()))); for (const [v, l] of opts) box.append(B('', l, () => { set(v); sync(); })); sync(); return box; };
  function settingsBlock() {
    const vol = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': t('volume') }); vol.value = Math.round(settings.volume * 100); vol.addEventListener('input', () => { settings.volume = vol.value / 100; save(); emit({ type: 'volume', value: settings.volume, v: settings.volume }); });
    const spd = h('input', { type: 'range', min: 0.4, max: 3, step: 0.1, 'aria-label': t('sensitivity') }), spdV = h('output', null); spd.value = settings.sensitivity; const showSpd = () => { spdV.textContent = num(settings.sensitivity, 1) + '×'; }; showSpd(); spd.addEventListener('input', () => { settings.sensitivity = +spd.value; save(); showSpd(); });
    return h('div.sets', null,
      h('div.set', null, h('span', null, t('language')), seg(t('language'), [['tr', 'Türkçe'], ['en', 'English']], getLang, l => { setLang(l); emit({ type: 'language', value: l, lang: l }); })),
      h('div.set', null, h('span', null, t('volume')), h('div.vol', null, vol)),
      h('div.set', null, h('span', null, t('quality')), seg(t('quality'), ['low', 'medium', 'high'].map(q => [q, t(q)]), () => settings.quality, q => { settings.quality = q; save(); emit({ type: 'quality', value: q, q }); })),
      h('div.set', null, h('span', null, t('sensitivity')), h('div.vol', null, spd, spdV)),
      h('div.set', null, h('span', null, t('invertY')), seg(t('invertY'), [[false, t('invOff')], [true, t('invOn')]], () => settings.invertY, v => { settings.invertY = v; save(); })),
      h('div.set', null, h('span', null, t('hintsSet')), seg(t('hintsSet'), [[true, t('on')], [false, t('off')]], () => settings.hints, v => { settings.hints = v; save(); })));
  }
  const haz = n => h('span.haz', { title: `${t('hazard')} ${n}/5`, role: 'img', 'aria-label': `${t('hazard')} ${n}/5` }, [1, 2, 3, 4, 5].map(i => h('i' + (i <= n ? '.on' : ''))));

  const pages = {
    main() {
      const first = training && h('li', null, h('button', { type: 'button', style: `--a:${training.theme.a};--b:${training.theme.b}`, onclick: () => emit({ type: 'start', id: training.id, difficulty: 'easy' }) }, h('strong', null, tx(training.title)), h('span.here', null, t('startHere')), h('small', null, tx(training.place)), h('small.r', null, tx(training.date))));
      const list = h('ul.list', { 'aria-label': t('patrols') }, first, scenarios.map(s => h('li', null, h('button', { type: 'button', style: `--a:${s.theme?.a || '#999'};--b:${s.theme?.b || '#444'}`, onclick: () => api.showBriefing(s) }, h('strong', null, tx(s.title)), haz(s.difficulty || 1), h('small', null, tx(s.place)), h('small.r', null, tx(s.date))))));
      const sets = h('div', { style: 'margin-top:18px', hidden: '' }, settingsBlock()), open = B('link', t('settings'), () => { sets.hidden = !sets.hidden; open.setAttribute('aria-expanded', String(!sets.hidden)); if (!sets.hidden) sets.scrollIntoView({ block: 'nearest' }); settingsOpen = !sets.hidden; }, { 'aria-expanded': 'false' });
      if (settingsOpen) { sets.hidden = false; open.setAttribute('aria-expanded', 'true'); }
      return h('div.main', null, h('h1', { lang: 'en' }, h('span', null, 'Lone'), h('span', null, 'Wolf')), h('p.tag', null, t('tagline')), list,
        h('div.links', null, open, B('link', t('help'), () => api.showHelp()), B('link', t('credits'), () => api.showCredits()), B('link', getLang() === 'tr' ? 'English' : 'Türkçe', () => { const l = getLang() === 'tr' ? 'en' : 'tr'; setLang(l); emit({ type: 'language', value: l, lang: l }); }, { lang: getLang() === 'tr' ? 'en' : 'tr' })), sets,
        h('div.foot', null, `${t('footer')}. ${t('footer2')}.`));
    },
    briefing(s) {
      const note = h('span.diffnote', null, t(settings.difficulty + 'D')), start = () => emit({ type: 'start', id: s.id, difficulty: settings.difficulty });
      return h('div.deskwrap', null, h('article.paper', null, h('h2', null, tx(s.title)),
        h('dl.facts', null, [['date', s.date], ['place', s.place], ['boat', s.boat]].map(([k, v]) => h('div', null, h('dt', null, t(k)), h('dd', null, tx(v))))),
        h('div.two', null, h('section', null, h('h3', null, t('situation')), h('p', null, tx(s.briefing))), h('section', null, h('h3', null, t('orders')), h('ol', null, (s.objectives || []).map(o => h('li', null, tx(o.text ?? o)))))),
        h('section.hist', null, h('h3', null, t('history')), h('p', null, tx(s.history))),
        h('div.actions', null, h('div.diffrow', null, seg(t('difficulty'), ['easy', 'normal', 'hard'].map(d => [d, t(d)]), () => settings.difficulty, d => { settings.difficulty = d; save(); note.textContent = t(d + 'D'); }), note), B('go', t('start'), start, { 'data-focus': '' }), B('link', t('back'), () => api.showMain()))));
    },
    pause() {
      return h('div.center.narrow', null, h('h2', null, t('paused')), h('div.bigs', null, B('big', t('resume'), () => emit({ type: 'resume' }), { 'data-focus': '' }), B('big', t('help'), () => api.showHelp()), B('big', t('restart'), () => emit({ type: 'restart' })), B('big', t('quit'), () => emit({ type: 'quit' }))), settingsBlock());
    },
    result(r) {
      const s = r.stats || {}, tm = Math.round(s.time || 0), two = v => String(v).padStart(2, '0'), ratio = (a, b) => (b ? `${a} / ${b}  (${pct(a / b)})` : t('none'));
      const rows = [['rTime', `${two(Math.floor(tm / 3600))}:${two(Math.floor(tm / 60) % 60)}:${two(tm % 60)}`], ['rTon', `${thousands(s.tonnage || 0)} ${t('grt')}`], ['rSunk', s.sunk?.length ? s.sunk.map(tx).join(', ') : t('none')], ['rTorp', ratio(s.torpedoHits || 0, s.torpedoesFired || 0)], ['rGun', ratio(s.shellHits || 0, s.shellsFired || 0)], ['rHull', pct(s.hull ?? 1)], ['rDet', t(s.detected ? 'yes' : 'no')]];
      return h('div.deskwrap', null, h('article.paper', null, h('div.stamp' + (r.won ? '.won' : ''), null, t(r.won ? 'won' : 'lost')), h('h3', null, t('report')), h('h2', { style: 'margin-right:220px' }, tx(r.title)), h('p', null, tx(r.reason)),
        h('section', null, h('table.stats', null, h('tbody', null, rows.map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, t(k)), h('td', null, v)))))),
        r.rank && h('section', null, h('h3', null, t('rank')), h('div.rank', null, tx(r.rank))),
        h('div.actions', null, B('go', t('again'), () => emit({ type: 'restart' }), { 'data-focus': '' }), B('link', t('quit'), () => emit({ type: 'quit' })))));
    },
    help() {
      const K = (ks, k) => h('div', null, h('span', null, ks.map(x => h('kbd', null, x))), h('span', null, t(k))), sec = (k, ...r) => h('section', null, h('h3', null, t(k)), r);
      return h('div.center', null, h('h2', null, t('helpTitle')), h('div.keys', null,
        sec('helpBasic', K(['W', 'S'], 'kTele'), K(['A', 'D'], 'kRudder'), K(['Q', 'E'], 'kDepth'), K(['Tab'], 'kTarget'), K([t('space')], 'kFire'), K(['V'], 'kV'), K([t('mouse')], 'kLook'), K([t('wheel')], 'kZoom'), K(['Esc'], 'kPause')),
        sec('helpMore', K(['F'], 'kSteer'), K(['C'], 'kCrash'), K(['T'], 'kSilent'), K(['R'], 'kPing'), K(['K'], 'kWatch'), K(['G'], 'kGun'), K(['X'], 'kScope'), K(['Z'], 'kSurf'), K(['1', '2', '3'], 'kViews'), K(['+', '−'], 'kTime'), K(['M'], 'kMute'), K(['H'], 'kHelp'))),
        h('h3', null, t('legend')), h('div.legend', null, ['escort', 'merchant', 'tanker', 'carrier', 'capital'].map(k => h('span', null, h('i', { style: '--c:' + KIND_COLORS[k] }), t(k)))), h('p.tip', null, t('tip')), h('div', null, B('link', t('close'), goBack, { 'data-focus': '' })));
    },
    credits() {
      return h('div.center', null, h('h2', null, t('credits')), h('p.tip', { style: 'margin-top:0' }, `${t('footer')}. ${t('creditsNote')}`), h('h3', null, t('shaderCredits')),
        credits.length ? h('ul.cred', null, credits.map(c => h('li', null, h('span', null, /^https?:/.test(c.url || '') ? h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, tx(c.name)) : tx(c.name)), h('small', null, c.license || ''), h('small', null, tx(c.author)), h('small', null, tx(c.use))))) : h('p', null, t('fontsNone')),
        h('div', { style: 'margin-top:22px' }, B('link', t('back'), goBack, { 'data-focus': '' })));
    },
  };
  let settingsOpen = false;
  function go(name, arg, from = null, keepScroll = false) {
    const wasOpen = api.visible, idx = keepScroll && pageEl ? focusables().indexOf(document.activeElement) : -1; cur = { name, arg }; back = from; pageEl?.remove(); pageEl = h('div.page', { tabindex: -1 }, pages[name](arg)); if (keepScroll) pageEl.style.animation = 'none'; el.append(pageEl); el.dataset.page = name; el.lang = getLang(); el.classList.add('open'); el.setAttribute('aria-label', name === 'main' ? 'Lone Wolf' : pageEl.querySelector('h2')?.textContent || name);
    const f = idx >= 0 ? focusables()[idx] : pageEl.querySelector('[data-focus]') || pageEl; f?.focus({ preventScroll: true }); if (!wasOpen && document.pointerLockElement) document.exitPointerLock?.();
  }
  function goBack() { const b = back; if (b) go(b.name, b.arg); else { api.hide(); emit({ type: 'resume' }); } }
  const focusables = () => [...pageEl.querySelectorAll('button, input, a[href]')].filter(n => n.offsetParent);
  // Capture phase: while the menu is open it owns Esc, Tab, arrows, Enter and Space, so game keys never fire underneath.
  addEventListener('keydown', e => {
    if (!api.visible) return; const k = e.key; let take = true;
    if (k === 'Escape') { if (cur.name === 'pause') emit({ type: 'resume' }); else if (cur.name === 'briefing') api.showMain(); else if (cur.name === 'help' || cur.name === 'credits') goBack(); }
    else if ((k === 'h' || k === 'H') && cur.name === 'help') goBack(); else if ((k === 'p' || k === 'P') && cur.name === 'pause') emit({ type: 'resume' });
    else if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Tab') { if (document.activeElement?.type === 'range' && k !== 'Tab') { e.stopPropagation(); return; } const f = focusables(), i = f.indexOf(document.activeElement), d = k === 'ArrowUp' || (k === 'Tab' && e.shiftKey) ? -1 : 1; f[(i + d + f.length) % f.length]?.focus(); }
    else if (k === 'm' || k === 'M') { settings.muted = !settings.muted; emit({ type: 'mute' }); } else take = false;
    if (take) e.preventDefault(); e.stopPropagation();
  }, true);
  onLang(() => { if (cur && api.visible) go(cur.name, cur.arg, back, true); });
  return Object.assign(api, {
    el, settings, on: fn => { fns.push(fn); return () => fns.splice(fns.indexOf(fn), 1); },
    showMain() { go('main'); }, showBriefing(s) { go('briefing', typeof s === 'string' ? scenarios.find(x => x.id === s) : s); }, showPause() { go('pause'); }, showResult(r) { go('result', r); },
    // From the main or pause page help returns there; opened in game it closes and emits 'resume'.
    showHelp() { if (!(api.visible && cur.name === 'help')) go('help', null, api.visible ? { ...cur } : null); }, showCredits() { go('credits', null, api.visible ? { ...cur } : null); },
    hide() { el.classList.remove('open'); if (el.contains(document.activeElement)) document.activeElement.blur(); },
  });
}
