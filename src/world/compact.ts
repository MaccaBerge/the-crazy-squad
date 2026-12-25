// How a gigantic level fits in a file (format 20). A row that repeats itself says so once, and plants nobody changed are four
// characters each instead of a line. Smaller levels keep the format that can be read as a map. No Phaser.

import type { Slices } from '../slices';
import type { Thing } from './levelFile';
import { onTile } from './offGrid';
import { isFlora } from './painterly/pack';

/** "....~~" becomes "(4x.)~~". A row like the one above it becomes nothing at all. */
export const packRows = (rows: readonly string[]) => rows.map((r, i) => (i && r === rows[i - 1] ? '' : r.replace(/(.)\1{5,}/g, (all, c: string) => `(${all.length}x${c})`)));
const MOST = 5000; // characters in a row
export function unpackRows(rows: unknown): string[] | undefined {
  if (!Array.isArray(rows)) return;
  let last = '';
  return rows.map((r) => (last = typeof r === 'string' && r ? r.replace(/\((\d{1,4})x(.)\)/g, (_, n: string, c: string) => c.repeat(Math.min(MOST, +n))) : last));
}

/** Plants by the row they stand in, those that one planted area grew together. */
export interface PlantRows { kinds: string[]; sets: { made?: number; rows: string[] }[] }
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VALUE = new Map([...DIGITS].map((c, i) => [c, i])), STEP = 63, OFF = 8;
const OWN = new Set(['kind', 'x', 'y', 'flip', 'dx', 'dy', 'made']);

/** Has nothing of its own but where it stands. */
function isPlain(t: Thing): boolean {
  if (!isFlora(t.kind)) return false;
  for (const k in t) if (!OWN.has(k) && t[k as keyof Thing]) return false;
  return (t.dx ?? 0) === onTile(t.dx) && (t.dy ?? 0) === onTile(t.dy) && (t.made === undefined || (Number.isInteger(t.made) && t.made >= 0));
}

const PART = 3000; // plants between two moments when the work can wait
/** The plants of a level as rows, and what has to be written out. */
export function* packPlants(things: readonly Thing[], h: number): Slices<{ plants: PlantRows; rest: Thing[] }> {
  const rest: Thing[] = [], sets = new Map<number, Thing[][]>(), found = new Set<string>();
  let n = 0;
  for (const t of things) {
    if (++n % PART === 0) yield;
    if (!isPlain(t) || (!found.has(t.kind) && found.size === 512)) { rest.push(t); continue; }
    found.add(t.kind);
    const made = t.made ?? -1;
    let rows = sets.get(made);
    if (!rows) sets.set(made, (rows = Array.from({ length: h }, () => [])));
    rows[t.y].push(t);
  }
  const kinds = [...found].sort(), number = new Map(kinds.map((k, i) => [k, i]));
  const row = (all: Thing[]) => {
    let out = '', x = 0;
    for (const t of all.sort((a, b) => a.x - b.x)) {
      let gap = t.x - x;
      for (; gap >= STEP; gap -= STEP) out += DIGITS[STEP];
      const n = (number.get(t.kind)! * 2 + (t.flip ? 1 : 0)) * 256 + ((t.dx ?? 0) + OFF) * 16 + (t.dy ?? 0) + OFF;
      (out += DIGITS[gap] + DIGITS[n >> 12] + DIGITS[(n >> 6) & 63] + DIGITS[n & 63]), (x = t.x);
    }
    return out;
  };
  const done: PlantRows['sets'] = [];
  for (const [made, rows] of sets) {
    const out: string[] = [];
    for (const r of rows) { out.push(row(r)); if ((n += r.length + 20) > PART) (n = 0), yield; }
    done.push({ ...(made >= 0 ? { made } : {}), rows: out });
  }
  return { plants: { kinds, sets: done }, rest };
}

/** Throws when anything in it is not as it was written. */
export function unpackPlants(data: unknown, w: number, h: number): Thing[] {
  if (data === undefined) return [];
  const { kinds, sets } = data as PlantRows, out: Thing[] = [], no = () => new Error('The plants of this level can\'t be read.');
  if (!Array.isArray(kinds) || !Array.isArray(sets)) throw no();
  const strange = kinds.find((k) => !isFlora(k));
  if (strange !== undefined) throw new Error(`This level has something unknown in it: ${JSON.stringify(strange)}`);
  for (const { made, rows } of sets) {
    if (!Array.isArray(rows) || rows.length !== h || (made !== undefined && !Number.isInteger(made))) throw no();
    rows.forEach((r, y) => {
      if (typeof r !== 'string') throw no();
      for (let i = 0, x = 0; i < r.length;) {
        const gap = VALUE.get(r[i++]) ?? NaN;
        if (gap === STEP) { x += STEP; continue; }
        const n = ((VALUE.get(r[i]) ?? NaN) * 64 + (VALUE.get(r[i + 1]) ?? NaN)) * 64 + (VALUE.get(r[i + 2]) ?? NaN), kind = kinds[n >> 9], dx = ((n >> 4) & 15) - OFF, dy = (n & 15) - OFF;
        (i += 3), (x += gap);
        if (!(n >= 0) || !(x < w) || kind === undefined) throw no();
        const t: Thing = { kind: kind as Thing['kind'], x, y };
        if (n & 256) t.flip = true;
        if (dx) t.dx = dx;
        if (dy) t.dy = dy;
        if (made !== undefined) t.made = made;
        out.push(t);
      }
    });
  }
  return out;
}
