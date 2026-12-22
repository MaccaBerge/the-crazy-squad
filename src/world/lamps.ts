// Lamplight in the game: the lanterns and campfires of a level, the glow in the air round them, and the light they
// throw on the scenery. A lit picture gets a tint per corner, so the light falls off across the ground without a
// shader, at any hour. How far it reaches is lighting.ts, shared with the level editor.

import type * as Phaser from 'phaser';
import { FLAMES, LIGHT_ART, paintLight } from './lightArt';
import { blendLamps, flicker, glowShares, lampAt, lampNumbers, lit, type Lamp, type LampColour, type LightKind } from './lighting';
import { STEP } from './iso';
import { mixLight } from '../nature/weather';

type Image = Phaser.GameObjects.Image;
type Four = [number, number, number, number];
/** Scenery that lamps reach: how much light each corner gets and its colour, top left, top right, bottom left, bottom right. */
export interface Lit { img: Image; light: Four; on: Four; lamp: number }

/** The body of a light, which takes the sky's colour like other scenery, and its flame, which doesn't. */
export function addLight(scene: Phaser.Scene, kind: LightKind, at: { x: number; y: number }, depth: number, z: number, colour: LampColour = 'amber') {
  const key = `light:${kind}:${colour}`, { w, h, x, y } = LIGHT_ART[kind];
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.addCanvas(key, paintLight(kind, colour))!;
    for (let f = 0; f <= FLAMES; f++) tex.add(f, 0, f * w, 0, w, h);
  }
  const part = (frame: number, d: number) => scene.add.image(at.x, at.y, key, frame).setOrigin(x / w, y / h).setScale(0.5).setDepth(d).setState(z);
  return { body: part(0, depth), flame: () => part(1, depth + 1e-8) };
}

/** Where a picture's corners are on screen, and the ground each belongs to: [x, y, height of that ground, px above it]. */
function corners(img: Image): [number, number, number, number][] {
  const z = Number(img.state) || 0, k = img.scaleX;
  // A cliff's face can be cropped to its left or right half.
  const { x: from, width } = img.isCropped ? (img as unknown as { _crop: { x: number; width: number } })._crop : { x: 0, width: img.width };
  const a = img.x + (from - img.originX * img.width) * k, b = a + width * k;
  const top = img.y - img.originY * img.displayHeight, bottom = top + img.displayHeight;
  const xs = img.flipX ? [b, a] : [a, b], ys = img.flipY ? [bottom, top] : [top, bottom];
  return ys.flatMap((y) => xs.map((x): [number, number, number, number] => {
    if (img.texture.key === 'valley-cabin') { // its walls run back from the front corner, at (114, 184) in the picture
      const u = (x - (img.x - img.frame.cutX * k)) / k, foot = img.y + (184 - Math.abs(u - 114) / 2) * k;
      return [x, y, z, foot - y];
    }
    if (img.texture.key === 'rooms' ? !/floor|mat|rug|skirt/.test(img.frame.name) : img.originY > 0.5) return [x, y, z, img.y - y]; // standing: all of it belongs to the ground at its foot
    return [x, y, y === bottom && img.texture.key === 'ledge' ? z - STEP : z, 0]; // lying, or a cliff down to the step below
  }));
}

export function lampLight(scene: Phaser.Scene, lamps: Lamp[], scenery: Image[]) {
  const groups: Lit[][] = lamps.map(() => []), numbers = lamps.map(lampNumbers);
  /** Undefined for the many pictures no lamp reaches. */
  const reach = (img: Image): Lit | undefined => {
    const spots = corners(img), sums = [0, 0, 0, 0] as Four, from: { on: number; light: number }[][] = [[], [], [], []];
    let lamp = -1, most = 0.01;
    lamps.forEach((l, n) => {
      const { bright, on } = numbers[n], each = spots.map((s) => bright * lampAt(l, ...s)), total = each.reduce((a, b) => a + b);
      each.forEach((v, i) => { sums[i] = Math.min(1, sums[i] + v); from[i].push({ on, light: v }); });
      if (total > most) (most = total), (lamp = n);
    });
    if (lamp < 0) return;
    const found = { img, light: sums, on: from.map(blendLamps) as Four, lamp };
    groups[lamp].push(found);
    return found;
  };
  const flames = lamps.map((l, n) => ({ x: l.x, y: l.y - numbers[n].height }));
  const share = { air: glowShares(flames, (n) => numbers[n].glow, false), ground: glowShares(lamps, (n) => numbers[n].reach * 0.75, true) };
  const glows = lamps.map((l, n) => {
    const { height, glow, reach: r, air, on } = numbers[n];
    const add = (y: number, w: number, h: number, tint: number) => scene.add.image(l.x, y, 'valley-glow').setDisplaySize(w, h).setDepth(22).setBlendMode('ADD').setTint(tint);
    return { air: add(l.y - height, glow * 2, glow * 2, air), ground: add(l.y, r * 1.5, r * 0.75, mixLight(air, on, 0.25)) };
  });
  return {
    lit: new Map(scenery.flatMap((img) => { const l = reach(img); return l ? [[img, l] as const] : []; })),
    /** Lets the flames flicker: calls `paint` for everything lit by a lamp in view, or by any lamp when `all`. */
    update(t: number, power: number, paint: (l: Lit, strength: number) => void, all: boolean) {
      const view = scene.cameras.main.worldView;
      lamps.forEach((l, n) => {
        const { reach: r, steady, bright } = numbers[n], strength = power * (steady ? 1 : flicker(t, n * 1.7));
        glows[n].air.setAlpha(share.air[n] * Math.min(1, 0.5 * strength * bright));
        glows[n].ground.setAlpha(share.ground[n] * Math.min(1, 0.2 * strength * bright));
        if (!all && (l.x + r < view.left || l.x - r > view.right || l.y + r < view.top || l.y - r > view.bottom)) return;
        for (const g of groups[n]) paint(g, strength);
      });
    },
  };
}

/** Tints a picture from the sky's colour towards lamplight, corner by corner. */
export function tintLit({ img, light, on }: Lit, sky: number, strength: number, onto: (tint: number) => number) {
  const c = light.map((k, i) => onto(lit(sky, k * strength, on[i])));
  img.setTint(c[0], c[1], c[2], c[3]);
}
