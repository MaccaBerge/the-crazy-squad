import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { png as encodePng } from '../art/png.mjs';
import { boundsOf, cardText, check } from '../public/art-kit/check-art.mjs';
import { isLib } from '../src/library/card';
import { isUnknown } from '../src/world/painterly/pack';

const assets = join(import.meta.dirname, '../public/assets'), shelf = join(assets, 'library');

it('the game has only art that follows the rules, each piece in a folder of its own name', () => {
  if (!existsSync(shelf)) return; // nothing has been approved yet
  const all = check(shelf);
  expect(all.map((p) => p.stem).sort()).toEqual(readdirSync(shelf).filter((f) => !f.startsWith('.')).sort());
  for (const { stem, folder, card, remarks, px, json } of all) {
    expect(remarks.filter((r) => r.stops), stem).toEqual([]);
    expect(folder).toBe(join(shelf, stem));
    expect(readFileSync(json, 'utf8'), `${stem}: bring it in with "npm run library"`).toBe(cardText({ ...card, shows: boundsOf(px, card.frame[0]) }));
  }
});
it('the game has every piece its levels use', () => {
  const levels = readdirSync(join(assets, 'levels')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(assets, 'levels', f), 'utf8')));
  expect([...new Set(levels.flatMap((l) => [...(l.things ?? []).map((t) => t.kind), ...(l.plants?.kinds ?? [])]).filter(isLib))].filter(isUnknown)).toEqual([]);
});

let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'squad-library-')); });
afterEach(() => rmSync(dir, { recursive: true }));
const [r, g, b] = [0, 2, 4].map((i) => parseInt(readFileSync(join(import.meta.dirname, '../public/art-kit/squad-64.hex'), 'utf8').trim().split(/\s+/)[20].replace('#', '').slice(i, i + 2), 16));
function box(id, rev, right, colour = [r, g, b]) {
  const px = new Uint8ClampedArray(24 * 30 * 4), at = join(dir, 'art/library', id);
  for (let y = 6; y < 26; y++) for (let x = 4; x < right; x++) if (!(y === 9 && x < 9)) px.set([...colour, 255], (y * 24 + x) * 4);
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, `${id}.png`), encodePng(24, 30, px));
  writeFileSync(join(at, `${id}.json`), JSON.stringify({ format: 1, id, name: id, group: 'prop', frame: [24, 30], foot: [12, 24], blocks: [0.6, 0.6], rev }));
}
const run = () => spawnSync(process.execPath, [join(import.meta.dirname, 'importLibrary.mjs'), join(dir, 'art')], { env: { ...process.env, LIBRARY_TO: join(dir, 'game') }, encoding: 'utf8' });
const has = (id) => JSON.parse(readFileSync(join(dir, 'game', id, `${id}.json`), 'utf8'));

it('approved art comes into the game once, and the newest version wins', () => {
  box('red-box', 1, 19);
  expect(run().stdout).toMatch(/^new +red-box/);
  expect(has('red-box')).toMatchObject({ rev: 1, shows: [4, 6, 19, 26] });
  expect(run().stdout).toMatch(/^same +red-box/);
  box('red-box', 2, 18);
  expect(run().stdout).toMatch(/^updated +red-box/);
  box('red-box', 1, 17);
  expect(run().stdout).toMatch(/^older +red-box/);
  box('red-box', 2, 17);
  const two = run();
  expect([two.status, two.stdout]).toEqual([1, expect.stringContaining('another version 2')]);
  expect(has('red-box').shows[2]).toBe(18);
});
it('art that breaks the rules stays out', () => {
  box('pink-box', 1, 19, [255, 0, 255]);
  const { status, stdout } = run();
  expect([status, stdout]).toEqual([1, expect.stringMatching(/^refused +pink-box\n.*Squad 64/)]);
  expect(existsSync(join(dir, 'game'))).toBe(false);
});
