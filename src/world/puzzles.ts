// Puzzle actions (characters blueprint §2–3): `Puzzle` objects on the Entities layer that only one squad member can
// work, and the `Door` objects they open. Pure logic; LevelScene draws them and runs the bodies.
// A Puzzle has `verb` (whose job it is) and `opens` (an object reference to the Door it opens). A Door has `look`:
// 'gate' (a barrier that slides away) or 'water' (that freezes over into a path).
// Levels from the editor have them as things (story.ts), and there one puzzle can open several doors.
// shortcut: a Tiled Puzzle opens one Door through `opens`; the world blueprint's Signals (`targets`, `activate`) take over
// when switches and plates exist.
// shortcut: Christian's `speed` verb is listed so maps can name it, but nothing on the map works it yet (timed switches).
import type { Vec } from '../movement';

export const PUZZLE_VERBS = ['hack', 'repair', 'freeze', 'speed'] as const;
export type PuzzleVerb = (typeof PUZZLE_VERBS)[number];
export const isPuzzleVerb = (v: unknown): v is PuzzleVerb => PUZZLE_VERBS.includes(v as PuzzleVerb);

export const DOOR_LOOKS = ['gate', 'water'] as const;
export type DoorLook = (typeof DOOR_LOOKS)[number];
export const isDoorLook = (v: unknown): v is DoorLook => DOOR_LOOKS.includes(v as DoorLook);

/** s of work to finish each verb, standing still at the puzzle; a hit stops it. */
export const WORK: Record<PuzzleVerb, number> = { hack: 1.2, repair: 1.6, freeze: 0.5, speed: 0 };
/** px from the active character's feet to a puzzle's spot that counts as at it. */
export const PUZZLE_REACH = 20;
/** Each verb's colour (the ability colours, so you can tell whose job it is at a glance). */
export const VERB_COLOR: Record<PuzzleVerb, number> = { hack: 0x4fd8f0, repair: 0xe0533d, freeze: 0x7fe3ff, speed: 0xffd23f };

export type Puzzle = { id: number; verb: PuzzleVerb; x: number; y: number; opens: number[]; done: boolean };
export type Door = { id: number; look: DoorLook; x: number; y: number; w: number; h: number; open: boolean };

/** What pressing interact at `p` does for a member whose verb is `verb`. */
export function tryWork(p: Puzzle, verb?: PuzzleVerb): 'work' | 'done' | 'wrong' {
  if (p.done) return 'done';
  return verb === p.verb ? 'work' : 'wrong';
}

/** The unsolved puzzle nearest `feet` within PUZZLE_REACH, if any. */
export function puzzleAt(puzzles: Puzzle[], feet: Vec) {
  let best: Puzzle | undefined, bestD = PUZZLE_REACH;
  for (const p of puzzles) {
    const d = Math.hypot(p.x - feet.x, p.y - feet.y);
    if (!p.done && d <= bestD) (best = p), (bestD = d);
  }
  return best;
}

/** Opens these doors. Returns the ones that were closed. */
export function open(ids: number[], doors: Door[]) {
  const opened = doors.filter((d) => !d.open && ids.includes(d.id));
  for (const d of opened) d.open = true;
  return opened;
}

/** Marks `p` solved and opens its doors. Returns the ones it opened. */
export function solve(p: Puzzle, doors: Door[]) {
  p.done = true;
  return open(p.opens, doors);
}

/** Work under way at a puzzle: `t` s done of WORK[verb]. */
export class Work {
  t = 0;
  constructor(readonly puzzle: Puzzle) {}

  get fraction() {
    const need = WORK[this.puzzle.verb];
    return need > 0 ? Math.min(1, this.t / need) : 1;
  }

  /** Returns true the step it finishes. */
  tick(dt: number) {
    this.t += dt;
    return this.fraction >= 1;
  }
}
