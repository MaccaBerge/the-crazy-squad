import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { doneArt, keepArt, packages, prepare, watchInbox } from './art.mjs';

let dir;
const put = (path, text) => { mkdirSync(join(dir, path, '..'), { recursive: true }), writeFileSync(join(dir, path), text); };
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'squad-art-')); });
afterEach(() => rmSync(dir, { recursive: true }));

test('the folder gets its parts and the newest rules, and keeps an AGENTS.md of its own', () => {
  put('AGENTS.md', 'mine'), put('ART-RULES.md', 'old');
  prepare(dir, join(import.meta.dirname, '../public/art-kit'));
  expect(readdirSync(dir).sort()).toEqual(['AGENTS.md', 'ART-RULES.md', 'check-art.mjs', 'inbox', 'library', 'squad-64.hex']);
  expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe('mine');
  expect(readFileSync(join(dir, 'ART-RULES.md'), 'utf8')).toContain('inbox');
});

test('the inbox is read in pairs, in folders too, without links and hidden files', () => {
  put('inbox/oak.png', 'p'), put('inbox/oak.json', '{"foot":[1,1]}'), put('inbox/set/fir.png', 'q'), put('inbox/list.json', '{"files":3}'), put('inbox/.x.png', 'h'), put('secret.png', 's');
  symlinkSync(join(dir, 'secret.png'), join(dir, 'inbox/link.png'));
  expect(packages(dir, 'inbox').map((p) => [p.name, p.stem, p.text, Buffer.from(p.png).toString()])).toEqual([['oak', 'oak', '{"foot":[1,1]}', 'p'], ['set/fir', 'fir', undefined, 'q']]);
  expect(packages(dir, 'library')).toEqual([]);
  expect(() => packages(dir, '..')).toThrow('Unknown folder');
});

test('an approved asset lands in the library folder, under a plain id only', () => {
  keepArt(dir, 'old-oak', '{"id":"old-oak"}', new Uint8Array([1, 2]));
  expect(readdirSync(join(dir, 'library/old-oak')).sort()).toEqual(['old-oak.json', 'old-oak.png']);
  for (const id of ['../x', 'a--b', 'A', '', 'x/y']) expect(() => keepArt(dir, id, JSON.stringify({ id }), new Uint8Array())).toThrow('file name');
  expect(() => keepArt(dir, 'oak', '{"id":"fir"}', new Uint8Array())).toThrow('something else');
});

test('what leaves the inbox is moved, and nothing is written over', () => {
  const at = new Date('2026-12-23T14:30:05Z');
  for (const n of [1, 2, 3]) put('inbox/oak.png', `${n}`), put('inbox/oak.json', '{}'), doneArt(dir, ['oak', '../library/x', 'nope'], at);
  expect(readdirSync(join(dir, 'inbox'))).toEqual([]);
  expect(['oak', 'oak 2026-12-23 14.30.05', 'oak 2026-12-23 14.30.05 2'].map((f) => readFileSync(join(dir, 'done', `${f}.png`), 'utf8'))).toEqual(['1', '2', '3']);
  expect(existsSync(join(dir, 'done/nope.png'))).toBe(false);
  put('inbox/set/fir.png', 'q'), put('inbox/set/note.txt', 'n'), put('inbox/elm/elm.png', 'e');
  doneArt(dir, ['set/fir', 'elm/elm'], at);
  expect(readdirSync(join(dir, 'inbox'))).toEqual(['set']); // an empty folder goes, one with something in it stays
});

test('new art in the inbox is noticed', async () => {
  prepare(dir, 'nowhere');
  await new Promise((done) => { const stop = watchInbox(dir, () => { stop(), done(); }, 20); setTimeout(() => put('inbox/oak.png', 'p'), 50); });
});
