import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { OLDER, shareLevel, siteFile, workFiles } from './files.mjs';

let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'squad-')); });
afterEach(() => rmSync(dir, { recursive: true }));

test('work is kept in files, and only under the keys the editor uses', () => {
  const work = workFiles(join(dir, 'new folder'));
  expect(work.getItem('crazy-squad/editor')).toBeNull();
  work.setItem('crazy-squad/editor', '{"a":1}');
  expect(work.getItem('crazy-squad/editor')).toBe('{"a":1}');
  expect(readdirSync(join(dir, 'new folder'))).toEqual(['levels.json']);
  for (const key of ['../x', 'toString', '__proto__']) expect(() => work.setItem(key, 'x')).toThrow('Unknown storage key');
});

test('sharing never loses the version it replaces', () => {
  const at = new Date('2026-12-22T14:30:05Z');
  expect(shareLevel(dir, 'fjell.json', '{"v":1}', at).replaced).toBe(false);
  expect(shareLevel(dir, 'fjell.json', '{"v":1}', at).replaced).toBe(false);
  expect(existsSync(join(dir, OLDER))).toBe(false);
  expect(shareLevel(dir, 'fjell.json', '{"v":2}', at).replaced).toBe(true);
  expect(readFileSync(join(dir, 'fjell.json'), 'utf8')).toBe('{"v":2}');
  expect(readFileSync(join(dir, OLDER, 'fjell 2026-12-22 14.30.05.json'), 'utf8')).toBe('{"v":1}');
});

test('sharing refuses odd names and things that are not JSON', () => {
  for (const name of ['../x.json', 'a b.json', '.json', 'x.txt']) expect(() => shareLevel(dir, name, '{}')).toThrow('file name');
  expect(() => shareLevel(dir, 'x.json', 'nope')).toThrow();
  expect(readdirSync(dir)).toEqual([]);
});

test('pages come from the site folder only', () => {
  expect(siteFile('/site', '/assets/a%20b.png')).toBe('/site/assets/a b.png');
  expect(siteFile('/site', '/')).toBe('/site/index.html');
  for (const out of ['/%2e%2e/secret', '/..%2f..%2fetc/passwd', '/../site-two/x', '/%']) expect(siteFile('/site', out)).toBeUndefined();
});
