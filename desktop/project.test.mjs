import { expect, test } from 'vitest';
import { localProject } from '../server/local.mjs';
import { inviteIn, project } from './project.mjs';

const started = (more = {}) => {
  const it = { kept: undefined, sent: [], at: 'https://project.test', online: true, service: localProject() };
  it.app = project({
    store: { get: async () => it.kept ?? null, set: async (t) => { it.kept = t; } }, address: () => it.at, token: async () => 'admin-token-0123456789', mac: 'Studio',
    fetch: async (url, init) => { it.sent.push(`${init.method} ${url}`); if (!it.online) throw new Error('offline'); return it.service.handle(new Request(url, { method: init.method, headers: init.headers, body: init.body })); }, ...more,
  });
  return it;
};

test('signs in, keeps the key to itself, and signs out', async () => {
  const it = started();
  expect(await it.app.state()).toEqual({ ready: true, signedIn: false });
  const a = await it.app.admin();
  expect([a.status, a.body.me.role, a.body.key]).toEqual([200, 'admin', undefined]);
  expect((await it.app.ask('POST', 'sync', {})).body.me.name).toBe('Marcus');
  const { body } = await it.app.ask('POST', 'invites', { name: 'Christian' }), other = started();
  other.service = it.service;
  expect((await other.app.join(body.code)).body.me.name).toBe('Christian');
  await it.app.leave();
  expect([it.kept, (await it.app.ask('POST', 'sync')).status]).toEqual([undefined, 401]);
});

test('the key only goes where it came from, over a safe line', async () => {
  const it = started();
  await it.app.admin();
  it.at = 'https://elsewhere.test', it.sent = [];
  expect([(await it.app.ask('POST', 'sync')).status, it.sent]).toEqual([401, []]);
  for (const at of ['http://project.test', 'file:///x', undefined, '']) { it.at = at; expect(await it.app.state()).toEqual({ ready: false, signedIn: false }); }
});

test('offline is offline, and the key is kept', async () => {
  const it = started();
  await it.app.admin();
  it.online = false;
  expect(await it.app.ask('POST', 'sync')).toEqual({ offline: true });
  expect((await it.app.state()).signedIn).toBe(true);
});

test('the page can\'t ask for just anything', async () => {
  const it = started();
  for (const [m, p] of [['POST', 'admin'], ['POST', 'join'], ['GET', '../x'], ['GET', '/people'], ['GET', 'people?x'], ['PATCH', 'people'], ['GET', 'https://x']]) await expect(it.app.ask(m, p)).rejects.toThrow('Not allowed');
});

test('only a whole invite link is one', () => {
  expect(inviteIn('crazysquad://join/abcd-2345-WXYZ-6789')).toBe('ABCD-2345-WXYZ-6789');
  for (const u of ['crazysquad://join/', 'crazysquad://join/ABCD', 'crazysquad://other/ABCD-2345-WXYZ-6789', 'https://join/ABCD-2345-WXYZ-6789', 'crazysquad://join/ABCD-2345-WXYZ-6789/x']) expect(inviteIn(u)).toBeUndefined();
});
