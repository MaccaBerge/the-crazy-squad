// The brush in the panel, the same in every tool that has one, and which ways of using it each tool has.

import type { Level } from '../world/levelFile';
import { placeOf, SIZES, type Brush } from './brushSize';
import type { Options } from './panel';
import { seg, slider } from './widgets';

type How = Brush['how'];
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const HOWS: Record<How, readonly [name: string, icon: string, says: string]> = {
  brush: ['Brush', '<circle cx="12" cy="12" r="7.5" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="1"/>', ''],
  box: ['Box', '<path d="m12 5 9 6-9 6-9-6z"/>', 'Drag a box along the tiles.'],
  shape: ['Shape', '<path d="M5 17 7 6l7 3 5-4 1 13-8-3z"/>', 'Hold and draw round it, or click corner by corner.'],
  fill: ['Fill', '<path d="m11 4 8 8-7 7-8-8zM8 8l3-4M20 15s2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 2-4 2-4z"/>', 'Click to take everything joined to that spot.'],
  patch: ['Patch', '<path d="m7 4 4 7H3zM17 4l4 7h-8zM12 12l4 8H8z"/>', 'Point at a tree to get all that stand close to it. Click to mark them.'],
};
/** The pictures to choose how it is drawn. */
export const howButtons = (act: string, now: How, which: readonly How[]) => `<div class="hows" role="group" aria-label="How">${which.map((v) => `<button data-act="${act}" data-v="${v}" aria-pressed="${now === v}">${svg(HOWS[v][1])}${HOWS[v][0]}</button>`).join('')}</div>`;
export const howText = (h: How) => HOWS[h][2];

/** Any size, and its form. `least`: the smallest place on the slider. Shift and a drag on the level do the same (main.ts). */
export const sizeRow = (b: Brush, least = 1) => `<section><h3>Size</h3>${slider('brush-size', 'Size', placeOf(b.size), [least, SIZES.length - 1], 'brush', 1, true)}${seg('brush-round', b.size ? b.round : '', [[true, 'Round'], [false, 'Square']], 'Form')}</section>`;

const ALL = ['brush', 'box', 'shape', 'fill'] as const, AREA = ['brush', 'box', 'shape'] as const, ONLY = ['brush'] as const;
/** The brush of the tool that is open, and the ways it can be used there. Undefined: this tool has none, or has it put away. */
export function brushOf(o: Options, l: Pick<Level, 'room' | 'look'>): { brush: Brush; ways: readonly How[] } | undefined {
  switch (o.mode) {
    case 'ground': case 'snow': return { brush: o.brush, ways: l.room ? AREA : ALL };
    case 'height': return (o.pull === 'climb' || o.pull === 'hill') && l.look === 'painterly' ? undefined : { brush: o.brush, ways: o.pull === true ? ONLY : o.pull ? ALL : AREA };
    case 'trail': return { brush: o.trail.brush, ways: ONLY };
    case 'plants': return l.look === 'painterly' ? { brush: o.nature.brush, ways: ALL } : o.plants.show === 'plant' ? { brush: o.plants.brush, ways: ALL } : undefined;
    case 'random': return o.land.where === 'area' && o.land.chosen === undefined ? { brush: o.land.brush, ways: AREA } : undefined;
  }
}
/** How it works now: tools share a brush, and not all of them have every way. */
export const howNow = ({ brush, ways }: { brush: Brush; ways: readonly How[] }): How => (ways.includes(brush.how) ? brush.how : 'brush');
/** The brush of a tool: how it works, and its size. `least` as in `sizeRow`. */
export function brushRow(b: { brush: Brush; ways: readonly How[] }): string {
  const now = howNow(b);
  return `${b.ways.length > 1 ? `<section>${howButtons('brush-how', now, b.ways)}${howText(now) && `<p>${howText(now)}</p>`}</section>` : ''}${now === 'brush' ? sizeRow(b.brush) : ''}`;
}
