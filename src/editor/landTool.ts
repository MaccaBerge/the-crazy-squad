// The Random tab of Land, without its screen: what is wished for, the area it is for, and the four ideas that are being made. An
// idea is a landscape by a number of its own (landscape.ts), and nothing in the level changes until one is used.

import type { Slices } from '../slices';
import type { Level } from '../world/levelFile';
import { LAND_KINDS, landscapeSteps, landSteps, LEAST, lookFor, roomIn, settleIn, type LandKind, type LandLook } from './landscape';
import { newBrush, type Brush } from './brushSize';
import type { LevelDoc } from './document';

export const IDEAS = 4;
export interface LandOptions {
  where: 'level' | 'area';
  less: boolean; // the brush takes away
  brush: Brush;
  cells: Set<number>; // the area, when it is not the whole level
  past: number[][]; // that area before each stroke
  look: LandLook; // its number is that of the first idea ever
  page: number; // which four are shown
  chosen?: number; // the idea that is tried on
  ready: Set<number>; // the ideas whose picture is there
  full: boolean; // too little of the level may change
}
/** `from`: a number to begin with, so that not every level gets the same ideas. */
export const startLand = (from: number): LandOptions => ({ where: 'level', less: false, brush: newBrush(5), cells: new Set(), past: [], look: lookFor('River valley', from), page: 0, ready: new Set(), full: false });
/** The area goes, and the idea that was tried on. */
export function letLandGo(o: LandOptions) { (o.cells = new Set()), (o.past = []), (o.chosen = undefined); }
/** The tab opens: a level that has no exit yet gets a start and an exit too. */
export const landFor = (o: LandOptions, l: Level) => { o.look = { ...o.look, ends: !l.things.some((t) => t.kind === 'exit') }; };

export const lookOf = (o: LandOptions, idea: number): LandLook => ({ ...o.look, ends: o.look.ends && o.where === 'level', seed: o.look.seed + o.page * IDEAS + idea });
/** What the ideas are made from. Another one means other ideas. */
export const wishes = (o: LandOptions, version: string) => JSON.stringify([version, o.look, o.page, o.where, o.where === 'area' ? [o.cells.size, markOf(o.cells)] : 0]);
/** One number for all of them, as an area can be most of a gigantic level. */
const markOf = (cells: Iterable<number>) => { let n = 0; for (const k of cells) { const h = Math.imul(k + 1, 0x9e3779b1); n = (n + (Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0)) % 2 ** 52; } return n; };
/** The land it is for, or undefined while no area is picked. */
export const landCells = (o: LandOptions) => (o.where === 'area' ? o.cells : undefined);
/** Whether there is enough land to make something of. */
export const enough = (o: LandOptions, l: Level) => (o.where === 'level' || o.cells.size >= LEAST) && roomIn(l, landCells(o)) >= LEAST;

const SLIDERS = ['hills', 'water', 'trees', 'open'] as const;
/** A click or a drag in it. True: it was for this tab. */
export function landAct(doc: LevelDoc, o: LandOptions, what: string, v: string, made?: Level): boolean {
  if (!what.startsWith('land-')) return false;
  const key = what.slice(5);
  if (key === 'where') letLandGo(o), (o.where = v as LandOptions['where']), (o.less = false);
  if (key === 'how') o.less = v === 'less';
  if (key === 'kind' && LAND_KINDS.includes(v as LandKind)) (o.look = { ...lookFor(v as LandKind, o.look.seed, o.look.trails, o.look.ends) }), (o.page = 0), (o.chosen = undefined);
  const slid = SLIDERS.find((s) => s === key);
  if (slid) o.look = { ...o.look, [slid]: +v };
  if (key === 'trails' || key === 'ends') o.look = { ...o.look, [key]: !o.look[key] };
  if (key === 'more') o.page++, (o.chosen = undefined);
  if (key === 'back' && o.page) o.page--, (o.chosen = undefined);
  if (key === 'idea') o.chosen = o.chosen === +v ? undefined : +v;
  if (key === 'cancel') o.chosen = undefined;
  if (key === 'use' && made) { doc.edit((l) => settleIn(l, made)), letLandGo(o), o.page++; }
  return true;
}
/** Only its land, and where it would be planted. For the pictures of a gigantic level, which would take long otherwise. */
export const bareSteps = (l: Level, o: LandOptions, idea: number) => landSteps(l, lookOf(o, idea), landCells(o));
/** One idea, bit by bit. */
export const ideaSteps = (l: Level, o: LandOptions, idea: number): Slices<Level> => landscapeSteps(l, lookOf(o, idea), landCells(o));
/** What to do now. `key`: what uses the idea that is tried on. */
export const landHint = (o: LandOptions, key = 'Return') => (o.chosen !== undefined ? `Drag to look around${key ? `|${key}: uses it` : ''}|Esc lets it go` : o.where === 'level' ? 'Pick one of the pictures on the right to try it' : o.cells.size ? 'Pick one of the pictures on the right|Esc lets the area go' : 'Drag over the land you want to change');
