// In desktop/: npx electron review/mac.mjs [open way land erase mark size copy trail random game]. Measures what short.mjs lists, with this computer's own
// graphics card. It starts the dev server, opens a window on top of the others and closes it by itself. The levels are made up,
// and the window has a folder of its own that is thrown away, so nothing anyone has made is touched.
import { app, BrowserWindow, powerMonitor, screen } from 'electron';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import plan from './short.mjs';

const here = dirname(fileURLToPath(import.meta.url)), home = mkdtempSync(join(tmpdir(), 'squad-review-')), tools = readFileSync(join(here, 'page.js'), 'utf8'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.setPath('userData', home), app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(async () => {
  const url = 'http://localhost:5298', server = spawn('npx', ['vite', '--port', '5298', '--strictPort'], { cwd: dirname(dirname(here)), stdio: 'ignore', detached: true });
  let bad = 0, win;
  try {
    for (let i = 0; i < 150; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await wait(200); }
    const { workArea, scaleFactor, displayFrequency } = screen.getPrimaryDisplay();
    win = new BrowserWindow({ ...workArea, show: false, webPreferences: { backgroundThrottling: false } });
    win.webContents.setAudioMuted(true), win.setAlwaysOnTop(true, 'screen-saver'), win.showInactive();
    console.log(`${workArea.width} × ${workArea.height}, ${scaleFactor} px a point, ${displayFrequency} a second at most, ${powerMonitor.isOnBatteryPower() ? 'on battery' : 'plugged in'}, Chromium ${process.versions.chrome}`);
    const kept = new Map(), ev = (f, ...a) => win.webContents.executeJavaScript(`(${f})(${a.length ? JSON.stringify(a.length > 1 ? a : a[0]) : ''})`);
    const go = async (path, ms) => { await win.loadURL(url + path); await win.webContents.executeJavaScript(`${tools}; 0`); await wait(ms); };
    const level = async (how) => {
      const k = JSON.stringify(how);
      if (!kept.has(k)) kept.set(k, { r: await ev((how) => review.keep(how), how), l: await ev(() => localStorage.getItem('crazy-squad/editor')) });
      const { r, l } = kept.get(k);
      await ev((l) => { localStorage.setItem('crazy-squad/editor', l), sessionStorage.setItem('crazy-squad/draft', JSON.stringify(JSON.parse(l).levels[0])), addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true); }, l);
      return r;
    };
    await go('/editor.html', 1500), await go('/?map=iso', 4000); // the dev server gets everything ready the first time
    const args = process.argv.slice(2).filter((a) => /^[a-z]+$/.test(a));
    await plan({ go, level, ev, log: (...a) => console.log(...a), args });
    if (await ev(() => document.hidden)) console.log('The window was covered, so this says little.');
  } catch (e) { console.error(e), (bad = 1); }
  try { process.kill(-server.pid); } catch { /* it is gone */ }
  win?.destroy(), rmSync(home, { recursive: true, force: true }), app.exit(bad);
});
