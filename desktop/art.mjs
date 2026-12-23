// The art folder on this computer: "inbox" for new art, "library" for what was approved, "done" for what has left the inbox.
// ChatGPT's app or Codex works in the same folder, by the rules this puts beside them. No Electron, so it is tested.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, watch } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { writeSafely } from './files.mjs';

const KIT = ['ART-RULES.md', 'check-art.mjs', 'squad-64.hex'], OWN = 'AGENTS.md'; // the last may be changed by whoever owns the folder
const DEEP = 3, MANY = 1000, LARGE = 8e6; // folders down, files, bytes
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Makes the folders that are missing, and puts the newest rules and check there. */
export function prepare(folder, kit) {
  for (const f of ['inbox', 'library']) mkdirSync(join(folder, f), { recursive: true });
  if (!existsSync(kit)) return;
  for (const f of [...KIT, OWN]) {
    const from = join(kit, f), to = join(folder, f);
    if (!existsSync(from) || (f === OWN && existsSync(to))) continue;
    const text = readFileSync(from, 'utf8');
    if (!existsSync(to) || readFileSync(to, 'utf8') !== text) writeSafely(to, text);
  }
}

/** The packages in one of the folders. Links are not followed. */
export function packages(folder, where) {
  if (where !== 'inbox' && where !== 'library') throw new Error('Unknown folder.');
  const out = new Map(), root = join(folder, where);
  let files = 0;
  const walk = (at, deep) => {
    if (!existsSync(join(root, at))) return;
    for (const f of readdirSync(join(root, at), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (f.name.startsWith('.')) continue;
      const path = at ? `${at}/${f.name}` : f.name;
      if (f.isDirectory()) { if (deep < DEEP) walk(path, deep + 1); continue; }
      const kind = f.isFile() && /\.(png|json)$/i.exec(f.name)?.[1].toLowerCase();
      if (!kind || ++files > MANY || statSync(join(root, path)).size > LARGE) continue;
      const name = path.slice(0, path.lastIndexOf('.')), p = out.get(name) ?? { name, stem: basename(name) };
      if (kind === 'png') p.png = new Uint8Array(readFileSync(join(root, path))); else p.text = readFileSync(join(root, path), 'utf8');
      out.set(name, p);
    }
  };
  walk('', 0);
  return [...out.values()].filter((p) => p.png || /"(blocks|foot)"/.test(p.text));
}

/** Puts an approved asset in the library folder. */
export function keepArt(folder, id, text, png) {
  if (!ID.test(id) || id.length > 48) throw new Error('That id can\'t be used as a file name.');
  if (JSON.parse(text).id !== id) throw new Error('The description belongs to something else.');
  const at = join(folder, 'library', id);
  writeSafely(join(at, `${id}.png`), Buffer.from(png));
  writeSafely(join(at, `${id}.json`), text);
}

/** Moves packages from the inbox to "done". What is there already is never written over. */
export function doneArt(folder, names, now = new Date()) {
  const there = new Set(packages(folder, 'inbox').map((p) => p.name)), stamp = now.toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.');
  for (const name of names) {
    if (!there.has(name)) continue; // only what is in the inbox, so a name can never be another path
    const from = dirname(join(folder, 'inbox', name)), stem = basename(name), files = readdirSync(from).filter((f) => /\.(png|json)$/i.test(f) && f.slice(0, f.lastIndexOf('.')) === stem), to = join(folder, 'done');
    mkdirSync(to, { recursive: true });
    let as = stem;
    for (let n = 1; files.some((f) => existsSync(join(to, as + f.slice(f.lastIndexOf('.'))))); n++) as = `${stem} ${stamp}${n > 1 ? ` ${n}` : ''}`;
    for (const f of files) renameSync(join(from, f), join(to, as + f.slice(f.lastIndexOf('.'))));
    if (name.includes('/')) try { rmdirSync(from); } catch { /* there is more in it */ }
  }
}

/** Calls `changed` once things in the inbox have been quiet for a moment. Returns how to stop. */
export function watchInbox(folder, changed, quiet = 600) {
  let wait;
  const later = () => { clearTimeout(wait), (wait = setTimeout(changed, quiet)); };
  try {
    const w = watch(join(folder, 'inbox'), { recursive: true }, later);
    w.on('error', () => w.close());
    return () => { clearTimeout(wait), w.close(); };
  } catch { return () => clearTimeout(wait); }
}
