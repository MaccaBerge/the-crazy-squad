// A little clearing to walk round in and try an asset from the library, before it is saved: once as it is drawn, once
// flipped, and with a tree beside it to see how big it is. The game plays it like any other level.

import type { Card } from '../library/card';
import { libId } from '../library/card';
import { around, shapesOf } from '../library/extras';
import { makeTile, newPainterly, type Level } from '../world/levelFile';
import { MATERIALS } from '../world/painterly/pack';
import { HOURS, type SceneGround, type SceneHour } from './artScene';

const SIZE = 28, MID = SIZE / 2;

export function trialLevel(c: Card, ground: SceneGround, hour: SceneHour): Level {
  const l = newPainterly(c.name, SIZE), kind = libId(c.id), wide = Math.ceil(Math.max(...around(shapesOf(c)).map(Math.abs), 0.5)), off = Math.min(6, 2 + wide);
  l.grid.soil = l.grid.soil!.map(() => MATERIALS.indexOf(ground)) as typeof l.grid.soil;
  const spots = [{ x: MID - off, y: MID - off }, { x: MID + off, y: MID - off, flip: true }].slice(0, c.mirror ? 2 : 1);
  if (c.on === 'water') for (const s of spots) for (let y = s.y - wide; y <= s.y + wide; y++) for (let x = s.x - wide; x <= s.x + wide; x++) l.grid.tiles[y * SIZE + x] = makeTile(0, '~')!;
  l.things = [{ kind: 'start', x: MID, y: MID }, ...spots.map((s) => ({ kind, ...s })), { kind: 'twilight-spruce', x: MID - off - wide - 2, y: MID + 1 }, { kind: 'twilight-grass-tuft', x: MID + 1, y: MID + 3 }];
  l.light = { ...l.light, time: HOURS[hour], moves: false };
  return l;
}
