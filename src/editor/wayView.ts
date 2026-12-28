// The way through a level, drawn over it while building: where the squad can walk, the way to the exit, and what blocks it.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt, type IsoGrid } from '../world/iso';
import { tilesIn, type Rect } from '../world/near';
import type { Level, Thing } from '../world/levelFile';
import type { Spot, Stop, Way, Why } from '../world/way';
import { Lines, linesIn } from './blockLines';
import type { Camera } from './camera';
import { mix, type Corner, type Kept, type Overlay } from './kept';
import { esc } from './html';

/** What a stop is called on the level, and what the builder can do about it. */
const WORDS: Record<Why, [string, string]> = {
  water: ['Water', 'Water is in the way. A bridge leads across.'],
  hole: ['No ground', 'There is no ground here. Paint some with Land.'],
  ice: ['Open water', "This ice path never freezes. The squad can't get to what freezes it, or nothing does."],
  cliff: ['Too steep', 'The land is too steep here. Stairs lead up, or make both sides the same height.'],
  stairs: ['Stairs', "The stairs don't meet the land here."],
  gate: ['Closed gate', "This gate stays closed. The squad can't get to what opens it, or nothing does."],
  tree: ['Too tight', "There is no room to get past here. Move or erase what stands here."],
  lamp: ['Too tight', 'A light stands in the way. Move it to make room.'],
  chest: ['Too tight', 'The chest stands in the way. Move it to make room.'],
  cabin: ['Cabin', 'The cabin stands in the way.'],
  furniture: ['Furniture', 'Furniture stands in the way.'],
  floor: ['No floor', 'There is no floor here.'],
  door: ['Door', "The squad has to be able to stand here, level with the cabin's floor."],
  limit: ['No-go area', 'The squad is kept out here. Change the area under Story.'],
  bridge: ['Loose bridge', 'A bridge needs land at both ends, as high as the bridge.'],
  stuck: ['Shut in', "This dog can't run to the squad. Clear a way, or use it as a guard that stays."],
  cut: ['Cut off', "The squad never gets here. Fine for scenery; stairs or a bridge open it up."],
  plant: ['In the way', 'Move or erase this plant.'],
  crowd: ['Crowded', 'Many lights in one place. Take some away or spread them out.'],
  art: ['No art yet', 'This look has no picture for this yet.'],
};
export const tipOf = (s: Stop) => WORDS[s.why][1];
export const stopAt = (way: Way, x: number, y: number, home?: Thing) => way.stops.find((s) => s.spots.some((p) => p.x === x && p.y === y && p.home === home));

const GREEN = '#7fd05a', AMBER = '#ffb13d', RED = '#ff6a55', DARK = '#241520';

const AT = { here: 1, ends: 2, closed: 0 } as const;
/** Where the squad can walk, tile by tile, and the room things take on the ground. */
export class Walks implements Overlay {
  readonly name = 'way';
  private readonly lines: Lines;

  constructor(private readonly way: Way, private readonly l: Level, private readonly home: Thing | undefined) {
    this.lines = new Lines(l, home ? l.things.filter((o) => o.kind === 'lantern' || o.kind === 'campfire' || o.kind === 'chest') : way.solid);
  }
  more() { return 2; }
  mark(part: Rect, scale: number) {
    const { way, l: { grid: g }, home } = this;
    let n = 5381, any = 0;
    // The tiles round it count too: whether there is a line goes by the next one.
    tilesIn(g, { left: part.left - TILE, top: part.top - TILE, right: part.right + TILE, bottom: part.bottom + TILE }, (x, y) => { const t = g.tiles[y * g.w + x], r = AT[way.reach(x, y, home)]; (any |= r), (n = mix(n, 16 + t.h * 4 + r + (t.ramp === 'N' ? 32 : t.ramp ? 64 : 0))); });
    const lines = scale >= 0.4 ? this.lines.mark(part) : 7;
    return any || lines !== 7 ? mix(n, lines) || 1 : 0;
  }
  paint(ctx: CanvasRenderingContext2D, part: Rect, { left, top, scale: s, dpr }: Corner) {
    const { way, l: { grid: g }, home } = this, faces = [new Path2D(), new Path2D()], rims = [new Path2D(), new Path2D()];
    const at = (x: number, y: number, z: number): readonly [number, number] => { const p = project(x, y, z); return [p.x * s - left, p.y * s - top]; };
    const tile = (x: number, y: number, h: number) => at(x * TILE, y * TILE, h * STEP);
    // Tiles side by side at one height are one long face: much quicker from far away.
    let from = 0, to = -1, row = 0, high = 0, kind = 0;
    const face = () => { if (to >= from) quad(faces[kind - 1], [tile(from, row, high), tile(to + 1, row, high), tile(to + 1, row + 1, high), tile(from, row + 1, high)]); to = from - 1; };
    tilesIn(g, part, (x, y) => {
      const r = way.reach(x, y, home), k = AT[r], t = g.tiles[y * g.w + x];
      if (to >= from && (!k || k !== kind || y !== row || x !== to + 1 || t.h !== high || t.ramp)) face();
      if (!k) return;
      if (t.ramp) quad(faces[k - 1], corners(g, x, y, tile));
      else if (to >= from) to = x;
      else (from = to = x), (row = y), (high = t.h), (kind = k);
      if (s < 0.4) return; // from far out lines would hide what they go round
      let c: ReturnType<typeof corners> | undefined;
      for (let i = 0; i < 4; i++) if (way.reach(x + SIDES[i][0], y + SIDES[i][1], home) !== r) (c ??= corners(g, x, y, tile)), rims[k - 1].moveTo(...c[i]), rims[k - 1].lineTo(...c[(i + 1) % 4]);
    });
    face();
    (ctx.fillStyle = `${GREEN}48`), ctx.fill(faces[0]);
    (ctx.fillStyle = `${AMBER}58`), ctx.fill(faces[1]);
    if (s < 0.4) return;
    ctx.lineWidth = 1.5 * dpr;
    (ctx.strokeStyle = `${AMBER}b0`), ctx.stroke(rims[1]);
    (ctx.strokeStyle = `${GREEN}b0`), ctx.stroke(rims[0]);
    // How much room things take on the ground, as in the game (fitsFeet).
    const all = linesIn(this.lines, part, at);
    (ctx.fillStyle = `${DARK}a0`), ctx.fill(all), (ctx.strokeStyle = '#ffffff90'), ctx.stroke(all);
  }
}
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
type Pt = readonly [number, number];
const quad = (to: Path2D, c: readonly Pt[]) => { c.forEach((p, i) => (i ? to.lineTo(...p) : to.moveTo(...p))); to.closePath(); };
/** The corners of a tile's top, on the slope if it is stairs. */
function corners(g: IsoGrid, x: number, y: number, at: (x: number, y: number, h: number) => Pt) {
  const t = tileAt(g, x, y)!, up = (side: string) => t.h + (t.ramp && side.includes(t.ramp) ? 1 : 0);
  return [at(x, y, up('NW')), at(x + 1, y, up('NE')), at(x + 1, y + 1, up('SE')), at(x, y + 1, up('SW'))] as const;
}

let last: Walks | undefined, lastOf: readonly unknown[] = [];
/** Draws it over the level. `version`: of the level, which can be newer than the way. True while there is more to draw. */
export function drawWay(ctx: CanvasRenderingContext2D, kept: Kept, way: Way, l: Level, home: Thing | undefined, version: number, origin: Vec, cam: Camera, moving: boolean): boolean {
  const { grid: g } = l, { scale: s, dpr } = cam, of = [way, l, g, home];
  if (!last || of.some((v, i) => v !== lastOf[i])) (last = new Walks(way, l, home)), (lastOf = of);
  const more = kept.draw(ctx, last, [last, version], g, origin, cam, moving);
  const at = (x: number, y: number, z: number) => { const p = project(x * TILE, y * TILE, z * STEP); return [origin.x + p.x * s, origin.y + p.y * s] as const; };

  const mine = (p: Spot) => p.home === home, middle = (p: Spot) => { const t = tileAt(g, p.x, p.y)!; return at(p.x + 0.5, p.y + 0.5, t.h + (t.ramp ? 0.5 : 0)); };
  const line = new Path2D();
  way.route.forEach((p, i) => { if (mine(p)) { const was = way.route[i - 1]; if (i && mine(was) && Math.abs(was.x - p.x) < 2 && Math.abs(was.y - p.y) < 2) line.lineTo(...middle(p)); else line.moveTo(...middle(p)); } });
  ctx.setLineDash([7 * dpr, 5 * dpr]), (ctx.lineJoin = 'round');
  for (const [colour, width] of [[DARK, 5], ['#fff', 2.5]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * dpr), ctx.stroke(line);
  ctx.setLineDash([]), (ctx.lineJoin = 'miter');

  for (const stop of way.stops) {
    const spots = stop.spots.filter((p) => mine(p) && tileAt(g, p.x, p.y));
    if (!spots.length) continue;
    const red = new Path2D();
    for (const p of spots) quad(red, corners(g, p.x, p.y, at));
    (ctx.fillStyle = `${RED}a0`), ctx.fill(red);
    for (const [colour, width] of [[DARK, 5], [RED, 2.5]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * dpr), ctx.stroke(red);
    // Its name on a sign, so it is found from far out too.
    const [x, y] = middle(spots[spots.length >> 1]), text = WORDS[stop.why][0], tall = 24 * dpr, top = y - 30 * dpr - tall;
    ctx.font = `600 ${13 * dpr}px 'Figtree Variable', system-ui`, (ctx.textAlign = 'center');
    const wide = ctx.measureText(text).width + 18 * dpr;
    ctx.beginPath(), ctx.roundRect(x - wide / 2, top, wide, tall, 7 * dpr);
    ctx.moveTo(x - 7 * dpr, top + tall), ctx.lineTo(x, y - 20 * dpr), ctx.lineTo(x + 7 * dpr, top + tall), ctx.closePath();
    (ctx.fillStyle = RED), ctx.fill();
    (ctx.fillStyle = DARK), ctx.fillText(text, x, top + 16.5 * dpr);
  }
  return more;
}

/** What is wrong with the level, with a button where it can be shown. `data-show` is its place in `findings`. */
export const findingsList = (way: Way) => way.findings.map((f, i) => (f.stops.length ? `<li><button data-show="${i}"><span>${esc(f.text)}</span><b>Show</b></button></li>` : `<li>${esc(f.text)}</li>`)).join('');
