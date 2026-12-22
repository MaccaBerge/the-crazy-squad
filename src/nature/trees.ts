import * as Phaser from 'phaser';
import { type MapObject, props } from '../world/spawner';
import { DEPTH } from '../world/constants';
import { clumpOffset, findClumps, UNDER, type Clump } from './leafClumps';
import { isTreeName, TREE_TYPES, type TreeType } from './treeTypes';
import type { Weather, WindParams } from './weather';
import { windAt } from './wind';

// Trees (nature blueprint §5): one sprite each, depth-sorted like actors, a static hitbox at the trunk, leaf clumps
// swaying as whole pieces (DaFluffyPotato's foliage trick) and fading while the player is behind the canopy.

const FADED = 0.45; // canopy alpha while the player is behind it
const FADE_SPEED = 8; // per second

/** Queue every tree image. Call from preload(). */
export function preloadTrees(scene: Phaser.Scene) {
  for (const name of Object.keys(TREE_TYPES)) scene.load.image(`tree:${name}`, `assets/trees/${name}.png`);
}

/** A tree type's still part (the canopy's uncovered shade in place of every clump) and each clump as its own piece. */
interface Parts {
  base: HTMLCanvasElement;
  clumps: { clump: Clump; piece: HTMLCanvasElement; x: number; y: number }[];
  spots: LeafSpot[]; // every clump pixel: where falling leaves come from, and their colour
}

export interface LeafSpot { x: number; y: number; color: number }

/** Where a tree drops leaves from: its canopy's spots in world px, the ground under it, and how many per second. */
export interface LeafSource { left: number; top: number; baseY: number; spots: LeafSpot[]; shed: number; litter: number }

function cutParts(img: HTMLImageElement, type: TreeType): Parts {
  const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const base = canvas(img.width, img.height);
  const ctx = base.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height);
  const src = Uint8ClampedArray.from(data.data);
  const spots: LeafSpot[] = [];
  const clumps = findClumps(src, img.width, img.height, type.swayFrom).map((clump) => {
    const xs = clump.pixels.map((i) => i % img.width), ys = clump.pixels.map((i) => Math.floor(i / img.width));
    const x = Math.min(...xs), y = Math.min(...ys);
    const piece = canvas(Math.max(...xs) - x + 1, Math.max(...ys) - y + 1);
    const pctx = piece.getContext('2d')!;
    const out = pctx.createImageData(piece.width, piece.height);
    for (const i of clump.pixels) {
      const o = ((Math.floor(i / img.width) - y) * piece.width + (i % img.width) - x) * 4;
      out.data.set(src.subarray(i * 4, i * 4 + 4), o);
      spots.push({ x: i % img.width, y: Math.floor(i / img.width), color: (src[i * 4] << 16) | (src[i * 4 + 1] << 8) | src[i * 4 + 2] });
      data.data.set([...UNDER, 255], i * 4);
    }
    pctx.putImageData(out, 0, 0);
    return { clump, piece, x, y };
  });
  ctx.putImageData(data, 0, 0);
  return { base, clumps, spots };
}

interface Tree {
  sprite: Phaser.GameObjects.Image;
  tex: Phaser.Textures.CanvasTexture;
  parts: Parts;
  type: TreeType;
  offsets: Int8Array; // dx, dy per clump as drawn now
  flex: number;
}

/**
 * A tree's shade on the ground: a flat, hard-edged oval a little down-right of the trunk (light is top-left), as wide as
 * most of the canopy, with a darker core. It sits above the grass and the actors, so blades and anyone standing in it
 * are shaded too, and below canopies and roofs. One texture per tree type.
 */
function addShadow(scene: Phaser.Scene, type: string, img: HTMLImageElement, t: TreeType, x: number, y: number) {
  const key = `tree-shadow:${type}`;
  const w = Math.max(10, Math.round(img.width * (t.block ? 1 : 0.9)));
  const h = Math.max(4, Math.round(w * 0.42));
  if (!scene.textures.exists(key)) {
    const c = scene.textures.createCanvas(key, w, h)!;
    const ctx = c.getContext();
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const d = ((px + 0.5 - w / 2) / (w / 2)) ** 2 + ((py + 0.5 - h / 2) / (h / 2)) ** 2;
      if (d > 1) continue;
      ctx.fillStyle = d < 0.5 ? 'rgba(28,20,64,0.42)' : 'rgba(28,20,64,0.26)'; // night blue #1c1440, two steps
      ctx.fillRect(px, py, 1, 1);
    }
    c.refresh();
  }
  const dx = Math.round(w * 0.12);
  return scene.add.image(x + dx, y - Math.round(h * 0.1), key).setDepth(DEPTH.Above - 1);
}

/**
 * A low sun's cast shadow (weather `sun` > 0, Fawndell reference): the tree's own silhouette laid flat on the ground,
 * each pixel pushed away from the sun by its height above the trunk base, so tall trees throw long shadows. One flat
 * night-blue colour at one alpha, so overlapping parts don't stack darker. Like the oval, it sits over the grass and
 * the actors, so anyone standing in it is shaded too. One texture per tree type and sun.
 */
function addLongShadow(scene: Phaser.Scene, type: string, img: HTMLImageElement, t: TreeType, x: number, y: number, w: Pick<Weather, 'sun' | 'sunDir'>) {
  const key = `tree-long-shadow:${type}:${w.sun}:${w.sunDir}`;
  const dx = Math.cos((w.sunDir * Math.PI) / 180) * w.sun, dy = Math.sin((w.sunDir * Math.PI) / 180) * w.sun;
  const pad = Math.ceil(img.height * w.sun) + 2;
  if (!scene.textures.exists(key)) {
    const src = document.createElement('canvas');
    src.width = img.width; src.height = img.height;
    const sctx = src.getContext('2d')!;
    sctx.drawImage(img, 0, 0);
    const alpha = sctx.getImageData(0, 0, img.width, img.height).data;
    const c = scene.textures.createCanvas(key, img.width + 2 * pad, img.height + 2 * pad)!;
    const ctx = c.getContext();
    ctx.fillStyle = 'rgb(28,20,64)'; // night blue #1c1440
    for (let py = 0; py < img.height; py++) for (let px = 0; px < img.width; px++) {
      if (alpha[(py * img.width + px) * 4 + 3] < 128) continue;
      const height = Math.max(0, t.base.y - py);
      ctx.fillRect(Math.round(pad + px + height * dx), Math.round(pad + t.base.y + height * dy * 0.5), 2, 2); // ground is seen at a slant: half as deep
    }
    c.refresh();
  }
  return scene.add.image(x - t.base.x - pad, y - t.base.y - pad, key).setOrigin(0).setAlpha(0.28).setDepth(DEPTH.Above - 1);
}

export class Trees {
  readonly bodies: Phaser.Physics.Arcade.StaticBody[] = [];
  /** Areas dogs can't see through, from trees whose type has blocksSight. */
  readonly sightBlocks: { x: number; y: number; width: number; height: number }[] = [];
  readonly sources: LeafSource[] = [];
  private trees: Tree[] = [];
  private parts = new Map<string, Parts>();
  private shadows: Phaser.GameObjects.Image[] = [];

  /** One tree per point on the map's `Trees` layer; the point is where the trunk meets the ground. */
  constructor(scene: Phaser.Scene, objects: MapObject[], weather?: Pick<Weather, 'sun' | 'sunDir'>) {
    for (const o of objects) {
      if (!isTreeName(o.type)) continue; // the map test rejects unknown types
      const t: TreeType = TREE_TYPES[o.type];
      const x = Math.round(o.x ?? 0), y = Math.round(o.y ?? 0);
      const img = scene.textures.get(`tree:${o.type}`).getSourceImage() as HTMLImageElement;
      if (!this.parts.has(o.type)) this.parts.set(o.type, cutParts(img, t));
      const parts = this.parts.get(o.type)!;
      const key = `tree-sway:${o.id}`;
      if (scene.textures.exists(key)) scene.textures.remove(key); // left over from before a level restart
      const tex = scene.textures.createCanvas(key, img.width, img.height)!; // each tree rustles on its own
      tex.getContext().drawImage(img, 0, 0);
      tex.refresh();
      const sprite = scene.add.image(x, y, tex).setDepth(DEPTH.actors + y);
      this.shadows.push(weather && weather.sun > 0 ? addLongShadow(scene, o.type, img, t, x, y, weather) : addShadow(scene, o.type, img, t, x, y));
      sprite.setOrigin(t.base.x / img.width, t.base.y / img.height);
      const shed = props(o).shed;
      this.sources.push({
        left: x - t.base.x, top: y - t.base.y, baseY: y, spots: parts.spots,
        shed: typeof shed === 'number' ? shed : t.shed,
        litter: t.litter ?? 0,
      });
      if (t.block) this.bodies.push(scene.physics.add.staticBody(x - t.block.w / 2, y - t.block.h, t.block.w, t.block.h));
      if (t.blocksSight) this.sightBlocks.push(t.block ? { x: x - t.block.w / 2, y: y - t.block.h, width: t.block.w, height: t.block.h } : { x: x - 1, y: y - 2, width: 2, height: 2 });
      this.trees.push({ sprite, tex, parts, type: t, offsets: new Int8Array(parts.clumps.length * 2).fill(99), flex: 0.8 + ((o.id * 7919) % 100) / 250 }); // trees differ a little in stiffness
    }
  }

  /** Whether the tree has an opaque pixel at world point (x, y). */
  private covers(s: Phaser.GameObjects.Image, x: number, y: number) {
    const lx = Math.floor(x - (s.x - s.displayOriginX)), ly = Math.floor(y - (s.y - s.displayOriginY));
    if (lx < 0 || ly < 0 || lx >= s.width || ly >= s.height) return false;
    return s.scene.textures.getPixelAlpha(lx, ly, s.texture.key, s.frame.name) > 0;
  }

  /** Moves each leaf clump with the wind where it sits; redraws only when a clump moved. */
  private sway(tree: Tree, t: number, weather: WindParams) {
    const { sprite: s, type, offsets, parts } = tree;
    const left = s.x - s.displayOriginX, top = s.y - s.displayOriginY;
    let changed = false;
    parts.clumps.forEach(({ clump }, k) => {
      const lean = Math.max(-1, Math.min(1, windAt(left + clump.cx, top + clump.cy, t, weather).x * tree.flex));
      const { dx, dy } = clumpOffset(clump, k, lean, t, type.sway, type.swayFrom);
      if (dx !== offsets[k * 2] || dy !== offsets[k * 2 + 1]) (offsets[k * 2] = dx), (offsets[k * 2 + 1] = dy), (changed = true);
    });
    if (!changed) return;
    const ctx = tree.tex.getContext();
    ctx.clearRect(0, 0, tree.tex.width, tree.tex.height);
    ctx.drawImage(parts.base, 0, 0);
    parts.clumps.forEach(({ piece, x, y }, k) => ctx.drawImage(piece, x + offsets[k * 2], y + offsets[k * 2 + 1]));
    tree.tex.refresh();
  }

  /** Sways every tree with the wind and fades canopies the focus (the player's feet) is behind. */
  update(t: number, dt: number, weather: WindParams, focus: { x: number; y: number }) {
    for (const tree of this.trees) {
      const s = tree.sprite;
      this.sway(tree, t, weather);
      const behind = focus.y < s.y && (this.covers(s, focus.x, focus.y - 6) || this.covers(s, focus.x, focus.y - 18));
      s.alpha += ((behind ? FADED : 1) - s.alpha) * Math.min(1, dt * FADE_SPEED);
    }
  }
}
