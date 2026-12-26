import { expect, test } from 'vitest';
import { FULL, type Me } from '../../server/access';
import { layoutFor } from './chrome';
import { noFolders, type Folders } from '../../server/folders';
import { ago, inOrder, levelMenu, sharePanel, shutKey, sorted, withEpisodes, type EpisodeRow, type MenuShows, type ShareShows } from './levelMenu';
import { codeIn, summary } from './projectDialog';
import { stageOf } from './review';

const on = (w: number, h: number) => Object.entries(layoutFor(w, h)).flatMap(([k, v]) => (v ? [k] : []));
test('the layout follows the window, and the smallest app window is no phone', () => {
  expect(on(1440, 900)).toEqual([]);
  expect(on(1200, 640)).toEqual(['narrow', 'icons', 'low']);
  expect(on(800, 600)).toEqual(['narrow', 'slim', 'icons', 'low']);
  expect(on(390, 780)).toEqual(['phone', 'narrow']);
});

const menu: MenuShows = { rows: [{ i: 0, id: 'level-aa', name: 'Mill <1>', word: 'Ready', shared: true }, { i: 1, id: 'level-bb', name: 'Mine', word: '', shared: false }], open: 0, signedIn: true, mayShare: true, episodes: new Map(), folders: noFolders(), shut: new Set(), query: '', now: 0, said: '', undo: false, inGame: [], away: [], mayBring: false, unread: [], lost: [{ name: 'Old <b>', when: '25 Dec' }], unfolded: new Set() };
test('only levels that are only here can be shared, by someone who may', () => {
  const shares = (m: MenuShows) => levelMenu(m).includes('data-m="shareall"');
  expect(shares(menu)).toBe(true);
  for (const m of [{ mayShare: false }, { signedIn: false }, { rows: menu.rows.slice(0, 1) }]) expect(shares({ ...menu, ...m })).toBe(false);
  expect(levelMenu(menu)).toContain('Mill &#60;1&#62;');
});

test('levels lie in their folders, and new ones are always seen', () => {
  const folders: Folders = { list: [{ id: 'folder-f', name: 'Forest', colour: 'green', levels: ['put-away', 'level-bb'] }], loose: ['level-cc'] }, rows = ['aa', 'bb', 'cc'].map((k) => ({ id: `level-${k}` }));
  expect(sorted(rows, folders)).toMatchObject({ folders: [{ rows: [{ id: 'level-bb' }] }], loose: [{ id: 'level-cc' }, { id: 'level-aa' }] });
  const shown = (m: Partial<MenuShows>) => [...levelMenu({ ...menu, folders, ...m }).matchAll(/data-m="open" data-v="(\d)"/g)].map((k) => k[1]).join('');
  expect([shown({}), shown({ shut: new Set(['folder-f']) }), shown({ shut: new Set(['folder-f']), query: 'MINE' })]).toEqual(['10', '0', '1']);
});

test('levels that are chosen but not in sight are counted, so none is removed unseen', () => {
  const folders: Folders = { list: [{ id: 'folder-f', name: 'Forest', colour: 'green', levels: ['level-bb'] }], loose: [] }, shut = new Set(['folder-f']), s = { ...menu, folders, shut, picks: new Set(['level-aa', 'level-bb']) };
  expect([inOrder(s), inOrder(s, true), inOrder({ ...s, query: 'mine' }, true)]).toEqual([['level-bb', 'level-aa'], ['level-aa'], ['level-bb']]);
  expect(levelMenu(s)).toContain('2 levels chosen<small>1 not in sight</small>');
  expect(levelMenu({ ...s, shut: new Set() })).not.toContain('not in sight');
});

test('an episode shows the levels that are made, and is folded while there are none', () => {
  const episode = (id: string, levels: [string, string][]): [string, EpisodeRow] => [id, { id, name: id, ink: '#fff', tag: '1', of: 3, levels: new Map(levels) }], episodes = new Map([episode('begun', [['level-bb', '1.2']]), episode('empty', [])]);
  const folders: Folders = { list: [{ id: 'folder-f', name: 'Forest', colour: 'green', levels: ['level-bb', 'level-aa'] }], loose: [] }, s = { ...menu, episodes, folders: withEpisodes(folders, episodes.values()) }, open = (m: MenuShows) => [...levelMenu(m).matchAll(/data-m="fold" data-v="([\w-]+)" data-grab aria-expanded="true"/g)].map((k) => k[1]);
  expect(open(s)).toEqual(['begun', 'folder-f']);
  expect(open({ ...s, shut: new Set(['begun', shutKey('empty', true)]) })).toEqual(['empty', 'folder-f']);
  expect(levelMenu(s)).toContain('1 of 3');
  expect(sorted(menu.rows, s.folders).folders.map((f) => f.rows.length)).toEqual([1, 0, 1]); // in the plan or in a folder, not both
});

test('when something was changed reads as people say it', () => {
  const now = Date.UTC(2026, 11, 25, 12), H = 3_600_000;
  expect([0, 61_000, 2 * H, 30 * H, 72 * H, 30 * 24 * H].map((n) => ago(now - n, now))).toEqual(['just now', '1 minute ago', '2 hours ago', 'yesterday', '3 days ago', '25 Nov']);
});

const me: Me = { id: 'admin', name: 'Marcus', role: 'admin', access: FULL }, listed = { id: 'aaaaaaaa', name: 'Mill', version: 1, by: 'Marcus', at: 0, away: false, mayEdit: true };
const share: ShareShows = { name: 'Mill', state: 'shared', joinable: true, mayShare: true, at: 0, word: 'Building', stage: stageOf(listed, me), busy: false, replacing: false, others: [], said: '' };
test('Share has one green button, or none', () => {
  const green = (s: ShareShows) => sharePanel(s).match(/class="wide go"/g)?.length ?? 0;
  expect(green(share)).toBe(1);
  for (const state of ['alone', 'none'] as const) for (const joinable of [true, false]) expect(green({ ...share, stage: undefined, state, joinable })).toBe(1);
  expect(green({ ...share, stage: stageOf({ ...listed, review: { state: 'ready', version: 1, by: 'Marcus', at: 0 }, sent: { version: 1, file: 'mill', at: 0 } }, { ...me, access: { ...FULL, approve: false } }) })).toBe(0);
});
test('what someone may do reads as a sentence', () => {
  expect(summary({ ...FULL, approve: false, art: false })).toBe('Changes every level and makes new ones');
  expect(summary({ levels: ['a'], create: false, restore: false, away: false, approve: false, art: true })).toBe('Changes 1 level and approves art');
  expect(summary({ levels: [], create: false, restore: false, away: false, approve: false, art: false })).toBe('Looks at the levels');
});

test('an invite can be pasted as the whole link or only the code', () => {
  const code = 'ABCD-2345-WXYZ-6789', page = 'https://the-crazy-squad.marcus-linna-berge.workers.dev/join';
  for (const pasted of [code, ` ${code}\n`, `${page}#${code}`, `Here: ${page}#${code}.`, `crazysquad://join/${code}`]) expect(codeIn(pasted)).toBe(code);
  expect(codeIn('abcd2345wxyz6789')).toBe('abcd2345wxyz6789'); // the service puts the dashes in
  for (const cut of [page, `${page}#ABCD-2345`]) expect(() => codeIn(cut)).toThrow('not complete');
});
