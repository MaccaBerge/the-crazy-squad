// The light of the whole level: the hour, when lamps burn, and the mood laid over it. And the settings of one lamp, when one is
// picked.

import { DEFAULT_LAMP, DEFAULT_LIGHT, DIALS, isLight, LAMP_COLOURS, LAMP_HOURS, LAMP_RANGES, LIGHT_KINDS, MISTS, moodLight, RANGES, readLamp, readyMood, TIMES, writeLamp, type Dial, type LampColour, type LampHours, type LampLook, type LevelLight, type Mist, type ReadyMood } from '../world/lighting';
import { isAir } from '../world/painterly/air';
import { PRESETS, presetNow } from '../world/painterly/sky';
import type { Level, Thing } from '../world/levelFile';
import type { Room } from '../world/rooms';
import type { LevelDoc } from './document';
import type { Options } from './panel';
import { CATALOGUE } from './tools';
import { fold, seg, slider, toggle } from './widgets';

const FIRST = 3; // the slider runs from the small hours, so night comes last, as in the row above it
const MIST_NAMES: Record<Mist, string> = { natural: 'Natural', none: 'None', thick: 'Thick' };
const MIST_ABOUT: Record<Mist, string> = { natural: 'Comes at dawn and at night by itself.', none: 'The air stays clear.', thick: 'Drifts over the level at any hour.' };
const LAMP_NAMES: Record<LampHours, string> = { dusk: 'At dusk', always: 'Always', off: 'Never' };
const MOOD = ['warmth', 'brightness', 'haze', 'shadows', 'beams', 'motes'] as const satisfies readonly Dial[];
const MOOD_NAMES: Record<(typeof MOOD)[number], string> = { warmth: 'Warmth', brightness: 'Brightness', haze: 'Haze', shadows: 'Shadows', beams: 'Sunbeams', motes: 'Fireflies' };

/** What gives light in one place. */
export const PLACED = [...LIGHT_KINDS, 'sunbeam'] as const;
export const isPlaced = (k: string) => (PLACED as readonly string[]).includes(k) || isAir(k);

/** How light it is inside a building before any lamp. */
export const brightness = (r: Room) => seg('roomlight', r.light, [['bright', 'Bright'], ['dim', 'Dim'], ['dark', 'Dark']], 'Light in the room');

const SKY_NAMES = ['Dawn', 'Day', 'Twilight', 'Night'], PAINTERLY_MOOD: Partial<Record<Dial, string>> = { haze: 'Mist', beams: 'Light shafts' };

/** The light of the whole level: the hour first, and the mood laid over it folded away. */
export function skyPanel(o: Options, { light, look }: Level): string {
  const painterly = look === 'painterly', plain = MOOD.every((k) => light[k] === DEFAULT_LIGHT[k]);
  const hours: [number | undefined, string][] = painterly ? PRESETS.map((p, i) => [p.hour, SKY_NAMES[i]]) : TIMES.map((t) => [t.hour, t.name]);
  const now = painterly ? presetNow(light)?.hour : TIMES.find((t) => t.hour % 24 === light.time)?.hour;
  return `${painterly ? '' : `<section><h3>Ready mood</h3>${seg('ready', readyMood(light, look === 'twilight'), [['normal', 'Normal'], ['twilight', 'Twilight']], 'Ready mood')}
      <p>Sets the hour, the light, the mist and the fireflies in one click.</p></section>`}
    <section><h3>Time of day</h3>${seg('time', now, hours, 'Time of day')}
      ${slider('hour', 'Hour', light.time < FIRST ? light.time + 24 : light.time, [FIRST, FIRST + 23.75], 'clock', 0.25, true)}
      ${toggle('moves', 'Time passes in the game', light.moves)}${light.moves ? slider('day', 'A whole day', light.day, RANGES.day, 'minutes', 1) : ''}
      ${o.live || !painterly ? '' : `<button class="wide" data-act="watchday" aria-pressed="${!!o.watching}">${o.watching ? 'Stop' : 'Watch a whole day'}</button>`}</section>
    <section><h3>${painterly ? 'Lamps' : 'Lamps and windows'} are lit</h3>${seg('lamps', light.lamps, LAMP_HOURS.map((k) => [k, LAMP_NAMES[k]]), 'Lamps are lit')}</section>
    ${fold('mood', 'Fine-tune the light', `${MOOD.map((k) => slider(k, (painterly && PAINTERLY_MOOD[k]) || MOOD_NAMES[k], light[k], RANGES[k], RANGES[k][0] < 0 ? 'tone' : 'share')).join('')}
      <p>${o.live ? 'Fireflies are dust by day.' : painterly ? 'Everything you place follows it.' : 'Shadows, mist and fireflies show in Play. Level settings can be opened there too.'}</p>
      ${plain ? '' : '<button class="wide" data-act="plain">Back to normal</button>'}
      <h3>${painterly ? 'Drifting mist' : 'Mist'}</h3>${seg('mist', light.mist, MISTS.map((m) => [m, MIST_NAMES[m]]), 'Mist')}<p>${MIST_ABOUT[light.mist]}</p>`)}`;
}

/** A click or a drag in the panel. A slider being dragged stays one undo: main.ts commits when it is let go. */
export function lightAct(doc: LevelDoc, what: string, v: string) {
  const set = (change: Partial<LevelLight>) => { Object.assign(doc.level.light, change); };
  if (what === 'hour') doc.begin(), set({ time: +v % 24 });
  if ((DIALS as string[]).includes(what)) doc.begin(), set({ [what]: +v });
  if (what === 'ready') doc.edit(() => set(moodLight(v as ReadyMood, doc.whole.look === 'twilight')));
  if (what === 'time') doc.edit(() => set({ time: +v % 24 }));
  if (what === 'moves') doc.edit((l) => { l.light.moves = !l.light.moves; });
  if (what === 'mist') doc.edit(() => set({ mist: v as Mist }));
  if (what === 'lamps') doc.edit(() => set({ lamps: v as LampHours }));
  if (what === 'plain') doc.edit(() => set(Object.fromEntries(MOOD.map((k) => [k, DEFAULT_LIGHT[k]]))));
}

export const COLOUR_NAMES: Record<LampColour, string> = { amber: 'Amber', white: 'White', red: 'Red', pink: 'Pink', violet: 'Violet', blue: 'Blue', green: 'Green' };
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** One lamp or sunbeam, picked in the level. */
export function lampPanel(t: Thing): string {
  const head = `<section><div class="bar"><h2>${CATALOGUE[t.kind].name}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`;
  const foot = '<section><div class="row"><button class="wide" data-act="copy">Copy</button><button class="wide" data-act="remove">Remove</button></div></section>';
  if (!isLight(t.kind)) return `${head}<p>Shines by day, most in the evening, and leans with the sun. How strong they are is set for the whole level, in Level settings.</p></section>${foot}`;
  const l = readLamp(t.lamp);
  return `${head}<h3>Colour</h3><div class="dots" role="group" aria-label="Colour">${(Object.keys(LAMP_COLOURS) as LampColour[]).map((c) => `<button data-act="colour" data-v="${c}" aria-pressed="${c === l.colour}" aria-label="${COLOUR_NAMES[c]}" title="${COLOUR_NAMES[c]}" style="--dot:${hex(LAMP_COLOURS[c].air)}"></button>`).join('')}</div></section>
    <section>${slider('reach', 'Reach', l.reach, LAMP_RANGES.reach, 'share')}${slider('bright', 'Brightness', l.bright, LAMP_RANGES.bright, 'share')}${toggle('steady', 'Flickers', !l.steady)}
      ${writeLamp(l) ? '<button class="wide" data-act="usual">Back to normal</button>' : ''}</section>${foot}`;
}

export function lampAct(doc: LevelDoc, t: Thing, what: string, v: string) {
  const set = (change: Partial<LampLook>) => {
    const lamp = writeLamp({ ...readLamp(t.lamp), ...change });
    if (lamp) t.lamp = lamp;
    else delete t.lamp;
  };
  if (what === 'reach' || what === 'bright') doc.begin(), set({ [what]: +v });
  if (what === 'colour') doc.edit(() => set({ colour: v as LampColour }));
  if (what === 'steady') doc.edit(() => set({ steady: !readLamp(t.lamp).steady }));
  if (what === 'usual') doc.edit(() => set(DEFAULT_LAMP));
}
