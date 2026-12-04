// Cutscenes (cutscene blueprint §3): a list of steps played one after another, each over its own time.
// shortcut: camera steps only (pan, wait, back); actors, text and comic panels come with build steps 4–5.

/** `to` names an object reference on the Trigger that started the cutscene (a CameraPoint, a dog, anything on the map). */
export type CutsceneStep = { do: 'pan'; to: string; ms: number } | { do: 'wait'; ms: number } | { do: 'back'; ms: number };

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

  skip() {
    while (!this.done) this.act.finish(this.steps[this.i++]);
  }
}
