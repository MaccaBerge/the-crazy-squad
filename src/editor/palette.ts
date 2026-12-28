// What Build and Nature can place, when there is more than a page of it: search, kinds, and what was used lately.

import { isLib } from '../library/card';
import { isLight } from '../world/lighting';
import type { Look } from '../world/levelFile';
import { flora } from '../world/painterly/pack';
import { isClimb, type Placeable } from './edit';
import { entries, find } from './find';
import { CATALOGUE, homeOf, offered, placeables, type Mode } from './tools';

/** More than this, and a list gets a search field and kinds. */
export const LONG = 20;
const LATELY = 4, KEY = 'crazy-squad/editor-lately';
export const CHIPS = { single: ['All', 'Trees', 'Bushes', 'Rocks', 'Small'], build: ['All', 'Lamps', 'Props', 'Buildings', 'Ways'] } as const;
export type Chip = (typeof CHIPS)[keyof typeof CHIPS][number];

const words = (k: Placeable) => (isLib(k) ? `${CATALOGUE[k].name} ${flora(k).card!.words.join(' ')}`.toLowerCase() : '');
/** The kinds a thing is found under. A gatehouse is a building and a way through. */
export function chipsOf(k: Placeable): Chip[] {
  const { category } = CATALOGUE[k];
  if (homeOf(k) === 'single') return category === 'Plants' ? [] : [category as Chip];
  const lamp = isLight(k) || (isLib(k) && !!flora(k).card!.lights?.length && category !== 'Buildings') || /\b(lamp|lantern|light|torch|candles?|campfire|brazier|beacon)\b/.test(words(k));
  const way = isClimb(k) || k === 'bridge' || /\b(arch|archway|bridge|stairs|steps|ramp|gate|gatehouse|entrance|pier|door|doorway)\b/.test(words(k));
  return [...(lamp ? ['Lamps' as const] : []), ...(category === 'Buildings' || k === 'cabin' ? ['Buildings' as const] : category === 'Props' && !lamp ? ['Props' as const] : []), ...(way ? ['Ways' as const] : [])];
}

/** Everything a tool can place here. */
export const allOf = (mode: Mode, indoors: boolean, look: Look) => placeables().filter((k) => homeOf(k) === mode && offered(k, indoors, look));
/** What shows: of one kind, or found by general words among all of them. */
export function shown(all: Placeable[], mode: Mode, look: Look, chip: Chip, query: string): Placeable[] {
  const q = query.trim().toLowerCase();
  if (q) {
    const hits = find(q, entries(look, false)).flatMap(({ to }) => (to.thing && homeOf(to.thing) === mode ? [to.thing] : []));
    const kind = q.length > 2 ? CHIPS[mode as keyof typeof CHIPS].slice(1).find((c) => c.toLowerCase().startsWith(q)) : undefined; // "lamp" also finds the brazier
    return [...new Set([...hits, ...(kind ? all.filter((k) => chipsOf(k).includes(kind)) : [])])].filter((k) => all.includes(k));
  }
  return chip === 'All' ? all : all.filter((k) => chipsOf(k).includes(chip));
}

/** What was placed last, the newest first, of every tool. */
export function readLately(): string[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter((k) => typeof k === 'string') : []; } catch { return []; } }
export function used(lately: readonly string[], k: string): string[] { return [k, ...lately.filter((o) => o !== k)].slice(0, 24); }
export const keepLately = (l: readonly string[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* not worth stopping for */ } };
export const latelyOf = (lately: readonly string[], all: Placeable[]) => lately.flatMap((k) => all.filter((o) => o === k)).slice(0, LATELY);
