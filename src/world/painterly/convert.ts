// A Painterly Twilight copy of a level in an older look. The land, the squad and the enemies stay; the ground and the plants
// become the ones of Phase 5I. What Phase 5I has no art for is left out, and said. The level itself is left alone. No Phaser.

import { tileAt } from '../iso';
import { isPlant, readLevel, writeLevel, type Level, type Thing } from '../levelFile';
import { DEFAULT_LIGHT } from '../lighting';
import type { ValleyArt } from '../valleyNature';
import type { FloraId, Material } from './pack';
import { nudge } from './place';
import { layAt, newSoil } from './soil';
import { PAINTERLY_LIGHT } from './sky';

const PLANTS: Record<ValleyArt, FloraId> = {
  spruce: 'twilight-spruce', birch: 'twilight-silver-birch', granite: 'twilight-slate-outcrop', heather: 'twilight-berry-bush', fern: 'twilight-fern',
  oak: 'twilight-old-oak', pine: 'twilight-windswept-pine', sapling: 'twilight-young-spruce', 'young-birch': 'twilight-young-birch', shrub: 'twilight-round-shrub', blueberry: 'twilight-blueberry', juniper: 'twilight-juniper',
  boulder: 'twilight-moss-boulder', stones: 'twilight-loose-stones', stump: 'twilight-stump', log: 'twilight-fallen-log', snag: 'twilight-bare-snag',
};
const GROUND: Record<string, Material> = { deep: 'deep-floor', earth: 'packed-earth', rock: 'rocky-ground', wet: 'wet-ground' };

export function painterlyCopy(from: Level): { level: Level; left: string[] } {
  const l = readLevel(JSON.parse(JSON.stringify(writeLevel(from)))), { grid: g } = l, left: string[] = [];
  (l.look = 'painterly'), (l.scatter = false), (l.name = `${from.name.slice(0, 30)} Twilight`), (l.light = PAINTERLY_LIGHT(DEFAULT_LIGHT)), (g.soil = newSoil(g.w, g.h));
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const t = tileAt(g, x, y)!;
    if (t.water || t.ground === 'bridge') for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) layAt(g, x + dx, y + dy, 'wet-ground');
  }
  g.tiles.forEach((t, i) => {
    const x = i % g.w, y = Math.floor(i / g.w);
    if (t.floor) layAt(g, x, y, GROUND[t.floor]);
    else if (t.path) layAt(g, x, y, 'trail');
  });
  if (g.tiles.some((t) => t.tall)) left.push('tall grass');
  if (g.tiles.some((t) => t.snow)) left.push('snow');
  const cabins = l.things.filter((t) => t.kind === 'cabin').length;
  if (cabins) left.push(cabins === 1 ? 'the cabin' : `${cabins} cabins`);
  for (const t of g.tiles) delete t.tall, delete t.snow, delete t.floor, delete t.path, delete t.piece;
  l.things = l.things.flatMap((t): Thing[] => {
    if (t.kind === 'cabin') return [];
    if (t.kind === 'sunbeam') return [{ kind: 'air-beam', x: t.x, y: t.y }];
    if (!isPlant(t.kind)) return [t];
    const kind = PLANTS[t.kind], { dx, dy } = nudge(kind, { x: t.plant?.x ?? 0, y: t.plant?.y ?? 0 });
    return [{ kind, x: t.x, y: t.y, ...(t.flip ? { flip: true } : {}), ...(dx ? { dx } : {}), ...(dy ? { dy } : {}) }];
  });
  return { level: readLevel(JSON.parse(JSON.stringify(writeLevel(l)))), left };
}
