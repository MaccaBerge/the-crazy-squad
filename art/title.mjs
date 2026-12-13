// Title art: the squad standing full body (ChatGPT paintings in art/concepts/ref/squad-*.webp, on flat grey), cut
// out by flood-filling the grey from the edges, shrunk to game pixels and reduced to a few dozen colours; a blue
// hologram copy of each, baked with scanlines; the castle backdrop (PixelLab) and the logo (PixelLab cut-out).
// Writes public/assets/title/*.png.
// shortcut: needs `sips` (macOS) to read the .webp files; swap for a decoder package if someone builds art on Windows or Linux.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decode, png } from './png.mjs';

const root = path.resolve(import.meta.dirname, '..');
const ref = path.join(root, 'art/concepts/ref');
const out = path.join(root, 'public/assets/title');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'title-art-'));

export const SQUAD = ['marcus', 'christian', 'kristian', 'jonas']; // left to right in the line-up
// Height in game px: the outer two stand nearer the camera, so taller.
export const HEIGHT = { marcus: 132, christian: 116, kristian: 116, jonas: 132 };
const RIM = { top: [190, 120, 255], side: [255, 150, 80] }; // light from the dome above and the fires either side
const HOLO = [[6, 22, 60], [20, 80, 190], [70, 190, 255], [200, 244, 255]]; // dark to light

/** Area-average shrink, colour weighted by alpha so cut-out edges don't go dark. */
export function shrink({ w, h, px }, tw, th) {
  const res = new Uint8Array(tw * th * 4);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor((x * w) / tw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / tw));
      const y0 = Math.floor((y * h) / th), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / th));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let sy = y0; sy < y1; sy++)
        for (let sx = x0; sx < x1; sx++) {
          const o = (sy * w + sx) * 4, al = px[o + 3];
          r += px[o] * al, g += px[o + 1] * al, b += px[o + 2] * al, a += al, n++;
        }
      res.set(a ? [r / a, g / a, b / a, a / n] : [0, 0, 0, 0], (y * tw + x) * 4);
    }
  return { w: tw, h: th, px: res };
}

/** k-means colour reduction of the opaque pixels, no dithering; alpha snaps to 0 or 255. */
export function reduce(img, k) {
  const { px } = img, idx = [];
  for (let i = 0; i < px.length / 4; i++) if (px[i * 4 + 3] >= 128) idx.push(i);
  else px.set([0, 0, 0, 0], i * 4);
  const col = (i) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
  const sorted = [...idx].sort((a, b) => col(a).reduce((s, v) => s + v) - col(b).reduce((s, v) => s + v));
  let centres = Array.from({ length: k }, (_, j) => col(sorted[Math.floor(((j + 0.5) / k) * sorted.length)]));
  const owner = new Int32Array(idx.length);
  for (let it = 0; it < 10; it++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    idx.forEach((i, n) => {
      const p = col(i);
      let best = 0, bd = Infinity;
      centres.forEach((c, j) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bd) (bd = d), (best = j);
      });
      owner[n] = best;
      sum[best][0] += p[0], sum[best][1] += p[1], sum[best][2] += p[2], sum[best][3]++;
    });
    centres = centres.map((c, j) => (sum[j][3] ? sum[j].slice(0, 3).map((v) => v / sum[j][3]) : c));
  }
  idx.forEach((i, n) => px.set([...centres[owner[n]].map(Math.round), 255], i * 4));
  return img;
}

const read = (file) => decode(fs.readFileSync(file));
const write = (name, { w, h, px }) => fs.writeFileSync(path.join(out, `${name}.png`), png(w, h, px));

/** Clears the flat grey backdrop: flood fill from the edges through grey-ish pixels, so grey inside the figure stays. */
export function keyOut({ w, h, px }) {
  const grey = (i) => {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    return Math.max(r, g, b) - Math.min(r, g, b) <= 14 && r > 95 && r < 165;
  };
  const seen = new Uint8Array(w * h), stack = []; // seen: cleared by the flood
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || !grey(i)) continue;
    seen[i] = 1;
    px[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  // Grey shut in by the figure (between the legs, inside an arm): big patches of exactly the backdrop's grey go too.
  const bg = [0, 1, 2].map((c) => px[c]), same = (i) => !seen[i] && [0, 1, 2].every((c) => Math.abs(px[i * 4 + c] - bg[c]) <= 9);
  const done = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (done[start] || !same(start)) continue;
    const patch = [], todo = [start];
    done[start] = 1;
    while (todo.length) {
      const i = todo.pop(), x = i % w;
      patch.push(i);
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !done[j] && same(j)) (done[j] = 1), todo.push(j);
    }
    if (patch.length > 400) for (const i of patch) px[i * 4 + 3] = 0;
  }
  return { w, h, px };
}

/** Crops to the opaque pixels. */
function trim({ w, h, px }) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  const tw = x1 - x0 + 1, th = y1 - y0 + 1, res = new Uint8Array(tw * th * 4);
  for (let y = 0; y < th; y++) res.set(px.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1 + 1) * 4), y * tw * 4);
  return { w: tw, h: th, px: res };
}

/** Edge pixels facing up or sideways catch the scene's light, so the figure sits in the castle's glow. */
export function rimLight({ w, h, px }) {
  const res = px.slice(), clear = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !px[(y * w + x) * 4 + 3];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (!px[o + 3]) continue;
      const c = clear(x, y - 1) ? RIM.top : clear(x - 1, y) || clear(x + 1, y) ? RIM.side : null;
      if (c) for (let j = 0; j < 3; j++) res[o + j] = Math.round(px[o + j] * 0.55 + c[j] * 0.45);
    }
  return { w, h, px: res };
}

/** The hologram: brightness mapped to a blue ramp, every third row faint (scanlines), the rim lit. */
export function hologram({ w, h, px }) {
  const res = new Uint8Array(px.length), lum = (o) => (px[o] * 0.3 + px[o + 1] * 0.59 + px[o + 2] * 0.11) / 255;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (!px[o + 3]) continue;
      const rim = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1);
      const t = rim ? 1 : Math.min(0.999, Math.pow(lum(o), 0.7) * 1.25) * (HOLO.length - 1), k = Math.floor(Math.min(t, HOLO.length - 1.001));
      const c = HOLO[k].map((v, j) => Math.round(v + (HOLO[k + 1][j] - v) * (t - k)));
      res.set([...c, y % 3 === 0 && !rim ? 90 : 220], o);
    }
  return { w, h, px: res };
}

function build() {
  fs.mkdirSync(out, { recursive: true });
  for (const name of SQUAD) {
    const file = path.join(tmp, `${name}.png`);
    execFileSync('sips', ['-s', 'format', 'png', path.join(ref, `squad-${name}.webp`), '--out', file], { stdio: 'ignore' });
    const full = trim(keyOut(read(file))), h = HEIGHT[name];
    const char = rimLight(reduce(shrink(full, Math.round((full.w * h) / full.h), h), 48));
    write(`squad-${name}`, char);
    write(`holo-${name}`, hologram(char));
  }
  fs.copyFileSync(path.join(ref, 'castle-pixellab.png'), path.join(out, 'castle.png'));
  const logo = read(path.join(ref, 'cutouts/logo-cut.png'));
  write('logo', reduce(shrink(logo, 128, Math.round((128 * logo.h) / logo.w)), 32));
}

if (import.meta.url === `file://${process.argv[1]}`) build();
