// node tools/perf.mjs <scenario,...> [WxH] [quality]  - cost of a frame (CPU + GPU) per view, and of each part by switching it off.
// Frames are stepped by hand and flushed with readPixels; the fastest quarter is averaged, because other programs only ever add time.
import puppeteer from 'puppeteer-core'; import { slot } from './slot.mjs';
const ids = (process.argv[2] || 'convoy').split(','), [w, h] = (process.argv[3] || '1920x1080').split('x').map(Number), quality = process.argv[4] || 'high';
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 75000 * ids.length).unref();
const release = await slot('gpu'), b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] });
try { for (const id of ids) { const t0 = Date.now(), p = await b.newPage(); await p.setViewport({ width: w, height: h }); p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.evaluateOnNewDocument(q => localStorage.setItem('lonewolf.settings', JSON.stringify({ quality: q })), quality);
  await p.goto(`http://localhost:${process.env.PORT || 5199}/index.html?play=${id}&diff=easy`); await p.waitForFunction('window.__ready && window.__sk?.mode==="play"', { timeout: 60000 }); const load = Date.now() - t0;
  console.log(id, w + 'x' + h, quality, 'load', load, JSON.stringify(await p.evaluate(async () => {
    const k = __sk, out = {}, gl = k.renderer.getContext(), px = new Uint8Array(4); k.renderer.setAnimationLoop(null); k.post.setAdaptive?.(false); let clock = performance.now();
    const ms = (n = 28) => { const a = []; for (let i = 0; i < n + 3; i++) { const t = performance.now(); k.frame(clock += 16.7); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 2) a.push(performance.now() - t); } a.sort((x, y) => x - y); const m = a.slice(0, n >> 2); return +(m.reduce((x, y) => x + y) / m.length).toFixed(1); };
    const o = k.sim.sub, t = k.sim.ships.find(s => s.objective && !s.gone) || k.sim.ships[0]; k.sim.selectTarget(t.id); k.look.bearing = Math.atan2(t.x - o.x, -(t.z - o.z));
    for (const v of ['bridge', 'binoculars', 'gun', 'scope']) { k.setView(v); out[v] = ms(); }
    k.setView('bridge'); const base = ms(), off = (n, f, g) => { f(); out['-' + n] = +(base - ms(20)).toFixed(1); g(); };
    off('ocean', () => k.ocean.mesh.visible = false, () => k.ocean.mesh.visible = true);
    for (const f of ['ocean', 'env', 'world']) { const u = k[f].update; if (f !== 'world') off(f + 'Update', () => k[f].update = () => { }, () => k[f].update = u); }
    const r = k.post.render; off('allRender', () => k.post.render = () => { }, () => k.post.render = r);
    return out; }))); await p.close(); } } finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); b.process()?.kill('SIGKILL'); release(); process.exit(process.exitCode || 0); }
