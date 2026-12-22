// The Mac app: one window round the level editor. The built game and editor travel inside it, so Play works offline.
// Files are handled in files.mjs; the page reaches them only through preload.cjs.

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, shell } from 'electron';
import { ICLOUD_FOLDER, readIf, shareLevel, siteFile, workFiles, writeSafely } from './files.mjs';

const ORIGIN = 'squad://editor', PAGE = `${ORIGIN}/editor.html`;
const site = app.isPackaged ? join(process.resourcesPath, 'site') : join(import.meta.dirname, '../dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.tmj': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.svg': 'image/svg+xml' };

// A real origin, so storage and the game's frame work as they do on a website.
protocol.registerSchemesAsPrivileged([{ scheme: 'squad', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let win;
const settingsFile = () => join(app.getPath('userData'), 'settings.json');
const settings = () => { try { return JSON.parse(readIf(settingsFile()) ?? '{}'); } catch { return {}; } };

/** The shared level folder, if it is known and there. It is never made here: a second folder would not be the shared one. */
function levelFolder() {
  const { folder } = settings();
  return [folder, ICLOUD_FOLDER].find((f) => typeof f === 'string' && existsSync(f));
}
async function chooseFolder() {
  const { filePaths: [folder] } = await dialog.showOpenDialog(win, {
    message: 'Choose the folder you share levels in', buttonLabel: 'Use this folder', properties: ['openDirectory', 'createDirectory'],
  });
  if (folder) writeSafely(settingsFile(), JSON.stringify({ ...settings(), folder }));
  return folder;
}

/** Answers the editor page itself, and nobody else: not a frame, not another address. */
const answer = (channel, how, work) => ipcMain[how](channel, (event, ...args) => {
  const trusted = event.senderFrame === win?.webContents.mainFrame && event.senderFrame?.url.startsWith(`${ORIGIN}/`);
  const run = () => { if (!trusted) throw new Error('Not allowed.'); return work(...args); };
  const failed = (e) => ({ error: e.message });
  if (how === 'handle') return (async () => ({ value: await run() }))().catch(failed);
  try { event.returnValue = { value: run() }; } catch (e) { event.returnValue = failed(e); }
});

function menu() {
  // No Undo or Redo here: a menu item would take ⌘Z away from the editor.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Show Shared Folder', click: async () => { const f = levelFolder() ?? await chooseFolder(); if (f) shell.openPath(f); } },
      { label: 'Change Shared Folder…', click: chooseFolder },
      { type: 'separator' }, { role: 'close' },
    ] },
    { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }])] },
    { role: 'windowMenu' },
  ]));
}

function open() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 760, minHeight: 560, backgroundColor: '#191a1b', show: false,
    webPreferences: { preload: join(import.meta.dirname, 'preload.cjs') }, // sandboxed and isolated, as Electron does by default
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-frame-navigate', (e) => { if (!e.url.startsWith(`${ORIGIN}/`)) e.preventDefault(); });
  win.on('closed', () => { win = undefined; });
  win.loadURL(PAGE);
  if (process.env.SQUAD_CHECK) check();
}

/** For the build (SQUAD_CHECK=1): opens the editor and the game in it, and quits with 0 if both came up. */
async function check() {
  const ask = (js) => win.webContents.executeJavaScript(js);
  const until = async (js) => { for (let i = 0; i < 300; i++) { if (await ask(js).catch(() => false)) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`Never true: ${js}`); };
  try {
    await until("!document.getElementById('loading') && !!window.desktop");
    await ask("document.getElementById('from').click()");
    await until("!!document.getElementById('game')?.contentDocument?.querySelector('canvas')");
    console.log('The editor and the game both opened.');
    app.exit(0);
  } catch (e) { console.error(e); app.exit(1); }
}

// One window, or two would save over each other.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    protocol.handle('squad', async ({ url }) => {
      const { host, pathname } = new URL(url), file = host === 'editor' ? siteFile(site, pathname) : undefined;
      try {
        if (!file) throw new Error('outside the site');
        return new Response(await readFile(file), { headers: { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' } });
      } catch { return new Response('Not found', { status: 404 }); }
    });

    const work = workFiles(join(app.getPath('userData'), 'Work'));
    answer('work:get', 'on', work.getItem);
    answer('work:set', 'on', work.setItem);
    answer('level:share', 'handle', async (name, text) => {
      const folder = levelFolder() ?? await chooseFolder();
      if (!folder) throw new Error('No shared folder is chosen.');
      return { folder: basename(folder), replaced: shareLevel(folder, String(name), String(text)).replaced };
    });
    answer('level:pick', 'handle', async () => {
      const { filePaths: [file] } = await dialog.showOpenDialog(win, { defaultPath: levelFolder(), filters: [{ name: 'Levels', extensions: ['json'] }], properties: ['openFile'] });
      return file ? readFile(file, 'utf8') : undefined;
    });

    menu();
    open();
  });
}
