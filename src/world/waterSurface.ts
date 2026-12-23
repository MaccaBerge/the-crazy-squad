import { TILE } from './constants';
import { STEP, tileAt, type IsoGrid } from './iso';

// A deck connects the underlying channel but is never an exposed surface.
// The two sides of a waterfall belong to different reflection planes.
export function waterPools(grid:IsoGrid) {
  const ids=new Uint32Array(grid.tiles.length);
  let id=0;
  const wet=(i:number)=>grid.tiles[i].water || grid.tiles[i].ground==='bridge';
  for(let i=0;i<ids.length;i++) {
    if(ids[i] || !wet(i)) continue;
    ids[i]=++id;
    const queue=[i];
    for(let k=0;k<queue.length;k++) {
      const j=queue[k],x=j%grid.w;
      for(const n of [j-grid.w,j+grid.w,x?j-1:-1,x<grid.w-1?j+1:-1]) {
        if(n<0 || n>=ids.length || ids[n] || !wet(n) || grid.tiles[n].h!==grid.tiles[j].h) continue;
        ids[n]=id;
        queue.push(n);
      }
    }
  }
  return ids;
}

export function exposedWater(grid:IsoGrid,x:number,y:number) {
  const t=tileAt(grid,Math.floor(x/TILE),Math.floor(y/TILE));
  return t?.water && t.ground!=='bridge' ? t.h*STEP : undefined;
}

export type Splash='rain'|'fish'|'leaf'|'ice'|'step';
const sizes={rain:4,fish:10,leaf:6,ice:13,step:9};
export class Rings {
  readonly slots=Array.from({length:24},()=>({x:0,y:0,pool:0,start:0,end:0,radius:0,kind:'rain' as Splash}));
  add(x:number,y:number,pool:number,kind:Splash,time:number) {
    if(!pool) return;
    const slot=this.slots.find(s=>s.end<=time) ?? (kind==='ice' && this.slots.find(s=>s.kind==='rain'));
    if(!slot) return;
    Object.assign(slot,{x,y,pool,kind,start:time,end:time+(kind==='rain'?.42:.95),radius:sizes[kind]});
  }
}
