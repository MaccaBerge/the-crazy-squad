// The Checks panel: what is wrong with the level, and five ways to look at how it works. The way through it, what
// blocks feet, what is drawn in front of what, heights, and the dogs' ways to the squad. The rules are world/way.ts and
// world/checks.ts; the first view is wayView.ts, and heights are heights.ts.

import { IsoNavigation } from '../ai/isoNavigation';
import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { isHole, MAX_HEIGHT, project, STEP, tileAt } from '../world/iso';
import { tilesIn, type Rect } from '../world/near';
import { finish, type Slices } from '../slices';
import { closerSteps, dogRouteSteps, madeDo, trunksIn, type DogRoute } from '../world/checks';
import { walls, type Level } from '../world/levelFile';
import { standsInTheWay, surveySteps, type Way } from '../world/way';
import { Lines, linesIn, partOf } from './blockLines';
import type { Camera } from './camera';
import { dogLines, dogPath, type DogLines } from './dogLines';
import { mix, type Corner, type Kept, type Overlay } from './kept';
import type { Item } from './picture';
import { findingsList } from './wayView';
import { heading } from './widgets';
import { esc } from './html';

export const VIEWS = { way: 'Where the squad can walk', feet: 'What blocks', order: 'What is in front', height: 'Heights', dogs: 'How the dogs run' } as const;
export type CheckView = keyof typeof VIEWS;
const ABOUT: Record<CheckView, string> = {
  way: '', feet: 'Red is where nobody can put their feet. The yellow line is the edge of what is in the way.', order: 'Everything is drawn in the order of its number, from the dot at its foot. The highest is in front.',
  height: 'How many steps up the land is. Lines show edges that need stairs.', dogs: 'How each dog would run to the start, past everything in its way. Water that the squad can freeze counts as ice. In the game a dog sets off when it notices the squad.',
};

export interface Checked { way: Way; routes: DogRoute[]; level: Level; dogs?: DogLines; feet?: Feet }
/** Everything that is wrong with a level: what stops the squad first. */
export function* checkSteps(l: Level): Slices<Checked> {
  const way = yield* surveySteps(l), routes = yield* dogRouteSteps(l, way.frozen), more = yield* closerSteps(l, way, routes);
  return { way: { ...way, findings: [...way.findings, ...more], stops: [...way.stops, ...more.flatMap((f) => f.stops)] }, routes, level: l };
}

export const check = (l: Level): Checked => finish(checkSteps(l));

/** Something placed that still needs a word from the builder. */
export interface Unfinished { text: string; id?: number }
/** The switches in View: one of them at a time is drawn over the level. Inside a building only the first can be. */
export const viewSwitches = (view: CheckView | undefined, inside: boolean) => Object.entries(VIEWS).map(([v, name]) => `<button class="switch" data-over="${v}" role="switch" aria-checked="${v === view}"${inside && v !== 'way' ? ' disabled' : ''}>${name}<b></b></button>${v !== view ? '' : view === 'way' ? '<p class="legend"><span style="--dot:#7fd05a">The squad gets here</span><span style="--dot:#ffb13d">Never gets here</span><span style="--dot:#ff6a55">Look here</span></p>' : `<p>${ABOUT[view!]}</p>`}`).join('');
export function checkPanel(c: Checked, wrong: readonly Unfinished[], fresh = ''): string {
  const art = c.level.look === 'painterly' ? madeDo(c.level.grid) : undefined, turned = art && ([[art.banks, 'tiles of narrow water'], [art.falls, 'falls'], [art.bridges, 'bridge tiles'], [art.stairs, 'stairs']] as const).filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(', ');
  const lines = findingsList(c.way) + wrong.map(({ text, id }) => (id === undefined ? `<li>${esc(text)}</li>` : `<li><button data-act="goto" data-v="${id}"><span>${esc(text)}</span><b>Show</b></button></li>`)).join('');
  return `${heading('Checks')}${lines ? `<ul class="notes">${lines}</ul>` : '<p class="fine">Nothing is wrong. The squad can walk from the start to the exit.</p>'}
    <button class="wide" data-act="show-on">Show it on the level…</button>
    ${fresh}
    ${turned ? `<p>Uses turned or joined art until there is art of its own: ${turned}.</p>` : ''}`;
}

const DARK = '#241520', RED = '#ff6a55';

const N = 4; // spots along a side of a tile
/** Where nobody can put their feet: tried out every 4 px, with a dog's or a squad member's feet, as the game does. */
export class Feet implements Overlay {
  readonly name = 'feet';
  private readonly nav: IsoNavigation;
  private readonly lines: Lines;
  constructor(l: Level) { (this.nav = new IsoNavigation(walls(l), trunksIn(l))), (this.lines = new Lines(l, l.things.filter(standsInTheWay))); }
  more() { return 2; }
  mark(part: Rect, scale: number) {
    const { grid: g } = this.nav;
    let n = 5381;
    // Feet on a tile can meet the land of the next one, and what stands there.
    if (scale >= 0.4) tilesIn(g, { left: part.left - 2 * TILE, top: part.top - 2 * TILE, right: part.right + 2 * TILE, bottom: part.bottom + 2 * TILE }, (x, y) => { const t = g.tiles[y * g.w + x]; n = mix(n, 2048 + t.h + (t.ramp ? 16 * ' NESW'.indexOf(t.ramp) : 0) + (t.water ? 128 : 0) + (t.gate ? 256 : 0) + (isHole(t) ? 512 : 0) + (t.off ? 1024 : 0)); });
    return mix(n, this.lines.mark({ left: part.left - TILE, top: part.top - TILE, right: part.right + TILE, bottom: part.bottom + TILE + (MAX_HEIGHT + 1) * STEP })) || 1;
  }
  paint(ctx: CanvasRenderingContext2D, part: Rect, { left, top, scale: s, dpr }: Corner) {
    const { nav, lines } = this, { grid: g } = nav, no = new Path2D(), at = (x: number, y: number, z: number): readonly [number, number] => { const p = project(x, y, z); return [p.x * s - left, p.y * s - top]; };
    const face = (x: number, y: number, z: number, wide: number, high: number) => { no.moveTo(...at(x, y, z)), no.lineTo(...at(x + wide, y, z)), no.lineTo(...at(x + wide, y + high, z)), no.lineTo(...at(x, y + high, z)), no.closePath(); };
    const step = TILE / N;
    if (s >= 0.4) tilesIn(g, part, (x, y) => {
      let bit = 0;
      for (let i = 0; i < N * N; i++) if (!nav.fits({ x: (x + ((i % N) + 0.5) / N) * TILE, y: (y + (Math.floor(i / N) + 0.5) / N) * TILE + 3 })) bit |= 1 << i;
      if (!bit) return;
      const z = g.tiles[y * g.w + x].h * STEP;
      if (bit === 65535) return face(x * TILE, y * TILE, z, TILE, TILE);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (bit & (1 << (j * N + i))) { const from = i; while (i + 1 < N && bit & (1 << (j * N + i + 1))) i++; face(x * TILE + from * step, y * TILE + j * step, z, (i + 1 - from) * step, step); }
    });
    (ctx.fillStyle = `${RED}78`), ctx.fill(no);
    (ctx.strokeStyle = '#ffd75e'), (ctx.lineWidth = 2 * dpr), (ctx.lineJoin = 'round'), ctx.stroke(linesIn(lines, part, at)), (ctx.lineJoin = 'miter');
  }
}

/** Draws what blocks, what is in front (`items`: what is on screen) and how the dogs run over the level. True while there is more to draw. */
export function drawCheck(ctx: CanvasRenderingContext2D, kept: Kept, c: Checked, view: Exclude<CheckView, 'way' | 'height'>, items: () => readonly Item[], origin: Vec, cam: Camera, moving: boolean): boolean {
  const { level: l } = c, { grid: g } = l, { scale: s, dpr } = cam, at = (x: number, y: number, z: number) => { const p = project(x, y, z); return [origin.x + p.x * s, origin.y + p.y * s] as const; };
  const text = (words: string, x: number, y: number, size = 12, colour = '#fff') => { (ctx.font = `600 ${size * dpr}px 'Figtree Variable', system-ui`), (ctx.textAlign = 'center'), (ctx.lineWidth = 3 * dpr), (ctx.strokeStyle = DARK), ctx.strokeText(words, x, y), (ctx.fillStyle = colour), ctx.fillText(words, x, y); };
  const seen = ([x, y]: readonly [number, number]) => x > -60 && y > -60 && x < cam.w + 60 && y < cam.h + 60;
  let more = false;
  if (view === 'feet') more = kept.draw(ctx, (c.feet ??= new Feet(l)), [c.feet], g, origin, cam, moving);
  if (view === 'order') {
    let n = 0;
    for (const i of items()) {
      if (!i.thing || i.mark) continue;
      n++;
      const x = origin.x + i.x * s, y = origin.y + i.y * s;
      if (!seen([x, y])) continue;
      ctx.beginPath(), ctx.arc(x, y, 3 * dpr, 0, 7), (ctx.fillStyle = '#ffd75e'), (ctx.strokeStyle = DARK), (ctx.lineWidth = 2 * dpr), ctx.stroke(), ctx.fill();
      text(String(n), x, y - 7 * dpr, 12, '#ffd75e');
    }
  }
  if (view === 'dogs') {
    const line = dogPath((c.dogs ??= dogLines(c.routes, g)), partOf(origin, s, cam.w, cam.h), origin, s);
    ctx.lineJoin = 'round';
    if (s >= 0.4) ctx.setLineDash([7 * dpr, 5 * dpr]); // from far out dashes only cost time
    for (const [colour, width] of [[DARK, 5], ['#ff9d6a', 2.5]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * dpr), ctx.stroke(line);
    ctx.setLineDash([]), (ctx.lineJoin = 'miter');
    for (const { dog, path } of c.routes) {
      if (path.length) continue;
      const here = at((dog.x + 0.5) * TILE, (dog.y + 0.5) * TILE, tileAt(g, dog.x, dog.y)!.h * STEP);
      if (seen(here)) text('No way', here[0], here[1] + 16 * dpr, 13, RED);
    }
  }
  return more;
}
