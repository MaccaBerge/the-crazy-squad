// Marcus in the plain picture of the asset library, to drag through what one can walk into. He is drawn before it, in it or
// behind it by the same rules as in the game, and it goes see-through when it hides him.

import type { Card } from '../library/card';
import { shapesOf } from '../library/extras';
import { layersIn, maskOf } from '../library/mask';
import { FEET, gap, shapeOf } from '../world/blocks';
import { reach, roomOf, whereIs, type Where } from '../world/painterly/within';
import type { Art } from './art';

const NAMES: Record<Where, string> = { front: 'In front', inside: 'Inside', behind: 'Behind' };
const HIDDEN = 8, FADED = 0.4; // as in painterlyView.ts

export class Walker {
  /** Px on the picture from its foot to his. */
  x = 0;
  y = 0;
  /** He is dragged now, so nothing is drawn over him. */
  held = false;
  private where: Where = 'front';
  private card?: Card; // he is shown while there is one
  private placed = false;
  private off = { x: 0, y: 0 };
  private cut?: { img: HTMLCanvasElement; mask: Card['mask']; back: HTMLCanvasElement; front: HTMLCanvasElement; /** The alpha of each px. */ solid: Uint8Array; /** 1: before whoever is inside, 2: behind them. */ of: Uint8Array };

  /** Another asset is shown: he waits in front of it. */
  leave() { this.placed = false; }
  /** `x`, `y`: px from the foot of the picture. */
  hit(x: number, y: number) { return !!this.card && Math.abs(x - this.x) < 8 && y > this.y - 25 && y < this.y + 3; }
  grab(p: { x: number; y: number }) { (this.held = true), (this.off = { x: this.x - p.x, y: this.y - p.y }); }
  /** He never stands in what blocks. */
  drag(p: { x: number; y: number }) {
    const c = this.card, x = p.x + this.off.x, y = p.y + this.off.y, [a, b] = [y + x / 2, y - x / 2];
    if (c && !shapesOf(c).some((s) => gap({ x: 0, y: 0, shape: shapeOf(s) }, a, b) < FEET)) (this.x = x), (this.y = y);
  }

  /** Draws the picture and, with a card, him in it. `at`: where a place from the foot is on the canvas. */
  draw(p: CanvasRenderingContext2D, art: Art, c: Card | undefined, img: HTMLCanvasElement, frame: number, picture: (img: HTMLCanvasElement) => void, at: (x: number, y: number) => readonly [number, number], s: number) {
    this.card = c;
    if (!c) return picture(img);
    const room = roomOf(c.floor!, shapesOf(c), { x: 0, y: 0 });
    if (!this.placed) { const { near: [a, b] } = reach(room, 0); (this.placed = true), (this.x = a - b), (this.y = (a + b) / 2 + 14); }
    const where = (this.where = whereIs(room, { x: this.y + this.x / 2, y: this.y - this.x / 2 })), cut = this.layers(c, img);
    const him = () => { const { img: from, x, y, w, h } = art.thing.start, [u, v] = at(this.x, this.y), [cu, cv] = at(this.x, this.y - 2), { contact } = art.painterly; (p.globalAlpha = 0.4), p.drawImage(contact.img, cu - 9 * s, cv - 3 * s, 18 * s, 6 * s), (p.globalAlpha = 1), p.drawImage(from, x, y, w, h, Math.round(u - 16 * s), Math.round(v - 31 * s), w * s, h * s); };
    const over = (part: HTMLCanvasElement, all: boolean) => { if (c.fades && this.hidden(c, cut, img.width, frame, all)) p.globalAlpha = FADED; picture(part), (p.globalAlpha = 1); };
    if (where === 'behind') return him(), over(img, true);
    if (where === 'front') return picture(img), him();
    picture(cut.back), him(), over(cut.front, false);
  }
  /** Where he is, over his head. */
  name(p: CanvasRenderingContext2D, x: number, y: number, s: number, dpr: number) {
    if (!this.card) return;
    (p.font = `600 ${13 * dpr}px 'Figtree Variable', system-ui`), (p.textAlign = 'center'), (p.lineWidth = 4 * dpr), (p.strokeStyle = '#241520'), p.strokeText(NAMES[this.where], x, y - 28 * s), (p.fillStyle = '#fff'), p.fillText(NAMES[this.where], x, y - 28 * s);
  }

  /** Whether most of him is behind it. */
  private hidden(c: Card, { of, solid }: { of: Uint8Array; solid: Uint8Array }, wide: number, frame: number, all: boolean) {
    const [w, h] = c.frame;
    let n = 0;
    for (let v = 2; v <= 20; v += 3) for (let u = -4; u <= 4; u += 4) { const x = Math.floor(c.foot[0] + this.x + u), y = Math.floor(c.foot[1] + this.y - v); if (x >= 0 && y >= 0 && x < w && y < h && solid[y * wide + frame * w + x] > 127 && (all || of[y * w + x] !== 2)) n++; }
    return n >= HIDDEN;
  }
  /** The picture in two: what is behind whoever is inside, and what is in front of them. */
  private layers(c: Card, img: HTMLCanvasElement) {
    if (this.cut?.img === img && this.cut.mask === c.mask) return this.cut;
    const { width, height } = img, [w, h] = c.frame, m = layersIn(c), of = m ? maskOf(m, c.frame) : new Uint8Array(w * h).fill(1), whole = img.getContext('2d')!.getImageData(0, 0, width, height);
    const part = (side: 1 | 2) => {
      const out = document.createElement('canvas'), data = new ImageData(new Uint8ClampedArray(whole.data), width, height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if ((of[y * w + (x % w)] === 2) !== (side === 2)) data.data[(y * width + x) * 4 + 3] = 0;
      (out.width = width), (out.height = height), out.getContext('2d')!.putImageData(data, 0, 0);
      return out;
    };
    return (this.cut = { img, mask: c.mask, back: part(2), front: part(1), of, solid: Uint8Array.from({ length: width * height }, (_, i) => whole.data[i * 4 + 3]) });
  }
}
