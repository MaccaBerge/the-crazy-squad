// The app's files: work in progress in the app's own folder, finished levels in the shared one. No Electron, so it is tested.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, normalize, sep } from 'node:path';

/** Where the shared folder is once it has been made or accepted in iCloud Drive. */
export const ICLOUD_FOLDER = join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Crazy Squad Levels');
export const OLDER = 'Older versions';

export const readIf = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/** Writes beside the file and swaps it in, so a crash halfway never leaves half a level. */
export function writeSafely(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  const half = join(dirname(path), `.${basename(path)}.part`);
  writeFileSync(half, text);
  renameSync(half, path);
}

/** The editor's storage (`getItem`, `setItem`) as files. Only the keys it uses, so a key can never name another path. */
export function workFiles(folder) {
  const names = { 'crazy-squad/editor': 'levels.json', 'crazy-squad/editor/backup': 'levels-backup.json' };
  const path = (key) => {
    if (!Object.hasOwn(names, key)) throw new Error(`Unknown storage key: ${key}`);
    return join(folder, names[key]);
  };
  return { getItem: (key) => readIf(path(key)), setItem: (key, text) => writeSafely(path(key), String(text)) };
}

/** Puts a finished level in the shared folder. What it replaces moves to "Older versions", as it may be someone else's work. */
export function shareLevel(folder, name, text, now = new Date()) {
  if (!/^[a-z0-9][a-z0-9-]*\.json$/.test(name)) throw new Error('That level name can\'t be used as a file name.');
  JSON.parse(text);
  const path = join(folder, name), old = readIf(path);
  if (old === text) return { path, replaced: false };
  if (old !== null) {
    const stamp = now.toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.');
    mkdirSync(join(folder, OLDER), { recursive: true });
    copyFileSync(path, join(folder, OLDER, `${name.slice(0, -5)} ${stamp}.json`));
  }
  writeSafely(path, text);
  return { path, replaced: old !== null };
}

/** The file behind a page address, or undefined if it would leave the site's folder. */
export function siteFile(root, pathname) {
  let path;
  try { path = normalize(join(root, decodeURIComponent(pathname))); } catch { return; }
  if (pathname.endsWith('/')) path = join(path, 'index.html');
  return path.startsWith(root + sep) ? path : undefined;
}
