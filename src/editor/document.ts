// The level being edited, with undo. A gesture (one drag of the mouse) is one step back.

import { tidyStory } from '../world/story';
import type { Level, Thing } from '../world/levelFile';
import { newRoom } from '../world/rooms';
import type { Cell } from './edit';
import { inverse, Memory, type Change } from './steps';

const STEPS = 100;

/** What was changed, one after the other, and the place it was made in, so undoing it shows it. */
interface Step { changes: Change[]; at?: Cell }

export class LevelDoc {
  private past: Step[] = [];
  private future: Step[] = [];
  /** Set while a gesture goes on: the place it began in. */
  private before?: { at?: Cell };
  private memory?: Memory; // the level after the last step
  /** The building whose inside is being edited, by the tile it stands on. */
  private at?: Cell;
  /** While the game runs, its panel is about the whole level, also when a room is open. */
  outdoors = false;
  /** The level can be looked at, not changed: someone else has it, or it is not this person's (src/project/sync.ts). */
  frozen = false;
  /** Counts every change, so the picture knows when to redraw from scratch. */
  version = 0;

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
  private news(): Change | undefined { if (this.memory) return this.memory.take(this.whole); this.memory = new Memory(this.whole); }
  private back(changes: readonly Change[]) { for (let i = changes.length - 1; i >= 0; i--) this.memory!.apply(this.whole, inverse(changes[i])); }

  get canUndo() { return !this.frozen && this.past.length > 0; }
  get canRedo() { return !this.frozen && this.future.length > 0; }
  get busy() { return this.before !== undefined; }

  begin() {
    if (this.before) return;
    const loose = this.news(); // changed without a gesture, such as its name: it goes with the step before
    if (loose) this.past.at(-1)?.changes.push(loose);
    this.before = { at: this.at };
  }
  touch() { this.version++; }

  /** Ends the gesture. If nothing changed, there is nothing to undo. */
  commit() {
    if (this.before === undefined) return;
    tidyStory(this.level.things);
    const { at } = this.before, change = this.news();
    this.before = undefined;
    if (!change) return;
    if (this.frozen) return this.back([change]), (this.at = at), this.version++, this.refused();
    this.past.push({ changes: [change], at });
    if (this.past.length > STEPS) this.past.shift();
    this.future = [];
    this.touch();
    this.changed();
  }

  /** Back to how it was when the gesture began, which goes on. */
  rewind() {
    if (!this.before) return;
    const change = this.news();
    if (change) this.back([change]);
    (this.at = this.before.at), this.version++;
  }
  cancel() { this.rewind(); this.before = undefined; }

  /** One change as one step. */
  edit(change: (l: Level, whole: Level) => void) { this.begin(); change(this.level, this.whole); this.touch(); this.commit(); }

  undo() {
    const step = this.next(this.past), loose = step && this.news();
    if (!step) return;
    if (loose) step.changes.push(loose);
    this.back(step.changes), this.future.push(step), this.shown(step);
  }
  redo() {
    const step = this.next(this.future), loose = step && this.news();
    if (!step) return;
    if (loose) this.back([loose]), step.changes.unshift(inverse(loose));
    for (const c of loose ? step.changes.slice(1) : step.changes) this.memory!.apply(this.whole, c);
    this.past.push(step), this.shown(step);
  }
  private next(from: Step[]) { return this.busy || this.frozen ? undefined : from.pop(); }
  private shown({ at }: Step) { (this.at = at), this.version++, this.changed(); }
}
