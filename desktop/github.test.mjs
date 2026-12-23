import { beforeEach, expect, test } from 'vitest';
import { github } from './github.mjs';

const CLIENT = 'Iv23abcdefghijklmnop', SHELF = 'public/assets/library';
let kept, asked, answers, time, hub;
const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
/** GitHub, as far as the app knows it. `answers`: 'METHOD path' to an answer, a list of them in turn, or how to make one. */
async function fetch(url, { method = 'GET', headers = {}, body } = {}) {
  const at = `${method} ${url.replace('https://api.github.com/repos/MaccaBerge/the-crazy-squad', '').replace(/^https:\/\/(api\.)?github\.com/, '')}`, sent = !body ? undefined : body.startsWith('{') ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body));
  asked.push({ at, sent, key: headers.Authorization });
  let a = answers[at];
  if (Array.isArray(a)) a = a.length > 1 ? a.shift() : a[0];
  if (typeof a === 'function') a = a(sent);
  if (!a) return json({ message: 'Not Found' }, 404);
  return a.status ? a : json(a);
}
const token = (n) => ({ access_token: `ghu_${n}`, expires_in: 28800, refresh_token: `ghr_${n}`, refresh_token_expires_in: 15897600 });
const signIn = async () => (await hub.connect(CLIENT)).done;
const box = (id, rev = 1) => ({ id, name: id, text: JSON.stringify({ id, rev }), png: new Uint8Array([1, 2, 3]) });
const writes = () => asked.filter(({ at }) => !at.startsWith('GET') && !at.includes('/login/'));

beforeEach(() => {
  (kept = null), (asked = []), (time = 0);
  answers = {
    'POST /login/device/code': { device_code: 'd', user_code: 'ABCD-1234', expires_in: 900, interval: 5 },
    'POST /login/oauth/access_token': [{ error: 'authorization_pending' }, { error: 'slow_down', interval: 10 }, token(1)],
    'GET /user': { login: 'MaccaBerge' },
    'GET /pulls?state=open&base=main&head=MaccaBerge:art%2Fmaccaberge': json([]),
    'GET /git/ref/heads/main': { object: { sha: 'main1' } },
    'GET /git/trees/main1?recursive=1': { tree: [] },
    'POST /git/refs': {}, 'PATCH /git/refs/heads/art/maccaberge': {},
    'POST /graphql': { data: {} },
    'POST /pulls': { number: 7 },
  };
  hub = github({ store: { get: async () => kept, set: async (t) => { kept = t ?? null; } }, fetch, now: () => time, sleep: async (ms) => { time += ms; } });
});

test('signs in with a code, at the pace GitHub asks for', async () => {
  const { code, done } = await hub.connect(CLIENT);
  expect(code).toBe('ABCD-1234');
  expect(await done).toBe('MaccaBerge');
  expect(time).toBe(20_000); // 5, 5 and then 10 seconds
  expect(await hub.who()).toBe('MaccaBerge');
  expect(JSON.stringify(asked.map((a) => a.sent))).not.toContain('secret');
  await hub.disconnect();
  expect([await hub.who(), kept]).toEqual([undefined, null]);
});
test('says why signing in failed, and a second try takes over from the first', async () => {
  answers['POST /login/oauth/access_token'] = { error: 'access_denied' };
  await expect(signIn()).rejects.toThrow('turned down');
  answers['POST /login/oauth/access_token'] = { error: 'expired_token' };
  await expect(signIn()).rejects.toThrow('ran out');
  answers['POST /login/device/code'] = { error: 'device_flow_disabled' };
  await expect(signIn()).rejects.toThrow('Enable Device Flow');
  await expect(hub.connect('')).rejects.toThrow('not registered');
  answers['POST /login/device/code'] = { device_code: 'd', user_code: 'x', expires_in: 900, interval: 5 };
  answers['POST /login/oauth/access_token'] = token(1);
  const first = await hub.connect(CLIENT), second = await hub.connect(CLIENT);
  expect([await first.done, await second.done]).toEqual([undefined, 'MaccaBerge']);
});
test('new art goes in one commit on a branch of its own, with a pull request', async () => {
  await signIn(), (asked = []);
  expect(await hub.send([box('red-box'), box('old-oak')])).toEqual({ sent: ['red-box', 'old-oak'], left: [], number: 7 });
  expect(writes().map((a) => a.at)).toEqual(['POST /git/refs', 'POST /graphql', 'POST /pulls']);
  const { input } = writes()[1].sent.variables;
  expect(input).toMatchObject({ branch: { branchName: 'art/maccaberge' }, expectedHeadOid: 'main1' });
  expect(input.fileChanges.additions.map((f) => f.path)).toEqual(['red-box/red-box.png', 'red-box/red-box.json', 'old-oak/old-oak.png', 'old-oak/old-oak.json'].map((f) => `${SHELF}/${f}`));
  expect(input.fileChanges.additions[0].contents).toBe('AQID');
  expect(writes()[2].sent).toMatchObject({ head: 'art/maccaberge', base: 'main' });
  expect(asked.every((a) => a.key === 'Bearer ghu_1')).toBe(true);
});
test('more art joins the pull request that is open, and a closed one is left behind', async () => {
  await signIn(), (asked = []);
  answers['GET /git/ref/heads/art/maccaberge'] = { object: { sha: 'old' } };
  await hub.send([box('red-box')]);
  expect(writes()[0]).toMatchObject({ at: 'PATCH /git/refs/heads/art/maccaberge', sent: { sha: 'main1', force: true } });
  asked = [];
  answers['GET /pulls?state=open&base=main&head=MaccaBerge:art%2Fmaccaberge'] = json([{ number: 7, head: { sha: 'art1' } }]);
  answers['GET /git/trees/art1?recursive=1'] = { tree: [] };
  expect((await hub.send([box('old-oak')])).number).toBe(7);
  expect(writes().map((a) => a.at)).toEqual(['POST /graphql']);
  expect(writes()[0].sent.variables.input.expectedHeadOid).toBe('art1');
});
test('an older version never replaces a newer one', async () => {
  await signIn(), (asked = []);
  const there = (id, rev) => (answers[`GET /git/blobs/${id}`] = { content: Buffer.from(box(id, rev).text).toString('base64') }, { path: `${SHELF}/${id}/${id}.json`, sha: id });
  answers['GET /git/trees/main1?recursive=1'] = { tree: [there('same', 1), there('newer', 3), there('older', 1)] };
  expect(await hub.send([box('same'), box('newer', 2), box('older', 2)])).toEqual({ sent: ['same', 'older'], left: ['newer'], number: 7 });
  expect(writes()[1].sent.variables.input.fileChanges.additions).toHaveLength(2);
  asked = [];
  expect(await hub.send([box('same')])).toEqual({ sent: ['same'], left: [], number: undefined });
  expect(writes()).toEqual([]);
});
test('a key that runs out is changed for a new one, once', async () => {
  await signIn(), (time += 28800_000), (asked = []);
  answers['POST /login/oauth/access_token'] = token(2);
  await Promise.all([hub.send([box('red-box')]), hub.send([box('old-oak')])]);
  expect(asked.filter((a) => a.at === 'POST /login/oauth/access_token').map((a) => a.sent)).toEqual([{ client_id: CLIENT, grant_type: 'refresh_token', refresh_token: 'ghr_1' }]);
  expect(asked.at(-1).key).toBe('Bearer ghu_2');
  (time += 28800_000), (answers['POST /login/oauth/access_token'] = { error: 'bad_refresh_token' });
  await expect(hub.send([box('red-box')])).rejects.toThrow('signed you out');
  expect(await hub.who()).toBeUndefined();
});
test('nothing but assets can be sent, and nothing at all without signing in', async () => {
  await expect(hub.send([box('red-box')])).rejects.toThrow('Connect');
  await signIn(), (asked = []);
  for (const id of ['../../src/main', 'a/b', 'A', '']) await expect(hub.send([box(id)])).rejects.toThrow('can\'t be used');
  await expect(hub.send([{ ...box('red-box'), text: '{"id":"other"}' }])).rejects.toThrow('can\'t be used');
  expect(asked).toEqual([]);
  answers['GET /pulls?state=open&base=main&head=MaccaBerge:art%2Fmaccaberge'] = json({}, 403);
  await expect(hub.send([box('red-box')])).rejects.toThrow('Read and write');
});
const LEVELS = 'public/assets/levels', mill = (more) => ({ file: 'old-mill', name: 'Old Mill', text: '{"things":[]}\n', ...more });
test('a level goes in a pull request of its own, with the art it needs', async () => {
  await signIn(), (asked = []);
  answers['GET /pulls?state=open&base=main&head=MaccaBerge:levels%2Fmaccaberge'] = json([]);
  expect(await hub.put(mill({ art: [box('old-oak')] }))).toEqual({ number: 7 });
  expect(writes().map((a) => a.at)).toEqual(['POST /git/refs', 'POST /graphql', 'POST /pulls']);
  const { input } = writes()[1].sent.variables;
  expect(input.branch.branchName).toBe('levels/maccaberge');
  expect(input.fileChanges.additions.map((f) => f.path)).toEqual([`${SHELF}/old-oak/old-oak.png`, `${SHELF}/old-oak/old-oak.json`, `${LEVELS}/old-mill.json`]);
  expect(writes()[2].sent).toMatchObject({ title: 'Add the level Old Mill', head: 'levels/maccaberge' });
});
test('a level the game has already is not sent again', async () => {
  await signIn(), (asked = []);
  answers['GET /pulls?state=open&base=main&head=MaccaBerge:levels%2Fmaccaberge'] = json([]);
  answers['GET /git/trees/main1?recursive=1'] = { tree: [{ path: `${LEVELS}/old-mill.json`, sha: 'm' }] };
  answers['GET /git/blobs/m'] = { content: Buffer.from(mill().text).toString('base64') };
  expect(await hub.put(mill())).toEqual({ number: undefined });
  expect(writes()).toEqual([]);
  await hub.put(mill({ text: '{"things":[1]}' }));
  expect(writes()[2].sent.title).toBe('Change the level Old Mill');
});
test('a level can\'t be put anywhere else', async () => {
  await signIn(), (asked = []);
  for (const bad of [{ file: '../../src/main' }, { file: 'a/b' }, { file: '' }, { file: undefined }, { text: '{}' }, { text: 'x' }, { art: [box('../x')] }]) await expect(hub.put(mill(bad))).rejects.toThrow();
  await expect(hub.put()).rejects.toThrow('not a level');
  expect(asked).toEqual([]);
});
