import { TILE } from './constants';
import { STEP, type Rise } from './iso';

// One painted block is a 64×32 diamond plus a 32px drop. Sample at art
// pixel centres, sharing edges with the adjacent ground diamonds.
export const size = TILE*4;
export function blockSurface(cap:boolean,south:boolean,east:boolean,ramp?:Rise) {
  const samples:number[]=[];
  for(let x=0;x<size;x++) {
    const dx=(x+.5)/2-TILE;
    const back=Math.abs(dx)/2, front=TILE-back;
    const side=dx<0 ? south : east;
    // N and W are the two painted stair orientations. Solve the projection
    // for distance down the slope, clamping at the exposed triangular side.
    const across=ramp==='W' ? -dx : dx;
    const start=ramp ? back+Math.max(0,-across)*STEP/TILE : cap ? back : front;
    const end=front+(side ? STEP : 0);
    for(let y=Math.round(start*2);y<Math.round(end*2);y++) {
      const sy=(y+.5)/2;
      const drop=ramp
        ? Math.max(sy-front,(sy-across/2)*STEP/(TILE+STEP))
        : Math.max(0,sy-front);
      // Offset in the uncompressed ground plane, then vertical drop.
      samples.push(y*size+x,dx,2*(sy-drop),drop);
    }
  }
  return new Float32Array(samples);
}

// Inverse of the rotating, vertically compressed ground projection.
// A higher receiver intersects the light ray closer to the caster.
export function shadowPoint(x:number,y:number,dz:number,sin:number,cos:number,length:number) {
  const distance=x*sin+y*cos;
  return { across:x*cos-y*sin, distance, height:distance/length+dz };
}
