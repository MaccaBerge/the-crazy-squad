// Cutscenes (cutscene blueprint §3): a list of steps played one after another, each over its own time.
// shortcut: no walking actors and no comic panels yet (build steps 4–5).

/** A place in an isometric level, in world px. `dog`: follow this dog (its number in the level) to where it stands now. */
export type Spot = { x: number; y: number; dog?: number };

export type CutsceneStep = { ms: number } & (
  | { do: 'pan'; to: string } // names an object reference on the Trigger that started it (a CameraPoint, anything on the map)
  | { do: 'look'; at: Spot }
  | { do: 'wait' }
  | { do: 'back' }
  | { do: 'say'; who: string; text: string } // a line in the text box. It lasts until the player goes on: ms is Infinity
  | { do: 'title'; text: string } // big, in the middle of the screen
  | { do: 'shake' }
  | { do: 'open'; doors: number[] }
);

/** What a step does in the level: `play` starts it over `step.ms`, `finish` jumps to where it ends. */
export type StepActions = { play(step: CutsceneStep): void; finish(step: CutsceneStep): void };

/** Plays steps in order on the level's clock. Skipping finishes the rest at once, so the world ends up as if it played. */
export class Runner {
  private i = 0;
  private left: number;

  constructor(private readonly steps: CutsceneStep[], private readonly act: StepActions) {
    this.left = steps[0]?.ms ?? 0;
    if (steps.length) act.play(steps[0]);
  }

  get done() {
    return this.i >= this.steps.length;
  }

  tick(ms: number) {
    this.left -= ms;
    while (!this.done && this.left <= 0) {
      this.act.finish(this.steps[this.i++]); // snaps to the exact end, whatever the frame timing
      if (this.done) return;
      this.left += this.steps[this.i].ms;
      this.act.play(this.steps[this.i]);
    }
  }

  /** Goes on to the next step now, for a line of text that has been read. */
  next() {
    this.left = 0;
    this.tick(0);
  }

  skip() {
    while (!this.done) this.act.finish(this.steps[this.i++]);
  }
}
