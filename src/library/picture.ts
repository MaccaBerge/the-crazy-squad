// Looks at the pixels of a new picture: is it drawn by the rules, and does it fit its description? No screen, so the checker
// outside the app runs the very same code. Colours are the 64 of the Painterly Twilight.

import squad from '../world/painterly/squad-64.json';
import { shapesOf } from './extras';
import { outlineOf } from './shapes';
import { cardText, growing, readCard, type Card } from './card';

/** RGBA bytes, row by row. */
export interface Pixels { w: number; h: number; px: Uint8Array | Uint8ClampedArray }
/** `stops`: it can't go into the library like this. The others are only worth a look. */
export interface Remark { text: string; stops: boolean; fix?: 'colours' | 'same' }

const COLOURS = Object.values(squad).flat().map((c) => parseInt(c.slice(1), 16)), KNOWN = new Set(COLOURS);
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export function nearest(rgb: number): number {
  let best = Infinity, on = COLOURS[0];
  for (const c of COLOURS) {
    const d = ((c >> 16) - (rgb >> 16)) ** 2 + 1.4 * (((c >> 8) & 255) - ((rgb >> 8) & 255)) ** 2 + ((c & 255) - (rgb & 255)) ** 2;
    if (d < best) (best = d), (on = c);
  }
  return on;
}

/** Left, top, right and bottom of what shows, over all pictures of a loop. Right and bottom lie just past the last pixel. */
export function boundsOf({ w, h, px }: Pixels, wide = w): number[] {
  let l = wide, t = h, r = 0, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]) { const i = x % wide; (l = Math.min(l, i)), (r = Math.max(r, i + 1)), (t = Math.min(t, y)), (b = Math.max(b, y + 1)); }
  return r ? [l, t, r, b] : [0, 0, 0, 0];
}

/** The same picture in the 64 colours, with every pixel there or not there. */
export function matchColours(p: Pixels): Pixels {
  const px = new Uint8Array(p.px.length), seen = new Map<number, number>();
  for (let k = 0; k < px.length; k += 4) {
    if (p.px[k + 3] < 128) continue;
    const rgb = (p.px[k] << 16) | (p.px[k + 1] << 8) | p.px[k + 2];
    let c = seen.get(rgb);
    if (c === undefined) seen.set(rgb, (c = nearest(rgb)));
    (px[k] = c >> 16), (px[k + 1] = (c >> 8) & 255), (px[k + 2] = c & 255), (px[k + 3] = 255);
  }
  return { w: p.w, h: p.h, px };
}

/** A number for a picture: the same for the same pixels. */
export function markOf({ w, h, px }: Pixels, mirrored = false): string {
  let a = w * 65599 + h, b = 2166136261;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + (mirrored ? w - 1 - x : x)) * 4, v = px[k + 3] ? ((px[k] << 16) | (px[k + 1] << 8) | px[k + 2]) + 1 : 0;
    (a = Math.imul(a ^ v, 16777619)), (b = Math.imul(b + v, 2654435761) ^ (b >>> 13));
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** How large the squares are that a picture is drawn with, when it was blown up. 1 when it was not. */
function blownUp({ w, h, px }: Pixels): number {
  const at = (x: number, y: number) => { const k = (y * w + x) * 4; return px[k + 3] ? (px[k] << 16) | (px[k + 1] << 8) | px[k + 2] : -1; };
  for (const n of [8, 6, 5, 4, 3, 2]) if (Math.min(w, h) >= n * 4) for (let ox = 0; ox < n; ox++) for (let oy = 0; oy < n; oy++) {
    let same = true;
    for (let y = 0; y < h && same; y++) for (let x = 0; x < w && same; x++) {
      const u = Math.max(0, x - ((x - ox + n) % n)), v = Math.max(0, y - ((y - oy + n) % n)); // the corner of its square
      if (at(x, y) !== at(u, v)) same = false;
    }
    if (same) return n;
  }
  return 1;
}

/** Is the lower edge that of a tile seen from the side? Then a piece of ground was drawn along with it. */
function onPlate({ w, h, px }: Pixels, [l, , r]: number[], wide: number): boolean {
  const low: number[] = [];
  for (let x = l; x < Math.min(r, wide); x++) { let y = h - 1; while (y >= 0 && !px[(y * w + x) * 4 + 3]) y--; low.push(y); }
  const deepest = Math.max(...low), mid = low.reduce((s, y, i) => (y === deepest ? [s[0] + i, s[1] + 1] : s), [0, 0]), middle = mid[0] / mid[1];
  let run = 0;
  for (const side of [-1, 1]) {
    let most = 0;
    for (let from = 0; from <= 8; from++) for (const fall of [0.38, 0.44, 0.5]) {
      const at = (k: number) => low[Math.round(middle) + side * (from + k)], first = at(0);
      let n = 0;
      while (at(n) !== undefined && Math.abs(at(n) - (first - n * fall)) <= 1.3) n++;
      most = Math.max(most, n);
    }
    if (most < 14) return false;
    run += most;
  }
  return run >= 30;
}

/** Bits that touch nothing else, smaller than `most` px. Looked for in the first picture. */
function specks({ w, h, px }: Pixels, wide: number, most: number): number {
  const seen = new Uint8Array(w * h);
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || i % w >= wide || !px[i * 4 + 3]) continue;
    const part = [i];
    seen[i] = 1;
    for (const k of part) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = k % w + dx, y = Math.floor(k / w) + dy, o = y * w + x; if (x >= 0 && y >= 0 && x < wide && y < h && !seen[o] && px[o * 4 + 3]) (seen[o] = 1), part.push(o); }
    if (part.length <= most) n++;
  }
  return n;
}

/** How tall things of a group are, in px over the foot. The squad is about 26. */
const TALL: Record<Card['group'], readonly [number, number]> = { tree: [30, 150], bush: [10, 60], plant: [3, 56], stone: [4, 90], wood: [4, 90], prop: [2, 90], building: [30, 230] };

/** What is right and wrong with a picture. `card`: its description, when that can be read. */
export function look(p: Pixels, card: Card | undefined): Remark[] {
  const out: Remark[] = [], stop = (text: string, fix?: 'colours') => out.push({ text, stops: true, ...(fix ? { fix } : {}) }), note = (text: string) => out.push({ text, stops: false });
  const { w, h, px } = p, wide = card?.frame[0] ?? w, bounds = boundsOf(p, wide), [l, t, r, b] = bounds;
  if (!r) return stop('The picture is empty.'), out;
  if (card && (w !== card.frame[0] * card.frames || h !== card.frame[1])) {
    stop(card.frames > 1 ? `The picture is ${w} × ${h} px. ${card.frames} pictures of ${card.frame.join(' × ')} side by side make ${card.frame[0] * card.frames} × ${card.frame[1]}.` : `The picture is ${w} × ${h} px, but the description says ${card.frame.join(' × ')}.`);
    return out;
  }
  let half = 0, there = 0;
  const strange = new Map<number, number>();
  for (let k = 0; k < px.length; k += 4) {
    const a = px[k + 3];
    if (!a) continue;
    there++;
    if (a < 255) half++;
    const rgb = (px[k] << 16) | (px[k + 1] << 8) | px[k + 2];
    if (!KNOWN.has(rgb)) strange.set(rgb, (strange.get(rgb) ?? 0) + 1);
  }
  if (there === w * h) stop('The background is not see-through. Everything round the drawing must be empty.');
  else if (strange.size || half) {
    const [first] = [...strange].sort((x, y) => y[1] - x[1])[0] ?? [0];
    if (strange.size) stop(`${strange.size} ${strange.size === 1 ? 'colour is' : 'colours are'} not in the Squad 64 palette${strange.size ? `, such as ${hex(first)}. The nearest one there is ${hex(nearest(first))}` : ''}.`, 'colours');
    if (half) stop(`${half} pixels are half see-through. A pixel is either there or not.`, 'colours');
  }
  const size = blownUp(p);
  if (size > 1) stop(`It is drawn in squares of ${size} × ${size} px. Save it at its real size, ${Math.round(w / size)} × ${Math.round(h / size)} px, where one pixel is one pixel.`);
  if (!card) return out;
  const [fx, fy] = card.foot, [bx, by] = card.blocks, deep = Math.max(0, ...shapesOf(card).flatMap(outlineOf).map(([x, y]) => (x + y) * 8)); // px from the foot to the nearest corner of what is solid
  if (fy > b + 2) stop(`The foot is ${fy - b} px under the drawing, so it would float. The lowest pixel is on row ${b - 1}.`);
  else if (!card.lies && b - 1 - fy > Math.max(12, deep + 14)) stop(`The drawing goes ${b - 1 - fy} px below its foot, so it would sink into the ground. The foot is the middle of where it stands, about row ${Math.max(0, b - 1 - Math.round(deep || 4))}.`);
  if (fx < l || fx >= r) stop(`The foot is beside the drawing. The drawing goes from column ${l} to ${r - 1}, and the foot is at ${fx}.`);
  const edges = [[l === 0, 'left'], [t === 0, 'top'], [r === wide, 'right'], [b === h, 'bottom']].flatMap(([on, name]) => (on ? [name as string] : []));
  if (edges.length) note(`It touches the ${edges.join(', ').replace(/, (?=[a-z]+$)/, ' and ')} edge. Is something cut off?`);
  const tall = fy - t, [least, most] = TALL[card.group];
  if (!card.lies && (tall < least || tall > most)) note(`It stands ${tall} px tall. Most of these are ${least} to ${most}, and the squad is about 26.`);
  if (growing(card.group) && onPlate(p, bounds, wide)) note('A piece of ground seems to be drawn under it. It shows as a plate on other ground.');
  const loose = specks(p, wide, 3);
  if (loose) note(`${loose === 1 ? 'A stray speck hangs' : `${loose} stray specks hang`} beside the drawing.`);
  if (bx * 16 + by * 16 > (r - l) + 24) note(`It blocks ${bx} × ${by} tiles, ${Math.round((bx + by) * 16)} px across, but the drawing is only ${r - l} px wide.`);
  if (b - t > 200 || r - l > 220) note('It is very big. It will hide a lot of the level.');
  if (card.frames > 1) {
    const marks = new Set(Array.from({ length: card.frames }, (_, i) => markOf(cutFrame(p, i, wide))));
    if (marks.size === 1) stop('All its pictures are the same, so nothing moves. Take out "frames", or draw the others.');
  }
  return out;
}
export function cutFrame({ w, h, px }: Pixels, i: number, wide: number): Pixels {
  const out = new Uint8Array(wide * h * 4);
  for (let y = 0; y < h; y++) out.set(px.subarray((y * w + i * wide) * 4, (y * w + (i + 1) * wide) * 4), y * wide * 4);
  return { w: wide, h, px: out };
}

/** Another asset, to hold a new one up against. */
export interface Other { id: string; name: string; mark: string; mirrored?: string }

/** Everything about one package: the description, the picture and how they go together. */
export function inspect(stem: string, text: string | undefined, picture: Pixels | undefined, others: readonly Other[] = []): { card?: Card; remarks: Remark[] } {
  const out: Remark[] = [], stop = (t: string) => out.push({ text: t, stops: true });
  let card: Card | undefined;
  if (text === undefined) stop('It has no description yet.');
  else {
    let data: unknown;
    try { data = JSON.parse(text); } catch (e) { stop(`The description can't be read as JSON. ${(e as Error).message}`); }
    if (data !== undefined) { const read = readCard(data); card = read.card; read.wrong.forEach(stop); }
  }
  if (card && card.id !== stem) stop(`The files are called "${stem}", but the id is "${card.id}". They must be the same.`);
  if (!picture) return stop('There is no picture that can be read.'), { card, remarks: out };
  out.push(...look(picture, card));
  const mark = markOf(picture), twin = others.find((o) => o.id !== stem && o.mark === mark), turned = twin ? undefined : others.find((o) => o.id !== stem && o.mirrored === mark);
  if (twin) out.push({ text: `It is the same picture as “${twin.name}”.`, stops: true });
  if (turned) out.push({ text: `It is “${turned.name}” the other way round. The editor can flip things, so one is enough.`, stops: false });
  return { card, remarks: out };
}

/** A first description of a picture that came without one. The group is left for a person to say. */
export function guess(stem: string, p: Pixels): Omit<Card, 'group'> {
  const id = stem.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'new-asset', [l, t, r, b] = boundsOf(p), low: number[] = [];
  for (let y = Math.max(t, b - 5); y < b; y++) for (let x = l; x < r; x++) if (p.px[(y * p.w + x) * 4 + 3]) low.push(x);
  const x = low.length ? Math.round(low.reduce((s, v) => s + v, 0) / low.length) : p.w >> 1;
  return { format: 1, id, name: id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()).slice(0, 40), frame: [p.w, p.h], frames: 1, speed: 8, foot: [x, Math.max(0, b - 4)], blocks: [0, 0], cover: false, lies: false, on: 'land', sways: false, mirror: true, fades: true, words: [], rev: 0, retired: false };
}

/** What a remark is about, whatever its numbers: moving the foot a pixel makes no new one of it. */
export const gist = (r: Remark) => r.text.replace(/\d+/g, '#');
/** The remarks that are left when those that were seen and are fine are taken out. What stops it always stays. */
export const unseen = (all: readonly Remark[], seen: readonly string[] = []) => all.filter((r) => r.stops || !seen.includes(gist(r)));

/** What to send back to whoever drew it. */
export function report(all: readonly { stem: string; remarks: readonly Remark[] }[]): string {
  const bad = all.filter((a) => a.remarks.length);
  return bad.length ? ['Please put these right and send them again, picture and description together. The rules are in ART-RULES.md.', ...bad.map((a) => [`${a.stem}:`, ...a.remarks.map((r) => `- ${r.stops ? '' : 'Look at: '}${r.text}`)].join('\n'))].join('\n\n') : 'Everything is right.';
}
export { cardText };
