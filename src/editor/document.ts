// The level being edited, with undo. A gesture (one drag of the mouse) is one step back.

import { tidyStory } from '../world/story';
import { readLevel, writeLevel, type Level } from '../world/levelFile';

const STEPS = 100;

export class LevelDoc {
  private past: string[] = [];
  private future: string[] = [];
  private before?: string;
  /** Counts every change, so the picture knows when to redraw from scratch. */
  version = 0;

  constructor(public level: Level, private readonly changed: () => void = () => {}) {}

  private shot = () => JSON.stringify(writeLevel(this.level));
  private restore(shot: string) { this.level = readLevel(JSON.parse(shot)); this.version++; }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get busy() { return this.before !== undefined; }

  begin() { this.before ??= this.shot(); }
  touch() { this.version++; }

  /** Ends the gesture. If nothing changed, there is nothing to undo. */
  commit() {
    if (this.before === undefined) return;
    tidyStory(this.level.things);
    if (this.shot() !== this.before) {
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
  edit(change: (l: Level) => void) { this.begin(); change(this.level); this.touch(); this.commit(); }

  undo() { this.step(this.past, this.future); }
  redo() { this.step(this.future, this.past); }
  private step(from: string[], to: string[]) {
    if (this.busy || !from.length) return;
    to.push(this.shot());
    this.restore(from.pop()!);
    this.changed();
  }
}
