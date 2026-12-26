import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { APP, nextLook, pack, sha256, unpack, updates } from './updates.mjs';

let dir, online;
const URL_ = 'https://example.test/editor/update.json';
const site = (build, at = join(dir, `made-${build}`)) => {
  mkdirSync(join(at, 'assets/iso'), { recursive: true });
  for (const [f, text] of [['editor.html', `editor ${build}`], ['index.html', 'game'], ['build.json', JSON.stringify({ build })], ['assets/iso/a-B_1.png', '\0ÿ']]) writeFileSync(join(at, f), text);
  return at;
};
const publish = (build, change = {}) => {
  const packed = pack(site(build));
  online = { 'update.json': JSON.stringify({ build, app: APP, file: `site-${build}.bin`, sha256: sha256(packed), ...change }), [`site-${build}.bin`]: packed };
};
const fetch = async (address) => { const f = online[address.split('/').pop()]; return new Response(f, { status: f ? 200 : 404 }); };
const open = () => { const u = updates({ folder: join(dir, 'Updates'), bundled: join(dir, 'app'), url: URL_, fetch }); u.use(); return u; };
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'squad-')); online = {}; mkdirSync(join(dir, 'Updates')); site(10, join(dir, 'app')); });
afterEach(() => rmSync(dir, { recursive: true }));

test('a packed site comes out as it went in', async () => {
  await unpack(pack(site(3)), join(dir, 'out'));
  expect(readFileSync(join(dir, 'out/assets/iso/a-B_1.png'))).toEqual(readFileSync(join(dir, 'made-3/assets/iso/a-B_1.png')));
  expect(readdirSync(join(dir, 'out')).sort()).toEqual(['assets', 'build.json', 'editor.html', 'index.html']);
});

test('a site that would write outside its folder is refused, and leaves nothing', async () => {
  for (const path of ['../editor.html', '/etc/x', 'a/../../b', '.hidden', 'a\\b']) {
    const list = Buffer.from(JSON.stringify([[path, 0]])), size = Buffer.alloc(4);
    size.writeUInt32BE(list.length);
    await expect(unpack(gzipSync(Buffer.concat([size, list])), join(dir, 'out'))).rejects.toThrow();
  }
  expect(existsSync(join(dir, 'out'))).toBe(false);
});

test('a newer site is fetched, waits, and is used from then on', async () => {
  const u = open();
  expect([u.build, u.waiting]).toEqual([10, undefined]);
  publish(12);
  expect(await u.check()).toEqual({});
  expect([u.build, u.waiting]).toEqual([10, 12]);
  u.use();
  expect(readFileSync(join(u.site, 'editor.html'), 'utf8')).toBe('editor 12');
  u.started();
  expect(open().build).toBe(12);
});

test('it tells what the waiting site brings, and nothing older', async () => {
  const u = open(), notes = [12, 11, 10, 9].map((build) => ({ build, title: `Note ${build}` }));
  expect(u.notes).toEqual([]);
  writeFileSync(join(site(12), 'notes.json'), JSON.stringify(notes));
  publish(12);
  await u.check();
  expect(u.notes.map((n) => n.build)).toEqual([12, 11]);
  u.use();
  expect(u.notes).toEqual([]);
});

test('turning to a site leaves the one being written alone', async () => {
  const u = open();
  publish(12);
  await u.check();
  site(13);
  for (let i = 0; i < 300; i++) writeFileSync(join(dir, `made-13/${i}.txt`), 'x'); // so that writing it takes a while
  publish(13);
  const next = u.check();
  while (!existsSync(join(dir, 'Updates/13.part'))) await new Promise((r) => setImmediate(r));
  u.use();
  await next;
  expect([u.build, u.waiting]).toEqual([12, 13]);
  expect(readdirSync(join(dir, 'Updates/13')).length).toBe(304);
});

test('it looks often in front, less behind, and gives GitHub peace when it does not answer', () => {
  expect([nextLook(true, 0), nextLook(false, 0), nextLook(true, 1), nextLook(true, 3), nextLook(true, 99)]).toEqual([20_000, 60_000, 60_000, 240_000, 900_000]);
});

test('the same or an older site is left alone', async () => {
  const u = open();
  for (const n of [9, 10]) { publish(n); await u.check(); expect(u.waiting).toBeUndefined(); }
});

test('a broken download is not kept, and one for a newer app is not fetched', async () => {
  const u = open();
  publish(12, { sha256: 'no' });
  await expect(u.check()).rejects.toThrow('whole');
  publish(12, { file: '../x' });
  await expect(u.check()).rejects.toThrow("can't be used");
  publish(12, { app: APP + 1 });
  expect(await u.check()).toEqual({ newApp: true });
  expect(u.waiting).toBeUndefined();
});

test('a site that does not start is given up for the one before', async () => {
  let u = open();
  for (const n of [12, 13]) { publish(n); await u.check(); u.use(); if (n === 12) u.started(); }
  expect(u.build).toBe(13);
  expect(u.failed()).toBe(true);
  expect(u.build).toBe(12);
  await u.check(); // 13 is still online
  expect(u.waiting).toBeUndefined();
  expect(u.failed()).toBe(true);
  expect(u.build).toBe(10);
  expect(u.failed()).toBe(false); // nothing before the one that came with the app
});

test('quitting at once is forgiven, never getting up is not', async () => {
  const u = open();
  publish(12);
  await u.check();
  expect([open().build, open().build, open().build]).toEqual([12, 12, 10]);
});

test('a newer app wins over the sites an older one fetched', async () => {
  const u = open();
  publish(12);
  await u.check();
  u.use();
  u.started();
  site(20, join(dir, 'app'));
  expect(open().build).toBe(20);
  expect(readdirSync(join(dir, 'Updates'))).toEqual(['state.json']);
});
