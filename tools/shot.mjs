// node tools/shot.mjs "/dev/ocean.html?sun=10" shots/ocean.png [--wait=1500] [--size=1280x720] [--eval="js run before the shot"]
// Prints console errors, shader errors, the eval result and measured frame time.
import puppeteer from 'puppeteer-core';
import { slot } from './slot.mjs';
import { mkdirSync } from 'node:fs'; import { dirname } from 'node:path';
const [url, out, ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map(a => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const [w, h] = (o.size || '1280x720').split('x').map(Number);
const release = await slot('gpu');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', `--window-size=${w},${h}`] });
try {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  const seen = new Set(); const log = s => { if (!seen.has(s)) { seen.add(s); console.log(s.slice(0, 1500)); } };
  p.on('console', m => ['error', 'warn', 'warning'].includes(m.type()) && log(`[${m.type()}] ${m.text()}`)); p.on('pageerror', e => log('[pageerror] ' + (e.stack || e))); p.on('requestfailed', r => log('[failed] ' + r.url()));
  await p.goto('http://localhost:5199' + url, { waitUntil: 'load' });
  await p.waitForFunction('window.__ready === true', { timeout: 45000 }).catch(() => log('[timeout] window.__ready never became true'));
  if (o.eval) console.log('eval:', JSON.stringify(await p.evaluate(o.eval)));
  await new Promise(r => setTimeout(r, +(o.wait || 1200)));
  console.log('ms/frame:', await p.evaluate(() => new Promise(r => { let n = 0, t0; const f = t => { if (!n++) t0 = t; n > 30 ? r(((t - t0) / 30).toFixed(1)) : requestAnimationFrame(f); }; requestAnimationFrame(f); })));
  if (out) { mkdirSync(dirname(out), { recursive: true }); await p.screenshot({ path: out }); console.log('saved', out); }
} finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); b.process()?.kill('SIGKILL'); release(); process.exit(process.exitCode || 0); }
