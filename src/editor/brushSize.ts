// The brush that every tool shares: how it works, its form, and how wide it is, in tiles. Any size there is use for, not a few
// ready ones: fine steps while it is small, wider ones when it is large, so a slider reaches all of them.

/** Brush rubs. Box and shape are drawn round an area. Fill takes all that is joined to a spot, and patch is the eraser's own. */
export interface Brush { how: 'brush' | 'box' | 'shape' | 'fill' | 'patch'; size: number; round: boolean }
export const newBrush = (size: number): Brush => ({ how: 'brush', size, round: true });

/** 0: no brush, only what the pointer is on. */
export const SIZES: readonly number[] = [...Array.from({ length: 21 }, (_, n) => n), ...Array.from({ length: 10 }, (_, n) => 22 + 2 * n), ...Array.from({ length: 12 }, (_, n) => 45 + 5 * n)];
/** The place of a size on the slider. */
export const placeOf = (size: number) => { const i = SIZES.findIndex((s) => s >= size); return i < 0 ? SIZES.length - 1 : i; };
export const sizeBeside = (size: number, by: number) => SIZES[Math.max(0, Math.min(SIZES.length - 1, placeOf(size) + by))];
/** The size after dragging up (or down) this many px from where it was `from`. */
export const sizeAfter = (from: number, up: number) => sizeBeside(from, Math.round(up / 8));
export const sizeText = (place: number) => { const n = SIZES[place]; return !n ? 'One' : n === 1 ? '1 tile' : `${n} tiles`; };

/**
 * Two fingers up or down the trackpad (or a wheel) while Shift is held. A trackpad rolls on after the fingers have left it, so
 * a swipe that began as a size never turns into moving about, and one that began by moving about only turns into a size with
 * a new push.
 */
export class SizeSwipe {
  private sizes = false;
  private at = -Infinity;
  private push = 0;
  private px = 0;

  /** The steps to take, or undefined when this swipe moves the view. */
  by(e: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'shiftKey' | 'timeStamp'>, can: boolean): number | undefined {
    const d = e.deltaY || (e.shiftKey ? e.deltaX : 0), fresh = e.timeStamp - this.at > 200, held = can && e.shiftKey; // with Shift a mouse wheel goes sideways on a Mac
    if (fresh) this.sizes = held;
    else if (held && Math.abs(d) > this.push) this.sizes = true;
    if (fresh || !this.sizes) this.px = 0;
    (this.at = e.timeStamp), (this.push = Math.abs(d));
    if (!this.sizes) return undefined;
    if (!held) return 0;
    this.px += Math.max(-24, Math.min(24, d)); // a notch of a mouse wheel is a hundred px at once
    const steps = Math.trunc(this.px / 12);
    this.px -= steps * 12;
    return steps;
  }
}
