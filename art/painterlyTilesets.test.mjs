import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { decode } from './png.mjs';

const at = new URL('../public/assets/iso/tilesets/', import.meta.url);
const legal = new Set(readFileSync(new URL('../public/art-kit/squad-64.hex', import.meta.url), 'utf8').match(/[0-9a-f]{6}/gi).map((c) => parseInt(c, 16)));

it('every tileset is as big as it says, in the 64 colours, with no half clear px', () => {
  for (const id of existsSync(at) ? readdirSync(at) : []) {
    const d = JSON.parse(readFileSync(new URL(`${id}/${id}.json`, at), 'utf8')), { w, h, px } = decode(readFileSync(new URL(`${id}/${id}.png`, at)));
    expect([d.id, w, h], id).toEqual([id, ...d.size]);
    const wrong = new Set();
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] && (px[i + 3] < 255 || !legal.has((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]))) wrong.add([...px.subarray(i, i + 4)].join());
    expect([...wrong], id).toEqual([]);
  }
});

/** Where the rim of a piece is, px from the top of its picture, at each px from its left end. Its foot lies the same way, 16 px lower for each step. */
const rims = { wide: (x) => 8 + (x >> 1), narrow: (x) => 8 + (x >> 1), outside: (x) => (x < 16 ? 8 + (x >> 1) : 15 - ((x - 16) >> 1)), inside: (x) => (x < 16 ? 15 - (x >> 1) : 8 + ((x - 16) >> 1)) };

it('every piece of a cliff fills its side of the land, and joins what stands beside it', () => {
  for (const id of existsSync(at) ? readdirSync(at) : []) {
    const d = JSON.parse(readFileSync(new URL(`${id}/${id}.json`, at), 'utf8'));
    if (d.kind !== 'cliff') continue;
    const { w, px } = decode(readFileSync(new URL(`${id}/${id}.png`, at))), wrong = new Set();
    let top = 0;
    for (const { steps, pieces } of d.rows) {
      const high = 16 * steps + 32;
      for (let c = 0; c < w / 48; c++) for (let x = 0; x < 48; x++) for (let y = 0; y < high; y++) {
        const kind = pieces[c], i = x - 8, wide = kind === 'narrow' ? 16 : 32, there = px[((top + y) * w + c * 48 + x) * 4 + 3] > 0, on = kind && i >= 0 && i < wide, rim = on && rims[kind](i), foot = rim + 16 * steps, end = i < 2 || i >= wide - 2;
        if (on && y >= rim && y <= foot ? !there : there && (!on || end || y < rim - 3 || y > foot + 7)) wrong.add(`${steps} steps, piece ${c + 1} (${kind ?? 'none'}): ${there ? 'something is' : 'nothing is'} at ${x}, ${y}`);
      }
      top += high;
    }
    expect([...wrong].slice(0, 5), id).toEqual([]);
  }
});
