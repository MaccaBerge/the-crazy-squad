// A closer look at a level than way.ts takes: bridges and stairs that lead nowhere, dogs that can't get out, places cut
// off, plants where none can stand, and what a look has no art for. In words for whoever builds, each with its place.

import { IsoNavigation } from '../ai/isoNavigation';
import type { Vec } from '../movement';
import { TILE } from './constants';
import { isHole, surfaceZ, tileAt, type IsoGrid, type Trunk } from './iso';
import { isDog, walls, type Level, type Thing } from './levelFile';
import { isLight, lampNumbers } from './lighting';
import { isAir } from './painterly/air';
import { glowsOf } from './painterly/glow';
import { CELLS } from './painterly/lampMap';
import { flora, floats, isFlora, isSolidFlora, isUnknown, MISSING } from './painterly/pack';
import { placed, touched } from './painterly/place';
import { bridgeRunsNorth, findFalls } from './tileLook';
import { waterAt } from './painterly/river';
import { finish, type Slices } from '../slices';
import { feetOf, standsInTheWay, type Finding, type Spot, type Way, type Why } from './way';

const dry = (g: IsoGrid, x: number, y: number) => { const t = tileAt(g, x, y); return t && !t.water && t.ground !== 'bridge' && !isHole(t) && !t.gate ? t : undefined; };

/** Bridges that don't have land on their own height at both ends. */
export function brokenBridges(g: IsoGrid): Spot[] {
  const out: Spot[] = [], is = (x: number, y: number) => tileAt(g, x, y)?.ground === 'bridge';
  const leads = (x: number, y: number, dx: number, dy: number) => {
    const h = tileAt(g, x, y)!.h, end = (s: number) => { let i = x, j = y; while (is(i, j) && tileAt(g, i, j)!.h === h) (i += s * dx), (j += s * dy); return dry(g, i, j)?.h === h; };
    return end(1) && end(-1);
  };
  g.tiles.forEach((t, i) => {
    const x = i % g.w, y = Math.floor(i / g.w);
    if (t.ground !== 'bridge' || leads(x, y, 1, 0) || leads(x, y, 0, 1)) return;
    // Part of a wide or bent bridge is fine as long as the squad gets on to a part that leads across.
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => is(x + dx, y + dy) && tileAt(g, x + dx, y + dy)!.h === t.h && (leads(x + dx, y + dy, 1, 0) || leads(x + dx, y + dy, 0, 1)))) out.push({ x, y });
  });
  return out;
}
/** Stairs whose foot or head has no land to step on to. */
export function brokenStairs(g: IsoGrid): Spot[] {
  return g.tiles.flatMap((t, i) => {
    if (!t.ramp) return [];
    const x = i % g.w, y = Math.floor(i / g.w), [dx, dy] = t.ramp === 'N' ? [0, -1] : [-1, 0], up = tileAt(g, x + dx, y + dy), down = tileAt(g, x - dx, y - dy);
    const head = up && !up.water && !isHole(up) && (up.ramp ? up.ramp === t.ramp && up.h === t.h + 1 : up.h === t.h + 1), foot = down && !down.water && !isHole(down) && (down.ramp ? down.ramp === t.ramp && down.h === t.h - 1 : down.h === t.h);
    return head && foot ? [] : [{ x, y }];
  });
}
/** Everything solid that stands in a level, as the game knows it. */
export const trunksIn = (l: Level): Trunk[] => l.things.filter(standsInTheWay).flatMap((t) => feetOf(t).map((p) => ({ ...p, z: surfaceZ(l.grid, p.x, p.y), ...(isFlora(t.kind) ? { height: flora(t.kind).height } : t.kind === 'cabin' ? { height: 48 } : {}) })));

/** `path` is empty when there is no way to the squad. `far`: it stands still until the squad comes nearer. */
export interface DogRoute { dog: Thing; path: Vec[]; far?: boolean }
const ASLEEP = 60; // tiles
/** The way each dog would run to the squad's start, by the game's own path finding: one search from the start finds them all.
 * `frozen`: ice paths the squad can freeze (Way), which a dog runs over once they have. */
export const dogRoutes = (l: Level, frozen: readonly Thing[] = []): DogRoute[] => finish(dogRouteSteps(l, frozen));
export function* dogRouteSteps(l: Level, frozen: readonly Thing[]): Slices<DogRoute[]> {
  const start = l.things.find((t) => t.kind === 'start'), dogs = l.things.filter((t) => isDog(t.kind)), mid = (t: Thing) => ({ x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE });
  const out: DogRoute[] = [];
  if (!start || !dogs.length) return out;
  const grid = walls(l);
  for (const t of frozen) tileAt(grid, t.x, t.y)!.water = false;
  const nav = new IsoNavigation(grid, trunksIn(l)), b = mid(start), flood = nav.flood(b);
  for (const dog of dogs) {
    yield;
    const a = mid(dog), far = Math.hypot(dog.x - start.x, dog.y - start.y) > ASLEEP;
    let path = [a, b];
    if (!nav.clear(a, b)) {
      let there: boolean | undefined;
      while ((there = nav.reached(flood, a, 1000)) === undefined) yield;
      path = there ? [a, ...nav.wayFrom(flood, a)] : [];
    }
    out.push({ dog, path, ...(far ? { far } : {}) });
  }
  return out;
}

const LAMPS_AT_ONCE = 400, ZONES_AT_ONCE = 24, VIEW = { w: 650, h: 450 }; // so many lamps were measured to run smoothly (docs/painterly-twilight.md), stage.ts draws so many zones; a wide window in level px
/** The most of these that are on screen together. */
function crowd(things: Thing[]): Thing[] {
  const at = (t: Thing) => ({ x: (t.x - t.y) * TILE, y: (t.x + t.y) * TILE / 2 });
  const cells = new Map<number, Thing[]>(), cell = (x: number, y: number) => Math.floor(y / VIEW.h) * 65536 + Math.floor(x / VIEW.w);
  for (const t of things) { const p = at(t), k = cell(p.x, p.y), on = cells.get(k); if (on) on.push(t); else cells.set(k, [t]); }
  const seen = (t: Thing) => { const p = at(t), is = (o: Thing) => { const q = at(o); return q.x >= p.x - 1 && q.x < p.x + VIEW.w && Math.abs(q.y - p.y) < VIEW.h / 2; }; return { is, near: [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((x) => cells.get(cell(p.x + x * VIEW.w, p.y + y * VIEW.h)) ?? [])) }; };
  let most = 0, best: Thing | undefined;
  for (const t of things) { const { is, near } = seen(t), n = near.length > most ? near.filter(is).length : 0; if (n > most) (most = n), (best = t); }
  return best ? things.filter(seen(best).is) : [];
}

/** The lamp whose foot most lamps reach, and how many they are. */
function brightest(lamps: readonly { t: Thing; reach: number }[]): [Thing | undefined, number] {
  const all = lamps.map(({ t, reach }) => ({ t, reach, x: (t.x - t.y) * TILE, y: (t.x + t.y) * TILE })), widest = all.reduce((n, l) => Math.max(n, l.reach), 1), cells = new Map<number, typeof all>(), cell = (x: number, y: number) => Math.floor(y / widest) * 65536 + Math.floor(x / widest);
  for (const l of all) { const k = cell(l.x, l.y), on = cells.get(k); if (on) on.push(l); else cells.set(k, [l]); }
  let best: Thing | undefined, most = 0;
  for (const { t, x, y } of all) {
    const near = [-1, 0, 1].flatMap((j) => [-1, 0, 1].flatMap((i) => cells.get(cell(x + i * widest, y + j * widest)) ?? []));
    const n = near.length > most ? near.filter((l) => Math.hypot(l.x - x, l.y - y) < l.reach).length : 0;
    if (n > most) (most = n), (best = t);
  }
  return [best, most];
}

/** What else is worth a look, most serious first. `routes`: worked out already. */
export const closerLook = (l: Level, way: Way, routes: DogRoute[]): Finding[] => finish(closerSteps(l, way, routes));
export function* closerSteps(l: Level, way: Way, routes: DogRoute[]): Slices<Finding[]> {
  const { grid: g, things } = l, out: Finding[] = [], painterly = l.look === 'painterly';
  const tell = (text: string, why: Why, spots: Spot[]) => { if (spots.length) out.push({ text, stops: spots.slice(0, 40).map((s) => ({ why, spots: [s] })) }); };
  const spot = ({ x, y }: Spot): Spot => ({ x, y }), many = (n: number, one: string, more: string) => (n === 1 ? one : more.replace('#', String(n)));
  const bridges = brokenBridges(g), stairs = brokenStairs(g), stuck = routes.filter((r) => !r.path.length && !(r.far && way.reach(r.dog.x, r.dog.y) !== 'closed')).map((r) => r.dog);
  yield;
  tell(many(bridges.length, 'A bridge has no land at one of its ends.', 'Bridges have no land at one of their ends (# tiles).'), 'bridge', bridges);
  tell(many(stairs.length, 'Stairs lead nowhere.', '# stairs lead nowhere.'), 'stairs', stairs);
  tell(many(stuck.length, "A dog can't get to the squad's start.", "# dogs can't get to the squad's start."), 'stuck', stuck.map(spot));
  // Land the squad could walk on, but never reaches: each place once. Behind trees it is forest that was meant to be thick, as
  // beside a trail, and so is land with trunks all over it, on a bank or past a stream. What the squad should get to in there is asked for by itself: treats, checkpoints, the exit and dogs.
  const seen = new Set<number>(), cut: Spot[] = [], trunks = new Set(things.filter((t) => isSolidFlora(t.kind)).map((t) => t.y * g.w + t.x));
  g.tiles.forEach((_, i) => {
    if (seen.has(i) || way.reach(i % g.w, Math.floor(i / g.w)) !== 'ends') return;
    const place = [i];
    seen.add(i);
    for (const k of place) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = k % g.w + dx, y = Math.floor(k / g.w) + dy, n = y * g.w + x; if (tileAt(g, x, y) && !seen.has(n) && way.reach(x, y) === 'ends') seen.add(n), place.push(n); }
    const k = place[place.length >> 1];
    if (place.length >= 12 && !way.behindTrees(k % g.w, Math.floor(k / g.w)) && new Set(place.flatMap((n) => [n - 1, n + 1, n - g.w, n + g.w].filter((to) => trunks.has(to)))).size * 7 < place.length) cut.push({ x: k % g.w, y: Math.floor(k / g.w) });
  });
  tell(many(cut.length, "There is a place the squad can't reach.", "There are # places the squad can't reach."), 'cut', cut);
  yield;
  if (!painterly) return out;
  const plants = things.filter((t) => isFlora(t.kind)), lost = plants.filter((t) => { const u = tileAt(g, t.x, t.y)!; return floats(t.kind) ? !u.water : u.water || u.ramp || u.ground === 'bridge' || isHole(u); });
  const astray = new Set(lost), strange = plants.filter((t) => isUnknown(t.kind)), names = [...new Set(strange.map((t) => `“${t.kind.slice(4)}”`))].join(', ');
  tell(many(strange.length, `Something from the art library is missing in this version: ${names}.`, `# things from the art library are missing in this version: ${names}.`), 'art', strange.map(spot));
  tell(many(lost.length, 'Something stands in water or on stairs, or a boat on land.', '# things stand in water or on stairs, or are boats on land.'), 'plant', lost.map(spot));
  const busy = new Set(things.filter((t) => t.kind === 'start' || t.kind === 'exit' || t.kind === 'checkpoint' || isDog(t.kind)).map((t) => t.y * g.w + t.x));
  g.tiles.forEach((t, i) => { if (t.ramp || t.ground === 'bridge') busy.add(i); });
  yield;
  const onTop = plants.filter((t) => isFlora(t.kind) && isSolidFlora(t.kind) && touched(placed(flora(t.kind), t).blockers).some((c) => busy.has(c.y * g.w + c.x)) && !astray.has(t));
  tell(many(onTop.length, 'A trunk or a boulder crowds a start, an exit, a dog, stairs or a bridge.', '# trunks or boulders crowd a start, an exit, a dog, stairs or a bridge.'), 'plant', onTop.map(spot));
  const lamps = things.flatMap((t) => (isLight(t.kind) ? [{ t, reach: lampNumbers({ kind: t.kind, look: t.lamp }).reach }] : isFlora(t.kind) ? glowsOf(flora(t.kind)).map(({ reach }) => ({ t, reach })) : []));
  const lit = crowd(lamps.map((l) => l.t)), air = crowd(things.filter((t) => isAir(t.kind) && t.kind !== 'air-flies')), [spotted, meet] = brightest(lamps);
  if (lit.length > LAMPS_AT_ONCE) tell(`${lit.length} lamps can be on screen together. All of them are lit, but above ${LAMPS_AT_ONCE} the game may run less smoothly.`, 'crowd', [spot(lit[0])]);
  if (meet > CELLS.most) tell(`${meet} lamps light the same spot. Only the strongest ${CELLS.most} show there.`, 'crowd', [spot(spotted!)]);
  if (air.length > ZONES_AT_ONCE) tell(`${air.length} light and mist spots can be on screen together. Only the nearest ${ZONES_AT_ONCE} are drawn.`, 'crowd', [spot(air[0])]);
  for (const [text, bad] of [[MISSING.tall, g.tiles.findIndex((t) => t.tall)], [MISSING.snow, g.tiles.findIndex((t) => t.snow)]] as const) if (bad >= 0) tell(text, 'art', [{ x: bad % g.w, y: Math.floor(bad / g.w) }]);
  const cabin = things.find((t) => t.kind === 'cabin');
  if (cabin) tell(MISSING.cabin, 'art', [spot(cabin)]);
  return out;
}
/** Where a Painterly level shows a picture turned round or put together, until there is one of its own. Not a fault of the level. */
export function madeDo(g: IsoGrid): { banks: number; falls: number; bridges: number; stairs: number } {
  let banks = 0, bridges = 0, stairs = 0;
  g.tiles.forEach((t, i) => {
    const x = i % g.w, y = Math.floor(i / g.w);
    if (t.water && waterAt(g, x, y).joined) banks++;
    if (t.ground === 'bridge' && bridgeRunsNorth(g, x, y)) bridges++;
    if (t.ramp === 'N') stairs++;
  });
  return { banks, falls: findFalls(g).filter((f) => f.east).length, bridges, stairs };
}
