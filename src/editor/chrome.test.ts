import { expect, test } from 'vitest';
import { FULL, type Me } from '../../server/access';
import { layoutFor } from './chrome';
import { levelMenu, sharePanel, type MenuShows, type ShareShows } from './levelMenu';
import { codeIn, summary } from './projectDialog';
import { stageOf } from './review';

const on = (w: number, h: number) => Object.entries(layoutFor(w, h)).flatMap(([k, v]) => (v ? [k] : []));
test('the layout follows the window, and the smallest app window is no phone', () => {
  expect(on(1440, 900)).toEqual([]);
  expect(on(1200, 640)).toEqual(['narrow', 'icons', 'low']);
  expect(on(800, 600)).toEqual(['narrow', 'slim', 'icons', 'low']);
  expect(on(390, 780)).toEqual(['phone', 'narrow']);
});

const menu: MenuShows = { rows: [{ i: 0, name: 'Mill <1>', word: 'Ready', shared: true }, { i: 1, name: 'Mine', word: '', shared: false }], open: 0, signedIn: true, mayShare: true, renaming: false, sizing: false, said: '', inGame: [], away: [], mayBring: false, unread: [], lost: [{ name: 'Old <b>', when: '25 Dec' }], unfolded: new Set() };
test('only a level that is only here can be shared, by someone who may', () => {
  const shares = (m: MenuShows) => [...levelMenu(m).matchAll(/data-m="share" data-v="(\d)"/g)].map((k) => k[1]);
  expect(shares(menu)).toEqual(['1']);
  expect(shares({ ...menu, mayShare: false })).toEqual([]);
  expect(shares({ ...menu, signedIn: false })).toEqual([]);
  expect(levelMenu(menu)).toContain('Mill &#60;1&#62;');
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
