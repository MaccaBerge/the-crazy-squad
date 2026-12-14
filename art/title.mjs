// The title's moving squad, from the poster (public/assets/title/poster.webp) and PixelLab's cut-out of each of the four
// (art/pixellab/title/<name>.png, used only for its shape: its pixels are the painting's). For each it writes to
// public/assets/title/:
//   <name>.png        them, cut out, fading softly at the bottom where the painting melts them into the clouds
//   <name>-fill.png   the sky behind them (their shape grown by GROW px, filled with the colours round it), so a sway,
//                     a lean or wind in the hair never shows the painted original
//   <name>-blink.png  their eye shut (the lid's skin over it, the lash line at the bottom), laid over them to blink
//   card-<name>.png   their full-body portrait for the character card (art/concepts/ref/squad-<name>.webp, ChatGPT,
//                     on flat grey), the grey keyed out
//   <name>-wind.png   how much wind moves each pixel (red) and which way (green, blue: x, y, 0.5 = none), for the
//                     title's wind shader (src/fx/wind.ts)
//   <name>-clouds.png clouds in front of their lower body (CLOUD), so they rise out of them and the cut-out's bottom
//                     never shows
// shortcut: needs `sips` (macOS) to read the .webp; swap for a decoder package if someone builds art on Windows or Linux.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decode, png } from './png.mjs';

const dir = path.resolve(import.meta.dirname, '../public/assets/title');
const src = path.resolve(import.meta.dirname, 'pixellab/title');
// Where each cut-out sits in the poster: src/scenes/title/squadTitle.ts has the same.
export const CROP = { marcus: [100, 165], christian: [405, 165], kristian: [815, 165], jonas: [1135, 165] };
const GROW = 7; // px: more than the wind moves anything, or the painted hair would show behind
const FADE = 30; // px over which the bottom fades out
// Below, all in each cut-out's own px.
// PixelLab left out Christian's lower body where the clouds swallow it; this adds it back (but not Shadowpaw's paw on the spear).
const ADD = { christian: [[240, 235], [247, 235], [246, 340], [238, 352], [238, 415], [200, 418], [150, 402], [128, 400], [110, 382], [120, 330], [200, 300]] };
const EYE = { marcus: [198, 90, 12, 6], christian: [214, 87, 9, 5], kristian: [158, 79, 13, 5], jonas: [169, 85, 10, 5] }; // x, y, w, h of the open eye under the lid line
// Wind: fans round a centre: nothing inside r0, full at r1 and beyond, between angles a0–a1 (degrees, 0 = right, 90 =
// down), moving across the fan (so spikes sway sideways, the headband's tails wave up and down); gain scales it.
const WIND = {
  marcus: [{ c: [165, 85], r0: 45, r1: 95, a0: 115, a1: 325, gain: 0.7 }],
  christian: [
    { c: [180, 80], r0: 38, r1: 70, a0: 185, a1: 330, gain: 0.6 },
    { c: [138, 97], r0: 10, r1: 135, a0: 140, a1: 205, gain: 1 }, // the headband's tails
  ],
  kristian: [{ c: [125, 90], r0: 40, r1: 85, a0: 110, a1: 285, gain: 0.7 }],
  jonas: [], // a backwards cap, no hair to blow
};

// Clouds in front of their lower body, in poster px: across x, wisps from `top`, solid from `core` to `bot`, gone by
// `end`. The clouds are the painting's own: from the sky below them (`below`: its first row, and rows per row, under 1
// so they're puffier, as clouds higher up are) or, with no clear sky below, a strip of sky at the same height (`win`,
// mirrored to fill). Kristian needs none: Shadowpaw's cape is in front of him.
// src/scenes/title/squadTitle.ts has each one's x[0], top.
export const CLOUD = {
  marcus: { x: [95, 385], top: 520, core: 565, bot: 606, end: 622, below: [612, 0.76] },
  christian: { x: [435, 652], top: 495, core: 540, bot: 584, end: 600, below: [600, 0.86] },
  jonas: { x: [1150, 1400], top: 545, core: 592, bot: 632, end: 648, win: [1385, 1536] },
};

/** How solid a cloud pixel of brightness L (0–1) is at x, y: solid in the core; towards its edges only the brighter
 * puffs, so the edge follows the clouds' own shapes, and lumpy, so it's never a straight line. */
export function cloudAlpha(b, x, y, L) {
  const side = Math.min(1, (x - b.x[0]) / 40, (b.x[1] - 1 - x) / 40);
  const vert = y < b.core ? (y - b.top) / (b.core - b.top) : y < b.bot ? 1 : (b.end - y) / (b.end - b.bot);
  const c = Math.max(0, Math.min(side, vert));
  return c >= 1 ? 1 : Math.max(0, Math.min(1, (c * (0.5 + lumps(x / 14, y / 7)) + L - 1) * 6));
}

/** Smooth noise, 0–1: a grid of random heights, eased between. */
function lumps(x, y) {
  const h = (i, j) => (Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1 + (Math.sin(i * 127.1 + j * 311.7) < 0 ? 1 : 0);
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = (t) => t * t * (3 - 2 * t);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * s(u), c = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * s(u);
  return a + (c - a) * s(v);
}

function clouds(poster, b) {
  const W = poster.w, w = b.x[1] - b.x[0], h = b.end - b.top, out = new Uint8Array(w * h * 4);
  const rgb = (x, y) => poster.px.subarray((y * W + x) * 4, (y * W + x) * 4 + 3);
  const span = b.win && b.win[1] - b.win[0];
  const src = (x, y) => {
    if (b.below) return [x, Math.round(b.below[0] + (y - b.top) * b.below[1])];
    let k = (x - b.x[0]) % (2 * span);
    if (k >= span) k = 2 * span - 1 - k;
    return [b.win[0] + k, y];
  };
  for (let y = b.top; y < b.end; y++) {
    for (let x = b.x[0]; x < b.x[1]; x++) {
      const col = rgb(...src(x, y)), a = cloudAlpha(b, x, y, (0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2]) / 255);
      out.set([...col, Math.round(255 * a)], ((y - b.top) * w + x - b.x[0]) * 4);
    }
  }
  return png(w, h, out);
}

/**
 * Keys out a flat grey background in place: grey reached from the edges goes clear, and so does any patch of it
 * bigger than `hole` px shut in by them (between the legs); the pixels bordering it fade by how close to that grey
 * they are, so outlines stay soft. Small grey inside them (a buckle, a shoe) stays.
 */
export function keyGrey(w, h, px, tol = 26, hole = 150) {
  const bg = (i) => {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    return Math.max(r, g, b) - Math.min(r, g, b) < 14 && Math.abs((r + g + b) / 3 - 131) < tol;
  };
  const clear = new Uint8Array(w * h), seen = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !bg(start)) continue;
    const patch = [], stack = [start];
    let edge = false;
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % w;
      patch.push(i);
      if (x === 0 || x === w - 1 || i < w || i >= w * (h - 1)) edge = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && bg(j)) (seen[j] = 1), stack.push(j);
    }
    if (edge || patch.length > hole) for (const i of patch) clear[i] = 1;
  }
  for (let i = 0; i < w * h; i++) {
    if (clear[i]) { px[i * 4 + 3] = 0; continue; }
    const x = i % w, edge = (x > 0 && clear[i - 1]) || (x < w - 1 && clear[i + 1]) || (i >= w && clear[i - w]) || (i < w * (h - 1) && clear[i + w]);
    if (!edge) continue;
    const d = Math.hypot(px[i * 4] - 131, px[i * 4 + 1] - 131, px[i * 4 + 2] - 131);
    px[i * 4 + 3] = Math.round(255 * Math.min(1, d / 60));
  }
  return px;
}

/** True if (x, y) is inside the polygon. */
export function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** How much and which way the wind moves the pixel at (x, y): [weight 0–1, dx, dy], the strongest fan wins. */
export function windAt(fans, x, y) {
  let best = [0, 0, 0];
  for (const { c, r0, r1, a0, a1, gain } of fans) {
    const dx = x - c[0], dy = y - c[1], r = Math.hypot(dx, dy);
    let a = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (a < a0) a += 360;
    const edge = Math.min(a - a0, a1 - a); // degrees inside the fan
    const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    const w = gain * smooth((r - r0) / (r1 - r0)) * smooth(edge / 15);
    if (w > best[0]) best = [w, -dy / (r || 1), dx / (r || 1)];
  }
  return best;
}

/** Fills every pixel where `hole` is set from the known pixels round it (push-pull: averages down, then back up). */
export function fillHoles(w, h, rgb, hole) {
  const levels = [];
  let cur = { w, h, p: new Float32Array(w * h * 3), a: new Float32Array(w * h) };
  for (let i = 0; i < w * h; i++) if (!hole[i]) (cur.a[i] = 1), cur.p.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]], i * 3);
  levels.push(cur);
  while (cur.w > 1 || cur.h > 1) {
    const nw = Math.ceil(cur.w / 2), nh = Math.ceil(cur.h / 2), next = { w: nw, h: nh, p: new Float32Array(nw * nh * 3), a: new Float32Array(nw * nh) };
    for (let y = 0; y < cur.h; y++)
      for (let x = 0; x < cur.w; x++) {
        const i = y * cur.w + x, j = (y >> 1) * nw + (x >> 1);
        next.a[j] += cur.a[i];
        for (let c = 0; c < 3; c++) next.p[j * 3 + c] += cur.p[i * 3 + c];
      }
    for (let j = 0; j < nw * nh; j++) if (next.a[j] > 1) { for (let c = 0; c < 3; c++) next.p[j * 3 + c] /= next.a[j]; next.a[j] = 1; } // keep it premultiplied, weight at most 1
    levels.push((cur = next));
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const L = levels[l], up = levels[l + 1];
    for (let y = 0; y < L.h; y++)
      for (let x = 0; x < L.w; x++) {
        const i = y * L.w + x, rest = 1 - L.a[i];
        if (rest <= 0) continue;
        // The coarser level, read smoothly (bilinear) so the fill has no blocks.
        const fx = Math.min(up.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), fy = Math.min(up.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(up.w - 1, x0 + 1), y1 = Math.min(up.h - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
        for (let c = 0; c < 3; c++) {
          const at = (xx, yy) => up.p[(yy * up.w + xx) * 3 + c];
          L.p[i * 3 + c] += rest * ((at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty);
        }
        L.a[i] = 1;
      }
  }
  return levels[0].p;
}

function build() {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'title-art-')), 'poster.png');
  execFileSync('sips', ['-s', 'format', 'png', path.join(dir, 'poster.webp'), '--out', tmp], { stdio: 'ignore' });
  const poster = decode(fs.readFileSync(tmp));
  for (const [name, [x0, y0]] of Object.entries(CROP)) {
    const cut = decode(fs.readFileSync(path.join(src, `${name}.png`))), { w, h } = cut, n = w * h;
    const solid = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) solid[y * w + x] = cut.px[(y * w + x) * 4 + 3] > 0 || (ADD[name] && inside(ADD[name], x, y)) ? 1 : 0;
    let bottom = 0;
    for (let i = 0; i < n; i++) if (solid[i]) bottom = Math.floor(i / w);
    const fadeAt = bottom - FADE, at = (x, y) => ((y0 + y) * poster.w + x0 + x) * 4;
    const out = new Uint8Array(n * 4), rgb = new Uint8Array(n * 3), hole = new Uint8Array(n);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x, o = at(x, y);
        rgb.set(poster.px.subarray(o, o + 3), i * 3);
        if (solid[i]) out.set([...poster.px.subarray(o, o + 3), Math.round(255 * Math.min(1, Math.max(0, (bottom - y) / FADE)))], i * 4);
        // The sky goes in only above the fade: there the painting under them is still them, so they melt into it.
        for (let dy = -GROW; dy <= GROW && !hole[i] && y < fadeAt; dy++)
          for (let dx = -GROW; dx <= GROW; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h && solid[yy * w + xx]) { hole[i] = 1; break; }
          }
      }
    fs.writeFileSync(path.join(dir, `${name}.png`), png(w, h, out));
    const fill = fillHoles(w, h, rgb, hole), sky = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) if (hole[i]) sky.set([...fill.subarray(i * 3, i * 3 + 3)].map(Math.round).concat(255), i * 4);
    fs.writeFileSync(path.join(dir, `${name}-fill.png`), png(w, h, sky));

    const [ex, ey, ew, eh] = EYE[name], blink = new Uint8Array(n * 4);
    // Shut: from the upper lid line down, the lid's skin (shading from the skin above to the cheek below), and the
    // lid line itself, come down to the bottom; the ends half see-through so it doesn't read as a box.
    const rgbAt = (x, y) => poster.px.subarray(at(x, y), at(x, y) + 3);
    for (let x = ex; x < ex + ew; x++) {
      const above = rgbAt(x, ey - 3), below = rgbAt(x, ey + eh + 1), lid = rgbAt(x, ey - 1);
      const alpha = x === ex || x === ex + ew - 1 ? 140 : 255;
      for (let y = ey - 1; y < ey + eh; y++) {
        const t = (y - ey + 1) / eh, line = y === ey + eh - 1 ? 1 : y === ey + eh - 2 ? 0.35 : 0;
        const col = [0, 1, 2].map((c) => Math.round((above[c] * (1 - t) + below[c] * t) * (1 - line) + lid[c] * line));
        blink.set([...col, alpha], (y * w + x) * 4);
      }
    }
    fs.writeFileSync(path.join(dir, `${name}-blink.png`), png(w, h, blink));

    const wind = new Uint8Array(n * 4), enc = (v) => Math.round(127.5 + 127.5 * v);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [k, dx, dy] = windAt(WIND[name], x, y);
        wind.set([Math.round(255 * k), enc(dx), enc(dy), 255], (y * w + x) * 4);
      }
    fs.writeFileSync(path.join(dir, `${name}-wind.png`), png(w, h, wind));
    if (CLOUD[name]) fs.writeFileSync(path.join(dir, `${name}-clouds.png`), clouds(poster, CLOUD[name]));

    const card = path.join(path.dirname(tmp), `card-${name}.png`);
    execFileSync('sips', ['-Z', '720', '-s', 'format', 'png', path.resolve(import.meta.dirname, `concepts/ref/squad-${name}.webp`), '--out', card], { stdio: 'ignore' });
    const full = decode(fs.readFileSync(card));
    fs.writeFileSync(path.join(dir, `card-${name}.png`), png(full.w, full.h, keyGrey(full.w, full.h, full.px)));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) build();
