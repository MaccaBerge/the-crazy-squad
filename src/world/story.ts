// The story in a level from the editor: scenes, the puzzles one squad member can work, and the gates they open. They are
// things on the map like any other, with three more fields (`id`, `opens`, `scene`). This file reads, writes and checks
// those, and turns them into what the game plays. No Phaser. Design: docs/level-editor-blueprint.md, "Story".

import { SQUAD } from '../characters';
import { DOG_NAMES, isDogKind } from '../dogs/kinds';
import type { CutsceneStep, Spot } from '../story/runner';
import { spotOf } from './offGrid';
import { TILE } from './constants';
import { headCount, newGroup } from './enemies';
import { tileAt, type IsoGrid } from './iso';
import { syncGate } from './isoRun';
import type { Thing } from './levelFile';
import { open, solve, type Door, type Puzzle, type PuzzleVerb } from './puzzles';
import type { Zone } from './zones';

export const STORY_KINDS = ['scene', 'hack', 'repair', 'freeze', 'gate', 'crossing'] as const;
export type StoryKind = (typeof STORY_KINDS)[number];
export const isStory = (k: string): k is StoryKind => (STORY_KINDS as readonly string[]).includes(k);
export const isPuzzle = (k: string): k is 'hack' | 'repair' | 'freeze' => k === 'hack' || k === 'repair' || k === 'freeze';
export const isDoor = (k: string): k is 'gate' | 'crossing' => k === 'gate' || k === 'crossing';

/** When a scene starts: the squad walks here, the level begins, a puzzle is solved, a group (enemies.ts) or every enemy is beaten, every cat treat is found, or the exit is reached. */
export const STARTS = ['walk', 'begin', 'solved', 'beaten', 'clear', 'treats', 'end'] as const;
export type Start = (typeof STARTS)[number];

export type Step =
  | { do: 'say'; who: string; text: string } // who: a squad member, a kind of dog, or '' for nobody
  | { do: 'look'; x?: number; y?: number; on?: number } // a tile, and the thing on it if it should follow that; no tile: the squad
  | { do: 'title'; text: string }
  | { do: 'open'; gate?: number }
  | { do: 'shake' }
  | { do: 'wait'; s: number };
export interface Scene {
  start: Start;
  size: number; // tiles across the area the squad walks into
  puzzle?: number; // for `solved`: which one
  group?: number; // for `beaten`: which one
  steps: Step[];
}

export const LINE = 140, TITLE = 32, STEPS = 40;
/** How wide the area is that starts a scene or a group, in tiles: an odd number, so it has a middle. And how long a scene waits, in seconds. */
export const NEAR = [1, 31] as const, WAIT = [0.5, 10] as const;
export const nearSize = (v: unknown, or: number) => (Number.isInteger(v) && (v as number) % 2 === 1 && (v as number) >= NEAR[0] && (v as number) <= NEAR[1] ? (v as number) : or);
const waitTime = (v: unknown) => (typeof v === 'number' && v >= WAIT[0] && v <= WAIT[1] ? Math.round(v * 2) / 2 : 1);
/** It has a size or a wait that editors before format 24 don't know. They would quietly put another one in its place. */
export const anySize = (t: Pick<Thing, 'scene' | 'group'>) => { const has = (list: readonly number[], n?: number) => n === undefined || list.includes(n); return !has([1, 3, 5], t.scene?.size) || !has([1, 3, 5], t.group?.size) || !!t.scene?.steps?.some((s) => s.do === 'wait' && !has([1, 2, 4], s.s)); };

export const SPEAKERS: [string, string][] = [...SQUAD.map((c): [string, string] => [c.id, c.name]), ...Object.entries(DOG_NAMES), ['', 'Nobody']];
export const speakerName = (who: string) => (who ? SPEAKERS.find(([id]) => id === who)?.[1] ?? '' : '');

// ---------- the file ----------

const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;
const oneOf = <T>(list: readonly T[], v: unknown, or: T) => (list.includes(v as T) ? (v as T) : or);
const words = (v: unknown, most: number) => (typeof v === 'string' ? v.slice(0, most) : '');

function readStep(s: Step): Step {
  switch (s?.do) {
    case 'say': return { do: 'say', who: oneOf(SPEAKERS.map(([id]) => id), s.who, ''), text: words(s.text, LINE) };
    case 'title': return { do: 'title', text: words(s.text, TITLE) };
    case 'look': return Number.isInteger(s.x) && Number.isInteger(s.y) ? { do: 'look', x: s.x, y: s.y, ...(whole(s.on) ? { on: s.on } : {}) } : { do: 'look' };
    case 'open': return { do: 'open', ...(whole(s.gate) ? { gate: s.gate } : {}) };
    case 'shake': return { do: 'shake' };
    case 'wait': return { do: 'wait', s: waitTime(s.s) };
  }
  throw new Error(`This level has something unknown in a scene: ${JSON.stringify(s)}`);
}

/** The story fields of a thing, checked and in a fixed order. For reading a file and for writing one. */
export function storyFields(t: Thing): Pick<Thing, 'id' | 'opens' | 'scene'> {
  const s = t.scene;
  return {
    ...(whole(t.id) ? { id: t.id } : {}),
    ...(isPuzzle(t.kind) ? { opens: Array.isArray(t.opens) ? [...new Set(t.opens.filter(whole))] : [] } : {}),
    ...(t.kind === 'scene' ? { scene: {
      start: oneOf(STARTS, s?.start, 'walk'), size: nearSize(s?.size, 1), ...(whole(s?.puzzle) ? { puzzle: s.puzzle } : {}), ...(whole(s?.group) ? { group: s.group } : {}),
      steps: (Array.isArray(s?.steps) ? s.steps : []).slice(0, STEPS).map(readStep),
    } } : {}),
  };
}

// ---------- the things and what points at what ----------

const byId = (things: Thing[], id?: number) => (id === undefined ? undefined : things.find((t) => t.id === id));

/** The thing's id, so that something can point at it. It gets one the first time. */
export const idOf = (things: Thing[], t: Thing) => (t.id ??= 1 + things.reduce((n, o) => Math.max(n, o.id ?? 0), 0));

/** What a new thing starts with. */
export function dress(things: Thing[], t: Thing): Thing {
  if (isStory(t.kind) || t.kind === 'group') idOf([...things, t], t);
  if (t.kind === 'group') t.group ??= newGroup();
  if (isPuzzle(t.kind)) t.opens ??= [];
  if (t.kind === 'scene') t.scene ??= { start: 'walk', size: 3, steps: [] };
  return t;
}

/** Whether a group can come after this. */
export const canLead = (on: Thing | undefined, group: Thing) => !!on && on !== group && (isPuzzle(on.kind) || on.kind === 'scene' || on.kind === 'group');

/** A copy that shares nothing with the original and has an id of its own. */
export function twin(things: Thing[], t: Thing, x: number, y: number): Thing {
  const { id, ...rest } = structuredClone(t);
  return dress(things, { ...rest, x, y });
}

/**
 * Points a thing that was copied with others at their copies. Every field that names another thing or a tile belongs here.
 * `id` and `cell`: the new one for an old one, or undefined if it didn't come along.
 */
export function relink(t: Thing, id: (old: number) => number | undefined, cell: (old: Spot) => Spot | undefined) {
  const ids = (old?: number) => (old === undefined ? undefined : id(old));
  if (t.opens) t.opens = t.opens.flatMap((o) => id(o) ?? []);
  if (t.dog?.walk) t.dog.walk = t.dog.walk.flatMap(([x, y]) => { const c = cell({ x, y }); return c ? [[c.x, c.y] as [number, number]] : []; });
  if (t.group) (t.group.after = ids(t.group.after)), (t.group.from = t.group.from && cell(t.group.from));
  if (!t.scene) return;
  (t.scene.puzzle = ids(t.scene.puzzle)), (t.scene.group = ids(t.scene.group));
  t.scene.steps = t.scene.steps.map((s): Step => {
    if (s.do === 'open') return { do: 'open', gate: ids(s.gate) };
    if (s.do !== 'look' || s.x === undefined || s.y === undefined) return s;
    const at = cell({ x: s.x, y: s.y });
    return at ? { do: 'look', ...at, on: ids(s.on) } : { do: 'look' };
  });
}

/** After a change: what is gone is pointed at no more, and a camera that follows something knows where it is now. */
export function tidyStory(things: Thing[]) {
  for (const t of things) {
    if (t.opens) t.opens = t.opens.filter((id) => isDoor(byId(things, id)?.kind ?? ''));
    if (t.group && !canLead(byId(things, t.group.after), t)) delete t.group.after;
    if (!t.scene) continue;
    if (byId(things, t.scene.group)?.kind !== 'group') delete t.scene.group;
    if (!isPuzzle(byId(things, t.scene.puzzle)?.kind ?? '')) delete t.scene.puzzle;
    for (const s of t.scene.steps) {
      if (s.do === 'open' && !isDoor(byId(things, s.gate)?.kind ?? '')) delete s.gate;
      if (s.do !== 'look' || s.on === undefined) continue;
      const on = byId(things, s.on);
      if (on) (s.x = on.x), (s.y = on.y);
      else delete s.on; // it keeps looking at the spot
    }
  }
}

/** A gate and the gates of its kind that touch it: they open as one, so a wide gate needs one link. */
export function gateRow(things: Thing[], id?: number): Thing[] {
  const first = byId(things, id);
  if (!first || !isDoor(first.kind)) return [];
  const row = [first];
  for (const a of row) for (const b of things) if (b.kind === first.kind && !row.includes(b) && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) row.push(b);
  return row;
}

/** Number of a story thing among its kind, as the editor names them: Scene 2. */
export const numberOf = (things: Thing[], t: Thing) => things.filter((o) => o.kind === t.kind).indexOf(t) + 1;

// ---------- the game ----------

/** The story as the game runs it. Ids are by place, as for everything else in a run. */
export interface StoryRun {
  puzzles: Puzzle[];
  doors: (Door & { flip?: boolean })[];
  scenes: { id: number; start: Start; cause?: number; steps: CutsceneStep[] }[];
}

const LOOK_HOLD = 900; // ms the camera rests on what it came to show
const TITLE_MS = 2200, SHAKE_MS = 400, OPEN_MS = 700, BACK_MS = 700;

function film(things: Thing[], t: Thing, place: (t: Thing) => number): CutsceneStep[] {
  const out: CutsceneStep[] = [], dogs = things.filter((o) => isDogKind(o.kind));
  let from = { x: t.x, y: t.y }, away = false;
  t.scene!.steps.forEach((s, i, all) => {
    if (s.do === 'say') { if (s.text.trim()) out.push({ do: 'say', who: s.who, text: s.text.trim(), ms: Infinity }); }
    else if (s.do === 'title') { if (s.text.trim()) out.push({ do: 'title', text: s.text.trim(), ms: TITLE_MS }); }
    else if (s.do === 'wait') out.push({ do: 'wait', ms: s.s * 1000 });
    else if (s.do === 'shake') out.push({ do: 'shake', ms: SHAKE_MS });
    else if (s.do === 'open') {
      const doors = gateRow(things, s.gate).map(place);
      if (doors.length) out.push({ do: 'open', doors, ms: OPEN_MS });
    } else {
      const on = byId(things, s.on), dog = on ? dogs.indexOf(on) : -1, to = s.x === undefined || s.y === undefined ? undefined : { x: s.x, y: s.y };
      if (to) {
        // A longer way takes longer, so the camera never whips.
        const ms = Math.round(Math.min(2200, 600 + 70 * Math.hypot(to.x - from.x, to.y - from.y)));
        const at: Spot = { x: (to.x + 0.5) * TILE, y: (to.y + 0.5) * TILE, ...(dog >= 0 ? { dog } : {}) };
        out.push({ do: 'look', at, ms });
      } else if (away) out.push({ do: 'back', ms: BACK_MS });
      from = to ?? { x: t.x, y: t.y };
      away = !!to;
      const next = all[i + 1]?.do;
      if (to && (!next || next === 'look')) out.push({ do: 'wait', ms: LOOK_HOLD });
    }
  });
  if (out.length) out.push({ do: 'back', ms: away ? BACK_MS : 1 }); // always: it hands the camera back
  return out;
}

export function storyRun(things: Thing[], place: (t: Thing) => number): { story: StoryRun; zones: Zone[] } {
  const zones: Zone[] = [], story: StoryRun = { puzzles: [], doors: [], scenes: [] };
  for (const t of things) {
    const id = place(t);
    if (isPuzzle(t.kind)) story.puzzles.push({ id, verb: t.kind, ...spotOf(t), opens: (t.opens ?? []).flatMap((g) => gateRow(things, g).map(place)), done: false });
    if (isDoor(t.kind)) story.doors.push({ id, look: t.kind === 'gate' ? 'gate' : 'water', x: t.x * TILE, y: t.y * TILE, w: TILE, h: TILE, open: false, flip: t.flip });
    if (!t.scene) continue;
    const steps = film(things, t, place), cause = byId(things, t.scene.start === 'solved' ? t.scene.puzzle : t.scene.start === 'beaten' ? t.scene.group : undefined), r = (t.scene.size - 1) / 2;
    if (!steps.length) continue;
    story.scenes.push({ id, start: t.scene.start, ...(cause ? { cause: place(cause) } : {}), steps });
    if (t.scene.start === 'walk') zones.push({ id, kind: 'Trigger', x: (t.x - r) * TILE, y: (t.y - r) * TILE, w: t.scene.size * TILE, h: t.scene.size * TILE, props: {} });
  }
  return { story, zones };
}

/**
 * Sets the doors for the start of a run. After a restart, puzzles solved before the checkpoint stay solved, and what
 * scenes that have played opened stays open, since they won't play again.
 */
export function startStory(run: StoryRun, grid: IsoGrid, solved: number[] = [], played: ReadonlySet<number> = new Set()) {
  for (const p of run.puzzles) if (solved.includes(p.id)) solve(p, run.doors);
  for (const s of run.scenes) if (played.has(s.id)) for (const step of s.steps) if (step.do === 'open') open(step.doors, run.doors);
  for (const d of run.doors) syncGate(grid, d);
}

// ---------- the builder's help ----------

/** Jonas freezes from a distance, over water too. In tiles. */
const ICE_REACH = 6;

/**
 * Opens on `grid` everything the squad could open from the tiles it can walk to. True if something happened, so there
 * may be more to reach. `used`: what has already been used, kept between calls.
 */
export function openReached(things: Thing[], grid: IsoGrid, reach: (x: number, y: number) => boolean, used: Set<Thing>): boolean {
  let more = false;
  const near = (t: Thing, r: number) => { for (let y = t.y - r; y <= t.y + r; y++) for (let x = t.x - r; x <= t.x + r; x++) if (tileAt(grid, x, y) && reach(x, y)) return true; return false; };
  const swing = (id?: number) => {
    for (const g of gateRow(things, id)) {
      const t = tileAt(grid, g.x, g.y)!;
      if (g.kind === 'gate' ? !t.gate : !t.water) continue;
      if (g.kind === 'gate') t.gate = false; else t.water = false;
      more = true;
    }
  };
  const dogs = things.filter((t) => isDogKind(t.kind)), treats = things.filter((t) => t.kind === 'treat'), did = (id?: number) => [...used].some((p) => p.id !== undefined && p.id === id);
  const comes = ({ group: g, ...t }: Thing) => !!g?.from && headCount(g) > 0 && (g.start === 'after' ? did(g.after) : near(t, (g.size - 1) / 2));
  const starts = (s: Scene, t: Thing) => ({
    walk: () => near(t, (s.size - 1) / 2), begin: () => true, end: () => false,
    solved: () => did(s.puzzle), beaten: () => did(s.group),
    clear: () => dogs.length + things.filter((o) => o.group && used.has(o)).length > 0 && dogs.every((d) => reach(d.x, d.y)),
    treats: () => treats.length > 0 && treats.every((d) => reach(d.x, d.y)),
  })[s.start]();
  for (const t of things) if (isPuzzle(t.kind) && !used.has(t) && near(t, t.kind === 'freeze' ? ICE_REACH : 0)) (used.add(t), t.opens?.forEach(swing));
  for (const t of things) if (t.group && !used.has(t) && comes(t)) (used.add(t), more = true); // something may come after it
  for (const t of things) if (t.scene && !used.has(t) && starts(t.scene, t)) (used.add(t), more = true, t.scene.steps.forEach((s) => s.do === 'open' && swing(s.gate)));
  return more;
}

export const JOBS: Record<'hack' | 'repair' | 'freeze', string> = Object.fromEntries((['hack', 'repair', 'freeze'] as PuzzleVerb[]).map((v) => [v, SQUAD.find((c) => c.verb === v)!.name])) as Record<'hack' | 'repair' | 'freeze', string>;

/** Whether such a thing is anywhere: in this place, or in another one of the same level (rooms.ts, `seek`). */
export type Seek = (is: (t: Thing) => boolean) => boolean;

/** What a story thing still needs before it does something, or undefined. */
export function unfinished(things: Thing[], t: Thing, anywhere: Seek = (is) => things.some(is)): string | undefined {
  if (isPuzzle(t.kind)) return t.opens?.length || things.some((o) => (o.scene?.start === 'solved' && o.scene.puzzle === t.id && o.scene.steps.length) || (o.group?.start === 'after' && o.group.after === t.id)) ? undefined : 'It does nothing yet. Choose what it opens.';
  if (isDoor(t.kind)) {
    const row = gateRow(things, t.id).map((g) => g.id), opened = things.some((o) => o.opens?.some((id) => row.includes(id)) || o.scene?.steps.some((s) => s.do === 'open' && row.includes(s.gate)));
    return opened ? undefined : 'Nothing opens it yet, so it stays shut.';
  }
  if (!t.scene) return;
  const { steps, start, puzzle, group } = t.scene;
  if (!steps.length) return 'Nothing happens in it yet.';
  if (start === 'solved' && puzzle === undefined) return 'Choose which puzzle starts it.';
  if (start === 'beaten' && group === undefined) return 'Choose which group has to be beaten.';
  if (start === 'clear' && !anywhere((o) => isDogKind(o.kind) || o.kind === 'group')) return 'There are no enemies to beat, so it never starts.';
  if (start === 'treats' && !anywhere((o) => o.kind === 'treat')) return 'There are no cat treats to find, so it never starts.';
  if (steps.some((s) => s.do === 'open' && s.gate === undefined)) return 'Choose which gate opens.';
  if (steps.some((s) => (s.do === 'say' || s.do === 'title') && !s.text.trim())) return 'A line has no text yet.';
}
