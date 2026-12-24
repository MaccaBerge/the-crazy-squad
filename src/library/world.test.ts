// Art from the library in a level: where it stands, what it blocks, what goes over what, and what is kept when it is gone.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { closerLook, dogRoutes } from '../world/checks';
import { footprint, makeTile, newPainterly, readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { FLORA, isUnknown, shelve } from '../world/painterly/pack';
import { put } from '../world/painterly/parts';
import { sortKey } from '../world/iso';
import { surveyWay } from '../world/way';
import { blocked, place } from '../editor/edit';
import { offered } from '../editor/tools';
import { libId, readCard, type Card } from './card';
import { usedIn } from './pictures';
import { lampsOn } from '../world/painterly/glow';
import { poolsOf } from '../world/painterly/moment';
import { DEFAULT_LIGHT, type LevelLight } from '../world/lighting';

const card = (id: string, more: Partial<Card> = {}) => { const c = readCard({ format: 1, id, name: id, group: 'prop', frame: [96, 64], foot: [48, 44], blocks: [1, 1], ...more }); expect(c.wrong).toEqual([]); shelve(c.card!); return libId(id); };
let l: Level, before: Set<unknown>;
beforeEach(() => { (l = newPainterly('Scene', 20)), (l.things = [{ kind: 'start', x: 2, y: 2 }]), (before = new Set(FLORA.keys())); });
afterEach(() => { for (const k of [...FLORA.keys()]) if (!before.has(k)) FLORA.delete(k); });

it('blocks as many tiles as its description says, turned round when it is flipped', () => {
  const wall = card('long-wall', { blocks: [5, 1] }), span = (t: Thing) => { const f = footprint(t); return [0, 1].map((i) => new Set(f.map((c) => c[i])).size); };
  expect(span({ kind: wall, x: 10, y: 10 })).toEqual([5, 1]);
  expect(span({ kind: wall, x: 10, y: 10, flip: true })).toEqual([1, 5]);
});
it('has someone in front of one end of a long wall and behind the other', () => {
  const wall = card('long-wall', { blocks: [5, 1] }), { parts } = put(l.grid, FLORA.get(wall)!, { x: 10, y: 10 } as never), keys = parts.map((p) => p.key), who = (x: number, y: number) => sortKey((x + 0.5) * 16, (y + 0.5) * 16, 0);
  expect(parts.length).toBeGreaterThan(8);
  expect(who(8, 12)).toBeGreaterThan(keys[0]); // before its near side, at the left end
  expect(who(12, 8)).toBeLessThan(keys[keys.length - 1]); // behind it, at the right end
});
it('two large things never stand in each other, and nothing stands in them', () => {
  const hut = card('hut', { blocks: [3, 3] });
  expect(place(l, hut, 10, 10)).toBeTruthy();
  expect(blocked(l, hut, 11, 11)).toBeTruthy();
  expect(blocked(l, 'twilight-spruce', 11, 10)).toBeTruthy();
  expect(blocked(l, hut, 14, 10)).toBeUndefined();
});
it('a boat goes on water, and everything else on land', () => {
  const boat = card('boat', { on: 'water' }), crate = card('crate');
  for (let y = 8; y < 13; y++) for (let x = 8; x < 13; x++) l.grid.tiles[y * 20 + x] = makeTile(0, '~')!;
  expect([blocked(l, boat, 10, 10), blocked(l, crate, 4, 4)]).toEqual([undefined, undefined]);
  expect(blocked(l, boat, 4, 4)).toBeTruthy();
  expect(blocked(l, crate, 10, 10)).toBeTruthy();
});
it('a level keeps what this version does not know, and says so', () => {
  place(l, card('crate'), 6, 6);
  const file = JSON.parse(JSON.stringify(writeLevel(l)));
  expect(file.format).toBe(15);
  FLORA.delete('lib:crate');
  const again = readLevel(file);
  expect(isUnknown('lib:crate')).toBe(true);
  expect(again.things).toContainEqual(expect.objectContaining({ kind: 'lib:crate', x: 6, y: 6 }));
  expect(JSON.parse(JSON.stringify(writeLevel(again)))).toEqual(file);
  expect(closerLook(again, surveyWay(again), dogRoutes(again)).map((f) => f.text).join()).toContain('“crate”');
  expect(writeLevel({ ...l, things: l.things.slice(0, 1) }).format).toBeLessThan(15);
});
it('what is put away is not offered, and stays in the levels', () => {
  const crate = card('crate');
  expect(offered(crate, false, 'painterly')).toBe(true);
  expect(offered(crate, false, 'valley')).toBe(false);
  place(l, crate, 6, 6), card('crate', { retired: true });
  expect(offered(crate, false, 'painterly')).toBe(false);
  expect(readLevel(writeLevel(l)).things.some((t) => t.kind === crate)).toBe(true);
});
it('someone in the open part of a tent stands in front of its back wall, and behind its front', () => {
  // Open towards the lower left, with a wall at the back and one on the right.
  const tent = card('tent', { solid: [[-2, -2, 2, -1.5], [1.5, -1.5, 2, 2]] } as never), a = FLORA.get(tent)!, { parts } = put(l.grid, a, { x: 10, y: 10 } as never), foot = 48 + 5;
  const at = (x: number, y: number) => { const across = foot + (x - y) * 16, p = parts.find((q) => across >= q.from && across < q.to)!; return sortKey((x + 10.5) * 16, (y + 10.5) * 16, 0) - p.key; };
  expect(at(-1.5, 0)).toBeGreaterThan(0); // inside: before the back wall
  expect(at(0, 0.5)).toBeLessThan(0); // inside, with the end of the right wall before it
  expect(at(0, -2.6)).toBeLessThan(0); // behind the tent
  expect(surveyWay({ ...l, things: [...l.things, { kind: tent, x: 10, y: 10 }] }).reach(9, 11)).toBe('here');
  expect(surveyWay({ ...l, things: [...l.things, { kind: tent, x: 10, y: 10 }] }).reach(10, 8)).toBe('closed');
});
it('a light hangs where it is on the picture, on the other side when it is flipped', () => {
  const lamp = FLORA.get(card('lamp', { lights: [{ at: [58, 14] }] } as never))!, at = { x: 100, y: 200, z: 8 };
  expect(lampsOn(lamp, at)).toMatchObject([{ x: 110, y: 200, z: 8, own: { height: 30 } }]);
  expect(lampsOn(lamp, at, true)).toMatchObject([{ x: 90 }]);
  const noon = { ...DEFAULT_LIGHT, lamps: 'dusk' as const }, power = (always: boolean, lamps = noon.lamps as LevelLight['lamps']) => poolsOf([{ ...lampsOn(lamp, at)[0], own: { ...lampsOn(lamp, at)[0].own!, always, steady: true } }], { ...noon, lamps }, 1, 0)[0].power;
  expect(power(true)).toBeGreaterThan(0.7);
  expect(power(false)).toBeLessThan(0.1);
  expect(power(true, 'off')).toBe(0);
});

it('the art of a level is found however big the level is', () => {
  const house = card('packed-house'), tent = card('packed-tent');
  for (const size of [32, 256]) {
    const l = newPainterly('t', size);
    l.things.push({ kind: house, x: 5, y: 5 }, { kind: tent, x: 9, y: 9, turn: 45 });
    const file = writeLevel(l);
    expect(!!file.plants, `${size}`).toBe(size === 256);
    expect(usedIn([JSON.parse(JSON.stringify(file))]).sort()).toEqual([house, tent]);
  }
});
