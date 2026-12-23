// Two editors and the real service: what each of them has after building, being offline and getting in each other's way.

import { beforeEach, expect, test } from 'vitest';
import { Shared } from '../src/project/sync.ts';
import { localProject } from './local.mjs';
import { HOLDS } from './project.ts';

let now, project, boss;
beforeEach(async () => { now = 1e12; project = localProject({ now: () => now }); boss = await editor('admin', { token: 'admin-token-0123456789' }); });

const text = (n) => JSON.stringify({ format: 1, n });
async function editor(way, how) {
  let key;
  const e = { levels: [], open: 0, online: true, busy: false, lose: false, during: undefined };
  const send = async (method, path, body) => {
    if (!e.online) return { offline: true };
    const res = await project.handle(new Request(`http://x/${path}`, { method, headers: key ? { Authorization: `Bearer ${key}` } : {}, ...(body ? { body: JSON.stringify(body) } : {}) }));
    e.during?.(method, path);
    if (e.lose && method === 'PUT') return (e.lose = false), { offline: true };
    return { status: res.status, body: await res.json() };
  };
  const remake = (t) => { const v = JSON.parse(t); if (v.format > 1) throw new Error('newer'); return { n: v.n }; };
  e.shelf = {
    tags: [], open: () => e.open, read: (i) => ({ name: e.levels[i].name, text: text(e.levels[i].n) }), busy: () => e.busy, changed() {},
    write: (i, t) => Object.assign(e.levels[i], remake(t), { name: e.s.list.find((l) => l.id === e.shelf.tags[i].id).name }),
    add(t, tag, name) { e.levels.push({ name: name ?? e.s.list.find((l) => l.id === tag.id).name, ...remake(t) }), e.shelf.tags.push(tag); },
    remove(i) { e.levels.splice(i, 1), e.shelf.tags.splice(i, 1), (e.open = Math.max(0, Math.min(e.open, e.levels.length - 1))); },
  };
  e.s = new Shared({ ask: send }, e.shelf);
  const { status, body } = await send('POST', way, how);
  expect(status).toBe(200);
  key = body.key;
  e.s.signedInAs(body.me);
  e.make = (name, n) => { e.levels.push({ name, n }), e.shelf.tags.push(undefined), (e.open = e.levels.length - 1), e.s.share(e.open); return e.s.now(); };
  e.build = (n) => { e.levels[e.open].n = n, e.s.touched(); return e.s.now(); };
  e.has = () => Object.fromEntries(e.levels.map((l) => [l.name, l.n]));
  return e;
}
const friend = async (access) => { const { code } = await boss.s.do('POST', 'invites', { name: 'Christian', access }); return editor('join', { code }); };
/** Boss makes Mill and leaves it for another, so it is free. */
const mill = async () => { await boss.make('Mill', 1); await boss.make('Yard', 1); };

test('a level made by one is with the other', async () => {
  await boss.make('Mill', 1);
  const c = await friend();
  await c.s.now();
  expect(c.has()).toEqual({ Mill: 1 });
  expect(c.s.closed).toEqual({ who: 'Marcus' });
  boss.open = -1, await boss.s.now(), await c.s.now();
  expect(c.s.closed).toBeUndefined();
  await c.build(2), await boss.s.now();
  expect(boss.has()).toEqual({ Mill: 2 });
});

test('offline changes are sent later', async () => {
  await mill();
  const c = await friend();
  await c.s.now();
  c.online = false;
  await c.build(5);
  expect([c.s.state, c.s.closed]).toEqual(['offline', undefined]);
  await boss.s.now();
  expect(boss.has().Mill).toBe(1);
  c.online = true, now += HOLDS * 60;
  await c.s.now(), await boss.s.now();
  expect(boss.has()).toEqual({ Mill: 5, Yard: 1 });
});

test('both changed it while one was offline: both versions are with both', async () => {
  await mill();
  const c = await friend();
  await c.s.now();
  c.online = false;
  await c.build(5);
  boss.open = 0, now += HOLDS * 2;
  await boss.build(7);
  boss.open = 1, await boss.s.now();
  c.online = true;
  await c.s.now(), await boss.s.now();
  expect(c.has()).toEqual({ Mill: 7, Yard: 1, 'Mill (copy)': 5 });
  expect(boss.has()).toEqual(c.has());
  expect(c.s.news).toContain('Mill (copy)');
});

test('taking over: what the first had not sent becomes a copy', async () => {
  await mill();
  const c = await friend();
  await c.s.now(), await c.s.now();
  boss.open = 0, await boss.s.now();
  expect(boss.s.closed).toEqual({ who: 'Christian' });
  await boss.s.take();
  expect(boss.s.closed).toBeUndefined();
  await c.build(3), await boss.s.now();
  expect(c.has()).toEqual({ Mill: 1, Yard: 1, 'Mill (copy)': 3 });
  expect(c.s.closed).toEqual({ who: 'Marcus' });
});

test('an answer that gets lost makes no copy', async () => {
  await mill();
  const c = await friend();
  await c.s.now();
  c.lose = true;
  await c.build(2), await c.build(3), await boss.s.now();
  expect(c.has()).toEqual({ Mill: 3, Yard: 1 });
  expect(boss.has()).toEqual(c.has());
});

test('what is built while a change is on its way is sent too', async () => {
  await mill();
  const c = await friend();
  await c.s.now();
  c.during = (m) => { if (m === 'PUT') c.during = undefined, (c.levels[0].n = 9), c.s.touched(); };
  await c.build(2);
  await c.s.now(), await boss.s.now();
  expect([c.has().Mill, boss.has().Mill]).toEqual([9, 9]);
});

test('access taken away: the changes stay on that Mac, and the shared level is untouched', async () => {
  await mill();
  const c = await friend();
  await c.s.now();
  c.online = false, await c.build(4);
  await boss.s.do('PUT', `people/${c.s.me.id}`, { access: { levels: [] } });
  c.online = true, await c.s.now(), await c.s.now();
  expect(c.has()).toEqual({ Mill: 1, Yard: 1, 'Mill (mine)': 4 });
  expect(c.shelf.tags[2]).toBeUndefined();
  expect(c.s.closed).toEqual({});
  await c.make('New', 1);
  expect([c.shelf.tags[3], c.s.news]).toEqual([undefined, expect.stringContaining('only on this Mac')]);
  await boss.s.now();
  expect(boss.has()).toEqual({ Mill: 1, Yard: 1 });
});

test('signed out: every level is still here', async () => {
  await mill();
  const c = await friend();
  await c.s.now();
  await boss.s.do('DELETE', `people/${c.s.me.id}`);
  await c.build(2);
  expect([c.s.state, c.has(), c.s.closed]).toEqual(['out', { Mill: 2, Yard: 1 }, undefined]);
});

test('put away and brought back', async () => {
  await mill();
  const c = await friend(), id = boss.shelf.tags[0].id;
  await c.s.now(), (c.open = 1), await c.s.now();
  await boss.s.do('POST', `levels/${id}/away`, { away: true });
  await c.s.now();
  expect([boss.has(), c.has()]).toEqual([{ Yard: 1 }, { Yard: 1 }]);
  await boss.s.do('POST', `levels/${id}/away`, { away: false });
  await c.s.now();
  expect(c.has()).toEqual({ Yard: 1, Mill: 1 });
});

test('going back to an older version reaches both, and nothing is lost', async () => {
  await mill();
  const c = await friend();
  await c.s.now(), await c.build(2);
  const id = c.shelf.tags[0].id;
  await c.s.restore(id, 1), await boss.s.now();
  expect([c.has().Mill, boss.has().Mill]).toEqual([1, 1]);
  expect((await c.s.get(`levels/${id}/versions`)).map((v) => v.version)).toEqual([3, 2, 1]);
});

test('a stroke or a game is not interrupted, and a level from a newer editor is only named', async () => {
  await mill();
  const c = await friend();
  await c.s.now(), (c.open = 1), await c.s.now();
  boss.open = 0, await boss.build(2);
  c.open = 0, c.busy = true, await c.s.now();
  expect(c.has().Mill).toBe(1);
  c.busy = false, await c.s.now();
  expect(c.has().Mill).toBe(2);
  await boss.s.do('PUT', 'levels/newer-level', { base: 0, name: 'Later', text: '{"format":2}' });
  await c.s.now();
  expect([c.s.unread, Object.keys(c.has())]).toEqual([['Later'], ['Mill', 'Yard']]);
});
