// Paints everything the inside of a building is made of: floors, walls, and furniture. `node art/rooms.mjs` writes
// public/assets/iso/rooms.png and src/world/roomFrames.json (where each picture is in it and where it stands).
// The furniture is cut out of the painted cabin room (public/assets/iso/cabin-room.png); the rest is painted here in
// that picture's colours. Two art px to a game px, a tile is 64 × 32, like the isometric terrain.
import { readFileSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

const room = decode(readFileSync(new URL('../public/assets/iso/cabin-room.png', import.meta.url)));
const frames = {}; // name → { w, h, ax, ay, px }. (ax, ay): the north corner of the tile it stands on, at floor level.

const picture = (w, h, ax, ay) => ({ w, h, ax, ay, px: new Uint8Array(w * h * 4) });
function dot(f, x, y, c) {
  x += f.ax; y += f.ay;
  if (c === undefined || x < 0 || y < 0 || x >= f.w || y >= f.h) return;
  f.px.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * f.w + x) * 4);
}
const solid = (f, x, y) => x >= 0 && y >= 0 && x < f.w && y < f.h && f.px[(y * f.w + x) * 4 + 3] > 0;
/** The same number for the same place, 0 to 1. */
const rnd = (a, b, c = 0) => { let n = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// Pixels come in pairs, so every slanted line is a clean two-across-one-down. On the floor each pair is one spot (u, v):
// 32 of them to a tile along x and along y. (x, y) here are px from the tile's north corner.
const spot = (x, y) => { const a = Math.floor(x / 2); return [a + y, y - a - 1]; };

// ---------- floors: 16 pictures that repeat every 4 × 4 tiles ----------

const BOARD = [21, 21, 22, 21, 21, 22];
function woodFloor(U, V) {
  let board = 0, from = 0;
  while (U >= from + BOARD[board]) from += BOARD[board++];
  const f = U - from, joint = Math.floor(rnd(board, 7) * 8) * 16 + 5, along = (V - joint + 128) % 128, piece = along < 64 ? board * 2 : board * 2 + 1;
  if (f === 0) return rnd(U, V >> 2) < 0.5 ? 0x5a2f4c : 0x482534;
  if (along % 64 === 0 && f > 1) return 0x482534;
  if (along % 64 === 1 && f > 1) return 0xe0b878;
  if (f === 1) return rnd(U, V >> 3, 2) < 0.6 ? 0xd1a65d : 0xc18c50;
  const base = [0xc78b56, 0xa7734e, 0xb88351, 0xaa7547, 0xc18459, 0xa66d47][piece % 6];
  const grain = rnd(f >> 1, (V + f * 5) >> 3, piece);
  return grain < 0.1 ? [0xb88351, 0x8f5f42, 0xa66d47, 0x925f3c, 0xa7734e, 0x8f5f42][piece % 6] : grain > 0.94 ? 0xc78b56 : base;
}
function stoneFloor(U, V) {
  const row = U >> 5, v = (V + (row % 2) * 16 + 128) % 128, long = v % 64 < 40, f = U % 32, g = long ? v % 64 : v % 64 - 40, n = long ? 40 : 24, at = row * 8 + (v >> 6) * 2 + +long;
  if (f === 0 || g === 0) return 0x2b2a45;
  if (f === 1 || g === 1) return 0x8f909c;
  if (f === 31 || g === n - 1) return 0x4b4c66;
  const base = [0x6c6e80, 0x74768a, 0x63657a, 0x7c7d8c][Math.floor(rnd(at, 3) * 4)], k = rnd(U >> 1, V >> 2, 5);
  return k < 0.05 ? 0x565870 : k > 0.95 ? 0x8a8e97 : base;
}
for (const [look, paint] of [['wood', woodFloor], ['stone', stoneFloor]]) for (let n = 0; n < 16; n++) {
  const f = (frames[`${look}-floor-${n}`] = picture(64, 32, 32, 0));
  for (let y = 0; y < 32; y++) for (let x = -32; x < 32; x++) {
    const [u, v] = spot(x, y);
    if (u >= 0 && v >= 0 && u < 32 && v < 32) dot(f, x, y, paint((n % 4) * 32 + u, (n >> 2) * 32 + v));
  }
}

// ---------- walls: along the west edge of a tile. The north edge is the same picture mirrored ----------

const THICK = 10; // spots
/** `s`: how far along the wall, 0 to 127. `up`: px from the floor. `tall`: how tall the wall is. */
function woodWall(s, up, tall) {
  const log = Math.floor(up / 14), f = up % 14;
  if (up === 0) return 0x090303;
  if (f === 0) return 0x12070d;
  if (f === 13) return rnd(s >> 2, log, 1) < 0.7 ? 0x603d53 : 0x4a242b;
  if (f === 1) return 0x2c151e;
  if (tall - up < 7 && f !== 13) return 0x2c151e;
  const g = rnd((s + f * 3) >> 3, log * 14 + (f >> 1), 9);
  return g < 0.14 ? 0x5f3638 : g < 0.22 ? 0x4a242b : f < 4 ? 0x391d2a : f > 9 ? 0x451d2b : 0x41222f;
}
function stoneWall(s, up, tall) {
  const row = Math.floor(up / 12), f = up % 12, k = (s + (row % 2) * 10 + rowShift(row) + 128) % 128, wide = [18, 24, 20, 26, 22, 18];
  let from = 0, n = 0;
  while (k >= from + wide[n]) from += wide[n++];
  const g = k - from;
  if (up === 0 || f === 0 || g < 2) return 0x17142b;
  if (f === 11) return 0x8a8e97;
  if (f === 1 || g > wide[n] - 3) return 0x41426e;
  const at = rnd(row, n, 4), grain = rnd(s >> 2, up >> 1, 6);
  return grain < 0.05 ? 0x41426e : tall - up < 7 ? 0x3c3d5c : at < 0.3 ? 0x4d4f68 : at > 0.8 ? 0x62647c : 0x565870;
}
const rowShift = (row) => [0, 6, 14, 4, 10, 2, 8, 12, 0, 6][row % 10];
const woodTop = (across, s) => (across === 0 ? 0x3a1c22 : across === THICK - 1 ? 0xe8c46a : across === 1 ? 0xd1a65d : rnd(across, s >> 3, 8) < 0.16 ? 0xa56d55 : rnd(across, s >> 3, 8) > 0.92 ? 0xbc8b5d : 0xc18459);
const stoneTop = (across, s) => (across === 0 ? 0x2b2a45 : across === THICK - 1 ? 0xe0dcc4 : s % 24 < 2 ? 0x8a8e97 : rnd(across, s >> 2, 8) < 0.12 ? 0x9a9a98 : 0xc4c1ae);

const TALL = 112, LOW = 30;
for (const [look, face, top, end] of [['wood', woodWall, woodTop, [0x2c151e, 0x482534, 0x41222f, 0x482534, 0x341921]], ['stone', stoneWall, stoneTop, [0x17142b, 0x41426e, 0x565870, 0x4d4f68, 0x41426e]]]) {
  for (const [size, H] of [['', TALL], ['-low', LOW]]) {
    for (let n = 0; n < 4; n++) {
      const f = (frames[`${look}-wall${size}-${n}`] = picture(32 + THICK, H + 16 + THICK, 32 + THICK, H + THICK));
      for (let x = -32; x < 0; x++) {
        const a = Math.floor(x / 2), foot = -a, s = n * 32 + -2 * a - 1; // the floor begins at row `foot`
        for (let up = 0; up < H; up++) dot(f, x, foot - 1 - up, face(s, up, H));
      }
      for (let y = -THICK; y < 32; y++) for (let x = -32 - THICK; x < 2; x++) { const [u, v] = spot(x, y); if (u >= -THICK && u < 0 && v >= 0 && v < 32) dot(f, x, y - H, top(u + THICK, n * 32 + v)); }
    }
    // The end of a wall, seen from the front.
    const f = (frames[`${look}-end${size}`] = picture(THICK, H + 8, 32 + THICK, H - 8));
    for (let x = -32 - THICK; x < -32; x++) { const a = Math.floor(x / 2), foot = a + 33; for (let up = 0; up < H; up++) dot(f, x, foot - 1 - up, up === 0 || x === -32 - THICK || x === -33 ? 0x090303 : look === 'stone' && up % 12 === 0 ? 0x17142b : pick(end, rnd(x, Math.floor(up / 9), 3) * 0.2 + (x + 32 + THICK) / THICK * 0.8)); }
    // Where two walls meet behind the corner: only its top shows.
    const c = (frames[`${look}-corner${size}`] = picture(THICK * 2 + 4, THICK + 2, THICK + 2, H + THICK));
    for (let y = -THICK; y < 1; y++) for (let x = -THICK - 2; x < THICK + 2; x++) { const [u, v] = spot(x, y); if (u >= -THICK && u < 0 && v >= -THICK && v < 0) dot(c, x, y - H, u === -THICK || v === -THICK ? 0x3a1c22 : top(5, u * 3 + 64)); }
  }
  // The edge of the floor toward the front: the south side, and the darker east side (mirrored when drawn).
  for (const [side, dark] of [['south', 0], ['east', 1]]) {
    const f = (frames[`${look}-skirt-${side}`] = picture(32, 28, 32, -17 + 1));
    const c = look === 'wood' ? (dark ? [0x2c151e, 0x1c0b16, 0x23101a] : [0x5f3638, 0x41222f, 0x482534]) : (dark ? [0x2d2c5a, 0x1f1d40, 0x262450] : [0x565870, 0x3c3d5c, 0x4d4f68]);
    for (let x = -32; x < 0; x++) { const a = Math.floor(x / 2); for (let d = 0; d < 11; d++) dot(f, x, 33 + a + d, d === 10 ? 0x090303 : d === 0 ? c[0] : d === 5 ? c[1] : rnd(x >> 3, d, dark) < 0.2 ? c[1] : c[2]); }
  }
}

// ---------- furniture cut out of the painted room ----------

const inside = (poly, x, y) => { let odd = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i], [bx, by] = poly[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; } return odd; };
const colour = (x, y) => { const o = (y * room.w + x) * 4; return room.px[o + 3] ? (room.px[o] << 16) | (room.px[o + 1] << 8) | room.px[o + 2] : undefined; };
const green = (c) => { const r = c >> 16, g = (c >> 8) & 255, b = c & 255; return g > r + 25 && g > b + 15; };

/** `outline`: corners in the painting, `plants`: boxes where every green pixel comes along too. */
function cut(name, [ax, ay], outline, { more = [], plants = [], drop = () => false } = {}) {
  const at = new Map(), put = (x, y) => { const c = colour(x, y); if (c !== undefined) at.set(`${x},${y}`, drop(x, y, c) ? 0x090303 : c); };
  for (const poly of [outline, ...more]) for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) if (inside(poly, x + 0.5, y + 0.5)) put(x, y);
  for (const [x0, y0, x1, y1] of plants) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (green(colour(x, y) ?? 0)) for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + i, y + j);
  const spots = [...at].map(([k, c]) => [...k.split(',').map(Number), c]), xs = spots.map((s) => s[0]), ys = spots.map((s) => s[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), f = (frames[name] = picture(Math.max(...xs) - x0 + 1, Math.max(...ys) - y0 + 1, ax - x0, ay - y0));
  for (const [x, y, c] of spots) dot(f, x - ax, y - ay, c);
  return f;
}

cut('bookcase', [187, 124], [[131, 80], [183, 54], [196, 60], [196, 135], [191, 135], [191, 129], [147, 151], [147, 159], [143, 159], [131, 153]], { plants: [[136, 66, 155, 82], [170, 50, 193, 64]], more: [[[177, 58], [188, 58], [188, 65], [177, 65]]] });
cut('shelf', [82, 182], [[29, 168], [72, 147], [88, 155], [88, 197], [83, 197], [83, 191], [49, 208], [49, 215], [45, 215], [29, 207]], { plants: [[34, 142, 55, 165]], more: [[[57, 152], [59, 151], [64, 151], [66, 153], [66, 163], [57, 163]], [[64, 147], [67, 144], [75, 144], [77, 147], [77, 158], [64, 158]], [[39, 159], [50, 159], [50, 170], [39, 170]], [[34, 149], [39, 149], [39, 153], [34, 153]]] });
cut('fireplace', [251, 148], [[238, 44], [257, 34], [279, 45], [279, 106], [285, 110], [285, 162], [266, 172], [258, 179], [253, 178], [220, 161], [220, 151], [229, 147], [229, 106], [238, 102]], { drop: (x, y, c) => x > 273 && y > 159 && c >> 16 > 0x90 });
cut('bed', [293, 177], [[274, 163], [277, 161], [280, 163], [280, 168], [298, 159], [298, 154], [301, 151], [304, 154], [304, 162], [309, 163], [316, 168], [343, 182], [343, 178], [346, 176], [349, 178], [349, 208], [343, 208], [343, 201], [328, 208], [328, 219], [321, 219], [321, 208], [280, 188], [280, 194], [274, 194]]);
cut('window-west', [117, 162], [[82, 97], [120, 78], [121, 131], [82, 150]]);
cut('window-north', [296, 176], [[292, 94], [332, 112], [332, 164], [292, 146]]);
cut('rug', [191, 191], [[149, 207], [191, 186], [233, 207], [191, 229]]);

// ---------- furniture painted here ----------

/** A box standing on the floor from spot (u0, v0) to (u1, v1), z0 to z1 px up. Colours: a value, or a function of the place on the face. */
function box(f, [u0, v0, u1, v1], z0, z1, { top, left, right, edge }) {
  const of = (c, ...p) => (typeof c === 'function' ? c(...p) : c);
  for (let y = -80; y < 60; y++) for (let x = -64; x < 64; x++) { const [u, v] = spot(x, y); if (u >= u0 && u < u1 && v >= v0 && v < v1) dot(f, x, y - z1, edge && (u === u1 - 1 || v === v1 - 1) ? edge : of(top, u - u0, v - v0)); }
  for (let x = -80; x < 80; x++) {
    const a = Math.floor(x / 2), u = v1 + 2 * a, v = u1 - 2 * a - 1; // where this column meets each front face
    if (u >= u0 && u < u1) for (let z = z0; z < z1; z++) dot(f, x, v1 + a - z, of(left, u - u0, z - z0));
    if (v >= v0 && v < v1) for (let z = z0; z < z1; z++) dot(f, x, u1 - a - 1 - z, of(right, v - v0, z - z0));
  }
}
/** A dark line round the whole thing. */
function outline(f, c = 0x090303) {
  const edge = [];
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (!solid(f, x, y) && (solid(f, x - 1, y) || solid(f, x + 1, y) || solid(f, x, y - 1) || solid(f, x, y + 1))) edge.push([x, y]);
  for (const [x, y] of edge) dot(f, x - f.ax, y - f.ay, c);
}
const make = (name, w, up, paint, line = true) => { const f = (frames[name] = picture(w, up + 40, w / 2, up)); paint(f); if (line) outline(f); return f; };
const board = (u, v) => (v % 8 === 0 ? 0x5f3638 : rnd(u >> 2, v, 3) < 0.15 ? 0x8f5f42 : 0xa56d55);
const LEG = { top: 0x5f3638, left: 0x5f3638, right: 0x341921 };

make('table', 72, 44, (f) => {
  for (const [u, v] of [[4, 4], [25, 4], [4, 25], [25, 25]]) box(f, [u, v, u + 4, v + 4], 0, 24, LEG);
  box(f, [2, 2, 31, 31], 24, 28, { top: board, left: 0x5f3638, right: 0x41222f, edge: 0xe8c46a });
  // a mug and a book on it
  box(f, [18, 5, 26, 13], 28, 31, { top: 0x5a63b5, left: 0xe8e0c8, right: 0xb8b09a });
  box(f, [8, 19, 13, 24], 28, 36, { top: 0x2c151e, left: 0x7a86d0, right: 0x5a63b5 });
});
make('stool', 40, 30, (f) => {
  for (const [u, v] of [[9, 9], [20, 9], [9, 20], [20, 20]]) box(f, [u, v, u + 3, v + 3], 0, 14, LEG);
  box(f, [7, 7, 25, 25], 14, 17, { top: board, left: 0x5f3638, right: 0x41222f, edge: 0xd1a65d });
});
const planks = (light, dark, line) => (s, z) => {
  const frame = s < 4 || s > 20 || z < 4 || z > 17;
  if (s === 4 || s === 20 || z === 4 || z === 17) return line;
  return frame ? light : Math.abs(s - z - 1) < 3 ? light : Math.abs(s - z - 1) < 4 ? line : z % 5 === 0 ? line : dark;
};
make('crate', 60, 34, (f) => box(f, [3, 3, 28, 28], 0, 22, { top: (u, v) => (u < 4 || v < 4 || u > 20 || v > 20 ? 0xc78b56 : v % 5 === 0 ? 0x5f3638 : 0xa56d55), left: planks(0xa7734e, 0x6b4035, 0x341921), right: planks(0x7a4c3c, 0x41222f, 0x1c0b16), edge: 0xe8c46a }));
make('barrel', 48, 44, (f) => {
  // Round, wider at the middle: stacked ellipses. `y` is down from the middle of the tile.
  const wide = (z) => 13 + Math.round(3 * Math.sin(Math.PI * z / 32));
  for (let z = 0; z <= 32; z++) { const r = wide(z); for (let x = -r; x < r; x++) { const y = Math.round(r / 2 * Math.sqrt(1 - ((x + 0.5) / r) ** 2)), hoop = z === 6 || z === 7 || z === 25 || z === 26, k = (x + r) / (2 * r);
    dot(f, x, 16 + y - z, hoop ? (k < 0.3 ? 0x8a8e97 : k < 0.7 ? 0x565870 : 0x2d2c5a) : Math.floor((k * 7)) !== Math.floor(((x + 1 + r) / (2 * r)) * 7) ? 0x2c151e : k < 0.2 ? 0x8f5f42 : k < 0.45 ? 0xa56d55 : k < 0.75 ? 0x7a4c3c : 0x4a242b); } }
  for (let y = -6; y <= 6; y++) for (let x = -13; x < 13; x++) if (((x + 0.5) / 13) ** 2 + (y / 6.5) ** 2 < 1) dot(f, x, 16 + y - 32, ((x + 0.5) / 11) ** 2 + (y / 5) ** 2 > 1 ? 0xd1a65d : (x + 20) % 6 === 0 ? 0x5f3638 : 0x8f5f42);
});
const leafy = cut('plant', [45, 144], [[39, 160], [50, 160], [50, 171], [39, 171]], { plants: [[34, 142, 55, 163]], more: [[[35, 149], [39, 149], [39, 152], [35, 152]]] });
delete frames.plant;
make('plant', 48, 52, (f) => {
  for (const [u, v] of [[9, 9], [20, 9], [9, 20], [20, 20]]) box(f, [u, v, u + 3, v + 3], 0, 14, LEG);
  box(f, [7, 7, 25, 25], 14, 17, { top: board, left: 0x5f3638, right: 0x41222f, edge: 0xd1a65d });
  for (let y = 0; y < leafy.h; y++) for (let x = 0; x < leafy.w; x++) { const o = (y * leafy.w + x) * 4; if (leafy.px[o + 3]) dot(f, x - 10, y - leafy.h + 4, (leafy.px[o] << 16) | (leafy.px[o + 1] << 8) | leafy.px[o + 2]); }
});
make('mat', 64, 2, (f) => { for (let y = 0; y < 34; y++) for (let x = -32; x < 32; x++) { const [u, v] = spot(x, y), e = Math.min(u - 7, 24 - u, v - 3, 28 - v); if (e >= 0) dot(f, x, y, e === 0 ? 0x6c222d : e === 2 ? 0xffcb77 : (u + v * 3) % 8 < 2 ? 0x6c222d : 0x8c3031); } }, false);

// Shade on the floor: under furniture, and along the foot of a wall (the west edge; the north is mirrored).
const shade = (name, strong) => { const f = (frames[name] = picture(64, 32, 32, 0)); for (let y = 0; y < 32; y++) for (let x = -32; x < 32; x++) { const [u, v] = spot(x, y); if (u >= 0 && v >= 0 && u < 32 && v < 32 && strong(u, v)) f.px.set([44, 18, 62, strong(u, v)], (y * 64 + x + 32) * 4); } };
shade('shade', (u, v) => (u < 1 || v < 1 ? 0 : u > 29 || v > 29 ? 45 : 95));
shade('shade-wall', (u) => (u < 7 ? 120 : u < 12 ? 60 : 0));

// ---------- the sheet ----------

const W = 512, names = Object.keys(frames).sort((a, b) => frames[b].h - frames[a].h), out = {};
let x = 0, y = 0, row = 0;
for (const n of names) {
  const f = frames[n];
  if (x + f.w > W) (x = 0), (y += row + 1), (row = 0);
  (out[n] = { x, y, w: f.w, h: f.h, ax: f.ax, ay: f.ay }), (x += f.w + 1), (row = Math.max(row, f.h));
}
const H = y + row, all = new Uint8Array(W * H * 4);
for (const n of names) { const f = frames[n], o = out[n]; for (let j = 0; j < f.h; j++) all.set(f.px.subarray(j * f.w * 4, (j + 1) * f.w * 4), ((o.y + j) * W + o.x) * 4); }
writeFileSync(new URL('../public/assets/iso/rooms.png', import.meta.url), png(W, H, all));
writeFileSync(new URL('../src/world/roomFrames.json', import.meta.url), `{\n${Object.keys(out).sort().map((n) => `  "${n}": ${JSON.stringify(out[n])}`).join(',\n')}\n}\n`);
console.log(`rooms.png ${W} × ${H}, ${names.length} pictures`);
