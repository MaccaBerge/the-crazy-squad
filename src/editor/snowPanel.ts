// Snow: how much lies in the whole level and how high up it starts, and the brush that paints more or less of it, or keeps a
// place bare. The older looks only have what is painted.

import { MAX_HEIGHT } from '../world/iso';
import type { Level } from '../world/levelFile';
import { PAINTED } from '../world/painterly/cover';
import { noise } from '../world/painterly/puddles';
import { everywhere, hasSnow, ICE, paintSnow, type FrozenAs, type SnowDepth } from '../world/snow';
import type { Art } from './art';
import type { LevelDoc } from './document';
import { drawGround } from './naturePanel';
import type { Options } from './panel';
import { card, seg, slider, toggle } from './widgets';

/** What the brush paints: a depth, 0 for bare, or nothing: what the whole level has. On water: ice (ICE in snow.ts). */
export type SnowPaint = SnowDepth | 0 | undefined | FrozenAs;
const DEPTHS: [SnowPaint, string, string][] = [
  [1, 'Dusting', 'Thin and patchy. Grass shows through.'],
  [2, 'Snow', 'Covers the ground. The squad and the dogs leave footprints.'],
  [3, 'Deep', 'High drifts. Walking through them leaves a trail.'],
];
const OLD: typeof DEPTHS = [...DEPTHS, [0, 'Clear', 'Takes the snow away again.']];
const NEW: typeof DEPTHS = [...DEPTHS, [0, 'Always bare', 'No snow ever lies here. Good for a trail or a campfire.'], [undefined, 'As the level', 'Takes away what you painted.']];
const FROZEN: typeof DEPTHS = [
  [12, 'Firm ice', 'Carries everyone, and leaves no footprints for dogs to follow.'],
  [11, 'Thin ice', 'Cracks under whoever stands still on it, and breaks. Dogs fall in too.'],
  [10, 'Open water', 'Never freezes, so nobody can cross.'],
];

export function snowPanel(o: Options, l: Level, brush: string): string {
  const own = l.look === 'painterly', kinds = own ? NEW : OLD, { snow, line, drift, blows, builds } = l.weather;
  const cardsOf = (list: typeof DEPTHS) => `<div class="grid">${list.map(([d, name]) => card('snow', String(d), name, d === o.snow)).join('')}</div>${list.filter(([d]) => d === o.snow).map(([, , says]) => `<p>${says}</p>`).join('')}`, cards = cardsOf(kinds), water = own && l.grid.tiles.some((t) => t.water);
  if (own) return `<section><h3>The whole level</h3>${slider('snowmuch', 'Snow', snow, [0, 100], 'share')}${snow ? slider('snowline', 'Starts at', line, [0, MAX_HEIGHT], 'height', 1) : ''}
      ${snow ? `${slider('drift', 'Drifts', drift, [0, 100], 'share')}${seg('drifts', blows, [['left', 'To the left'], ['right', 'To the right']], 'The wind blows')}${toggle('builds', 'Builds up while it snows', builds)}` : ''}
      <p>${!snow ? 'Pull it up for winter.' : line ? 'The land below stays green, and it rains there instead of snowing.' : builds ? 'The game begins without snow. It gets white in about a minute of hard snowfall, and melts slowly after it.' : 'High land turns white first, and the ground under trees last. Lamps and fires melt it.'}</p></section>
    <section><h3>Paint it yourself</h3>${cards}</section>
    ${water ? `<section><h3>Ponds and rivers</h3>${toggle('freezes', 'Frozen over', l.weather.ice)}${cardsOf(FROZEN)}</section>` : ''}
    ${brush}
    ${l.grid.tiles.some((t) => t.snow !== undefined) ? '<section><button class="wide" data-act="melt">Take away all that is painted</button></section>' : ''}`;
  return `<section>${cards}</section>
    ${brush}
    <section><h3>The whole level</h3><div class="row">${o.snow ? '<button class="wide" data-act="snowall">Cover it all</button>' : ''}${hasSnow(l.grid) ? '<button class="wide" data-act="melt">Melt it all</button>' : ''}</div>
    <p>Trees, rocks, cliffs, stairs and the cabin get snow where they stand in it. Water stays open.</p></section>`;
}

/** The brush for a look: the older ones can't go by the whole level. */
export const snowPaint = (painterly: boolean, now: SnowPaint): SnowPaint => (painterly ? now : now === undefined || now >= ICE ? 0 : now);

export function snowAct(doc: LevelDoc, o: Options, what: string, v: string) {
  if (what === 'snowmuch') doc.begin(), (doc.level.weather.snow = +v);
  if (what === 'snowline') doc.begin(), (doc.level.weather.line = +v);
  if (what === 'drift') doc.begin(), (doc.level.weather.drift = +v);
  if (what === 'drifts') doc.edit((l) => { l.weather.blows = v as 'left' | 'right'; });
  if (what === 'builds') doc.edit((l) => { l.weather.builds = !l.weather.builds; });
  if (what === 'freezes') doc.edit((l) => { l.weather.ice = !l.weather.ice; });
  if (what === 'snow') o.snow = v === 'undefined' ? undefined : (+v as SnowPaint);
  if (what === 'snowall') doc.edit((l) => paintSnow(l.grid, everywhere(l.grid), o.snow));
  if (what === 'melt') doc.edit((l) => paintSnow(l.grid, everywhere(l.grid), undefined));
}

/** Snow on forest grass, for the card of a depth in the Painterly Twilight. */
export function drawSnow(c: HTMLCanvasElement, art: Art, depth: SnowPaint) {
  if (depth && depth >= ICE) return drawIce(c, depth - ICE);
  drawGround(c, art, 'forest-grass');
  if (!depth) return;
  const ctx = c.getContext('2d')!, d = ctx.getImageData(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const own = PAINTED[depth as SnowDepth] + 0.7 * noise(x / 13, y / 7) + 0.3 * noise(x / 4 + 9, y / 2) - 0.5, white = noise(x / 12, y / 6 + 40) < 0.6;
    if (own > 0) d.data.set(white ? [242, 247, 255] : [205, 219, 241], (y * c.width + x) * 4);
    else if (own > -0.05) d.data.set([150, 174, 212], (y * c.width + x) * 4);
  }
  ctx.putImageData(d, 0, 0);
}
/** Open water, thin ice or firm ice, for its card. */
function drawIce(c: HTMLCanvasElement, how: number) {
  (c.width = 64), (c.height = 48);
  const ctx = c.getContext('2d')!, d = ctx.createImageData(64, 48), tones = [[[14, 78, 132], [24, 104, 158]], [[46, 104, 146], [76, 140, 176]], [[130, 182, 216], [190, 224, 240]]][how];
  for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) d.data.set([...tones[+(noise(x / 16, y / 6) > 0.5)], 255], (y * 64 + x) * 4);
  ctx.putImageData(d, 0, 0);
  ctx.strokeStyle = 'rgb(236 247 253)';
  if (how) ctx.stroke(new Path2D(how === 1 ? 'M20 6 28 20 14 30M28 20 46 26 54 14M46 26 42 42' : 'M8 14 26 20M40 32 56 36'));
}
