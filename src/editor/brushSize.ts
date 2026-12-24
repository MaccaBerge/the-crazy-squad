// How wide a brush is, in tiles: any size there is use for, not a few ready ones. Fine steps while it is small, wider ones
// when it is large, so a slider reaches all of them. Made for Erase; other brushes can take it as it is.

/** 0: no brush, only what the pointer is on. */
export const SIZES: readonly number[] = [...Array.from({ length: 21 }, (_, n) => n), ...Array.from({ length: 10 }, (_, n) => 22 + 2 * n), ...Array.from({ length: 12 }, (_, n) => 45 + 5 * n)];
/** The place of a size on the slider. */
export const placeOf = (size: number) => { const i = SIZES.findIndex((s) => s >= size); return i < 0 ? SIZES.length - 1 : i; };
export const sizeBeside = (size: number, by: number) => SIZES[Math.max(0, Math.min(SIZES.length - 1, placeOf(size) + by))];
export const sizeText = (place: number) => { const n = SIZES[place]; return !n ? 'One' : n === 1 ? '1 tile' : `${n} tiles`; };
