// The Light tool's options: the hour, the mood laid over it, when lamps burn, and lights to place. And the settings of one
// lamp, when one is picked.

import { DEFAULT_LAMP, DEFAULT_LIGHT, DIALS, isLight, LAMP_COLOURS, LAMP_HOURS, LAMP_RANGES, LIGHT_KINDS, MISTS, moodLight, RANGES, readLamp, readyMood, TIMES, writeLamp, type Dial, type LampColour, type LampHours, type LampLook, type LevelLight, type Mist, type ReadyMood } from '../world/lighting';
import { isAir } from '../world/painterly/air';
import { PRESETS, presetNow } from '../world/painterly/sky';
import { airCards } from './airPanel';
import type { Level, Thing } from '../world/levelFile';
import type { Room } from '../world/rooms';
import type { LevelDoc } from './document';
import type { Options } from './panel';
import { CATALOGUE } from './tools';
import { card, seg, slider, toggle } from './widgets';

const FIRST = 3; // the slider runs from the small hours, so night comes last, as in the row above it
const MIST_NAMES: Record<Mist, string> = { natural: 'Natural', none: 'None', thick: 'Thick' };
const MIST_ABOUT: Record<Mist, string> = { natural: 'Comes at dawn and at night by itself.', none: 'The air stays clear.', thick: 'Drifts over the level at any hour.' };
const LAMP_NAMES: Record<LampHours, string> = { dusk: 'At dusk', always: 'Always', off: 'Never' };
const MOOD = ['warmth', 'brightness', 'haze', 'shadows', 'beams', 'motes'] as const satisfies readonly Dial[];
const MOOD_NAMES: Record<(typeof MOOD)[number], string> = { warmth: 'Warmth', brightness: 'Brightness', haze: 'Haze', shadows: 'Shadows', beams: 'Sunbeams', motes: 'Fireflies' };

/** What the Light tool can place and pick. */
export const PLACED = [...LIGHT_KINDS, 'sunbeam'] as const;
export const isPlaced = (k: string) => (PLACED as readonly string[]).includes(k) || isAir(k);

/** How light it is inside a building before any lamp. */
export const brightness = (r: Room) => seg('roomlight', r.light, [['bright', 'Bright'], ['dim', 'Dim'], ['dark', 'Dark']], 'Light in the room');

const SKY_NAMES = ['Dawn', 'Day', 'Twilight', 'Night'], PAINTERLY_MOOD: Partial<Record<Dial, string>> = { haze: 'Mist', beams: 'Light shafts' };
/** The light of a Painterly Twilight level: four approved skies, and everything between them. */
function painterlyLight(o: Options, { light, things }: Level): string {
  const now = presetNow(light), placed = things.flatMap((t, i) => (isAir(t.kind) ? [{ t, i }] : [])), plain = MOOD.every((k) => light[k] === DEFAULT_LIGHT[k]);
  return `<section><h2>Sky</h2>${seg('time', now?.hour, PRESETS.map((p, i) => [p.hour, SKY_NAMES[i]]), 'Sky')}
      ${slider('hour', 'Hour', light.time < FIRST ? light.time + 24 : light.time, [FIRST, FIRST + 23.75], 'clock', 0.25, true)}
      ${o.live ? '' : `<button class="wide" data-act="watchday" aria-pressed="${!!o.watching}">${o.watching ? 'Stop' : 'Watch a whole day'}</button>`}</section>
    <section>${toggle('moves', 'Time passes in the game', light.moves)}${light.moves ? slider('day', 'A whole day', light.day, RANGES.day, 'minutes', 1) : '<p>It stays this hour all the way through.</p>'}</section>
    ${o.live ? '' : `${airCards(o.thing)}<section><div class="grid">${LIGHT_KINDS.map((k) => card('thing', k, CATALOGUE[k].name, k === o.thing)).join('')}</div></section>
    ${placed.length ? `<section><h3>In this level</h3>${placed.map(({ t, i }) => `<button class="wide lv" data-act="air-goto" data-v="${i}">${(t.air?.name || CATALOGUE[t.kind].name).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}<i>${t.air?.on === false ? 'Hidden' : ''}</i></button>`).join('')}</section>` : ''}`}
    <section><h3>Lamps are lit</h3>${seg('lamps', light.lamps, LAMP_HOURS.map((k) => [k, LAMP_NAMES[k]]), 'Lamps are lit')}</section>
    <section><h2>Mood</h2>${MOOD.map((k) => slider(k, PAINTERLY_MOOD[k] ?? MOOD_NAMES[k], light[k], RANGES[k], RANGES[k][0] < 0 ? 'tone' : 'share')).join('')}<p>For the whole level. Everything you place follows it.</p>
      ${plain ? '' : '<button class="wide" data-act="plain">Back to normal</button>'}</section>
    <section><h3>Mist</h3>${seg('mist', light.mist, MISTS.map((m) => [m, MIST_NAMES[m]]), 'Mist')}</section>`;
}

export function lightPanel(o: Options, l: Level): string {
  const { light, look, things, room } = l;
  if (look === 'painterly' && !room) return painterlyLight(o, l);
  if (room) return `<section><h2>Light in the room</h2>${brightness(room)}<p>The hour and the weather outside don't reach in here.</p></section>
    <section><h3>Place a light</h3><div class="grid">${LIGHT_KINDS.map((k) => card('thing', k, CATALOGUE[k].name, k === o.thing)).join('')}</div><p>Fireplaces give light too. Click a lamp in the room to change its colour and reach.</p></section>`;
  const now = TIMES.find((t) => t.hour % 24 === light.time)?.hour, plain = MOOD.every((k) => light[k] === DEFAULT_LIGHT[k]);
  const place = `<section><h3>Place a light</h3><div class="grid">${PLACED.map((k) => card('thing', k, CATALOGUE[k].name, k === o.thing)).join('')}</div>
      <p>${o.thing === 'sunbeam' ? (things.some((t) => t.kind === 'sunbeam') ? 'Sunbeams shine by day, most in the evening.' : 'A few fall by themselves until you place your own.') : 'Click one in the level to change its colour and reach.'}</p></section>`;
  return `<section><h2>Ready mood</h2>${seg('ready', readyMood(light, look === 'twilight'), [['normal', 'Normal'], ['twilight', 'Twilight']], 'Ready mood')}
      <p>Sets the hour, the light, the mist and the fireflies in one click. Everything below can still be changed.</p></section>
    <section><h2>Time of day</h2>${seg('time', now, TIMES.map((t) => [t.hour, t.name]), 'Time of day')}
      ${slider('hour', 'Hour', light.time < FIRST ? light.time + 24 : light.time, [FIRST, FIRST + 23.75], 'clock', 0.25, true)}</section>
    <section>${toggle('moves', 'Time passes', light.moves)}${light.moves ? slider('day', 'A whole day', light.day, RANGES.day, 'minutes', 1) : '<p>It stays this hour all the way through.</p>'}</section>
    ${o.live ? '' : place}
    <section><h3>Lamps and windows are lit</h3>${seg('lamps', light.lamps, LAMP_HOURS.map((k) => [k, LAMP_NAMES[k]]), 'Lamps and windows are lit')}</section>
    <section><h2>Mood</h2>${MOOD.map((k) => slider(k, MOOD_NAMES[k], light[k], RANGES[k], RANGES[k][0] < 0 ? 'tone' : 'share')).join('')}
      <p>${o.live ? 'Fireflies are dust by day.' : 'Shadows, mist and fireflies show in Play. Press Light, weather and sound there to change them as you watch.'}</p>
      ${plain ? '' : '<button class="wide" data-act="plain">Back to normal</button>'}</section>
    <section><h3>Mist</h3>${seg('mist', light.mist, MISTS.map((m) => [m, MIST_NAMES[m]]), 'Mist')}<p>${MIST_ABOUT[light.mist]}</p></section>`;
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

const COLOUR_NAMES: Record<LampColour, string> = { amber: 'Amber', white: 'White', red: 'Red', pink: 'Pink', violet: 'Violet', blue: 'Blue', green: 'Green' };
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** One lamp or sunbeam, picked in the level. */
export function lampPanel(t: Thing): string {
  const head = `<section><div class="bar"><h2>${CATALOGUE[t.kind].name}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`;
  const foot = '<section><div class="row"><button class="wide" data-act="copy">Copy</button><button class="wide" data-act="remove">Remove</button></div></section>';
  if (!isLight(t.kind)) return `${head}<p>Shines by day, most in the evening, and leans with the sun. How strong they are is set for the whole level, under Mood.</p></section>${foot}`;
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
