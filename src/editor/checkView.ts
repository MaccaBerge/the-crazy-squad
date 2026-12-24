// The Checks panel: what is wrong with the level, and five ways to look at how it works. The way through it, what
// blocks feet, what is drawn in front of what, heights, and the dogs' ways to the squad. The rules are world/way.ts and
// world/checks.ts; the first view is wayView.ts.

import { IsoNavigation } from '../ai/isoNavigation';
import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, surfaceZ, tileAt, type IsoTile, type Trunk } from '../world/iso';
import { tilesIn } from '../world/near';
import { finish, type Slices } from '../slices';
import { closerSteps, dogRouteSteps, madeDo, trunksIn, type DogRoute } from '../world/checks';
import { walls, type Level } from '../world/levelFile';
import { surveySteps, type Way } from '../world/way';
import type { Camera } from './camera';
import type { Item } from './picture';
import { findingsList } from './wayView';
import { esc } from './storyPanel';
import { heading } from './widgets';

export const VIEWS = { way: 'Where the squad can walk', feet: 'What blocks', order: 'What is in front', height: 'Heights', dogs: 'How the dogs run' } as const;
export type CheckView = keyof typeof VIEWS;
const ABOUT: Record<CheckView, string> = {
  way: '', feet: 'Red is where nobody can put their feet. Rings are trunks and stones.', order: 'Everything is drawn in the order of its number, from the dot at its foot. The highest is in front.',
  height: 'How many steps up the land is. Lines show edges that need stairs.', dogs: 'How each dog would run to the start, past everything in its way.',
};

export interface Checked { way: Way; routes: DogRoute[]; level: Level; feet?: { nav: IsoNavigation; trunks: Trunk[]; bits: Map<number, number> } }
/** Everything that is wrong with a level: what stops the squad first. */
export function* checkSteps(l: Level): Slices<Checked> {
  const way = yield* surveySteps(l), routes = yield* dogRouteSteps(l), more = yield* closerSteps(l, way, routes);
  return { way: { ...way, findings: [...way.findings, ...more], stops: [...way.stops, ...more.flatMap((f) => f.stops)] }, routes, level: l };
}

export const check = (l: Level): Checked => finish(checkSteps(l));

/** Something placed that still needs a word from the builder. */
export interface Unfinished { text: string; id?: number }
/** The switches in View: one of them at a time is drawn over the level. Inside a building only the first can be. */
export const viewSwitches = (view: CheckView | undefined, inside: boolean) => Object.entries(VIEWS).map(([v, name]) => `<button class="switch" data-over="${v}" role="switch" aria-checked="${v === view}"${inside && v !== 'way' ? ' disabled' : ''}>${name}<b></b></button>${v !== view ? '' : view === 'way' ? '<p class="legend"><span style="--dot:#7fd05a">The squad gets here</span><span style="--dot:#ffb13d">Never gets here</span><span style="--dot:#ff6a55">Look here</span></p>' : `<p>${ABOUT[view!]}</p>`}`).join('');
export function checkPanel(c: Checked, wrong: readonly Unfinished[]): string {
  const art = c.level.look === 'painterly' ? madeDo(c.level.grid) : undefined, turned = art && ([[art.banks, 'river tiles'], [art.falls, 'falls'], [art.bridges, 'bridge tiles'], [art.stairs, 'stairs']] as const).filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(', ');
  const lines = findingsList(c.way) + wrong.map(({ text, id }) => (id === undefined ? `<li>${esc(text)}</li>` : `<li><button data-act="goto" data-v="${id}"><span>${esc(text)}</span><b>Show</b></button></li>`)).join('');
  return `${heading('Checks')}${lines ? `<ul class="notes">${lines}</ul>` : '<p class="fine">Nothing is wrong. The squad can walk from the start to the exit.</p>'}
    <button class="wide" data-act="show-on">Show it on the level…</button>
    ${turned ? `<p>Uses turned or joined art until there is art of its own: ${turned}.</p>` : ''}`;
}

const DARK = '#241520', RED = '#ff6a55', HEIGHTS = ['#2b4a8f', '#2f7fb0', '#36a894', '#7fc25a', '#d8c84a', '#eb9a3c', '#e0603f', '#c23a6b'];

/** Draws every view but the first over the level. */
export function drawCheck(ctx: CanvasRenderingContext2D, c: Checked, view: CheckView, items: readonly Item[], origin: Vec, cam: Camera) {
  const { level: l } = c, { grid: g } = l, { scale: s, dpr } = cam, at = (x: number, y: number, z: number) => { const p = project(x, y, z); return [origin.x + p.x * s, origin.y + p.y * s] as const; };
  const text = (words: string, x: number, y: number, size = 12, colour = '#fff') => { (ctx.font = `600 ${size * dpr}px 'Figtree Variable', system-ui`), (ctx.textAlign = 'center'), (ctx.lineWidth = 3 * dpr), (ctx.strokeStyle = DARK), ctx.strokeText(words, x, y), (ctx.fillStyle = colour), ctx.fillText(words, x, y); };
  const seen = ([x, y]: readonly [number, number]) => x > -60 && y > -60 && x < cam.w + 60 && y < cam.h + 60;
  const face = (to: Path2D, x: number, y: number, size = TILE, z = tileAt(g, Math.floor(x / TILE), Math.floor(y / TILE))!.h * STEP) => { [[0, 0], [size, 0], [size, size], [0, size]].forEach(([dx, dy], i) => { const p = at(x + dx, y + dy, z); if (i) to.lineTo(...p); else to.moveTo(...p); }); to.closePath(); };
  // Only what is on screen: the rest of a big level costs nothing.
  const shown = (visit: (t: IsoTile, x: number, y: number) => void) => tilesIn(g, { left: -origin.x / s, top: -origin.y / s, right: (cam.w - origin.x) / s, bottom: (cam.h - origin.y) / s }, (x, y) => visit(tileAt(g, x, y)!, x, y));
  if (view === 'height') {
    const tops = HEIGHTS.map(() => new Path2D()), edges = new Path2D();
    shown((t, x, y) => {
      const X = x * TILE, Y = y * TILE;
      if (!seen(at(X, Y, t.h * STEP))) return;
      face(tops[t.h], X, Y);
      const east = tileAt(g, x + 1, y), south = tileAt(g, x, y + 1);
      if (east && !east.ramp && !t.ramp && east.h !== t.h) { const z = Math.max(east.h, t.h) * STEP; edges.moveTo(...at(X + TILE, Y, z)), edges.lineTo(...at(X + TILE, Y + TILE, z)); }
      if (south && !south.ramp && !t.ramp && south.h !== t.h) { const z = Math.max(south.h, t.h) * STEP; edges.moveTo(...at(X, Y + TILE, z)), edges.lineTo(...at(X + TILE, Y + TILE, z)); }
    });
    tops.forEach((p, h) => ((ctx.fillStyle = `${HEIGHTS[h]}80`), ctx.fill(p)));
    (ctx.strokeStyle = '#fff'), (ctx.lineWidth = 2 * dpr), ctx.stroke(edges);
    if (s >= 2) shown((t, x, y) => { const p = at((x + 0.5) * TILE, (y + 0.5) * TILE, (t.h + (t.ramp ? 0.5 : 0)) * STEP); if (seen(p)) text(t.ramp ? '↕' : String(t.h), p[0], p[1] + 4 * dpr, 11); });
  }
  if (view === 'feet') {
    // Tried out every 4 px, with a dog's or a squad member's feet, as the game does.
    const { nav, trunks, bits } = (c.feet ??= (() => { const trunks = trunksIn(l); return { nav: new IsoNavigation(walls(l), trunks), trunks, bits: new Map() }; })()), no = new Path2D(), n = 4;
    // What a tile is like is worked out when it comes on screen, a bit for each of its 16 spots.
    if (s >= 0.4) shown((_, x, y) => {
      const k = y * g.w + x;
      let bit = bits.get(k);
      if (bit === undefined) { bit = 0; for (let i = 0; i < n * n; i++) if (!nav.fits({ x: (x + (i % n + 0.5) / n) * TILE, y: (y + (Math.floor(i / n) + 0.5) / n) * TILE + 3 })) bit |= 1 << i; bits.set(k, bit); }
      if (bit === 65535) face(no, x * TILE, y * TILE); else if (bit) for (let i = 0; i < n * n; i++) if (bit & (1 << i)) face(no, x * TILE + (i % n) * TILE / n, y * TILE + Math.floor(i / n) * TILE / n, TILE / n);
    });
    (ctx.fillStyle = `${RED}78`), ctx.fill(no);
    for (const t of trunks) { const [x, y] = at(t.x, t.y, t.z); if (!seen([x, y])) continue; const r = 5 * Math.SQRT2 * s; ctx.beginPath(), ctx.ellipse(x, y, r, r / 2, 0, 0, 7), (ctx.strokeStyle = '#ffd75e'), (ctx.lineWidth = 1.5 * dpr), ctx.stroke(); }
  }
  if (view === 'order') {
    let n = 0;
    for (const i of items) {
      if (!i.thing || i.mark) continue;
      n++;
      const x = origin.x + i.x * s, y = origin.y + i.y * s;
      if (!seen([x, y])) continue;
      ctx.beginPath(), ctx.arc(x, y, 3 * dpr, 0, 7), (ctx.fillStyle = '#ffd75e'), (ctx.strokeStyle = DARK), (ctx.lineWidth = 2 * dpr), ctx.stroke(), ctx.fill();
      text(String(n), x, y - 7 * dpr, 12, '#ffd75e');
    }
  }
  if (view === 'dogs') for (const { dog, path, far } of c.routes) {
    const line = new Path2D(), here = at((dog.x + 0.5) * TILE, (dog.y + 0.5) * TILE, tileAt(g, dog.x, dog.y)!.h * STEP);
    path.forEach((p, i) => { const q = at(p.x, p.y, surfaceZ(g, p.x, p.y)); if (i) line.lineTo(...q); else line.moveTo(...q); });
    ctx.lineJoin = 'round', ctx.setLineDash([7 * dpr, 5 * dpr]);
    for (const [colour, width] of [[DARK, 5], ['#ff9d6a', 2.5]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * dpr), ctx.stroke(line);
    ctx.setLineDash([]), (ctx.lineJoin = 'miter');
    if (!path.length) text(far ? 'Far away' : 'No way', here[0], here[1] + 16 * dpr, 13, RED);
  }
}
