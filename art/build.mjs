// Builds every character into public/assets/sprites/<id>.png + <id>.anims.json (art blueprint §4).
// Hand-typed: art/characters/<id>.mjs (Piskel-style route; none left, all four come from PixelLab now).
// PixelLab: art/pixellab/<id>/rotations/<direction>.png and, once made, animations/<idle|walk|run>/<direction>/frame_NNN.png
// (the layout of PixelLab's character ZIP). Every pixel must be a palette color, or the build fails,
// except for characters in OWN_COLORS, whose stills keep PixelLab's colors as generated.
// `node art/build.mjs --preview <dir>` also writes 8× previews there for review.
import fs from 'node:fs';
import path from 'node:path';
import { decode, sheet } from './png.mjs';
import { colors } from './palette.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'public/assets/sprites');
const preview = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : null;
fs.mkdirSync(out, { recursive: true });

function write(id, { frames, palette, anims, size, columns, feet }) {
  fs.writeFileSync(path.join(out, `${id}.png`), sheet(frames, palette, size, columns));
  fs.writeFileSync(path.join(out, `${id}.anims.json`), JSON.stringify({ frameWidth: size, frameHeight: size, feet, anims }, null, 2) + '\n');
  if (preview) fs.writeFileSync(path.join(preview, `${id}-preview.png`), sheet(frames, palette, size, columns, 8, 0x5e9640));
  console.log('built', id);
}

const typed = path.join(import.meta.dirname, 'characters');
for (const file of fs.existsSync(typed) ? fs.readdirSync(typed) : []) {
  write(path.basename(file, '.mjs'), await import(`./characters/${file}`));
}

// PixelLab characters: same sheet layout as the hand-typed ones, one row per drawn direction (left is mirrored in game).
const ROWS = { down: 'south', 'down-side': 'south-east', side: 'east', 'up-side': 'north-east', up: 'north' };
const charOf = new Map(colors.map((c, i) => [c, String.fromCharCode(0x100 + i)]));
const palette = Object.fromEntries([...charOf].map(([c, ch]) => [ch, c]));
/** Kept exactly as PixelLab drew them (Marcus's call): Christian's off-palette skin and suit. */
const OWN_COLORS = new Set(['christian', 'marcus-blade']);
const addColor = (rgb) => {
  const ch = String.fromCharCode(0x100 + charOf.size);
  charOf.set(rgb, ch);
  palette[ch] = rgb;
};

/**
 * A PNG as a hand-typed frame: one char per pixel, '.' transparent.
 * Without `snapTo`, an off-palette or half-transparent pixel throws. With it (a Set of the character's own colors),
 * off-palette pixels become the closest of those, so skin stays skin rather than snapping to the nearest sand.
 */
function frameOf(file, snapTo, stats, ownColors = false) {
  const { w, h, px } = decode(fs.readFileSync(file));
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const i = (y * w + x) * 4;
    if (px[i + 3] === 0) return '.';
    let rgb = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
    if (ownColors && px[i + 3] === 255 && !charOf.has(rgb)) addColor(rgb);
    if (px[i + 3] !== 255 || !charOf.has(rgb)) {
      if (!snapTo) throw new Error(`${file} (${x},${y}): #${rgb.toString(16).padStart(6, '0')} alpha ${px[i + 3]} is not in the palette`);
      rgb = closest(rgb, snapTo);
      stats.snapped++;
    }
    return charOf.get(rgb);
  }).join(''));
}

function closest(rgb, set) {
  const d = (a, b) => (((a >> 16) & 255) - ((b >> 16) & 255)) ** 2 + (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + ((a & 255) - (b & 255)) ** 2;
  return [...set].reduce((best, c) => (d(rgb, c) < d(rgb, best) ? c : best));
}

const plDir = path.join(import.meta.dirname, 'pixellab');
for (const id of fs.existsSync(plDir) ? fs.readdirSync(plDir) : []) {
  const dir = path.join(plDir, id);
  if (!fs.existsSync(path.join(dir, 'rotations'))) continue; // not a character (title/ holds the title's cut-outs)
  // Rotations must be exactly on the palette (or kept as drawn, see OWN_COLORS). PixelLab's template animations can't take a palette and drift,
  // so their frames are snapped onto the colors the rotations use.
  const stills = Object.fromEntries(Object.values(ROWS).map((d) => [d, frameOf(path.join(dir, 'rotations', `${d}.png`), null, null, OWN_COLORS.has(id))]));
  const own = new Set(Object.values(stills).flatMap((f) => [...f.join('')]).filter((c) => c !== '.').map((c) => palette[c]));
  const stats = { snapped: 0 };
  const animOf = (name, d) => {
    const ad = path.join(dir, 'animations', name, d);
    return fs.existsSync(ad) ? fs.readdirSync(ad).filter((f) => f.endsWith('.png')).sort().map((f) => frameOf(path.join(ad, f), own, stats)) : [];
  };
  // Columns per row: the still, then each animation's frames in its own block. Missing animations are left out of anims.json;
  // without an idle animation, idle is the still.
  const ANIMS = { idle: 4, walk: 10, run: 16, jab: 12, cross: 24, kick: 16, slash: 14, backslash: 14, 'heavy-slash': 14, guard: 12, deflect: 16, thrust: 14, spin: 16, shoot: 20 }; // frame rates; walk and run are at full speed, the game scales them with velocity; attacks are timed to the swing by the game
  const rows = Object.entries(ROWS).map(([row, d]) => ({ row, still: stills[d], ...Object.fromEntries(Object.keys(ANIMS).map((a) => [a, animOf(a, d)])) }));
  if (stats.snapped) console.log(`  ${id}: snapped ${stats.snapped} animation pixels onto its own colors`);
  // PixelLab grows a custom animation's canvas round the character (48 px stills, 56 px slash), so every frame is
  // padded to the biggest, centred: the character stays in the same spot.
  const size = Math.max(...rows.flatMap((r) => [r.still, ...Object.keys(ANIMS).flatMap((a) => r[a])]).map((f) => f.length));
  const pad = (f) => {
    const p = (size - f.length) / 2, row = '.'.repeat(size);
    return [...Array(p).fill(row), ...f.map((r) => '.'.repeat(p) + r + '.'.repeat(p)), ...Array(p).fill(row)];
  };
  for (const r of rows) {
    r.still = pad(r.still);
    for (const a of Object.keys(ANIMS)) r[a] = r[a].map(pad);
  }
  const width = Object.fromEntries(Object.keys(ANIMS).map((a) => [a, Math.max(...rows.map((r) => r[a].length))]));
  const columns = 1 + Object.values(width).reduce((s, n) => s + n, 0);
  const blank = rows[0].still.map((r) => '.'.repeat(r.length));
  const frames = [], anims = {};
  rows.forEach((r, i) => {
    frames.push(r.still);
    anims[`idle-${r.row}`] = { frames: [i * columns], frameRate: 1 };
    for (const [a, rate] of Object.entries(ANIMS)) {
      const start = frames.length;
      frames.push(...r[a], ...Array(width[a] - r[a].length).fill(blank));
      if (r[a].length) anims[`${a}-${r.row}`] = { frames: r[a].map((_, k) => start + k), frameRate: rate };
    }
    anims[`walk-${r.row}`] ??= anims[`idle-${r.row}`]; // the game always has a walk to play
  });
  // Empty rows under the feet in the down-facing still, so the game can stand sheets of different sizes on the same spot.
  // Only the middle 8 columns count: a held blade can hang lower than the feet off to one side.
  const mid = (r) => r.slice(size / 2 - 4, size / 2 + 4);
  const feet = [...rows[0].still].reverse().findIndex((r) => /[^.]/.test(mid(r)));
  write(id, { frames, palette, anims, size: blank.length, columns, feet });
}
