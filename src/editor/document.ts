// The level being edited, with undo. A gesture (one drag of the mouse) is one step back.

import { tidyStory } from '../world/story';
import type { Level, Thing } from '../world/levelFile';
import { newRoom } from '../world/rooms';
import type { Cell } from './edit';
import type { Slices } from '../slices';
import { inverse, Memory, memorySteps, type Change } from './steps';

const STEPS = 100, LAST = 500; // versions

/** Tiles and corners from the first to the last, both along. `less`: things went from there, and the land is as it was. */
export interface Part { x0: number; y0: number; x1: number; y1: number; less?: boolean }
const NOWHERE: Part = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, less: true };
export const joined = (a: Part, b: Part): Part => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), less: a.less && b.less });
export const landAt = (cells: Iterable<Cell>): Part => { let { x0, y0, x1, y1 } = NOWHERE; for (const { x, y } of cells) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)); return { x0, y0, x1, y1 }; };

/** What was changed, one after the other, and the place it was made in, so undoing it shows it. `slid`: how many tiles all of the land went, because rows came or went before it. */
interface Step { changes: Change[]; at?: Cell; slid?: Cell }

export class LevelDoc {
  private past: Step[] = [];
  private future: Step[] = [];
  /** Set while a gesture goes on: the place it began in. */
  private before?: { at?: Cell; slid?: Cell };
  private memory?: Memory; // the level after the last step
  /** The building whose inside is being edited, by the tile it stands on. */
  private at?: Cell;
  /** While the game runs, its panel is about the whole level, also when a room is open. */
  outdoors = false;
  /** The level can be looked at, not changed: someone else has it, or it is not this person's (src/project/sync.ts). */
  frozen = false;
  /** Counts every change, so the picture knows when to redraw from scratch. */
  version = 0;
  private readonly parts = new Map<number, Part>(); // what each of the last versions changed, of those that said so
  private known = -1; // the version the memory is of

  constructor(public whole: Level, private readonly changed: () => void = () => {}, private readonly refused: () => void = () => {}) {}

  /** The building the open room is in. */
  get home() { const { at } = this; return at && this.whole.things.find((t) => t.kind === 'cabin' && t.x === at.x && t.y === at.y && t.inside); }
  /** What the tools work on: the level, or the inside of one of its buildings. */
  get level(): Level { return (!this.outdoors && this.home?.inside) || this.whole; }

  /** Opens the inside of a building. The first time, that makes it a room to begin with. */
  enter(home: Thing) {
    if (!home.inside) this.edit(() => { home.inside = newRoom(); });
    (this.at = { x: home.x, y: home.y }), this.version++;
  }
  leave() { (this.at = undefined), this.version++; }

  /** What has changed in the level since the last step or the start of this gesture. */
  private news(part?: Part): Change | undefined { this.known = this.version; if (this.memory) return this.memory.take(this.whole, part); this.memory = new Memory(this.whole); }
  /** Where this gesture changed the land. Undefined when it did more than that, or never said that it did anything. */
  private stroke() { return this.version === this.known ? undefined : this.since(this.known); }
  /** The copy that undo compares with, made in small pieces before it is needed: in a gigantic level it takes a while. */
  *ready(): Slices<void> {
    const { whole, version } = this;
    if (this.memory) return;
    const made = yield* memorySteps(whole);
    if (!this.memory && this.whole === whole && this.version === version) (this.memory = made), (this.known = version);
  }
  /** Everything that changed after this version lies in here. Undefined: it may be anywhere, or something else than the land. */
  since(version: number): Part | undefined {
    if (this.version - version > LAST || version < 0) return;
    let all = NOWHERE;
    for (let v = version + 1; v <= this.version; v++) { const p = this.parts.get(v); if (!p) return; all = joined(all, p); }
    return all;
  }
  private back(changes: readonly Change[]) { for (let i = changes.length - 1; i >= 0; i--) this.memory!.apply(this.whole, inverse(changes[i])); }

  get canUndo() { return !this.frozen && this.past.length > 0; }
  get canRedo() { return !this.frozen && this.future.length > 0; }
  get busy() { return this.before !== undefined; }

  begin() {
    if (this.before) return;
    const loose = this.news(this.since(this.known)); // changed without a gesture, such as its name: it goes with the step before
    if (loose) this.past.at(-1)?.changes.push(loose);
    this.before = { at: this.at };
  }
  /** Something changed. `part`: no more than the land there, with things on it taken away. Then little is worked out again. */
  touch(part?: Part) {
    this.version++;
    // Stairs beside it may go too, and a tile is drawn from the corners round it.
    if (part) this.parts.set(this.version, { x0: part.x0 - 1, y0: part.y0 - 1, x1: part.x1 + 2, y1: part.y1 + 2, less: part.less }), this.parts.delete(this.version - LAST);
  }

  /** Ends the gesture. If nothing changed, there is nothing to undo. */
  commit() {
    if (this.before === undefined) return;
    tidyStory(this.level.things);
    const { at, slid } = this.before, part = this.stroke(), change = this.news(part);
    this.before = undefined;
    if (!change) return;
    if (this.frozen) return this.back([change]), (this.at = at), this.version++, this.refused();
    this.past.push({ changes: [change], at, slid });
    if (this.past.length > STEPS) this.past.shift();
    this.future = [];
    this.touch(part && NOWHERE), (this.known = this.version); // after a stroke the picture is up to date already
    this.changed();
  }

  /** Back to how it was when the gesture began, which goes on. */
  rewind() {
    if (!this.before) return;
    const part = this.stroke(), change = this.news(part);
    if (change) this.back([change]);
    (this.at = this.before.at), this.touch(part && !change?.things ? part : undefined), (this.known = this.version);
  }
  cancel() { this.rewind(); this.before = undefined; }

  /** One change as one step. */
  edit(change: (l: Level, whole: Level) => void, slid?: Cell) { this.begin(); if (slid) this.before!.slid = slid; change(this.level, this.whole); this.touch(); this.commit(); }

  /** Takes the last step back and opens it once more, to make it in another way. */
  again(): boolean {
    const step = this.next(this.past), loose = step && this.news(this.since(this.known));
    if (!step) return false;
    if (loose) return step.changes.push(loose), this.past.push(step), false;
    this.back(step.changes), (this.before = { at: step.at, slid: step.slid }), this.version++, (this.known = this.version);
    return true;
  }

  /** Both say how many tiles the land went, if it did. */
  undo(): Cell | undefined {
    const step = this.next(this.past), loose = step && this.news();
    if (!step) return;
    if (loose) step.changes.push(loose);
    this.back(step.changes), this.future.push(step), this.shown(step);
    return step.slid && { x: -step.slid.x, y: -step.slid.y };
  }
  redo(): Cell | undefined {
    const step = this.next(this.future), loose = step && this.news();
    if (!step) return;
    if (loose) this.back([loose]), step.changes.unshift(inverse(loose));
    for (const c of loose ? step.changes.slice(1) : step.changes) this.memory!.apply(this.whole, c);
    this.past.push(step), this.shown(step);
    return step.slid;
  }
  private next(from: Step[]) { return this.busy || this.frozen ? undefined : from.pop(); }
  private shown({ at }: Step) { (this.at = at), this.version++, (this.known = this.version), this.changed(); }
}
