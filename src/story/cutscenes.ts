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

// Project each stop at its own elevation. The last stop shows the way uphill.
export const riverStops = [
  {id:101,x:18.9,y:20.5,ms:1250},
  {id:102,x:11.8,y:15.1,ms:1900},
  {id:103,x:11.4,y:11.7,ms:1400},
  {id:104,x:8.5,y:13.5,ms:1250},
];
CUTSCENES.river = [
  ...riverStops.map(({id,ms})=>({do:'pan' as const,to:String(id),ms})),
  {do:'wait',ms:850},
  {do:'back',ms:1350},
];
