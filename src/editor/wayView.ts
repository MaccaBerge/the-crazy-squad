// The way through a level, drawn over it while building: where the squad can walk, the way to the exit, and what blocks it.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt } from '../world/iso';
import { tilesIn } from '../world/near';
import type { Level, Thing } from '../world/levelFile';
import type { Spot, Stop, Way, Why } from '../world/way';
import { linesIn, linesOf, partOf, type Lines } from './blockLines';
import type { Camera } from './camera';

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
  bridge: ['Loose bridge', 'A bridge needs land at both ends, as high as the bridge.'],
  stuck: ['Shut in', "This dog can't run to the squad. Clear a way, or use it as a guard that stays."],
  cut: ['Cut off', "The squad never gets here. Fine for scenery; stairs or a bridge open it up."],
  plant: ['In the way', 'Move or erase this plant.'],
  crowd: ['Crowded', 'Too many lights in one view. Take some away or spread them out.'],
  art: ['No art yet', 'This look has no picture for this yet.'],
};
export const tipOf = (s: Stop) => WORDS[s.why][1];
export const stopAt = (way: Way, x: number, y: number, home?: Thing) => way.stops.find((s) => s.spots.some((p) => p.x === x && p.y === y && p.home === home));

const GREEN = '#7fd05a', AMBER = '#ffb13d', RED = '#ff6a55', DARK = '#241520';

const known = new WeakMap<Way, Map<Thing | undefined, Lines>>(); // a changed level is checked anew

export function drawWay(ctx: CanvasRenderingContext2D, way: Way, l: Level, home: Thing | undefined, origin: Vec, { scale: s, dpr, w: wide, h: high }: Camera) {
  const { grid: g } = l, here = new Path2D(), ends = new Path2D(), rim = new Path2D(), edge = new Path2D();
  const at = (x: number, y: number, z: number) => { const p = project(x * TILE, y * TILE, z * STEP); return [origin.x + p.x * s, origin.y + p.y * s] as const; };
  /** The corners of a tile's top, on the slope if it is stairs. */
  const corners = (x: number, y: number) => {
    const t = tileAt(g, x, y)!, up = (side: string) => t.h + (t.ramp && side.includes(t.ramp) ? 1 : 0);
    return [at(x, y, up('NW')), at(x + 1, y, up('NE')), at(x + 1, y + 1, up('SE')), at(x, y + 1, up('SW'))];
  };
  const face = (to: Path2D, c: readonly (readonly [number, number])[]) => { c.forEach((p, i) => (i ? to.lineTo(...p) : to.moveTo(...p))); to.closePath(); };
  const part = partOf(origin, s, wide, high), seen = (x: number, y: number) => x > -60 && y > -60 && x < wide + 60 && y < high + 60;
  // From far out only every few tiles are asked, and each stands for those round it.
  const step = s >= 0.4 ? 1 : 2 ** Math.ceil(Math.log2(0.4 / s));
  if (step > 1) for (let y = 0; y < g.h; y += step) for (let x = 0; x < g.w; x += step) {
    const r = way.reach(x, y, home), h = tileAt(g, x, y)!.h;
    if (r !== 'closed' && seen(...at(x, y, h))) face(r === 'here' ? here : ends, [at(x, y, h), at(x + step, y, h), at(x + step, y + step, h), at(x, y + step, h)]);
  }
  else tilesIn(g, part, (x, y) => {
    const r = way.reach(x, y, home);
    if (r === 'closed') return;
    const c = corners(x, y);
    face(r === 'here' ? here : ends, c);
    const line = r === 'here' ? rim : edge;
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], i) => { if (way.reach(x + dx, y + dy, home) !== r) line.moveTo(...c[i]), line.lineTo(...c[(i + 1) % 4]); });
  });
  (ctx.fillStyle = `${GREEN}48`), ctx.fill(here);
  (ctx.fillStyle = `${AMBER}58`), ctx.fill(ends);
  ctx.lineWidth = 1.5 * dpr;
  (ctx.strokeStyle = `${AMBER}b0`), ctx.stroke(edge);
  (ctx.strokeStyle = `${GREEN}b0`), ctx.stroke(rim);

  // How much room things take on the ground, as in the game (fitsFeet).
  if (s >= 0.4) {
    let lines = known.get(way)?.get(home);
    if (!lines) known.set(way, (known.get(way) ?? new Map()).set(home, (lines = linesOf(l, home ? l.things.filter((o) => o.kind === 'lantern' || o.kind === 'campfire' || o.kind === 'chest') : way.solid))));
    const all = linesIn(lines, part, (x, y, z) => at(x / TILE, y / TILE, z / STEP));
    (ctx.lineWidth = 1.5 * dpr), (ctx.fillStyle = `${DARK}a0`), ctx.fill(all), (ctx.strokeStyle = '#ffffff90'), ctx.stroke(all);
  }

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
    for (const p of spots) face(red, corners(p.x, p.y));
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
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** What is wrong with the level, with a button where it can be shown. `data-show` is its place in `findings`. */
export const findingsList = (way: Way) => way.findings.map((f, i) => (f.stops.length ? `<li><button data-show="${i}"><span>${esc(f.text)}</span><b>Show</b></button></li>` : `<li>${esc(f.text)}</li>`)).join('');
