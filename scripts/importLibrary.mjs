// npm run library [-- <folder>]: brings the art approved in the editor into the game, after checking each piece again.
// <folder> is the "library" folder of an art folder, the art folder itself, or a ZIP from the editor, unpacked.
// The version number in a description goes up each time someone approves it, so an older one never replaces a newer one.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { boundsOf, cardText, check, readCard } from '../public/art-kit/check-art.mjs';
import { readIf } from '../desktop/files.mjs';

const given = resolve(process.argv[2] ?? join(homedir(), 'programming/crazy-squad-art')), from = existsSync(join(given, 'library')) ? join(given, 'library') : given;
const to = process.env.LIBRARY_TO ?? resolve(import.meta.dirname, '../public/assets/library');
if (!existsSync(from)) {
  console.error(`There is no folder at ${from}.\nGive its place: npm run library -- "<folder>"`);
  process.exit(1);
}

const all = check(from);
if (!all.length) console.log(`No art in ${from}.`);
for (const { stem, card, remarks, px, png } of all) {
  const say = (what) => console.log(`${what.padEnd(9)} ${stem}`), refuse = (why) => { say('refused'); console.log(`          ${why}`); process.exitCode = 1; };
  const wrong = remarks.filter((r) => r.stops).map((r) => r.text);
  if (!card || wrong.length) { refuse(wrong.join('\n          ')); continue; }
  const at = join(to, card.id), text = cardText({ ...card, shows: boundsOf(px, card.frame[0]) }), image = readFileSync(png), old = readIf(join(at, `${card.id}.json`));
  if (old !== null) {
    const was = readCard(JSON.parse(old)).card, same = old === text && image.equals(readFileSync(join(at, `${card.id}.png`)));
    if (same) { say('same'); continue; }
    if (was && card.rev < was.rev) { say('older'); continue; }
    if (was && card.rev === was.rev) { refuse(`The game has another version ${was.rev} of it. Approve the right one again in the editor.`); continue; }
  }
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, `${card.id}.png`), image);
  writeFileSync(join(at, `${card.id}.json`), text);
  say(old === null ? 'new' : 'updated');
}
