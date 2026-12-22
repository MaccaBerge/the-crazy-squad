// node pack.mjs: numbers the built site (dist/build.json), by how many commits led to it. With a folder it also packs the
// site there as an update: site-<number>.bin, and update.json, which every app looks at.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { APP, pack, sha256 } from './updates.mjs';

const root = resolve(import.meta.dirname, '..'), dist = join(root, 'dist'), [out] = process.argv.slice(2);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
if (git('rev-parse', '--is-shallow-repository') === 'true') throw new Error('The whole history is needed to number a build: git fetch --unshallow');
const build = Number(git('rev-list', '--count', 'HEAD'));
writeFileSync(join(dist, 'build.json'), JSON.stringify({ build, commit: git('rev-parse', '--short', 'HEAD') }));
if (out) {
  const packed = pack(dist), file = `site-${build}.bin`;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, file), packed);
  writeFileSync(join(out, 'update.json'), JSON.stringify({ build, app: APP, file, sha256: sha256(packed) }));
  console.log(`${file}, ${(packed.length / 1e6).toFixed(1)} MB`);
} else console.log(`Build ${build}`);
