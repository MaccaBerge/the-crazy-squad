// The Snow tool's options: how deep, how wide, and the whole level at once.

import { everywhere, hasSnow, paintSnow, type SnowDepth } from '../world/snow';
import type { Level } from '../world/levelFile';
import type { LevelDoc } from './document';
import type { Options } from './panel';
import { card, seg } from './widgets';

export const SNOW_NAMES: [SnowDepth | 0, string, string][] = [
  [1, 'Dusting', 'Thin and patchy. Grass shows through.'],
  [2, 'Snow', 'Covers the ground. The squad and the dogs leave footprints.'],
  [3, 'Deep', 'High drifts. Walking through them leaves a trail.'],
  [0, 'Clear', 'Takes the snow away again.'],
];

export function snowPanel(o: Options, l: Level, sizes: string): string {
  return `<section><h2>Snow</h2><div class="grid">${SNOW_NAMES.map(([d, name]) => card('snow', d, name, d === o.snow)).join('')}</div><p>${SNOW_NAMES.find(([d]) => d === o.snow)![2]}</p></section>
    <section><h3>Paint with</h3>${seg('fill', o.fill, [[false, 'Brush'], [true, 'Fill area']])}</section>${o.fill ? '' : sizes}
    <section><h3>The whole level</h3><div class="row">${o.snow ? '<button class="wide" data-act="snowall">Cover it all</button>' : ''}${hasSnow(l.grid) ? '<button class="wide" data-act="melt">Melt it all</button>' : ''}</div>
    <p>Trees, rocks, cliffs, stairs and the cabin get snow where they stand in it. Water stays open.</p></section>`;
}

export function snowAct(doc: LevelDoc, o: Options, what: string, v: string) {
  if (what === 'snow') o.snow = +v as Options['snow'];
  if (what === 'snowall') doc.edit((l) => paintSnow(l.grid, everywhere(l.grid), o.snow));
  if (what === 'melt') doc.edit((l) => paintSnow(l.grid, everywhere(l.grid), 0));
}
