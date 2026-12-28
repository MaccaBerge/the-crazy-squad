// @ts-expect-error the tests run in Node, whose types the game does without
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { tileAt } from '../world/iso';
import { newLevel, newPainterly, readLevel, writeLevel, type Level, type ThingKind } from '../world/levelFile';
import { brokenBridges, brokenStairs, dogRoutes } from '../world/checks';
import { painterlyCopy } from '../world/painterly/convert';
import { flora, isFlora, isSolidFlora } from '../world/painterly/pack';
import { DEFAULT_GROVE } from '../world/painterly/groves';
import { soilAt } from '../world/painterly/soil';
import { check } from './checkView';
import { paintRiver, paintSoil, place } from './edit';
import { plainly } from './painterlyPicture';
import { Places } from './places';
import { usualAir } from '../world/painterly/air';
import { PLAIN_AIR } from '../world/painterly/moment';
import { FLORA, shelve } from '../world/painterly/pack';
import { readCard } from '../library/card';
import { asPlanted, dropGrove, guardsOf, plantGrove, startNature } from './nature';

const again = (l: Level) => readLevel(JSON.parse(JSON.stringify(writeLevel(l))));
const all = (l: Level) => l.grid.tiles.map((_, i) => i), solids = { ...DEFAULT_GROVE, solids: true, density: 200 };
const grown = (l: Level) => l.things.filter((t) => isFlora(t.kind));

test('water gets wet banks, and painting ground on it makes land again', () => {
  const l = newPainterly('W', 12);
  paintRiver(l, [{ x: 3, y: 3 }], true);
  expect([tileAt(l.grid, 3, 3)!.water, soilAt(l.grid, 3, 3), soilAt(l.grid, 4, 4)]).toEqual([true, 5, 5]);
  paintSoil(l, [{ x: 3, y: 3 }], 'trail', [{ x: 3, y: 3 }]);
  expect(tileAt(l.grid, 3, 3)!.water).toBeFalsy();
  expect(soilAt(l.grid, 4, 4)).toBe(soilAt(l.grid, 3, 3));
});

test('a planted area grows the same twice, survives a save, and leaves what is locked', () => {
  const a = newPainterly('A', 24), b = newPainterly('A', 24), id = plantGrove(a, solids, all(a));
  plantGrove(b, solids, all(b));
  expect(grown(a).length).toBeGreaterThan(40);
  expect(a.things).toEqual(b.things);
  expect(writeLevel(again(a))).toEqual(writeLevel(a));
  const kept = grown(a)[0];
  kept.locked = true;
  plantGrove(a, { ...solids, seed: 9 }, all(a), id);
  expect(a.things).toContain(kept);
  expect(a.things).not.toEqual(b.things);
  dropGrove(a, id);
  expect(grown(a)).toEqual([kept]);
});

test('nothing grows on guarded ground, and trees never close a way', () => {
  const l = newPainterly('G', 24);
  place(l, 'exit', 20, 20);
  l.grid.tiles[10 * 24 + 10].keep = true;
  const guarded = guardsOf(l);
  expect(guarded.has(20 * 24 + 20) && guarded.has(10 * 24 + 10)).toBe(true);
  for (const seed of [1, 2, 3]) {
    const t = again(l);
    plantGrove(t, { ...solids, seed, density: 300 }, all(t));
    expect(grown(t).some((p) => isSolidFlora(p.kind as never))).toBe(true);
    expect(grown(t).filter((p) => guarded.has(p.y * 24 + p.x))).toEqual([]);
    expect(check(t).way.findings.filter((p) => /exit/.test(p.text))).toEqual([]);
  }
});

test('the checks find a bridge and stairs that lead nowhere', () => {
  const l = newPainterly('B', 12), g = l.grid;
  expect([brokenBridges(g), brokenStairs(g)]).toEqual([[], []]);
  paintRiver(l, [3, 4, 5].flatMap((x) => g.tiles.slice(0, 12).map((_, y) => ({ x, y }))), false);
  for (const x of [3, 4]) Object.assign(tileAt(g, x, 6)!, { water: false, ground: 'bridge' });
  tileAt(g, 9, 9)!.ramp = 'N';
  expect(brokenBridges(g).length).toBeGreaterThan(0);
  expect(brokenStairs(g)).toEqual([{ x: 9, y: 9 }]);
  Object.assign(tileAt(g, 5, 6)!, { water: false, ground: 'bridge' });
  expect(brokenBridges(g)).toEqual([]);
});

test('an older level is copied, not changed, and only plants of the new look are in the copy', () => {
  const old = newLevel('Old', 16);
  place(old, 'pine' as ThingKind, 3, 3);
  const before = JSON.stringify(writeLevel(old)), { level } = painterlyCopy(old);
  expect(JSON.stringify(writeLevel(old))).toBe(before);
  expect(level.look).toBe('painterly');
  for (const t of level.things) if (isFlora(t.kind)) expect(flora(t.kind).id).toBe(t.kind);
  expect(writeLevel(again(level))).toEqual(writeLevel(level));
});

test('Twilight Crossing is saved as it was opened, has nothing to fix, and every dog finds the squad', () => {
  const file = JSON.parse(readFileSync('public/assets/levels/twilight-crossing.json', 'utf8')), l = readLevel(file);
  expect(JSON.parse(JSON.stringify(writeLevel(l)))).toEqual(file);
  expect(check(l).way.findings).toEqual([]);
  const routes = dogRoutes(l);
  expect(routes).toHaveLength(5);
  expect(routes.every((r) => r.path.length > 1)).toBe(true);
});

test('shows light and air that is worked on by day too, and leaves the rest as it is', () => {
  const spot = (kind: 'air-mist' | 'air-moon', out: boolean) => ({ ...usualAir(kind), kind, x: 0, y: 0, z: 0, out }), none = { ...PLAIN_AIR, rays: 1 };
  const all = [spot('air-mist', true), spot('air-mist', false), spot('air-moon', true)], { air, zones } = plainly(none, all);
  expect(zones[0].power * air.fog).toBeGreaterThan(50);
  expect(zones[1].power * air.fog).toBeLessThan(2);
  expect(zones[2].power).toBe(all[2].power); // strong enough as it was
  expect(plainly(none, all.slice(1, 2)).air).toBe(none);
});

test('an effect that an asset gets later shows in the level', () => {
  const l = newPainterly('E', 8), card = readCard({ format: 1, id: 'late', name: 'Late', group: 'prop', frame: [40, 40], foot: [20, 34], blocks: [0.9, 0.9] }).card!, { id } = shelve(card);
  l.things.push({ kind: id as ThingKind, x: 3, y: 3 });
  expect(new Places(l).effects).toHaveLength(0);
  shelve({ ...card, effects: [{ kind: 'smoke', at: [20, 5], amount: 100 }] });
  expect(new Places(l).effects).toHaveLength(1);
  FLORA.delete(id);
});

test('a planted area that was only looked at is not planted again', () => {
  const l = newPainterly('W', 12), id = plantGrove(l, solids, [30, 31, 32]), n = { ...startNature(), id, look: { ...solids }, cells: new Set([32, 30, 31]) };
  expect(asPlanted(l, n)).toBe(true);
  expect(asPlanted(l, { ...n, cells: new Set([30, 31, 33]) })).toBe(false);
  expect(asPlanted(l, { ...n, look: { ...solids, density: 50 } })).toBe(false);
  expect(asPlanted(l, { ...n, id: undefined })).toBe(false);
});
