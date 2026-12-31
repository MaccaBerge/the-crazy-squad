// Snow: how much lies in the whole level and how high up it starts, and the brush that paints more or less of it, or keeps a
// place bare. The older looks only have what is painted.

import { MAX_HEIGHT } from '../world/iso';
import type { Level } from '../world/levelFile';
import { PAINTED } from '../world/painterly/cover';
import { noise } from '../world/painterly/puddles';
import { everywhere, hasSnow, paintSnow, type SnowDepth } from '../world/snow';
import type { Art } from './art';
import type { LevelDoc } from './document';
import { drawGround } from './naturePanel';
import type { Options } from './panel';
import { card, seg, slider, toggle } from './widgets';

/** What the brush paints: a depth, 0 for bare, or nothing: what the whole level has. */
export type SnowPaint = SnowDepth | 0 | undefined;
const DEPTHS: [SnowPaint, string, string][] = [
  [1, 'Dusting', 'Thin and patchy. Grass shows through.'],
  [2, 'Snow', 'Covers the ground. The squad and the dogs leave footprints.'],
  [3, 'Deep', 'High drifts. Walking through them leaves a trail.'],
];
const OLD: typeof DEPTHS = [...DEPTHS, [0, 'Clear', 'Takes the snow away again.']];
const NEW: typeof DEPTHS = [...DEPTHS, [0, 'Always bare', 'No snow ever lies here. Good for a trail or a campfire.'], [undefined, 'As the level', 'Takes away what you painted.']];

export function snowPanel(o: Options, l: Level, brush: string): string {
  const own = l.look === 'painterly', kinds = own ? NEW : OLD, { snow, line, drift, blows, builds } = l.weather;
  const cards = `<div class="grid">${kinds.map(([d, name]) => card('snow', String(d), name, d === o.snow)).join('')}</div><p>${kinds.find(([d]) => d === o.snow)![2]}</p>`;
  if (own) return `<section><h3>The whole level</h3>${slider('snowmuch', 'Snow', snow, [0, 100], 'share')}${snow ? slider('snowline', 'Starts at', line, [0, MAX_HEIGHT], 'height', 1) : ''}
      ${snow ? `${slider('drift', 'Drifts', drift, [0, 100], 'share')}${seg('drifts', blows, [['left', 'To the left'], ['right', 'To the right']], 'The wind blows')}${toggle('builds', 'Builds up while it snows', builds)}` : ''}
      <p>${!snow ? 'Pull it up for winter.' : line ? 'The land below stays green, and it rains there instead of snowing.' : builds ? 'The game begins without snow. It gets white in about a minute of hard snowfall, and melts slowly after it.' : 'High land turns white first, and the ground under trees last. Lamps and fires melt it.'}</p></section>
    <section><h3>Paint it yourself</h3>${cards}</section>
    ${brush}
    ${l.grid.tiles.some((t) => t.snow !== undefined) ? '<section><button class="wide" data-act="melt">Take away all that is painted</button></section>' : ''}`;
  return `<section>${cards}</section>
    ${brush}
    <section><h3>The whole level</h3><div class="row">${o.snow ? '<button class="wide" data-act="snowall">Cover it all</button>' : ''}${hasSnow(l.grid) ? '<button class="wide" data-act="melt">Melt it all</button>' : ''}</div>
    <p>Trees, rocks, cliffs, stairs and the cabin get snow where they stand in it. Water stays open.</p></section>`;
}

/** The brush for a look: the older ones can't go by the whole level. */
export const snowPaint = (painterly: boolean, now: SnowPaint): SnowPaint => (painterly ? now : now ?? 0);

export function snowAct(doc: LevelDoc, o: Options, what: string, v: string) {
  if (what === 'snowmuch') doc.begin(), (doc.level.weather.snow = +v);
  if (what === 'snowline') doc.begin(), (doc.level.weather.line = +v);
  if (what === 'drift') doc.begin(), (doc.level.weather.drift = +v);
  if (what === 'drifts') doc.edit((l) => { l.weather.blows = v as 'left' | 'right'; });
  if (what === 'builds') doc.edit((l) => { l.weather.builds = !l.weather.builds; });
  if (what === 'snow') o.snow = v === 'undefined' ? undefined : (+v as SnowPaint);
  if (what === 'snowall') doc.edit((l) => paintSnow(l.grid, everywhere(l.grid), o.snow));
  if (what === 'melt') doc.edit((l) => paintSnow(l.grid, everywhere(l.grid), undefined));
}

/** Snow on forest grass, for the card of a depth in the Painterly Twilight. */
export function drawSnow(c: HTMLCanvasElement, art: Art, depth: SnowPaint) {
  drawGround(c, art, 'forest-grass');
  if (!depth) return;
  const ctx = c.getContext('2d')!, d = ctx.getImageData(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const own = PAINTED[depth] + 0.7 * noise(x / 13, y / 7) + 0.3 * noise(x / 4 + 9, y / 2) - 0.5, white = noise(x / 12, y / 6 + 40) < 0.6;
    if (own > 0) d.data.set(white ? [242, 247, 255] : [205, 219, 241], (y * c.width + x) * 4);
    else if (own > -0.05) d.data.set([150, 174, 212], (y * c.width + x) * 4);
  }
  ctx.putImageData(d, 0, 0);
}
