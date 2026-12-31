// Two editors and the real service: what each of them has after building, being offline and getting in each other's way.

import { beforeEach, expect, test, vi } from 'vitest';
import { Shared } from '../src/project/sync.ts';
import { PlanShelf } from '../src/plan/shelf.ts';
import { localProject } from './local.mjs';
import { HOLDS } from './project.ts';

let now, project, boss;
beforeEach(async () => { now = 1e12; project = localProject({ now: () => now }); boss = await editor('admin', { token: 'admin-token-0123456789' }); });

const text = (n) => JSON.stringify({ format: 1, n });
const picture = (n) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n]);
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
    plan: new PlanShelf(),
    remove(i) { e.levels.splice(i, 1), e.shelf.tags.splice(i, 1), (e.open = Math.max(0, Math.min(e.open, e.levels.length - 1))); },
  };
  e.art = {}, e.game = {}, e.came = 0; // approved here, and in the game: rev and picture by id
  const card = (id, rev) => JSON.stringify({ id, rev });
  e.s = new Shared({ ask: send }, e.shelf, {
    mine: async () => Object.entries(e.art).filter(([id, a]) => a.rev > (e.game[id]?.rev ?? 0)).map(([id, a]) => ({ id, rev: a.rev, text: card(id, a.rev), png: picture(a.n) })),
    rev: (id) => Math.max(e.art[id]?.rev ?? 0, e.game[id]?.rev ?? 0),
    async take(id, t, png) { if (png[8] === 99) throw new Error('newer'); e.art[id] = { rev: JSON.parse(t).rev, n: png[8] }; },
    changed: () => e.came++,
  });
  e.arts = async () => { await e.s.now(), await e.s.arts; };
  e.approve = async (id, rev, n) => { e.art[id] = { rev, n }, await e.s.approvedArt(), await e.s.arts; };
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

test('taking over: what the first had not sent waits, and becomes a copy once the other changes it too', async () => {
  await mill();
  const c = await friend();
  await c.s.now(), await c.s.now();
  boss.open = 0, await boss.s.now();
  expect(boss.s.closed).toEqual({ who: 'Christian' });
  await boss.s.take();
  expect(boss.s.closed).toBeUndefined();
  await c.build(3), await boss.s.now();
  expect([c.has(), boss.has(), c.s.waitsFor()]).toEqual([{ Mill: 3, Yard: 1 }, { Mill: 1, Yard: 1 }, 'Marcus']);
  expect(c.s.closed).toEqual({ who: 'Marcus' });
  await boss.build(4), await c.s.now(), await c.s.now();
  expect(c.has()).toEqual({ Mill: 4, Yard: 1, 'Mill (copy)': 3 });
  expect(c.s.news).toContain('changed by someone else too');
});

test('only open elsewhere: a change waits, without a copy or a message, and is sent when they are out of it', async () => {
  await mill(); // boss has Yard open
  const c = await friend(), puts = [];
  await c.s.now(), await c.s.now(); // c has Mill open, and only looks at it
  boss.during = (method) => { if (method === 'PUT') puts.push(method); };
  boss.levels[0].n = 7, boss.shelf.tags[0].changed = true;
  await boss.s.now(), await boss.s.now(), await c.s.now();
  expect([boss.has(), c.has()]).toEqual([{ Mill: 7, Yard: 1 }, { Mill: 1, Yard: 1 }]);
  expect([boss.s.news, c.s.news, boss.s.waitsFor(0), puts]).toEqual(['', '', 'Christian', []]);
  await expect(boss.s.review(boss.shelf.tags[0].id, 'ready')).rejects.toThrow('Christian has this level open');
  c.open = 1, await c.s.now(), await boss.s.now(), await c.s.now();
  expect([boss.has(), c.has(), boss.s.waitsFor(0)]).toEqual([{ Mill: 7, Yard: 1 }, { Mill: 7, Yard: 1 }, undefined]);
});

test('opened elsewhere just before a change arrives: it waits too, and taking over sends it', async () => {
  await mill();
  const c = await friend();
  await c.s.now(), (c.open = 1), await c.s.now();
  boss.during = (method, path) => { if (path === 'sync') boss.during = undefined, project.db.run("UPDATE levels SET holder = (SELECT id FROM macs WHERE person != 'admin'), held = ? WHERE name = 'Mill'", now); };
  boss.levels[0].n = 7, boss.shelf.tags[0].changed = true, await boss.s.now();
  expect([boss.has(), boss.s.news, boss.shelf.tags[0].changed]).toEqual([{ Mill: 7, Yard: 1 }, '', true]);
  boss.open = 0, await boss.s.take(), await c.s.now();
  expect([boss.has(), c.has(), boss.s.waitsFor()]).toEqual([{ Mill: 7, Yard: 1 }, { Mill: 7, Yard: 1 }, undefined]);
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

test('ready, notes and approved, and nobody approves what they have not seen', async () => {
  await mill();
  const c = await friend(), id = boss.shelf.tags[0].id, at = (e) => e.s.list.find((l) => l.id === id).review?.state;
  await c.s.now();
  await c.build(2), await c.s.review(id, 'ready');
  await boss.s.now();
  expect(at(boss)).toBe('ready');
  await c.build(3);
  await expect(boss.s.review(id, 'approved')).rejects.toThrow('has changed');
  expect(boss.has().Mill).toBe(3);
  await boss.s.review(id, 'changes', 'A bridge'), await c.s.now();
  expect(c.s.listed().review.note).toBe('A bridge');
  await boss.s.review(id, 'approved');
  expect(at(boss)).toBe('approved');
  c.online = false;
  await expect(c.s.review(id, 'ready')).rejects.toThrow('online');
});

test('art approved by one is with the other', async () => {
  const c = await friend();
  await boss.approve('oak', 1, 1);
  c.game.elm = { rev: 2, n: 5 };
  await boss.approve('elm', 1, 1);
  await c.arts();
  expect([c.art, c.came]).toEqual([{ oak: { rev: 1, n: 1 } }, 1]); // the game's elm is newer
  await boss.approve('oak', 2, 7), await c.arts();
  expect(c.art.oak).toEqual({ rev: 2, n: 7 });
  await c.arts();
  expect(c.came).toBe(2);
});

test('art: who may not add keeps theirs, until they may; the first of two alike wins', async () => {
  const c = await friend();
  await c.approve('ash', 1, 3), await boss.arts();
  expect([c.s.mayArt, boss.art]).toEqual([false, {}]);
  await boss.s.do('PUT', `people/${c.s.me.id}`, { access: { ...c.s.me.access, art: true } });
  await c.arts(), await boss.arts();
  expect(boss.art).toEqual({ ash: { rev: 1, n: 3 } });
  boss.online = false, await boss.approve('ash', 2, 4), await c.approve('ash', 2, 5);
  boss.online = true, await boss.arts();
  expect([boss.art, c.art]).toEqual([{ ash: { rev: 2, n: 5 } }, { ash: { rev: 2, n: 5 } }]);
});

test('art from a newer editor is left where it is', async () => {
  const c = await friend();
  await boss.approve('oak', 1, 99), await boss.approve('elm', 1, 1), await c.arts();
  expect(c.art).toEqual({ elm: { rev: 1, n: 1 } });
});

test('levels travel packed, and an editor and a service from different times still understand each other', async () => {
  const c = await friend(), asked = [];
  let old = false; // the service from before levels were packed
  boss.during = c.during = (method, path) => { if (path.startsWith('levels/')) asked.push(`${method} ${path.split('/').slice(2).join('/')}`); };
  await boss.make('Mill', 1), await c.s.now();
  expect([c.has(), asked]).toEqual([{ Mill: 1 }, ['PUT ', 'GET packed']]);
  const handle = project.handle.bind(project), seen = [];
  project.handle = async (req) => {
    if (req.method === 'PUT') seen.push(Object.keys(await req.clone().json()).sort().join());
    const res = await handle(req), body = await res.json();
    if (old) delete body.packs;
    return Response.json(body, { status: res.status });
  };
  await boss.build(2), old = true, await boss.build(3), await c.s.now();
  expect([c.has(), seen, asked.at(-1)]).toEqual([{ Mill: 3 }, ['base,name,packed', 'base,name,text'], 'GET ']);
  old = false, now += 11 * 60_000, await boss.build(4), await c.s.now();
  const id = boss.shelf.tags[0].id, [, before] = await boss.s.get(`levels/${id}/versions`);
  expect([c.has(), await c.s.older(id, before.version)]).toEqual([{ Mill: 4 }, text(3)]);
});

test('one level that can not be unpacked does not hold up the others', async () => {
  await mill();
  const c = await friend(), quiet = vi.spyOn(console, 'warn').mockImplementation(() => {}), handle = project.handle.bind(project), id = boss.shelf.tags[0].id;
  project.handle = async (req) => { const res = await handle(req); return req.url.endsWith(`${id}/packed`) ? Response.json({ ...await res.json(), packed: 'AAAA' }) : res; };
  await c.s.now();
  expect([c.has(), c.s.unread, c.s.state]).toEqual([{ Yard: 1 }, ['Mill'], 'on']);
  quiet.mockRestore();
});

test('folders tidied by two at once, also offline, end up the same', async () => {
  const { FolderShelf } = await import('../src/project/sync.ts'), c = await friend(), F = 'folder-f', G = 'folder-g', all = async () => { for (const e of [c, boss, c]) await e.s.now(); };
  for (const e of [boss, c]) e.shelf.folders = new FolderShelf();
  await mill();
  const [mil, yard] = boss.shelf.tags.map((t) => t.id), seen = (e) => e.shelf.folders.now.list.map((f) => [f.name, ...f.levels]);
  boss.shelf.folders.take({ do: 'folder', id: F, name: 'Forest', colour: 'green' }, { do: 'put', level: mil, folder: F });
  await all();
  expect(seen(c)).toEqual([['Forest', mil]]);
  c.online = false;
  c.shelf.folders.take({ do: 'folder', id: G, name: 'Hills', colour: 'blue' }, { do: 'put', level: yard, folder: G }), await c.s.now();
  boss.shelf.folders.take({ do: 'folder', id: F, name: 'Wood', colour: 'pink' }), await boss.s.now();
  expect(seen(c)).toEqual([['Forest', mil], ['Hills', yard]]);
  c.online = true, await all();
  for (const e of [boss, c]) expect([seen(e), e.shelf.folders.kept.steps]).toEqual([[['Wood', mil], ['Hills', yard]], []]);
  // Nothing new: nothing is asked for.
  const asked = [];
  boss.during = (method, path) => asked.push(path);
  await boss.s.now();
  expect(asked).toEqual(['sync']);
});

test('a level that is only here keeps its place when it is shared, and steps that go nowhere don\'t pile up', async () => {
  const { FolderShelf } = await import('../src/project/sync.ts'), f = (boss.shelf.folders = new FolderShelf()), ID = 'my-own-level';
  boss.shelf.idOf = () => ID;
  f.take({ do: 'folder', id: 'folder-f', name: 'Forest', colour: 'green' });
  for (let i = 0; i < 700; i++) f.take({ do: 'put', level: ID, folder: i % 2 ? 'folder-f' : '' });
  expect(f.kept.steps.length).toBeLessThan(302);
  await boss.make('Mine', 1);
  expect([boss.shelf.tags[0].id, f.now.list[0].levels, f.kept]).toEqual([ID, [ID], { base: f.now, turn: 1, steps: [] }]);
});

const episode = (id, ...items) => ({ id, name: id, place: '', goal: '', c: '#ffa62b', notes: [], items: items.map((name) => ({ id: name, t: 'level', name, what: '', where: '', who: [], learn: [], st: 'Idea', lv: null, notes: [] })) });
test('the game plan is the same for everyone, also when both change it at once', async () => {
  const c = await friend(), a = boss.shelf.plan, b = c.shelf.plan, seen = (p) => p.now.eps.map((e) => `${e.name}: ${e.items.map((k) => k.name + k.what).join(' ')}`);
  a.now.eps.push(episode('One', 'mill', 'yard'));
  await boss.s.now(), await c.s.now();
  expect(seen(b)).toEqual(['One: mill yard']);
  // both at once, and one of them offline
  c.online = false;
  b.now.eps[0].items[0].what = '!', b.now.eps.push(episode('Two', 'road'));
  await c.s.now();
  a.now.eps[0].items.reverse(), await boss.s.now();
  c.online = true, await c.s.now(), await boss.s.now();
  expect(seen(a)).toEqual(['One: yard mill!', 'Two: road']);
  expect(b.now).toEqual(a.now);
  expect([a.changed, b.changed, a.turn, b.turn]).toEqual([false, false, 3, 3]);
  // the answer got lost: it is not done twice
  c.lose = true, b.now.eps[1].name = 'City', await c.s.now();
  expect(c.s.state).toBe('offline');
  await c.s.now(), await boss.s.now();
  expect([seen(a)[1], b.changed]).toEqual(['City: road', false]);
  // in the middle of a word, what others did waits
  b.busy = () => true, a.now.eps[0].name = 'Later', await boss.s.now(), await c.s.now();
  expect(b.now.eps[0].name).toBe('One');
  b.busy = () => false, await c.s.now();
  expect(b.now.eps[0].name).toBe('Later');
});
test('a project that was begun anew gets the plan that is here', async () => {
  boss.shelf.plan.now.eps.push(episode('One', 'mill')), await boss.s.now();
  project = localProject({ now: () => now });
  const c = await editor('admin', { token: 'admin-token-0123456789' });
  c.shelf.plan = boss.shelf.plan, await c.s.now();
  expect([c.shelf.plan.now.eps.length, c.shelf.plan.turn, c.shelf.plan.changed]).toEqual([1, 1, false]);
});

test('a bug one reports is new to the admin, and the answer is new to the one who wrote it', async () => {
  const c = await friend(), id = 'aaaaaaaa-1', fresh = (e, seen = 0) => e.s.newReports(seen).map((r) => r.answer);
  await c.s.do('PUT', `reports/${id}`, { kind: 'idea', text: 'Boats' });
  await boss.s.now();
  expect([fresh(boss), fresh(boss, 1), fresh(c)]).toEqual([['new'], [], []]);
  await boss.s.do('POST', `reports/${id}/answer`, { answer: 'planned' });
  await c.s.now();
  expect([fresh(c, 1), fresh(boss)]).toEqual([['planned'], []]);
  c.s.signedOut();
  expect(c.s.reports).toBeUndefined();
});
