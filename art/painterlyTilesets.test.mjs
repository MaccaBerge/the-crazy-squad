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
