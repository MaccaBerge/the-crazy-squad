// Choosing in a list of pictures the way every computer does: a click takes one, ⌘ (Ctrl) and a click takes one more or lets it
// go, Shift and a click takes all between, and the arrow keys walk. Only the rules: artDialog.ts has the list.

export interface Choice {
  /** All that are chosen, when it is more than the one that is shown. */
  chosen?: ReadonlySet<string>;
  /** The one that is shown, and where a stretch begins. */
  at?: string;
  from?: string;
  /** Every picture has a box to tick: a click then never lets go of the others. */
  ticking: boolean;
}
export interface Held { shift: boolean; add: boolean }

/** All from one to the other, with both ends, in the order of the list. */
export function between(list: readonly string[], a: string, b: string): string[] {
  const i = list.indexOf(a), j = list.indexOf(b);
  return i < 0 || j < 0 ? [b] : list.slice(Math.min(i, j), Math.max(i, j) + 1);
}
/** One alone is not several, unless they are being ticked. */
function made(c: Choice, all: ReadonlySet<string>, at: string | undefined, from: string | undefined): Choice {
  if (c.ticking || all.size > 1) return { ...c, chosen: all, at, from };
  return { ...c, chosen: undefined, at: [...all][0] ?? at, from };
}
export function clicked(list: readonly string[], c: Choice, key: string, { shift, add }: Held): Choice {
  const before = c.chosen ?? new Set(c.at === undefined ? [] : [c.at]);
  if (shift) {
    const from = [c.from, c.at].find((k) => k !== undefined && list.includes(k)) ?? key;
    return made(c, new Set([...(add || c.ticking ? before : []), ...between(list, from, key)]), key, from);
  }
  if (!add && !c.ticking) return { ...c, chosen: undefined, at: key, from: key };
  const all = new Set(before);
  if (!all.delete(key)) all.add(key);
  return made(c, all, key, key);
}
/** A square was drawn round these. */
export function banded(c: Choice, inside: readonly string[], add: boolean): Choice {
  const all = new Set([...(add || c.ticking ? c.chosen ?? (c.at === undefined ? [] : [c.at]) : []), ...inside]);
  return made(c, all, inside.at(-1) ?? c.at, inside[0] ?? c.from);
}

/** While they are ticked: dragged from one to another, all between are ticked, or let go when the first one was. */
export function swept(list: readonly string[], c: Choice, a: string, b: string): Choice {
  const all = new Set(c.chosen), off = all.has(a);
  for (const k of between(list, a, b)) if (off) all.delete(k); else all.add(k);
  return made(c, all, b, a);
}

export interface Spot { left: number; top: number }
/** Which one an arrow key goes to, by where they stand. */
export function towards(spots: readonly Spot[], i: number, key: string): number {
  if (key === 'Home') return 0;
  if (key === 'End') return spots.length - 1;
  if (i < 0) return 0;
  if (key === 'ArrowLeft') return Math.max(0, i - 1);
  if (key === 'ArrowRight') return Math.min(spots.length - 1, i + 1);
  const here = spots[i], down = key === 'ArrowDown', off = (s: Spot) => (down ? s.top - here.top : here.top - s.top);
  const rows = spots.map(off).filter((d) => d > 4), row = Math.min(...rows);
  if (!rows.length) return i;
  let best = i;
  spots.forEach((s, k) => { if (Math.abs(off(s) - row) < 5 && (best === i || Math.abs(s.left - here.left) < Math.abs(spots[best].left - here.left))) best = k; });
  return best;
}
