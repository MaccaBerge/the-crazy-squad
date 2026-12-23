import { beforeEach, expect, test } from 'vitest';
import { localProject } from './local.mjs';
import { HOLDS, INVITE_LASTS, ONE_SITTING, Project } from './project.ts';

let now, project;
const ID = 'aaaaaaaa-1', OTHER = 'bbbbbbbb-2', text = (n) => JSON.stringify({ format: 1, n });
beforeEach(() => { now = 1e12; project = localProject({ now: () => now }); });

const ask = (key) => async (method, path, body) => {
  const res = await project.handle(new Request(`http://x/${path}`, { method, headers: key ? { Authorization: `Bearer ${key}` } : {}, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: res.status, ...(Array.isArray(res.body) ? {} : await res.json().then((v) => (Array.isArray(v) ? { list: v } : v))) };
};
const nobody = (...a) => ask()(...a);
const admin = async () => ask((await nobody('POST', 'admin', { token: 'admin-token-0123456789', mac: 'Studio' })).key);
const builder = async (boss, access) => {
  const { code } = await boss('POST', 'invites', { name: 'Christian', access });
  const { key, me } = await nobody('POST', 'join', { code, mac: 'Air' });
  return Object.assign(ask(key), { id: me.id, code });
};
const put = (who, id, base, n, name = 'Mill') => who('PUT', `levels/${id}`, { base, name, text: text(n) });

test('nobody gets in without a key', async () => {
  for (const [m, p] of [['POST', 'sync'], ['GET', 'people'], ['PUT', `levels/${ID}`], ['POST', 'invites'], ['GET', `levels/${ID}`]]) expect((await nobody(m, p, m === 'GET' ? undefined : {})).status).toBe(401);
  expect((await ask('f'.repeat(64))('POST', 'sync', {})).status).toBe(401);
});

test('only the right GitHub account, through the right app, is admin', async () => {
  const other = await nobody('POST', 'admin', { token: 'other-token-0123456789' });
  expect([other.status, other.error]).toEqual([403, expect.stringContaining('that is not the admin')]);
  project = localProject({ githubApp: 3 });
  const early = await nobody('POST', 'admin', { token: 'admin-token-0123456789' });
  expect([early.status, early.error]).toEqual([403, expect.stringContaining('is not installed')]);
  project = localProject({ githubApp: undefined });
  expect((await nobody('POST', 'admin', { token: 'admin-token-0123456789' })).status).toBe(503);
});

test('an invite works once, and not for ever', async () => {
  const boss = await admin(), c = await builder(boss);
  expect((await c('POST', 'sync', {})).me).toMatchObject({ name: 'Christian', role: 'builder', access: { levels: 'all', create: true, restore: true, away: false } });
  expect((await nobody('POST', 'join', { code: c.code })).status).toBe(403);
  const { code } = await boss('POST', 'invites', { name: 'Late' });
  now += INVITE_LASTS + 1;
  expect((await nobody('POST', 'join', { code })).status).toBe(403);
  const next = await boss('POST', 'invites', { name: 'Typed' });
  expect((await nobody('POST', 'join', { code: ` ${next.code.toLowerCase().replaceAll('-', ' ')} ` })).status).toBe(200);
});

test('a builder can do nothing of the admin\'s', async () => {
  const boss = await admin(), c = await builder(boss);
  for (const [m, p, b] of [['GET', 'people'], ['POST', 'invites', { name: 'X' }], ['PUT', `people/${c.id}`, { access: { levels: 'all', away: true } }], ['DELETE', `people/${c.id}`], ['DELETE', 'macs/anything'], ['DELETE', 'invites/anything']]) expect((await c(m, p, b)).status, `${m} ${p}`).toBe(403);
});

test('each switch is obeyed at once', async () => {
  const boss = await admin(), c = await builder(boss), set = (access) => boss('PUT', `people/${c.id}`, { access });
  await put(boss, ID, 0, 1), await put(boss, OTHER, 0, 1);
  await set({ levels: [ID] });
  expect((await put(c, ID, 1, 2)).version).toBe(2);
  expect((await put(c, OTHER, 1, 2)).status).toBe(403);
  expect((await put(c, 'cccccccc-3', 0, 1)).status).toBe(403);
  expect((await c('POST', `levels/${ID}/restore`, { version: 1 })).status).toBe(403);
  expect((await c('POST', `levels/${ID}/away`, { away: true })).status).toBe(403);
  const { levels, yours } = await c('POST', 'sync', { open: OTHER });
  expect([yours, ...levels.map((l) => l.mayEdit)].sort()).toEqual([false, false, true]);
  await set({ levels: [], create: true });
  expect((await put(c, ID, 2, 3)).status).toBe(403);
  expect((await put(c, 'cccccccc-3', 0, 1)).version).toBe(1); // what they make, they may go on with
  expect((await put(c, 'cccccccc-3', 1, 2)).version).toBe(2);
});

test('the admin can\'t be changed or removed, and strange access is a no', async () => {
  const boss = await admin();
  expect((await boss('PUT', 'people/admin', { access: {} })).status).toBe(404);
  expect((await boss('DELETE', 'people/admin')).status).toBe(404);
  const c = await builder(boss, { levels: 'every', create: 'yes', away: 1 });
  expect((await c('POST', 'sync', {})).me.access).toEqual({ levels: [], create: false, restore: false, away: false });
});

test('signing a Mac out, or removing someone, ends it', async () => {
  const boss = await admin(), c = await builder(boss);
  const { people } = await boss('GET', 'people');
  await boss('DELETE', `macs/${people.find((p) => p.name === 'Christian').macs[0].id}`);
  expect((await c('POST', 'sync', {})).status).toBe(401);
  const d = await builder(boss);
  await boss('DELETE', `people/${d.id}`);
  expect((await d('POST', 'sync', {})).status).toBe(401);
});

test('a change made on an old version never lands on a newer one', async () => {
  const boss = await admin(), c = await builder(boss);
  await put(boss, ID, 0, 1);
  expect((await put(c, ID, 1, 2)).version).toBe(2);
  expect((await put(boss, ID, 1, 3)).status).toBe(409);
  expect(JSON.parse((await boss('GET', `levels/${ID}`)).text).n).toBe(2);
});

test('an answer lost on the way is no conflict', async () => {
  const boss = await admin(), c = await builder(boss);
  await put(boss, ID, 0, 1);
  await put(c, ID, 1, 2);
  expect((await put(c, ID, 1, 2)).version).toBe(2); // the very same again
  expect((await put(c, ID, 1, 3)).version).toBe(3); // and with more in it
  await put(boss, ID, 3, 4);
  expect((await put(c, ID, 3, 5)).status).toBe(409);
});

test('one at a time holds a level, until they are gone or it is taken over', async () => {
  const boss = await admin(), c = await builder(boss);
  await put(boss, ID, 0, 1);
  expect((await c('POST', 'sync', { open: ID })).yours).toBe(true);
  const seen = await boss('POST', 'sync', { open: ID });
  expect([seen.yours, seen.levels[0].editing]).toEqual([false, 'Christian']);
  expect((await put(boss, ID, 1, 2)).status).toBe(409);
  expect((await boss('POST', 'sync', { open: ID, take: true })).yours).toBe(true);
  expect((await c('POST', 'sync', { open: ID })).yours).toBe(false);
  now += HOLDS + 1;
  expect((await c('POST', 'sync', { open: ID })).yours).toBe(true);
  await c('POST', 'sync', {});
  expect((await boss('POST', 'sync', { open: ID })).yours).toBe(true);
});

test('older versions: one per sitting, and going back loses nothing', async () => {
  const boss = await admin(), c = await builder(boss);
  await put(boss, ID, 0, 1);
  await put(c, ID, 1, 2), await put(c, ID, 2, 3);
  now += ONE_SITTING;
  await put(c, ID, 3, 4);
  const kept = async () => (await c('GET', `levels/${ID}/versions`)).list.map((v) => v.version);
  expect(await kept()).toEqual([4, 3, 1]);
  expect((await c('POST', `levels/${ID}/restore`, { version: 1 })).version).toBe(5);
  expect(JSON.parse((await c('GET', `levels/${ID}`)).text).n).toBe(1);
  await put(c, ID, 5, 6);
  expect(await kept()).toEqual([6, 5, 4, 3, 1]);
  expect((await put(c, ID, 4, 7)).status).toBe(409); // made before going back
});

test('a level put away stays, and comes back', async () => {
  const boss = await admin();
  await put(boss, ID, 0, 1);
  await boss('POST', `levels/${ID}/away`, { away: true });
  expect((await put(boss, ID, 1, 2)).status).toBe(409);
  await boss('POST', `levels/${ID}/away`, { away: false });
  expect((await put(boss, ID, 1, 2)).version).toBe(2);
});

test('what is not a level is refused', async () => {
  const boss = await admin();
  for (const body of [{ base: 0, text: 'no' }, { base: 0, text: '{}' }, { base: -1, text: text(1) }, { base: 0 }]) expect((await boss('PUT', `levels/${ID}`, body)).status).toBe(400);
  expect((await boss('PUT', 'levels/no', { base: 0, text: text(1) })).status).toBe(400);
  expect((await boss('PUT', `levels/${ID}`, { base: 0, text: JSON.stringify({ format: 1, x: 'x'.repeat(1e6) }) })).status).toBe(413);
  expect(Project).toBeDefined();
});
