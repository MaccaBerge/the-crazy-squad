// What a change did to a level, and nothing else: that is all one step of undo keeps, so a step in a gigantic level costs no
// more than in a small one. The level is compared with a copy that is quick to compare with: a number for each tile and a
// short note for each thing. No screen.

import { isFlora } from '../world/painterly/pack';
import { FLOORS } from '../world/twilight';
import { readThing, writeThing, type Level, type Thing } from '../world/levelFile';
import type { Grove } from '../world/painterly/groves';
import { shapeFrom, shapeOf, type IsoGrid, type IsoTile } from '../world/iso';
import { setNamed, setNumber } from '../world/painterly/tilesets';
import type { Piece } from '../world/tileLook';
import type { SnowDepth } from '../world/snow';
import type { Slices } from '../slices';
import type { Part } from './document';

// ---------- tiles ----------
const words: string[] = ['', 'grass', 'water', 'bridge', 'stairs'], numbers = new Map(words.map((s, i) => [s, i]));
const wordOf = (s: string) => { let n = numbers.get(s); if (n === undefined) numbers.set(s, (n = words.push(s) - 1)); return n; };
const BARE = 7; // where the number of a floor goes: no look has both
const PIECE = 2 ** 24, WALL = 2 ** 34, STAIRS = 2 ** 43;
/** All a level file says about a tile, in one number. */
function codeOf(t: IsoTile): number {
  return t.h + (t.water ? 16 : 0) + (t.path ? 32 : 0) + (t.tall ? 64 : 0) + (t.keep ? 128 : 0) + (t.off ? 256 : 0) + (t.snow ?? 0) * 512 + (t.floor ? FLOORS.indexOf(t.floor) + 1 : t.snow === 0 ? BARE : 0) * 2048 + shapeOf(t) * 16384 + (t.ground === 'grass' ? 1 : wordOf(t.ground)) * 524288
    + (t.piece || t.wall || t.steps ? (t.piece ? wordOf(t.piece) : 0) * PIECE + setNumber(t.wall) * WALL + setNumber(t.steps) * STAIRS : 0);
}
function tileOf(n: number): IsoTile {
  const low = n % PIECE, t: IsoTile = { h: low & 15, ground: words[(low >> 19) & 31], ...shapeFrom((low >> 14) & 31) }, floor = (low >> 11) & 7, piece = Math.floor(n / PIECE) % 1024, wall = setNamed(Math.floor(n / WALL) % 512), steps = setNamed(Math.floor(n / STAIRS));
  if (low & 16) t.water = true;
  if (low & 32) t.path = true;
  if (low & 64) t.tall = true;
  if (low & 128) t.keep = true;
  if (low & 256) t.off = true;
  if (low & 1536) t.snow = ((low >> 9) & 3) as SnowDepth;
  if (wall) t.wall = wall;
  if (steps) t.steps = steps;
  if (floor === BARE) t.snow = 0; else if (floor) t.floor = FLOORS[floor - 1];
  if (piece) t.piece = words[piece] as Piece;
  return t;
}

// ---------- things ----------
/** A thing as it was. A plant has little to say; anything else is kept as in a level file. */
type Note = Readonly<{ kind: Thing['kind']; x: number; y: number; dx: number; dy: number; flip: boolean; turn: number; made: number; locked: boolean; says: string; text: string }>;
const PLAIN = new Map<string, boolean>();
const plain = (k: string) => { let is = PLAIN.get(k); if (is === undefined) PLAIN.set(k, (is = isFlora(k))); return is; };
const noteOf = (t: Thing, g: IsoGrid): Note => ({ kind: t.kind, x: t.x, y: t.y, dx: t.dx ?? 0, dy: t.dy ?? 0, flip: !!t.flip, turn: t.turn ?? 0, made: t.made ?? -1, locked: !!t.locked, says: t.says ?? '', text: plain(t.kind) ? '' : JSON.stringify(writeThing(t, g)) });
const same = (t: Thing, n: Note, g: IsoGrid) => t.x === n.x && t.y === n.y && t.kind === n.kind && (n.text ? JSON.stringify(writeThing(t, g)) === n.text : (t.dx ?? 0) === n.dx && (t.dy ?? 0) === n.dy && !!t.flip === n.flip && (t.turn ?? 0) === n.turn && (t.made ?? -1) === n.made && !!t.locked === n.locked && (t.says ?? '') === n.says);
function thingOf(n: Note, g: IsoGrid): Thing {
  if (n.text) return readThing(JSON.parse(n.text), g);
  return { kind: n.kind, x: n.x, y: n.y, ...(n.flip ? { flip: true } : {}), ...(n.dx ? { dx: n.dx } : {}), ...(n.dy ? { dy: n.dy } : {}), ...(n.turn ? { turn: n.turn } : {}), ...(n.made >= 0 ? { made: n.made } : {}), ...(n.locked ? { locked: true } : {}), ...(n.says ? { says: n.says } : {}) };
}

// ---------- the rest ----------
interface Land { w: number; h: number; tiles: Float64Array; soil?: Uint8Array }
const landOf = ({ w, h, tiles, soil }: IsoGrid): Land => ({ w, h, tiles: Float64Array.from(tiles, codeOf), ...(soil ? { soil: Uint8Array.from(soil) } : {}) });
const restOf = ({ grid: _g, things: _t, groves: _p, trails: _r, ...rest }: Level) => JSON.stringify(rest);
const sameCells = (a: readonly number[], b: readonly number[]) => a === b || (a.length === b.length && a.every((c, i) => c === b[i]));
const sameGroves = (a: readonly Grove[], b: readonly Grove[]) => a.length === b.length && a.every((g, i) => { const { cells, ...look } = g, { cells: other, ...was } = b[i]; return sameCells(cells, other) && JSON.stringify(look) === JSON.stringify(was); });

interface Spots { at: number[]; was: number[]; now: number[] }
/** What is other than before. Nothing in it is ever changed. */
export interface Change {
  land?: { was: Land; now: Land }; // the size is another
  tiles?: Spots;
  soil?: Spots;
  things?: { from: number; was: Note[]; now: Note[] }; // those from this number on, in place of the others
  groves?: { was: Grove[]; now: Grove[] };
  trails?: { was: Level['trails']; now: Level['trails'] };
  rest?: { was: string; now: string };
}
const turn = <T extends { was: unknown; now: unknown }>(c: T | undefined): T | undefined => c && { ...c, was: c.now, now: c.was };
/** The way back. */
export const inverse = (c: Change): Change => ({ land: turn(c.land), tiles: turn(c.tiles), soil: turn(c.soil), things: turn(c.things), groves: turn(c.groves), trails: turn(c.trails), rest: turn(c.rest) });

/** A copy of a level that knows what has changed since it was made. */
export class Memory {
  private land: Land;
  private notes: Note[];
  private groves: Grove[];
  private trails: Level['trails']; // the list itself, as it is never changed
  private rest: string;
  private things: Thing[]; // what each note is of

  constructor(l: Level, notes = l.things.map((t) => noteOf(t, l.grid)), land = landOf(l.grid)) {
    (this.land = land), (this.notes = notes), (this.things = l.things.slice()), (this.groves = (l.groves ?? []).map((g) => ({ ...g }))), (this.trails = l.trails), (this.rest = restOf(l));
  }

  /** What changed since last time, or undefined. The copy is up to date after it. `part`: all that can have changed is the land there, and things that are gone. */
  take(l: Level, part?: Part): Change | undefined {
    const c: Change = {}, { grid: g, things } = l, { land, notes } = this;
    if (g.w !== land.w || g.h !== land.h || !g.soil !== !land.soil) (this.land = landOf(g)), (c.land = { was: land, now: this.land });
    else {
      const tiles: Spots = { at: [], was: [], now: [] }, soil: Spots = { at: [], was: [], now: [] };
      const tile = (i: number) => { const n = codeOf(g.tiles[i]); if (n !== land.tiles[i]) tiles.at.push(i), tiles.was.push(land.tiles[i]), tiles.now.push(n), (land.tiles[i] = n); };
      const corner = (i: number) => { const n = g.soil![i]; if (n !== land.soil![i]) soil.at.push(i), soil.was.push(land.soil![i]), soil.now.push(n), (land.soil![i] = n); };
      const every = (w: number, h: number, look: (i: number) => void) => { for (let y = Math.max(0, part ? part.y0 : 0); y < Math.min(h, part ? part.y1 + 1 : h); y++) for (let x = Math.max(0, part ? part.x0 : 0); x < Math.min(w, part ? part.x1 + 1 : w); x++) look(y * w + x); };
      every(g.w, g.h, tile);
      if (land.soil) every(g.w + 1, g.h + 1, corner);
      if (tiles.at.length) c.tiles = tiles;
      if (soil.at.length) c.soil = soil;
    }
    let from = 0, end = things.length, old = notes.length;
    const kept = part ? (i: number, n: number) => things[i] === this.things[n] && (!notes[n].text || same(things[i], notes[n], g)) : (i: number, n: number) => same(things[i], notes[n], g);
    while (from < end && from < old && kept(from, from)) from++;
    while (end > from && old > from && kept(end - 1, old - 1)) end--, old--;
    if (end > from || old > from) {
      // One that only moved up or down in the list keeps its note, so a long list of steps stays small.
      const was = notes.slice(from, old), now = (part && this.left(things, from, end, old, g)) ?? this.found(things.slice(from, end), was, g);
      (c.things = { from, was, now }), (this.notes = notes.slice(0, from).concat(now, notes.slice(old)));
    }
    if (!part || c.things) this.things = things.slice();
    const groves = (l.groves ?? []).map((p) => ({ ...p }));
    if (!sameGroves(groves, this.groves)) c.groves = { was: this.groves, now: groves };
    this.groves = groves;
    if (l.trails !== this.trails) (c.trails = { was: this.trails, now: l.trails }), (this.trails = l.trails);
    const rest = restOf(l);
    if (rest !== this.rest) (c.rest = { was: this.rest, now: rest }), (this.rest = rest);
    return c.land || c.tiles || c.soil || c.things || c.groves || c.trails || c.rest ? c : undefined;
  }

  private found(things: readonly Thing[], was: readonly Note[], g: IsoGrid): Note[] {
    const here = new Map<string, Note>();
    for (const n of was) here.set(`${n.x},${n.y},${n.kind}`, n);
    return things.map((t) => { const n = here.get(`${t.x},${t.y},${t.kind}`); return n && same(t, n, g) ? n : noteOf(t, g); });
  }
  /** The same where things only went: the notes of those that are left, in one walk down the list. Undefined: it was more than that. */
  private left(things: readonly Thing[], from: number, end: number, old: number, g: IsoGrid): Note[] | undefined {
    const out: Note[] = [];
    for (let n = from; n < old && from + out.length < end; n++) { const t = things[from + out.length], note = this.notes[n]; if (this.things[n] === t) out.push(!note.text || same(t, note, g) ? note : noteOf(t, g)); } // a scene may have let go of a gate that went
    return from + out.length === end ? out : undefined;
  }

  /** Makes a change to the level and to the copy, which have to be alike. */
  apply(l: Level, c: Change) {
    if (c.land) {
      const { w, h, tiles, soil } = c.land.now;
      (l.grid = { w, h, tiles: Array.from(tiles, tileOf), ...(soil ? { soil: Array.from(soil) } : {}) }), (this.land = { w, h, tiles: tiles.slice(), ...(soil ? { soil: soil.slice() } : {}) });
    }
    c.tiles?.at.forEach((i, n) => { (l.grid.tiles[i] = tileOf(c.tiles!.now[n])), (this.land.tiles[i] = c.tiles!.now[n]); });
    c.soil?.at.forEach((i, n) => { l.grid.soil![i] = this.land.soil![i] = c.soil!.now[n]; });
    if (c.things) {
      const { from, was, now } = c.things, end = from + was.length, stay = new Map<Note, Thing>();
      for (let i = from; i < end; i++) stay.set(this.notes[i], l.things[i]);
      const put = now.map((n) => { const t = stay.get(n); return t && stay.delete(n) ? t : thingOf(n, l.grid); });
      (l.things = l.things.slice(0, from).concat(put, l.things.slice(end))), (this.notes = this.notes.slice(0, from).concat(now, this.notes.slice(end))), (this.things = l.things.slice());
    }
    if (c.groves) {
      if (c.groves.now.length) l.groves = c.groves.now.map((g) => ({ ...g })); else delete l.groves;
      this.groves = c.groves.now;
    }
    if (c.trails) { this.trails = c.trails.now; if (this.trails) l.trails = this.trails; else delete l.trails; }
    if (c.rest) {
      const now = JSON.parse(c.rest.now) as Partial<Level>;
      for (const k of Object.keys(JSON.parse(c.rest.was)) as (keyof Level)[]) if (!(k in now)) delete l[k];
      Object.assign(l, now), (this.rest = c.rest.now);
    }
  }
}

/** `new Memory`, a little at a time. */
export function* memorySteps(l: Level): Slices<Memory> {
  const { things, grid } = l, notes: Note[] = [];
  for (let i = 0; i < things.length; i++) { if (i % 2000 === 1999) yield; notes.push(noteOf(things[i], grid)); }
  yield;
  const land = landOf(grid);
  yield;
  return new Memory(l, notes, land);
}
