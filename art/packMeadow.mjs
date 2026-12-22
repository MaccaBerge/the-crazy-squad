// PixelLab 4a23a866-1c17-4405-af23-0e21e0433025. Pack into the same columns as isoGround.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

const sheet = new Uint8Array(1024 * 32 * 4);
for (let dirt = 0; dirt < 16; dirt++) {
  // Game N/E/S/W dirt bits 1/2/4/8 correspond to PixelLab grass bits 8/4/1/2.
  const index = 15 ^ ((dirt & 1)*8 + (dirt & 2)*2 + (dirt & 4)/4 + (dirt & 8)/4);
  const file = new URL('./pixellab/meadow/Lush_mossy_Norwegian_meadow_grass_to_worn_warm_och_' + index + '.png', import.meta.url);
  const { w,h,px } = decode(readFileSync(file));
  if (w !== 64 || h !== 32) throw Error('Unexpected tile dimensions');
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    // Exclude the extra overlapping rim so drawing order cannot change a join.
    if (Math.abs(x-31.5) + 2*Math.abs(y-15.5) > 32) continue;
    // PixelLab draws a dark stroke on the outermost diagonal. Sample just inside it.
    const rim = Math.abs(x-31.5) + 2*Math.abs(y-15.5) >= 30;
    const sx = rim && Math.abs(x-31.5)>2 ? x + (x<32 ? 2 : -2) : x;
    const sy = rim && Math.abs(y-15.5)>1 ? y + (y<16 ? 1 : -1) : y;
    const p = 4*(sy*w+sx);
    if (px[p+3] !== 255) throw Error('Gap in tile ' + index);
    sheet.set(px.subarray(p,p+4),4*(1024*y+dirt*w+x));
  }
}
writeFileSync(new URL('../public/assets/iso/pixellab.png',import.meta.url),png(1024,32,sheet));
