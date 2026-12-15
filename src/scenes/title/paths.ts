/**
 * The lines of a picture as paths: where its brightness changes sharply (its outline and the lines inside it), on a
 * grid of `cell` px, chained into runs of touching cells. Each path is a list of [x, y] in the picture's px (cell
 * middles), at least `min` cells long. Lightning runs along them on the title.
 */
export function edgePaths(rgba: Uint8ClampedArray, w: number, h: number, cell = 3, threshold = 0.35, min = 6): number[][][] {
  // Brightness, premultiplied by alpha: outside the picture is dark, so its outline is a line too.
  const lum = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    const i = (y * w + x) * 4;
    return ((0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]) / 255) * (rgba[i + 3] / 255);
  };
  const cw = Math.ceil(w / cell), ch = Math.ceil(h / cell), on = new Uint8Array(cw * ch);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = lum(x + 1, y - 1) + 2 * lum(x + 1, y) + lum(x + 1, y + 1) - lum(x - 1, y - 1) - 2 * lum(x - 1, y) - lum(x - 1, y + 1);
      const gy = lum(x - 1, y + 1) + 2 * lum(x, y + 1) + lum(x + 1, y + 1) - lum(x - 1, y - 1) - 2 * lum(x, y - 1) - lum(x + 1, y - 1);
      if (Math.hypot(gx, gy) > threshold) on[Math.floor(y / cell) * cw + Math.floor(x / cell)] = 1;
    }
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < cw && y < ch && on[y * cw + x] === 1;
  const around = (x: number, y: number) => {
    const n: number[][] = [];
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]) if (at(x + dx, y + dy)) n.push([x + dx, y + dy]);
    return n;
  };
  // Walk from ends first (cells with one neighbour), so paths start at their tips, then whatever is left (loops).
  const starts: number[][] = [];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (at(x, y)) starts.push([x, y, around(x, y).length]);
  starts.sort((a, b) => a[2] - b[2]);
  const paths: number[][][] = [];
  for (const [sx, sy] of starts) {
    if (!at(sx, sy)) continue;
    const path: number[][] = [];
    let x = sx, y = sy, dx = 0, dy = 0;
    for (;;) {
      on[y * cw + x] = 2; // taken
      path.push([(x + 0.5) * cell, (y + 0.5) * cell]);
      const next = around(x, y);
      if (!next.length) break;
      next.sort((a, b) => (b[0] - x) * dx + (b[1] - y) * dy - ((a[0] - x) * dx + (a[1] - y) * dy)); // keep going straight
      [dx, dy] = [next[0][0] - x, next[0][1] - y];
      [x, y] = next[0];
    }
    if (path.length >= min) paths.push(path);
  }
  return paths;
}

/**
 * Where to jump from the end of a path: the nearest point on another path within `reach` px of [x, y], and which way
 * to run along it (away from its end, if it's at one). Nothing in reach: undefined.
 */
export function nearestOther(paths: number[][][], from: number[][], x: number, y: number, reach = 12) {
  let best: { path: number[][]; i: number; dir: number } | undefined, bestD = reach;
  for (const path of paths) {
    if (path === from) continue;
    for (let i = 0; i < path.length; i++) {
      const d = Math.hypot(path[i][0] - x, path[i][1] - y);
      if (d <= bestD) (bestD = d), (best = { path, i, dir: i === 0 ? 1 : i === path.length - 1 ? -1 : Math.random() < 0.5 ? -1 : 1 });
    }
  }
  return best;
}

/**
 * The outline of one part of a picture, such as a stick, as one smooth closed loop going clockwise on screen: flood
 * out from every pixel `seed` picks, through pixels `grow` allows (both see r, g, b, x, y of opaque pixels only),
 * fill any holes, grow it a pixel, then walk round its outside edge. Empty if nothing was found.
 */
export function regionOutline(
  rgba: Uint8ClampedArray, w: number, h: number,
  seed: (r: number, g: number, b: number, x: number, y: number) => boolean,
  grow: (r: number, g: number, b: number, x: number, y: number) => boolean,
): number[][] {
  const ok = (test: typeof seed, x: number, y: number) => {
    const i = (y * w + x) * 4;
    return rgba[i + 3] > 200 && test(rgba[i], rgba[i + 1], rgba[i + 2], x, y);
  };
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const flood = (m: Uint8Array, todo: number[], can: (x: number, y: number) => boolean) => {
    while (todo.length) {
      const y = todo.pop()!, x = todo.pop()!;
      for (const [dx, dy] of N4) {
        const nx = x + dx, ny = y + dy;
        if (inside(nx, ny) && !m[ny * w + nx] && can(nx, ny)) (m[ny * w + nx] = 1), todo.push(nx, ny);
      }
    }
  };
  const m = new Uint8Array(w * h), todo: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ok(seed, x, y)) (m[y * w + x] = 1), todo.push(x, y);
  flood(m, todo, (x, y) => ok(grow, x, y));
  // Fill holes: whatever the outside can't reach is part of it.
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (!m[y * w + x] && !out[y * w + x]) (out[y * w + x] = 1), todo.push(x, y);
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (!m[y * w + x] && !out[y * w + x]) (out[y * w + x] = 1), todo.push(x, y);
  flood(out, todo, (x, y) => !m[y * w + x]);
  const at = (x: number, y: number) => inside(x, y) && (!out[y * w + x] || N4.some(([dx, dy]) => inside(x + dx, y + dy) && !out[(y + dy) * w + x + dx] && m[(y + dy) * w + x + dx])); // filled, and a pixel bigger
  // Walk round it (Moore neighbour tracing), clockwise from its top-left pixel.
  let s: number[] | undefined;
  for (let y = 0; y < h && !s; y++) for (let x = 0; x < w; x++) if (at(x, y)) { s = [x, y]; break; }
  if (!s) return [];
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const loop = [s];
  let p = s, back = 4; // came in from the west
  for (let n = 0; n < w * h; n++) {
    let k = -1;
    for (let i = 1; i <= 8; i++) if (at(p[0] + D[(back + i) % 8][0], p[1] + D[(back + i) % 8][1])) { k = (back + i) % 8; break; }
    if (k < 0) break;
    const q = [p[0] + D[k][0], p[1] + D[k][1]], b = [p[0] + D[(k + 7) % 8][0], p[1] + D[(k + 7) % 8][1]];
    back = D.findIndex(([dx, dy]) => q[0] + dx === b[0] && q[1] + dy === b[1]);
    p = q;
    if (p[0] === s[0] && p[1] === s[1]) break;
    loop.push(p);
  }
  // Smooth the pixel steps away, and keep every other point.
  const L = loop.length, smooth: number[][] = [];
  for (let i = 0; i < L; i += 2) {
    let sx = 0, sy = 0;
    for (let j = -2; j <= 2; j++) (sx += loop[(i + j + L) % L][0]), (sy += loop[(i + j + L) % L][1]);
    smooth.push([sx / 5, sy / 5]);
  }
  return smooth;
}
