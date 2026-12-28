// The options of the Random tab of Land, and the pictures of the ideas on it.

import { project, STEP } from '../world/iso';
import { TILE } from '../world/constants';
import type { Level } from '../world/levelFile';
import { LAND_KINDS } from './landscape';
import { IDEAS, type LandOptions } from './landTool';
import { NATURE_SIZES } from './naturePanel';
import { smallPixels, type Colours } from './small';
import { fold, seg, slider, toggle } from './widgets';

export function landPanel(o: LandOptions): string {
  const area = o.where === 'area', { look } = o, wants = area && !o.cells.size, tried = o.chosen !== undefined;
  const last = tried ? `<section class="last"><p>This is how it will look. It is used when you go on to something else, too.</p><div class="row"><button class="wide go" data-act="land-use"${o.ready.has(o.chosen!) ? '' : ' disabled'}>Use this one</button><button class="wide" data-act="land-cancel">Cancel</button></div></section>` : '';
  return `<section>${seg('land-where', o.where, [['level', 'Whole level'], ['area', 'Pick an area']], 'What gets new land')}
      ${area ? `${seg('land-how', o.how, [['brush', 'Add'], ['less', 'Take away']], 'What the brush does')}${seg('land-wide', o.wide, NATURE_SIZES, 'Brush')}` : ''}
      ${wants ? '<p>Drag over the level where you want new land. It meets the land round it.</p>' : ''}</section>
    <section><h3>Kind of land</h3><div class="seg pairs" role="group" aria-label="Kind of land">${LAND_KINDS.map((k) => `<button data-act="land-kind" data-v="${k}" aria-pressed="${k === look.kind}">${k}</button>`).join('')}</div></section>
    ${wants ? '' : `<section><h3>Pick one to try it</h3>${o.full ? `<p>${area ? 'Pick a larger area.' : 'Too little of this level may change. Protected ground stays as it is.'}</p>` : `<div class="grid two ideas">${Array.from({ length: IDEAS }, (_, i) => `<button class="pic" data-act="land-idea" data-v="${i}" aria-pressed="${i === o.chosen}" aria-label="Idea ${o.page * IDEAS + i + 1}"><canvas data-art="land-idea:${i}"></canvas></button>`).join('')}</div>
      <div class="row">${o.page ? '<button class="wide" data-act="land-back">Back</button>' : ''}<button class="wide" data-act="land-more">Four others</button></div>`}</section>${last}`}
    <section>${slider('land-hills', 'Hills', look.hills, [0, 100], 'share')}${slider('land-water', 'Water', look.water, [0, 100], 'share')}${slider('land-trees', 'Plants', look.trees, [0, 100], 'share')}</section>
    <div class="folds">${fold('random', 'More settings', `${slider('land-open', 'Open places', look.open, [0, 100], 'share')}${toggle('land-trails', 'Trails', look.trails)}${area ? '' : toggle('land-ends', 'New start and exit', look.ends)}`)}
    ${fold('random-stays', 'What stays', '<p>Everything you placed stays where it is, and gets level ground. So does protected ground, in Nature.</p><p>Plants make room for new ones, except those you locked. Undo takes it all back.</p>')}</div>`;
}

const WIDE = 264, HIGH = 160, DIM = 0.38, WATER = [40, 150, 190]; // lighter than it is, so the shape of the land shows this small
/** An idea from above, hills and all. `cells`: the land that is new, when that is not all of it: the rest is darker. `woods`: where trees come that are not there yet. */
export function drawIdea(c: HTMLCanvasElement, l: Level, colours: Colours, cells?: ReadonlySet<number>, woods: readonly number[] = []) {
  const { grid: g, things } = l, px = smallPixels(l, colours), ctx = c.getContext('2d')!;
  for (const k of woods) if (Math.imul(k, 0x9e3779b1) >>> 31) for (let c = 0; c < 3; c++) px[k * 4 + c] *= 0.72;
  let x0 = 0, y0 = 0, x1 = g.w, y1 = g.h;
  if (cells?.size) { (x0 = g.w), (y0 = g.h), (x1 = y1 = 0); for (const k of cells) { const x = k % g.w, y = (k - x) / g.w; (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x + 1)), (y1 = Math.max(y1, y + 1)); } (x0 = Math.max(0, x0 - 3)), (y0 = Math.max(0, y0 - 3)), (x1 = Math.min(g.w, x1 + 3)), (y1 = Math.min(g.h, y1 + 3)); }
  let low = 7, top = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const { h } = g.tiles[y * g.w + x]; (low = Math.min(low, h)), (top = Math.max(top, h)); }
  const span = x1 - x0 + y1 - y0, up = (top - low) * STEP + 6, scale = Math.min(WIDE / (span * TILE), HIGH / ((span * TILE) / 2 + up)), step = Math.max(1, Math.ceil(0.7 / (TILE * scale)));
  (c.width = WIDE), (c.height = HIGH), ctx.clearRect(0, 0, WIDE, HIGH);
  const left = WIDE / 2 - ((x1 - x0 - (y1 - y0)) * TILE * scale) / 2, above = (HIGH - ((span * TILE) / 2 + up) * scale) / 2 + up * scale;
  const at = (x: number, y: number, h: number) => { const p = project((x - x0) * TILE, (y - y0) * TILE, (h - low) * STEP); return [left + p.x * scale, above + p.y * scale]; };
  const a = TILE * scale * step + 0.35, b = a / 2;
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
    const k = y * g.w + x, t = g.tiles[k], i = k * 4, lit = cells && !cells.has(k) ? DIM : 1, [X, Y] = at(x, y, t.h), side = Math.max(0, t.h - Math.min(g.tiles[k + (x + 1 < x1 ? 1 : 0)].h, g.tiles[k + (y + 1 < y1 ? g.w : 0)].h)) * STEP * scale;
    const wet = t.water ? 0.45 : 0, colour = (n: number) => `rgb(${[0, 1, 2].map((c) => (px[i + c] * (1 - wet) + WATER[c] * wet) * lit * n)})`;
    if (side) (ctx.fillStyle = colour(0.6)), ctx.beginPath(), ctx.moveTo(X - a, Y + b), ctx.lineTo(X + a, Y + b), ctx.lineTo(X + a, Y + b + side), ctx.lineTo(X, Y + 2 * b + side), ctx.lineTo(X - a, Y + b + side), ctx.fill();
    (ctx.fillStyle = colour(1.3)), ctx.beginPath(), ctx.moveTo(X, Y - 0.2), ctx.lineTo(X + a, Y + b), ctx.lineTo(X, Y + 2 * b), ctx.lineTo(X - a, Y + b), ctx.fill();
  }
  for (const t of things) if ((t.kind === 'start' || t.kind === 'exit') && t.x >= x0 && t.y >= y0 && t.x < x1 && t.y < y1) { const [X, Y] = at(t.x + 0.5, t.y + 0.5, g.tiles[t.y * g.w + t.x].h); (ctx.fillStyle = t.kind === 'start' ? '#fff' : '#ffd75e'), (ctx.strokeStyle = '#191a1b'), (ctx.lineWidth = 2), ctx.beginPath(), ctx.arc(X, Y, 5, 0, 7), ctx.fill(), ctx.stroke(); }
}
