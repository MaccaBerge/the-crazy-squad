// npm run levels [-- <folder>] [--replace]: brings the levels in the shared folder into the game, after checking each one.
// A level that was changed here and not committed is left alone, unless --replace says otherwise.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createServer } from 'vite';
import { ICLOUD_FOLDER, readIf } from '../desktop/files.mjs';

const args = process.argv.slice(2), replace = args.includes('--replace');
const from = resolve(args.find((a) => !a.startsWith('--')) ?? ICLOUD_FOLDER);
const root = resolve(import.meta.dirname, '..'), to = process.env.LEVELS_TO ?? join(root, 'public/assets/levels');
if (!existsSync(from)) {
  console.error(`There is no folder at ${from}.\nGive its place: npm run levels -- "<folder>"`);
  process.exit(1);
}

const vite = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true } });
const { readLevel } = await vite.ssrLoadModule('/src/world/levelFile.ts'), { problems } = await vite.ssrLoadModule('/src/world/way.ts');
const { levelText, slug } = await vite.ssrLoadModule('/src/editor/store.ts');
await vite.close();

const uncommitted = (path) => { try { return !!execFileSync('git', ['status', '--porcelain', '--', path], { cwd: root, encoding: 'utf8' }).trim(); } catch { return true; } };
const files = readdirSync(from).filter((f) => f.endsWith('.json') && !f.startsWith('.')).sort();
if (!files.length) console.log(`No levels in ${from}.`);
mkdirSync(to, { recursive: true });
for (const file of files) {
  const name = `${slug(basename(file, '.json'))}.json`, path = join(to, name), say = (what) => console.log(`${what.padEnd(9)} ${name}`);
  const refuse = (why) => { say('refused'); console.log(`          ${why}`); process.exitCode = 1; };
  try {
    const level = readLevel(JSON.parse(readFileSync(join(from, file), 'utf8'))), wrong = problems(level), text = levelText(level), old = readIf(path);
    if (wrong.length) refuse(wrong.join('\n          '));
    else if (old === text) say('same');
    else if (old !== null && !replace && uncommitted(path)) refuse('This level has changes here that are not committed. Commit them, or add --replace.');
    else (writeFileSync(path, text), say(old === null ? 'new' : 'updated'));
  } catch (e) { refuse(e instanceof SyntaxError ? 'It is not a level file.' : e.message); }
}
