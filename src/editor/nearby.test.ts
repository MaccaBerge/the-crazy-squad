import { expect, test } from 'vitest';
import { newPainterly, type Thing } from '../world/levelFile';
import { preview, stamp, take } from './area';
import { blocked, thingAt } from './edit';
import { aboutAll, Nearby } from './nearby';

const spruce = (x: number, y: number): Thing => ({ kind: 'twilight-spruce', x, y });
const forest = () => { const l = newPainterly('forest', 64); for (let y = 0; y < 60; y += 3) for (let x = y % 2; x < 60; x += 2) if (!thingAt(l, x, y)) l.things.push(spruce(x, y)); return l; };

test('what is near a thing is all that can be in its way', () => {
  const l = forest(), all = new Nearby(l.things);
  for (let y = 5; y < 40; y += 4) for (let x = 5; x < 40; x++) for (const off of [{ x: 0, y: 0 }, { x: 7, y: -7 }]) {
    const near = all.near(spruce(x, y));
    expect(near.length).toBeLessThan(40);
    expect(blocked({ ...l, things: near }, 'twilight-spruce', x, y, undefined, off)).toBe(blocked(l, 'twilight-spruce', x, y, undefined, off));
  }
  const [one] = all.at(6, 6);
  all.delete(one);
  expect(all.at(6, 6)).not.toContain(one);
  expect(aboutAll(l.things, [{ x: 30, y: 30 }]).length).toBeLessThan(l.things.length);
});

test('a copy in the hand shows what the click will do, and leaves the level alone', () => {
  const l = forest(), area = { x: 4, y: 4, w: 8, h: 8 }, copy = take(l, area), at = { x: 30, y: 29, w: 8, h: 8 };
  l.grid.tiles[33 * 64 + 33].path = true;
  for (const ground of [true, false]) {
    const was = structuredClone(l), shown = preview(l, copy, at, ground), done = structuredClone(l);
    expect(l).toEqual(was);
    stamp(done, copy, at, ground);
    expect(shown?.things).toEqual(done.things);
    expect(shown?.grid).toEqual(done.grid);
  }
});
