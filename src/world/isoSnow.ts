// Snow in the running game: the ground's snow as pictures the light can tint, the tracks people and dogs leave in it, and
// snowy copies of what stands in it. How it looks is decided in snowSurface.ts and snowDress.ts, shared with the editor.

import type * as Phaser from 'phaser';
import type { Vec } from '../movement';
import { STEP, tileAt, type IsoGrid } from './iso';
import { hasSnow } from './snow';
import { dress, type Dress } from './snowDress';
import { isWater, SnowSurface, TILE_ART } from './snowSurface';

type Image = Phaser.GameObjects.Image;
const BLOCK = 8; // tiles per side of one texture, so a footprint only sends a small picture to the graphics card
const EVERY = 1 / 20; // s between those
const STRIDE = 5; // world px between two footprints
const SPREAD = 2; // tiles round painted snow that Jonas' ice can still whiten
const FRESH = 1.6; // how deep his deep freeze lays it

/** Undefined when the level has no snow. */
export function isoSnow(scene: Phaser.Scene, grid: IsoGrid) {
  if (!hasSnow(grid)) return;
  const surface = new SnowSurface(grid), { w: tw, h: th } = TILE_ART, across = Math.ceil(grid.w / BLOCK);
  const width = BLOCK * tw, height = BLOCK * th, webgl = scene.game.renderer.type === 2;
  const near = (i: number, j: number) => {
    for (let y = -SPREAD; y <= SPREAD; y++) for (let x = -SPREAD; x <= SPREAD; x++) if (tileAt(grid, i + x, j + y)?.snow) return true;
    return false;
  };

  function makeBlock(n: number) {
    const key = `snow-${n}`;
    const texture = scene.textures.exists(key) ? scene.textures.get(key)
      : webgl ? scene.textures.addUint8Array(key, new Uint8Array(width * height * 4), width, height)!
      : scene.textures.createCanvas(key, width, height)!;
    const ctx = webgl ? undefined : (texture as Phaser.Textures.CanvasTexture).getContext(), pixels = ctx?.createImageData(width, height);
    const data = pixels?.data ?? (texture.source[0].source as unknown as Uint8Array);
    data.fill(0); // the texture outlives a restart of the level
    for (let f = 0; f < BLOCK * BLOCK; f++) if (!texture.has(String(f))) texture.add(String(f), 0, (f % BLOCK) * tw, Math.floor(f / BLOCK) * th, tw, th);
    return { key, data, dirty: true, send() {
      if (ctx && pixels) ctx.putImageData(pixels, 0, 0), (texture as Phaser.Textures.CanvasTexture).refresh();
      else texture.source[0].update();
    } };
  }
  const blocks = new Map<number, ReturnType<typeof makeBlock>>(), masks = new Map<number, Uint8Array | undefined>(), stale = new Set<number>();

  const place = (i: number, j: number) => ({ block: Math.floor(j / BLOCK) * across + Math.floor(i / BLOCK), frame: (j % BLOCK) * BLOCK + (i % BLOCK) });
  function repaint(i: number, j: number) {
    const { block, frame } = place(i, j), b = blocks.get(block)!, wet = masks.get(j * grid.w + i);
    surface.paint(i, j, b.data, ((frame % BLOCK) * tw + Math.floor(frame / BLOCK) * th * width) * 4, width, wet && ((x, y) => !!wet[y * tw + x]));
    b.dirty = true;
  }
  const change = (tiles: [number, number][]) => { for (const [i, j] of tiles) if (masks.has(j * grid.w + i)) stale.add(j * grid.w + i); };

  /** Which pixels of a tile's shore picture are water. */
  const shores = new Map<Phaser.Textures.Frame, Uint8Array>();
  function shore(frame: Phaser.Textures.Frame) {
    let mask = shores.get(frame);
    if (!mask) {
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, tw, th, 0, 0, tw, th);
      const d = ctx.getImageData(0, 0, tw, th).data;
      shores.set(frame, (mask = Uint8Array.from({ length: tw * th }, (_, i) => +(d[i * 4 + 3] > 0 && isWater(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])))));
    }
    return mask;
  }

  /** The snow over a tile's top at (x, y). `bed`: the shore picture under it, whose water stays open. */
  function cover(i: number, j: number, x: number, y: number, depth: number, bed?: Phaser.Textures.Frame): Image | undefined {
    const t = tileAt(grid, i, j)!;
    if (t.water || t.ramp || !near(i, j)) return;
    masks.set(j * grid.w + i, bed && shore(bed));
    const { block, frame } = place(i, j);
    if (!blocks.has(block)) blocks.set(block, makeBlock(block));
    repaint(i, j);
    return scene.add.image(x, y, blocks.get(block)!.key, String(frame)).setOrigin(0.5, 0).setScale(0.5).setDepth(depth).setState(t.h * STEP); // lamplight reads the height
  }

  const standing: { img: Image; kind: Dress; heavy: boolean }[] = [];
  /** Remembers a picture that stands in snow, to get a snowy copy once the level has its colours. */
  function wear(img: Image, kind: Dress, i: number, j: number) {
    const depth = tileAt(grid, i, j)?.snow;
    if (depth) standing.push({ img, kind, heavy: depth > 1 });
  }
  function dressAll() {
    for (const { img, kind, heavy } of standing) {
      const from = img.texture, key = `${from.key}~snow${heavy ? 2 : 1}`; // starts with the old name, which others look at
      if (!scene.textures.exists(key)) {
        const source = from.getSourceImage() as HTMLImageElement, tex = scene.textures.createCanvas(key, source.width, source.height)!, ctx = tex.getContext();
        ctx.drawImage(source, 0, 0);
        const data = ctx.getImageData(0, 0, source.width, source.height);
        dress(kind, data, heavy);
        ctx.putImageData(data, 0, 0);
        for (const name of from.getFrameNames()) { const f = from.get(name); tex.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight); }
        tex.refresh();
      }
      img.setTexture(key, img.frame.name);
    }
    standing.length = 0;
  }

  const last = new WeakMap<object, Vec & { left: boolean }>();
  /** Someone walks here: a footprint each step, and a furrow where the snow is deep. */
  function walk(who: object, p: Vec) {
    const was = last.get(who);
    if (!was) return void last.set(who, { ...p, left: false });
    const dx = p.x - was.x, dy = p.y - was.y, far = Math.hypot(dx, dy);
    if (far < STRIDE) return;
    last.set(who, { ...p, left: !was.left });
    if (far > STRIDE * 6) return; // moved without walking
    const high = surface.at(p.x, p.y);
    if (!high) return;
    if (high > 110) change(surface.tread(p.x, p.y, 6, 65));
    const side = (was.left ? 1 : -1) * 1.4 / far;
    change(surface.tread(p.x - dy * side, p.y + dx * side, 3, high > 110 ? 110 : 70));
  }

  /** Jonas' deep freeze bursts here. Fresh snow falls round it. */
  function freeze(p: Vec, r: number) {
    change(surface.lay(p.x, p.y, r, FRESH));
  }
  /** Does snow lie here? */
  const lies = (p: Vec) => surface.at(p.x, p.y) > 0;

  /** Is this art pixel of a tile white? */
  const covers = (i: number, j: number, px: number, py: number) => {
    if (!masks.has(j * grid.w + i)) return false;
    const { block, frame } = place(i, j);
    return blocks.get(block)!.data[(((frame % BLOCK) * tw + px) + (Math.floor(frame / BLOCK) * th + py) * width) * 4 + 3] > 0;
  };

  let wait = 0;
  function update(dt: number) {
    wait -= dt;
    if (wait > 0) return;
    wait = EVERY;
    for (const k of stale) repaint(k % grid.w, Math.floor(k / grid.w));
    stale.clear();
    for (const b of blocks.values()) if (b.dirty) b.send(), (b.dirty = false);
  }
  return { cover, covers, wear, dressAll, walk, freeze, lies, update };
}
export type IsoSnow = NonNullable<ReturnType<typeof isoSnow>>;
