// npm run speed: how smoothly the editor moves on this computer, with its own graphics card. It starts the dev server (or takes the
// address of one that runs), opens a window on top of the others for a minute or two (--sizes=32,512 for fewer levels), moves and zooms by itself, and says what every frame took. With --lamps=60,240 it
// is night in a level with so many lamps to every 650 × 450 px, and the game is measured too, with the squad walking. With --over=height
// the land has hills and that switch in View is on (way, feet, order and dogs work too). Levels are made
// up in the page, and nothing you have made is touched: the window has a folder of its own, which is thrown away.

import { app, BrowserWindow, screen } from 'electron';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(join(tmpdir(), 'squad-speed-')), given = process.argv.find((a) => a.startsWith('http')), numbers = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3).split(',').map(Number), only = numbers('sizes'), night = numbers('lamps'), over = process.argv.find((a) => a.startsWith('--over='))?.slice(7);
app.setPath('userData', home);
app.commandLine.appendSwitch('disable-renderer-backgrounding');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Everything here runs in the page. */
const tools = async (size, lamps, over) => {
  const [lf, g] = await Promise.all([import('/src/world/levelFile.ts'), import('/src/world/painterly/groves.ts')]);
  const l = lf.newPainterly('Speed', size), m = l.grid, one = Math.min(size, 64), part = lf.newPainterly('Part', one);
  const shape = (grid) => { for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) { const t = grid.tiles[y * grid.w + x]; if (x % 32 > 26 && x % 32 < 30) Object.assign(t, y % 32 === 16 ? { ground: 'bridge' } : { water: true, ground: 'water' }); else if (over) t.h = Math.round(3.5 + 3.5 * Math.sin((x % 64) * Math.PI / 16) * Math.cos((y % 64) * Math.PI / 16)); else if (x % 32 < 6 && y % 32 < 12) t.h = 2; } };
  shape(m), shape(part.grid);
  const taken = new Set(part.grid.tiles.flatMap((t, i) => (t.ground !== 'grass' || Math.floor(i / one) % 32 === 16 ? [i] : [])));
  const grown = g.scatter(part.grid, { ...g.DEFAULT_GROVE, solids: true, density: 200 }, part.grid.tiles.keys(), { standing: [], taken, guarded: taken });
  Object.assign(l.things[0], { x: size >> 1, y: 16 });
  for (let y = 0; y < size; y += one) for (let x = 0; x < size; x += one) for (const t of grown) l.things.push({ ...t, x: t.x + x, y: t.y + y });
  // A dog on every 1000th tile or so, up to 300 of them, where there is grass.
  if (over === 'dogs') for (let n = 0, id = 1; n < Math.min(300, Math.ceil(size * size / 1000)); n++) { const k = Math.imul(n + 1, 2654435761) >>> 0, x = k % size, y = (k >>> 10) % size; if (m.tiles[y * size + x].ground === 'grass') l.things.push({ kind: 'bruiser', x, y, id: 1e6 + id++ }); }
  if (lamps !== undefined) {
    l.light = { ...l.light, time: 23, moves: false }, l.things = l.things.filter((t) => t.kind === 'start');
    // Evenly over the screen, where a tile is 32 px wide and 16 high. The checks count what a view of 650 × 450 px holds.
    const apart = Math.sqrt((650 * 450) / Math.max(1, lamps) / 2), taken = new Set(), colours = ['amber', 'white', 'blue', 'red'];
    if (lamps) for (let j = 0, n = 0; j * apart < size * 16; j++) for (let i = 0; i * apart * 2 < size * 32; i++) {
      const u = (i + (j % 2) / 2) * apart * 2 - size * 16, v = j * apart, x = Math.floor((v / 8 + u / 16) / 2), y = Math.floor((v / 8 - u / 16) / 2), t = m.tiles[y * size + x];
      if (x >= 0 && y >= 0 && x < size && y < size && t?.ground === 'grass' && !taken.has(y * size + x)) taken.add(y * size + x), l.things.push({ kind: n % 6 ? 'lantern' : 'campfire', x, y, lamp: { colour: colours[n % 4], reach: 100, bright: 100, steady: false } }), n++;
    }
  }
  localStorage.setItem('crazy-squad/editor', JSON.stringify({ levels: [lf.writeLevel(l)], open: 0 })), sessionStorage.setItem('crazy-squad/draft', JSON.stringify(lf.writeLevel(l)));
  addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true);
  return l.things.length;
};
const measure = async (game, few, over) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), view = document.getElementById('view'), at = { clientX: innerWidth / 2, clientY: innerHeight / 2 }, rest = document.getElementById('fit')?.dataset ?? {};
  const scale = () => +(/(\d+(\.\d+)?)×/.exec(rest.name ?? '')?.[1] ?? 0);
  let work = 0;
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf((n) => { const a = performance.now(); f(n), (work += performance.now() - a); });
  const { gl } = (() => { const c = game ? document.querySelector('canvas') : document.getElementById('screen'); return { gl: c?.getContext('webgl') ?? c?.getContext('webgl2') }; })(), dot = new Uint8Array(4);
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
  if (game) {
    const key = (type, code, keyCode) => dispatchEvent(Object.assign(new KeyboardEvent(type, { code, key: code.slice(-1).toLowerCase(), keyCode, bubbles: true })));
    const still = await run(2500);
    let on = 0;
    const walk = (n) => { const way = [['KeyD', 68], ['KeyS', 83], ['KeyA', 65], ['KeyW', 87]][Math.floor(n / 70) % 4]; if (on !== way[0]) { if (on) key('keyup', on, { KeyD: 68, KeyS: 83, KeyA: 65, KeyW: 87 }[on]); key('keydown', ...way), (on = way[0]); } };
    return { hidden: document.hidden, size: `${gl.drawingBufferWidth} × ${gl.drawingBufferHeight}`, still, walking: await run(5000, walk), card: await run(2500, walk, true) };
  }
  if (over) { const b = document.getElementById('viewbtn'); b.click(), await wait(100), document.querySelector(`[data-over=${over}]`).click(), await wait(100), b.click(), await wait(1500); }
  const wheel = (dx, dy, how = {}) => view.dispatchEvent(new WheelEvent('wheel', { ...at, deltaX: dx, deltaY: dy, bubbles: true, cancelable: true, ...how }));
  const there = (n) => (Math.floor(n / 60) % 2 ? -1 : 1), pan = (n) => wheel(14 * there(n), 7 * there(n)), out = [];
  view.dispatchEvent(new PointerEvent('pointermove', { ...at, bubbles: true, pointerId: 1, pointerType: 'mouse' }));
  while (document.getElementById('out').click(), await wait(60), scale() > 0.3 && out.push(scale()) < 9);
  out.length = 0;
  await wait(1500);
  for (let last = -1; scale() !== last; document.getElementById('in').click(), await wait(700)) {
    last = scale();
    if (few && last < 0.9) continue; // from further away, squares painted before are laid down
    if (few && last > 2.1) break;
    out.push({ zoom: last, still: await run(900), moving: await run(1800, pan), card: await run(900, pan, true) });
  }
  if (!few) document.getElementById('fit').click(), await wait(100), out.push({ zoom: scale(), still: await run(1500), moving: await run(1800, pan), card: await run(900, pan, true) }); // all of it at once, from the moment it is asked for
  if (few) return (out[0].hidden = document.hidden), out;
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
    for (const [size, lamps] of night ? night.map((n) => [only?.[0] ?? 64, n]) : (only ?? [32, 128, 512]).map((n) => [n])) {
      await win.loadURL(`${url}/editor.html`), await wait(800);
      const things = await win.webContents.executeJavaScript(`(${tools})(${size}, ${lamps}, ${JSON.stringify(over)})`);
      await win.loadURL(`${url}/editor.html`), await wait(2500);
      console.log(`\n${size} × ${size}, ${things} things${over ? `, View shows ${over}` : ''}${lamps === undefined ? '' : `, at night, ${lamps} lamps to 650 × 450 px, as Checks counts them`}. In ms: usual / slowest 5 in 100 / worst, and the work on the processor. Then what the graphics card takes`);
      const show = (r) => `${r.fps} a second, ${r.usual} / ${r.slow} / ${r.worst}, work ${r.work} / ${r.workSlow}`;
      for (const r of await win.webContents.executeJavaScript(`(${measure})(false, ${lamps !== undefined}, ${JSON.stringify(over)})`)) (hidden ||= r.hidden), console.log(r.zooming ? `  zooming     ${show(r.zooming)}` : `  ${`${r.zoom}×`.padEnd(5)} still ${show(r.still)}\n        moving ${show(r.moving)}, graphics card ${r.card.card} / ${r.card.cardSlow}`);
      if (lamps === undefined) continue;
      await win.loadURL(`${url}/?map=iso&level=draft`), await wait(5000);
      const g = await win.webContents.executeJavaScript(`(${measure})(true)`);
      (hidden ||= g.hidden), console.log(`  game, ${g.size}\n        still ${show(g.still)}\n        walking ${show(g.walking)}, graphics card ${g.card.card} / ${g.card.cardSlow}`);
    }
    if (hidden) console.log('\nThe window was covered, so this says little.');
  } catch (e) { console.error(e), (bad = 1); }
  if (server) try { process.kill(-server.pid); } catch { /* it is gone */ }
  win.destroy(), rmSync(home, { recursive: true, force: true }), app.exit(bad);
});
