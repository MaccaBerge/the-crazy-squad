import { expect, it } from 'vitest';
import { blockSurface, shadowPoint, size } from './shadowSurface';
import { STEP } from './iso';
import { TILE } from './constants';

it('covers the lip exactly once and clips the two faces independently',()=>{
  const cap=blockSurface(true,false,false);
  const left=blockSurface(false,true,false);
  const right=blockSurface(false,false,true);
  const pixels=new Set<number>();
  for(const part of [cap,left,right]) for(let i=0;i<part.length;i+=4) pixels.add(part[i]);
  expect(pixels.size).toBe((cap.length+left.length+right.length)/4);
  expect(pixels.size).toBe(64*16+64*32);
  expect(left.length).toBe(right.length);
  for(let x=0;x<size;x++) {
    for(let y=0;y<size;y++) {
      // Ground diamond from isoGround.mjs, extended by one level.
      const inside=Math.abs(x-31.5)+2*Math.abs(y-31.5)<64;
      if(pixels.has(y*size+x)!==inside) throw Error('Incorrect coverage at '+x+','+y);
    }
  }
});

it.each(['N','W'] as const)('matches the walkable %s slope and vertical stair side',rise=>{
  const samples=blockSurface(true,true,true,rise);
  let side=0,slope=0;
  for(let i=0;i<samples.length;i+=4) {
    const [,dx,dy,drop]=samples.subarray(i,i+4);
    const down=(dy+(rise==='N' ? -dx : dx))/2;
    const other=dy-down;
    if(Math.abs(other-TILE)<.001) side++;
    else {
      expect(drop).toBeCloseTo(down*STEP/TILE);
      slope++;
    }
  }
  expect(side).toBeGreaterThan(0);
  expect(slope).toBeGreaterThan(side);
});

it('samples the same ray on a high platform, its wall and the valley floor',()=>{
  const sample=(z:number)=>shadowPoint(3,40-z*1.25,z,0,1,1.25);
  for(const z of [STEP,STEP/2,0]) expect(sample(z)).toMatchObject({across:3,height:32});
  expect(shadowPoint(0,-2,STEP,0,1,1).distance).toBeLessThan(0);
});
