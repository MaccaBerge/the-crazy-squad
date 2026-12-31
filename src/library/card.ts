// The description that comes with every new picture, and what the game makes of it. The rules for whoever draws are in
// public/art-kit/ART-RULES.md; check.ts looks at the picture itself. No Phaser and no screen: the checker outside the app uses it too.

import type { Flora, FloraCategory } from '../world/painterly/pack';
import { extent, readAction, readBend, readCast, readEffects, readFloor, readGrowth, readHum, readLights, readMask, readSolid, readStood, shapesOf, writeAction, writeCast, writeEffects, writeGrowth, writeHum, writeLights, type Action, type Cast, type Effect, type Glow, type Growth, type Hum, type Stood } from './extras';
import type { Mask } from './mask';
import { around, type Solid } from './shapes';

export const GROUPS = ['tree', 'bush', 'plant', 'stone', 'wood', 'prop', 'building'] as const;
export type Group = (typeof GROUPS)[number];
/** A piece of a mountain: it leans on a straight cliff (`face`) or stands round a corner of one, on its top, at its foot, or on an edge that faces away. */
export const CRAGS = ['face', 'corner', 'peak', 'foot', 'rim'] as const;
/** `steps`: how high the cliff is that a `face` or a `corner` covers. */
export interface Crag { part: (typeof CRAGS)[number]; steps?: number }
export type LibId = `lib:${string}`;

export interface Card {
  format: 1;
  id: string; // for ever: levels know the asset by it
  name: string;
  group: Group;
  frame: [number, number]; // px of one picture
  frames: number; // more than one: the pictures lie side by side and play in a loop
  speed: number; // pictures a second
  foot: [number, number]; // px from the top left corner to the middle of where it stands on the ground
  blocks: [number, number]; // tiles nobody walks through, round the foot: towards the lower right, and towards the lower left
  solid?: Solid[]; // that ground as shapes, when it is not one round the foot. `blocks` is then how far they go in all
  cover: boolean; // stops shots and sight
  lies: boolean; // flat on the ground: whoever walks there walks on it
  stood?: Stood; // only while it lies flat: what blocks when it stands again
  on: 'land' | 'water';
  sways: boolean; // the wind and feet bend it
  mirror: boolean; // may be flipped
  fades: boolean; // goes see-through when the active one of the squad is behind it
  floor?: Solid[]; // the ground inside it, for what the squad can walk into or through (world/painterly/within.ts)
  mask?: Mask[]; // what of the picture is over or under whoever is on that floor, or without one always (mask.ts)
  lights?: Glow[]; // where it shines
  effects?: Effect[]; // smoke, sparks, fireflies and drops of water
  sound?: Hum; // heard near it
  shadow?: Cast; // when it is not the usual one
  action?: Action; // what the squad can do with it
  grows?: Growth; // when the Nature brush plants it
  of?: string; // the id of what this is another look of
  back?: string; // the id of what this is seen from behind: the same thing, turned half round
  mountain?: Crag; // where the Mountain tool puts it
  bend?: number; // per cent: how much it gives in the wind, when that is not as usual
  words: string[]; // more words to find it by
  made?: { by?: string; with?: string; note?: string };
  // The app keeps these:
  rev: number; // goes up each time it is approved again
  retired: boolean; // no longer offered; levels that have it keep it
  shows?: number[]; // left, top, right and bottom of what is drawn in the picture
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const isLib = (k: unknown): k is LibId => typeof k === 'string' && k.startsWith('lib:') && k.length <= 52 && SLUG.test(k.slice(4));
export const libId = (id: string): LibId => `lib:${id}`;
export const LIMITS = { frame: [4, 256], blocks: [0, 8], frames: [1, 32], speed: [1, 24], name: 40, id: 48, words: 12 } as const;

const FIELDS = ['format', 'id', 'name', 'group', 'frame', 'frames', 'speed', 'foot', 'blocks', 'solid', 'floor', 'mask', 'lights', 'effects', 'sound', 'shadow', 'bend', 'action', 'grows', 'of', 'back', 'mountain', 'cover', 'lies', 'stood', 'on', 'sways', 'mirror', 'fades', 'words', 'made', 'rev', 'retired', 'shows'];
/** Leaves, needles and stalks move by themselves unless the description says no. */
export const growing = (g: Group) => g === 'tree' || g === 'bush' || g === 'plant';

/** Reads a description. What is wrong with it comes in words that say how to put it right; a card comes only when nothing is. */
export function readCard(data: unknown): { card?: Card; wrong: string[] } {
  const wrong: string[] = [], d = data as Record<string, unknown>;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { wrong: ['The description is not an object like the one in the rules.'] };
  const no = (text: string) => void wrong.push(text);
  const pair = (k: string, [lo, hi]: readonly [number, number], whole: boolean, what: string) => {
    const v = d[k];
    const ok = Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi && (!whole || Number.isInteger(n)));
    if (!ok) no(`"${k}" must be ${what}, two ${whole ? 'whole ' : ''}numbers from ${lo} to ${hi}.`);
    return ok ? ([...v] as [number, number]) : ([0, 0] as [number, number]);
  };
  const yes = (k: string, usual: boolean) => { if (d[k] !== undefined && typeof d[k] !== 'boolean') no(`"${k}" must be true or false.`); return d[k] === undefined ? usual : d[k] === true; };
  const number = (k: string, [lo, hi]: readonly [number, number], usual: number) => {
    const v = d[k] ?? usual;
    if (!Number.isInteger(v) || (v as number) < lo || (v as number) > hi) no(`"${k}" must be a whole number from ${lo} to ${hi}.`);
    return v as number;
  };
  if (d.format !== 1) no('"format" must be 1.');
  for (const k of Object.keys(d)) if (!FIELDS.includes(k)) no(`"${k.slice(0, 30)}" is not something a description has. Check the spelling, or take it out.`);
  const id = typeof d.id === 'string' ? d.id : '';
  if (!SLUG.test(id) || id.length > LIMITS.id) no(`"id" must be small letters, numbers and single dashes, like "old-oak", at most ${LIMITS.id} long.`);
  const name = typeof d.name === 'string' ? d.name.trim() : '';
  if (!name || name.length > LIMITS.name || /[<>&"|\n]/.test(name)) no(`"name" must be 1 to ${LIMITS.name} letters, without < > & | or quotation marks.`);
  if (!GROUPS.includes(d.group as Group)) no(`"group" must be one of: ${GROUPS.join(', ')}.`);
  const group = d.group as Group, frame = pair('frame', LIMITS.frame, true, 'the width and height of one picture in px');
  const foot = pair('foot', [0, LIMITS.frame[1]], true, 'the point in the picture where it stands'), blocks = d.blocks === undefined && d.solid !== undefined ? ([0, 0] as [number, number]) : pair('blocks', LIMITS.blocks, false, 'how many tiles nobody walks through');
  if (!wrong.length && (foot[0] >= frame[0] || foot[1] >= frame[1])) no(`"foot" is ${foot.join(', ')}, outside a picture of ${frame.join(' × ')} px.`);
  const lies = yes('lies', false), sways = yes('sways', growing(group) && !lies), frames = number('frames', LIMITS.frames, 1);
  if (lies && (blocks[0] || blocks[1])) no('"lies" is true, so the squad walks on it. Then "blocks" must be [0, 0].');
  const solid = readSolid(d.solid, no), floor = readFloor(d.floor, no), mask = readMask(d.mask, no), lights = readLights(d.lights, frame, no), effects = readEffects(d.effects, frame, no), sound = readHum(d.sound, no), shadow = readCast(d.shadow, no), bend = readBend(d.bend, no), action = readAction(d.action, id, no), grows = readGrowth(d.grows, no), of = d.of as string | undefined, back = d.back as string | undefined;
  if (of !== undefined && (typeof of !== 'string' || !SLUG.test(of) || of.length > LIMITS.id || of === id)) no('"of" must be the id of another asset, the one this is another look of.');
  if (back !== undefined && (typeof back !== 'string' || !SLUG.test(back) || back.length > LIMITS.id || back === id)) no('"back" must be the id of another asset, the one this shows from behind.');
  if (of !== undefined && back !== undefined) no('It can be another look ("of") or a drawing from behind ("back"), not both. For the back of another look, name that look in "back".');
  if (lies && solid) no('"lies" is true, so the squad walks on it. Take out "solid".');
  if (lies && floor) no('"lies" is true, so the squad walks on it. Take out "floor".');
  const stood = lies ? readStood(d.stood, no) : undefined;
  if (!blocks[0] !== !blocks[1]) no('"blocks" must have two numbers above 0, or be [0, 0].');
  if (frames > 1 && d.sways === true) no('It can sway or play pictures, not both. Take out "sways" or "frames".');
  if (d.on !== undefined && d.on !== 'land' && d.on !== 'water') no('"on" must be "land" or "water".');
  const words = d.words ?? [];
  if (!Array.isArray(words) || words.length > LIMITS.words || !words.every((w) => typeof w === 'string' && /^[\p{L}\d -]{1,24}$/u.test(w))) no(`"words" must be a list of at most ${LIMITS.words} short words.`);
  const made = d.made as Card['made'];
  if (made !== undefined && (!made || typeof made !== 'object' || Array.isArray(made) || Object.entries(made).some(([k, v]) => !['by', 'with', 'note'].includes(k) || typeof v !== 'string' || v.length > 400))) no('"made" can only have "by", "with" and "note", each a short text.');
  const crag = d.mountain as Crag | undefined, tall = crag?.part === 'face' || crag?.part === 'corner';
  if (crag !== undefined && (!crag || typeof crag !== 'object' || !CRAGS.includes(crag.part) || Object.keys(crag).some((k) => k !== 'part' && k !== 'steps') || (tall ? !Number.isInteger(crag.steps) || crag.steps! < 1 || crag.steps! > 4 : crag.steps !== undefined))) no(`"mountain" must be { "part": "..." } with one of ${CRAGS.join(', ')}, and for a face or a corner also "steps", 1 to 4: how high the cliff behind it is.`);
  else if (crag && (!blocks[0] || solid)) no('A piece of a mountain needs "blocks": how many tiles of ground it covers.');
  else if (crag?.part === 'face' && blocks[1] > 2) no('A "face" is at most 2 tiles deep, the second number of "blocks", or there is no way past it on the ledge.');
  const cover = yes('cover', false), mirror = yes('mirror', true), fades = yes('fades', !crag), retired = yes('retired', false), speed = number('speed', LIMITS.speed, 8), rev = number('rev', [0, 1e6], 0);
  const shows = Array.isArray(d.shows) && d.shows.length === 4 && d.shows.every((n) => Number.isInteger(n) && n >= 0 && n <= LIMITS.frame[1]) ? (d.shows as number[]) : undefined;
  if (cover && !blocks[0] && !solid) no('"cover" is true, but "blocks" is [0, 0]. What stops shots has to be solid.');
  if (wrong.length) return { wrong };
  return { wrong, card: { format: 1, id, name, group, frame, frames, speed, foot, blocks: solid ? extent(solid) : blocks, ...(solid ? { solid } : {}), ...(floor ? { floor } : {}), ...(mask ? { mask } : {}), cover, lies, ...(stood ? { stood } : {}), on: d.on === 'water' ? 'water' : 'land', sways: sways && frames === 1, mirror, fades, ...(lights ? { lights } : {}), ...(effects ? { effects } : {}), ...(sound ? { sound } : {}), ...(shadow ? { shadow } : {}), ...(bend ? { bend } : {}), ...(action ? { action } : {}), ...(grows ? { grows } : {}), ...(of ? { of } : {}), ...(back ? { back } : {}), ...(crag ? { mountain: { part: crag.part, ...(tall ? { steps: crag.steps } : {}) } } : {}), words: words as string[], ...(made ? { made } : {}), rev, retired, ...(shows ? { shows } : {}) } };
}

/** The description as a file: what is as usual is left out, and the order never changes. */
export function cardText(c: Card): string {
  const file = {
    format: 1, id: c.id, name: c.name, group: c.group, frame: c.frame, ...(c.frames > 1 ? { frames: c.frames, speed: c.speed } : {}), foot: c.foot, blocks: c.blocks, ...(c.solid ? { solid: c.solid } : {}), ...(c.floor ? { floor: c.floor } : {}), ...(c.mask ? { mask: c.mask } : {}),
    ...(c.cover ? { cover: true } : {}), ...(c.lies ? { lies: true } : {}), ...(c.stood ? { stood: c.stood } : {}), ...(c.on === 'water' ? { on: 'water' } : {}), ...(c.sways !== (growing(c.group) && !c.lies && c.frames === 1) ? { sways: c.sways } : {}), ...(c.mirror ? {} : { mirror: false }), ...(c.fades !== !c.mountain ? { fades: c.fades } : {}),
    ...(c.lights ? { lights: writeLights(c.lights) } : {}), ...(c.effects ? { effects: writeEffects(c.effects) } : {}), ...(c.sound ? { sound: writeHum(c.sound) } : {}), ...(c.shadow ? { shadow: writeCast(c.shadow) } : {}), ...(c.bend ? { bend: c.bend } : {}), ...(c.action ? { action: writeAction(c.action) } : {}), ...(c.grows ? { grows: writeGrowth(c.grows) } : {}), ...(c.of ? { of: c.of } : {}), ...(c.back ? { back: c.back } : {}), ...(c.mountain ? { mountain: c.mountain } : {}),
    ...(c.words.length ? { words: c.words } : {}), ...(c.made ? { made: c.made } : {}), ...(c.rev ? { rev: c.rev } : {}), ...(c.retired ? { retired: true } : {}), ...(c.shows ? { shows: c.shows } : {}),
  };
  return JSON.stringify(file, null, 2).replace(/\[\n\s+([^\]{}]*?)\n\s+\]/g, (_, inside: string) => `[${inside.replace(/\n\s+/g, ' ')}]`) + '\n';
}

const CATEGORY: Record<Group, FloraCategory> = { tree: 'tree', bush: 'understory', plant: 'detail', stone: 'stone', wood: 'deadwood', prop: 'prop', building: 'building' };
const TRUNK_WIDE = 0.625; // tiles: what is no wider only has its own tile
const LOW = 14; // px: shorter than this, and whoever walks there is drawn over it

/** As the game and the editor know it. */
export function toFlora(c: Card): Flora {
  const bounds = c.shows ?? [0, 0, ...c.frame];
  const shapes = shapesOf(c), [l, t, r, b] = around(shapes);
  const tall = Math.max(0, c.foot[1] - bounds[1]), low = c.lies || (!c.blocks[0] && !c.floor && tall <= LOW);
  return {
    id: libId(c.id), category: CATEGORY[c.group], sheet: 'library', w: c.frame[0], h: c.frame[1], sx: 0, sy: 0, anchor: c.foot, bounds,
    layer: low ? 'ground' : 'standing', collision: [], shapes, wide: shapes.length > 1 || Math.max(r - l, b - t) > TRUNK_WIDE, height: c.cover ? Math.max(16, Math.min(64, tall)) : c.blocks[0] ? Math.min(10, tall) : 0,
    fade: !low && tall > 24 && c.fades, canopy: c.group === 'tree', wind: c.sways, card: c,
  };
}
