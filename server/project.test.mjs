import { beforeEach, expect, test } from 'vitest';
import { localProject } from './local.mjs';
import { letters, pack } from './pack.ts';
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

test('inviting someone again lets the same person back in, with their access', async () => {
  const boss = await admin(), c = await builder(boss), access = { levels: 'all', create: true, restore: true, away: true, approve: true, art: true };
  await boss('PUT', `people/${c.id}`, { access });
  await c('POST', 'leave', {});
  const { code } = await boss('POST', 'invites', { person: c.id });
  expect((await boss('GET', 'people')).invites).toMatchObject([{ name: 'Christian', person: c.id }]);
  expect((await nobody('POST', 'join', { code, mac: 'Air' })).me).toEqual({ id: c.id, name: 'Christian', role: 'builder', access });
  expect((await boss('GET', 'people')).people.map((p) => p.macs.length)).toEqual([1, 1]);
  expect((await nobody('POST', 'join', { code })).status).toBe(403);
});

test('inviting again is only for builders who are there, and ends when it is cancelled, too old or they are removed', async () => {
  const boss = await admin(), c = await builder(boss), again = () => boss('POST', 'invites', { person: c.id }), join = async ({ code }) => (await nobody('POST', 'join', { code })).status;
  for (const person of ['admin', 'nobody', null]) expect((await boss('POST', 'invites', { person })).status).toBe(404);
  const cancelled = await again();
  await boss('DELETE', `invites/${cancelled.id}`);
  expect(await join(cancelled)).toBe(403);
  const late = await again();
  now += INVITE_LASTS + 1;
  expect(await join(late)).toBe(403);
  const removed = await again();
  await boss('DELETE', `people/${c.id}`);
  expect(await join(removed)).toBe(403);
  expect((await boss('GET', 'people')).people).toHaveLength(1);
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
  expect((await c('POST', 'sync', {})).me.access).toEqual({ levels: [], create: false, restore: false, away: false, approve: false, art: false });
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
  expect(await put(boss, ID, 1, 2)).toMatchObject({ status: 409, held: true });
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

test('a level is ready, gets notes, and is approved', async () => {
  const boss = await admin(), c = await builder(boss), say = (who, state, version, note) => who('POST', `levels/${ID}/review`, { state, version, note });
  const review = async () => (await c('POST', 'sync', {})).levels[0].review;
  await put(c, ID, 0, 1);
  expect((await say(c, 'approved', 1)).status).toBe(403);
  expect((await say(c, 'changes', 1, 'No')).status).toBe(403);
  expect((await say(c, 'ready', 1)).status).toBe(200);
  expect(await review()).toEqual({ state: 'ready', version: 1, by: 'Christian', at: now });
  expect((await say(boss, 'changes', 1, '  ')).status).toBe(400);
  expect((await say(boss, 'changes', 1, 'More trees\nby the mill')).status).toBe(200);
  await put(c, ID, 1, 2);
  expect(await review()).toMatchObject({ state: 'changes', note: 'More trees\nby the mill', version: 1 });
  expect((await say(c, 'none', 2)).status).toBe(403); // the notes are not theirs to take away
  await say(c, 'ready', 2);
  expect((await say(boss, 'approved', 1)).status).toBe(409);
  expect((await say(boss, 'approved', 2)).status).toBe(200);
  expect(await review()).toMatchObject({ state: 'approved', version: 2 });
  await put(c, ID, 2, 3);
  expect(await review()).toBeUndefined();
  expect((await say(boss, 'grand', 3)).status).toBe(400);
  await boss('PUT', `people/${c.id}`, { access: { levels: [], approve: true } });
  expect((await say(c, 'ready', 3)).status).toBe(403);
  expect((await say(c, 'approved', 3)).status).toBe(200);
});

test('only the admin says what was sent to the game', async () => {
  const boss = await admin(), c = await builder(boss), sent = { version: 1, file: 'mill', number: 12 };
  await put(c, ID, 0, 1);
  expect((await c('POST', `levels/${ID}/sent`, sent)).status).toBe(403);
  for (const bad of [{ version: 2 }, { file: '../x' }, { number: 'one' }]) expect((await boss('POST', `levels/${ID}/sent`, { ...sent, ...bad })).status).toBe(400);
  expect((await boss('POST', `levels/${ID}/sent`, sent)).status).toBe(200);
  await put(c, ID, 1, 2);
  expect((await c('POST', 'sync', {})).levels[0].sent).toEqual({ ...sent, at: now });
});

test('approved art: the higher number wins, and only those who may add to it', async () => {
  const boss = await admin(), c = await builder(boss), card = (rev, id = 'oak') => JSON.stringify({ id, rev }), png = 'iVBORw0KGgoAAAA=';
  const add = (who, rev, p = png, text = card(rev), id = 'oak') => who('PUT', `art/${id}`, { text, png: p }), turn = async () => (await c('POST', 'sync', {})).art;
  expect(await turn()).toBe(0);
  expect((await add(c, 1)).status).toBe(403);
  for (const [r, p, t, id] of [[1, 'R0lGODlh'], [0], [1, png, '{'], [1, png, card(1, 'elm')], [1, png, card(1, 'Oak'), 'Oak']]) expect((await add(boss, r, p, t, id)).status).toBe(400);
  expect((await add(boss, 1, `iVBORw0KGgo${'A'.repeat(900_000)}`)).status).toBe(413);
  expect((await add(boss, 2)).status).toBe(200);
  expect((await add(boss, 2)).status).toBe(200); // the same once more
  expect(await turn()).toBe(1);
  expect((await add(boss, 2, 'iVBORw0KGgoBBBB=')).status).toBe(409);
  expect((await add(boss, 1)).status).toBe(409);
  expect((await add(boss, 3, 'iVBORw0KGgoBBBB=')).status).toBe(200);
  expect(await turn()).toBe(2);
  expect((await c('GET', 'art/oak'))).toMatchObject({ id: 'oak', rev: 3, png: 'iVBORw0KGgoBBBB=' });
  expect((await c('GET', 'art/elm')).status).toBe(404);
  expect((await nobody('GET', 'art')).status).toBe(401);
});

test('a packed level is kept packed, and an editor from before that gets its text', async () => {
  const boss = await admin(), one = JSON.stringify({ format: 12, name: 'Mill', n: 1 }), two = JSON.stringify({ format: 12, name: 'Mill', n: 2 }), send = (base, t) => boss('PUT', `levels/${ID}`, { base, name: 'Mill', packed: letters(pack(t)) });
  expect((await boss('POST', 'sync', {})).packs).toBe(true);
  expect((await send(0, one)).version).toBe(1);
  expect((await send(1, one)).version).toBe(1); // nothing new
  now += ONE_SITTING + 1;
  expect((await send(1, two)).version).toBe(2);
  expect(await boss('GET', `levels/${ID}/packed`)).toMatchObject({ version: 2, packed: letters(pack(two)) });
  expect(await boss('GET', `levels/${ID}`)).toMatchObject({ version: 2, text: two });
  expect((await boss('GET', `levels/${ID}/versions/1`)).text).toBe(one);
  expect(await boss('GET', `levels/${ID}/packed/1`)).toMatchObject({ packed: letters(pack(one)) });
  expect((await boss('POST', `levels/${ID}/restore`, { version: 1 })).version).toBe(3);
  expect((await boss('GET', `levels/${ID}`)).text).toBe(one);
});

test('levels from before there were packed ones are still given, and one that is not packed right is a no', async () => {
  const boss = await admin();
  await put(boss, ID, 0, 1);
  expect(await boss('GET', `levels/${ID}/packed`)).toMatchObject({ version: 1, text: text(1) });
  expect((await boss('PUT', `levels/${ID}`, { base: 1, name: 'Mill', packed: letters(pack(text(2))) })).version).toBe(2);
  for (const packed of ['', 'x', 7, '!!!', letters(new Uint8Array(40)), null]) expect((await boss('PUT', `levels/${ID}`, { base: 2, name: 'Mill', packed })).status, String(packed)).toBe(400);
  const big = new Uint8Array(1_000_001);
  big.set(pack(text(2)));
  expect((await boss('PUT', `levels/${ID}`, { base: 2, name: 'Mill', packed: letters(big) })).status).toBe(413);
  expect((await boss('GET', `levels/${ID}`)).text).toBe(text(2));
});

test('a picture for the game plan is there once, as it was sent', async () => {
  const boss = await admin(), c = await builder(boss, { levels: [], create: false }), data = letters(new Uint8Array([1, 2, 3, 4]));
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)))].map((n) => n.toString(16).padStart(2, '0')).join('').slice(0, 40), send = (at, body) => c('PUT', `planfiles/${at}`, body).then((r) => r.status);
  expect([await send(id, { type: 'image/webp', data }), await send(id, { type: 'image/webp', data })]).toEqual([200, 200]);
  expect(await boss('GET', `planfiles/${id}`)).toMatchObject({ type: 'image/webp', data });
  expect((await boss('GET', 'planfiles')).list).toEqual([id]);
  for (const [at, body] of [['0'.repeat(40), { type: 'image/webp', data }], [id, { type: 'text/html', data }], [id, { type: 'image/svg+xml', data }], [id, { type: 'image/png', data: '<b>' }], [id, {}]]) expect(await send(at, body)).toBe(400);
  expect((await nobody('GET', `planfiles/${id}`)).status).toBe(401);
  expect((await boss('GET', `planfiles/${'0'.repeat(40)}`)).status).toBe(404);
});

test('anyone in the project can report a bug or an idea, and only the admin answers', async () => {
  const boss = await admin(), c = await builder(boss, { levels: [], create: false }), d = await builder(boss), picture = letters(new Uint8Array([1, 2, 3]));
  const put = (who, id, more = {}) => who('PUT', `reports/${id}`, { kind: 'bug', text: ' The river\nstops ', where: 'Building “Mill”', ...more }).then((r) => r.status), list = async (who) => (await who('GET', 'reports')).reports;
  expect((await c('POST', 'sync', {})).reports).toBe(0);
  expect([await put(c, ID, { picture }), await put(c, ID, { picture })]).toEqual([200, 200]); // the answer got lost, and it was sent again
  expect(await list(boss)).toMatchObject([{ id: ID, kind: 'bug', text: 'The river\nstops', picture: true, by: 'Christian', at: now, mine: false, answer: 'new', news: true }]);
  expect(await list(c)).toMatchObject([{ mine: true, news: false }]);
  expect((await list(d))[0].news).toBe(false);
  expect((await boss('GET', `reports/${ID}/picture`)).data).toBe(picture);
  for (const more of [{ kind: 'x' }, { text: '  ' }, { text: 7 }, { picture: '<b>' }, { picture: 7 }, { picture: null }]) expect(await put(c, OTHER, more), JSON.stringify(more)).toBe(400);
  expect(await put(c, OTHER, { picture: 'A'.repeat(900_001) })).toBe(413);
  expect([await put(d, ID), (await c('POST', `reports/${ID}/answer`, { answer: 'done' })).status, (await d('DELETE', `reports/${ID}`)).status, (await boss('POST', `reports/${ID}/answer`, { answer: 'gone' })).status, (await nobody('GET', 'reports')).status]).toEqual([409, 403, 403, 400, 401]);
  await boss('POST', `reports/${ID}/answer`, { answer: 'planned', note: 'Next week' });
  expect(await list(c)).toMatchObject([{ answer: 'planned', note: 'Next week', news: true, turn: 2 }]);
  expect((await list(boss))[0].news).toBe(false);
  await c('DELETE', `reports/${ID}`);
  expect([await list(boss), (await boss('POST', 'sync', {})).reports, (await boss('GET', `reports/${ID}/picture`)).status, (await boss('POST', `reports/${ID}/answer`, { answer: 'done' })).status]).toEqual([[], 3, 404, 404]);
});
