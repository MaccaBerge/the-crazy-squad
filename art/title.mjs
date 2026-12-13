// Title art from the squad poster (art/concepts/ref/squad-panels.jpg) and its PixelLab cut-outs (ref/cutouts/):
// each character's strip shrunk to game pixels and reduced to a few dozen colours, with the character on a layer
// of its own so the title can lift and light them. Writes public/assets/title/*.png.
// shortcut: needs `sips` (macOS) to read the .jpg; swap for a decoder package if someone builds art on Windows or Linux.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decode, png } from './png.mjs';

const root = path.resolve(import.meta.dirname, '..');
const ref = path.join(root, 'art/concepts/ref');
const out = path.join(root, 'public/assets/title');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'title-art-'));

export const PANEL = { w: 76, h: 163, margin: 12 }; // the strip in game px; the margin is spare sky for a widened panel
const STRIP = { y: 110, w: 256, h: 550 }; // in the poster: each character's strip, head to belt (the cut-outs match)
const SHADOW = [21, 10, 36]; // the sky under a character goes this dark: their shadow when they step forward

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

function build() {
  fs.mkdirSync(out, { recursive: true });
  const { w: pw, h: ph, margin: m } = PANEL;
  for (let i = 0; i < 4; i++) {
    const strip = path.join(tmp, `strip${i}.png`);
    execFileSync('sips', ['-s', 'format', 'png', '-c', String(STRIP.h), String(STRIP.w), '--cropOffset', String(STRIP.y), String(i * STRIP.w), path.join(ref, 'squad-panels.jpg'), '--out', strip], { stdio: 'ignore' });
    const char = shrink(read(path.join(ref, `cutouts/strip${i}-cut.png`)), pw, ph);
    const sky = shrink(read(strip), pw, ph);
    // The sky behind: the character darkened to a shadow, and the edges mirrored out into the spare margin.
    const bg = { w: pw + 2 * m, h: ph, px: new Uint8Array((pw + 2 * m) * ph * 4) };
    for (let y = 0; y < ph; y++)
      for (let x = 0; x < pw + 2 * m; x++) {
        let sx = x - m;
        if (sx < 0) sx = -sx - 1;
        if (sx >= pw) sx = 2 * pw - sx - 1;
        const o = (y * pw + sx) * 4, t = (char.px[o + 3] / 255) * 0.85;
        bg.px.set([0, 1, 2].map((c) => sky.px[o + c] + (SHADOW[c] - sky.px[o + c]) * t).concat(255), (y * bg.w + x) * 4);
      }
    write(`sky${i}`, reduce(bg, 32));
    write(`char${i}`, reduce(char, 32));
  }
  const logo = read(path.join(ref, 'cutouts/logo-cut.png'));
  write('logo', reduce(shrink(logo, 128, Math.round((128 * logo.h) / logo.w)), 32));
}

if (import.meta.url === `file://${process.argv[1]}`) build();
