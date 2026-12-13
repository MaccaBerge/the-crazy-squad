// The title's moving squad: each of the four is a PixelLab cut-out of the poster (public/assets/title/<name>.png,
// pixel-identical to the painting at the crop below). Under each, the title draws a patch of sky where they stand,
// so a sway or lean never shows the painted original: this writes those patches, <name>-fill.png, filling each
// silhouette (grown by GROW px) with the colours round it.
// shortcut: needs `sips` (macOS) to read the .webp; swap for a decoder package if someone builds art on Windows or Linux.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decode, png } from './png.mjs';

const dir = path.resolve(import.meta.dirname, '../public/assets/title');
export const CROP = { marcus: [100, 165], christian: [405, 165], kristian: [815, 165], jonas: [1135, 165] }; // in the poster; src/scenes/title/squadTitle.ts has the same
const GROW = 2;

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
    const cut = decode(fs.readFileSync(path.join(dir, `${name}.png`))), { w, h } = cut;
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && cut.px[(y * w + x) * 4 + 3] > 0;
    const hole = new Uint8Array(w * h), rgb = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = ((y0 + y) * poster.w + x0 + x) * 4;
        rgb.set(poster.px.subarray(o, o + 3), (y * w + x) * 3);
        for (let dy = -GROW; dy <= GROW && !hole[y * w + x]; dy++) for (let dx = -GROW; dx <= GROW; dx++) if (solid(x + dx, y + dy)) hole[y * w + x] = 1;
      }
    const fill = fillHoles(w, h, rgb, hole), out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) if (hole[i]) out.set([...fill.subarray(i * 3, i * 3 + 3)].map(Math.round).concat(255), i * 4);
    fs.writeFileSync(path.join(dir, `${name}-fill.png`), png(w, h, out));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) build();
