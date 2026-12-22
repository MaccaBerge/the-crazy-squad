import { TILE } from './constants';
import type { IsoGrid } from './iso';
import type { PickupKind } from './pickups';
import { solve, type Door, type Puzzle } from './puzzles';
import type { Zone } from './zones';

const at = (x: number, y: number) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });

/** Generated run objects, in world space. IDs are stable across checkpoint restarts. */
export function isoRun(grid: IsoGrid, solved: number[] = []) {
  const zones: Zone[] = [
    { id: 1, kind: 'Checkpoint', x: 8 * TILE, y: 11 * TILE, w: TILE, h: TILE, props: {} },
    { id: 2, kind: 'Trigger', x: 8 * TILE, y: 11 * TILE, w: TILE, h: TILE, props: { cutscene: 'reveal', target: 3 } },
    { id: 3, kind: 'LevelExit', x: TILE, y: 2 * TILE, w: TILE, h: TILE, props: {} },
    { id: 4, kind: 'Checkpoint', x: 3 * TILE, y: 2 * TILE, w: TILE, h: TILE, props: {} },
  ];
  const pickups: ({ id: number; kind: PickupKind; x: number; y: number })[] = [
    { id: 5, kind: 'treat', ...at(8, 16) },
    { id: 6, kind: 'treat', ...at(23, 20) },
    { id: 7, kind: 'heal', ...at(9, 9) },
    { id: 8, kind: 'treat', ...at(6, 5) },
  ];
  const puzzles: Puzzle[] = [{ id: 9, verb: 'hack', ...at(5, 2), opens: [10], done: false }];
  const doors: Door[] = [{ id: 10, look: 'gate', x: 4 * TILE, y: 2 * TILE, w: TILE, h: TILE, open: false }];
  for (const puzzle of puzzles) if (solved.includes(puzzle.id)) solve(puzzle, doors);
  for (const door of doors) syncGate(grid, door);
  return { zones, pickups, puzzles, doors };
}

/** Closes or opens the tile under a door: a gate blocks it, water can be walked once it has frozen over. */
export function syncGate(grid: IsoGrid, door: Door) {
  const t = grid.tiles[door.y / TILE * grid.w + door.x / TILE];
  if (door.look === 'gate') t.gate = !door.open;
  else t.water = !door.open;
}
