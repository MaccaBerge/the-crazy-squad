// node scripts/needsNote.mjs <base>: stops a pull request that changes the editor or the game and has no release note.
// BODY is the text of the pull request, which can say why it needs none.

import { execFileSync } from 'node:child_process';

/** Levels and approved art come from the editor's own Share, so they need none. */
const SEEN = (f) => (/^(src|public)\//.test(f) || /^server\/[^/]+\.ts$/.test(f) || /^[^/]+\.html$/.test(f)) && !/\.test\.\w+$|\.md$|^public\/(assets\/(levels|library)|art-kit)\//.test(f);
const NOTE = (f) => /^notes\/(?!AGENTS\.md$)[^/]+\.md$/.test(f);

/** Why the pull request can't go in yet, or undefined. `changed`: [letter, file], as git has them. */
export function needsNote(changed, body = '') {
  if (!changed.some(([, f]) => SEEN(f)) || changed.some(([how, f]) => how === 'A' && NOTE(f)) || /^\s*No release note:[ \t]*\S/im.test(body.replace(/<!--[^]*?-->/g, ''))) return;
  return 'This changes the editor or the game, and there is no release note for it.\nAdd one as notes/AGENTS.md says, or write a line in the pull request: "No release note: <why>".';
}

if (process.argv[1] === import.meta.filename) {
  const changed = execFileSync('git', ['diff', '--name-status', '--no-renames', process.argv[2], 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean).map((l) => l.split('\t'));
  const why = needsNote(changed, process.env.BODY);
  console.log(why ?? 'Fine.');
  process.exit(why ? 1 : 0);
}
