// The checker that goes out with the rules, so that whoever draws can look before sending: node check-art.mjs [folder ...].
// It runs the same checks as the level editor. `npm run kit` packs it into one file, public/art-kit/check-art.mjs.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from '../png.mjs';
import { cardText, readCard } from '../../src/library/card.ts';
import { boundsOf, inspect, markOf, matchColours, report } from '../../src/library/picture.ts';

export { boundsOf, cardText, decode, inspect, markOf, matchColours, readCard, report };

/** Every package in a folder: a picture and a description with the same name, however deep they lie. */
export function packagesIn(folder) {
  const found = new Map();
  const walk = (dir, deep) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (deep < 4) walk(join(dir, e.name), deep + 1); continue; }
      const m = /^(.+)\.(png|json)$/i.exec(e.name);
      if (!m) continue;
      const key = join(dir, m[1]), it = found.get(key) ?? { stem: m[1], folder: dir };
      it[m[2].toLowerCase()] = join(dir, e.name);
      found.set(key, it);
    }
  };
  walk(folder, 0);
  return [...found.values()].sort((a, b) => a.stem.localeCompare(b.stem));
}

/** Reads and checks packages, with an eye on what the library already has. */
export function check(folder, library) {
  const others = [], read = (p) => { try { return p.png ? decode(readFileSync(p.png)) : undefined; } catch { return undefined; } };
  if (library && existsSync(library)) for (const p of packagesIn(library)) { const px = read(p); if (px) others.push({ id: p.stem, name: p.stem, mark: markOf(px), mirrored: markOf(px, true) }); }
  const seen = new Set();
  return packagesIn(folder).map((p) => {
    const px = read(p), { card, remarks } = inspect(p.stem, p.json ? readFileSync(p.json, 'utf8') : undefined, px, others);
    if (seen.has(p.stem)) remarks.push({ text: 'Two packages have this name.', stops: true });
    seen.add(p.stem);
    if (px && !others.some((o) => o.id === p.stem)) others.push({ id: p.stem, name: card?.name ?? p.stem, mark: markOf(px), mirrored: markOf(px, true) });
    return { ...p, card, remarks, px };
  });
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const here = dirname(realpathSync(process.argv[1])), folders = process.argv.slice(2).length ? process.argv.slice(2) : [join(here, 'inbox')];
  let all = [];
  for (const f of folders) {
    if (!existsSync(f) || !statSync(f).isDirectory()) { console.error(`There is no folder ${f}.`); process.exit(2); }
    all = all.concat(check(f, join(here, 'library')));
  }
  if (!all.length) { console.log(`Nothing to check in ${folders.map((f) => basename(f)).join(', ')}.`); process.exit(0); }
  const bad = all.filter((a) => a.remarks.some((r) => r.stops)).length;
  console.log(`${report(all)}\n\n${all.length - bad} of ${all.length} can go into the library.`);
  process.exit(bad ? 1 : 0);
}
