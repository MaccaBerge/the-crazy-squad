// Several things on one picture at once, in the asset library: the shapes that block, the lights and the effects. Which of
// them a square goes round, and moving, copying and removing them together. No screen, so it has tests.

import type { Card } from '../library/card';
import { MOST, shapesOf, solidFields, type Effect, type Glow } from '../library/extras';
import { boundsIn, FAR, frameOf, outlineOf, type Solid } from '../library/shapes';
import { REACH, type Mask } from '../library/mask';
import { cornersOf, PICTURE, shifted } from './shapeTool';

export const KINDS = ['solid', 'mask', 'lights', 'effects'] as const;
export type Kind = (typeof KINDS)[number];
/** One of them: its kind, and which one of that kind. */
export type Item = `${Kind}:${number}`;
export type Choice = ReadonlySet<Item>;
type P = readonly [number, number];
type D = Partial<Card>;
interface All { solid: readonly Solid[]; mask: readonly Mask[]; lights: readonly Glow[]; effects: readonly Effect[] }

export const allIn = (d: D): All => ({ solid: Array.isArray(d.blocks) || Array.isArray(d.solid) ? shapesOf({ blocks: d.blocks ?? [0, 0], solid: d.solid }) : [], mask: Array.isArray(d.mask) ? d.mask : [], lights: Array.isArray(d.lights) ? d.lights : [], effects: Array.isArray(d.effects) ? d.effects : [] });
export const itemsIn = (d: D): Item[] => { const all = allIn(d); return KINDS.flatMap((k) => all[k].map((_, i): Item => `${k}:${i}`)); };
/** Everything that is all inside the square between two places on the picture, in px. */
export function caught(d: D, foot: P, from: P, to: P): Item[] {
  const all = allIn(d), [l, r] = [from[0], to[0]].sort((a, b) => a - b), [t, b] = [from[1], to[1]].sort((a, b) => a - b), inside = ([x, y]: P) => x >= l && x <= r && y >= t && y <= b;
  return itemsIn(d).filter((item) => {
    const [k, i] = item.split(':') as [Kind, string];
    return k === 'solid' ? outlineOf(all.solid[+i]).every(([x, y]) => inside([foot[0] + (x - y) * 16, foot[1] + (x + y) * 8])) : k === 'mask' ? outlineOf(all.mask[+i].shape).every(inside) : inside(all[k][+i].at);
  });
}

/** The fields that say so. */
const fields = (all: All, was: D): D => ({
  ...solidFields(all.solid), ...(all.solid.length ? { lies: false } : was.cover ? { cover: false } : {}),
  mask: all.mask.length ? [...all.mask] : undefined, lights: all.lights.length ? [...all.lights] : undefined, effects: all.effects.length ? [...all.effects] : undefined,
});
const between = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
/** Moves these by so many px on the picture. They stop together, so they stay as they are to each other. */
function shift(all: All, on: Choice, [dx, dy]: P, [w, h]: P): All {
  const spots = [...all.lights.filter((_, i) => on.has(`lights:${i}`)), ...all.effects.filter((_, i) => on.has(`effects:${i}`))].map((g) => g.at), shapes = all.solid.filter((_, i) => on.has(`solid:${i}`)), flat = all.mask.filter((_, i) => on.has(`mask:${i}`)).map((m) => m.shape);
  if (spots.length) { const [l, t, r, b] = boundsIn(spots); (dx = between(Math.round(dx), -l, w - 1 - r)), (dy = between(Math.round(dy), -t, h - 1 - b)); }
  if (flat.length) { const [l, t, r, b] = boundsIn(flat.flatMap((s): P[] => ('points' in s ? s.points.map(([x, y]) => [x, y] as const) : cornersOf(frameOf(s))))); (dx = between(Math.round(dx), REACH[0] - l, REACH[1] - r)), (dy = between(Math.round(dy), REACH[0] - t, REACH[1] - b)); }
  let by: P = [(dy + dx / 2) / 16, (dy - dx / 2) / 16];
  if (shapes.length) {
    // `shifted` measures a drawn shape by its points, so this does too.
    const [l, t, r, b] = boundsIn(shapes.flatMap((s): P[] => ('points' in s ? s.points.map(([x, y]) => [x, y] as const) : cornersOf(frameOf(s)))));
    by = [between(by[0], -FAR - l, FAR - r), between(by[1], -FAR - t, FAR - b)];
    if (spots.length || flat.length) (dx = Math.round((by[0] - by[1]) * 16)), (dy = Math.round((by[0] + by[1]) * 8));
  }
  const at = <T extends { at: [number, number] }>(g: T): T => ({ ...g, at: [between(g.at[0] + dx, 0, w - 1), between(g.at[1] + dy, 0, h - 1)] });
  return { solid: all.solid.map((s, i) => (on.has(`solid:${i}`) ? shifted(s, by, 0.01) : s)), mask: all.mask.map((m, i) => (on.has(`mask:${i}`) ? { ...m, shape: shifted(m.shape, [dx, dy], undefined, PICTURE) } : m)), lights: all.lights.map((g, i) => (on.has(`lights:${i}`) ? at(g) : g)), effects: all.effects.map((g, i) => (on.has(`effects:${i}`) ? at(g) : g)) };
}
export const moveAll = (d: D, on: Choice, by: P, frame: P): D => fields(shift(allIn(d), on, by, frame), d);
export function removeAll(d: D, on: Choice): D {
  const all = allIn(d), left = <T,>(k: Kind, list: readonly T[]) => list.filter((_, i) => !on.has(`${k}:${i}`));
  return fields({ solid: left('solid', all.solid), mask: left('mask', all.mask), lights: left('lights', all.lights), effects: left('effects', all.effects) }, d);
}
/** Copies of these, a little beside them unless it says where. As many as there is room for in the lists. */
export function copyAll(d: D, on: Choice, frame: P, by: P = [6, 4]): { change: D; on: Set<Item>; left: number } {
  const all = allIn(d), next = { solid: [...all.solid], mask: [...all.mask], lights: [...all.lights], effects: [...all.effects] }, made = new Set<Item>();
  let left = 0;
  for (const k of KINDS) all[k].forEach((o, i) => { if (!on.has(`${k}:${i}`)) return; if (next[k].length >= MOST[k]) return void left++; made.add(`${k}:${next[k].length}`), (next[k] as unknown[]).push(structuredClone(o)); });
  return { change: fields(shift(next, made, by, frame), d), on: made, left };
}
/** Some of them, to put on another picture, and where the foot was. */
export interface Clip extends All { foot: P }
export function liftAll(d: D, on: Choice, foot: P): Clip {
  const all = allIn(d), of = <T,>(k: Kind, list: readonly T[]) => structuredClone(list.filter((_, i) => on.has(`${k}:${i}`)));
  return { solid: of('solid', all.solid), mask: of('mask', all.mask), lights: of('lights', all.lights), effects: of('effects', all.effects), foot: [...foot] };
}
/** Puts them on this picture, as far from its foot as they were from the other. A little beside, where the same is there already. */
export function layAll(d: D, clip: Clip, foot: P, frame: P): { change: D; on: Set<Item>; left: number } {
  const all = allIn(d), next = { solid: [...all.solid], mask: [...all.mask], lights: [...all.lights], effects: [...all.effects] }, made = new Set<Item>(), seen = new Set(KINDS.flatMap((k) => all[k].map((o) => JSON.stringify(o))));
  let left = 0, same = false;
  const put = (o: Solid | Mask | Glow | Effect) => (!Array.isArray(o) && 'as' in o ? { ...o, shape: shifted(o.shape, [foot[0] - clip.foot[0], foot[1] - clip.foot[1]], undefined, PICTURE) } : !Array.isArray(o) && 'at' in o ? { ...o, at: [between(Math.round(o.at[0] - clip.foot[0] + foot[0]), 0, frame[0] - 1), between(Math.round(o.at[1] - clip.foot[1] + foot[1]), 0, frame[1] - 1)] } : structuredClone(o));
  for (const k of KINDS) for (const o of clip[k]) { if (next[k].length >= MOST[k]) { left++; continue; } const now = put(o); same ||= seen.has(JSON.stringify(now)); made.add(`${k}:${next[k].length}`), (next[k] as unknown[]).push(now); }
  return { change: fields(same ? shift(next, made, [6, 4], frame) : next, d), on: made, left };
}
/** What is in it, as if it was chosen. */
export const inClip = (c: Clip): Choice => new Set(KINDS.flatMap((k) => c[k].map((_, i): Item => `${k}:${i}`)));
/** "2 shapes and 1 light". */
export function saying(on: Choice): string {
  const names = { solid: 'shape', mask: 'mask', lights: 'light', effects: 'effect' }, parts = KINDS.flatMap((k) => { const n = [...on].filter((i) => i.startsWith(k)).length; return n ? [`${n} ${names[k]}${n > 1 ? 's' : ''}`] : []; });
  return parts.join(', ').replace(/, ([^,]*)$/, ' and $1');
}
