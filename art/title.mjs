// The title's moving squad, from the poster (public/assets/title/poster.webp) and PixelLab's cut-out of each of the four
// (art/pixellab/title/<name>.png, used only for its shape: its pixels are the painting's). For each it writes to
// public/assets/title/:
//   <name>.png        them, cut out, fading softly at the bottom where the painting melts them into the clouds
//   <name>-fill.png   the sky behind them (their shape grown by GROW px, filled with the colours round it), so a sway,
//                     a lean or wind in the hair never shows the painted original
//   <name>-lit.png    them again, fading out above where they melt: what their light (hover glow) is drawn from, so
//                     no cool colour shows through where they're see-through over the clouds
//   <name>-blink.png  their eye shut (the lid's skin over it, the lash line at the bottom), laid over them to blink
//   card-<name>.png   their full-body portrait for the character card (art/concepts/ref/squad-<name>.webp, ChatGPT,
//                     on flat grey), the grey keyed out
//   <name>-wind.png   how much wind moves each pixel (red) and which way (green, blue: x, y, 0.5 = none), for the
//                     title's wind shader (src/fx/wind.ts)
//   spear.png         Shadowpaw's spear and paw beside Christian, laid in front of him so he moves behind it
// shortcut: needs `sips` (macOS) to read the .webp; swap for a decoder package if someone builds art on Windows or Linux.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decode, png } from './png.mjs';

const dir = path.resolve(import.meta.dirname, '../public/assets/title');
const src = path.resolve(import.meta.dirname, 'pixellab/title');
// Where each cut-out sits in the poster: src/scenes/title/squadTitle.ts has the same.
export const CROP = { marcus: [100, 165], christian: [405, 165], kristian: [815, 165], jonas: [1123, 165] };
// px of room added each side of PixelLab's cut-out (CROP is the padded corner): Jonas's sleeve touches his crop's edge,
// so the sky behind him and his glow would end there in a straight line.
const PAD = { jonas: 12 };
const GROW = 7; // px: more than the wind moves anything, or the painted hair would show behind
const TAIL_GROW = 2; // px, round Christian's headband tails (their columns end high up, see tail() in build)
const FADE = 30; // px over which the bottom fades out
// Below, all in each cut-out's own px.
// PixelLab left out Christian's lower body where the clouds swallow it; this adds it back: his arm's edge on the left,
// his body on the right up under the spear, and along the bottom the slant where the painting melts him into the clouds.
const ADD = { christian: [[47, 350], [55, 387], [115, 401], [175, 413], [235, 425], [254, 427], [254, 233], [240, 240]] };
// Who fades out up from their own bottom edge, column by column, not up from their lowest row: Christian's slants.
const SLANT = new Set(['christian']);
// Shadowpaw's spear beside Christian, in poster px: where it may be (well round it, its lightning barbs too); in there
// only the spear itself is kept, by spearAlpha, so Christian shows (and lights up) right up to it. squadTitle.ts lays
// it in front of him from SPEAR_AT.
const SPEAR = [[665, 384], [655, 405], [642, 440], [636, 470], [636, 505], [646, 512], [646, 605], [700, 605], [700, 384]];
// Shadowpaw's paw on it: its gold outline is near the colour of the clouds, so it goes by shape (and pawAlpha in it).
const PAW = [[655, 522], [652, 526], [650, 530], [650, 539], [652, 544], [653, 552], [656, 554], [700, 554], [700, 522]];
export const SPEAR_AT = [630, 384];
// Bright cloud lumps toned from yellow to the clouds' warm pink, in poster px (middle x, y, half width, half height):
// the one under the end of Christian's gold stripe reads as a bit of the stripe left behind when he leans in.
const DIM = { christian: [[478, 566, 30, 18]] };
// The end of Christian's gold stripe below the crease by his elbow, in poster px (from, to, half width): it runs on into
// the clouds and showed as a yellow blob when he leaned in; retouched into the dark suit beside it (retouchStripe).
const STRIPE_END = { from: [505, 541], to: [531, 572], r: 14 };
// Below the crease the stripe's end splits in two points, like blades, poking into the clouds: their red goes into the
// clouds round them (blendBlades), more the lower, in this box of poster px (x0, y0, x1, y1).
const BLADES = [503, 549, 540, 576];
const EYE = { marcus: [198, 90, 12, 6], christian: [214, 87, 9, 5], kristian: [158, 79, 13, 5], jonas: [181, 85, 10, 5] }; // x, y, w, h of the open eye under the lid line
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

/** How much a pixel is the spear by its colour: its glow is magenta and its metal dark purple, both bluer against
 * their red than Christian's suit or the clouds. */
export function spearAlpha(r, g, b) {
  return Math.max(0, Math.min(1, (b / Math.max(1, r) - 0.4) / 0.3));
}

/** How much a pixel by Shadowpaw's paw is the paw: its gold rim (yellower than Christian's suit), its shading (darker
 * than his lit red) or the spear; his bright red round it isn't. */
export function pawAlpha(r, g, b) {
  const ramp = (t) => Math.max(0, Math.min(1, t));
  return Math.max(ramp((g - 95) / 20), ramp((225 - r) / 20), spearAlpha(r, g, b));
}

/** How much the poster's pixel x, y is the spear. */
function spearAt(poster, x, y) {
  const o = (y * poster.w + x) * 4;
  const [r, g, b] = poster.px.subarray(o, o + 3);
  if (inside(PAW, x + 0.5, y + 0.5)) return pawAlpha(r, g, b);
  if (!inside(SPEAR, x + 0.5, y + 0.5)) return 0;
  // Dark is the shaft too (its gold binding, its shadows), right of where he reaches; nearer him, only from the
  // crossguard down and a little purple, as his dark red shadows by the spear head aren't.
  if (r + g + b < 200 && (x >= 655 || (x >= 650 && y >= 440 && b > 0.3 * r))) return 1;
  return spearAlpha(r, g, b);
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

/** Smooth value noise in 0..1 at poster px x, y: two sizes of soft lumps, like the clouds' edges. */
export function cloudy(x, y) {
  const hash = (i, j) => { const t = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return t - Math.floor(t); };
  const at = (x, y, s) => {
    const i = Math.floor(x / s), j = Math.floor(y / s), fx = x / s - i, fy = y / s - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), mix = (a, b, t) => a + (b - a) * t;
    return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
  };
  return 0.65 * at(x, y, 14) + 0.35 * at(x, y, 6);
}

/** How much the stripe's end retouch acts at poster px x, y (0..1): from nothing at the crease to all at the tip,
 * fading out to the sides. */
export function stripeWeight({ from, to, r }, x, y) {
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const [ax, ay] = from, dx = to[0] - ax, dy = to[1] - ay, len = Math.hypot(dx, dy);
  const t = ((x - ax) * dx + (y - ay) * dy) / (len * len), side = Math.abs((x - ax) * dy - (y - ay) * dx) / len;
  if (t < 0 || t > 1.15) return 0;
  return smooth(t / 0.6) * smooth((1.15 - t) / 0.15) * smooth(1 - side / r);
}

/** The gold (and bright orange) of the stripe's end blended into the dark suit beside it: each gold pixel goes toward
 * the darker, non-gold colours round it (weighted the darker and the bluer the more), a little darker and plum still,
 * by stripeWeight and by how gold it is; what's already darker (the crease) stays. Changes poster in place. */
export function retouchStripe(poster, end) {
  const ramp = (t) => Math.max(0, Math.min(1, t));
  const { w, h, px } = poster, gold = (o) => ramp((px[o] - 150) / 60) * ramp((px[o + 1] - 20) / 40); // bright orange to gold
  const [x0, x1] = [Math.min(end.from[0], end.to[0]) - end.r - 2, Math.max(end.from[0], end.to[0]) + end.r + 2];
  const [y0, y1] = [Math.min(end.from[1], end.to[1]) - end.r - 2, Math.max(end.from[1], end.to[1]) + end.r + 2];
  const src = px.slice(), R = 5, out = [];
  for (let y = Math.max(R, y0); y <= Math.min(h - 1 - R, y1); y++)
    for (let x = Math.max(R, x0); x <= Math.min(w - 1 - R, x1); x++) {
      const o = (y * w + x) * 4, k = stripeWeight(end, x, y) * gold(o);
      if (k <= 0) continue;
      let m = [0, 0, 0], sum = 0;
      for (let v = -R; v <= R; v++)
        for (let u = -R; u <= R; u++) {
          const q = ((y + v) * w + x + u) * 4, lum = (src[q] * 0.3 + src[q + 1] * 0.59 + src[q + 2] * 0.11) / 255;
          const blue = ramp(src[q + 2] / Math.max(1, src[q]) / 0.4); // the suit's maroon, the plum: what's round it has blue
          const wt = (1 - ramp((src[q] - 150) / 60) * ramp((src[q + 1] - 20) / 40)) * (1 - lum) ** 3 * (0.3 + blue);
          m = m.map((c, j) => c + src[q + j] * wt), (sum += wt);
        }
      if (sum <= 0) continue;
      const [r, g, b] = m.map((c) => c / sum), to = [r * 0.85, g * 0.85, Math.max(b, 0.3 * r) * 0.85]; // crimson-plum, a bit darker
      const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      if (lum(src.subarray(o, o + 3)) <= lum(to)) continue; // already darker (the crease): it stays a thin line
      out.push([o, [0, 1, 2].map((j) => src[o + j] + (to[j] - src[o + j]) * k)]);
    }
  for (const [o, c] of out) px.set(c.map(Math.round), o);
}

/** The red, blue-less points of the stripe's end in the box filled in from the clouds round them, by how low they are
 * (none at the top, all at the bottom) and how red: the shapes dissolve into the clouds. Changes poster in place. */
export function blendBlades(poster, [bx0, by0, bx1, by1]) {
  const M = 8, cx = bx0 - M, cy = by0 - M, cw = bx1 - bx0 + 1 + 2 * M, ch = by1 - by0 + 1 + 2 * M;
  const { w, px } = poster, rgb = new Uint8Array(cw * ch * 3), hole = new Uint8Array(cw * ch), red = new Float32Array(cw * ch);
  const ramp = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => ramp(t) * ramp(t) * (3 - 2 * ramp(t));
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const i = y * cw + x, o = ((cy + y) * w + cx + x) * 4, [r, , b] = px.subarray(o, o + 3);
      rgb.set(px.subarray(o, o + 3), i * 3);
      const inBox = cx + x >= bx0 && cx + x <= bx1 && cy + y >= by0 && cy + y <= by1;
      red[i] = inBox ? ramp((r - 110) / 40) * ramp((0.4 - b / Math.max(1, r)) / 0.15) : 0;
      hole[i] = red[i] > 0 ? 1 : 0;
    }
  const fill = fillHoles(cw, ch, rgb, hole);
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const i = y * cw + x, k = red[i] * smooth((cy + y - by0) / ((by1 - by0) * 0.7));
      if (k <= 0) continue;
      const o = ((cy + y) * w + cx + x) * 4;
      px.set([0, 1, 2].map((j) => Math.round(rgb[i * 3 + j] + (fill[i * 3 + j] - rgb[i * 3 + j]) * k)), o);
    }
}

/** A cloud colour toned from yellow toward warm pink, by f (0..1): less green, a little more blue. */
export function toneDown(r, g, b, f) {
  const yellow = Math.max(0, Math.min(1, (g - 60) / 60)) * f;
  return [r, g - yellow * (g - 60) * 0.8, b + yellow * 35];
}

/** An image with p clear px added left and right. */
export function padSides({ w, h, px }, p) {
  if (!p) return { w, h, px };
  const out = new Uint8Array((w + 2 * p) * h * 4);
  for (let y = 0; y < h; y++) out.set(px.subarray(y * w * 4, (y + 1) * w * 4), (y * (w + 2 * p) + p) * 4);
  return { w: w + 2 * p, h, px: out };
}

function build() {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'title-art-')), 'poster.png');
  execFileSync('sips', ['-s', 'format', 'png', path.join(dir, 'poster.webp'), '--out', tmp], { stdio: 'ignore' });
  const poster = decode(fs.readFileSync(tmp));
  // In memory: the poster file is untouched; the cut-outs and the sky behind them use the retouched one.
  const painted = poster.px.slice();
  retouchStripe(poster, STRIPE_END);
  blendBlades(poster, BLADES);
  for (const [name, [x0, y0]] of Object.entries(CROP)) {
    const cut = padSides(decode(fs.readFileSync(path.join(src, `${name}.png`))), PAD[name] ?? 0), { w, h } = cut, n = w * h;
    const solid = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) solid[y * w + x] = cut.px[(y * w + x) * 4 + 3] > 0 || (ADD[name] && inside(ADD[name], x, y)) ? 1 : 0;
    const low = new Int32Array(w); // each column's bottom
    for (let i = 0; i < n; i++) if (solid[i]) low[i % w] = Math.floor(i / w);
    // A column whose bottom is high up ends in something else (a headband tail's tip): that fades with the body.
    // His headband tails: the run of columns from his left edge that end high up.
    const tails = SLANT.has(name) ? low.findIndex((b) => b > h * 0.6) : 0, tail = (x) => x < tails;
    const lowest = Math.max(...low);
    const bottomAt = (x) => (tail(x) ? lowest : SLANT.has(name) ? low[x] : lowest);
    // How far up from their bottom, in fades: 0 at the bottom, 1 where the fade ends. A slanted bottom fades longer and
    // along a cloudy, uneven line: a straight one shows as a cut when he leans in and lights up.
    const upAt = SLANT.has(name)
      ? (x, y) => (bottomAt(x) - y + 16 * (cloudy(x0 + x, y0 + y) - 0.5)) / (FADE * 1.5)
      : (x, y) => (bottomAt(x) - y) / FADE;
    // How far the sky behind grows: TAIL_GROW by the tails, widening to GROW past them, so the edge has no step.
    const growAt = (x) => (tails <= 0 ? GROW : Math.min(GROW, Math.round(TAIL_GROW + Math.max(0, x - tails + 1) / 3)));
    const at = (x, y) => ((y0 + y) * poster.w + x0 + x) * 4;
    const out = new Uint8Array(n * 4), lit = new Uint8Array(n * 4), rgb = new Uint8Array(n * 3), hole = new Uint8Array(n);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x, o = at(x, y);
        rgb.set(poster.px.subarray(o, o + 3), i * 3);
        // The spear, in front of Christian, is no part of him: he's see-through as much as it's solid, and the painting
        // (the spear) stays under him there, so no copy of it moves or lights up with him.
        const spear = spearAt(poster, x0 + x, y0 + y);
        if (solid[i]) {
          const up = upAt(x, y);
          out.set([...poster.px.subarray(o, o + 3), Math.round(255 * (1 - spear) * Math.min(1, Math.max(0, up)))], i * 4);
          lit.set([...poster.px.subarray(o, o + 3), Math.round(255 * (1 - spear) * Math.min(1, Math.max(0, up - 1)))], i * 4);
        }
        // The sky goes in only above the fade: there the painting under them is still them, so they melt into it.
        // Round a headband tail the sky is grown only a little and round: its outline follows the painting, and a
        // square GROW of blur round its tip shows as a soft patch in the sharp clouds.
        const g = growAt(x);
        for (let dy = -g; dy <= g && !hole[i] && upAt(x, y) > 1 && spear < 0.05; dy++)
          for (let dx = -g; dx <= g; dx++) {
            if (g < GROW && dx * dx + dy * dy > g * g) continue;
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h && solid[yy * w + xx]) { hole[i] = 1; break; }
          }
      }
    fs.writeFileSync(path.join(dir, `${name}.png`), png(w, h, out));
    fs.writeFileSync(path.join(dir, `${name}-lit.png`), png(w, h, lit));
    const fill = fillHoles(w, h, rgb, hole), sky = new Uint8Array(n * 4);
    // By the spear, the painting itself: he's see-through where the spear is, and when he drifts (up to ~5 px) the blur
    // would show through; so 8 px past it too, or the line where blur meets painting would.
    const bySpear = (i) => {
      const x = x0 + (i % w) + 0.5, y = y0 + Math.floor(i / w) + 0.5;
      return [0, 4, 8].some((d) => inside(SPEAR, x + d, y) || inside(PAW, x + d, y));
    };
    for (let i = 0; i < n; i++) if (hole[i]) sky.set([...(bySpear(i) ? rgb : fill).subarray(i * 3, i * 3 + 3)].map(Math.round).concat(255), i * 4);
    // Where the poster is retouched, the sky behind shows the retouched one, whole, so the original can't show through.
    for (let i = 0; i < n; i++) {
      const o = ((y0 + Math.floor(i / w)) * poster.w + x0 + (i % w)) * 4;
      if (hole[i] || [0, 1, 2].every((k) => poster.px[o + k] === painted[o + k])) continue;
      const a = sky[i * 4 + 3] / 255;
      sky.set([0, 1, 2].map((k) => Math.round(rgb[i * 3 + k] * (1 - a) + sky[i * 4 + k] * a)).concat(255), i * 4);
    }
    for (const [cx, cy, rx, ry] of DIM[name] ?? [])
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const d = Math.hypot((x0 + x - cx) / rx, (y0 + y - cy) / ry), i = y * w + x;
          if (d >= 1 || hole[i] || bySpear(i)) continue;
          const f = (1 - d) * (1 - d) * (3 - 2 * (1 - d)), a = sky[i * 4 + 3] / 255; // smooth to 0 at the edge
          const c = [0, 1, 2].map((k) => rgb[i * 3 + k] * (1 - a) + sky[i * 4 + k] * a); // what shows there now
          sky.set([...toneDown(...c, f)].map(Math.round).concat(255), i * 4);
        }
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

    const card = path.join(path.dirname(tmp), `card-${name}.png`);
    execFileSync('sips', ['-Z', '720', '-s', 'format', 'png', path.resolve(import.meta.dirname, `concepts/ref/squad-${name}.webp`), '--out', card], { stdio: 'ignore' });
    const full = decode(fs.readFileSync(card));
    fs.writeFileSync(path.join(dir, `card-${name}.png`), png(full.w, full.h, keyGrey(full.w, full.h, full.px)));
  }

  const [sx, sy] = SPEAR_AT, sw = 700 - sx, sh = 605 - sy, spear = new Uint8Array(sw * sh * 4);
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      const o = ((sy + y) * poster.w + sx + x) * 4;
      spear.set([...poster.px.subarray(o, o + 3), Math.round(255 * spearAt(poster, sx + x, sy + y))], (y * sw + x) * 4);
    }
  fs.writeFileSync(path.join(dir, 'spear.png'), png(sw, sh, spear));
}

if (import.meta.url === `file://${process.argv[1]}`) build();
