// The Plants tool's options: a brush that grows a mix of plants, and what grows by itself. And the look of one plant that is
// picked. What grows where is grow.ts.

import { AMOUNTS, DEFAULT_PLANT, DEFAULT_WILD, hasColour, PLACES, PLANT_COLOURS, readPlant, SIZES, WILD_KINDS, writePlant, writeWild, type Place, type PlantColour, type PlantLook, type WildKind } from '../world/plants';
import type { Level, Thing } from '../world/levelFile';
import { valleyArt, type ValleyArt } from '../world/valleyNature';
import type { LevelDoc } from './document';
import { GROWN_COLOURS, keepWild, loosen, MIXES, startGrowth, wildPlants, type GrownColour, type Growth, type MixName, type MixKind } from './grow';
import { CATALOGUE } from './tools';
import { NATURE_SIZES } from './naturePanel';
import { card, fold, seg, slider, toggle } from './widgets';

export interface PlantOptions {
  show: 'plant' | 'wild';
  how: 'brush' | 'fill' | 'clear';
  wide: number; // tiles across the brush
  mix?: MixName; // the ready mix it started from, while nothing was changed
  growth: Growth;
  last: boolean; // the area planted last still follows the settings
}
export const startPlants = (): PlantOptions => ({ show: 'plant', how: 'brush', wide: 5, mix: 'forest', growth: startGrowth('forest'), last: false });

const MIX_NAMES: Record<MixName, string> = { forest: 'Forest', grove: 'Birches', autumn: 'Autumn', bushes: 'Bushes', meadow: 'Meadow', rocks: 'Rocky' };
const HOW: Record<PlantOptions['how'], string> = {
  brush: '',
  fill: 'Click to plant everywhere joined to that spot at the same height, up to paths and water.',
  clear: 'Drag to take plants and tall grass away. Wild plants have their own settings.',
};
const COLOURS: Record<GrownColour, [name: string, dot: string]> = {
  natural: ['Natural', '#4f8a3a'], fresh: ['Fresh', '#a9d65a'], dark: ['Dark', '#23483a'], gold: ['Gold', '#dca233'], red: ['Red', '#c4502c'],
  autumn: ['Autumn mix', 'linear-gradient(90deg,#dca233 50%,#c4502c 50%)'],
};
const dots = (act: string, colours: readonly GrownColour[], now: GrownColour) =>
  `<div class="dots" role="group" aria-label="Colour">${colours.map((c) => `<button data-act="${act}" data-v="${c}" aria-pressed="${c === now}" aria-label="${COLOURS[c][0]}" title="${COLOURS[c][0]}" style="--dot:${COLOURS[c][1]}"></button>`).join('')}</div>`;
const share = (act: string, name: string, value: number, range: readonly [number, number] = [0, 100]) => slider(act, name, value, range, 'share');

const DIALS = { amount: 'Plants', groups: 'In groups', tall: 'Tall grass', size: 'Size', vary: 'Variation', loose: 'Off the grid' } as const;
type Dial = keyof typeof DIALS;
const ROOM = [[0, 'None'], [1, 'Some'], [2, 'More'], [3, 'Most']] as [number, string][];
const PLACE_NAMES: Record<Place, string> = { water: 'By water', cliffs: 'By cliffs', paths: 'By paths', open: 'Elsewhere', meadow: 'Tufts' };

export function plantPanel({ plants: p }: { plants: PlantOptions }): string {
  const g = p.growth, dials = (list: readonly Dial[]) => list.map((k) => share(`grow-${k}`, DIALS[k], g[k], k === 'size' ? SIZES : [0, 100])).join(''), clear = p.how === 'clear';
  return `<section>${seg('grow-how', clear ? 'clear' : 'brush', [['brush', 'Plant'], ['clear', 'Clear']], 'What the brush does')}${HOW[p.how] ? `<p>${HOW[p.how]}</p>` : ''}</section>
    <section><h3>Brush</h3>${seg('grow-wide', p.how === 'fill' ? 'fill' : p.wide, [...(NATURE_SIZES as [unknown, string][]), ...(clear ? [] : [['fill', 'Fill']] as [string, string][])], 'Brush')}</section>
    ${clear ? '' : `${p.last ? '<section class="last"><p>The outlined area follows the settings below.</p><div class="row"><button class="wide" data-act="grow-shuffle">Shuffle</button><button class="wide" data-act="grow-done">Done</button></div></section>' : ''}
    <section><h3>Start from</h3><div class="grid">${(Object.keys(MIXES) as MixName[]).map((m) => card('mix', m, MIX_NAMES[m], m === p.mix)).join('')}</div>${dials(['amount'])}</section>
    <section><h3>Colour</h3>${dots('grow-colour', GROWN_COLOURS, g.colour)}</section>`}
    <div class="folds">${clear ? '' : fold('grow', 'More settings', `${dials(['groups', 'tall', 'size', 'vary', 'loose'])}
      <h3>Room beside paths</h3>${seg('grow-clear', g.clear, ROOM, 'Room beside paths')}
      ${toggle('grow-way', 'Keep every way open', g.way)}<p>${g.way ? 'Trees never close a way through.' : 'Trees may stand so close that nobody gets through.'}</p>`)
      + fold('mix', 'What grows', valleyArt.map((k) => share(`grow-${k}`, CATALOGUE[k].name, g.mix[k])).join(''))}
    ${fold('all', 'All plants in this level', '<div class="row"><button class="wide" data-act="grow-loosen">Off the grid</button><button class="wide" data-act="grow-middle">On the grid</button></div><p>To change a single plant, pick Select and click it.</p>')}</div>`;
}

export function wildPanel(l: Level): string {
  const { wild } = l, on = l.scatter;
  return `<section>${toggle('wild-on', 'Wild plants', on)}<p>Ferns, heather and rocks that grow by themselves, and follow along when you change the land.</p></section>`
    + (on ? `<section><h3>How much</h3>${PLACES.filter((p) => p !== 'meadow').map((p) => share(`wild-${p}`, PLACE_NAMES[p], wild[p], AMOUNTS)).join('')}</section>
      <section><h3>What grows</h3><div class="seg" role="group" aria-label="What grows wild">${WILD_KINDS.map((k) => `<button data-act="wild-kind" data-v="${k}" aria-pressed="${!wild.without.includes(k)}">${CATALOGUE[k].name}</button>`).join('')}</div>
        <div class="row"><button class="wide" data-act="wild-shuffle">Shuffle</button><button class="wide" data-act="wild-keep">Keep these</button></div>
        <p>Keep these turns all ${wildPlants(l).length} into plants you can move and change one by one.</p></section>` : '')
    + `<section><h3>Small tufts and daisies in the grass</h3>${share('wild-meadow', PLACE_NAMES.meadow, wild.meadow, AMOUNTS)}${writeWild(wild) ? '<button class="wide" data-act="wild-usual">Back to normal</button>' : ''}</section>`;
}

/**
 * A click or a drag in the panel. `regrow`: grows the last area again with the new settings, as part of the change that is
 * under way. A slider being dragged stays one undo: main.ts commits when it is let go.
 */
export function plantAct(doc: LevelDoc, p: PlantOptions, what: string, v: string, regrow: () => void) {
  const [group, key] = what.split('-'), g = p.growth;
  if (what === 'mix') (p.growth = startGrowth(v as MixName, g.seed + 1)), (p.mix = v as MixName);
  if (group === 'wild') return wildAct(doc, key, v);
  if (group !== 'grow') return;
  if (key === 'show') p.show = v as PlantOptions['show'];
  if (key === 'how') p.how = v as PlantOptions['how'];
  if (key === 'wide') (p.how = v === 'fill' ? 'fill' : p.how === 'fill' ? 'brush' : p.how), (p.wide = +v || p.wide);
  const plant = (valleyArt as readonly string[]).includes(key) ? (key as MixKind) : undefined, dial = key in DIALS ? (key as Dial) : undefined;
  if (plant || dial) {
    if (plant) g.mix[plant] = +v; else g[dial!] = +v;
    p.mix = undefined;
    if (p.last) doc.begin(), regrow(), doc.touch();
    return;
  }
  if (key === 'loosen') return doc.edit((l) => loosen(l, g.loose || 100, ++g.seed));
  if (key === 'middle') return doc.edit((l) => loosen(l, 0, 0));
  if (key === 'shuffle') g.seed++;
  else if (key === 'colour') g.colour = v as GrownColour;
  else if (key === 'clear') g.clear = +v;
  else if (key === 'way') g.way = !g.way;
  else return;
  if (p.last) doc.edit(regrow);
}
function wildAct(doc: LevelDoc, key: string, v: string) {
  if ((PLACES as readonly string[]).includes(key)) return doc.begin(), (doc.level.wild[key as Place] = +v), doc.touch();
  doc.edit((l) => {
    const { wild } = l;
    if (key === 'on') l.scatter = !l.scatter;
    if (key === 'kind') wild.without = WILD_KINDS.filter((k) => wild.without.includes(k) !== (k === (v as WildKind)));
    if (key === 'shuffle') wild.seed = (wild.seed + 1) % 10000;
    if (key === 'keep') keepWild(l);
    if (key === 'usual') l.wild = { ...DEFAULT_WILD, without: [] };
  });
}

/** The size and colour of one plant, picked in the level. */
export function plantLook(t: Thing): string {
  const { size, colour, x, y } = readPlant(t.plant);
  return `<section>${share('plant-size', 'Size', size, SIZES)}${hasColour(t.kind) ? `<h3>${t.kind === 'heather' ? 'Colour of its flowers' : 'Colour'}</h3>${dots('plant-colour', PLANT_COLOURS, colour)}` : ''}
    ${size !== 100 || colour !== 'natural' ? '<button class="wide" data-act="plant-usual">Back to normal</button>' : ''}${x || y ? '<button class="wide" data-act="plant-middle">Middle of the tile</button>' : ''}
    <p>Drag it to where it should stand, or use the arrow keys. Hold Shift once you drag to line it up with the grid.</p></section>`;
}
export function lookAct(doc: LevelDoc, t: Thing, what: string, v: string) {
  const set = (change: Partial<PlantLook>) => {
    const plant = writePlant({ ...readPlant(t.plant), ...change });
    if (plant) t.plant = plant;
    else delete t.plant;
  };
  if (what === 'plant-size') doc.begin(), set({ size: +v }), doc.touch();
  if (what === 'plant-colour') doc.edit(() => set({ colour: v as PlantColour }));
  if (what === 'plant-usual') doc.edit(() => set({ size: DEFAULT_PLANT.size, colour: DEFAULT_PLANT.colour }));
  if (what === 'plant-middle') doc.edit(() => set({ x: 0, y: 0 }));
}

/** What the card of a mix shows: trees on four tiles of ground, lower plants close up on one. By the spot of their foot. */
export const MIX_PICTURE: Record<MixName, [kind: ValleyArt, x: number, y: number, scale: number, colour?: PlantColour][]> = {
  forest: [['spruce', 34, 58, 0.36], ['birch', 58, 60, 0.32], ['spruce', 78, 64, 0.32], ['fern', 48, 74, 0.5], ['spruce', 22, 70, 0.32]],
  grove: [['birch', 36, 60, 0.36, 'fresh'], ['birch', 72, 62, 0.34, 'fresh'], ['birch', 54, 70, 0.38, 'fresh'], ['fern', 32, 74, 0.45, 'fresh']],
  autumn: [['birch', 36, 60, 0.36, 'gold'], ['birch', 74, 62, 0.34, 'red'], ['birch', 54, 70, 0.38, 'gold'], ['fern', 32, 74, 0.45, 'red']],
  bushes: [['fern', 26, 27, 0.6], ['heather', 45, 30, 0.6], ['fern', 19, 38, 0.5], ['heather', 33, 43, 0.6]],
  meadow: [['heather', 24, 30, 0.5], ['heather', 42, 40, 0.5]],
  rocks: [['granite', 28, 28, 0.6], ['fern', 47, 34, 0.45], ['granite', 33, 41, 0.6]],
};
