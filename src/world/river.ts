import { isHole, tileAt, type IsoGrid } from './iso';

// Each bit covers a cell of a 3x3 patch, read left to right from the north row.
// Keep water under the deck and extend the river through the edge of the map.
export function riverFrame(grid: IsoGrid, x: number, y: number) {
  const own = tileAt(grid, x, y), wet = !!own?.water || own?.ground === 'bridge'; // it runs on past the edge of the ground too
  let mask = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const t = tileAt(grid, x+i, Math.max(0, Math.min(grid.h-1, y+j)));
    if (t?.water || t?.ground === 'bridge' || (wet && isHole(t))) mask |= 1 << ((j+1)*3+i+1);
  }
  return mask;
}

// A fall spills south. Reuse the existing surface sprite at both the lip
// and the landing, with a faster, broken pattern facing downstream.
export function riverGlint(falls:readonly {x:number;y:number;east?:boolean}[],x:number,y:number) {
  const rapid=falls.some(f=>(f.x===x && f.y===y) || (f.x+ +!!f.east===x && f.y+ +!f.east===y));
  const seed=(x*13+y*7+x*y*3);
  return {rapid,phase:seed&7,flip:!rapid && !!(seed&8)};
}
