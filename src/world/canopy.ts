import { STEP, tileAt, type IsoGrid } from './iso';
import { TILE } from './constants';
import { shadowAt } from './valleyClock';

// Heights in world pixels. Only the solid trees registered by IsoView cast crowns.
export function canopyHeights(grid:IsoGrid,trunks:readonly {x:number;y:number;z:number}[],cabins:readonly {x:number;y:number}[]=[]) {
  const heights=Float32Array.from(grid.tiles,t=>t.h*STEP);
  for(const cabin of cabins) for(let y=Math.round(cabin.y),b=y+3;y<b;y++) for(let x=Math.round(cabin.x),a=x+3;x<a;x++)
    if(tileAt(grid,x,y)) heights[y*grid.w+x]+=48;
  for(const tree of trunks) {
    const i=Math.floor(tree.y/TILE)*grid.w+Math.floor(tree.x/TILE);
    heights[i]=Math.max(heights[i],tree.z+58);
  }
  return heights;
}

// Trace five points across a crown opening for each daylight direction once.
// Inverse of the compressed ground projection used by the shadow clock.
export function opening(grid:IsoGrid,heights:Float32Array,x:number,y:number) {
  const z=tileAt(grid,x,y)!.h*STEP;
  const samples=new Float32Array(33);
  for(let i=0;i<samples.length;i++) {
    const sun=shadowAt(-.4+2.8*i/32);
    const sin=Math.sin(sun.angle),cos=Math.cos(sun.angle);
    for(let k=-2;k<=2;k++) {
      let clear=true;
      for(let d=0;d<=80*sun.length;d+=4) {
        const u=k*4*cos-d*sin,v=-k*4*sin-d*cos;
        const a=Math.floor(x+.5+(v+u)/(2*TILE)),b=Math.floor(y+.5+(v-u)/(2*TILE));
        if(!tileAt(grid,a,b)) break;
        if(heights[b*grid.w+a]>z+d/sun.length) {clear=false;break;}
      }
      if(clear) samples[i]+=.2;
    }
  }
  return samples;
}

/** How strong a beam is, 0 to 1. The sun's, or with the twilight look the moon's as well: that one always finds its way down. */
export const beamLight=(sky:{beam:number;night:number},samples:Float32Array,sun:ReturnType<typeof shadowAt>,moonlit:boolean) =>
  moonlit && sky.night>.3 ? sky.night*.8 : sky.beam*transmission(samples,sun);

export function transmission(samples:Float32Array,sun:ReturnType<typeof shadowAt>) {
  if(sun.moon || !sun.strength) return 0;
  const p=Math.min(32,Math.max(0,16*(1+sun.angle/1.26)));
  const i=Math.min(31,Math.floor(p));
  return Math.min(1,3*sun.strength)*(samples[i]+(samples[i+1]-samples[i])*(p-i));
}
