import { expect, test } from 'vitest';
import { findPath } from '../ai/path';
import { toTile } from './grid';

type Point = { type: string; x: number; y: number; width: number; height: number };
type Tile = { id: number; properties: { name: string; value: boolean }[] };

test('the logging yard connects every dog and the rail exit to the squad spawn', () => {
  const files = import.meta.glob('/public/assets/maps/logging-yard.tmj', { eager: true, query: '?raw', import: 'default' });
  const map = JSON.parse(Object.values(files)[0] as string);
  const tileset = map.tilesets[0];
  const blocked = new Set(tileset.tiles.filter((t: Tile) => t.properties.some(p => p.name === 'collides' && p.value))
    .map((t: Tile) => t.id + tileset.firstgid));
  const ground = map.layers.find((l: { name: string }) => l.name === 'Ground').data;
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= map.width || y >= map.height || blocked.has(ground[y * map.width + x]);
  const objects: Point[] = map.layers.flatMap((l: { objects?: Point[] }) => l.objects ?? []);
  const cell = (p: Point) => ({ x: toTile(p.x + p.width / 2), y: toTile(p.y + p.height / 2) });
  const start = cell(objects.find(o => o.type === 'PlayerSpawn')!);
  expect(solid(start.x, start.y)).toBe(false);
  const dogs = objects.filter(o => o.type === 'Dog');
  expect(dogs).toHaveLength(5);
  for (const target of [...dogs, objects.find(o => o.type === 'LevelExit')!]) {
    const end = cell(target);
    expect(solid(end.x, end.y)).toBe(false);
    expect(findPath(solid, start, end)).not.toBeNull();
  }
});
