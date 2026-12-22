// The Light tool's options: the hour the level starts at, whether time passes, the mist, and lights to place.

import { clockText, LIGHT_KINDS, MISTS, TIMES, type LevelLight, type Mist } from '../world/lighting';
import type { Level } from '../world/levelFile';
import type { LevelDoc } from './document';
import type { Options } from './panel';
import { CATALOGUE } from './tools';
import { card, seg, toggle } from './widgets';

const FIRST = 3; // the slider runs from the small hours, so night comes last, as in the row above it
const MIST_NAMES: Record<Mist, string> = { natural: 'Natural', none: 'None', thick: 'Thick' };
const MIST_ABOUT: Record<Mist, string> = { natural: 'Comes at dawn and at night by itself. You see it in Play.', none: 'The air stays clear.', thick: 'Drifts over the level at any hour. You see it in Play.' };

export function lightPanel(o: Options, { light }: Level): string {
  const now = TIMES.find((t) => t.hour % 24 === light.time)?.name;
  return `<section><h2>Time of day</h2>${seg('time', now && TIMES.find((t) => t.name === now)!.hour, TIMES.map((t) => [t.hour, t.name]), 'Time of day')}
      <label class="slide"><input id="hour" type="range" min="${FIRST}" max="${FIRST + 23.75}" step="0.25" value="${light.time < FIRST ? light.time + 24 : light.time}" data-act="time" aria-label="Hour" aria-valuetext="${clockText(light.time)}"><output>${clockText(light.time)}</output></label></section>
    <section>${toggle('moves', 'Time passes', light.moves)}<p>${light.moves ? 'The level starts at this hour. A whole day takes four minutes.' : 'It stays this hour all the way through.'}</p></section>
    <section><h3>Mist</h3>${seg('mist', light.mist, MISTS.map((m) => [m, MIST_NAMES[m]]), 'Mist')}<p>${MIST_ABOUT[light.mist]}</p></section>
    <section><h3>Place a light</h3><div class="grid">${LIGHT_KINDS.map((k) => card('thing', k, CATALOGUE[k].name, k === o.thing)).join('')}</div></section>`;
}

/** A click or a drag in the panel. A slider being dragged stays one undo: main.ts commits when it is let go. */
export function lightAct(doc: LevelDoc, what: string, v: string) {
  const set = (change: Partial<LevelLight>) => { Object.assign(doc.level.light, change); };
  if (what === 'time') doc.begin(), set({ time: +v % 24 });
  if (what === 'moves') doc.edit((l) => { l.light.moves = !l.light.moves; });
  if (what === 'mist') doc.edit(() => set({ mist: v as Mist }));
}
