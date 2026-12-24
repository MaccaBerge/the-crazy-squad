// npm run speed: how smoothly the editor moves on this computer, with its own graphics card. It starts the dev server (or takes the
// address of one that runs), opens a window on top of the others for a minute or two (--sizes=32,512 for fewer levels), moves and zooms by itself, and says what every frame took. Levels are made
// up in the page, and nothing you have made is touched: the window has a folder of its own, which is thrown away.

import { app, BrowserWindow, screen } from 'electron';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(join(tmpdir(), 'squad-speed-')), given = process.argv.find((a) => a.startsWith('http')), only = process.argv.find((a) => a.startsWith('--sizes='))?.slice(8).split(',').map(Number);
app.setPath('userData', home);
app.commandLine.appendSwitch('disable-renderer-backgrounding');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Everything here runs in the page. */
const tools = async (size) => {
  const [lf, g] = await Promise.all([import('/src/world/levelFile.ts'), import('/src/world/painterly/groves.ts')]);
  const l = lf.newPainterly('Speed', size), m = l.grid, one = Math.min(size, 64), part = lf.newPainterly('Part', one);
  const shape = (grid) => { for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) { const t = grid.tiles[y * grid.w + x]; if (x % 32 > 26 && x % 32 < 30) Object.assign(t, y % 32 === 16 ? { ground: 'bridge' } : { water: true, ground: 'water' }); else if (x % 32 < 6 && y % 32 < 12) t.h = 2; } };
  shape(m), shape(part.grid);
  const taken = new Set(part.grid.tiles.flatMap((t, i) => (t.ground !== 'grass' || Math.floor(i / one) % 32 === 16 ? [i] : [])));
  const grown = g.scatter(part.grid, { ...g.DEFAULT_GROVE, solids: true, density: 200 }, part.grid.tiles.keys(), { standing: [], taken, guarded: taken });
  Object.assign(l.things[0], { x: size >> 1, y: 16 });
  for (let y = 0; y < size; y += one) for (let x = 0; x < size; x += one) for (const t of grown) l.things.push({ ...t, x: t.x + x, y: t.y + y });
  localStorage.setItem('crazy-squad/editor', JSON.stringify({ levels: [lf.writeLevel(l)], open: 0 }));
  addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true);
  return l.things.length;
};
const measure = async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), view = document.getElementById('view'), at = { clientX: innerWidth / 2, clientY: innerHeight / 2 }, rest = document.getElementById('fit').dataset;
  const scale = () => +(/(\d+(\.\d+)?)×/.exec(rest.name ?? '')?.[1] ?? 0);
  let work = 0;
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf((n) => { const a = performance.now(); f(n), (work += performance.now() - a); });
  const { gl } = (() => { const c = document.getElementById('screen'); return { gl: c?.getContext('webgl') }; })(), dot = new Uint8Array(4);
  const run = (ms, act, wait) => new Promise((done) => {
    const gaps = [], works = [], cards = [], began = performance.now();
    let last = 0, n = 0;
    const go = (now) => {
      if (last) gaps.push(now - last), works.push(work);
      // Asking for a pixel waits until the graphics card has drawn all it was asked to.
      if (wait && last) { const a = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot), cards.push(performance.now() - a); }
      (last = now), (work = 0), act?.(n++);
      if (now - began < ms) return raf(go);
      const q = (list, k) => +([...list].sort((a, b) => a - b)[Math.floor(list.length * k)] ?? 0).toFixed(1);
      done({ fps: Math.round((1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0)), usual: q(gaps, 0.5), slow: q(gaps, 0.95), worst: q(gaps, 0.9999), work: q(works, 0.5), workSlow: q(works, 0.95), card: q(cards, 0.5), cardSlow: q(cards, 0.95) });
    };
    raf(go);
  });
  const wheel = (dx, dy, how = {}) => view.dispatchEvent(new WheelEvent('wheel', { ...at, deltaX: dx, deltaY: dy, bubbles: true, cancelable: true, ...how }));
  const there = (n) => (Math.floor(n / 60) % 2 ? -1 : 1), pan = (n) => wheel(14 * there(n), 7 * there(n)), out = [];
  view.dispatchEvent(new PointerEvent('pointermove', { ...at, bubbles: true, pointerId: 1, pointerType: 'mouse' }));
  while (document.getElementById('out').click(), await wait(60), scale() > 0.3 && out.push(scale()) < 9);
  out.length = 0;
  await wait(1500);
  for (let last = -1; scale() !== last; document.getElementById('in').click(), await wait(700)) {
    last = scale();
    out.push({ zoom: last, still: await run(900), moving: await run(1800, pan), card: await run(900, pan, true) });
  }
  // Zooming all the way out and in again, a step every fifth of a second, as with two fingers.
  out.push({ zooming: await run(6000, (n) => { if (n % 12 === 0) wheel(0, Math.floor(n / 84) % 2 ? -16 : 16, { ctrlKey: true }); }) });
  out[0].hidden = document.hidden;
  return out;
};

app.whenReady().then(async () => {
  let server, url = given;
  if (!url) {
    const root = dirname(dirname(fileURLToPath(import.meta.url)));
    (url = 'http://localhost:5297'), (server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', '5297', '--strictPort'], { cwd: root, stdio: 'ignore', detached: true }));
    for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await wait(200); }
  }
  const { workArea, scaleFactor, displayFrequency } = screen.getPrimaryDisplay();
  const win = new BrowserWindow({ ...workArea, show: false, webPreferences: { backgroundThrottling: false } });
  win.setAlwaysOnTop(true, 'screen-saver'), win.showInactive();
  let bad = 0;
  let hidden = 0;
  try {
    console.log(`${workArea.width} × ${workArea.height}, ${scaleFactor} px a point, ${displayFrequency} frames a second at most`);
    for (const size of only ?? [32, 128, 512]) {
      await win.loadURL(`${url}/editor.html`), await wait(800);
      const things = await win.webContents.executeJavaScript(`(${tools})(${size})`);
      await win.loadURL(`${url}/editor.html`), await wait(2500);
      console.log(`\n${size} × ${size}, ${things} things. In ms: usual / slowest 5 in 100 / worst, and the work on the processor. Then what the graphics card takes`);
      const show = (r) => `${r.fps} a second, ${r.usual} / ${r.slow} / ${r.worst}, work ${r.work} / ${r.workSlow}`;
      for (const r of await win.webContents.executeJavaScript(`(${measure})()`)) hidden ||= r.hidden, console.log(r.zooming ? `  zooming     ${show(r.zooming)}` : `  ${`${r.zoom}×`.padEnd(5)} still ${show(r.still)}\n        moving ${show(r.moving)}, graphics card ${r.card.card} / ${r.card.cardSlow}`);
    }
    if (hidden) console.log('\nThe window was covered, so this says little.');
  } catch (e) { console.error(e), (bad = 1); }
  if (server) try { process.kill(-server.pid); } catch { /* it is gone */ }
  win.destroy(), rmSync(home, { recursive: true, force: true }), app.exit(bad);
});
