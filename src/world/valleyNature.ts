import type * as Phaser from 'phaser';
import { tileAt, STEP, type IsoGrid } from './iso';
import { TILE } from './constants';
import { riverFrame } from './river';

export const valleyArt = ['spruce', 'birch', 'granite', 'heather', 'fern'] as const;
export type ValleyArt = typeof valleyArt[number];

// Fine details in native art pixels. A few grouped daisies break up the repeated turf.
export function meadowTufts(scene: Phaser.Scene, grid: IsoGrid, origin:{x:number;y:number}) {
  const key='meadow-tufts';
  let seed=19473;
  const random=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  if(!scene.textures.exists(key)) {
    const tex=scene.textures.createCanvas(key,8*64,32)!;
    const ctx=tex.getContext();
    for(let f=0;f<8;f++) {
      for(let n=0;n<34;n++) {
        const x=f*64+Math.floor(8+24*(random()+random()));
        const y=Math.floor(12+7*(random()+random()));
        const height=2+Math.floor(random()*6);
        ctx.fillStyle='#294119';
        ctx.fillRect(x-2,y,5,1);
        ctx.fillRect(x,y-height,1,height);
        ctx.fillStyle=random()<.5?'#a7b840':'#6f932f';
        ctx.fillRect(x-1,y-height,1,height-1);
        ctx.fillRect(x+1,y-3,1,2);
        ctx.fillRect(x+2,y-4,1,1);
        if(f<4 && n%3===0) {
          ctx.fillStyle=f===0?'#d2a6f7':'#fff4cf';
          ctx.fillRect(x-2,y-height-1,4,2);
          ctx.fillRect(x-1,y-height-2,2,3);
          ctx.fillStyle='#e7ad33';
          ctx.fillRect(x-1,y-height-1,1,1);
        }
      }
      tex.add(String(f),0,f*64,0,64,32);
    }
    tex.refresh();
  }
  for(let j=0;j<grid.h;j++) for(let i=0;i<grid.w;i++) {
    const t=tileAt(grid,i,j)!;
    if(t.gate || t.ground!=='grass' || t.ramp) continue;
    const border=[[0,-1],[0,1],[1,0],[-1,0]].map(([x,y])=>tileAt(grid,i+x,j+y));
    if(border.some(n=>n?.ramp || n?.ground==='bridge')) continue;
    const verge=border.some(n=>n?.ground==='path'||n?.water||n?.h!==t.h);
    const hash=Math.imul(i+1,73856093)^Math.imul(j+1,19349663);
    if((hash>>>0)%100>=(verge?63:23)) continue;
    const frame=verge ? (hash>>>8)&7 : 4+((hash>>>8)&3);
    const depth=t.h ? 10+((i+j)*1000+(t.h-1)*STEP+.5)*1e-6 : .1;
    scene.add.image(origin.x+(i-j)*TILE,origin.y+(i+j+1)*TILE/2-t.h*STEP,key,String(frame))
      .setScale(.5).setFlipX(!!(hash&64)).setDepth(depth);
  }
}

// Low scenery follows the banks and path shoulders. Coordinates are tile centres.
export function understory(grid: IsoGrid) {
  const plants: { tx:number; ty:number; kind:ValleyArt; flip:boolean }[] = [];
  for (let ty=0;ty<grid.h;ty++) for (let tx=0;tx<grid.w;tx++) {
    const tile = tileAt(grid,tx,ty)!;
    if (tile.gate || (tile.ground !== 'grass' && tile.ground !== 'sand')) continue;
    const around = [[1,0],[-1,0],[0,1],[0,-1]].map(([x,y]) => tileAt(grid,tx+x,ty+y));
    if (around.some(t=>t?.ramp || t?.ground === 'bridge')) continue;
    const water = riverFrame(grid,tx,ty);
    const path = around.some(t=>t?.ground === 'path');
    const lip = around.some(t=>t && t.h !== tile.h);
    let h = Math.imul(tx+5,73856093)^Math.imul(ty+7,19349663);
    h = Math.imul(h^(h>>>13),1274126177)>>>0;
    if (h%100 >= (water ? 49 : lip ? 32 : path ? 25 : 9)) continue;
    const kind = (water || lip) && (h&256) ? 'granite' : (h&512) ? 'fern' : 'heather';
    if (plants.some(p=>p.kind===kind && Math.abs(tx-p.tx)+Math.abs(ty-p.ty)<=1)) continue;
    plants.push({tx,ty,kind,flip:!!(h&1024)});
  }
  return plants;
}
