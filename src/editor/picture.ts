// The level as a list of pictures, back to front. Which picture goes where, and in what order, follows IsoView in the
// game: the same sheets, the same tile looks (tileLook.ts), the same draw-order number (sortKey). lightPreview.ts lights it.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { isHole, project, sortKey, STEP, surfaceZ, tileAt, worldToScreenDir } from '../world/iso';
import { cabinSlices } from '../world/cabin';
import { cornerOf, spotOf } from '../world/offGrid';
import { DEFAULT_PLANT, readPlant, type PlantLook } from '../world/plants';
import { footprint, isDog, isPlant, type Level, type Thing } from '../world/levelFile';
import { FLAMES, LIGHT_ART } from '../world/lightArt';
import { disguise, isBlock, isSecret, riseOf } from '../world/secrets';
import { isLight } from '../world/lighting';
import { riverGlint } from '../world/river';
import { rootsOn } from '../world/tallGrass';
import { bridgeRunsNorth, findFalls, pathFrame, tileTop } from '../world/tileLook';
import { footPlants, isTree, plantFit, standsAt, tuftAt, wildArt, type ValleyArt } from '../world/valleyNature';
import type { Art, Cut } from './art';
import { wildPlants } from './grow';
import { GATE_FOOT } from './storyArt';
import { furnitureItems, shellItems } from './roomArt';
import { isFurniture } from '../world/rooms';
import { dressOf } from '../world/snowDress';
import { inOrder, landItems, painterlyThing } from './painterlyPicture';
import type { Layer } from '../library/mask';
import type { Room } from '../world/painterly/within';
import type { Flora } from '../world/painterly/pack';
import { twilightGround } from './twilightArt';
import { groundSnow, snowSample, snowy, type Use } from './snowArt';

export interface Item {
  cut: Cut;
  x: number; // projected world px of its anchor
  y: number;
  ox: number; // the anchor inside the picture, in picture px
  oy: number;
  scale: number;
  depth: number;
  flip?: boolean;
  turn?: number; // degrees round its anchor, with the clock
  upsideDown?: boolean;
  alpha?: number;
  thing?: Thing; // what it belongs to
  frame?: (tick: number) => Cut; // moving water
  land?: boolean; // a piece of the land. In Painterly Twilight the graphics card draws it by itself
  // Painterly Twilight only (painterlyPicture.ts):
  plant?: Flora;
  root?: Vec; // its foot in the level
  from?: number; // px into its picture, when it is one of several columns of it
  layer?: Layer; // only the part of it that is over or under the squad, or the rest
  down?: number; // px: how much nearer the ground under that column is
  z?: number; // how high the ground is that it stands on
  casts?: boolean; // a shadow
  room?: Room; // the ground it takes up, when one can walk into it
  mark?: boolean; // only there for whoever builds
}

// Flat level-0 ground lies under everything that is sorted, as in the game.
const GROUND = -4e6, GLINT = -3e6, SNOW = -2.5e6, DECK = -2e6, DECK_SNOW = -1.5e6, TUFT = -1e6;
const mid = (n: number) => (n + 0.5) * TILE;

/** A piece of terrain: 64 px wide art at half size, hung from its top corner. */
const tilePiece = (cut: Cut, p: Vec, depth: number, flip = false): Item => ({ cut, ...p, ox: cut.w / 2, oy: 0, scale: 0.5, depth, flip, land: true });

function terrain(l: Level, art: Art, use: Use): Item[] {
  const g = l.grid, items: Item[] = [], falls = findFalls(g), snow = groundSnow(g, l.look, art, use), own = l.look === 'twilight' ? twilightGround(g, art, use) : undefined;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (isHole(tileAt(g, x, y))) continue;
    const t = tileAt(g, x, y)!, z = t.h * STEP, flat = !t.h, cx = mid(x), cy = mid(y);
    const cap = flat ? GROUND : sortKey(cx, cy, z - STEP), at = (h: number) => project(x * TILE, y * TILE, h);
    if (t.ramp) items.push(tilePiece(snowy(art.ledge(t.ramp === 'W' ? 5 : 4, l.look), 'ledge', t.snow), at(z + STEP), sortKey(cx, cy, z)));
    else {
      const top = tileTop(g, x, y), p = at(z);
      if (top.sheet === 'banks') items.push(tilePiece(art.banks(l.look, top.frame), p, cap));
      if (top.sheet === 'valley' && own) items.push(tilePiece(own(x, y), p, cap));
      else if (top.sheet === 'valley') items.push({ ...tilePiece(art.valley(l.look, top.frame), p, cap, top.flipX), upsideDown: top.flipY });
      if (t.water) {
        const { rapid, phase, flip } = riverGlint(falls, x, y), frame = (tick: number) => art.crossing((rapid ? 28 : 20) + ((rapid ? tick : tick >> 2) + phase) % 8, l.look);
        items.push({ ...tilePiece(frame(0), p, flat ? GLINT : cap + 0.01, flip), frame });
      }
      if (t.ground === 'bridge') {
        const north = bridgeRunsNorth(g, x, y), first = tileAt(g, north ? x : x - 1, north ? y - 1 : y)?.ground !== 'bridge';
        const part = (i: number, depth: number) => items.push(tilePiece(snowy(art.crossing(i, l.look), 'crossing', t.snow), { x: p.x, y: p.y - 16 }, depth, north));
        part(first ? 0 : 1, flat ? DECK : cap + 0.01);
        part(2, north ? sortKey(x * TILE - 0.1, cy, z) : sortKey(cx, y * TILE - 0.1, z));
        part(3, north ? sortKey((x + 1) * TILE, cy, z + 0.1) : sortKey(cx, (y + 1) * TILE, z + 0.1));
      }
      const lies = snow(x, y);
      if (lies) items.push(tilePiece(lies, p, t.ground === 'bridge' ? (flat ? DECK_SNOW : cap + 0.02) : flat ? SNOW : cap + 0.03));
      const tuft = tuftAt(g, x, y, l.wild, l.look === 'twilight');
      if (tuft) items.push({ ...tilePiece(art.tufts(tuft.frame, l.look), { x: p.x, y: p.y + 8 }, flat ? TUFT : cap + 0.5, tuft.flip), oy: 16 });
    }
    for (let k = 0; k < t.h; k++) {
      const south = (tileAt(g, x, y + 1)?.h ?? 0) <= k, east = (tileAt(g, x + 1, y)?.h ?? 0) <= k;
      if (!south && !east) continue;
      const face = snowy(art.ledge((pathFrame(g, x, y) >> 4) % 4, l.look), 'ledge', k === t.h - 1 ? t.snow : 0), half = { ...face, x: face.x + (south ? 0 : 32), w: south && east ? 64 : 32 };
      items.push({ ...tilePiece(half, at((k + 1) * STEP), sortKey(cx, cy, k * STEP) + 0.02), ox: south ? 32 : 0 });
    }
  }
  falls.forEach((f, i) => {
    const k = f.k ?? 0, frame = (tick: number) => art.crossing(4 + (i % 2) * 8 + tick % 8, l.look);
    items.push({ ...tilePiece(frame(0), project(f.x * TILE, f.y * TILE, (k + 1) * STEP), sortKey(mid(f.x), mid(f.y), k * STEP + 0.5), f.east), frame });
  });
  return items;
}

function plant(l: Level, art: Art, kind: ValleyArt, tx: number, ty: number, flip: boolean, look: Readonly<PlantLook>, thing?: Thing): Item[] {
  const off = standsAt(kind, look), x = mid(tx) + off.x, y = mid(ty) + off.y, z = surfaceZ(l.grid, x, y), p = project(x, y, z), depth = sortKey(x, y, z), dusk = l.look === 'twilight', fit = plantFit(kind, tx, ty, look.size, dusk), k = look.size / 100;
  const snow = tileAt(l.grid, tx, ty)!.snow, cut = snowy(art.plant(kind, look.colour, l.look), dressOf(kind), snow), shade = art.contact[['granite', 'boulder', 'stump', 'snag'].includes(kind) ? 21 : isTree(kind) ? 36 : 15];
  return [
    { cut: shade, ...p, ox: shade.w / 2, oy: shade.h / 2, scale: 0.5 * k, depth: depth - 0.08, alpha: 0.35, thing },
    { cut, ...p, ox: cut.w / 2, oy: cut.h * fit.originY, scale: fit.scale, depth, flip, thing },
    ...footPlants(l.grid, kind, tx, ty, k, dusk, off).map((f): Item => {
      const foot = f.flowers ? 'heather' : 'fern', c = snowy(art.thing[foot], foot, snow);
      return { cut: c, x: Math.round(p.x + f.dx), y: Math.round(p.y + f.dy), ox: c.w / 2, oy: c.h * 0.83, scale: f.scale, depth: sortKey(f.x, f.y, z + 0.02), flip: f.dx < 0, thing };
    }),
  ];
}

/** A cracked wall or a false cliff, as secretsView.ts builds it in the game. */
function block(l: Level, art: Art, t: Thing): Item[] {
  const { h, snow } = tileAt(l.grid, t.x, t.y)!, top = h + riseOf(l.grid, l.things, t), items: Item[] = [];
  for (let k = h; k < top; k++) {
    const p = project(t.x * TILE, t.y * TILE, (k + 1) * STEP), depth = sortKey(mid(t.x), mid(t.y), k * STEP) + 0.04, cap = k === top - 1;
    const add = (cut: Cut, up: number) => items.push({ ...tilePiece(cut, p, depth + up), thing: t });
    if (cap) add(art.valley(l.look, 0), 0);
    if (cap && snow) { const white = snowSample(snow); if (white) add(white, 0.001); }
    add(snowy(art.ledge((t.x * 3 + t.y * 5 + k) % 4, l.look), 'ledge', cap ? snow : 0), 0.002);
    if (t.kind === 'wall') add(art.cracks, 0.003);
  }
  return items;
}

/** Which of the eight ways it is drawn, for the degrees it looks to in the level. */
export function dogWay(look = 0): number {
  const s = worldToScreenDir({ x: Math.cos((look * Math.PI) / 180), y: Math.sin((look * Math.PI) / 180) });
  return (Math.round(Math.atan2(s.y, s.x) / (Math.PI / 4)) + 8) % 8;
}
/** Everything drawn for one thing. */
export function thingItems(l: Level, art: Art, t: Thing): Item[] {
  if (isFurniture(t.kind)) return furnitureItems(art, t);
  const own = l.look === 'painterly' ? painterlyThing(l, art, t) : undefined;
  if (own) return own;
  if (isPlant(t.kind)) return plant(l, art, t.kind, t.x, t.y, !!t.flip, readPlant(t.plant), t);
  if (isBlock(t)) return block(l, art, t);
  const as = disguise(t);
  if (as && as !== 'rock') return plant(l, art, as, t.x, t.y, !!t.flip, DEFAULT_PLANT, t);
  const cut = t.kind === 'cabin' ? snowy(art.thing.cabin, 'cabin', tileAt(l.grid, t.x + 1, t.y + 1)?.snow) : isDog(t.kind) && t.dog?.cone ? art.dog(t.kind, dogWay(t.dog.look)) : art.thing[t.kind];
  if (t.kind === 'cabin') {
    // Cut into upright slices, each sorted by the wall tile behind it, so things beside the cabin sort right.
    const c = cornerOf(t), x = (c.x + 3) * TILE, y = (c.y + 3) * TILE, z = surfaceZ(l.grid, x - 1, y - 1), p = project(x, y, z);
    return cabinSlices(c).map(({ from, to, x: sx, y: sy }) => ({ cut: { ...cut, x: cut.x + from, w: to - from }, ...p, ox: 114 - from, oy: 184, scale: 3 * TILE / 84, depth: sortKey(sx, sy, z), thing: t }));
  }
  const { x, y } = spotOf(t), z = surfaceZ(l.grid, x, y), p = project(x, y, z), depth = sortKey(x, y, z + 0.5);
  const base = { cut, ...p, ox: cut.w / 2, oy: cut.h, scale: 1, depth, thing: t };
  if (isLight(t.kind)) {
    const kind = t.kind, colour = t.lamp?.colour, foot = LIGHT_ART[kind], frame = (tick: number) => art.light(kind, 1 + (tick + t.x * 3 + t.y) % FLAMES, colour), whole = { ...base, ox: foot.x, oy: foot.y, scale: 0.5 };
    return [{ ...whole, cut: art.light(kind, 0) }, { ...whole, cut: frame(0), frame, depth: depth + 0.01 }];
  }
  if (t.kind === 'sunbeam') return [{ ...base, oy: 44, scale: 0.5 }];
  if (t.kind === 'chest') return [{ ...base, y: p.y + 4, scale: 0.5 }];
  if (t.kind === 'gate') return [{ ...base, ox: GATE_FOOT.x, oy: GATE_FOOT.y, flip: t.flip }];
  if (t.kind === 'crossing') return [{ ...base, oy: cut.h / 2, depth: l.grid.tiles[t.y * l.grid.w + t.x].h ? sortKey(x, y, z - STEP) + 0.05 : DECK }];
  if (t.kind === 'exit') return [{ ...base, oy: cut.h / 2, depth: depth - 0.1 }];
  if (t.kind === 'checkpoint') return [{ ...base, x: p.x + 7, ox: 0 }];
  if (t.kind !== 'start' && !isDog(t.kind)) return [base];
  const shade = art.contact[15];
  if (l.look === 'painterly') return [{ cut: art.painterly.contact, ...p, y: p.y - 2, ox: 9, oy: 3, scale: 1, depth: depth - 0.1, alpha: 0.4, thing: t, z }, { ...base, oy: 31, flip: t.flip, z, casts: true }];
  return [{ cut: shade, ...p, ox: 15, oy: shade.h / 2, scale: 0.4, depth: depth - 0.1, alpha: 0.6, thing: t }, { ...base, oy: 31, flip: t.flip }];
}

export function picture(l: Level, art: Art, use: Use = 'level'): Item[] {
  if (l.room) return [...shellItems(l, art), ...l.things.flatMap((t) => thingItems(l, art, t))].sort((a, b) => a.depth - b.depth);
  if (l.look === 'painterly') return inOrder([...landItems(l, art), ...l.things.flatMap((t) => thingItems(l, art, t))]);
  // Tall grass keeps out of the cabins; the game closes those tiles.
  const cabins = l.things.filter((t) => t.kind === 'cabin').flatMap(footprint), inside = (x: number, y: number) => cabins.some(([a, b]) => a === x && b === y);
  const tall = l.grid.tiles.flatMap((t, i) => (t.tall && !inside(i % l.grid.w, Math.floor(i / l.grid.w)) ? rootsOn(l.grid, i % l.grid.w, Math.floor(i / l.grid.w)) : [])).map((r): Item => {
    const cut = art.tall(r.variant, l.look), p = project(r.x, r.y, r.z);
    return { cut, x: Math.round(p.x), y: Math.round(p.y), ox: cut.w / 2, oy: cut.h, scale: 0.5, depth: sortKey(r.x, r.y, r.z + 0.5) };
  });
  return [
    ...terrain(l, art, use),
    ...tall,
    ...wildPlants(l).flatMap((p) => plant(l, art, wildArt(p.kind, l.look === 'twilight'), p.tx, p.ty, p.flip, readPlant(p.look))),
    ...l.things.flatMap((t) => thingItems(l, art, t)),
  ].sort((a, b) => a.depth - b.depth);
}

/** Draws the list. `squash`: how a thing is stretched while it lands. */
export function drawItems(ctx: CanvasRenderingContext2D, items: Item[], origin: Vec, scale: number, tick: number, squash: (t: Thing) => number) {
  const { width, height } = ctx.canvas;
  ctx.imageSmoothingEnabled = scale < 2;
  for (const i of items) {
    const k = i.scale * scale, w = i.cut.w * k, h = i.cut.h * k, X = origin.x + i.x * scale, Y = origin.y + i.y * scale;
    const far = i.turn ? w + h : 0;
    if (X + w + far < 0 || X - w - far > width || Y + h + far < 0 || Y - h - far > height) continue;
    const cut = i.frame?.(tick) ?? i.cut, s = i.thing ? squash(i.thing) : 1;
    ctx.globalAlpha = i.alpha ?? 1;
    if (i.flip || i.turn || i.upsideDown || s !== 1) {
      ctx.save();
      ctx.translate(X, Y);
      if (i.turn) ctx.rotate((i.turn * Math.PI) / 180);
      if (i.upsideDown) ctx.translate(0, h);
      ctx.scale(i.flip ? -1 : 1, i.upsideDown ? -1 : s);
      ctx.drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, -i.ox * k, -i.oy * k, w, h);
      ctx.restore();
    } else ctx.drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, Math.round(X - i.ox * k), Math.round(Y - i.oy * k), w, h);
  }
  ctx.globalAlpha = 1;
}
