import type { CutsceneStep } from './runner';

/** Every cutscene, by the id a Trigger zone's `cutscene` property names (cutscene blueprint §5). */
export const CUTSCENES: Record<string, CutsceneStep[]> = {
  // A reveal shot: look at what's ahead, hold, come back.
  reveal: [
    { do: 'pan', to: 'target', ms: 900 },
    { do: 'wait', ms: 1000 },
    { do: 'back', ms: 600 },
  ],
};
