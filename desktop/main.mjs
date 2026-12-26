// The Mac app: one window round the level editor. The built game and editor travel inside it, so Play works offline.
// Files are handled in files.mjs; the page reaches them only through preload.cjs.

import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { basename, extname, join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, shell } from 'electron';
import { doneArt, keepArt, packages, prepare, watchInbox } from './art.mjs';
import { check, checkHome } from './check.mjs';
import { CODE_PAGE, github, REPO } from './github.mjs';
import { FIRST, template } from './menu.mjs';
import { inviteIn, project } from './project.mjs';
import { nextLook, RELEASE, updates } from './updates.mjs';
import { ICLOUD_FOLDER, readIf, shareLevel, siteFile, workFiles, writeSafely } from './files.mjs';

const ORIGIN = 'squad://editor', PAGE = `${ORIGIN}/editor.html`;
const bundled = app.isPackaged ? join(process.resourcesPath, 'site') : join(import.meta.dirname, '../dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.tmj': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.svg': 'image/svg+xml' };

// A real origin, so storage and the game's frame work as they do on a website.
protocol.registerSchemesAsPrivileged([{ scheme: 'squad', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const trial = process.env.SQUAD_CHECK ? checkHome() : undefined; // its own files, so it never touches real levels
if (trial) app.setPath('userData', trial);

let win;
/** Newer sites from GitHub, one build number at a time. SQUAD_UPDATES=<address of an update.json> looks elsewhere; an app run from the code looks only there. */
const PATIENCE = trial ? 10_000 : 30_000;
const address = process.env.SQUAD_UPDATES ?? (app.isPackaged || trial ? `${RELEASE}/download/editor/update.json` : undefined);
mkdirSync(join(app.getPath('userData'), 'Updates'), { recursive: true });
/** A trial only pretends to reach GitHub: check.mjs puts files `online`. */
const pretend = { online: {}, now: () => sites.site, look: () => look(), menu: () => Menu.getApplicationMenu() };
const pretended = async (from) => { const f = pretend.online[from.split('/').pop()]; return new Response(f, { status: f ? 200 : 404 }); };
const sites = updates({ folder: join(app.getPath('userData'), 'Updates'), bundled, url: address, fetch: trial ? pretended : (...a) => net.fetch(...a) });
let news = {}; // what the last look brought: { newApp } when a newer app is needed
let looking, patience, told = '', lookTimer, looked = 0, fails = 0;

const offer = () => ({ ready: !!sites.waiting, newApp: !!news.newApp, build: sites.waiting, notes: sites.waiting ? sites.notes : [] });
/** Looks for a newer site, and tells the page when there is one. Being offline is no trouble: it looks again later. */
const look = () => looking ??= (address ? sites.check() : Promise.resolve({})).then((n) => { news = n; const now = `${sites.waiting} ${!!n.newApp}`; if (now !== told) (told = now), tell(); }).finally(() => { looking = undefined; });
const quietly = () => look().then(() => { fails = 0; }, (e) => { fails++; console.warn(`No update: ${e.message}`); });
/** Looks now, and again and again (nextLook). One small request at a time, here and not in the page, so the editor never waits for it. */
async function keepLooking() {
  clearTimeout(lookTimer), (looked = Date.now());
  await quietly();
  clearTimeout(lookTimer);
  lookTimer = setTimeout(keepLooking, nextLook(!!win?.isFocused(), fails));
}
const tell = () => { if (win) win.webContents.send('update', offer()); };

/** Shows the newest site. The page saves the level before it goes. */
function turnTo() {
  const levels = join(app.getPath('userData'), 'Work/levels.json');
  if (existsSync(levels)) copyFileSync(levels, join(app.getPath('userData'), 'Work/levels-before-update.json'));
  sites.use();
  win.webContents.reloadIgnoringCache();
  expectStart();
}
/** The page says when it is up (`started`). If it never does, the site before it comes back. */
function expectStart() {
  clearTimeout(patience);
  patience = setTimeout(() => { if (win && sites.failed()) { console.warn(`Back to build ${sites.build}.`); win.webContents.reloadIgnoringCache(); expectStart(); } }, PATIENCE);
}
async function lookNow() {
  const say = (message, detail) => dialog.showMessageBox(win, { message, detail });
  try { await look(); } catch { return say('No answer from GitHub.', 'Check that you are online, and try again.'); }
  if (sites.waiting || news.newApp) say('There is a new version.', 'Press the button at the top left of the editor when it suits you.');
  else say('You have the newest version.', `Build ${sites.build}`);
}
const update = () => (sites.waiting ? turnTo() : news.newApp && shared.address().then((at) => shell.openExternal(at ? `${at}/app` : RELEASE)));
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

/** The art folder, once it is chosen (art.mjs). */
function artFolder() {
  const { artFolder: folder } = settings();
  return typeof folder === 'string' && existsSync(folder) ? folder : undefined;
}
let unwatch;
/** Puts the newest rules in the art folder, and tells the page when its inbox changes. */
function openArt() {
  const folder = artFolder();
  unwatch?.(), (unwatch = undefined);
  if (!folder) return;
  try { prepare(folder, join(sites.site, 'art-kit')); } catch (e) { console.warn(`The art folder: ${e.message}`); }
  unwatch = watchInbox(folder, () => win?.webContents.send('art'));
  return basename(folder);
}
async function chooseArt() {
  const { filePaths: [folder] } = await dialog.showOpenDialog(win, {
    message: 'Choose the folder ChatGPT and Codex save art in', buttonLabel: 'Use this folder', properties: ['openDirectory', 'createDirectory'],
  });
  if (folder) writeSafely(settingsFile(), JSON.stringify({ ...settings(), artFolder: folder }));
  return folder ? openArt() : undefined;
}
const inArt = (work) => (...args) => { const folder = artFolder(); if (!folder) throw new Error('The art folder is not there.'); return work(folder, ...args); };

/** Where a key is kept: locked with the Mac's own keychain. The page never gets to see one. */
const keep = (name) => {
  const file = () => join(app.getPath('userData'), name);
  return {
    get: async () => { const locked = readIf(file()); return locked ? (await safeStorage.decryptStringAsync(Buffer.from(locked, 'base64'))).result : null; },
    async set(text) {
      if (text === undefined) return rmSync(file(), { force: true });
      if (!await safeStorage.isAsyncEncryptionAvailable()) throw new Error('This computer can\'t keep the key safe, so it was not saved.');
      writeSafely(file(), (await safeStorage.encryptStringAsync(text)).toString('base64'));
    },
  };
};
/** GitHub (github.mjs). */
const hub = github({
  fetch: trial ? (...a) => pretend.github(...a) : (...a) => net.fetch(...a),
  store: keep('github.key'),
});
/** The shared project (project.mjs). Where it is comes with the site, so an update can move it. SQUAD_PROJECT=<address> looks elsewhere. */
const shared = project({
  fetch: trial ? (...a) => pretend.project(...a) : (...a) => net.fetch(...a),
  store: keep('project.key'), token: () => hub.token(), mac: hostname().replace(/\.local$/, ''),
  address: () => { if (process.env.SQUAD_PROJECT) return process.env.SQUAD_PROJECT; try { return JSON.parse(readIf(join(sites.site, 'project.json')) ?? '{}').address; } catch { return undefined; } },
});
let invite; // the code of an invite link, until the page asks for it
app.on('open-url', (event, url) => {
  const code = inviteIn(url);
  event.preventDefault();
  if (!code) return;
  invite = code;
  if (win) win.webContents.send('invite'), win.isMinimized() && win.restore(), win.focus();
  else if (app.isReady()) open();
});
const tellHub = (state) => win?.webContents.send('github', state);
async function connect(client) {
  const { code, done } = await hub.connect(String(client));
  done.then((who) => { if (who) tellHub({ who }), win?.focus(); }, (e) => tellHub({ error: e.message }));
  if (!trial) shell.openExternal(CODE_PAGE);
  return code;
}

/** Answers the editor page itself, and nobody else: not a frame, not another address. */
const answer = (channel, how, work) => ipcMain[how](channel, (event, ...args) => {
  const trusted = event.senderFrame === win?.webContents.mainFrame && event.senderFrame?.url.startsWith(`${ORIGIN}/`);
  const run = () => { if (!trusted) throw new Error('Not allowed.'); return work(...args); };
  const failed = (e) => ({ error: e.message });
  if (how === 'handle') return (async () => ({ value: await run() }))().catch(failed);
  try { event.returnValue = { value: run() }; } catch (e) { event.returnValue = failed(e); }
});

/** The menus: the page says what is in them (menu.mjs). A key Electron doesn't know must not cost the whole menu. */
let wanted = FIRST;
function menu() {
  const own = { folder: async () => { const f = levelFolder() ?? await chooseFolder(); if (f) shell.openPath(f); }, 'change-folder': chooseFolder, updates: lookNow };
  // With a window of the Mac's own in front, such as the one that asks where to save, the keys are not for the level.
  const pick = (id) => { if (win && (trial || win.isFocused())) win.webContents.send('menu', id); };
  const build = (keys) => Menu.buildFromTemplate([...template(wanted, { pick, own, keys }), ...(app.isPackaged ? [] : [{ label: 'Code', submenu: [{ role: 'toggleDevTools' }] }])]);
  let made;
  try { made = build(true); } catch (e) { console.warn(`The keys in the menu: ${e.message}`); made = build(false); }
  Menu.setApplicationMenu(made);
}

function open() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 800, minHeight: 600, backgroundColor: '#191a1b', show: false,
    webPreferences: { preload: join(import.meta.dirname, 'preload.cjs') }, // sandboxed and isolated, as Electron does by default
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-frame-navigate', (e) => { if (!e.url.startsWith(`${ORIGIN}/`)) e.preventDefault(); });
  // The page hears every key first, and the menu gets what it leaves. Keys without ⌘ are only shown in the menu: they are letters to type too.
  win.webContents.on('before-input-event', (_event, { meta, control }) => win.webContents.setIgnoreMenuShortcuts(!meta && !control));
  win.on('closed', () => { win = undefined; });
  expectStart();
  win.loadURL(PAGE);
  if (trial) check(win, trial, pretend).then((ok) => app.exit(ok ? 0 : 1));
}

// One window, or two would save over each other.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.on('window-all-closed', () => app.quit());
  sites.use();
  app.setAboutPanelOptions({ version: `build ${sites.build}` });
  app.whenReady().then(() => {
    protocol.handle('squad', async ({ url }) => {
      const { host, pathname } = new URL(url), file = host === 'editor' ? siteFile(sites.site, pathname) : undefined;
      try {
        if (!file) throw new Error('outside the site');
        return new Response(await readFile(file), { headers: { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' } });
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

    answer('art:folder', 'handle', openArt);
    answer('art:choose', 'handle', chooseArt);
    answer('art:read', 'handle', inArt(packages));
    answer('art:keep', 'handle', inArt((folder, id, text, png) => keepArt(folder, String(id), String(text), png)));
    answer('art:done', 'handle', inArt((folder, names) => doneArt(folder, names.map(String))));

    answer('project:state', 'handle', shared.state);
    answer('project:ask', 'handle', shared.ask);
    answer('project:join', 'handle', shared.join);
    answer('project:admin', 'handle', shared.admin);
    answer('project:leave', 'handle', shared.leave);
    answer('project:address', 'handle', shared.address);
    answer('project:invite', 'handle', () => { const code = invite; invite = undefined; return code; });
    answer('github:who', 'handle', hub.who);
    answer('github:connect', 'handle', connect);
    answer('github:cancel', 'handle', hub.cancel);
    answer('github:disconnect', 'handle', hub.disconnect);
    answer('github:send', 'handle', hub.send);
    answer('github:put', 'handle', hub.put);
    answer('github:show', 'handle', (number) => { if (Number.isInteger(number)) return shell.openExternal(`https://github.com/${REPO}/pull/${number}`); });

    answer('menu:show', 'handle', (list) => { wanted = list; try { menu(); } catch (e) { wanted = FIRST, menu(); throw e; } });
    answer('menu:edit', 'handle', (what) => { if (what === 'undo' || what === 'redo') win.webContents[what](); });

    answer('update:state', 'handle', offer);
    answer('update:use', 'handle', update);
    answer('started', 'handle', () => { clearTimeout(patience); sites.started(); });

    menu();
    open();
    if (trial) return; // check.mjs looks when it wants to
    lookTimer = setTimeout(keepLooking, 3000);
    // Back in the editor: look at once, but not at every switch between windows.
    app.on('browser-window-focus', () => { if (looked && Date.now() - looked > (fails ? 60_000 : 5000)) void keepLooking(); });
  });
}
