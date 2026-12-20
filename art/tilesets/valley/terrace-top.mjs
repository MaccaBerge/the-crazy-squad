// Gives a PixelLab cliff tileset the meadow grass on top. PixelLab won't join a terrain to itself, so its cliffs come
// with a separate, darker "plateau" grass on the upper level. Every pixel of a tile that still shows that plateau tile
// (same colour at the same spot) is swapped for the meadow tile's pixel there, so both levels show one meadow.
// Usage: node art/tilesets/valley/terrace-top.mjs <tileset.png> <metadata.json> <out.png>
import fs from 'node:fs';
import { decode, png } from '../../png.mjs';

const [src, metaPath, out] = process.argv.slice(2);
const im = decode(fs.readFileSync(src));
const tiles = JSON.parse(fs.readFileSync(metaPath, 'utf8')).tileset_data.tiles;
const only = (v) => tiles.find((t) => Object.values(t.corners).every((c) => c === v)).bounding_box;
const lower = only('lower'), upper = only('upper');
const at = (b, x, y) => ((b.y + y) * im.w + b.x + x) * 4;
let swapped = 0;
const px = Uint8Array.from(im.px);
for (const t of tiles) {
  const b = t.bounding_box;
  if (!Object.values(t.corners).includes('upper')) continue;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const i = at(b, x, y), u = at(upper, x, y), l = at(lower, x, y);
    if (im.px[i] === im.px[u] && im.px[i + 1] === im.px[u + 1] && im.px[i + 2] === im.px[u + 2] && im.px[i + 3] === im.px[u + 3]) {
      for (let k = 0; k < 4; k++) px[i + k] = im.px[l + k];
      swapped++;
    }
  }
}
fs.writeFileSync(out, png(im.w, im.h, px));
console.log(`${out}: ${swapped} plateau pixels swapped for meadow`);
