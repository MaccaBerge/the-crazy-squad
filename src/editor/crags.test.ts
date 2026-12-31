import { afterAll, expect, test } from 'vitest';
import { cardText, readCard } from '../library/card';
import { newPainterly, readLevel, writeLevel, type Level } from '../world/levelFile';
import { FLORA, flora, shelve, type FloraId } from '../world/painterly/pack';
import { DEFAULT_MOUNTAIN, raise } from './mountain';

const card = (id: string, blocks: number[], mountain: object, more = {}) => readCard({ format: 1, id, name: id, group: 'stone', frame: [100, 120], foot: [50, 90], blocks, mountain, ...more });
const N = 64, LINE = Array.from({ length: 12 }, (_, i) => ({ x: 24 + i, y: 28 }));
const made = (seed = 3) => { const l = newPainterly('Hill', N); l.things = [{ kind: 'start', x: 3, y: 60 }]; raise(l, LINE, { ...DEFAULT_MOUNTAIN, seed }, () => l.things); return l; };
const rocks = (l: Level) => l.things.filter((t) => String(t.kind).startsWith('lib:t-')), partOf = (k: string) => flora(k as FloraId).card!.mountain!;
afterAll(() => { for (const k of [...FLORA.keys()]) if (k.startsWith('lib:t-')) FLORA.delete(k); });

test('a description says where a rock belongs, and what is wrong with it', () => {
  const c = card('t-one', [3, 1.5], { part: 'face', steps: 4 }).card!;
  expect([c.mountain, c.fades]).toEqual([{ part: 'face', steps: 4 }, false]);
  expect(readCard(JSON.parse(cardText({ ...c, fades: true }))).card).toMatchObject({ mountain: c.mountain, fades: true });
  for (const [blocks, m] of [[[3, 1], { part: 'face' }], [[3, 1], { part: 'corner', steps: 5 }], [[3, 3], { part: 'peak', steps: 2 }], [[3, 3], { part: 'side' }], [[0, 0], { part: 'foot' }], [[3, 2.5], { part: 'face', steps: 2 }]] as const) expect(card('t-one', [...blocks], m).wrong, JSON.stringify(m)).toHaveLength(1);
});

test('without rocks in the library a mountain has none, and with them each stands where it belongs', () => {
  expect(rocks(made())).toEqual([]);
  for (const steps of [1, 2, 3, 4]) shelve(card(`t-face-${steps}`, [3, 1.5], { part: 'face', steps }).card!), shelve(card(`t-corner-${steps}`, [2.6, 2.6], { part: 'corner', steps }).card!);
  shelve(card('t-peak', [3, 3], { part: 'peak' }).card!), shelve(card('t-foot', [1, 1], { part: 'foot' }).card!), shelve(card('t-rim', [1, 0.8], { part: 'rim' }).card!);
  const found = new Set<string>();
  for (let seed = 1; seed <= 6; seed++) {
    const l = made(seed), h = (x: number, y: number) => l.grid.tiles[y * N + x].h, top = Math.max(...l.grid.tiles.map((t) => t.h));
    expect(rocks(l).length).toBeGreaterThan(10);
    for (const t of rocks(l)) {
      const { part, steps } = partOf(t.kind), own = h(t.x, t.y);
      found.add(part + (t.flip ? ' flipped' : ''));
      if (part === 'face') for (const i of [-1, 0, 1]) expect((t.flip ? h(t.x - 1, t.y + i) : h(t.x + i, t.y - 1)) - own, `${seed} ${t.kind} at ${t.x}, ${t.y}`).toBe(steps);
      if (part === 'corner') expect([h(t.x - 1, t.y - 1) - own, h(t.x - 1, t.y) - own, h(t.x, t.y - 1) - own]).toEqual([steps, 0, 0]);
      if (part === 'peak') expect(own).toBe(top);
      if (part === 'rim') expect(t.flip ? h(t.x - 1, t.y) : h(t.x, t.y - 1)).toBeLessThan(own);
    }
    expect(rocks(readLevel(JSON.parse(JSON.stringify(writeLevel(l)))))).toEqual(rocks(l));
    expect(rocks(made(seed))).toEqual(rocks(l));
  }
  for (const f of ['face', 'face flipped', 'corner', 'peak', 'foot', 'rim', 'rim flipped']) expect(found, f).toContain(f);
});
