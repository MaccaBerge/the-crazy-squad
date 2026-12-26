// The app updates itself by swapping the site inside it (the built editor and game), not the app round it: an app without
// an Apple signature may not replace itself. Every merge to main puts a new site on GitHub (.github/workflows/editor-update.yml).
// No Electron here, so it is tested.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzipSync } from 'node:zlib';
import { readIf, writeSafely } from './files.mjs';

/** What this app offers the page (preload.cjs). Raise it when a new site can't run in the apps already out there: the page then
 * sends people to the newest app, which mac-app.yml has put on the `editor` release. */
export const APP = 1;
export const RELEASE = 'https://github.com/MaccaBerge/the-crazy-squad/releases';
const TRIES = 2; // starts that may end before the editor is up: someone can quit at once

const SOON = 20_000, AWAY = 60_000, LONGEST = 900_000;
/** How long until the next look: soon while the editor is in front. After `fails` looks in a row without an answer it waits
 * longer each time, so it never hammers GitHub, which stops answering at about 40 looks a minute. */
export const nextLook = (front, fails) => (fails ? Math.min(LONGEST, AWAY * 2 ** (fails - 1)) : front ? SOON : AWAY);

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A folder as one file: a gzipped list of [path, size], its length first, then every file's bytes. */
export function pack(folder) {
  const paths = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(folder.length + 1).replaceAll('\\', '/')).sort();
  const files = paths.map((p) => readFileSync(join(folder, p)));
  const list = Buffer.from(JSON.stringify(paths.map((p, i) => [p, files[i].length]))), size = Buffer.alloc(4);
  size.writeUInt32BE(list.length);
  return gzipSync(Buffer.concat([size, list, ...files]));
}

/** Writes a packed folder out, whole or not at all. In small steps off the main thread: someone may be painting meanwhile. */
export async function unpack(packed, folder) {
  const all = await promisify(gunzip)(packed, { maxOutputLength: 500e6 }), start = 4 + all.readUInt32BE(0), half = `${folder}.part`;
  const list = JSON.parse(all.subarray(4, start).toString());
  let at = start;
  await rm(half, { recursive: true, force: true });
  for (const [path, size] of list) {
    const parts = String(path).split('/');
    if (!parts.every((p) => /^[\w@+-][\w.@+ -]*$/.test(p)) || !Number.isInteger(size) || size < 0 || at + size > all.length) throw new Error(`The update has a file that can't be used: ${path}`);
    const to = join(half, ...parts);
    await mkdir(dirname(to), { recursive: true });
    await writeFile(to, all.subarray(at, at += size));
  }
  for (const page of ['editor.html', 'index.html']) if (!existsSync(join(half, page))) throw new Error(`The update has no ${page}.`);
  await rm(folder, { recursive: true, force: true });
  await rename(half, folder);
}

/** A site's number: how many commits led to it. 0 when it was never given one. */
export const buildOf = (site) => { try { return Number(JSON.parse(readIf(join(site, 'build.json')) ?? '{}').build) || 0; } catch { return 0; } };

/**
 * Which site the app shows. `folder` holds the downloaded ones, by number, and `bundled` came with the app. A site that
 * doesn't get the editor up is never used again.
 */
export function updates({ folder, bundled, url, fetch }) {
  const file = join(folder, 'state.json');
  const state = { tries: {}, bad: [] };
  try { Object.assign(state, JSON.parse(readIf(file) ?? '{}')); } catch { /* start afresh */ }
  const keep = () => writeSafely(file, JSON.stringify(state));
  const place = (build) => join(folder, String(build));
  const usable = () => (existsSync(folder) ? readdirSync(folder) : []).filter((f) => /^\d+$/.test(f)).map(Number)
    .filter((n) => n > buildOf(bundled) && !state.bad.includes(n) && existsSync(join(place(n), 'editor.html'))).sort((a, b) => b - a);
  const giveUp = (build) => { state.bad = [...state.bad, build].slice(-20); delete state.tries[build]; };
  let build = buildOf(bundled), coming; // the folder that is being written

  return {
    get build() { return build; },
    get site() { return build === buildOf(bundled) ? bundled : place(build); },
    /** A newer site that is here and not in use, or undefined. */
    get waiting() { return usable().find((n) => n > build); },
    /** The release notes the waiting site brings, newest first. */
    get notes() { try { return JSON.parse(readIf(join(place(this.waiting), 'notes.json')) ?? '[]').filter((n) => n.build > build); } catch { return []; } },

    /** Turns to the newest site. Call `started` once it is up, or `failed` if it isn't. */
    use() {
      for (const [n, tries] of Object.entries(state.tries)) if (tries >= TRIES) giveUp(Number(n));
      const [newest, spare] = usable();
      build = newest ?? buildOf(bundled);
      if (newest) state.tries = { [newest]: (state.tries[newest] ?? 0) + 1 };
      keep();
      // The one before stays, to go back to.
      for (const f of readdirSync(folder)) if (f !== 'state.json' && f !== coming && ![newest, spare].includes(Number(f))) rmSync(join(folder, f), { recursive: true, force: true });
    },
    started() { if (Object.keys(state.tries).length) { state.tries = {}; keep(); } },
    /** Goes back to the site before. False when there is none: this one came with the app. */
    failed() {
      if (build === buildOf(bundled)) return false;
      giveUp(build);
      this.use();
      return true;
    },

    /** Fetches a newer site if there is one. `newApp`: it needs a newer app than this. */
    async check() {
      const get = async (address, seconds) => { const r = await fetch(address, { cache: 'no-store', signal: AbortSignal.timeout(seconds * 1000) }); // or one lost answer stops the looking for good
        if (!r.ok) throw new Error(`No answer from the update page (${r.status}).`); return r; };
      const next = await (await get(url, 20)).json();
      if (!Number.isInteger(next.build) || next.build <= Math.max(build, usable()[0] ?? 0) || state.bad.includes(next.build)) return {};
      if (next.app > APP) return { newApp: true };
      if (!/^site-\d+\.bin$/.test(next.file)) throw new Error('The update page names a file that can\'t be used.');
      const packed = Buffer.from(await (await get(new URL(next.file, url).href, 600)).arrayBuffer());
      if (Buffer.from(await crypto.subtle.digest('SHA-256', packed)).toString('hex') !== next.sha256) throw new Error('The update did not arrive whole.');
      coming = `${next.build}.part`;
      try { await unpack(packed, place(next.build)); } finally { coming = undefined; }
      return {};
    },
  };
}
