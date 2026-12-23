// The level being edited, with undo. A gesture (one drag of the mouse) is one step back.

import { tidyStory } from '../world/story';
import { readLevel, writeLevel, type Level, type Thing } from '../world/levelFile';
import { newRoom } from '../world/rooms';
import type { Cell } from './edit';

const STEPS = 100;

/** The level as it was, and the place the change was made in, so undoing one shows it. */
interface Shot { text: string; at?: Cell }

export class LevelDoc {
  private past: Shot[] = [];
  private future: Shot[] = [];
  private before?: Shot;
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

  private shot(): Shot { return { text: JSON.stringify(writeLevel(this.whole)), at: this.at }; }
  private restore({ text, at }: Shot) { (this.whole = readLevel(JSON.parse(text))), (this.at = at), this.version++; }

  get canUndo() { return !this.frozen && this.past.length > 0; }
  get canRedo() { return !this.frozen && this.future.length > 0; }
  get busy() { return this.before !== undefined; }

  begin() { this.before ??= this.shot(); }
  touch() { this.version++; }

  /** Ends the gesture. If nothing changed, there is nothing to undo. */
  commit() {
    if (this.before === undefined) return;
    tidyStory(this.level.things);
    if (this.frozen) {
      const tried = this.shot().text !== this.before.text;
      if (tried) this.rewind();
      this.before = undefined;
      return tried ? this.refused() : undefined;
    }
    if (this.shot().text !== this.before.text) {
      this.past.push(this.before);
      if (this.past.length > STEPS) this.past.shift();
      this.future = [];
      this.touch();
      this.changed();
    }
    this.before = undefined;
  }

  /** Back to how it was when the gesture began, which goes on. */
  rewind() { if (this.before !== undefined) this.restore(this.before); }
  cancel() { this.rewind(); this.before = undefined; }

  /** One change as one step. */
  edit(change: (l: Level, whole: Level) => void) { this.begin(); change(this.level, this.whole); this.touch(); this.commit(); }

  undo() { this.step(this.past, this.future); }
  redo() { this.step(this.future, this.past); }
  private step(from: Shot[], to: Shot[]) {
    if (this.busy || this.frozen || !from.length) return;
    const back = from.pop()!;
    to.push({ text: this.shot().text, at: back.at });
    this.restore(back);
    this.changed();
  }
}
