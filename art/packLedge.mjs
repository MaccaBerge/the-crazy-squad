// PixelLab 04aedaec-dfea-4b70-b128-99c528faf381. Fit the faces to a 32px rise.
import { readFileSync, writeFileSync } from 'node:fs';
import { decode, png } from './png.mjs';

const pixels = new Uint8Array(384*64*4);
for (const [frame,id] of [0,1,2,3,13,8].entries()) {
  const file = new URL('./pixellab/ledge/Norwegian_river_valley_RPG_pixel_art._1-8_solid_f_'+id+'.png', import.meta.url);
  const {w,h,px} = decode(readFileSync(file));
  if (w!==64 || h!==64) throw Error('Expected a 64px block');
  for (let x=0;x<64;x++) {
    const column = Array.from({length:64},(_,y)=>y).filter(y=>px[(64*y+x)*4+3]>127);
    if (!column.length) throw Error('Empty column');
    const inset = Math.floor(Math.abs(x-31.5)/2);
    const bottom = 64-inset;
    const stair = frame>=4;
    const side = frame===4 ? 31.5-x : x-31.5;
    const start = stair ? Math.round(side>0 ? side*1.5 : -side*.5) : 32-inset-3;
    const first = stair ? column[0] : Math.max(column[0],8+start);
    const last = column.at(-1);
    for(let y=start;y<bottom;y++) {
      const sy = first+Math.floor((last-first+1)*(y-start)/(bottom-start));
      const sample = column.reduce((a,b)=>Math.abs(b-sy)<Math.abs(a-sy)?b:a);
      const src = (64*sample+x)*4;
      const dst = (384*y+frame*64+x)*4;
      if (!px[src+3]) throw Error('Unexpected hole in frame '+frame);
      pixels.set(px.subarray(src,src+4),dst);
    }
  }
}
writeFileSync(new URL('../public/assets/iso/ledge.png',import.meta.url),png(384,64,pixels));
